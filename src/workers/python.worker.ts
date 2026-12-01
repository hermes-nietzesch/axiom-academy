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
  checkAstFn: (code: string, constraintsJson: string) => unknown;
  runUserFn: (code: string, maxChars: number, ns: PyProxyDict) => unknown;
  runLearnerFn: (
    userCode: string,
    maxChars: number,
    captureOutput: boolean,
    ns: PyProxyDict,
    overridesJson: string,
    captureSnapshot: boolean,
  ) => unknown;
  runTestCaseFn: (
    testCode: string,
    testId: string,
    ns: PyProxyDict,
    capturedStdout?: string,
  ) => unknown;
}

const PYTHON_EXECUTOR_HELPER = `
import ast as _ast
import builtins as _builtins
import io as _io
import json as _json
import math as _math
import sys as _sys
import traceback as _traceback

def _make_axiom_helpers(
    _ast_mod,
    _builtins_mod,
    _io_mod,
    _math_mod,
    _sys_mod,
    _traceback_mod,
    _json_loads,
    _json_dumps,
    _compile_fn,
    _exec_fn,
    _bool_fn,
    _str_fn,
    _int_fn,
    _float_fn,
    _type_fn,
    _len_fn,
    _abs_fn,
    _id_fn,
    _repr_fn,
    _isinstance_fn,
    _enumerate_fn,
    _set_fn,
    _dict_fn,
    _SyntaxError,
    _AssertionError,
    _BaseException,
):
    _ALWAYS_FORBIDDEN_NAMES = {
        "_getframe",
        "eval",
        "exec",
        "compile",
        "open",
        "__import__",
        "breakpoint",
        "globals",
        "locals",
        "vars",
        "getattr",
        "setattr",
        "delattr",
        "pyodide",
        "pyodide_js",
        "js",
    }
    _ALWAYS_FORBIDDEN_ATTRS = {
        "_getframe",
        "f_locals",
        "f_globals",
        "f_back",
        "f_builtins",
        "f_code",
        "gi_frame",
        "cr_frame",
        "ag_frame",
        "__subclasses__",
        "__builtins__",
        "__import__",
        "__globals__",
        "__closure__",
        "__code__",
        "__dict__",
    }
    _SENSITIVE_MODULES = {
        "js",
        "pyodide",
        "pyodide_js",
        "ctypes",
        "importlib",
        "sys",
        "inspect",
        "gc",
        "builtins",
        "os",
        "subprocess",
    }
    _CONTROL_FLOW_NODES = [
        _ast_mod.If,
        _ast_mod.IfExp,
        _ast_mod.For,
        _ast_mod.AsyncFor,
        _ast_mod.While,
        _ast_mod.Try,
        _ast_mod.With,
        _ast_mod.AsyncWith,
    ]
    if hasattr(_ast_mod, "TryStar"):
        _CONTROL_FLOW_NODES.append(_ast_mod.TryStar)
    if hasattr(_ast_mod, "Match"):
        _CONTROL_FLOW_NODES.append(_ast_mod.Match)
    _CONTROL_FLOW_TUPLE = tuple(_CONTROL_FLOW_NODES)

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
        def __init__(self, captured_text=""):
            self.captured_text = captured_text

        def write(self, s):
            return _len_fn(s) if s else 0

        def flush(self):
            pass

        def getvalue(self):
            return self.captured_text

    def _disabled_input(*_args, **_kwargs):
        raise RuntimeError("Interactive input() is disabled in the AXIOM browser runner.")

    def _serialize_var(val):
        if _isinstance_fn(val, _bool_fn):
            return {"type": "bool", "value": _bool_fn(val)}
        if _isinstance_fn(val, _int_fn):
            if _abs_fn(val) <= 9007199254740991:
                return {"type": "int", "value": _int_fn(val)}
            return {"type": "int", "value": _str_fn(val)}
        if _isinstance_fn(val, _float_fn):
            if _math_mod.isnan(val):
                return {"type": "float", "value": "nan", "nonFinite": True}
            if _math_mod.isinf(val):
                return {"type": "float", "value": "inf" if val > 0 else "-inf", "nonFinite": True}
            return {"type": "float", "value": _float_fn(val)}
        if _isinstance_fn(val, _str_fn):
            return {"type": "str", "value": val[:16384]}
        if val is None:
            return {"type": "NoneType", "value": None}
        return {"type": _type_fn(val).__name__, "repr": _repr_fn(val)[:256]}

    def _check_ast_policy(code, constraints_json):
        constraints = _json_loads(constraints_json) if constraints_json else {}
        try:
            tree = _ast_mod.parse(code, "<learner_code>", "exec")
        except _SyntaxError:
            return _json_dumps({"status": "ok", "syntaxError": True})

        forbid_imports = _bool_fn(constraints.get("forbidImports", False))
        allowed_imports = _set_fn(constraints.get("allowedImports") or [])
        forbid_defs = _bool_fn(constraints.get("forbidDefs", False))
        forbid_control_flow = _bool_fn(constraints.get("forbidControlFlow", False))
        forbid_dunder = _bool_fn(constraints.get("forbidDunderAccess", True))
        forbid_dynamic_exec = _bool_fn(constraints.get("forbidDynamicExec", True))

        for node in _ast_mod.walk(tree):
            if _isinstance_fn(node, _ast_mod.Import):
                for alias in node.names:
                    root = alias.name.split(".")[0]
                    if root in _SENSITIVE_MODULES and root not in allowed_imports:
                        return _json_dumps({
                            "status": "integrity_flagged",
                            "integrityViolation": f"Integrity check flagged: restricted module import '{alias.name}' is forbidden in graded assessments.",
                        })
                    if forbid_imports and root not in allowed_imports:
                        return _json_dumps({
                            "status": "constraint_violation",
                            "constraintViolation": f"Constraint violation: 'import {alias.name}' is not allowed in this introductory top-level exercise.",
                        })
            elif _isinstance_fn(node, _ast_mod.ImportFrom):
                mod_name = node.module or ""
                root = mod_name.split(".")[0] if mod_name else ""
                if root in _SENSITIVE_MODULES and root not in allowed_imports:
                    return _json_dumps({
                        "status": "integrity_flagged",
                        "integrityViolation": f"Integrity check flagged: restricted module import '{mod_name}' is forbidden in graded assessments.",
                    })
                if forbid_imports and root not in allowed_imports:
                    return _json_dumps({
                        "status": "constraint_violation",
                        "constraintViolation": f"Constraint violation: 'from {mod_name} import ...' is not allowed in this introductory top-level exercise.",
                    })
            elif _isinstance_fn(node, _ast_mod.Name):
                if forbid_dynamic_exec and node.id in _ALWAYS_FORBIDDEN_NAMES:
                    return _json_dumps({
                        "status": "integrity_flagged",
                        "integrityViolation": f"Integrity check flagged: restricted identifier '{node.id}' is forbidden in graded assessments.",
                    })
                if forbid_dunder and node.id.startswith("__") and node.id.endswith("__") and node.id != "__name__":
                    return _json_dumps({
                        "status": "constraint_violation",
                        "constraintViolation": f"Constraint violation: dunder identifier '{node.id}' is not allowed in this exercise.",
                    })
            elif _isinstance_fn(node, _ast_mod.Attribute):
                if node.attr in _ALWAYS_FORBIDDEN_ATTRS:
                    return _json_dumps({
                        "status": "integrity_flagged",
                        "integrityViolation": f"Integrity check flagged: frame/internal attribute '.{node.attr}' is forbidden in graded assessments.",
                    })
                if forbid_dunder and node.attr.startswith("__") and node.attr.endswith("__"):
                    return _json_dumps({
                        "status": "constraint_violation",
                        "constraintViolation": f"Constraint violation: dunder attribute '.{node.attr}' is not allowed in this exercise.",
                    })
            elif forbid_defs and _isinstance_fn(
                node,
                (_ast_mod.FunctionDef, _ast_mod.AsyncFunctionDef, _ast_mod.ClassDef, _ast_mod.Lambda),
            ):
                return _json_dumps({
                    "status": "constraint_violation",
                    "constraintViolation": "Constraint violation: defining functions, classes, or lambdas is not allowed in this top-level exercise.",
                })
            elif forbid_control_flow and _isinstance_fn(node, _CONTROL_FLOW_TUPLE):
                return _json_dumps({
                    "status": "constraint_violation",
                    "constraintViolation": "Constraint violation: conditional/loop/exception control flow statements are not allowed in this top-level exercise.",
                })

        return _json_dumps({"status": "ok", "syntaxError": False})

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

    def _run_learner(user_code, max_chars, capture_output, ns, overrides_json="", capture_snapshot=False):
        limit = _int_fn(max_chars)
        capture = _bool_fn(capture_output)
        need_snapshot = _bool_fn(capture_snapshot)
        stdout_cap = _AxiomCappedStream(limit) if capture else _AxiomDiscardStream()
        stderr_cap = _AxiomCappedStream(limit) if capture else _AxiomDiscardStream()
        orig_stdout, orig_stderr = _sys_mod.stdout, _sys_mod.stderr
        _sys_mod.stdout = stdout_cap
        _sys_mod.stderr = stderr_cap
        ns["input"] = _disabled_input

        overrides = _json_loads(overrides_json) if overrides_json else None
        if overrides:
            for k_ov, v_ov in overrides.items():
                ns[k_ov] = v_ov

        b_dict = _builtins_mod.__dict__
        before_builtins = _dict_fn((k, _id_fn(v)) for k, v in b_dict.items())
        before_modules = _dict_fn((k, _id_fn(v)) for k, v in _sys_mod.modules.items())

        status = "ok"
        error_message = ""
        integrity_violation = ""

        try:
            if overrides:
                tree = _ast_mod.parse(user_code, "<learner_code>", "exec")
                for stmt in tree.body:
                    if _isinstance_fn(stmt, _ast_mod.Assign) and _len_fn(stmt.targets) == 1:
                        tgt = stmt.targets[0]
                        if _isinstance_fn(tgt, _ast_mod.Name) and tgt.id in overrides:
                            stmt.value = _ast_mod.Constant(value=overrides[tgt.id])
                        elif (
                            _isinstance_fn(tgt, (_ast_mod.Tuple, _ast_mod.List))
                            and _isinstance_fn(stmt.value, (_ast_mod.Tuple, _ast_mod.List))
                            and _len_fn(tgt.elts) == _len_fn(stmt.value.elts)
                        ):
                            for _idx, _elt in _enumerate_fn(tgt.elts):
                                if _isinstance_fn(_elt, _ast_mod.Name) and _elt.id in overrides:
                                    stmt.value.elts[_idx] = _ast_mod.Constant(value=overrides[_elt.id])
                    elif _isinstance_fn(stmt, _ast_mod.AnnAssign) and stmt.value is not None:
                        if _isinstance_fn(stmt.target, _ast_mod.Name) and stmt.target.id in overrides:
                            stmt.value = _ast_mod.Constant(value=overrides[stmt.target.id])
                _ast_mod.fix_missing_locations(tree)
                compiled = _compile_fn(tree, "<learner_code>", "exec")
            else:
                compiled = _compile_fn(user_code, "<learner_code>", "exec")
            _exec_fn(compiled, ns, ns)
        except _SyntaxError as exc:
            status = "syntax_error"
            error_message = f"{_type_fn(exc).__name__}: {exc}"
            if capture:
                _traceback_mod.print_exception(_type_fn(exc), exc, exc.__traceback__, file=stderr_cap)
        except _BaseException as exc:
            status = "runtime_error"
            error_message = f"{_type_fn(exc).__name__}: {exc}"
            if capture:
                _traceback_mod.print_exception(_type_fn(exc), exc, exc.__traceback__, file=stderr_cap)
        finally:
            _sys_mod.stdout = orig_stdout
            _sys_mod.stderr = orig_stderr

        for k, prev_id in before_builtins.items():
            if k not in b_dict or _id_fn(b_dict[k]) != prev_id:
                status = "integrity_flagged"
                integrity_violation = f"Integrity check flagged: builtin '{k}' was altered during execution."
                error_message = integrity_violation
                break
        if status != "integrity_flagged":
            added_builtins = _set_fn(b_dict.keys()) - _set_fn(before_builtins.keys()) - {"_"}
            if added_builtins:
                status = "integrity_flagged"
                integrity_violation = "Integrity check flagged: unexpected keys added to builtins."
                error_message = integrity_violation
        if status != "integrity_flagged":
            for mk, m_id in before_modules.items():
                if mk not in _sys_mod.modules or _id_fn(_sys_mod.modules[mk]) != m_id:
                    status = "integrity_flagged"
                    integrity_violation = f"Integrity check flagged: sys.modules['{mk}'] was tampered."
                    error_message = integrity_violation
                    break

        snapshot = None
        if need_snapshot and status == "ok":
            var_map = {}
            for k, v in ns.items():
                if _isinstance_fn(k, _str_fn) and not k.startswith("__") and k != "input":
                    var_map[k] = _serialize_var(v)
            snapshot = {
                "stdout": stdout_cap.getvalue(),
                "vars": var_map,
            }

        return _json_dumps({
            "status": status,
            "errorMessage": error_message,
            "integrityViolation": integrity_violation,
            "stdout": stdout_cap.getvalue() if capture else "",
            "stderr": stderr_cap.getvalue() if capture else "",
            "truncated": _bool_fn(stdout_cap.truncated or stderr_cap.truncated) if capture else False,
            "snapshot": snapshot,
        })

    def _run_test_case(test_code, test_id, ns, captured_stdout=""):
        discard_out = _AxiomDiscardStream(captured_stdout)
        discard_err = _AxiomDiscardStream()
        orig_stdout, orig_stderr = _sys_mod.stdout, _sys_mod.stderr
        _sys_mod.stdout = discard_out
        _sys_mod.stderr = discard_err

        passed = False
        case_message = ""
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
            "id": _str_fn(test_id),
            "passed": passed,
            "message": case_message,
        })

    return _check_ast_policy, _run_user, _run_learner, _run_test_case

_axiom_check_ast_policy, _axiom_run_user, _axiom_run_learner, _axiom_run_test_case = _make_axiom_helpers(
    _ast,
    _builtins,
    _io,
    _math,
    _sys,
    _traceback,
    _json.loads,
    _json.dumps,
    compile,
    exec,
    bool,
    str,
    int,
    float,
    type,
    len,
    abs,
    id,
    repr,
    isinstance,
    enumerate,
    set,
    dict,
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
      const checkAstFn = helperNs.get('_axiom_check_ast_policy') as WorkerRuntime['checkAstFn'];
      const runUserFn = helperNs.get('_axiom_run_user') as WorkerRuntime['runUserFn'];
      const runLearnerFn = helperNs.get('_axiom_run_learner') as WorkerRuntime['runLearnerFn'];
      const runTestCaseFn = helperNs.get('_axiom_run_test_case') as WorkerRuntime['runTestCaseFn'];
      helperNs.destroy();

      post({
        type: 'status',
        state: 'ready',
        detail: 'Python 3 runtime ready',
      });
      return { pyodide, checkAstFn, runUserFn, runLearnerFn, runTestCaseFn };
    })().catch((err) => {
      runtimePromise = null;
      throw err;
    });
  }
  return runtimePromise;
}

self.onmessage = async (
  event: MessageEvent<
    WorkerRunRequest & { trials?: Array<{ id: string; overrides: Record<string, unknown> }> }
  >,
) => {
  const { type, requestId, script, code, tests, constraints, trials, maxOutputChars } = event.data;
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
      post({ type: 'status', state: 'running', detail: 'Checking code policy & executing tests...' });
      const execStart = performance.now();
      const rawPolicy = runtime.checkAstFn(code, JSON.stringify(constraints || {}));
      const policy = JSON.parse(typeof rawPolicy === 'string' ? rawPolicy : String(rawPolicy)) as {
        status: string;
        integrityViolation?: string;
        constraintViolation?: string;
      };

      if (policy.status === 'integrity_flagged' || policy.status === 'constraint_violation') {
        const msg = policy.integrityViolation || policy.constraintViolation || 'Policy violation';
        const durationMs = Math.round(performance.now() - execStart);
        post({ type: 'status', state: 'ready', detail: 'Grading finished' });
        post({
          type: 'result',
          requestId,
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
          durationMs,
        });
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
        const test = tests[i];
        const caseNs = runtime.pyodide.toPy({ __name__: '__main__' });
        try {
          const rawLearner = runtime.runLearnerFn(
            code,
            maxOutputChars ?? 16384,
            i === 0,
            caseNs,
            '',
            false,
          );
          const learnerRes = JSON.parse(
            typeof rawLearner === 'string' ? rawLearner : String(rawLearner),
          ) as {
            status: string;
            errorMessage: string;
            integrityViolation: string;
            stdout: string;
            stderr: string;
            truncated: boolean;
          };

          if (i === 0) {
            overallStdout = learnerRes.stdout || '';
            overallStderr = learnerRes.stderr || '';
            overallTruncated = Boolean(learnerRes.truncated);
          }

          if (learnerRes.status !== 'ok') {
            if (i === 0 || learnerRes.status === 'integrity_flagged') {
              overallStatus = learnerRes.status;
              overallError = learnerRes.errorMessage || 'Execution failed';
              overallIntegrity = learnerRes.integrityViolation || '';
              if (cases.length === 0) {
                for (const rem of tests) {
                  cases.push({
                    id: rem.id,
                    passed: false,
                    message:
                      learnerRes.status === 'integrity_flagged'
                        ? overallError
                        : `Skipped due to ${overallStatus}: ${overallError}`,
                  });
                }
              } else {
                cases.push({ id: test.id, passed: false, message: overallError });
              }
              break;
            }
            cases.push({
              id: test.id,
              passed: false,
              message: learnerRes.errorMessage || 'Execution failed',
            });
            continue;
          }

          const rawTest = runtime.runTestCaseFn(
            test.code,
            test.id,
            caseNs,
            learnerRes.stdout || overallStdout || '',
          );
          const testRes = JSON.parse(
            typeof rawTest === 'string' ? rawTest : String(rawTest),
          ) as { id: string; passed: boolean; message: string };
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
      if (overallStatus === 'ok' && Array.isArray(trials)) {
        for (const trial of trials) {
          const trialNs = runtime.pyodide.toPy({ __name__: '__main__' });
          try {
            const rawTrial = runtime.runLearnerFn(
              code,
              maxOutputChars ?? 16384,
              true,
              trialNs,
              JSON.stringify(trial.overrides || {}),
              true,
            );
            const trialRes = JSON.parse(
              typeof rawTrial === 'string' ? rawTrial : String(rawTrial),
            ) as {
              status: string;
              errorMessage: string;
              integrityViolation: string;
              snapshot: unknown;
            };
            if (trialRes.status === 'integrity_flagged') {
              overallStatus = 'integrity_flagged';
              overallIntegrity =
                trialRes.integrityViolation || trialRes.errorMessage || 'Integrity violation';
              overallError = overallIntegrity;
              break;
            }
            trialSnapshots.push({
              id: trial.id,
              status: trialRes.status,
              errorMessage: trialRes.errorMessage || '',
              snapshot: trialRes.snapshot || null,
            });
          } finally {
            trialNs.destroy();
          }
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
          integrityViolation: overallIntegrity || undefined,
          cases,
          trialSnapshots,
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
