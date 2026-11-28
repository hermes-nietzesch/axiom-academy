/// <reference lib="webworker" />

import type {
  WorkerOutboundMessage,
  WorkerRunRequest,
} from '../features/python/types';

// Self-hosted Pyodide 0.29.5 WebAssembly distribution (zero third-party CDN requests).
const PYODIDE_INDEX_URL = '/pyodide/v0.29.5/';

interface PyProxyDict {
  get: (key: string) => unknown;
  destroy: () => void;
}

interface PyodideInstance {
  runPythonAsync: (
    code: string,
    options?: { globals?: PyProxyDict },
  ) => Promise<unknown>;
  toPy: (value: unknown) => PyProxyDict;
}

interface WorkerRuntime {
  pyodide: PyodideInstance;
  runUserFn: (code: string, maxChars: number, ns: PyProxyDict) => unknown;
  runCaseFn: (
    userCode: string,
    testCode: string,
    testId: string,
    maxChars: number,
    captureOutput: boolean,
    ns: PyProxyDict,
  ) => unknown;
}

const PYTHON_EXECUTOR_HELPER = `
import io as _io
import json as _json
import sys as _sys
import traceback as _traceback

def _make_axiom_helpers(
    _io_mod,
    _sys_mod,
    _traceback_mod,
    _json_dumps,
    _compile_fn,
    _exec_fn,
    _bool_fn,
    _str_fn,
    _int_fn,
    _type_fn,
    _len_fn,
    _SyntaxError,
    _AssertionError,
    _BaseException,
):
    class _AxiomCappedStream(_io_mod.TextIOBase):
        def __init__(self, limit):
            self.limit = limit
            self.chunks = []
            self.length = 0
            self.truncated = False

        def write(self, s):
            if not s:
                return 0
            if self.length >= self.limit:
                self.truncated = True
                return _len_fn(s)
            remaining = self.limit - self.length
            if _len_fn(s) > remaining:
                self.chunks.append(s[:remaining])
                self.length += remaining
                self.truncated = True
            else:
                self.chunks.append(s)
                self.length += _len_fn(s)
            return _len_fn(s)

        def flush(self):
            pass

        def getvalue(self):
            return "".join(self.chunks)

    class _AxiomDiscardStream(_io_mod.TextIOBase):
        def write(self, s):
            return _len_fn(s) if s else 0

        def flush(self):
            pass

    def _disabled_input(*_args, **_kwargs):
        raise RuntimeError("Interactive input() is disabled in the AXIOM browser runner.")

    def _run_user(code, max_chars, ns):
        limit = _int_fn(max_chars)
        stdout_cap = _AxiomCappedStream(limit)
        stderr_cap = _AxiomCappedStream(limit)
        orig_stdout, orig_stderr = _sys_mod.stdout, _sys_mod.stderr
        _sys_mod.stdout = stdout_cap
        _sys_mod.stderr = stderr_cap
        ns["input"] = _disabled_input

        status = "ok"
        error_message = ""
        try:
            compiled = _compile_fn(code, "<learner_code>", "exec")
            _exec_fn(compiled, ns, ns)
        except _SyntaxError as exc:
            status = "syntax_error"
            error_message = f"{_type_fn(exc).__name__}: {exc}"
            _traceback_mod.print_exception(_type_fn(exc), exc, exc.__traceback__, file=stderr_cap)
        except _BaseException as exc:
            status = "runtime_error"
            error_message = f"{_type_fn(exc).__name__}: {exc}"
            _traceback_mod.print_exception(_type_fn(exc), exc, exc.__traceback__, file=stderr_cap)
        finally:
            _sys_mod.stdout = orig_stdout
            _sys_mod.stderr = orig_stderr

        return _json_dumps({
            "status": status,
            "stdout": stdout_cap.getvalue(),
            "stderr": stderr_cap.getvalue(),
            "truncated": _bool_fn(stdout_cap.truncated or stderr_cap.truncated),
            "errorMessage": error_message,
        })

    def _run_case(user_code, test_code, test_id, max_chars, capture_output, ns):
        limit = _int_fn(max_chars)
        capture = _bool_fn(capture_output)
        stdout_cap = _AxiomCappedStream(limit) if capture else _AxiomDiscardStream()
        stderr_cap = _AxiomCappedStream(limit) if capture else _AxiomDiscardStream()
        orig_stdout, orig_stderr = _sys_mod.stdout, _sys_mod.stderr
        _sys_mod.stdout = stdout_cap
        _sys_mod.stderr = stderr_cap
        ns["input"] = _disabled_input

        user_status = "ok"
        user_error = ""
        passed = False
        case_message = ""

        try:
            compiled_user = _compile_fn(user_code, "<learner_code>", "exec")
            _exec_fn(compiled_user, ns, ns)
        except _SyntaxError as exc:
            user_status = "syntax_error"
            user_error = f"{_type_fn(exc).__name__}: {exc}"
            if capture:
                _traceback_mod.print_exception(_type_fn(exc), exc, exc.__traceback__, file=stderr_cap)
        except _BaseException as exc:
            user_status = "runtime_error"
            user_error = f"{_type_fn(exc).__name__}: {exc}"
            if capture:
                _traceback_mod.print_exception(_type_fn(exc), exc, exc.__traceback__, file=stderr_cap)
        else:
            try:
                compiled_test = _compile_fn(test_code, f"<test:{test_id}>", "exec")
                _exec_fn(compiled_test, ns, ns)
                passed = True
                case_message = "Passed"
            except _AssertionError as exc:
                passed = False
                case_message = _str_fn(exc) or "Assertion failed"
            except _BaseException as exc:
                passed = False
                case_message = f"{_type_fn(exc).__name__}: {exc}"
        finally:
            _sys_mod.stdout = orig_stdout
            _sys_mod.stderr = orig_stderr

        return _json_dumps({
            "userStatus": user_status,
            "userError": user_error,
            "stdout": stdout_cap.getvalue() if capture else "",
            "stderr": stderr_cap.getvalue() if capture else "",
            "truncated": _bool_fn(stdout_cap.truncated or stderr_cap.truncated) if capture else False,
            "id": _str_fn(test_id),
            "passed": passed,
            "message": case_message,
        })

    return _run_user, _run_case

_axiom_run_user, _axiom_run_case = _make_axiom_helpers(
    _io,
    _sys,
    _traceback,
    _json.dumps,
    compile,
    exec,
    bool,
    str,
    int,
    type,
    len,
    SyntaxError,
    AssertionError,
    BaseException,
)
del _make_axiom_helpers
`.trim();

let runtimePromise: Promise<WorkerRuntime> | null = null;

function post(message: WorkerOutboundMessage): void {
  self.postMessage(message);
}

function hardenWorkerGlobals(): void {
  const blocked = [
    'fetch',
    'XMLHttpRequest',
    'WebSocket',
    'EventSource',
    'importScripts',
    'indexedDB',
    'caches',
  ];
  for (const name of blocked) {
    try {
      Object.defineProperty(globalThis, name, {
        value: undefined,
        writable: false,
        configurable: false,
      });
    } catch {
      // Ignore non-configurable host properties
    }
  }
  try {
    if (globalThis.navigator) {
      Object.defineProperty(globalThis.navigator, 'sendBeacon', {
        value: undefined,
        writable: false,
        configurable: false,
      });
    }
  } catch {
    // Ignore non-configurable navigator property
  }
}

async function ensurePyodide(): Promise<WorkerRuntime> {
  if (!runtimePromise) {
    post({
      type: 'status',
      state: 'loading',
      detail: 'Loading Python 3 WebAssembly runtime (v0.29.5)...',
    });
    runtimePromise = (async () => {
      const mod = (await import(
        /* @vite-ignore */ `${PYODIDE_INDEX_URL}pyodide.mjs`
      )) as {
        loadPyodide: (opts: { indexURL: string }) => Promise<PyodideInstance>;
      };
      const pyodide = await mod.loadPyodide({ indexURL: PYODIDE_INDEX_URL });
      hardenWorkerGlobals();

      const helperNs = pyodide.toPy({});
      await pyodide.runPythonAsync(PYTHON_EXECUTOR_HELPER, { globals: helperNs });
      const runUserFn = helperNs.get('_axiom_run_user') as WorkerRuntime['runUserFn'];
      const runCaseFn = helperNs.get('_axiom_run_case') as WorkerRuntime['runCaseFn'];
      helperNs.destroy();

      post({
        type: 'status',
        state: 'ready',
        detail: 'Python 3 runtime ready',
      });
      return { pyodide, runUserFn, runCaseFn };
    })().catch((err) => {
      runtimePromise = null;
      throw err;
    });
  }
  return runtimePromise;
}

self.onmessage = async (event: MessageEvent<WorkerRunRequest>) => {
  const { type, requestId, script, code, tests, maxOutputChars } = event.data;
  const startedAt = performance.now();

  try {
    const runtime = await ensurePyodide();

    if (type === 'init') {
      post({
        type: 'result',
        requestId,
        payloadJson: JSON.stringify({ status: 'ok' }),
        durationMs: Math.round(performance.now() - startedAt),
      });
      return;
    }

    if (type === 'run' && typeof code === 'string') {
      post({ type: 'status', state: 'running', detail: 'Executing Python 3...' });
      const execStart = performance.now();
      const ns = runtime.pyodide.toPy({ __name__: '__main__' });
      let payloadJson = '';
      try {
        const raw = runtime.runUserFn(code, maxOutputChars ?? 16384, ns);
        payloadJson = typeof raw === 'string' ? raw : String(raw);
      } finally {
        ns.destroy();
      }
      const durationMs = Math.round(performance.now() - execStart);
      post({ type: 'status', state: 'ready', detail: 'Execution finished' });
      post({ type: 'result', requestId, payloadJson, durationMs });
      return;
    }

    if (type === 'grade' && typeof code === 'string' && Array.isArray(tests)) {
      post({ type: 'status', state: 'running', detail: 'Executing deterministic lab tests...' });
      const execStart = performance.now();
      let overallStatus = 'ok';
      let overallStdout = '';
      let overallStderr = '';
      let overallTruncated = false;
      let overallError = '';
      const cases: Array<{ id: string; passed: boolean; message: string }> = [];

      for (let i = 0; i < tests.length; i += 1) {
        const test = tests[i];
        const caseNs = runtime.pyodide.toPy({ __name__: '__main__' });
        let parsedCase: {
          userStatus: string;
          userError: string;
          stdout: string;
          stderr: string;
          truncated: boolean;
          id: string;
          passed: boolean;
          message: string;
        };
        try {
          const rawCase = runtime.runCaseFn(
            code,
            test.code,
            test.id,
            maxOutputChars ?? 16384,
            i === 0,
            caseNs,
          );
          parsedCase = JSON.parse(typeof rawCase === 'string' ? rawCase : String(rawCase));
        } finally {
          caseNs.destroy();
        }

        if (i === 0) {
          overallStdout = parsedCase.stdout || '';
          overallStderr = parsedCase.stderr || '';
          overallTruncated = Boolean(parsedCase.truncated);
          if (parsedCase.userStatus !== 'ok') {
            overallStatus = parsedCase.userStatus;
            overallError = parsedCase.userError || 'Execution failed';
            for (const t of tests) {
              cases.push({
                id: t.id,
                passed: false,
                message: `Skipped due to ${overallStatus}: ${overallError}`,
              });
            }
            break;
          }
        }

        if (parsedCase.userStatus !== 'ok') {
          cases.push({
            id: test.id,
            passed: false,
            message: parsedCase.userError || 'Execution failed',
          });
        } else {
          cases.push({
            id: parsedCase.id,
            passed: Boolean(parsedCase.passed),
            message: parsedCase.message,
          });
        }
      }

      const durationMs = Math.round(performance.now() - execStart);
      post({ type: 'status', state: 'ready', detail: 'Grading finished' });
      post({
        type: 'result',
        requestId,
        payloadJson: JSON.stringify({
          status: overallStatus,
          stdout: overallStdout,
          stderr: overallStderr,
          truncated: overallTruncated,
          errorMessage: overallError,
          cases,
        }),
        durationMs,
      });
      return;
    }

    if (!script) {
      throw new Error('Missing Python execution payload.');
    }

    post({ type: 'status', state: 'running', detail: 'Executing Python 3...' });
    const execStart = performance.now();
    const isolatedNs = runtime.pyodide.toPy({});
    let payloadJson = '';
    try {
      const rawResult = await runtime.pyodide.runPythonAsync(script, {
        globals: isolatedNs,
      });
      payloadJson = typeof rawResult === 'string' ? rawResult : String(rawResult);
    } finally {
      isolatedNs.destroy();
    }
    const durationMs = Math.round(performance.now() - execStart);

    post({ type: 'status', state: 'ready', detail: 'Execution finished' });
    post({
      type: 'result',
      requestId,
      payloadJson,
      durationMs,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    post({ type: 'status', state: 'error', detail: message });
    post({
      type: 'error',
      requestId,
      message,
      durationMs: Math.round(performance.now() - startedAt),
    });
  }
};
