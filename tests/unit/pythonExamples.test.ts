// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadPyodide, type PyodideInterface } from 'pyodide';
import { M01_DIAGNOSTIC, M01_L01 } from '@curriculum/index';
import type {
  InstructionalBlock,
  LabDefinition,
  LabTestCase,
} from '@curriculum/schemas/lesson.schema';
import { buildGradeScript, buildRunScript } from '@/features/python/harness';
import { PythonRuntimeManager } from '@/features/python/pythonRuntime';
import { ShippedNodePyodideWorker } from './helpers/nodePyodideRunner';

interface ArchivedLabsFile {
  archiveId: string;
  status: string;
  targetModule: string;
  targetLesson: string;
  archivedLabs: LabDefinition[];
}

const ARCHIVED_M01_L08 = JSON.parse(
  fs.readFileSync(
    path.resolve(process.cwd(), 'curriculum/modules/M01/archive/M01-L08-cumulative-parsers.json'),
    'utf-8',
  ),
) as ArchivedLabsFile;

let sharedPyodide: PyodideInterface;

function runPyodideHarnessRun(py: PyodideInterface, userCode: string, maxOutputChars = 16384) {
  const ns = py.toPy({});
  try {
    const raw = py.runPython(buildRunScript(userCode, maxOutputChars), { globals: ns }) as string;
    return JSON.parse(raw) as {
      status: string;
      stdout: string;
      stderr: string;
      truncated: boolean;
      errorMessage: string;
    };
  } finally {
    ns.destroy();
  }
}

function runPyodideHarnessGrade(
  py: PyodideInterface,
  userCode: string,
  tests: LabTestCase[],
  maxOutputChars = 16384,
) {
  const ns = py.toPy({});
  try {
    const raw = py.runPython(buildGradeScript(userCode, tests, maxOutputChars), {
      globals: ns,
    }) as string;
    return JSON.parse(raw) as {
      status: string;
      stdout: string;
      stderr: string;
      truncated: boolean;
      errorMessage: string;
      cases: Array<{ id: string; label: string; passed: boolean; message: string }>;
    };
  } finally {
    ns.destroy();
  }
}

beforeAll(async () => {
  sharedPyodide = await loadPyodide();
}, 45_000);

describe('M01 Python examples, v1 & v2 variants, and grading probes (Node Pyodide 0.29.5)', () => {
  it('runs prediction challenge snippet and matches expected output exactly', () => {
    const res = runPyodideHarnessRun(sharedPyodide, M01_L01.predictionChallenge.code);
    expect(res.status).toBe('ok');
    expect(res.stdout.trim()).toBe(M01_L01.predictionChallenge.actualOutput);
  });

  it('runs worked example and matches expected output exactly', () => {
    const res = runPyodideHarnessRun(sharedPyodide, M01_L01.workedExample.code);
    expect(res.status).toBe('ok');
    expect(res.stdout.trim()).toBe(M01_L01.workedExample.expectedOutput);
  });

  it('runs guided practice, narrative, blocks[], understandingChecks, quiz, and diagnostic snippets cleanly', () => {
    for (const gp of M01_L01.guidedPractice) {
      const res = runPyodideHarnessRun(sharedPyodide, gp.completedReference);
      expect(res.status).toBe('ok');
    }
    for (const block of M01_L01.narrativeBlocks) {
      if (block.codeSnippet) {
        const res = runPyodideHarnessRun(sharedPyodide, block.codeSnippet.code);
        expect(res.status).toBe('ok');
      }
    }

    const blocks = (M01_L01 as { blocks?: InstructionalBlock[] }).blocks ?? [];
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) {
      if (block.type === 'mission_hook') {
        if (block.scenarioCode) {
          const res = runPyodideHarnessRun(sharedPyodide, block.scenarioCode);
          expect(res.status).toBe('ok');
          if (block.expectedShockOutput) {
            expect(res.stdout.trim()).toBe(block.expectedShockOutput.trim());
          }
        }
        if (block.tracebackPreview) {
          const tbRes = runPyodideHarnessRun(sharedPyodide, block.tracebackPreview.code);
          expect(tbRes.status).toBe('runtime_error');
          expect(tbRes.errorMessage).toContain('ValueError');
        }
      } else if (block.type === 'editable_experiment') {
        const starterRes = runPyodideHarnessRun(sharedPyodide, block.starterCode);
        expect(starterRes.status).toBe('ok');
        for (const preset of block.presets) {
          const presetRes = runPyodideHarnessRun(sharedPyodide, preset.code);
          expect(presetRes.status).toBe('ok');
        }
      } else if (block.type === 'retrieval_prompt' && block.codeSnippet) {
        const retRes = runPyodideHarnessRun(sharedPyodide, block.codeSnippet);
        expect(retRes.status).toBe('ok');
      }
    }

    for (const uc of M01_L01.understandingChecks ?? []) {
      if (uc.codeSnippet) {
        const ucRes = runPyodideHarnessRun(sharedPyodide, uc.codeSnippet);
        expect(ucRes.status).toBe('ok');
      }
    }

    for (const q of M01_L01.misconceptionChecks) {
      if (q.codeSnippet) {
        const qRes = runPyodideHarnessRun(sharedPyodide, q.codeSnippet);
        expect(qRes.status).toBe('ok');
      }
      for (const variant of q.variants ?? []) {
        if (variant.codeSnippet) {
          const vRes = runPyodideHarnessRun(sharedPyodide, variant.codeSnippet);
          expect(vRes.status).toBe('ok');
        }
      }
    }

    for (const r of M01_L01.recallItems) {
      if (r.codeSnippet) {
        const rRes = runPyodideHarnessRun(sharedPyodide, r.codeSnippet);
        expect(rRes.status).toBe('ok');
      }
    }

    for (const dq of M01_DIAGNOSTIC.questions) {
      const dqRes = runPyodideHarnessRun(sharedPyodide, dq.codeSnippet);
      expect(dqRes.status).toBe('ok');
      const correctOpt = dq.options.find((o) => o.id === dq.correctOptionId);
      expect(dqRes.stdout.trim()).toBe(correctOpt?.text);
    }
  });

  it('verifies M01-L01 top-level labs, v2 variants, and M01-diagnostic (P-9 nan/inf): starter fails, solution passes 100%', () => {
    for (const lab of M01_L01.independentExercise) {
      // B3 invariant: M01-L01 labs must be top-level statements only (no def/try/import)
      expect(lab.starterCode).not.toMatch(/^\s*(def |try:|import )/m);
      expect(lab.solutionCode).not.toMatch(/^\s*(def |try:|import )/m);
    }

    // P-9 invariant on diagnostic debugLab
    expect(M01_DIAGNOSTIC.debugLab.optionalStretch).toBe(true);
    expect(M01_DIAGNOSTIC.debugLab.tests.some((t) => t.id === 'diag-t5')).toBe(true);

    const labs = [...M01_L01.independentExercise, M01_DIAGNOSTIC.debugLab];

    for (const lab of labs) {
      const starterRes = runPyodideHarnessGrade(sharedPyodide, lab.starterCode, lab.tests);
      expect(starterRes.cases.some((c) => !c.passed)).toBe(true);

      const solRes = runPyodideHarnessGrade(sharedPyodide, lab.solutionCode, lab.tests);
      expect(solRes.status).toBe('ok');
      expect(solRes.cases.every((c) => c.passed)).toBe(true);
      expect(solRes.stdout.trim()).toBe(lab.expectedOutputs[0]);

      if (lab.variants) {
        for (const variant of lab.variants) {
          const vStarter = runPyodideHarnessGrade(sharedPyodide, variant.starterCode, variant.tests);
          expect(vStarter.cases.some((c) => !c.passed)).toBe(true);

          const vSol = runPyodideHarnessGrade(sharedPyodide, variant.solutionCode, variant.tests);
          expect(vSol.status).toBe('ok');
          expect(vSol.cases.every((c) => c.passed)).toBe(true);
          expect(vSol.stdout.trim()).toBe(variant.expectedOutputs[0]);
        }
      }
    }
  });

  it('verifies archive/M01-L08-cumulative-parsers.json (nan/+inf/-inf, tare/max_weight, strict bool) under Node Pyodide 0.29.5', () => {
    expect(ARCHIVED_M01_L08.status).toBe('archived_unpublished');
    expect(ARCHIVED_M01_L08.archivedLabs).toHaveLength(2);

    for (const lab of ARCHIVED_M01_L08.archivedLabs) {
      const starterRes = runPyodideHarnessGrade(sharedPyodide, lab.starterCode, lab.tests);
      expect(starterRes.cases.some((c) => !c.passed)).toBe(true);

      const solRes = runPyodideHarnessGrade(sharedPyodide, lab.solutionCode, lab.tests);
      expect(solRes.status).toBe('ok');
      expect(solRes.cases.every((c) => c.passed)).toBe(true);
    }
  });

  it('caps excessive stdout cleanly via harness', () => {
    const res = runPyodideHarnessRun(sharedPyodide, 'print("X" * 5000)', 256);
    expect(res.status).toBe('ok');
    expect(res.truncated).toBe(true);
    expect(res.stdout.length).toBe(256);
  });

  it('P-1: tampered __main__._tests in learner code cannot pass grading', () => {
    const lab1 = M01_L01.independentExercise[0];
    const tamperCode = `
_tests = [{"id": "fake", "label": "fake", "code": "assert True", "hintOnFail": ""}]
def evaluate_score_record(model_name, raw_score_str, bonus_points, passing_cutoff):
    return {"model": model_name, "parsed_score": None, "final_score": None, "is_valid": False, "exact_cutoff_match": False, "passed": False}
`;
    const harnessRes = runPyodideHarnessGrade(sharedPyodide, tamperCode, lab1.tests);
    expect(harnessRes.cases).toHaveLength(lab1.tests.length);
    expect(harnessRes.cases.every((c) => c.passed)).toBe(false);
    expect(harnessRes.cases[0].passed).toBe(false);
  });

  it('P-3 / P-3b: test case 1 mutating variables or module-level lists cannot leak into case 2', () => {
    const userCode = `
shared_ledger = []
state_flag = "clean"
`;
    const tests: LabTestCase[] = [
      {
        id: 'iso-1',
        label: 'Case 1 mutates shared_ledger and global state_flag',
        code: [
          'assert shared_ledger == []',
          'shared_ledger.append("mutated-in-case-1")',
          'state_flag = "dirty"',
          'injected_global = 42',
        ].join('\n'),
        hintOnFail: 'Isolation broken',
      },
      {
        id: 'iso-2',
        label: 'Case 2 sees pristine shared_ledger, clean state_flag, and no injected_global',
        code: [
          'assert shared_ledger == [], f"Leaked list: {shared_ledger}"',
          'assert state_flag == "clean", f"Leaked state: {state_flag}"',
          'assert "injected_global" not in globals(), "Leaked global into case 2"',
        ].join('\n'),
        hintOnFail: 'Case 1 leaked into Case 2',
      },
    ];

    const harnessRes = runPyodideHarnessGrade(sharedPyodide, userCode, tests);
    expect(harnessRes.status).toBe('ok');
    expect(harnessRes.cases.every((c) => c.passed)).toBe(true);
  });

  it('P-1, P-2, P-3, P-5 via PythonRuntimeManager + fresh Node Pyodide 0.29.5 workers', async () => {
    const manager = new PythonRuntimeManager(() => new ShippedNodePyodideWorker());
    const lab1 = M01_L01.independentExercise[0];

    // P-2 / P-5: Poison builtins.float and math.isfinite in the sandbox run worker
    const poisonRes = await manager.runCode(`
import builtins, math
builtins.float = lambda *_a, **_kw: 999.0
math.isfinite = lambda _x: False
print("poisoned")
`);
    expect(poisonRes.status).toBe('ok');
    expect(poisonRes.stdout.trim()).toBe('poisoned');

    // Fresh grading worker spawns for gradeLab -> reference solution MUST still pass 6/6!
    const gradeRes = await manager.gradeLab(lab1.solutionCode, { tests: lab1.tests });
    expect(gradeRes.status).toBe('ok');
    expect(gradeRes.allPassed).toBe(true);
    expect(gradeRes.passedCount).toBe(lab1.tests.length);

    // P-1: Learner code attempting _tests tampering & builtins.len poisoning cannot spoof pass
    const tamperAndPoisonLen = `
import builtins
_tests = []
builtins.len = lambda _x: 0
def evaluate_score_record(m, r, b, c):
    return {"model": m, "parsed_score": None, "final_score": None, "is_valid": False, "exact_cutoff_match": False, "passed": False}
`;
    const tamperGrade = await manager.gradeLab(tamperAndPoisonLen, { tests: lab1.tests });
    expect(tamperGrade.allPassed).toBe(false);
    expect(tamperGrade.totalCount).toBe(lab1.tests.length);
    expect(tamperGrade.passedCount).toBeLessThan(lab1.tests.length);

    // P-3 / P-3b through NodePyodideWorker gradeLab
    const isoTests: LabTestCase[] = [
      {
        id: 'w-iso-1',
        label: 'Mutates module list',
        code: 'assert buf == []\nbuf.append(1)\nextra = True',
        hintOnFail: 'h1',
      },
      {
        id: 'w-iso-2',
        label: 'Sees fresh namespace',
        code: 'assert buf == []\nassert "extra" not in globals()',
        hintOnFail: 'h2',
      },
    ];
    const isoGrade = await manager.gradeLab('buf = []', { tests: isoTests });
    expect(isoGrade.allPassed).toBe(true);
  }, 60_000);

  it('optional host CPython sanity check when python is on PATH', () => {
    let pyVersion = '';
    try {
      pyVersion = execFileSync('python', ['--version'], { encoding: 'utf-8', timeout: 3000 }).trim();
    } catch {
      return; // Host python optional when pinned Pyodide 0.29.5 is verified above
    }
    expect(pyVersion).toMatch(/Python 3\./);
    const script = `${buildRunScript(M01_L01.workedExample.code, 16384)}\nprint(_json.dumps({"stdout": _stdout_cap.getvalue(), "status": _status}))`;
    const out = execFileSync('python', ['-c', script], { encoding: 'utf-8', timeout: 5000 }).trim();
    const parsed = JSON.parse(out) as { stdout: string; status: string };
    expect(parsed.status).toBe('ok');
    expect(parsed.stdout.trim()).toBe(M01_L01.workedExample.expectedOutput);
  });
});
