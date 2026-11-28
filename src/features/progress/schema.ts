import { z } from 'zod';
import type { AxiomProgressState } from './types';

export const ObjectiveProgressSchema = z.object({
  objectiveId: z.string().min(1),
  status: z.enum(['unattempted', 'learning', 'demonstrated']),
  attempts: z.number().int().min(0),
  independentPasses: z.number().int().min(0),
  assistedPasses: z.number().int().min(0),
  hintsUsedTotal: z.number().int().min(0),
  solutionRevealedCount: z.number().int().min(0),
  lastPracticedAt: z.string().nullable(),
  lastIndependentPassAt: z.string().nullable(),
  reviewStepIndex: z.number().int().min(0),
  nextReviewAt: z.string().nullable(),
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
});

export const LabProgressSchema = z.object({
  labId: z.string().min(1),
  latestCode: z.string(),
  hintsRevealed: z.number().int().min(0),
  solutionRevealed: z.boolean(),
  passedIndependently: z.boolean(),
  passedAssisted: z.boolean(),
  lastPassedCount: z.number().int().min(0),
  lastTotalCount: z.number().int().min(0),
  lastRunAt: z.string().nullable(),
  attempts: z.array(LabAttemptRecordSchema),
});

export const PredictionAttemptSchema = z.object({
  challengeId: z.string().min(1),
  selectedOptionId: z.string(),
  reasoningNote: z.string(),
  correct: z.boolean(),
  revealed: z.boolean(),
  timestamp: z.string().min(1),
});

export const QuizAttemptSchema = z.object({
  quizId: z.string().min(1),
  objectiveId: z.string().min(1),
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
});

export const AxiomProgressStateSchema = z.object({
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

export function createInitialProgressState(
  now = new Date().toISOString(),
): AxiomProgressState {
  return {
    schemaVersion: 1,
    updatedAt: now,
    preferences: {
      theme: 'dark',
      reducedMotion: false,
    },
    diagnostic: null,
    objectives: {},
    labs: {},
    predictions: {},
    quizzes: {},
    reviewHistory: [],
    notes: {},
  };
}
