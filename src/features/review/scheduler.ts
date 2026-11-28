import type { RecallItem } from '@curriculum/schemas/lesson.schema';
import type {
  ObjectiveMasteryStatus,
  ObjectiveProgress,
  AxiomProgressState,
} from '../progress/types';

/**
 * Initial rule-based spaced repetition schedule in days (Sprint 0 heuristic).
 * Adjusts upward on independent mastery/correct recall and resets to 1 day on miss.
 */
export const REVIEW_INTERVALS_DAYS = [1, 3, 7, 14, 30] as const;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function createEmptyObjectiveProgress(objectiveId: string): ObjectiveProgress {
  return {
    objectiveId,
    status: 'unattempted',
    attempts: 0,
    independentPasses: 0,
    assistedPasses: 0,
    hintsUsedTotal: 0,
    solutionRevealedCount: 0,
    lastPracticedAt: null,
    lastIndependentPassAt: null,
    reviewStepIndex: 0,
    nextReviewAt: null,
  };
}

export function addDaysIso(isoTimestamp: string, days: number): string {
  const baseMs = Date.parse(isoTimestamp);
  return new Date(baseMs + days * MS_PER_DAY).toISOString();
}

/**
 * Computes effective mastery status including whether an active review is due.
 */
export function getEffectiveObjectiveStatus(
  progress: ObjectiveProgress | undefined,
  nowIso = new Date().toISOString(),
): ObjectiveMasteryStatus {
  if (!progress || progress.status === 'unattempted') {
    return 'unattempted';
  }
  if (
    progress.status === 'demonstrated' &&
    progress.nextReviewAt !== null &&
    Date.parse(progress.nextReviewAt) <= Date.parse(nowIso)
  ) {
    return 'review_due';
  }
  return progress.status;
}

/**
 * Updates objective mastery after a lab or quiz attempt.
 * Hints or solution reveals prevent marking `demonstrated` until solved independently.
 */
export function recordObjectivePractice(
  prev: ObjectiveProgress | undefined,
  params: {
    objectiveId: string;
    passed: boolean;
    hintsUsed?: number;
    solutionRevealed?: boolean;
    nowIso?: string;
  },
): ObjectiveProgress {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const base = prev ?? createEmptyObjectiveProgress(params.objectiveId);
  const hints = params.hintsUsed ?? 0;
  const solRevealed = params.solutionRevealed ?? false;
  const independentPass = params.passed && hints === 0 && !solRevealed;

  if (independentPass) {
    const nextInterval = REVIEW_INTERVALS_DAYS[0];
    return {
      ...base,
      status: 'demonstrated',
      attempts: base.attempts + 1,
      independentPasses: base.independentPasses + 1,
      hintsUsedTotal: base.hintsUsedTotal + hints,
      solutionRevealedCount: base.solutionRevealedCount + (solRevealed ? 1 : 0),
      lastPracticedAt: nowIso,
      lastIndependentPassAt: nowIso,
      reviewStepIndex: 0,
      nextReviewAt: base.nextReviewAt ?? addDaysIso(nowIso, nextInterval),
    };
  }

  return {
    ...base,
    status: base.status === 'demonstrated' && params.passed ? 'demonstrated' : 'learning',
    attempts: base.attempts + 1,
    assistedPasses: base.assistedPasses + (params.passed ? 1 : 0),
    hintsUsedTotal: base.hintsUsedTotal + hints,
    solutionRevealedCount: base.solutionRevealedCount + (solRevealed ? 1 : 0),
    lastPracticedAt: nowIso,
  };
}

/**
 * Updates spaced-review scheduling after an active-recall review check.
 */
export function recordReviewOutcome(
  prev: ObjectiveProgress | undefined,
  params: {
    objectiveId: string;
    correct: boolean;
    nowIso?: string;
  },
): { updated: ObjectiveProgress; nextIntervalDays: number } {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const base = prev ?? createEmptyObjectiveProgress(params.objectiveId);

  if (params.correct) {
    const nextStep = Math.min(
      base.reviewStepIndex + 1,
      REVIEW_INTERVALS_DAYS.length - 1,
    );
    const intervalDays = REVIEW_INTERVALS_DAYS[nextStep];
    return {
      nextIntervalDays: intervalDays,
      updated: {
        ...base,
        status: base.independentPasses > 0 ? 'demonstrated' : 'learning',
        lastPracticedAt: nowIso,
        reviewStepIndex: nextStep,
        nextReviewAt: addDaysIso(nowIso, intervalDays),
      },
    };
  }

  const resetInterval = REVIEW_INTERVALS_DAYS[0];
  return {
    nextIntervalDays: resetInterval,
    updated: {
      ...base,
      status: 'learning',
      lastPracticedAt: nowIso,
      reviewStepIndex: 0,
      nextReviewAt: addDaysIso(nowIso, resetInterval),
    },
  };
}

export interface ScheduledRecallItem {
  item: RecallItem;
  objectiveStatus: ObjectiveMasteryStatus;
  dueAt: string | null;
  isDueNow: boolean;
  intervalDays: number;
}

export function getReviewQueue(
  state: AxiomProgressState,
  recallItems: RecallItem[],
  nowIso = new Date().toISOString(),
): {
  dueNow: ScheduledRecallItem[];
  upcoming: ScheduledRecallItem[];
  unscheduled: ScheduledRecallItem[];
} {
  const nowMs = Date.parse(nowIso);
  const dueNow: ScheduledRecallItem[] = [];
  const upcoming: ScheduledRecallItem[] = [];
  const unscheduled: ScheduledRecallItem[] = [];

  for (const item of recallItems) {
    const obj = state.objectives[item.objectiveId];
    const effective = getEffectiveObjectiveStatus(obj, nowIso);
    const intervalDays =
      REVIEW_INTERVALS_DAYS[
        Math.min(obj?.reviewStepIndex ?? 0, REVIEW_INTERVALS_DAYS.length - 1)
      ];

    if (!obj || !obj.nextReviewAt) {
      unscheduled.push({
        item,
        objectiveStatus: effective,
        dueAt: null,
        isDueNow: false,
        intervalDays,
      });
      continue;
    }

    const dueMs = Date.parse(obj.nextReviewAt);
    const entry: ScheduledRecallItem = {
      item,
      objectiveStatus: effective,
      dueAt: obj.nextReviewAt,
      isDueNow: dueMs <= nowMs,
      intervalDays,
    };

    if (entry.isDueNow) {
      dueNow.push(entry);
    } else {
      upcoming.push(entry);
    }
  }

  upcoming.sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!));

  return { dueNow, upcoming, unscheduled };
}
