import { z } from 'zod';
import type {
  AssistanceEventType,
  AxiomProgressState,
  AxiomProgressStateV1,
  LabProgress,
  LabVariantExposure,
  ObjectiveProgress,
  PredictionAttempt,
  QuizAttempt,
  UnderstandingCheckAttempt,
} from './types';

export const CompetencyDimensionSchema = z.enum([
  'recognition',
  'understanding',
  'implementation',
  'transfer',
  'retention',
]);

export const CompetencyDimensionsStatusSchema = z.object({
  recognition: z.boolean(),
  understanding: z.boolean(),
  implementation: z.boolean(),
  transfer: z.boolean(),
  retention: z.boolean(),
});

export const EvidenceModeSchema = z.enum(['diagnostic', 'practice', 'assessment', 'review']);
export const EvidenceSourceSchema = z.enum(['deterministic', 'examiner', 'self_reported']);
export const EvidenceOutcomeSchema = z.enum(['pass', 'fail']);

export const AssistanceEventTypeSchema = z.enum([
  'hint',
  'hint_on_fail',
  'pitfall',
  'solution_reveal',
  'left_assessment',
]);

export const EvidenceRecordSchema = z.object({
  id: z.string().min(1),
  objectiveIds: z.array(z.string().min(1)),
  itemId: z.string().min(1),
  variantId: z.string().min(1),
  contentVersion: z.string().min(1),
  testVersion: z.string().min(1),
  timestamp: z.string().min(1),
  mode: EvidenceModeSchema,
  evidenceType: CompetencyDimensionSchema,
  source: EvidenceSourceSchema,
  outcome: EvidenceOutcomeSchema,
  assisted: z.boolean(),
  assistanceEvents: z.array(AssistanceEventTypeSchema),
  codeSnapshot: z.string().optional(),
  testSummary: z
    .object({
      passedCount: z.number().int().min(0),
      totalCount: z.number().int().min(0),
      status: z.string().min(1),
    })
    .optional(),
  reasoningText: z.string().optional(),
  earlyPractice: z.boolean().optional(),
});

export const RuntimeEventSchema = z.object({
  id: z.string().min(1).optional(),
  kind: z.enum(['stopped', 'timeout', 'init_error', 'worker_error', 'integrity_flagged']),
  itemId: z.string().min(1),
  timestamp: z.string().min(1),
  detail: z.string(),
});

export const ObjectiveProgressSchema = z.object({
  objectiveId: z.string().min(1),
  status: z.enum(['unattempted', 'learning', 'demonstrated']),
  historicalAttainment: z.boolean().optional(),
  currentReadiness: z.enum(['unattempted', 'learning', 'demonstrated', 'needs_review']).optional(),
  needsReview: z.boolean().optional(),
  needsReviewReason: z.string().nullable().optional(),
  implementationInvalidated: z.boolean().optional(),
  legacyUnverified: z.boolean().optional(),
  dimensions: CompetencyDimensionsStatusSchema.optional(),
  attempts: z.number().int().min(0),
  independentPasses: z.number().int().min(0),
  assistedPasses: z.number().int().min(0),
  hintsUsedTotal: z.number().int().min(0),
  solutionRevealedCount: z.number().int().min(0),
  lastPracticedAt: z.string().nullable(),
  lastIndependentPassAt: z.string().nullable(),
  reviewStepIndex: z.number().int().min(0),
  nextReviewAt: z.string().nullable(),
  lastScheduledReviewWindowAt: z.string().nullable().optional(),
});

export const LabAttemptRecordSchema = z.object({
  timestamp: z.string().min(1),
  passedCount: z.number().int().min(0),
  totalCount: z.number().int().min(0),
  allPassed: z.boolean(),
  independent: z.boolean(),
  hintsUsed: z.number().int().min(0),
  solutionRevealed: z.boolean(),
  status: z.string().min(1),
  variantId: z.string().min(1).optional(),
  mode: EvidenceModeSchema.optional(),
  trialSeed: z.string().min(1).optional(),
});

export const LabTestSnapshotSchema = z.object({
  code: z.string(),
  timestamp: z.string().min(1),
  passedCount: z.number().int().min(0),
  totalCount: z.number().int().min(0),
  allPassed: z.boolean(),
  status: z.string().min(1),
  testVersion: z.string().min(1),
  mode: EvidenceModeSchema,
  variantId: z.string().min(1),
});

export const LabIndependentPassRecordSchema = z.object({
  code: z.string(),
  timestamp: z.string().min(1),
  variantId: z.string().min(1),
  testVersion: z.string().min(1),
});

export const LabVariantExposureSchema = z.object({
  assisted: z.boolean(),
  assistanceEvents: z.array(AssistanceEventTypeSchema),
  hintsRevealed: z.number().int().min(0),
  solutionRevealed: z.boolean(),
  pitfallViewed: z.boolean(),
});

export const LabProgressSchema = z.object({
  labId: z.string().min(1),
  currentCode: z.string().optional(),
  latestCode: z.string().optional(),
  lastTestedSnapshot: LabTestSnapshotSchema.nullable().optional(),
  historicalIndependentPass: LabIndependentPassRecordSchema.nullable().optional(),
  exposedVariants: z.record(z.string(), LabVariantExposureSchema).optional(),
  activeVariantId: z.string().min(1).optional(),
  hintsRevealed: z.number().int().min(0),
  solutionRevealed: z.boolean(),
  passedIndependently: z.boolean(),
  passedAssisted: z.boolean(),
  lastPassedCount: z.number().int().min(0),
  lastTotalCount: z.number().int().min(0),
  lastRunAt: z.string().nullable(),
  attempts: z.array(LabAttemptRecordSchema),
});

export const PredictionVariantAttemptSchema = z.object({
  selectedOptionId: z.string(),
  reasoningNote: z.string(),
  correct: z.boolean(),
  timestamp: z.string().min(1),
  variantId: z.string().min(1),
});

export const PredictionAttemptSchema = z.object({
  challengeId: z.string().min(1),
  firstAttempt: PredictionVariantAttemptSchema.optional(),
  variants: z.record(z.string(), PredictionVariantAttemptSchema).optional(),
  activeVariantId: z.string().min(1).optional(),
  selectedOptionId: z.string(),
  reasoningNote: z.string(),
  correct: z.boolean(),
  revealed: z.boolean(),
  timestamp: z.string().min(1),
});

export const QuizAttemptSnapshotSchema = z.object({
  selectedOptionId: z.string().min(1),
  correct: z.boolean(),
  timestamp: z.string().min(1),
  variantId: z.string().min(1),
});

export const QuizAttemptSchema = z.object({
  quizId: z.string().min(1),
  objectiveId: z.string().min(1),
  firstAttempt: QuizAttemptSnapshotSchema.optional(),
  variants: z.record(z.string(), QuizAttemptSnapshotSchema).optional(),
  activeVariantId: z.string().min(1).optional(),
  selectedOptionId: z.string().min(1),
  correct: z.boolean(),
  timestamp: z.string().min(1),
});

export const DiagnosticRecordSchema = z.object({
  diagnosticId: z.string().min(1),
  completedAt: z.string().min(1),
  questionAnswers: z.record(z.string(), z.string()),
  questionScore: z.number().int().min(0),
  questionTotal: z.number().int().min(1),
  debugLabPassed: z.boolean(),
  recommendation: z.enum(['strong', 'developing']),
});

export const ReviewHistoryEntrySchema = z.object({
  recallId: z.string().min(1),
  objectiveId: z.string().min(1),
  correct: z.boolean(),
  timestamp: z.string().min(1),
  nextIntervalDays: z.number().int().positive(),
  earlyPractice: z.boolean().optional(),
  source: EvidenceSourceSchema.optional(),
});

export const AxiomProgressStateV1Schema = z.object({
  schemaVersion: z.literal(1),
  updatedAt: z.string().min(1),
  preferences: z.object({
    theme: z.enum(['dark', 'light']),
    reducedMotion: z.boolean(),
  }),
  diagnostic: DiagnosticRecordSchema.nullable(),
  objectives: z.record(z.string(), ObjectiveProgressSchema),
  labs: z.record(z.string(), LabProgressSchema),
  predictions: z.record(z.string(), PredictionAttemptSchema),
  quizzes: z.record(z.string(), QuizAttemptSchema),
  reviewHistory: z.array(ReviewHistoryEntrySchema),
  notes: z.record(z.string(), z.string()),
});

export const UnderstandingVariantAttemptSchema = z.object({
  selectedOptionId: z.string(),
  correct: z.boolean(),
  timestamp: z.string().min(1),
  variantId: z.string().min(1),
  assisted: z.boolean().optional(),
});

export const UnderstandingCheckAttemptSchema = z.object({
  checkId: z.string().min(1),
  objectiveId: z.string().min(1),
  firstAttempt: UnderstandingVariantAttemptSchema.optional(),
  variants: z.record(z.string(), UnderstandingVariantAttemptSchema).optional(),
  activeVariantId: z.string().min(1).optional(),
  rubricExposedBeforeV1: z.boolean().optional(),
  selectedOptionId: z.string(),
  correct: z.boolean(),
  timestamp: z.string().min(1),
});

export const AxiomProgressStateSchema = z.object({
  schemaVersion: z.literal(2),
  updatedAt: z.string().min(1),
  assessmentSeed: z.string().min(8).optional(),
  preferences: z.object({
    theme: z.enum(['dark', 'light']),
    reducedMotion: z.boolean(),
  }),
  diagnostic: DiagnosticRecordSchema.nullable(),
  objectives: z.record(z.string(), ObjectiveProgressSchema),
  labs: z.record(z.string(), LabProgressSchema),
  predictions: z.record(z.string(), PredictionAttemptSchema),
  quizzes: z.record(z.string(), QuizAttemptSchema),
  understandingChecks: z.record(z.string(), UnderstandingCheckAttemptSchema).optional(),
  evidenceRecords: z.array(EvidenceRecordSchema),
  runtimeEvents: z.array(RuntimeEventSchema),
  reviewHistory: z.array(ReviewHistoryEntrySchema),
  notes: z.record(z.string(), z.string()),
});

export function createAssessmentSeed(): string {
  if (typeof crypto !== 'undefined') {
    if (typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    if (typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  }
  return `seed-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createInitialProgressState(
  now = new Date().toISOString(),
): AxiomProgressState {
  return {
    schemaVersion: 2,
    updatedAt: now,
    assessmentSeed: createAssessmentSeed(),
    preferences: {
      theme: 'light',
      reducedMotion: false,
    },
    diagnostic: null,
    objectives: {},
    labs: {},
    predictions: {},
    quizzes: {},
    understandingChecks: {},
    evidenceRecords: [],
    runtimeEvents: [],
    reviewHistory: [],
    notes: {},
  };
}

function normalizeLabProgress(lab: z.infer<typeof LabProgressSchema>): LabProgress {
  const code = lab.currentCode ?? lab.latestCode ?? '';
  const activeVariantId = lab.activeVariantId ?? 'v1';
  const defaultEvents: AssistanceEventType[] = [];
  if (lab.hintsRevealed > 0) defaultEvents.push('hint');
  if (lab.solutionRevealed) defaultEvents.push('solution_reveal');

  const exposedVariants: Record<string, LabVariantExposure> = lab.exposedVariants
    ? { ...lab.exposedVariants }
    : {};

  if (!exposedVariants[activeVariantId] && (lab.hintsRevealed > 0 || lab.solutionRevealed)) {
    exposedVariants[activeVariantId] = {
      assisted: true,
      assistanceEvents: defaultEvents,
      hintsRevealed: lab.hintsRevealed,
      solutionRevealed: lab.solutionRevealed,
      pitfallViewed: false,
    };
  }

  return {
    ...lab,
    currentCode: code,
    latestCode: code,
    lastTestedSnapshot: lab.lastTestedSnapshot ?? null,
    historicalIndependentPass: lab.historicalIndependentPass ?? null,
    exposedVariants,
    activeVariantId,
  };
}

function normalizeQuizAttempt(quiz: z.infer<typeof QuizAttemptSchema>): QuizAttempt {
  const activeVariantId = quiz.activeVariantId ?? quiz.firstAttempt?.variantId ?? 'v1';
  const firstAttempt = quiz.firstAttempt ?? {
    selectedOptionId: quiz.selectedOptionId,
    correct: quiz.correct,
    timestamp: quiz.timestamp,
    variantId: activeVariantId,
  };
  const variants = quiz.variants
    ? { ...quiz.variants }
    : { [firstAttempt.variantId]: firstAttempt };

  return {
    quizId: quiz.quizId,
    objectiveId: quiz.objectiveId,
    firstAttempt,
    variants,
    activeVariantId,
    selectedOptionId: firstAttempt.selectedOptionId,
    correct: firstAttempt.correct,
    timestamp: firstAttempt.timestamp,
  };
}

function normalizePredictionAttempt(
  pred: z.infer<typeof PredictionAttemptSchema>,
): PredictionAttempt {
  if (!pred.revealed) {
    return pred;
  }
  const activeVariantId = pred.activeVariantId ?? pred.firstAttempt?.variantId ?? 'v1';
  const firstAttempt = pred.firstAttempt ?? {
    selectedOptionId: pred.selectedOptionId,
    reasoningNote: pred.reasoningNote,
    correct: pred.correct,
    timestamp: pred.timestamp,
    variantId: 'v1',
  };
  const variants = pred.variants
    ? { ...pred.variants }
    : { [firstAttempt.variantId]: firstAttempt };

  return {
    challengeId: pred.challengeId,
    firstAttempt,
    variants,
    activeVariantId,
    selectedOptionId: firstAttempt.selectedOptionId,
    reasoningNote: firstAttempt.reasoningNote,
    correct: firstAttempt.correct,
    revealed: pred.revealed,
    timestamp: firstAttempt.timestamp,
  };
}

function normalizeUnderstandingAttempt(
  check: z.infer<typeof UnderstandingCheckAttemptSchema>,
): UnderstandingCheckAttempt {
  if (!check.selectedOptionId) {
    return check;
  }
  const activeVariantId = check.activeVariantId ?? check.firstAttempt?.variantId ?? 'v1';
  const firstAttempt = check.firstAttempt ?? {
    selectedOptionId: check.selectedOptionId,
    correct: check.correct,
    timestamp: check.timestamp,
    variantId: 'v1',
  };
  const variants = check.variants
    ? { ...check.variants }
    : { [firstAttempt.variantId]: firstAttempt };

  return {
    checkId: check.checkId,
    objectiveId: check.objectiveId,
    firstAttempt,
    variants,
    activeVariantId,
    rubricExposedBeforeV1: check.rubricExposedBeforeV1,
    selectedOptionId: firstAttempt.selectedOptionId,
    correct: firstAttempt.correct,
    timestamp: firstAttempt.timestamp,
  };
}

function normalizeV2State(parsed: z.infer<typeof AxiomProgressStateSchema>): AxiomProgressState {
  const labs: Record<string, LabProgress> = {};
  for (const [id, lab] of Object.entries(parsed.labs)) {
    labs[id] = normalizeLabProgress(lab);
  }
  const quizzes: Record<string, QuizAttempt> = {};
  for (const [id, quiz] of Object.entries(parsed.quizzes)) {
    quizzes[id] = normalizeQuizAttempt(quiz);
  }
  const predictions: Record<string, PredictionAttempt> = {};
  for (const [id, pred] of Object.entries(parsed.predictions)) {
    predictions[id] = normalizePredictionAttempt(pred);
  }
  const understandingChecks: Record<string, UnderstandingCheckAttempt> = {};
  for (const [id, uc] of Object.entries(parsed.understandingChecks ?? {})) {
    understandingChecks[id] = normalizeUnderstandingAttempt(uc);
  }
  return {
    ...parsed,
    assessmentSeed: parsed.assessmentSeed ?? createAssessmentSeed(),
    predictions,
    understandingChecks,
    labs,
    quizzes,
  };
}

/**
 * Migrates Sprint 0 v1 progress payloads cleanly to v2 without fabricating
 * independent implementation or retention evidence records (M-3).
 */
export function migrateV1ToV2(raw: unknown): AxiomProgressState {
  const parsedV2 = AxiomProgressStateSchema.safeParse(raw);
  if (parsedV2.success) {
    return normalizeV2State(parsedV2.data);
  }

  const parsedV1 = AxiomProgressStateV1Schema.safeParse(raw);
  if (!parsedV1.success) {
    const firstIssue = parsedV1.error.issues[0];
    throw new Error(
      `Unsupported or corrupt progress payload${
        firstIssue ? ` at ${firstIssue.path.join('.')}: ${firstIssue.message}` : '.'
      }`,
    );
  }

  const v1: AxiomProgressStateV1 = parsedV1.data as AxiomProgressStateV1;

  const labs: Record<string, LabProgress> = {};
  for (const [labId, lab] of Object.entries(v1.labs)) {
    const code = lab.currentCode ?? lab.latestCode ?? '';
    const assistanceEvents: AssistanceEventType[] = [];
    if (lab.hintsRevealed > 0) assistanceEvents.push('hint');
    if (lab.solutionRevealed) assistanceEvents.push('solution_reveal');

    labs[labId] = {
      ...lab,
      currentCode: code,
      latestCode: code,
      lastTestedSnapshot: null,
      // Never fabricate historicalIndependentPass from unverified v1 snapshots
      historicalIndependentPass: null,
      activeVariantId: 'v1',
      exposedVariants: {
        v1: {
          assisted: lab.hintsRevealed > 0 || lab.solutionRevealed,
          assistanceEvents,
          hintsRevealed: lab.hintsRevealed,
          solutionRevealed: lab.solutionRevealed,
          pitfallViewed: false,
        },
      },
    };
  }

  const quizzes: Record<string, QuizAttempt> = {};
  for (const [quizId, q] of Object.entries(v1.quizzes)) {
    const firstAttempt = {
      selectedOptionId: q.selectedOptionId,
      correct: q.correct,
      timestamp: q.timestamp,
      variantId: 'v1',
    };
    quizzes[quizId] = {
      quizId: q.quizId,
      objectiveId: q.objectiveId,
      firstAttempt,
      variants: { v1: firstAttempt },
      activeVariantId: 'v1',
      selectedOptionId: q.selectedOptionId,
      correct: q.correct,
      timestamp: q.timestamp,
    };
  }

  const objectives: Record<string, ObjectiveProgress> = {};
  for (const [objId, obj] of Object.entries(v1.objectives)) {
    const hadPriorActivity =
      obj.attempts > 0 ||
      obj.status !== 'unattempted' ||
      obj.independentPasses > 0 ||
      obj.assistedPasses > 0;
    const hadDemonstrated = obj.status === 'demonstrated' || obj.independentPasses > 0;

    objectives[objId] = {
      ...obj,
      historicalAttainment: hadDemonstrated,
      currentReadiness:
        obj.status === 'demonstrated'
          ? 'demonstrated'
          : obj.status === 'learning'
            ? 'learning'
            : 'unattempted',
      needsReview: false,
      needsReviewReason: null,
      legacyUnverified: hadPriorActivity,
      dimensions: {
        recognition: false,
        understanding: false,
        implementation: false,
        transfer: false,
        retention: false,
      },
    };
  }

  const predictions: Record<string, PredictionAttempt> = {};
  for (const [predId, p] of Object.entries(v1.predictions)) {
    predictions[predId] = normalizePredictionAttempt(p);
  }

  return {
    schemaVersion: 2,
    updatedAt: v1.updatedAt,
    assessmentSeed: createAssessmentSeed(),
    preferences: v1.preferences,
    diagnostic: v1.diagnostic,
    objectives,
    labs,
    predictions,
    quizzes,
    understandingChecks: {},
    // Never fabricate evidenceRecords during v1 -> v2 migration
    evidenceRecords: [],
    runtimeEvents: [],
    reviewHistory: v1.reviewHistory,
    notes: v1.notes,
  };
}
