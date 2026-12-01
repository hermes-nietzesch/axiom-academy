export type ThemeMode = 'dark' | 'light';

export type ObjectiveMasteryStatus =
  | 'unattempted'
  | 'learning'
  | 'demonstrated'
  | 'review_due';

export type CompetencyDimension =
  | 'recognition'
  | 'understanding'
  | 'implementation'
  | 'transfer'
  | 'retention';

export interface CompetencyDimensionsStatus {
  recognition: boolean;
  understanding: boolean;
  implementation: boolean;
  transfer: boolean;
  retention: boolean;
}

export type EvidenceMode = 'diagnostic' | 'practice' | 'assessment' | 'review';
export type EvidenceSource = 'deterministic' | 'examiner' | 'self_reported';
export type EvidenceOutcome = 'pass' | 'fail';

export type AssistanceEventType =
  | 'hint'
  | 'hint_on_fail'
  | 'pitfall'
  | 'solution_reveal'
  | 'left_assessment';

export interface EvidenceTestSummary {
  passedCount: number;
  totalCount: number;
  status: string;
}

export interface EvidenceRecord {
  id: string;
  objectiveIds: string[];
  itemId: string;
  variantId: string;
  contentVersion: string;
  testVersion: string;
  timestamp: string;
  mode: EvidenceMode;
  evidenceType: CompetencyDimension;
  source: EvidenceSource;
  outcome: EvidenceOutcome;
  assisted: boolean;
  assistanceEvents: AssistanceEventType[];
  codeSnapshot?: string;
  testSummary?: EvidenceTestSummary;
  reasoningText?: string;
  earlyPractice?: boolean;
}

export type RuntimeEventKind =
  | 'stopped'
  | 'timeout'
  | 'init_error'
  | 'worker_error'
  | 'integrity_flagged';

export interface RuntimeEvent {
  id?: string;
  kind: RuntimeEventKind;
  itemId: string;
  timestamp: string;
  detail: string;
}

export interface ObjectiveProgress {
  objectiveId: string;
  status: 'unattempted' | 'learning' | 'demonstrated';
  /** Preserved historical independent mastery flag; failed practice never demotes this. */
  historicalAttainment?: boolean;
  currentReadiness?: 'unattempted' | 'learning' | 'demonstrated' | 'needs_review';
  needsReview?: boolean;
  needsReviewReason?: string | null;
  implementationInvalidated?: boolean;
  /** True when migrated from Sprint 0 v1 without v2 evidenceRecords. */
  legacyUnverified?: boolean;
  dimensions?: CompetencyDimensionsStatus;
  attempts: number;
  independentPasses: number;
  assistedPasses: number;
  hintsUsedTotal: number;
  solutionRevealedCount: number;
  lastPracticedAt: string | null;
  lastIndependentPassAt: string | null;
  reviewStepIndex: number;
  nextReviewAt: string | null;
  lastScheduledReviewWindowAt?: string | null;
}

export interface LabAttemptRecord {
  timestamp: string;
  passedCount: number;
  totalCount: number;
  allPassed: boolean;
  independent: boolean;
  hintsUsed: number;
  solutionRevealed: boolean;
  status: string;
  variantId?: string;
  mode?: EvidenceMode;
  trialSeed?: string;
}

export interface LabTestSnapshot {
  code: string;
  timestamp: string;
  passedCount: number;
  totalCount: number;
  allPassed: boolean;
  status: string;
  testVersion: string;
  mode: EvidenceMode;
  variantId: string;
}

export interface LabIndependentPassRecord {
  code: string;
  timestamp: string;
  variantId: string;
  testVersion: string;
}

export interface LabVariantExposure {
  assisted: boolean;
  assistanceEvents: AssistanceEventType[];
  hintsRevealed: number;
  solutionRevealed: boolean;
  pitfallViewed: boolean;
}

export interface LabProgress {
  labId: string;
  /** Live editable draft code. */
  currentCode?: string;
  /** Convenience mirror of currentCode for backwards-compatible UI reads. */
  latestCode: string;
  /** Exact snapshot of the most recent deterministic test run. */
  lastTestedSnapshot?: LabTestSnapshot | null;
  /** Exact snapshot of the qualifying independent pass (never overwritten with untested edits). */
  historicalIndependentPass?: LabIndependentPassRecord | null;
  /** Per-variant assistance exposure tracking. */
  exposedVariants?: Record<string, LabVariantExposure>;
  activeVariantId?: string;
  hintsRevealed: number;
  solutionRevealed: boolean;
  passedIndependently: boolean;
  passedAssisted: boolean;
  lastPassedCount: number;
  lastTotalCount: number;
  lastRunAt: string | null;
  attempts: LabAttemptRecord[];
}

export interface PredictionVariantAttempt {
  selectedOptionId: string;
  reasoningNote: string;
  correct: boolean;
  timestamp: string;
  variantId: string;
}

export interface PredictionAttempt {
  challengeId: string;
  firstAttempt?: PredictionVariantAttempt;
  variants?: Record<string, PredictionVariantAttempt>;
  activeVariantId?: string;
  selectedOptionId: string;
  reasoningNote: string;
  correct: boolean;
  revealed: boolean;
  timestamp: string;
}

export interface QuizAttemptSnapshot {
  selectedOptionId: string;
  correct: boolean;
  timestamp: string;
  variantId: string;
}

export interface QuizAttempt {
  quizId: string;
  objectiveId: string;
  /** Locked first attempt; retries on revealed items never overwrite this. */
  firstAttempt?: QuizAttemptSnapshot;
  variants?: Record<string, QuizAttemptSnapshot>;
  activeVariantId?: string;
  /** Convenience mirrors of firstAttempt for backwards-compatible UI reads. */
  selectedOptionId: string;
  correct: boolean;
  timestamp: string;
}

export interface DiagnosticRecord {
  diagnosticId: string;
  completedAt: string;
  questionAnswers: Record<string, string>;
  questionScore: number;
  questionTotal: number;
  debugLabPassed: boolean;
  recommendation: 'strong' | 'developing';
}

export interface ReviewHistoryEntry {
  recallId: string;
  objectiveId: string;
  correct: boolean;
  timestamp: string;
  nextIntervalDays: number;
  earlyPractice?: boolean;
  source?: EvidenceSource;
}

export interface QuarantinedProgressRecord {
  raw: string;
  source: 'localStorage' | 'indexedDB';
  error: string;
  timestamp: string;
}

export interface AxiomProgressStateV1 {
  schemaVersion: 1;
  updatedAt: string;
  preferences: {
    theme: ThemeMode;
    reducedMotion: boolean;
  };
  diagnostic: DiagnosticRecord | null;
  objectives: Record<string, ObjectiveProgress>;
  labs: Record<string, LabProgress>;
  predictions: Record<string, PredictionAttempt>;
  quizzes: Record<string, QuizAttempt>;
  reviewHistory: ReviewHistoryEntry[];
  notes: Record<string, string>;
}

export interface UnderstandingVariantAttempt {
  selectedOptionId: string;
  correct: boolean;
  timestamp: string;
  variantId: string;
  assisted?: boolean;
}

export interface UnderstandingCheckAttempt {
  checkId: string;
  objectiveId: string;
  firstAttempt?: UnderstandingVariantAttempt;
  variants?: Record<string, UnderstandingVariantAttempt>;
  activeVariantId?: string;
  rubricExposedBeforeV1?: boolean;
  selectedOptionId: string;
  correct: boolean;
  timestamp: string;
}

export interface AxiomProgressState {
  schemaVersion: 2;
  updatedAt: string;
  /** Persistent cryptographic seed for deterministic per-learner option shuffling (B-3). */
  assessmentSeed?: string;
  preferences: {
    theme: ThemeMode;
    reducedMotion: boolean;
  };
  diagnostic: DiagnosticRecord | null;
  objectives: Record<string, ObjectiveProgress>;
  labs: Record<string, LabProgress>;
  predictions: Record<string, PredictionAttempt>;
  quizzes: Record<string, QuizAttempt>;
  understandingChecks?: Record<string, UnderstandingCheckAttempt>;
  evidenceRecords: EvidenceRecord[];
  runtimeEvents: RuntimeEvent[];
  reviewHistory: ReviewHistoryEntry[];
  notes: Record<string, string>;
}
