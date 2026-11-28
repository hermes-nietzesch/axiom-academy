export type ThemeMode = 'dark' | 'light';

export type ObjectiveMasteryStatus =
  | 'unattempted'
  | 'learning'
  | 'demonstrated'
  | 'review_due';

export interface ObjectiveProgress {
  objectiveId: string;
  status: 'unattempted' | 'learning' | 'demonstrated';
  attempts: number;
  independentPasses: number;
  assistedPasses: number;
  hintsUsedTotal: number;
  solutionRevealedCount: number;
  lastPracticedAt: string | null;
  lastIndependentPassAt: string | null;
  reviewStepIndex: number;
  nextReviewAt: string | null;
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
}

export interface LabProgress {
  labId: string;
  latestCode: string;
  hintsRevealed: number;
  solutionRevealed: boolean;
  passedIndependently: boolean;
  passedAssisted: boolean;
  lastPassedCount: number;
  lastTotalCount: number;
  lastRunAt: string | null;
  attempts: LabAttemptRecord[];
}

export interface PredictionAttempt {
  challengeId: string;
  selectedOptionId: string;
  reasoningNote: string;
  correct: boolean;
  revealed: boolean;
  timestamp: string;
}

export interface QuizAttempt {
  quizId: string;
  objectiveId: string;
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
}

export interface AxiomProgressState {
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
