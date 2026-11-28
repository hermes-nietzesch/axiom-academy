import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { M01_DIAGNOSTIC, M01_L01 } from '@curriculum/index';
import { buildGradeScript, buildRunScript } from '@/features/python/harness';

function runLocalPython(script: string) {
  const stdout = execFileSync('python', ['-c', script], {
    encoding: 'utf-8',
    timeout: 5000,
  });
  // Last line or full output from python -c? Note: buildRunScript evaluates _json.dumps(...) as final expression,
  // which only prints in interactive/eval mode; wrap print(...) when executing via python -c.
  return stdout;
}

function evalHarnessRun(userCode: string, maxOutputChars = 16384) {
  const script = `${buildRunScript(userCode, maxOutputChars)}\nprint(_json.dumps({"status": _status, "stdout": _stdout_cap.getvalue(), "stderr": _stderr_cap.getvalue(), "truncated": bool(_stdout_cap.truncated or _stderr_cap.truncated), "errorMessage": _error_message}))`;
  const raw = runLocalPython(script).trim();
  return JSON.parse(raw) as {
    status: string;
    stdout: string;
    stderr: string;
    truncated: boolean;
    errorMessage: string;
  };
}

function evalHarnessGrade(
  userCode: string,
  tests: typeof M01_L01.independentExercise[number]['tests'],
  maxOutputChars = 16384,
) {
  const script = `${buildGradeScript(userCode, tests, maxOutputChars)}\nprint(_json.dumps({"status": _status, "stdout": _stdout_cap.getvalue(), "stderr": _stderr_cap.getvalue(), "truncated": bool(_stdout_cap.truncated or _stderr_cap.truncated), "errorMessage": _error_message, "cases": _cases}))`;
  const raw = runLocalPython(script).trim();
  return JSON.parse(raw) as {
    status: string;
    stdout: string;
    stderr: string;
    truncated: boolean;
    errorMessage: string;
    cases: Array<{ id: string; label: string; passed: boolean; message: string }>;
  };
}

describe('M01 Python examples and lab test suites (executed against Python 3)', () => {
  it('runs prediction challenge snippet and matches expected output exactly', () => {
    const res = evalHarnessRun(M01_L01.predictionChallenge.code);
    expect(res.status).toBe('ok');
    expect(res.stdout.trim()).toBe(M01_L01.predictionChallenge.actualOutput);
  });

  it('runs worked example and matches expected output exactly', () => {
    const res = evalHarnessRun(M01_L01.workedExample.code);
    expect(res.status).toBe('ok');
    expect(res.stdout.trim()).toBe(M01_L01.workedExample.expectedOutput);
  });

  it('runs guided practice completed reference cleanly', () => {
    for (const gp of M01_L01.guidedPractice) {
      const res = evalHarnessRun(gp.completedReference);
      expect(res.status).toBe('ok');
    }
  });

  it('runs all narrative code snippets cleanly', () => {
    for (const block of M01_L01.narrativeBlocks) {
      if (block.codeSnippet) {
        const res = evalHarnessRun(block.codeSnippet.code);
        expect(res.status).toBe('ok');
      }
    }
  });

  it('verifies all published labs: starterCode fails tests and solutionCode passes 100%', () => {
    const labs = [...M01_L01.independentExercise, M01_DIAGNOSTIC.debugLab];

    for (const lab of labs) {
      const starterRes = evalHarnessGrade(lab.starterCode, lab.tests);
      expect(starterRes.cases.some((c) => !c.passed)).toBe(true);

      const solRes = evalHarnessGrade(lab.solutionCode, lab.tests);
      expect(solRes.status).toBe('ok');
      expect(solRes.cases.every((c) => c.passed)).toBe(true);
      expect(solRes.stdout.trim()).toBe(lab.expectedOutputs[0]);
    }
  });

  it('caps excessive stdout cleanly via harness', () => {
    const res = evalHarnessRun('print("X" * 5000)', 256);
    expect(res.status).toBe('ok');
    expect(res.truncated).toBe(true);
    expect(res.stdout.length).toBe(256);
  });
});
