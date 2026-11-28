import type {
  EvidenceRequirements,
  RecallItem,
} from '@curriculum/schemas/lesson.schema';
import type {
  AxiomProgressState,
  CompetencyDimension,
  CompetencyDimensionsStatus,
  EvidenceMode,
  EvidenceRecord,
  EvidenceSource,
  ObjectiveMasteryStatus,
  ObjectiveProgress,
} from '../progress/types';

/**
 * Initial rule-based spaced repetition schedule in days (Sprint 0 heuristic).
 * Adjusts upward on independent mastery/correct recall and resets to 1 day on miss.
 */
export const REVIEW_INTERVALS_DAYS = [1, 3, 7, 14, 30] as const;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const COMPETENCY_DIMENSIONS: CompetencyDimension[] = [
  'recognition',
  'understanding',
  'implementation',
  'transfer',
  'retention',
];

export function createEmptyDimensions(): CompetencyDimensionsStatus {
  return {
    recognition: false,
    understanding: false,
    implementation: false,
    transfer: false,
    retention: false,
  };
}

export function createEmptyObjectiveProgress(objectiveId: string): ObjectiveProgress {
  return {
    objectiveId,
    status: 'unattempted',
    historicalAttainment: false,
    currentReadiness: 'unattempted',
    needsReview: false,
    needsReviewReason: null,
    implementationInvalidated: false,
    legacyUnverified: false,
    dimensions: createEmptyDimensions(),
    attempts: 0,
    independentPasses: 0,
    assistedPasses: 0,
    hintsUsedTotal: 0,
    solutionRevealedCount: 0,
    lastPracticedAt: null,
    lastIndependentPassAt: null,
    reviewStepIndex: 0,
    nextReviewAt: null,
    lastScheduledReviewWindowAt: null,
  };
}

export function addDaysIso(isoTimestamp: string, days: number): string {
  const baseMs = Date.parse(isoTimestamp);
  return new Date(baseMs + days * MS_PER_DAY).toISOString();
}

export interface DerivedObjectiveCompetency {
  dimensions: CompetencyDimensionsStatus;
  requiredDimensions: CompetencyDimension[];
  satisfiedRequired: CompetencyDimension[];
  missingRequired: CompetencyDimension[];
  allRequiredMet: boolean;
  independentDeterministicPasses: number;
  assistedPasses: number;
  selfReportedRetentionCount: number;
  hasDiagnosticOnly: boolean;
}

/**
 * Derives the 5 boolean competency dimensions per objective strictly from
 * append-only EvidenceRecord entries and objective evidenceRequirements.
 * Diagnostic records calibrate only (M-6) and never satisfy lesson dimensions.
 * Self-reported recall updates `retention` ONLY and never satisfies `implementation` (M-2, S-E, S-F).
 */
export function deriveObjectiveCompetency(
  objectiveId: string,
  evidenceRecords: EvidenceRecord[],
  requirements?: EvidenceRequirements,
  existingProgress?: ObjectiveProgress,
): DerivedObjectiveCompetency {
  const dimensions = createEmptyDimensions();
  const objRecords = evidenceRecords.filter((r) => r.objectiveIds.includes(objectiveId));
  const nonDiag = objRecords.filter((r) => r.mode !== 'diagnostic');

  let independentDeterministicPasses = 0;
  let assistedPasses = 0;
  let selfReportedRetentionCount = 0;

  // Track latest assessment-level implementation/transfer failure vs subsequent independent pass
  let implementationInvalidated = Boolean(existingProgress?.implementationInvalidated);

  for (const record of nonDiag) {
    if (record.source === 'self_reported') {
      if (record.evidenceType === 'retention' && record.outcome === 'pass') {
        dimensions.retention = true;
        selfReportedRetentionCount += 1;
      } else if (record.evidenceType === 'retention' && record.outcome === 'fail') {
        dimensions.retention = false;
      }
      // Self-reported records NEVER satisfy recognition/understanding/implementation/transfer
      continue;
    }

    if (record.outcome === 'pass') {
      if (record.assisted) {
        assistedPasses += 1;
      }

      if (record.evidenceType === 'recognition') {
        dimensions.recognition = true;
      } else if (record.evidenceType === 'understanding') {
        dimensions.understanding = true;
      } else if (record.evidenceType === 'implementation') {
        if (!record.assisted) {
          dimensions.implementation = true;
          independentDeterministicPasses += 1;
          implementationInvalidated = false;
        }
      } else if (record.evidenceType === 'transfer') {
        if (!record.assisted) {
          dimensions.transfer = true;
          independentDeterministicPasses += 1;
        }
      } else if (record.evidenceType === 'retention') {
        dimensions.retention = true;
      }
    } else if (record.outcome === 'fail') {
      if (
        record.mode === 'assessment' &&
        (record.evidenceType === 'implementation' || record.evidenceType === 'transfer')
      ) {
        implementationInvalidated = true;
        if (record.evidenceType === 'implementation') {
          dimensions.implementation = false;
        } else {
          dimensions.transfer = false;
        }
      } else if (record.mode === 'review' && record.evidenceType === 'retention') {
        dimensions.retention = false;
      }
    }
  }

  if (implementationInvalidated) {
    dimensions.implementation = false;
  }

  const requiredDimensions: CompetencyDimension[] = requirements
    ? COMPETENCY_DIMENSIONS.filter((dim) => Boolean(requirements[dim]))
    : COMPETENCY_DIMENSIONS.filter((dim) => dimensions[dim]);

  const satisfiedRequired = requiredDimensions.filter((dim) => dimensions[dim]);
  const missingRequired = requiredDimensions.filter((dim) => !dimensions[dim]);

  return {
    dimensions,
    requiredDimensions,
    satisfiedRequired,
    missingRequired,
    allRequiredMet: requiredDimensions.length > 0 && missingRequired.length === 0,
    independentDeterministicPasses,
    assistedPasses,
    selfReportedRetentionCount,
    hasDiagnosticOnly: objRecords.length > 0 && nonDiag.length === 0,
  };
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
 * Updates objective mastery after a lab, quiz, or assessment attempt.
 * - Diagnostic attempts calibrate only and NEVER award mastery (M-6).
 * - Failed practice runs NEVER demote prior demonstrated mastery (M-1).
 * - Only a failed fresh assessment variant sets `needsReview: true` with explicit reason while preserving `historicalAttainment`.
 */
export function recordObjectivePractice(
  prev: ObjectiveProgress | undefined,
  params: {
    objectiveId: string;
    passed: boolean;
    hintsUsed?: number;
    solutionRevealed?: boolean;
    assisted?: boolean;
    mode?: EvidenceMode;
    evidenceType?: CompetencyDimension;
    source?: EvidenceSource;
    nowIso?: string;
  },
): ObjectiveProgress {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const base = prev ?? createEmptyObjectiveProgress(params.objectiveId);
  const mode = params.mode ?? 'practice';
  const evidenceType = params.evidenceType ?? 'implementation';
  const source = params.source ?? 'deterministic';

  // M-6: Diagnostic records calibrate only; never award lesson objective mastery
  if (mode === 'diagnostic') {
    return base;
  }

  const hints = params.hintsUsed ?? 0;
  const solRevealed = params.solutionRevealed ?? false;
  const isAssisted = params.assisted ?? (hints > 0 || solRevealed);
  const isSelfReported = source === 'self_reported';
  const independentPass = params.passed && !isAssisted && !isSelfReported;
  const prevDims = base.dimensions ?? createEmptyDimensions();

  const updatedDims: CompetencyDimensionsStatus = { ...prevDims };
  if (params.passed && !isSelfReported) {
    if (evidenceType === 'recognition' || evidenceType === 'understanding') {
      updatedDims[evidenceType] = true;
    } else if (evidenceType === 'implementation' || evidenceType === 'transfer') {
      if (!isAssisted) {
        updatedDims[evidenceType] = true;
      }
    } else if (evidenceType === 'retention') {
      updatedDims.retention = true;
    }
  } else if (params.passed && isSelfReported && evidenceType === 'retention') {
    updatedDims.retention = true;
  }

  const hadPriorAttainment =
    Boolean(base.historicalAttainment) ||
    base.status === 'demonstrated' ||
    base.independentPasses > 0;

  if (independentPass) {
    const existingStep = Math.max(
      0,
      Math.min(base.reviewStepIndex, REVIEW_INTERVALS_DAYS.length - 1),
    );
    const hasActiveSchedule = base.nextReviewAt !== null && hadPriorAttainment;
    const nextStep = hasActiveSchedule ? existingStep : 0;
    const nextReviewAt = hasActiveSchedule
      ? base.nextReviewAt
      : addDaysIso(nowIso, REVIEW_INTERVALS_DAYS[0]);

    return {
      ...base,
      status: 'demonstrated',
      historicalAttainment: true,
      currentReadiness: 'demonstrated',
      needsReview: false,
      needsReviewReason: null,
      implementationInvalidated: false,
      legacyUnverified: false,
      dimensions: updatedDims,
      attempts: base.attempts + 1,
      independentPasses: base.independentPasses + 1,
      hintsUsedTotal: base.hintsUsedTotal + hints,
      solutionRevealedCount: base.solutionRevealedCount + (solRevealed ? 1 : 0),
      lastPracticedAt: nowIso,
      lastIndependentPassAt: nowIso,
      reviewStepIndex: nextStep,
      nextReviewAt,
    };
  }

  // Failed fresh assessment variant sets needsReview with explicit reason while preserving historicalAttainment
  if (!params.passed && mode === 'assessment') {
    const isImplCheck = evidenceType === 'implementation' || evidenceType === 'transfer';
    if (evidenceType === 'implementation') updatedDims.implementation = false;
    if (evidenceType === 'transfer') updatedDims.transfer = false;

    return {
      ...base,
      status: hadPriorAttainment ? 'learning' : 'learning',
      historicalAttainment: hadPriorAttainment,
      currentReadiness: 'needs_review',
      needsReview: true,
      needsReviewReason: 'Failed fresh assessment variant',
      implementationInvalidated: isImplCheck ? true : Boolean(base.implementationInvalidated),
      dimensions: updatedDims,
      attempts: base.attempts + 1,
      hintsUsedTotal: base.hintsUsedTotal + hints,
      solutionRevealedCount: base.solutionRevealedCount + (solRevealed ? 1 : 0),
      lastPracticedAt: nowIso,
    };
  }

  // M-1: Failed practice runs or assisted passes NEVER demote demonstrated mastery
  const preservedStatus = hadPriorAttainment && base.status === 'demonstrated' ? 'demonstrated' : 'learning';
  const preservedReadiness =
    base.needsReview
      ? 'needs_review'
      : preservedStatus === 'demonstrated'
        ? 'demonstrated'
        : 'learning';

  return {
    ...base,
    status: preservedStatus,
    historicalAttainment: hadPriorAttainment,
    currentReadiness: preservedReadiness,
    dimensions: updatedDims,
    attempts: base.attempts + 1,
    assistedPasses: base.assistedPasses + (params.passed ? 1 : 0),
    hintsUsedTotal: base.hintsUsedTotal + hints,
    solutionRevealedCount: base.solutionRevealedCount + (solRevealed ? 1 : 0),
    lastPracticedAt: nowIso,
  };
}

/**
 * Updates spaced-review scheduling after an active-recall review check.
 * - Early practice before `nextReviewAt` NEVER advances `reviewStepIndex` or `nextReviewAt` (S-B).
 * - One scheduled review transition per due window.
 * - Missed review resets step to 0 (1 day) and flags `needsReview: true`.
 * - Self-reported recall updates `retention` ONLY and never restores `implementation` mastery
 *   or creates mastery when `independentPasses === 0` (M-2, S-E, S-F).
 */
export function recordReviewOutcome(
  prev: ObjectiveProgress | undefined,
  params: {
    objectiveId: string;
    correct: boolean;
    source?: EvidenceSource;
    nowIso?: string;
  },
): { updated: ObjectiveProgress; nextIntervalDays: number; earlyPractice: boolean } {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const base = prev ?? createEmptyObjectiveProgress(params.objectiveId);
  const source = params.source ?? 'self_reported';
  const prevDims = base.dimensions ?? createEmptyDimensions();

  const currentStep = Math.max(
    0,
    Math.min(base.reviewStepIndex, REVIEW_INTERVALS_DAYS.length - 1),
  );
  const currentInterval = REVIEW_INTERVALS_DAYS[currentStep];

  const nowMs = Date.parse(nowIso);
  const dueMs = base.nextReviewAt !== null ? Date.parse(base.nextReviewAt) : null;
  const isEarlyPractice = dueMs !== null && !Number.isNaN(dueMs) && nowMs < dueMs;

  // M-2, S-E, S-F: Self-reported recall without independentPasses never creates mastery or schedules reviews
  if (base.independentPasses === 0) {
    return {
      earlyPractice: isEarlyPractice,
      nextIntervalDays: REVIEW_INTERVALS_DAYS[0],
      updated: {
        ...base,
        status: base.status === 'unattempted' ? 'learning' : base.status,
        historicalAttainment: false,
        currentReadiness: base.needsReview ? 'needs_review' : 'learning',
        dimensions: {
          ...prevDims,
          retention: params.correct,
        },
        lastPracticedAt: nowIso,
        reviewStepIndex: 0,
        nextReviewAt: null,
      },
    };
  }

  // Missed/failed retention check resets to step 0 (1 day) and flags needsReview
  if (!params.correct) {
    const resetInterval = REVIEW_INTERVALS_DAYS[0];
    return {
      earlyPractice: isEarlyPractice,
      nextIntervalDays: resetInterval,
      updated: {
        ...base,
        status: 'learning',
        historicalAttainment: true,
        currentReadiness: 'needs_review',
        needsReview: true,
        needsReviewReason: 'Failed delayed retention check',
        dimensions: {
          ...prevDims,
          retention: false,
        },
        lastPracticedAt: nowIso,
        reviewStepIndex: 0,
        nextReviewAt: addDaysIso(nowIso, resetInterval),
        lastScheduledReviewWindowAt: base.nextReviewAt,
      },
    };
  }

  // S-B: Early practice before nextReviewAt never advances reviewStepIndex or nextReviewAt
  if (isEarlyPractice) {
    return {
      earlyPractice: true,
      nextIntervalDays: currentInterval,
      updated: {
        ...base,
        dimensions: {
          ...prevDims,
          retention: true,
        },
        lastPracticedAt: nowIso,
      },
    };
  }

  // Enforce at most one scheduled review advancement per due window
  const alreadyProcessedWindow =
    base.nextReviewAt !== null &&
    base.lastScheduledReviewWindowAt !== undefined &&
    base.lastScheduledReviewWindowAt === base.nextReviewAt;

  if (alreadyProcessedWindow) {
    return {
      earlyPractice: true,
      nextIntervalDays: currentInterval,
      updated: {
        ...base,
        dimensions: {
          ...prevDims,
          retention: true,
        },
        lastPracticedAt: nowIso,
      },
    };
  }

  const nextStep = Math.min(currentStep + 1, REVIEW_INTERVALS_DAYS.length - 1);
  const intervalDays = REVIEW_INTERVALS_DAYS[nextStep];

  // Self-reported recall updates retention ONLY; never restores invalidated implementation mastery
  if (source === 'self_reported' && base.implementationInvalidated) {
    return {
      earlyPractice: false,
      nextIntervalDays: intervalDays,
      updated: {
        ...base,
        status: 'learning',
        historicalAttainment: true,
        currentReadiness: 'needs_review',
        needsReview: true,
        needsReviewReason: base.needsReviewReason ?? 'Implementation re-verification required',
        dimensions: {
          ...prevDims,
          retention: true,
        },
        lastPracticedAt: nowIso,
        reviewStepIndex: nextStep,
        nextReviewAt: addDaysIso(nowIso, intervalDays),
        lastScheduledReviewWindowAt: base.nextReviewAt,
      },
    };
  }

  return {
    earlyPractice: false,
    nextIntervalDays: intervalDays,
    updated: {
      ...base,
      status: 'demonstrated',
      historicalAttainment: true,
      currentReadiness: 'demonstrated',
      needsReview: false,
      needsReviewReason: null,
      dimensions: {
        ...prevDims,
        retention: true,
      },
      lastPracticedAt: nowIso,
      reviewStepIndex: nextStep,
      nextReviewAt: addDaysIso(nowIso, intervalDays),
      lastScheduledReviewWindowAt: base.nextReviewAt,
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

    if (!obj || !obj.nextReviewAt || obj.independentPasses === 0) {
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
