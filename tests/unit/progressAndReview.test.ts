import { describe, expect, it } from 'vitest';
import { M01_L01 } from '@curriculum/index';
import { createInitialProgressState } from '@/features/progress/schema';
import {
  exportProgressJson,
  parseAndValidateImportJson,
} from '@/features/progress/storage';
import {
  addDaysIso,
  getEffectiveObjectiveStatus,
  getReviewQueue,
  recordObjectivePractice,
  recordReviewOutcome,
} from '@/features/review/scheduler';

describe('Progress state machine, review scheduler, and JSON portability', () => {
  it('requires independent pass without hints or solution reveal to mark demonstrated', () => {
    const t0 = '2026-11-27T10:00:00.000Z';

    // Assisted pass (hintsUsed = 1) keeps objective in `learning`
    const assisted = recordObjectivePractice(undefined, {
      objectiveId: 'M01.L01.OBJ1',
      passed: true,
      hintsUsed: 1,
      solutionRevealed: false,
      nowIso: t0,
    });
    expect(assisted.status).toBe('learning');
    expect(assisted.assistedPasses).toBe(1);
    expect(assisted.independentPasses).toBe(0);
    expect(assisted.nextReviewAt).toBeNull();

    // Independent pass marks `demonstrated` and schedules 1-day review
    const independent = recordObjectivePractice(assisted, {
      objectiveId: 'M01.L01.OBJ1',
      passed: true,
      hintsUsed: 0,
      solutionRevealed: false,
      nowIso: t0,
    });
    expect(independent.status).toBe('demonstrated');
    expect(independent.independentPasses).toBe(1);
    expect(independent.nextReviewAt).toBe(addDaysIso(t0, 1));
    expect(getEffectiveObjectiveStatus(independent, t0)).toBe('demonstrated');
    expect(getEffectiveObjectiveStatus(independent, addDaysIso(t0, 1))).toBe('review_due');
  });

  it('advances [1, 3, 7, 14, 30] intervals on correct recall and resets to 1 day on miss', () => {
    const t0 = '2026-11-27T10:00:00.000Z';
    let obj = recordObjectivePractice(undefined, {
      objectiveId: 'M01.L01.OBJ2',
      passed: true,
      nowIso: t0,
    });

    const r1 = recordReviewOutcome(obj, {
      objectiveId: 'M01.L01.OBJ2',
      correct: true,
      nowIso: addDaysIso(t0, 1),
    });
    expect(r1.nextIntervalDays).toBe(3);

    const r2 = recordReviewOutcome(r1.updated, {
      objectiveId: 'M01.L01.OBJ2',
      correct: true,
      nowIso: addDaysIso(t0, 4),
    });
    expect(r2.nextIntervalDays).toBe(7);

    const miss = recordReviewOutcome(r2.updated, {
      objectiveId: 'M01.L01.OBJ2',
      correct: false,
      nowIso: addDaysIso(t0, 11),
    });
    expect(miss.nextIntervalDays).toBe(1);
    expect(miss.updated.status).toBe('learning');
    expect(miss.updated.reviewStepIndex).toBe(0);
  });

  it('partitions review queue accurately into dueNow, upcoming, and unscheduled', () => {
    const t0 = '2026-11-27T10:00:00.000Z';
    const state = createInitialProgressState(t0);
    state.objectives['M01.L01.OBJ1'] = recordObjectivePractice(undefined, {
      objectiveId: 'M01.L01.OBJ1',
      passed: true,
      nowIso: t0,
    });

    const qBefore = getReviewQueue(state, M01_L01.recallItems, t0);
    expect(qBefore.dueNow).toHaveLength(0);
    expect(qBefore.upcoming).toHaveLength(1);
    expect(qBefore.unscheduled).toHaveLength(M01_L01.recallItems.length - 1);

    const qAfterOneDay = getReviewQueue(state, M01_L01.recallItems, addDaysIso(t0, 1));
    expect(qAfterOneDay.dueNow).toHaveLength(1);
    expect(qAfterOneDay.dueNow[0].item.objectiveId).toBe('M01.L01.OBJ1');
  });

  it('round-trips progress JSON export/import and rejects malformed imports', () => {
    const state = createInitialProgressState('2026-11-27T10:00:00.000Z');
    state.notes['M01-L01'] = 'Remember float("nan") edge case.';
    const exported = exportProgressJson(state);

    const okResult = parseAndValidateImportJson(exported);
    expect(okResult.ok).toBe(true);
    if (okResult.ok) {
      expect(okResult.state.notes['M01-L01']).toBe('Remember float("nan") edge case.');
    }

    const badJson = parseAndValidateImportJson('{not valid json');
    expect(badJson.ok).toBe(false);

    const badSchema = parseAndValidateImportJson(JSON.stringify({ schemaVersion: 99 }));
    expect(badSchema.ok).toBe(false);
  });
});
