import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { M01_L01 } from '@curriculum/index';
import {
  createInitialProgressState,
  migrateV1ToV2,
} from '@/features/progress/schema';
import {
  clearAllStoredProgress,
  clearQuarantinedProgress,
  exportProgressJson,
  getQuarantinedProgress,
  LEGACY_LOCAL_STORAGE_KEY,
  loadProgressDetailed,
  LOCAL_STORAGE_KEY,
  parseAndValidateImportJson,
  QUARANTINE_STORAGE_KEY,
  resetStorageCacheForTesting,
  saveProgress,
} from '@/features/progress/storage';
import { ProgressProvider, useProgress } from '@/features/progress/ProgressContext';
import type { AxiomProgressStateV1 } from '@/features/progress/types';
import {
  addDaysIso,
  deriveObjectiveCompetency,
  getEffectiveObjectiveStatus,
  getReviewQueue,
  recordObjectivePractice,
  recordReviewOutcome,
} from '@/features/review/scheduler';

let mockIdbStore: Record<string, unknown> = {};
let mockIdbFailWrite = false;

vi.mock('idb', () => ({
  openDB: vi.fn(async () => ({
    onclose: null,
    onversionchange: null,
    close: vi.fn(),
    get: vi.fn(async (_store: string, key: string) => mockIdbStore[key]),
    put: vi.fn(async (_store: string, value: unknown, key: string) => {
      if (mockIdbFailWrite) {
        throw new Error('IDB QuotaExceededError');
      }
      mockIdbStore[key] = value;
    }),
    delete: vi.fn(async (_store: string, key: string) => {
      delete mockIdbStore[key];
    }),
  })),
}));

function ProgressHarness({
  onContext,
}: {
  onContext: (ctx: ReturnType<typeof useProgress>) => void;
}) {
  const ctx = useProgress();
  onContext(ctx);
  return null;
}

describe('Progress schema v2 migration, storage quarantine, scheduler S-A..S-F, and M-1..M-6 invariants', () => {
  beforeEach(() => {
    localStorage.clear();
    mockIdbStore = {};
    mockIdbFailWrite = false;
    vi.stubGlobal('indexedDB', {});
    resetStorageCacheForTesting();
    vi.restoreAllMocks();
  });

  it('M-3: migrates Sprint 0 v1 to v2 preserving notes, preferences, code, attempts, diagnostic while flagging legacyUnverified without fabricating evidence', () => {
    const v1: AxiomProgressStateV1 = {
      schemaVersion: 1,
      updatedAt: '2026-11-27T10:00:00.000Z',
      preferences: { theme: 'light', reducedMotion: true },
      diagnostic: {
        diagnosticId: 'M01-diagnostic',
        completedAt: '2026-11-27T09:50:00.000Z',
        questionAnswers: { 'M01-DIAG-Q1': 'b' },
        questionScore: 1,
        questionTotal: 3,
        debugLabPassed: true,
        recommendation: 'developing',
      },
      objectives: {
        'M01.L01.OBJ1': {
          objectiveId: 'M01.L01.OBJ1',
          status: 'demonstrated',
          attempts: 2,
          independentPasses: 1,
          assistedPasses: 0,
          hintsUsedTotal: 0,
          solutionRevealedCount: 0,
          lastPracticedAt: '2026-11-27T09:55:00.000Z',
          lastIndependentPassAt: '2026-11-27T09:55:00.000Z',
          reviewStepIndex: 0,
          nextReviewAt: '2026-11-28T09:55:00.000Z',
        },
      },
      labs: {
        'M01-L01-lab1': {
          labId: 'M01-L01-lab1',
          latestCode: 'print("v1 code")',
          hintsRevealed: 0,
          solutionRevealed: false,
          passedIndependently: true,
          passedAssisted: false,
          lastPassedCount: 6,
          lastTotalCount: 6,
          lastRunAt: '2026-11-27T09:55:00.000Z',
          attempts: [
            {
              timestamp: '2026-11-27T09:55:00.000Z',
              passedCount: 6,
              totalCount: 6,
              allPassed: true,
              independent: true,
              hintsUsed: 0,
              solutionRevealed: false,
              status: 'ok',
            },
          ],
        },
      },
      predictions: {},
      quizzes: {
        'M01-L01-Q1': {
          quizId: 'M01-L01-Q1',
          objectiveId: 'M01.L01.OBJ1',
          selectedOptionId: 'b',
          correct: true,
          timestamp: '2026-11-27T09:52:00.000Z',
        },
      },
      reviewHistory: [],
      notes: { 'M01-L01': 'Keep parsed_score immutable.' },
    };

    const v2 = migrateV1ToV2(v1);
    expect(v2.schemaVersion).toBe(2);
    expect(v2.preferences).toEqual({ theme: 'light', reducedMotion: true });
    expect(v2.notes['M01-L01']).toBe('Keep parsed_score immutable.');
    expect(v2.diagnostic?.questionScore).toBe(1);
    expect(v2.labs['M01-L01-lab1'].currentCode).toBe('print("v1 code")');
    expect(v2.labs['M01-L01-lab1'].attempts).toHaveLength(1);
    expect(v2.labs['M01-L01-lab1'].historicalIndependentPass).toBeNull();
    expect(v2.evidenceRecords).toEqual([]);
    expect(v2.objectives['M01.L01.OBJ1'].legacyUnverified).toBe(true);
    expect(v2.objectives['M01.L01.OBJ1'].historicalAttainment).toBe(true);
    expect(v2.objectives['M01.L01.OBJ1'].dimensions?.implementation).toBe(false);
  });

  it('M-4: quarantines corrupt raw storage under axiom_progress_quarantine_v2, compares IDB vs localStorage updatedAt, and surfaces write errors', async () => {
    // 1. Corrupt localStorage JSON is quarantined, not silently wiped
    const corruptRaw = '{corrupt_json_blob: true';
    localStorage.setItem(LOCAL_STORAGE_KEY, corruptRaw);
    const corruptLoad = await loadProgressDetailed();
    expect(localStorage.getItem(LOCAL_STORAGE_KEY)).toBeNull();
    expect(corruptLoad.quarantined).not.toBeNull();
    expect(corruptLoad.quarantined?.raw).toBe(corruptRaw);
    expect(corruptLoad.quarantined?.source).toBe('localStorage');
    expect(getQuarantinedProgress()?.raw).toBe(corruptRaw);
    expect(localStorage.getItem(QUARANTINE_STORAGE_KEY)).toContain('corrupt_json_blob');

    clearQuarantinedProgress();
    expect(getQuarantinedProgress()).toBeNull();

    // 2. Stale IDB vs newer localStorage selects newest updatedAt
    const olderIdb = createInitialProgressState('2026-11-27T08:00:00.000Z');
    olderIdb.notes['M01-L01'] = 'stale idb';
    mockIdbStore['learner'] = olderIdb;

    const newerLs = createInitialProgressState('2026-11-28T10:00:00.000Z');
    newerLs.notes['M01-L01'] = 'newest localStorage';
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(newerLs));

    const resolved1 = await loadProgressDetailed();
    expect(resolved1.state.notes['M01-L01']).toBe('newest localStorage');

    // 3. Stale legacy v1 localStorage vs newer v2 IDB selects newer IDB
    localStorage.clear();
    const olderV1 = { ...createInitialProgressState('2026-11-27T07:00:00.000Z'), schemaVersion: 1, notes: { 'M01-L01': 'older v1' } };
    delete (olderV1 as Record<string, unknown>).evidenceRecords;
    delete (olderV1 as Record<string, unknown>).runtimeEvents;
    localStorage.setItem(LEGACY_LOCAL_STORAGE_KEY, JSON.stringify(olderV1));

    const newerIdb = createInitialProgressState('2026-11-28T12:00:00.000Z');
    newerIdb.notes['M01-L01'] = 'newest idb';
    mockIdbStore['learner'] = newerIdb;

    const resolved2 = await loadProgressDetailed();
    expect(resolved2.state.notes['M01-L01']).toBe('newest idb');

    // 4. Failed storage write returns error and surfaces lastStorageError in ProgressProvider
    mockIdbFailWrite = true;
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    const saveRes = await saveProgress(newerIdb);
    expect(saveRes.ok).toBe(false);
    expect(saveRes.error).toContain('localStorage');
    expect(saveRes.error).toContain('IndexedDB');
    setItemSpy.mockRestore();

    let latestCtx!: ReturnType<typeof useProgress>;
    render(
      React.createElement(
        ProgressProvider,
        null,
        React.createElement(ProgressHarness, {
          onContext: (ctx) => {
            latestCtx = ctx;
          },
        }),
      ),
    );
    await waitFor(() => expect(latestCtx.hydrated).toBe(true));

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    act(() => {
      latestCtx.saveLessonNote('M01-L01', 'Unsaved note');
    });
    await waitFor(() => expect(latestCtx.lastStorageError).toContain('QuotaExceededError'));
  });

  it('S-A & M-6 & H-4: wrong MCQ then retry locks firstAttempt without mastery; diagnostic calibrates only; runtimeEvents do not demote', async () => {
    await clearAllStoredProgress();
    let ctx!: ReturnType<typeof useProgress>;
    render(
      React.createElement(
        ProgressProvider,
        null,
        React.createElement(ProgressHarness, {
          onContext: (c) => {
            ctx = c;
          },
        }),
      ),
    );
    await waitFor(() => expect(ctx.hydrated).toBe(true));

    // S-A: Wrong MCQ answer on v1, then retry with correct option on same v1 -> locked to wrong firstAttempt
    act(() => {
      ctx.submitQuizVariantAnswer({
        quizId: 'M01-L01-Q1',
        objectiveId: 'M01.L01.OBJ1',
        selectedOptionId: 'a',
        correct: false,
        variantId: 'v1',
      });
    });
    act(() => {
      ctx.submitQuizVariantAnswer({
        quizId: 'M01-L01-Q1',
        objectiveId: 'M01.L01.OBJ1',
        selectedOptionId: 'b',
        correct: true,
        variantId: 'v1',
      });
    });

    expect(ctx.state.quizzes['M01-L01-Q1'].firstAttempt?.selectedOptionId).toBe('a');
    expect(ctx.state.quizzes['M01-L01-Q1'].firstAttempt?.correct).toBe(false);
    expect(ctx.state.objectives['M01.L01.OBJ1']?.independentPasses ?? 0).toBe(0);
    expect(ctx.state.objectives['M01.L01.OBJ1']?.status).toBe('learning');

    // M-6: Diagnostic pass leaves lesson objectives and lesson mastery empty
    act(() => {
      ctx.recordLabGrade({
        labId: 'M01-diag-debug',
        code: 'def compute_batch_delta(b, c): return {}',
        objectiveIds: ['M01.L01.OBJ2', 'M01.L01.OBJ5'],
        mode: 'diagnostic',
        result: {
          status: 'ok',
          stdout: '',
          stderr: '',
          truncated: false,
          durationMs: 10,
          allPassed: true,
          passedCount: 4,
          totalCount: 4,
          cases: [],
        },
      });
      ctx.completeDiagnostic({
        diagnosticId: 'M01-diagnostic',
        completedAt: '2026-11-28T10:00:00.000Z',
        questionAnswers: { 'M01-DIAG-Q1': 'b', 'M01-DIAG-Q2': 'c', 'M01-DIAG-Q3': 'b' },
        questionScore: 3,
        questionTotal: 3,
        debugLabPassed: true,
        recommendation: 'strong',
      });
    });

    expect(ctx.state.objectives['M01.L01.OBJ2']).toBeUndefined();
    expect(ctx.state.objectives['M01.L01.OBJ5']).toBeUndefined();
    const obj2Derived = deriveObjectiveCompetency('M01.L01.OBJ2', ctx.state.evidenceRecords);
    expect(obj2Derived.independentDeterministicPasses).toBe(0);
    expect(obj2Derived.dimensions.implementation).toBe(false);

    // B-2 / H-4: One lab pass records `implementation` dimension cleanly; full `demonstrated` requires
    // all required core dimensions (recognition + understanding + implementation + transfer for OBJ2).
    // Passing lab in assessment mode records historicalIndependentPass, and hitting 'stopped' preserves it.
    act(() => {
      ctx.recordLabGrade({
        labId: 'M01-L01-lab1',
        code: 'raw_score = " 78.5 "\nbonus = 6.5\ntarget_score = 85.0\nparsed_score = float(raw_score)\nbaseline_score = parsed_score\nfinal_score = parsed_score + bonus\nexact_target = (final_score == target_score)\nprint(baseline_score, final_score, exact_target)',
        objectiveIds: ['M01.L01.OBJ2'],
        mode: 'assessment',
        variantId: 'v1',
        result: {
          status: 'ok',
          stdout: '78.5 85.0 True',
          stderr: '',
          truncated: false,
          durationMs: 10,
          allPassed: true,
          passedCount: 8,
          totalCount: 8,
          cases: [],
        },
      });
    });
    expect(ctx.state.objectives['M01.L01.OBJ2']?.dimensions?.implementation).toBe(true);
    expect(ctx.state.objectives['M01.L01.OBJ2']?.status).toBe('learning');
    expect(ctx.state.labs['M01-L01-lab1'].historicalIndependentPass).not.toBeNull();

    // Complete remaining required core dimensions for M01.L01.OBJ2 (recognition, understanding, transfer)
    act(() => {
      ctx.submitQuizVariantAnswer({
        quizId: 'M01-L01-Q2',
        objectiveId: 'M01.L01.OBJ2',
        selectedOptionId: 'b',
        correct: true,
        variantId: 'v1',
      });
      ctx.submitPrediction({
        challengeId: 'M01-L01-PRED1',
        selectedOptionId: 'opt-c',
        reasoningNote: '85 is int, "85" is str, float("85") is float.',
        correct: true,
      });
      ctx.recordLabGrade({
        labId: 'M01-L01-lab2',
        code: 'raw_gross_kg = " 14.25 "\ntare_kg = 0.25\nexact_limit_kg = 14.0\ngross_kg = float(raw_gross_kg)\nnet_kg = gross_kg - tare_kg\nat_exact_limit = (net_kg == exact_limit_kg)\nwithin_limit = (net_kg <= exact_limit_kg)\nprint(gross_kg, net_kg, at_exact_limit, within_limit)',
        objectiveIds: ['M01.L01.OBJ2'],
        mode: 'assessment',
        variantId: 'v1',
        result: {
          status: 'ok',
          stdout: '14.25 14.0 True True',
          stderr: '',
          truncated: false,
          durationMs: 10,
          allPassed: true,
          passedCount: 7,
          totalCount: 7,
          cases: [],
        },
      });
    });
    expect(ctx.state.objectives['M01.L01.OBJ2']?.status).toBe('demonstrated');
    expect(ctx.state.objectives['M01.L01.OBJ2']?.historicalAttainment).toBe(true);

    act(() => {
      ctx.recordLabGrade({
        labId: 'M01-L01-lab1',
        code: 'while True:\n    pass',
        objectiveIds: ['M01.L01.OBJ2'],
        mode: 'assessment',
        variantId: 'v1',
        result: {
          status: 'stopped',
          stdout: '',
          stderr: 'Execution stopped by learner',
          truncated: false,
          durationMs: 0,
          allPassed: false,
          passedCount: 0,
          totalCount: 8,
          cases: [],
          errorMessage: 'Execution stopped by learner',
        },
      });
    });

    expect(ctx.state.objectives['M01.L01.OBJ2']?.status).toBe('demonstrated');
    expect(ctx.state.objectives['M01.L01.OBJ2']?.historicalAttainment).toBe(true);
    expect(ctx.state.runtimeEvents).toHaveLength(1);
    expect(ctx.state.runtimeEvents[0].kind).toBe('stopped');
    expect(ctx.state.labs['M01-L01-lab1'].attempts).toHaveLength(1);
  });

  it('S-B..S-F, M-1, M-2: review intervals, early practice, failed practice preservation, and self-reported recall isolation', () => {
    const t0 = '2026-11-27T10:00:00.000Z';

    // S-E / S-F / M-2: Self-reported recall when independentPasses === 0 updates retention ONLY and never grants mastery
    const unverifiedRecall = recordReviewOutcome(undefined, {
      objectiveId: 'M01.L01.OBJ3',
      correct: true,
      source: 'self_reported',
      nowIso: t0,
    });
    expect(unverifiedRecall.updated.status).toBe('learning');
    expect(unverifiedRecall.updated.historicalAttainment).toBe(false);
    expect(unverifiedRecall.updated.independentPasses).toBe(0);
    expect(unverifiedRecall.updated.nextReviewAt).toBeNull();
    expect(unverifiedRecall.updated.dimensions?.retention).toBe(true);
    expect(unverifiedRecall.updated.dimensions?.implementation).toBe(false);

    // Assisted pass keeps objective in learning with no review schedule
    const assisted = recordObjectivePractice(undefined, {
      objectiveId: 'M01.L01.OBJ1',
      passed: true,
      hintsUsed: 1,
      mode: 'practice',
      nowIso: t0,
    });
    expect(assisted.status).toBe('learning');
    expect(assisted.nextReviewAt).toBeNull();

    // Accumulate all required core evidence for M01.L01.OBJ1 -> promotes to demonstrated and schedules 1-day review
    let obj = recordObjectivePractice(assisted, {
      objectiveId: 'M01.L01.OBJ1',
      passed: true,
      hintsUsed: 0,
      mode: 'practice',
      evidenceType: 'recognition',
      nowIso: t0,
    });
    obj = recordObjectivePractice(obj, {
      objectiveId: 'M01.L01.OBJ1',
      passed: true,
      hintsUsed: 0,
      mode: 'practice',
      evidenceType: 'understanding',
      nowIso: t0,
    });
    obj = recordObjectivePractice(obj, {
      objectiveId: 'M01.L01.OBJ1',
      passed: true,
      hintsUsed: 0,
      mode: 'assessment',
      evidenceType: 'implementation',
      nowIso: t0,
    });
    expect(obj.status).toBe('learning');
    obj = recordObjectivePractice(obj, {
      objectiveId: 'M01.L01.OBJ1',
      passed: true,
      hintsUsed: 0,
      mode: 'assessment',
      evidenceType: 'transfer',
      nowIso: t0,
    });
    expect(obj.status).toBe('demonstrated');
    expect(obj.historicalAttainment).toBe(true);
    expect(obj.nextReviewAt).toBe(addDaysIso(t0, 1));
    expect(getEffectiveObjectiveStatus(obj, t0)).toBe('demonstrated');

    // M-1: Failed practice run does NOT demote demonstrated mastery or historicalAttainment
    obj = recordObjectivePractice(obj, {
      objectiveId: 'M01.L01.OBJ1',
      passed: false,
      mode: 'practice',
      evidenceType: 'implementation',
      nowIso: addDaysIso(t0, 0.25),
    });
    expect(obj.status).toBe('demonstrated');
    expect(obj.historicalAttainment).toBe(true);

    // S-B: Early practice before nextReviewAt logs retention without advancing [1,3,7,14,30]
    const early = recordReviewOutcome(obj, {
      objectiveId: 'M01.L01.OBJ1',
      correct: true,
      source: 'self_reported',
      nowIso: addDaysIso(t0, 0.5),
    });
    expect(early.earlyPractice).toBe(true);
    expect(early.nextIntervalDays).toBe(1);
    expect(early.updated.reviewStepIndex).toBe(0);
    expect(early.updated.nextReviewAt).toBe(addDaysIso(t0, 1));

    // S-C: Due review advances [1 -> 3 -> 7 -> 14 -> 30] once per due window
    expect(getEffectiveObjectiveStatus(early.updated, addDaysIso(t0, 1))).toBe('review_due');
    const r1 = recordReviewOutcome(early.updated, {
      objectiveId: 'M01.L01.OBJ1',
      correct: true,
      nowIso: addDaysIso(t0, 1),
    });
    expect(r1.earlyPractice).toBe(false);
    expect(r1.nextIntervalDays).toBe(3);
    expect(r1.updated.reviewStepIndex).toBe(1);
    expect(r1.updated.nextReviewAt).toBe(addDaysIso(addDaysIso(t0, 1), 3));

    const r2 = recordReviewOutcome(r1.updated, {
      objectiveId: 'M01.L01.OBJ1',
      correct: true,
      nowIso: addDaysIso(t0, 4),
    });
    expect(r2.nextIntervalDays).toBe(7);
    expect(r2.updated.reviewStepIndex).toBe(2);

    // S-D: Miss resets to step 0 (1 day) and flags needsReview while keeping historicalAttainment
    const miss = recordReviewOutcome(r2.updated, {
      objectiveId: 'M01.L01.OBJ1',
      correct: false,
      nowIso: addDaysIso(t0, 11),
    });
    expect(miss.nextIntervalDays).toBe(1);
    expect(miss.updated.reviewStepIndex).toBe(0);
    expect(miss.updated.needsReview).toBe(true);
    expect(miss.updated.historicalAttainment).toBe(true);

    // M-2: Failed fresh assessment invalidates implementation; self-reported recall NEVER restores it
    const failedAssessment = recordObjectivePractice(r2.updated, {
      objectiveId: 'M01.L01.OBJ1',
      passed: false,
      mode: 'assessment',
      evidenceType: 'implementation',
      nowIso: addDaysIso(t0, 12),
    });
    expect(failedAssessment.implementationInvalidated).toBe(true);
    expect(failedAssessment.historicalAttainment).toBe(true);
    expect(failedAssessment.needsReview).toBe(true);

    const recallAfterFail = recordReviewOutcome(failedAssessment, {
      objectiveId: 'M01.L01.OBJ1',
      correct: true,
      source: 'self_reported',
      nowIso: addDaysIso(t0, 20),
    });
    expect(recallAfterFail.updated.dimensions?.retention).toBe(true);
    expect(recallAfterFail.updated.status).toBe('learning');
    expect(recallAfterFail.updated.needsReview).toBe(true);
    expect(recallAfterFail.updated.implementationInvalidated).toBe(true);
  });

  it('partitions review queue accurately into dueNow, upcoming, and unscheduled and round-trips v2 JSON', () => {
    const t0 = '2026-11-27T10:00:00.000Z';
    const state = createInitialProgressState(t0);
    let obj1 = recordObjectivePractice(undefined, {
      objectiveId: 'M01.L01.OBJ1',
      passed: true,
      mode: 'practice',
      evidenceType: 'recognition',
      nowIso: t0,
    });
    obj1 = recordObjectivePractice(obj1, {
      objectiveId: 'M01.L01.OBJ1',
      passed: true,
      mode: 'practice',
      evidenceType: 'understanding',
      nowIso: t0,
    });
    obj1 = recordObjectivePractice(obj1, {
      objectiveId: 'M01.L01.OBJ1',
      passed: true,
      mode: 'assessment',
      evidenceType: 'implementation',
      nowIso: t0,
    });
    obj1 = recordObjectivePractice(obj1, {
      objectiveId: 'M01.L01.OBJ1',
      passed: true,
      mode: 'assessment',
      evidenceType: 'transfer',
      nowIso: t0,
    });
    state.objectives['M01.L01.OBJ1'] = obj1;
    state.notes['M01-L01'] = 'Remember float("nan") edge case.';

    const qBefore = getReviewQueue(state, M01_L01.recallItems, t0);
    expect(qBefore.dueNow).toHaveLength(0);
    expect(qBefore.upcoming).toHaveLength(1);
    expect(qBefore.unscheduled).toHaveLength(M01_L01.recallItems.length - 1);

    const qAfterOneDay = getReviewQueue(state, M01_L01.recallItems, addDaysIso(t0, 1));
    expect(qAfterOneDay.dueNow).toHaveLength(1);
    expect(qAfterOneDay.dueNow[0].item.objectiveId).toBe('M01.L01.OBJ1');

    const exported = exportProgressJson(state);
    expect(exported).toContain('"schemaVersion": 2');
    const okResult = parseAndValidateImportJson(exported);
    expect(okResult.ok).toBe(true);
    if (okResult.ok) {
      expect(okResult.state.notes['M01-L01']).toBe('Remember float("nan") edge case.');
    }

    expect(parseAndValidateImportJson('{not valid json').ok).toBe(false);
    expect(parseAndValidateImportJson(JSON.stringify({ schemaVersion: 99 })).ok).toBe(false);
  });
});
