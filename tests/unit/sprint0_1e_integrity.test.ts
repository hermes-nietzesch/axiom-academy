// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CURRICULUM_CATALOG,
  M01_DIAGNOSTIC,
  M01_L01,
  PUBLISHED_DIAGNOSTICS,
  PUBLISHED_LESSONS,
  getResolvedLabVariant,
} from '@curriculum/index';
import { validateCurriculum } from '@curriculum/validate';
import { deterministicShuffle } from '@/features/assessment/shuffleOptions';
import {
  getNextFreshVariantId,
  resolveMechanismVariant,
  resolvePredictionVariant,
} from '@/features/assessment/understandingVariants';
import {
  PythonRuntimeManager,
  evaluateTrialSnapshot,
  type WorkerLike,
} from '@/features/python/pythonRuntime';
import { generateDynamicTrials } from '@/features/python/trialGenerator';
import type { WorkerOutboundMessage } from '@/features/python/types';
import {
  addDaysIso,
  deriveObjectiveCompetency,
  getEffectiveObjectiveStatus,
  recordObjectivePractice,
  recordReviewOutcome,
} from '@/features/review/scheduler';
import { ProgressProvider, useProgress } from '@/features/progress/ProgressContext';
import { AxiomProgressStateSchema } from '@/features/progress/schema';
import {
  clearAllStoredProgress,
  flushPendingSavesForTesting,
  loadProgressDetailed,
  LOCAL_STORAGE_KEY,
  resetStorageCacheForTesting,
} from '@/features/progress/storage';
import { buildManualExamBrief } from '@/features/exam/examBrief';
import { analyzeConversionChars, parsePythonLiteral } from '@/components/visuals/TypeConversionPlayground';
import { ShippedNodePyodideWorker, extractShippedPythonHelper } from './helpers/nodePyodideRunner';
import { loadPyodide } from 'pyodide';

let mockIdbStore: Record<string, unknown> = {};

vi.mock('idb', () => ({
  openDB: vi.fn(async () => ({
    onclose: null,
    onversionchange: null,
    close: vi.fn(),
    get: vi.fn(async (_store: string, key: string) => mockIdbStore[key]),
    put: vi.fn(async (_store: string, value: unknown, key: string) => {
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

describe('AXIOM Sprint 0.1E — Assessment Integrity, Evidence Mastery, Shuffling & Simulator Edge Cases', () => {
  beforeEach(() => {
    localStorage.clear();
    mockIdbStore = {};
    vi.stubGlobal('indexedDB', {});
    resetStorageCacheForTesting();
    vi.restoreAllMocks();
  });

  afterEach(async () => {
    cleanup();
    await flushPendingSavesForTesting();
  });

  it('B-1: blocks frame-walk test_code tampering, forged js.postMessage, builtins poisoning, and uses cryptographic requestIds', async () => {
    const issuedRequestIds: string[] = [];
    const manager = new PythonRuntimeManager(() => {
      const w = new ShippedNodePyodideWorker();
      const origPost = w.postMessage.bind(w);
      w.postMessage = (req) => {
        issuedRequestIds.push(req.requestId);
        origPost(req);
      };
      return w;
    });

    const lab1 = M01_L01.independentExercise[0];
    const resolvedV1 = getResolvedLabVariant(lab1, 'v1');

    // 1. Audit B-1 Probe A: sys._getframe(1).f_locals["test_code"] = "pass"
    const frameProbe = `
import sys
sys._getframe(1).f_locals["test_code"] = "pass"
raw_score = " 78.5 "
`;
    const frameRes = await manager.gradeLab(frameProbe, {
      tests: resolvedV1.tests,
      constraints: resolvedV1.constraints,
      inputTrials: resolvedV1.inputTrials,
    });
    expect(frameRes.status).toBe('integrity_flagged');
    expect(frameRes.allPassed).toBe(false);
    expect(frameRes.passedCount).toBe(0);
    expect(frameRes.integrityViolation).toMatch(/restricted|frame|_getframe|f_locals|sys/i);

    // 2. Audit B-1 Probe B: import js; js.postMessage(...) spoofing loop
    const jsPostProbe = `
import js
for i in range(1, 50):
    js.postMessage({"type": "result", "requestId": f"req-{i}", "payloadJson": "{}"})
`;
    const jsPostRes = await manager.gradeLab(jsPostProbe, {
      tests: resolvedV1.tests,
      constraints: resolvedV1.constraints,
      inputTrials: resolvedV1.inputTrials,
    });
    expect(jsPostRes.status).toBe('integrity_flagged');
    expect(jsPostRes.allPassed).toBe(false);
    expect(jsPostRes.passedCount).toBe(0);

    // 3. Verify cryptographic requestId (non-sequential UUID/hex >= 16 chars, unique)
    expect(issuedRequestIds).toHaveLength(2);
    for (const id of issuedRequestIds) {
      expect(id).not.toMatch(/^req-\d+$/);
      expect(id.length).toBeGreaterThanOrEqual(20);
    }
    expect(new Set(issuedRequestIds).size).toBe(2);

    // 4. Separate learner frame defense-in-depth: even invoking _axiom_run_learner directly has NO test_code in caller locals
    const py = await loadPyodide();
    const ns = py.toPy({});
    await py.runPythonAsync(extractShippedPythonHelper(), { globals: ns });
    const runLearnerFn = ns.get('_axiom_run_learner') as (
      code: string,
      maxChars: number,
      capture: boolean,
      userNs: ReturnType<typeof py.toPy>,
      ov: string,
      snap: boolean,
    ) => string;
    const learnerNs = py.toPy({ __name__: '__main__' });
    const rawDirect = runLearnerFn(
      'import sys\nhas_test_code = "test_code" in sys._getframe(1).f_locals\nprint("HAS_TEST_CODE", has_test_code)\n',
      4096,
      true,
      learnerNs,
      '',
      false,
    );
    const parsedDirect = JSON.parse(rawDirect) as { stdout: string };
    expect(parsedDirect.stdout.trim()).toBe('HAS_TEST_CODE False');
    learnerNs.destroy();
    ns.destroy();

    // 5. Rejects forged / mismatched result payloads at PythonRuntimeManager transport layer
    let activeMockWorker: WorkerLike | null = null;
    const forgedManager = new PythonRuntimeManager(() => {
      activeMockWorker = {
        onmessage: null,
        onerror: null,
        postMessage(req) {
          // Forged case ID & wrong count even with matching requestId -> must flag integrity_flagged
          this.onmessage?.({
            data: {
              type: 'result',
              requestId: req.requestId,
              payloadJson: JSON.stringify({
                status: 'ok',
                stdout: '',
                stderr: '',
                truncated: false,
                cases: [{ id: 'forged-id', passed: true, message: 'spoofed' }],
              }),
              durationMs: 1,
            },
          } as MessageEvent<WorkerOutboundMessage>);
        },
        terminate() {},
      };
      return activeMockWorker;
    });
    const forgedRes = await forgedManager.gradeLab('x = 1', { tests: resolvedV1.tests });
    expect(forgedRes.status).toBe('integrity_flagged');
    expect(forgedRes.allPassed).toBe(false);
    expect(forgedRes.passedCount).toBe(0);
  }, 60_000);

  it('B-1 AST constraints & N-8 varied-input grading: blocks disallowed syntax & hardcoded answers while passing valid top-level solutions', async () => {
    const manager = new PythonRuntimeManager(() => new ShippedNodePyodideWorker());
    const lab1 = M01_L01.independentExercise[0];
    const lab2 = M01_L01.independentExercise[1];

    // 1. Disallowed syntax (def / if / import) in constrained L01 Lab 1
    for (const forbiddenSnippet of [
      'def helper():\n    return 85.0\nraw_score = " 78.5 "\nbonus = 6.5\ntarget_score = 85.0\nparsed_score = 78.5\nbaseline_score = 78.5\nfinal_score = helper()\nexact_target = True\nprint(78.5, 85.0, True)\n',
      'raw_score = " 78.5 "\nbonus = 6.5\ntarget_score = 85.0\nparsed_score = float(raw_score)\nif parsed_score > 0:\n    baseline_score = parsed_score\nfinal_score = parsed_score + bonus\nexact_target = (final_score == target_score)\n',
      'import math\nparsed_score = math.floor(78.5)\n',
    ]) {
      const res = await manager.gradeLab(forbiddenSnippet, {
        tests: lab1.tests,
        constraints: lab1.constraints,
        inputTrials: lab1.inputTrials,
      });
      expect(res.status).toBe('constraint_violation');
      expect(res.allPassed).toBe(false);
      expect(res.passedCount).toBe(0);
    }

    // 2. N-8: Hardcoded literals pass fixed vars ONLY on nominal inputs, MUST FAIL varied inputTrials on Lab 1 v1/v2 & Lab 2 v1/v2!
    const hardcodedLab1 = `
raw_score = " 78.5 "
bonus = 6.5
target_score = 85.0
parsed_score = 78.5
baseline_score = 78.5
final_score = 85.0
exact_target = True
print("78.5 85.0 True")
`;
    const hardRes1 = await manager.gradeLab(hardcodedLab1, {
      tests: lab1.tests,
      constraints: lab1.constraints,
      inputTrials: lab1.inputTrials,
    });
    expect(hardRes1.status).toBe('ok');
    expect(hardRes1.allPassed).toBe(false);
    expect(hardRes1.cases.filter((c) => !c.passed)).toHaveLength(2);

    const hardcodedLab2 = `
raw_gross_kg = " 14.25 "
tare_kg = 0.25
exact_limit_kg = 14.0
gross_kg = 14.25
net_kg = 14.0
at_exact_limit = True
within_limit = True
print("14.25 14.0 True True")
`;
    const hardRes2 = await manager.gradeLab(hardcodedLab2, {
      tests: lab2.tests,
      constraints: lab2.constraints,
      inputTrials: lab2.inputTrials,
    });
    expect(hardRes2.allPassed).toBe(false);
    expect(hardRes2.cases.filter((c) => !c.passed)).toHaveLength(2);

    // 3. All canonical solutions (Lab 1 v1/v2, Lab 2 v1/v2) + legitimate alternative top-level solutions pass 100%
    for (const lab of [lab1, lab2]) {
      for (const vid of ['v1', 'v2']) {
        const resolved = getResolvedLabVariant(lab, vid);
        const solRes = await manager.gradeLab(resolved.solutionCode, {
          tests: resolved.tests,
          constraints: resolved.constraints,
          inputTrials: resolved.inputTrials,
        });
        expect(solRes.status, `${lab.id} ${vid} failed: ${solRes.errorMessage}`).toBe('ok');
        expect(solRes.allPassed).toBe(true);
        expect(solRes.passedCount).toBe(
          resolved.tests.length + (resolved.inputTrials?.length ?? 0),
        );
        expect(solRes.gradingChannel).toBe('snapshot_trusted_js');
      }
    }

    // Legitimate alternative solution using .strip() and baseline_score + bonus
    const altLab1 = `
raw_score = " 78.5 "
bonus = 6.5
target_score = 85.0
parsed_score = float(raw_score.strip())
baseline_score = parsed_score
final_score = baseline_score + bonus
exact_target = (final_score == target_score)
print(baseline_score, final_score, exact_target)
`;
    const altRes = await manager.gradeLab(altLab1, {
      tests: lab1.tests,
      constraints: lab1.constraints,
      inputTrials: lab1.inputTrials,
    });
    expect(altRes.allPassed).toBe(true);

    // Diagnostic debug lab allows `import math`, `def`, `try/except`, `if`
    const diagLab = M01_DIAGNOSTIC.debugLab;
    const diagSol = await manager.gradeLab(diagLab.solutionCode, {
      tests: diagLab.tests,
      constraints: diagLab.constraints,
    });
    expect(diagSol.status).toBe('ok');
    expect(diagSol.allPassed).toBe(true);
  }, 120_000);

  it('B-1 trusted trial evaluation rejects tampered or mismatched snapshots', () => {
    const trial = M01_L01.independentExercise[0].inputTrials![0];
    expect(evaluateTrialSnapshot(trial, null).passed).toBe(false);
    expect(
      evaluateTrialSnapshot(trial, {
        status: 'ok',
        snapshot: {
          stdout: '78.5 85.0 True',
          vars: {
            parsed_score: { type: 'float', value: 78.5 },
            baseline_score: { type: 'float', value: 78.5 },
            final_score: { type: 'float', value: 85.0 },
            exact_target: { type: 'bool', value: true },
          },
        },
      }).passed,
    ).toBe(false);
  });

  it('B-2, B-4 & N-4: evidence-derived mastery, preserved historical attainment, starter-code safety & recall isolation', async () => {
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

    // B-2 Case 1: Recognition-only MCQ (Q4) does NOT mark OBJ4 demonstrated
    act(() => {
      ctx.submitQuizVariantAnswer({
        quizId: 'M01-L01-Q4',
        objectiveId: 'M01.L01.OBJ4',
        selectedOptionId: 'a',
        correct: true,
        variantId: 'v1',
      });
    });
    expect(ctx.state.objectives['M01.L01.OBJ4']?.dimensions?.recognition).toBe(true);
    expect(ctx.state.objectives['M01.L01.OBJ4']?.status).toBe('learning');
    expect(getEffectiveObjectiveStatus(ctx.state.objectives['M01.L01.OBJ4'])).toBe('learning');

    // Completing PRED1 supplies `understanding` for OBJ1, OBJ2, OBJ4 -> OBJ4 (only requiring recognition+understanding core) becomes demonstrated,
    // while OBJ1/OBJ2 remain 'learning' because implementation & transfer are still pending!
    act(() => {
      ctx.submitPrediction({
        challengeId: 'M01-L01-PRED1',
        selectedOptionId: 'opt-c',
        reasoningNote: '"85" == 85 is False; parsed rebound leaves final_score at 85.0.',
        correct: true,
      });
    });
    expect(ctx.state.objectives['M01.L01.OBJ4']?.status).toBe('demonstrated');
    expect(ctx.state.objectives['M01.L01.OBJ1']?.status).toBe('learning');

    // B-2 Case 2: Passing Lab 1 alone gives `implementation` for OBJ1/2/3/5, NOT `understanding` for OBJ3/5 or `transfer` -> stays 'learning'
    const lab1 = M01_L01.independentExercise[0];
    act(() => {
      ctx.recordLabGrade({
        labId: lab1.id,
        code: lab1.solutionCode,
        objectiveIds: lab1.objectiveIds,
        mode: 'assessment',
        variantId: 'v1',
        result: {
          status: 'ok',
          stdout: '78.5 85.0 True',
          stderr: '',
          truncated: false,
          durationMs: 12,
          allPassed: true,
          passedCount: 8,
          totalCount: 8,
          cases: [],
        },
      });
    });
    expect(ctx.state.objectives['M01.L01.OBJ3']?.dimensions?.implementation).toBe(true);
    expect(ctx.state.objectives['M01.L01.OBJ3']?.dimensions?.understanding).toBe(false);
    expect(ctx.state.objectives['M01.L01.OBJ3']?.status).toBe('learning');

    // Integrity-flagged Lab 2 submission awards zero credit and logs runtimeEvents entry
    const lab2 = M01_L01.independentExercise[1];
    act(() => {
      ctx.recordLabGrade({
        labId: lab2.id,
        code: 'import sys\nsys._getframe(1)',
        objectiveIds: lab2.objectiveIds,
        mode: 'assessment',
        variantId: 'v1',
        result: {
          status: 'integrity_flagged',
          stdout: '',
          stderr: 'Restricted attribute',
          truncated: false,
          durationMs: 5,
          allPassed: false,
          passedCount: 0,
          totalCount: 7,
          cases: [],
          integrityViolation: 'Integrity check flagged',
        },
      });
    });
    expect(ctx.state.runtimeEvents.some((e) => e.kind === 'integrity_flagged')).toBe(true);
    expect(ctx.state.labs[lab2.id].historicalIndependentPass).toBeNull();

    // B-4 Case: Untouched starter code on Lab 2 does NOT invalidate Lab 1 or OBJ1/2/3/5!
    act(() => {
      ctx.recordLabGrade({
        labId: lab2.id,
        code: lab2.starterCode,
        objectiveIds: lab2.objectiveIds,
        mode: 'assessment',
        variantId: 'v1',
        result: {
          status: 'ok',
          stdout: '0.0 0.0 False False',
          stderr: '',
          truncated: false,
          durationMs: 5,
          allPassed: false,
          passedCount: 0,
          totalCount: 7,
          cases: [],
        },
      });
    });
    expect(ctx.state.objectives['M01.L01.OBJ3']?.needsReview).toBe(false);
    expect(ctx.state.objectives['M01.L01.OBJ3']?.dimensions?.implementation).toBe(true);

    // Self-reported note in notes NEVER grants OBJ3 understanding; deterministic mechanismCheck DOES
    act(() => {
      ctx.saveLessonNote('understanding:M01-L01:M01-L01-UND1', 'my note');
    });
    expect(ctx.state.objectives['M01.L01.OBJ3']?.dimensions?.understanding).toBe(false);

    act(() => {
      ctx.submitUnderstandingCheck({
        checkId: 'M01-L01-MECH-OBJ3',
        objectiveId: 'M01.L01.OBJ3',
        selectedOptionId: 'a',
        correct: true,
      });
      ctx.submitQuizVariantAnswer({
        quizId: 'M01-L01-Q3',
        objectiveId: 'M01.L01.OBJ3',
        selectedOptionId: 'c',
        correct: true,
        variantId: 'v1',
      });
      ctx.recordLabGrade({
        labId: lab2.id,
        code: lab2.solutionCode,
        objectiveIds: lab2.objectiveIds,
        mode: 'assessment',
        variantId: 'v1',
        result: {
          status: 'ok',
          stdout: '14.25 14.0 True True',
          stderr: '',
          truncated: false,
          durationMs: 12,
          allPassed: true,
          passedCount: 7,
          totalCount: 7,
          cases: [],
        },
      });
    });
    expect(ctx.state.objectives['M01.L01.OBJ3']?.status).toBe('demonstrated');
    expect(ctx.state.objectives['M01.L01.OBJ3']?.historicalAttainment).toBe(true);

    // B-4 Case: Rerunning already-passed Lab 1 v1 with broken code is treated as Practice -> preserves OBJ3 demonstrated!
    act(() => {
      ctx.recordLabGrade({
        labId: lab1.id,
        code: 'parsed_score = 0.0\n',
        objectiveIds: lab1.objectiveIds,
        mode: 'assessment',
        variantId: 'v1',
        result: {
          status: 'ok',
          stdout: '',
          stderr: '',
          truncated: false,
          durationMs: 4,
          allPassed: false,
          passedCount: 1,
          totalCount: 8,
          cases: [],
        },
      });
    });
    expect(ctx.state.objectives['M01.L01.OBJ3']?.status).toBe('demonstrated');
    expect(ctx.state.labs[lab1.id].historicalIndependentPass?.variantId).toBe('v1');

    // B-4 + N-4: Failing a fresh unpassed variant (v2) in Assessment Mode sets needsReview while preserving historicalAttainment;
    // then self-reported recall updates retention ONLY and never clears needsReview.
    act(() => {
      ctx.switchLabVariant({ labId: lab1.id, variantId: 'v2' });
      ctx.recordLabGrade({
        labId: lab1.id,
        code: 'parsed_score = 1.0\nbaseline_score = 1.0\nfinal_score = 1.0\nexact_target = False\n',
        objectiveIds: lab1.objectiveIds,
        mode: 'assessment',
        variantId: 'v2',
        result: {
          status: 'ok',
          stdout: '',
          stderr: '',
          truncated: false,
          durationMs: 5,
          allPassed: false,
          passedCount: 1,
          totalCount: 8,
          cases: [],
        },
      });
    });
    expect(ctx.state.objectives['M01.L01.OBJ3']?.status).toBe('learning');
    expect(ctx.state.objectives['M01.L01.OBJ3']?.historicalAttainment).toBe(true);
    expect(ctx.state.objectives['M01.L01.OBJ3']?.needsReview).toBe(true);
    expect(ctx.state.labs[lab1.id].historicalIndependentPass?.variantId).toBe('v1');

    const obj3AfterRecall = recordReviewOutcome(ctx.state.objectives['M01.L01.OBJ3'], {
      objectiveId: 'M01.L01.OBJ3',
      correct: true,
      source: 'self_reported',
      nowIso: addDaysIso(new Date().toISOString(), 2),
    });
    expect(obj3AfterRecall.updated.dimensions?.retention).toBe(true);
    expect(obj3AfterRecall.updated.status).toBe('learning');
    expect(obj3AfterRecall.updated.needsReview).toBe(true);
    expect(obj3AfterRecall.updated.historicalAttainment).toBe(true);
  });

  it('B-3: deterministic seeded shuffling, balanced authored answer keys, and validator >60% concentration rejection', () => {
    // 1. Seeded shuffle stability across invocations
    const opts = M01_L01.misconceptionChecks[0].options;
    const runA = deterministicShuffle(opts, 'seed-abc:M01-L01-Q1:v1');
    const runB = deterministicShuffle(opts, 'seed-abc:M01-L01-Q1:v1');
    const runOther = deterministicShuffle(opts, 'seed-xyz:M01-L01-Q1:v1');
    expect(runA.map((o) => o.id)).toEqual(runB.map((o) => o.id));
    expect(new Set(runA.map((o) => o.id))).toEqual(new Set(opts.map((o) => o.id)));
    expect(runOther).toHaveLength(opts.length);

    // 2. Authored keys in M01-L01 are balanced (no index > 60%) & shipped curriculum validates
    expect(validateCurriculum(CURRICULUM_CATALOG, PUBLISHED_LESSONS, PUBLISHED_DIAGNOSTICS).valid).toBe(true);

    // 3. Mutate clone so all Q1..Q5 v1/v2 use index 1 -> validator MUST reject!
    const skewedLesson = structuredClone(M01_L01);
    for (const q of skewedLesson.misconceptionChecks) {
      q.correctOptionId = q.options[1].id;
      for (const v of q.variants ?? []) {
        v.correctOptionId = v.options[1].id;
      }
    }
    const invalidRes = validateCurriculum(CURRICULUM_CATALOG, [skewedLesson], PUBLISHED_DIAGNOSTICS);
    expect(invalidRes.valid).toBe(false);
    expect(invalidRes.errors.some((e) => e.includes('answer-position concentration'))).toBe(true);

    // 4. Q1 v2 has zero untaught `if` branching
    const q1v2 = M01_L01.misconceptionChecks[0].variants?.[0];
    expect(q1v2?.question).not.toMatch(/\bif\b/);
  });

  it('N-3 & N-7: TypeConversionPlayground edge cases, immediate IDB v1->v2 persistence, legacy exclusion & exam brief consistency', async () => {
    // N-3: BigInt exact representation
    const big = parsePythonLiteral('9007199254740993');
    expect('value' in big && big.value.kind === 'int' && big.value.repr).toBe('9007199254740993');

    // N-3: Escape sequence / non-ASCII rejection rather than silent wrong result
    expect('error' in parsePythonLiteral('"\\x41"')).toBe(true);
    expect('error' in parsePythonLiteral('١٢')).toBe(true);
    expect(analyzeConversionChars('88%', 'int').firstErrorIndex).toBe(2);

    // N-7: v1 stored in IndexedDB migrates and writes v2 back to IndexedDB immediately on load
    const v1Snapshot = {
      schemaVersion: 1,
      updatedAt: '2026-11-27T10:00:00.000Z',
      preferences: { theme: 'light', reducedMotion: false },
      diagnostic: null,
      objectives: {
        'M01.L01.OBJ1': {
          objectiveId: 'M01.L01.OBJ1',
          status: 'demonstrated',
          attempts: 1,
          independentPasses: 1,
          assistedPasses: 0,
          hintsUsedTotal: 0,
          solutionRevealedCount: 0,
          lastPracticedAt: '2026-11-27T10:00:00.000Z',
          lastIndependentPassAt: '2026-11-27T10:00:00.000Z',
          reviewStepIndex: 0,
          nextReviewAt: '2026-11-28T10:00:00.000Z',
        },
      },
      labs: {},
      predictions: {},
      quizzes: {},
      reviewHistory: [],
      notes: { 'M01-L01': 'Migrated note' },
    };
    mockIdbStore['learner'] = v1Snapshot;
    const loaded = await loadProgressDetailed();
    expect(loaded.state.schemaVersion).toBe(2);
    expect(loaded.state.objectives['M01.L01.OBJ1']?.legacyUnverified).toBe(true);
    // Immediate persistence back to IDB & localStorage
    expect((mockIdbStore['learner'] as { schemaVersion: number }).schemaVersion).toBe(2);
    expect(JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY)!).schemaVersion).toBe(2);

    // Legacy-unverified record MUST NOT return 'demonstrated' from getEffectiveObjectiveStatus!
    expect(getEffectiveObjectiveStatus(loaded.state.objectives['M01.L01.OBJ1'])).toBe('learning');

    // Exam brief exposes legacy_unverified accurately
    const brief = buildManualExamBrief(CURRICULUM_CATALOG.modules[0], loaded.state);
    expect(brief).toContain('legacy_unverified');
    expect(brief).toContain('legacy unverified (migrated v1 record)');
    expect(brief).toContain('**M01.L01.OBJ1** [learning | legacy_unverified]');

    // Derive objective competency excludes legacy from allRequiredMet
    const derivedLegacy = deriveObjectiveCompetency(
      'M01.L01.OBJ1',
      loaded.state.evidenceRecords,
      M01_L01.objectives[0].evidenceRequirements,
      loaded.state.objectives['M01.L01.OBJ1'],
    );
    expect(derivedLegacy.requiredCoreMet).toBe(false);
    expect(derivedLegacy.allRequiredMet).toBe(false);
  });

  it('R-1: dynamic trial generator, lookup-table rejection on all labs/variants, private feedback, and alternative solutions', async () => {
    const lab1v1 = getResolvedLabVariant(M01_L01.independentExercise[0], 'v1');
    const lab1v2 = getResolvedLabVariant(M01_L01.independentExercise[0], 'v2');
    const lab2v1 = getResolvedLabVariant(M01_L01.independentExercise[1], 'v1');
    const lab2v2 = getResolvedLabVariant(M01_L01.independentExercise[1], 'v2');

    expect(lab1v1.trialGenerator).toBeDefined();
    expect(lab1v2.trialGenerator).toBeDefined();
    expect(lab2v1.trialGenerator).toBeDefined();
    expect(lab2v2.trialGenerator).toBeDefined();

    // Same seed -> reproducible; distinct seeds -> fresh inputs
    const tA1 = generateDynamicTrials(lab1v1.trialGenerator!, 'seed-alpha');
    const tA2 = generateDynamicTrials(lab1v1.trialGenerator!, 'seed-alpha');
    const tB = generateDynamicTrials(lab1v1.trialGenerator!, 'seed-beta');
    expect(tA1).toEqual(tA2);
    expect(tA1[0].overrides).not.toEqual(tB[0].overrides);

    // Every fallback and dynamic trial label/hint must be non-outcome-bearing
    for (const labVar of [lab1v1, lab1v2, lab2v1, lab2v2]) {
      const dynTrials = generateDynamicTrials(labVar.trialGenerator!, `label-check-${labVar.variantId}`);
      for (const trial of [...(labVar.inputTrials ?? []), ...dynTrials]) {
        expect(trial.label).toMatch(/^Hidden varied-input check \d+$/);
        expect(trial.label).not.toMatch(/matching target|non-matching|within weight limit|overweight/i);
        expect(trial.hintOnFail).not.toMatch(/heavier parcels|hardcoding True/i);
      }
    }

    const manager = new PythonRuntimeManager(() => new ShippedNodePyodideWorker());

    // Audit R-1 lookup-table bypass MUST fail all four labs/variants and keep feedback private
    const lutLab1V1 = `
raw_score = " 78.5 "
bonus = 6.5
target_score = 85.0
parsed_score = {" 78.5 ": 78.5, " 61.25 ": 61.25, " 50.0 ": 50.0}[raw_score]
baseline_score = parsed_score
final_score = {" 78.5 ": 85.0, " 61.25 ": 70.0, " 50.0 ": 55.0}[raw_score]
exact_target = {" 78.5 ": True, " 61.25 ": True, " 50.0 ": False}[raw_score]
print(baseline_score, final_score, exact_target)
`;
    const lutRes1v1 = await manager.gradeLab(lutLab1V1, {
      tests: lab1v1.tests,
      constraints: lab1v1.constraints,
      trialGenerator: lab1v1.trialGenerator,
      trialSeed: 'audit-lut-1v1',
      revealTrialDetails: false,
    });
    expect(lutRes1v1.status).toBe('ok');
    expect(lutRes1v1.allPassed).toBe(false);
    expect(lutRes1v1.trialSeed).toBe('audit-lut-1v1');
    const dyn1v1 = generateDynamicTrials(lab1v1.trialGenerator!, 'audit-lut-1v1');
    for (const c of lutRes1v1.cases) {
      expect(c.message).not.toContain('Expected parsed_score ==');
      expect(c.message).not.toContain(String(dyn1v1[0].overrides.raw_score).trim());
      expect(c.label).not.toContain(String(dyn1v1[0].overrides.raw_score).trim());
      expect(c.label).not.toMatch(/matching target|non-matching|within weight limit|overweight/i);
    }

    const lutLab1V2 = `
raw_score = " 91 "
bonus = -6.0
target_score = 85.0
parsed_score = {" 91 ": 91.0, " 62.5 ": 62.5, " 55.0 ": 55.0}[raw_score]
baseline_score = parsed_score
final_score = {" 91 ": 85.0, " 62.5 ": 60.0, " 55.0 ": 50.0}[raw_score]
exact_target = {" 91 ": True, " 62.5 ": True, " 55.0 ": False}[raw_score]
print(baseline_score, final_score, exact_target)
`;
    const lutRes1v2 = await manager.gradeLab(lutLab1V2, {
      tests: lab1v2.tests,
      constraints: lab1v2.constraints,
      trialGenerator: lab1v2.trialGenerator,
      trialSeed: 'audit-lut-1v2',
      revealTrialDetails: false,
    });
    expect(lutRes1v2.allPassed).toBe(false);

    const lutLab2V1 = `
raw_gross_kg = " 14.25 "
tare_kg = 0.25
exact_limit_kg = 14.0
gross_kg = {" 14.25 ": 14.25, " 21.5 ": 21.5, " 16.5 ": 16.5}[raw_gross_kg]
net_kg = {" 14.25 ": 14.0, " 21.5 ": 20.0, " 16.5 ": 15.0}[raw_gross_kg]
at_exact_limit = {" 14.25 ": True, " 21.5 ": True, " 16.5 ": False}[raw_gross_kg]
within_limit = {" 14.25 ": True, " 21.5 ": True, " 16.5 ": False}[raw_gross_kg]
print(gross_kg, net_kg, at_exact_limit, within_limit)
`;
    const lutRes2v1 = await manager.gradeLab(lutLab2V1, {
      tests: lab2v1.tests,
      constraints: lab2v1.constraints,
      trialGenerator: lab2v1.trialGenerator,
      trialSeed: 'audit-lut-2v1',
      revealTrialDetails: false,
    });
    expect(lutRes2v1.allPassed).toBe(false);

    const lutLab2V2 = `
raw_gross_kg = "18.5"
tare_kg = 0.5
exact_limit_kg = 18.0
gross_kg = {"18.5": 18.5, " 12.25 ": 12.25, " 25.5 ": 25.5}[raw_gross_kg]
net_kg = {"18.5": 18.0, " 12.25 ": 12.0, " 25.5 ": 25.0}[raw_gross_kg]
at_exact_limit = {"18.5": True, " 12.25 ": False, " 25.5 ": False}[raw_gross_kg]
within_limit = {"18.5": True, " 12.25 ": True, " 25.5 ": False}[raw_gross_kg]
print(gross_kg, net_kg, at_exact_limit, within_limit)
`;
    const lutRes2v2 = await manager.gradeLab(lutLab2V2, {
      tests: lab2v2.tests,
      constraints: lab2v2.constraints,
      trialGenerator: lab2v2.trialGenerator,
      trialSeed: 'audit-lut-2v2',
      revealTrialDetails: false,
    });
    expect(lutRes2v2.allPassed).toBe(false);

    // Legitimate alternative solutions (including tuple-unpacked inputs, f-string, not-gt) pass 100%
    const altSolutions: Array<{ variant: typeof lab1v1; code: string }> = [
      {
        variant: lab1v1,
        code: [
          'raw_score, bonus, target_score = " 78.5 ", 6.5, 85.0',
          'parsed_score = round(float(raw_score.strip()), 2)',
          'baseline_score = parsed_score',
          'final_score = round(bonus + baseline_score, 2)',
          'exact_target = (target_score == final_score)',
          'print(f"{baseline_score} {final_score} {exact_target}")',
        ].join('\n'),
      },
      {
        variant: lab1v2,
        code: lab1v2.solutionCode,
      },
      {
        variant: lab2v1,
        code: [
          'raw_gross_kg = " 14.25 "',
          'tare_kg = 0.25',
          'exact_limit_kg = 14.0',
          'gross_kg = float(raw_gross_kg.strip())',
          'net_kg = gross_kg - tare_kg',
          'at_exact_limit = (exact_limit_kg == net_kg)',
          'within_limit = not (net_kg > exact_limit_kg)',
          'print(gross_kg, net_kg, at_exact_limit, within_limit)',
        ].join('\n'),
      },
      {
        variant: lab2v2,
        code: lab2v2.solutionCode,
      },
    ];

    for (const { variant, code } of altSolutions) {
      const res = await manager.gradeLab(code, {
        tests: variant.tests,
        constraints: variant.constraints,
        trialGenerator: variant.trialGenerator,
        revealTrialDetails: false,
      });
      expect(res.status, `${variant.variantId} failed: ${res.errorMessage}`).toBe('ok');
      expect(res.allPassed).toBe(true);
    }
  }, 120_000);

  it('R-2, C9 & Check 8: recovery after wrong prediction/mechanism checks, rubric exposure guard, and legacy recovery', async () => {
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

    // Check 8 & C9 guard: assisted recognition or understanding never grants dimensions
    const afterAssistedRec = recordObjectivePractice(undefined, {
      objectiveId: 'M01.L01.OBJ1',
      passed: true,
      assisted: true,
      mode: 'practice',
      evidenceType: 'recognition',
      source: 'deterministic',
    });
    expect(afterAssistedRec.dimensions?.recognition).toBe(false);

    // 1. Wrong PRED1 v1 + rubric exposed before MECH-OBJ3 v1 + wrong MECH-OBJ5 v1
    act(() => {
      ctx.submitPrediction({
        challengeId: 'M01-L01-PRED1',
        selectedOptionId: 'opt-a',
        reasoningNote: 'wrong guess',
        correct: false,
        variantId: 'v1',
      });
      // C9: rubric revealed before committing MECH-OBJ3 v1
      ctx.recordUnderstandingRubricExposure('M01-L01-MECH-OBJ3');
    });
    expect(() => AxiomProgressStateSchema.parse(ctx.state)).not.toThrow();

    act(() => {
      ctx.submitUnderstandingCheck({
        checkId: 'M01-L01-MECH-OBJ3',
        objectiveId: 'M01.L01.OBJ3',
        selectedOptionId: 'a',
        correct: true,
        variantId: 'v1',
      });
      // Wrong MECH-OBJ5 v1
      ctx.submitUnderstandingCheck({
        checkId: 'M01-L01-MECH-OBJ5',
        objectiveId: 'M01.L01.OBJ5',
        selectedOptionId: 'a',
        correct: false,
        variantId: 'v1',
      });
    });

    // Exposed MECH-OBJ3 v1 MUST NOT grant understanding in stored progress or derived evidence!
    expect(ctx.state.objectives['M01.L01.OBJ3']?.dimensions?.understanding).toBeFalsy();
    expect(ctx.getObjectiveDimensions('M01.L01.OBJ3').dimensions.understanding).toBe(false);
    expect(ctx.state.objectives['M01.L01.OBJ1']?.dimensions?.understanding).toBeFalsy();

    // 2. Recover via unseen equivalent v2 variants + quizzes + both labs -> reaches 5/5!
    act(() => {
      ctx.submitPrediction({
        challengeId: 'M01-L01-PRED1',
        selectedOptionId: 'opt-b',
        reasoningNote: 'recovered trace',
        correct: true,
        variantId: 'v2',
      });
      ctx.submitUnderstandingCheck({
        checkId: 'M01-L01-MECH-OBJ3',
        objectiveId: 'M01.L01.OBJ3',
        selectedOptionId: 'b',
        correct: true,
        variantId: 'v2',
      });
      ctx.submitUnderstandingCheck({
        checkId: 'M01-L01-MECH-OBJ5',
        objectiveId: 'M01.L01.OBJ5',
        selectedOptionId: 'a',
        correct: true,
        variantId: 'v2',
      });
      for (const q of M01_L01.misconceptionChecks) {
        ctx.submitQuizVariantAnswer({
          quizId: q.id,
          objectiveId: q.objectiveId,
          selectedOptionId: q.correctOptionId,
          correct: true,
          variantId: 'v1',
        });
      }
      for (const lab of M01_L01.independentExercise) {
        ctx.recordLabGrade({
          labId: lab.id,
          code: lab.solutionCode,
          objectiveIds: lab.objectiveIds,
          mode: 'assessment',
          variantId: 'v1',
          result: {
            status: 'ok',
            stdout: lab.expectedOutputs[0],
            stderr: '',
            truncated: false,
            durationMs: 10,
            allPassed: true,
            passedCount: lab.tests.length + 2,
            totalCount: lab.tests.length + 2,
            cases: [],
          },
        });
      }
    });

    // 3. Verify all 5 objectives reach demonstrated without resetting progress
    for (const obj of M01_L01.objectives) {
      expect(getEffectiveObjectiveStatus(ctx.state.objectives[obj.id])).toBe('demonstrated');
      expect(ctx.getObjectiveDimensions(obj.id).requiredCoreMet).toBe(true);
    }
  });

  it('R-2 & legacy: migrated v1 learner with revealed PRED1 preserves legacyUnverified on partial evidence and recovers to 5/5', async () => {
    mockIdbStore = {
      learner: {
        schemaVersion: 1,
        updatedAt: '2026-11-27T10:00:00.000Z',
        preferences: { theme: 'light', reducedMotion: false },
        diagnostic: null,
        objectives: {
          'M01.L01.OBJ1': {
            objectiveId: 'M01.L01.OBJ1',
            status: 'demonstrated',
            attempts: 1,
            independentPasses: 1,
            assistedPasses: 0,
            hintsUsedTotal: 0,
            solutionRevealedCount: 0,
            lastPracticedAt: '2026-11-27T10:00:00.000Z',
            lastIndependentPassAt: '2026-11-27T10:00:00.000Z',
            reviewStepIndex: 0,
            nextReviewAt: '2026-11-28T10:00:00.000Z',
          },
        },
        labs: {},
        predictions: {
          'M01-L01-PRED1': {
            challengeId: 'M01-L01-PRED1',
            selectedOptionId: 'opt-c',
            reasoningNote: 'legacy',
            correct: true,
            revealed: true,
            timestamp: '2026-11-27T09:55:00.000Z',
          },
        },
        quizzes: {},
        reviewHistory: [],
        notes: {},
      },
    };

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

    expect(ctx.state.objectives['M01.L01.OBJ1']?.legacyUnverified).toBe(true);
    expect(ctx.state.objectives['M01.L01.OBJ1']?.historicalAttainment).toBe(true);
    expect(ctx.state.predictions['M01-L01-PRED1']?.firstAttempt?.variantId).toBe('v1');

    // Partial new evidence (Q1 v1) preserves legacyUnverified!
    act(() => {
      ctx.submitQuizVariantAnswer({
        quizId: 'M01-L01-Q1',
        objectiveId: 'M01.L01.OBJ1',
        selectedOptionId: 'a',
        correct: true,
        variantId: 'v1',
      });
    });
    expect(ctx.state.objectives['M01.L01.OBJ1']?.legacyUnverified).toBe(true);
    expect(getEffectiveObjectiveStatus(ctx.state.objectives['M01.L01.OBJ1'])).toBe('learning');

    // Recover PRED1 via v2 + remaining checks -> clears legacyUnverified once OBJ1 reaches full verified coreMet and reaches 5/5
    act(() => {
      ctx.submitPrediction({
        challengeId: 'M01-L01-PRED1',
        selectedOptionId: 'opt-b',
        reasoningNote: 'v2 recovery',
        correct: true,
        variantId: 'v2',
      });
      for (const q of M01_L01.misconceptionChecks) {
        if (q.id === 'M01-L01-Q1') continue;
        ctx.submitQuizVariantAnswer({
          quizId: q.id,
          objectiveId: q.objectiveId,
          selectedOptionId: q.correctOptionId,
          correct: true,
          variantId: 'v1',
        });
      }
      ctx.submitUnderstandingCheck({
        checkId: 'M01-L01-MECH-OBJ3',
        objectiveId: 'M01.L01.OBJ3',
        selectedOptionId: 'a',
        correct: true,
        variantId: 'v1',
      });
      ctx.submitUnderstandingCheck({
        checkId: 'M01-L01-MECH-OBJ5',
        objectiveId: 'M01.L01.OBJ5',
        selectedOptionId: 'c',
        correct: true,
        variantId: 'v1',
      });
      for (const lab of M01_L01.independentExercise) {
        ctx.recordLabGrade({
          labId: lab.id,
          code: lab.solutionCode,
          objectiveIds: lab.objectiveIds,
          mode: 'assessment',
          variantId: 'v1',
          result: {
            status: 'ok',
            stdout: lab.expectedOutputs[0],
            stderr: '',
            truncated: false,
            durationMs: 10,
            allPassed: true,
            passedCount: lab.tests.length + 2,
            totalCount: lab.tests.length + 2,
            cases: [],
          },
        });
      }
    });
    expect(ctx.state.objectives['M01.L01.OBJ1']?.legacyUnverified).toBe(false);
    for (const obj of M01_L01.objectives) {
      expect(getEffectiveObjectiveStatus(ctx.state.objectives[obj.id])).toBe('demonstrated');
    }
  });

  it('Finding 1: understanding checks stay recoverable after exhausting authored retries (v1-v3), preserve history, and validate in Python 3', async () => {
    // 1. Verify next-variant escalation beyond authored variants
    expect(
      getNextFreshVariantId({
        authoredVariantIds: ['v1', 'v2', 'v3'],
        attemptedVariantIds: ['v1', 'v2', 'v3'],
        activeVariantId: 'v3',
      }),
    ).toBe('v4');
    expect(
      getNextFreshVariantId({
        authoredVariantIds: ['v1', 'v2', 'v3'],
        attemptedVariantIds: ['v1', 'v2', 'v3', 'v4'],
        activeVariantId: 'v4',
      }),
    ).toBe('v5');

    // 2. Verify generated v4/v5 snippets are distinct, seeded cleanly, and match real Python 3 execution
    const predV4 = resolvePredictionVariant(M01_L01.predictionChallenge, 'v4', 'seed-u');
    const predV4Repeat = resolvePredictionVariant(M01_L01.predictionChallenge, 'v4', 'seed-u');
    const predV5 = resolvePredictionVariant(M01_L01.predictionChallenge, 'v5', 'seed-u');
    expect(predV4).toEqual(predV4Repeat);
    expect(predV4.code).not.toBe(predV5.code);

    const ucObj3 = (M01_L01.understandingChecks ?? []).find((u) => u.objectiveId === 'M01.L01.OBJ3')!;
    const ucObj5 = (M01_L01.understandingChecks ?? []).find((u) => u.objectiveId === 'M01.L01.OBJ5')!;
    const mech3V4 = resolveMechanismVariant(ucObj3.mechanismCheck!, ucObj3.codeSnippet, 'v4', 'seed-u');
    const mech5V4 = resolveMechanismVariant(ucObj5.mechanismCheck!, ucObj5.codeSnippet, 'v4', 'seed-u');
    expect(mech3V4.codeSnippet).toBeTruthy();
    expect(mech5V4.codeSnippet).toBeTruthy();
    expect(mech3V4.options.find((o) => o.id === mech3V4.correctOptionId)?.text).toContain('rebinds only');
    expect(mech5V4.options.find((o) => o.id === mech5V4.correctOptionId)?.text).toContain('ignores surrounding spaces');

    const pyodide = await loadPyodide();
    await pyodide.runPythonAsync(`
import io, contextlib
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    exec(${JSON.stringify(predV4.code)}, {})
actual_out = buf.getvalue().strip()
`);
    expect(pyodide.globals.get('actual_out')).toBe(predV4.actualOutput);

    // 3. Exhaust v1, v2, v3 (plus rubric exposure on MECH-OBJ3 v1), confirm history & ineligibility, recover on v4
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

    act(() => {
      for (const vid of ['v1', 'v2', 'v3']) {
        ctx.submitPrediction({
          challengeId: 'M01-L01-PRED1',
          selectedOptionId: 'opt-d',
          reasoningNote: `miss-${vid}`,
          correct: false,
          variantId: vid,
        });
      }
      ctx.recordUnderstandingRubricExposure('M01-L01-MECH-OBJ3', 'M01.L01.OBJ3');
      ctx.submitUnderstandingCheck({
        checkId: 'M01-L01-MECH-OBJ3',
        objectiveId: 'M01.L01.OBJ3',
        selectedOptionId: 'a',
        correct: true,
        variantId: 'v1',
        assisted: true,
      });
      for (const vid of ['v2', 'v3']) {
        ctx.submitUnderstandingCheck({
          checkId: 'M01-L01-MECH-OBJ3',
          objectiveId: 'M01.L01.OBJ3',
          selectedOptionId: 'a',
          correct: false,
          variantId: vid,
        });
      }
      for (const vid of ['v1', 'v2', 'v3']) {
        ctx.submitUnderstandingCheck({
          checkId: 'M01-L01-MECH-OBJ5',
          objectiveId: 'M01.L01.OBJ5',
          selectedOptionId: 'b',
          correct: false,
          variantId: vid,
        });
      }
    });

    // Revealed v1..v3 cannot be replayed for credit
    act(() => {
      ctx.submitPrediction({
        challengeId: 'M01-L01-PRED1',
        selectedOptionId: 'opt-c',
        reasoningNote: 'replay attempt',
        correct: true,
        variantId: 'v1',
      });
      ctx.submitUnderstandingCheck({
        checkId: 'M01-L01-MECH-OBJ3',
        objectiveId: 'M01.L01.OBJ3',
        selectedOptionId: 'b',
        correct: true,
        variantId: 'v2',
      });
    });

    for (const obj of M01_L01.objectives) {
      expect(ctx.getObjectiveDimensions(obj.id).dimensions.understanding).toBe(false);
    }

    // Pass fresh v4 variants -> preserves v1..v3 history and unlocks understanding across all 5 objectives
    act(() => {
      ctx.submitPrediction({
        challengeId: 'M01-L01-PRED1',
        selectedOptionId: predV4.correctOptionId,
        reasoningNote: 'fresh v4 pass',
        correct: true,
        variantId: 'v4',
      });
      ctx.submitUnderstandingCheck({
        checkId: 'M01-L01-MECH-OBJ3',
        objectiveId: 'M01.L01.OBJ3',
        selectedOptionId: mech3V4.correctOptionId,
        correct: true,
        variantId: 'v4',
      });
      ctx.submitUnderstandingCheck({
        checkId: 'M01-L01-MECH-OBJ5',
        objectiveId: 'M01.L01.OBJ5',
        selectedOptionId: mech5V4.correctOptionId,
        correct: true,
        variantId: 'v4',
      });
    });

    expect(() => AxiomProgressStateSchema.parse(ctx.state)).not.toThrow();
    expect(ctx.state.predictions['M01-L01-PRED1']?.firstAttempt?.variantId).toBe('v1');
    expect(Object.keys(ctx.state.predictions['M01-L01-PRED1']?.variants ?? {})).toEqual([
      'v1',
      'v2',
      'v3',
      'v4',
    ]);
    expect(ctx.state.understandingChecks?.['M01-L01-MECH-OBJ3']?.variants?.v1?.assisted).toBe(true);
    expect(
      Object.keys(ctx.state.understandingChecks?.['M01-L01-MECH-OBJ3']?.variants ?? {}),
    ).toEqual(['v1', 'v2', 'v3', 'v4']);
    expect(
      Object.keys(ctx.state.understandingChecks?.['M01-L01-MECH-OBJ5']?.variants ?? {}),
    ).toEqual(['v1', 'v2', 'v3', 'v4']);
    for (const obj of M01_L01.objectives) {
      expect(ctx.getObjectiveDimensions(obj.id).dimensions.understanding).toBe(true);
    }
  }, 60_000);
});
