import type { LabTestCase } from '@curriculum/schemas/lesson.schema';

const DEFAULT_MAX_OUTPUT_CHARS = 16384;

/**
 * Builds an isolated Python 3 execution script that:
 * - Captures stdout and stderr up to `maxOutputChars`
 * - Disables interactive `input()` cleanly
 * - Compiles and executes user code in a fresh namespace
 * - Emits a single JSON summary payload as its final expression value
 */
export function buildRunScript(
  userCode: string,
  maxOutputChars = DEFAULT_MAX_OUTPUT_CHARS,
): string {
  const payloadLiteral = JSON.stringify(
    JSON.stringify({
      code: userCode,
      maxOutputChars,
    }),
  );

  return `
import io as _io
import json as _json
import sys as _sys
import traceback as _traceback

_payload = _json.loads(${payloadLiteral})
_max_chars = int(_payload["maxOutputChars"])
_code = _payload["code"]

class _AxiomCappedStream(_io.TextIOBase):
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
            return len(s)
        remaining = self.limit - self.length
        if len(s) > remaining:
            self.chunks.append(s[:remaining])
            self.length += remaining
            self.truncated = True
        else:
            self.chunks.append(s)
            self.length += len(s)
        return len(s)

    def flush(self):
        pass

    def getvalue(self):
        return "".join(self.chunks)

def _disabled_input(*_args, **_kwargs):
    raise RuntimeError("Interactive input() is disabled in the AXIOM browser runner.")

_stdout_cap = _AxiomCappedStream(_max_chars)
_stderr_cap = _AxiomCappedStream(_max_chars)
_orig_stdout, _orig_stderr = _sys.stdout, _sys.stderr
_sys.stdout = _stdout_cap
_sys.stderr = _stderr_cap

_status = "ok"
_error_message = ""
_ns = {"__name__": "__main__", "input": _disabled_input}

try:
    _compiled = compile(_code, "<learner_code>", "exec")
    exec(_compiled, _ns, _ns)
except SyntaxError as _exc:
    _status = "syntax_error"
    _error_message = f"{type(_exc).__name__}: {_exc}"
    _traceback.print_exception(type(_exc), _exc, _exc.__traceback__, file=_stderr_cap)
except BaseException as _exc:
    _status = "runtime_error"
    _error_message = f"{type(_exc).__name__}: {_exc}"
    _traceback.print_exception(type(_exc), _exc, _exc.__traceback__, file=_stderr_cap)
finally:
    _sys.stdout = _orig_stdout
    _sys.stderr = _orig_stderr

_json.dumps({
    "status": _status,
    "stdout": _stdout_cap.getvalue(),
    "stderr": _stderr_cap.getvalue(),
    "truncated": bool(_stdout_cap.truncated or _stderr_cap.truncated),
    "errorMessage": _error_message,
})
`.trim();
}

/**
 * Builds an isolated Python 3 deterministic grading script that runs user code
 * in a fresh namespace and executes each test case independently.
 */
export function buildGradeScript(
  userCode: string,
  tests: LabTestCase[],
  maxOutputChars = DEFAULT_MAX_OUTPUT_CHARS,
): string {
  const payloadLiteral = JSON.stringify(
    JSON.stringify({
      code: userCode,
      tests: tests.map((t) => ({
        id: t.id,
        label: t.label,
        code: t.code,
        hintOnFail: t.hintOnFail,
      })),
      maxOutputChars,
    }),
  );

  return `
import io as _io
import json as _json
import sys as _sys
import traceback as _traceback

_payload = _json.loads(${payloadLiteral})
_max_chars = int(_payload["maxOutputChars"])
_code = _payload["code"]
_tests = _payload["tests"]

class _AxiomCappedStream(_io.TextIOBase):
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
            return len(s)
        remaining = self.limit - self.length
        if len(s) > remaining:
            self.chunks.append(s[:remaining])
            self.length += remaining
            self.truncated = True
        else:
            self.chunks.append(s)
            self.length += len(s)
        return len(s)

    def flush(self):
        pass

    def getvalue(self):
        return "".join(self.chunks)

def _disabled_input(*_args, **_kwargs):
    raise RuntimeError("Interactive input() is disabled in the AXIOM browser runner.")

_stdout_cap = _AxiomCappedStream(_max_chars)
_stderr_cap = _AxiomCappedStream(_max_chars)
_orig_stdout, _orig_stderr = _sys.stdout, _sys.stderr
_sys.stdout = _stdout_cap
_sys.stderr = _stderr_cap

_status = "ok"
_error_message = ""
_cases = []
_ns = {"__name__": "__main__", "input": _disabled_input}

try:
    _compiled = compile(_code, "<learner_code>", "exec")
    exec(_compiled, _ns, _ns)
except SyntaxError as _exc:
    _status = "syntax_error"
    _error_message = f"{type(_exc).__name__}: {_exc}"
    _traceback.print_exception(type(_exc), _exc, _exc.__traceback__, file=_stderr_cap)
except BaseException as _exc:
    _status = "runtime_error"
    _error_message = f"{type(_exc).__name__}: {_exc}"
    _traceback.print_exception(type(_exc), _exc, _exc.__traceback__, file=_stderr_cap)
else:
    for _t in _tests:
        try:
            _t_compiled = compile(_t["code"], f"<test:{_t['id']}>", "exec")
            exec(_t_compiled, _ns, _ns)
            _cases.append({
                "id": _t["id"],
                "label": _t["label"],
                "passed": True,
                "message": "Passed",
                "hintOnFail": _t["hintOnFail"],
            })
        except AssertionError as _exc:
            _msg = str(_exc) or "Assertion failed"
            _cases.append({
                "id": _t["id"],
                "label": _t["label"],
                "passed": False,
                "message": _msg,
                "hintOnFail": _t["hintOnFail"],
            })
        except BaseException as _exc:
            _cases.append({
                "id": _t["id"],
                "label": _t["label"],
                "passed": False,
                "message": f"{type(_exc).__name__}: {_exc}",
                "hintOnFail": _t["hintOnFail"],
            })
finally:
    _sys.stdout = _orig_stdout
    _sys.stderr = _orig_stderr

if _status != "ok":
    for _t in _tests:
        _cases.append({
            "id": _t["id"],
            "label": _t["label"],
            "passed": False,
            "message": f"Skipped due to {_status}: {_error_message}",
            "hintOnFail": _t["hintOnFail"],
        })

_json.dumps({
    "status": _status,
    "stdout": _stdout_cap.getvalue(),
    "stderr": _stderr_cap.getvalue(),
    "truncated": bool(_stdout_cap.truncated or _stderr_cap.truncated),
    "errorMessage": _error_message,
    "cases": _cases,
})
`.trim();
}
