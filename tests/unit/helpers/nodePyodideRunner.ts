import fs from 'node:fs';
import path from 'node:path';
import { loadPyodide, type PyodideInterface } from 'pyodide';
import type { WorkerLike } from '@/features/python/pythonRuntime';
import type { WorkerOutboundMessage, WorkerRunRequest } from '@/features/python/types';

/**
 * Extracts the exact shipped PYTHON_EXECUTOR_HELPER source from public/python-runner.html
 * so unit tests execute the production AST policy, separate learner/grader frames,
 * interpreter-integrity snapshot checks, and AST input-rebind logic directly.
 */
export function extractShippedPythonHelper(): string {
  const html = fs.readFileSync(
    path.resolve(process.cwd(), 'public/python-runner.html'),
    'utf-8',
  );
  const startMarker = '/* AXIOM_PYTHON_HELPER_START */';
  const endMarker = '/* AXIOM_PYTHON_HELPER_END */';
  const startIdx = html.indexOf(startMarker);
  const endIdx = html.indexOf(endMarker);
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    throw new Error('Could not locate AXIOM_PYTHON_HELPER markers in public/python-runner.html');
  }
  const block = html.slice(startIdx + startMarker.length, endIdx);
  const openTick = block.indexOf('\\`');
  const closeTick = block.lastIndexOf('\\`');
  if (openTick === -1 || closeTick <= openTick) {
    throw new Error('Could not extract escaped template literal from PYTHON_EXECUTOR_HELPER');
  }
  return block
    .slice(openTick + 2, closeTick)
    .replace(/\\`/g, '`')
    .trim();
}

export class ShippedNodePyodideWorker implements WorkerLike {
  onmessage: ((event: MessageEvent<WorkerOutboundMessage>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  terminated = false;
  lastPostedRequest:
    | (WorkerRunRequest & { trials?: Array<{ id: string; overrides: Record<string, unknown> }> })
    | null = null;

  private pyReady: Promise<{
    py: PyodideInterface;
    checkAstFn: (code: string, constraintsJson: string) => string;
    runUserFn: (code: string, maxChars: number, ns: ReturnType<PyodideInterface['toPy']>) => string;
    runLearnerFn: (
      userCode: string,
      maxChars: number,
      captureOutput: boolean,
      ns: ReturnType<PyodideInterface['toPy']>,
      overridesJson: string,
      captureSnapshot: boolean,
    ) => string;
    runTestCaseFn: (
      testCode: string,
      testId: string,
      ns: ReturnType<PyodideInterface['toPy']>,
      capturedStdout?: string,
    ) => string;
  }> | null = null;

  private ensureRuntime() {
    if (!this.pyReady) {
      this.pyReady = (async () => {
        const py = await loadPyodide();
        const helperCode = extractShippedPythonHelper();
        const helperNs = py.toPy({});
        await py.runPythonAsync(helperCode, { globals: helperNs });
        const checkAstFn = helperNs.get('_axiom_check_ast_policy') as (
          c: string,
          cj: string,
        ) => string;
        const runUserFn = helperNs.get('_axiom_run_user') as (
          c: string,
          m: number,
          ns: ReturnType<PyodideInterface['toPy']>,
        ) => string;
        const runLearnerFn = helperNs.get('_axiom_run_learner') as (
          c: string,
          m: number,
          cap: boolean,
          ns: ReturnType<PyodideInterface['toPy']>,
          ov: string,
          snap: boolean,
        ) => string;
        const runTestCaseFn = helperNs.get('_axiom_run_test_case') as (
          tc: string,
          tid: string,
          ns: ReturnType<PyodideInterface['toPy']>,
          capturedStdout?: string,
        ) => string;
        helperNs.destroy();
        return { py, checkAstFn, runUserFn, runLearnerFn, runTestCaseFn };
      })();
    }
    return this.pyReady;
  }

  postMessage(
    req: WorkerRunRequest & { trials?: Array<{ id: string; overrides: Record<string, unknown> }> },
  ): void {
    this.lastPostedRequest = req;
    void this.handle(req);
  }

  private async handle(
    req: WorkerRunRequest & { trials?: Array<{ id: string; overrides: Record<string, unknown> }> },
  ): Promise<void> {
    if (this.terminated) return;
    try {
      const rt = await this.ensureRuntime();
      if (this.terminated) return;

      this.onmessage?.({
        data: { type: 'status', state: 'running', detail: 'Running' },
      } as MessageEvent<WorkerOutboundMessage>);

      if (req.type === 'run') {
        const ns = rt.py.toPy({ __name__: '__main__' });
        let payloadJson = '';
        try {
          payloadJson = rt.runUserFn(req.code ?? '', req.maxOutputChars ?? 16384, ns);
        } finally {
          ns.destroy();
        }
        this.onmessage?.({
          data: { type: 'result', requestId: req.requestId, payloadJson, durationMs: 1 },
        } as MessageEvent<WorkerOutboundMessage>);
        return;
      }

      if (req.type === 'grade') {
        const tests = req.tests ?? [];
        const trials = req.trials ?? [];
        const maxChars = req.maxOutputChars ?? 16384;
        const userCode = req.code ?? '';

        const policy = JSON.parse(
          rt.checkAstFn(userCode, JSON.stringify(req.constraints ?? {})),
        ) as {
          status: string;
          integrityViolation?: string;
          constraintViolation?: string;
        };

        if (policy.status === 'integrity_flagged' || policy.status === 'constraint_violation') {
          const msg = policy.integrityViolation || policy.constraintViolation || 'Policy violation';
          this.onmessage?.({
            data: {
              type: 'result',
              requestId: req.requestId,
              payloadJson: JSON.stringify({
                status: policy.status,
                stdout: '',
                stderr: msg,
                truncated: false,
                errorMessage: msg,
                integrityViolation: policy.integrityViolation,
                constraintViolation: policy.constraintViolation,
                cases: tests.map((t) => ({ id: t.id, passed: false, message: msg })),
                trialSnapshots: [],
              }),
              durationMs: 1,
            },
          } as MessageEvent<WorkerOutboundMessage>);
          return;
        }

        let overallStatus = 'ok';
        let overallStdout = '';
        let overallStderr = '';
        let overallTruncated = false;
        let overallError = '';
        let overallIntegrity = '';
        const cases: Array<{ id: string; passed: boolean; message: string }> = [];

        for (let i = 0; i < tests.length; i += 1) {
          const t = tests[i];
          const caseNs = rt.py.toPy({ __name__: '__main__' });
          try {
            const learner = JSON.parse(
              rt.runLearnerFn(userCode, maxChars, i === 0, caseNs, '', false),
            ) as {
              status: string;
              errorMessage: string;
              integrityViolation: string;
              stdout: string;
              stderr: string;
              truncated: boolean;
            };
            if (i === 0) {
              overallStdout = learner.stdout || '';
              overallStderr = learner.stderr || '';
              overallTruncated = Boolean(learner.truncated);
            }
            if (learner.status !== 'ok') {
              if (i === 0 || learner.status === 'integrity_flagged') {
                overallStatus = learner.status;
                overallError = learner.errorMessage || 'Execution failed';
                overallIntegrity = learner.integrityViolation || '';
                if (cases.length === 0) {
                  for (const rem of tests) {
                    cases.push({
                      id: rem.id,
                      passed: false,
                      message:
                        learner.status === 'integrity_flagged'
                          ? overallError
                          : `Skipped due to ${overallStatus}: ${overallError}`,
                    });
                  }
                } else {
                  cases.push({ id: t.id, passed: false, message: overallError });
                }
                break;
              }
              cases.push({ id: t.id, passed: false, message: learner.errorMessage || 'Failed' });
              continue;
            }
            const testRes = JSON.parse(
              rt.runTestCaseFn(t.code, t.id, caseNs, learner.stdout || overallStdout || ''),
            ) as {
              id: string;
              passed: boolean;
              message: string;
            };
            cases.push({
              id: testRes.id,
              passed: Boolean(testRes.passed),
              message: testRes.message,
            });
          } finally {
            caseNs.destroy();
          }
        }

        const trialSnapshots: unknown[] = [];
        if (overallStatus === 'ok' && trials.length > 0) {
          for (const tr of trials) {
            const trNs = rt.py.toPy({ __name__: '__main__' });
            try {
              const trRes = JSON.parse(
                rt.runLearnerFn(
                  userCode,
                  maxChars,
                  true,
                  trNs,
                  JSON.stringify(tr.overrides ?? {}),
                  true,
                ),
              ) as {
                status: string;
                errorMessage: string;
                integrityViolation: string;
                snapshot: unknown;
              };
              if (trRes.status === 'integrity_flagged') {
                overallStatus = 'integrity_flagged';
                overallIntegrity =
                  trRes.integrityViolation || trRes.errorMessage || 'Integrity violation';
                overallError = overallIntegrity;
                break;
              }
              trialSnapshots.push({
                id: tr.id,
                status: trRes.status,
                errorMessage: trRes.errorMessage || '',
                snapshot: trRes.snapshot || null,
              });
            } finally {
              trNs.destroy();
            }
          }
        }

        this.onmessage?.({
          data: {
            type: 'result',
            requestId: req.requestId,
            payloadJson: JSON.stringify({
              status: overallStatus,
              stdout: overallStdout,
              stderr: overallStderr,
              truncated: overallTruncated,
              errorMessage: overallError,
              integrityViolation: overallIntegrity || undefined,
              cases,
              trialSnapshots,
            }),
            durationMs: 1,
          },
        } as MessageEvent<WorkerOutboundMessage>);
      }
    } catch (err) {
      this.onerror?.({
        message: err instanceof Error ? err.message : String(err),
      } as ErrorEvent);
    }
  }

  terminate(): void {
    this.terminated = true;
  }
}
