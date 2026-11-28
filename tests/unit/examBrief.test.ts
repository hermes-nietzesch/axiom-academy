import { describe, expect, it } from 'vitest';
import { getModuleById } from '@curriculum/index';
import { createInitialProgressState } from '@/features/progress/schema';
import { buildManualExamBrief } from '@/features/exam/examBrief';
import { recordObjectivePractice } from '@/features/review/scheduler';

describe('Manual ChatGPT exam brief generator', () => {
  it('embeds real mastery statuses, lab code, rubric, and demo notice', () => {
    const mod = getModuleById('M01')!;
    const state = createInitialProgressState('2026-11-27T12:00:00.000Z');
    state.objectives['M01.L01.OBJ1'] = recordObjectivePractice(undefined, {
      objectiveId: 'M01.L01.OBJ1',
      passed: true,
      nowIso: '2026-11-27T12:00:00.000Z',
    });
    state.labs['M01-L01-lab1'] = {
      labId: 'M01-L01-lab1',
      latestCode: 'def evaluate_score_record(m, r, b, c):\n    return {}',
      hintsRevealed: 1,
      solutionRevealed: false,
      passedIndependently: false,
      passedAssisted: true,
      lastPassedCount: 6,
      lastTotalCount: 6,
      lastRunAt: '2026-11-27T12:00:00.000Z',
      attempts: [],
    };

    const brief = buildManualExamBrief(mod, state, '2026-11-27T12:05:00.000Z');
    expect(brief).toContain('no live API examiner');
    expect(brief).toContain('M01.L01.OBJ1');
    expect(brief).toContain('[demonstrated]');
    expect(brief).toContain('PASSED ASSISTED');
    expect(brief).toContain('def evaluate_score_record');
    expect(brief).toContain('Anchored Grading Rubric (100 Points Total)');
  });
});
