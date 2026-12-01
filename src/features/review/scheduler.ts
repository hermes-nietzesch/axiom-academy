import { getObjectiveById } from '@curriculum/index';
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

export const CORE_COMPETENCY_DIMENSIONS: CompetencyDimension[] = [
  'recognition',
  'understanding',
  'implementation',
  'transfer',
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

export function getRequiredCoreDimensions(
  requirements?: EvidenceRequirements,
): CompetencyDimension[] {
  if (!requirements) return [];
  return CORE_COMPETENCY_DIMENSIONS.filter((dim) => Boolean(requirements[dim]));
}

export function areRequiredCoreDimensionsMet(
  dimensions: CompetencyDimensionsStatus,
  requirements?: EvidenceRequirements,
): boolean {
  const requiredCore = getRequiredCoreDimensions(requirements);
  if (requiredCore.length === 0) {
    // Fallback when called on an ad-hoc objective without published curriculum metadata:
    // recognition alone or self-reported retention alone never suffices.
    return Boolean(dimensions.implementation || dimensions.transfer);
  }
  return requiredCore.every((dim) => Boolean(dimensions[dim]));
}

export interface DerivedObjectiveCompetency {
  dimensions: CompetencyDimensionsStatus;
  requiredDimensions: CompetencyDimension[];
  requiredCoreDimensions: CompetencyDimension[];
  satisfiedRequired: CompetencyDimension[];
  missingRequired: CompetencyDimension[];
  requiredCoreMet: boolean;
  retentionVerified: boolean;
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
 * Self-reported recall updates `retention` ONLY and never satisfies
 * recognition/understanding/implementation/transfer (M-2, N-4).
 */
export function deriveObjectiveCompetency(
  objectiveId: string,
  evidenceRecords: EvidenceRecord[],
  requirements?: EvidenceRequirements,
  existingProgress?: ObjectiveProgress,
): DerivedObjectiveCompetency {
  const resolvedReq =
    requirements ?? getObjectiveById(objectiveId)?.objective.evidenceRequirements;
  const dimensions = createEmptyDimensions();
  const objRecords = evidenceRecords.filter((r) => r.objectiveIds.includes(objectiveId));
  const nonDiag = objRecords.filter((r) => r.mode !== 'diagnostic');

  let independentDeterministicPasses = 0;
  let assistedPasses = 0;
  let selfReportedRetentionCount = 0;

  let implementationInvalidated = Boolean(existingProgress?.implementationInvalidated);
  let transferInvalidated = false;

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
        if (!record.assisted) {
          dimensions.recognition = true;
        }
      } else if (record.evidenceType === 'understanding') {
        if (!record.assisted) {
          dimensions.understanding = true;
        }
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
          transferInvalidated = false;
        }
      } else if (record.evidenceType === 'retention') {
        dimensions.retention = true;
      }
    } else if (record.outcome === 'fail') {
      if (
        record.mode === 'assessment' &&
        (record.evidenceType === 'implementation' || record.evidenceType === 'transfer')
      ) {
        if (record.evidenceType === 'implementation') {
          implementationInvalidated = true;
          dimensions.implementation = false;
        } else {
          transferInvalidated = true;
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
  if (transferInvalidated) {
    dimensions.transfer = false;
  }

  const requiredDimensions: CompetencyDimension[] = resolvedReq
    ? COMPETENCY_DIMENSIONS.filter((dim) => Boolean(resolvedReq[dim]))
    : COMPETENCY_DIMENSIONS.filter((dim) => dimensions[dim]);
  const requiredCoreDimensions = getRequiredCoreDimensions(resolvedReq);

  const satisfiedRequired = requiredDimensions.filter((dim) => dimensions[dim]);
  const missingRequired = requiredDimensions.filter((dim) => !dimensions[dim]);
  const requiredCoreMet =
    !existingProgress?.legacyUnverified &&
    areRequiredCoreDimensionsMet(dimensions, resolvedReq);
  const retentionVerified = dimensions.retention;

  return {
    dimensions,
    requiredDimensions,
    requiredCoreDimensions,
    satisfiedRequired,
    missingRequired,
    requiredCoreMet,
    retentionVerified,
    allRequiredMet: requiredDimensions.length > 0 && missingRequired.length === 0,
    independentDeterministicPasses,
    assistedPasses,
    selfReportedRetentionCount,
    hasDiagnosticOnly: objRecords.length > 0 && nonDiag.length === 0,
  };
}

/**
 * Computes canonical verified objective mastery status, excluding legacy-unverified records (B-2, N-7)
 * and unverified single-dimension passes, while surfacing due review reminders.
 */
export function getEffectiveObjectiveStatus(
  progress: ObjectiveProgress | undefined,
  nowIso = new Date().toISOString(),
): ObjectiveMasteryStatus {
  if (!progress || progress.status === 'unattempted') {
    return 'unattempted';
  }
  // N-7 / B-2: Migrated v1 legacy records lack v2 verified evidence and must never inflate verified totals.
  if (progress.legacyUnverified) {
    return 'learning';
  }
  if (progress.needsReview || progress.implementationInvalidated) {
    return 'learning';
  }
  if (progress.dimensions) {
    const req = getObjectiveById(progress.objectiveId)?.objective.evidenceRequirements;
    if (!areRequiredCoreDimensionsMet(progress.dimensions, req)) {
      return 'learning';
    }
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
 * Updates objective mastery after a lab, quiz, or mechanism-explanation assessment.
 * - Diagnostic attempts calibrate only and NEVER award mastery (M-6).
 * - Mastery (`demonstrated`) is STRICTLY derived from accumulated required core dimensions (B-2),
 *   NEVER from a single recognition MCQ or single unassisted exercise when other dimensions remain unmet.
 * - Failed practice runs NEVER demote prior demonstrated mastery (B-4, M-1).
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
    requirements?: EvidenceRequirements;
    nowIso?: string;
  },
): ObjectiveProgress {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const base = prev ?? createEmptyObjectiveProgress(params.objectiveId);
  const mode = params.mode ?? 'practice';
  const evidenceType = params.evidenceType ?? 'implementation';
  const source = params.source ?? 'deterministic';
  const requirements =
    params.requirements ?? getObjectiveById(params.objectiveId)?.objective.evidenceRequirements;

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
  let implementationInvalidated = Boolean(base.implementationInvalidated);

  if (params.passed && !isSelfReported) {
    if (evidenceType === 'recognition' || evidenceType === 'understanding') {
      if (!isAssisted) {
        updatedDims[evidenceType] = true;
      }
    } else if (evidenceType === 'implementation') {
      if (!isAssisted) {
        updatedDims.implementation = true;
        implementationInvalidated = false;
      }
    } else if (evidenceType === 'transfer') {
      if (!isAssisted) {
        updatedDims.transfer = true;
      }
    } else if (evidenceType === 'retention') {
      updatedDims.retention = true;
    }
  } else if (params.passed && isSelfReported && evidenceType === 'retention') {
    updatedDims.retention = true;
  }

  const hadPriorAttainment = Boolean(base.historicalAttainment);

  if (independentPass) {
    const stillNeedsReview =
      evidenceType === 'implementation' || evidenceType === 'transfer'
        ? false
        : Boolean(base.needsReview);
    const coreMet =
      !stillNeedsReview &&
      areRequiredCoreDimensionsMet(updatedDims, requirements);

    const existingStep = Math.max(
      0,
      Math.min(base.reviewStepIndex, REVIEW_INTERVALS_DAYS.length - 1),
    );
    const hasVerifiedActiveSchedule =
      base.nextReviewAt !== null && !base.legacyUnverified;
    const nextStep = hasVerifiedActiveSchedule ? existingStep : 0;
    const nextReviewAt = coreMet
      ? hasVerifiedActiveSchedule
        ? base.nextReviewAt
        : addDaysIso(nowIso, REVIEW_INTERVALS_DAYS[0])
      : base.nextReviewAt;

    return {
      ...base,
      status: coreMet ? 'demonstrated' : 'learning',
      historicalAttainment: hadPriorAttainment || coreMet,
      currentReadiness: stillNeedsReview
        ? 'needs_review'
        : coreMet
          ? 'demonstrated'
          : 'learning',
      needsReview: stillNeedsReview,
      needsReviewReason: stillNeedsReview ? base.needsReviewReason ?? null : null,
      implementationInvalidated,
      legacyUnverified: coreMet ? false : Boolean(base.legacyUnverified),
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
      status: 'learning',
      historicalAttainment: hadPriorAttainment,
      currentReadiness: 'needs_review',
      needsReview: true,
      needsReviewReason: 'Failed fresh assessment variant',
      implementationInvalidated: isImplCheck ? true : implementationInvalidated,
      legacyUnverified: base.legacyUnverified,
      dimensions: updatedDims,
      attempts: base.attempts + 1,
      hintsUsedTotal: base.hintsUsedTotal + hints,
      solutionRevealedCount: base.solutionRevealedCount + (solRevealed ? 1 : 0),
      lastPracticedAt: nowIso,
    };
  }

  // B-4 / M-1: Failed practice runs or assisted passes NEVER demote demonstrated mastery
  const coreMetOnPreserved =
    !base.legacyUnverified &&
    !base.needsReview &&
    !implementationInvalidated &&
    areRequiredCoreDimensionsMet(updatedDims, requirements);
  const preservedStatus =
    coreMetOnPreserved && base.status === 'demonstrated' ? 'demonstrated' : 'learning';
  const preservedReadiness = base.needsReview
    ? 'needs_review'
    : preservedStatus === 'demonstrated'
      ? 'demonstrated'
      : 'learning';

  return {
    ...base,
    status: preservedStatus,
    historicalAttainment: hadPriorAttainment,
    currentReadiness: preservedReadiness,
    implementationInvalidated,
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
 * - Self-reported recall updates `retention` ONLY and NEVER restores invalidated implementation mastery
 *   or promotes unverified objectives to `demonstrated` (N-4, M-2, S-E, S-F).
 */
export function recordReviewOutcome(
  prev: ObjectiveProgress | undefined,
  params: {
    objectiveId: string;
    correct: boolean;
    source?: EvidenceSource;
    requirements?: EvidenceRequirements;
    nowIso?: string;
  },
): { updated: ObjectiveProgress; nextIntervalDays: number; earlyPractice: boolean } {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const base = prev ?? createEmptyObjectiveProgress(params.objectiveId);
  const source = params.source ?? 'self_reported';
  const prevDims = base.dimensions ?? createEmptyDimensions();
  const requirements =
    params.requirements ?? getObjectiveById(params.objectiveId)?.objective.evidenceRequirements;

  const currentStep = Math.max(
    0,
    Math.min(base.reviewStepIndex, REVIEW_INTERVALS_DAYS.length - 1),
  );
  const currentInterval = REVIEW_INTERVALS_DAYS[currentStep];

  const nowMs = Date.parse(nowIso);
  const dueMs = base.nextReviewAt !== null ? Date.parse(base.nextReviewAt) : null;
  const isEarlyPractice = dueMs !== null && !Number.isNaN(dueMs) && nowMs < dueMs;

  const hasVerifiedCore =
    !base.legacyUnverified &&
    areRequiredCoreDimensionsMet(prevDims, requirements);

  // N-4 / M-2 / S-E / S-F: Self-reported recall without verified core mastery updates retention ONLY
  if (!hasVerifiedCore || base.independentPasses === 0) {
    return {
      earlyPractice: isEarlyPractice,
      nextIntervalDays: REVIEW_INTERVALS_DAYS[0],
      updated: {
        ...base,
        status: base.status === 'unattempted' ? 'learning' : base.legacyUnverified ? base.status : 'learning',
        historicalAttainment: Boolean(base.historicalAttainment),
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
        historicalAttainment: Boolean(base.historicalAttainment),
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

  // N-4: Self-reported recall updates retention ONLY; NEVER restores invalidated implementation or assessment failures
  const blockedByFailedAssessment =
    Boolean(base.implementationInvalidated) ||
    base.needsReviewReason === 'Failed fresh assessment variant';

  if (source === 'self_reported' && blockedByFailedAssessment) {
    return {
      earlyPractice: false,
      nextIntervalDays: intervalDays,
      updated: {
        ...base,
        status: 'learning',
        historicalAttainment: Boolean(base.historicalAttainment),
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

  const wasRetentionOnlyReview =
    base.needsReviewReason === 'Failed delayed retention check' || !base.needsReview;
  const restoredStatus =
    wasRetentionOnlyReview && hasVerifiedCore ? 'demonstrated' : 'learning';

  return {
    earlyPractice: false,
    nextIntervalDays: intervalDays,
    updated: {
      ...base,
      status: restoredStatus,
      historicalAttainment: Boolean(base.historicalAttainment),
      currentReadiness: restoredStatus === 'demonstrated' ? 'demonstrated' : 'needs_review',
      needsReview: !wasRetentionOnlyReview,
      needsReviewReason: wasRetentionOnlyReview ? null : base.needsReviewReason ?? null,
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

    if (!obj || !obj.nextReviewAt || obj.independentPasses === 0 || obj.legacyUnverified) {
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
