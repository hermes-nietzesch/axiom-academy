# AXIOM Engineering & Product Decisions Log

## ADR-001: Sprint 0 Stack & Exact Pinning
- **Date:** 2026-11-27
- **Status:** Accepted
- **Decision:** Build AXIOM v0.1 Sprint 0 using React `19.3.1`, TypeScript `5.9.3`, Vite `8.4.0`, React Router `7.18.7`, Zod `4.6.7`, CodeMirror 6 (`codemirror@6.0.2` + `@codemirror/lang-python@6.2.1` + `@codemirror/view@6.44.2` + `@codemirror/state@6.7.6`), `idb@8.0.4`, `lucide-react@1.82.0`, Vitest `5.1.2`, and Playwright `1.65.1`, with exact pinned versions in `package.json`.
- **Rationale:** Matches Section 7 of `docs/MASTER_SPEC.md`, avoids React 19 peer wrapper friction by using a thin native CodeMirror 6 wrapper (`PythonCodeEditor.tsx`), and keeps runtime state strictly local without hidden mutable globals.

## ADR-002: Sandboxed Browser Python Runtime & Self-Hosted Pyodide Loading
- **Date:** 2026-11-28
- **Status:** Accepted (Sprint 0.1A Hardened)
- **Decision:** Run Python 3 via self-hosted Pyodide `v0.29.5` (assets copied from `node_modules/pyodide` to `/pyodide/v0.29.5/` via `scripts/copy-pyodide.mjs` on `postinstall`, `predev`, and `prebuild`) inside an opaque-origin `<iframe src="/python-runner.html" sandbox="allow-scripts">` (never `allow-same-origin`) paired with a classic Blob Web Worker (`new Worker(blobUrl)`). `PythonRuntimeManager` preserves an optional `WorkerFactory` parameter for Vitest unit tests while defaulting in browsers to `IframePythonRunner`.
- **Verified Sandbox & CSP Controls:**
  - Parent fetches `/pyodide/v0.29.5/{pyodide.mjs,pyodide.asm.js,pyodide.asm.wasm,python_stdlib.zip,pyodide-lock.json}` once, caches the buffers in memory across runs/respawns, and transfers cloned `ArrayBuffer`s to `python-runner.html` after validating `event.source === iframe.contentWindow` and a per-iframe cryptographic `sessionToken`.
  - `public/python-runner.html` enforces `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob: 'wasm-unsafe-eval'; worker-src blob:; connect-src 'none';">`, matched by `/python-runner.html` response headers in `netlify.toml` (`X-Frame-Options: SAMEORIGIN`, `frame-ancestors 'self'`, while `/*` enforces `X-Frame-Options: DENY`, `frame-ancestors 'none'`, and `connect-src 'self'`).
  - **Verified Chromium Behavior:** In Chromium, `{ type: 'module' }` Blob workers fail inside an opaque-origin (`null`) sandboxed iframe, whereas a classic `blob:` Web Worker succeeds under `connect-src 'none'` by loading `pyodide.asm.js` via `importScripts(asmBlobUrl)`, loading `pyodide.mjs` via dynamic `import(mjsBlobUrl)`, and fulfilling `pyodide.asm.wasm` and `python_stdlib.zip` from the parent-supplied in-memory `ArrayBuffer`s. Immediately after `loadPyodide` resolves, the worker locks down `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `importScripts`, `indexedDB`, `caches`, and `navigator.sendBeacon` via non-configurable `Object.defineProperty(..., { value: undefined })`. Verified in headless Chromium that `import js; js.fetch("/audit-exfil")` raises `TypeError: 'NoneType' object is not callable`, `js.indexedDB.open("axiom_academy_v1")` raises `AttributeError: 'NoneType' object has no attribute 'open'`, and `localStorage`, `document`, `window`, `parent`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `caches`, `indexedDB`, `fetch`, and `sendBeacon` are all `None` in Python.
- **Grading Integrity, Isolation & Timers:**
  - **H-1 (Grader Tampering):** Canonical test definitions (`label`, `hintOnFail`) and final scoring stay strictly in JS; `_tests` is never placed in Python `__main__` globals. Returned case IDs and counts are validated strictly against the canonical JS test suite.
  - **H-2 (Interpreter Poisoning):** Every `gradeLab(...)` call spawns a fresh isolated Pyodide instance (reusing parent-cached asset buffers) and disposes it upon completion so prior sandbox `builtins` or `sys.modules` mutations cannot affect graded runs.
  - **P-3 / P-3b (Case Independence):** Inside `gradeLab`, each test case executes in its own fresh `pyodide.toPy({ __name__: "__main__" })` namespace (re-executing learner code per case and destroying proxies in `finally`) so mutations in one case cannot leak into subsequent cases.
  - **L-4 & Controls:** `initTimer` (`45,000 ms`) is cleared immediately upon transition to `running`/`ready`, separate from `execTimer` (`5,000 ms` default). `input()` raises `RuntimeError`, `_AxiomCappedStream` caps stdout/stderr at `16,384` chars, manual `Stop` terminates the sandbox immediately, and `getTimings()` exports `{ coldInitMs, warmRunMs, lastRunMs }`. `src/workers/python.worker.ts` is aligned to self-hosted `/pyodide/v0.29.5/` with matching per-case isolation and global lockdown.

## ADR-003: Dual Local Persistence (IndexedDB + localStorage Mirror)
- **Date:** 2026-11-27
- **Status:** Accepted
- **Decision:** Persist `AxiomProgressState` (`schemaVersion: 1`) in IndexedDB (`axiom_academy_v1`) with a synchronous `localStorage` (`axiom_progress_v1`) mirror and Zod-validated JSON export/import.
- **Rationale:** Synchronous pre-hydration theme reads avoid light/dark flicker in `index.html`, while IndexedDB handles larger code/attempt histories cleanly. No cloud sync or credentials exist in Sprint 0.

## ADR-004: Honest Mastery & Rule-Based Review Scheduling
- **Date:** 2026-11-27
- **Status:** Accepted
- **Decision:** Objective status (`unattempted`, `learning`, `demonstrated`, `review_due`) distinguishes independent passes from assisted passes (`hintsRevealed > 0` or `solutionRevealed === true`). Spaced review uses `[1, 3, 7, 14, 30]` days as an explicit rule-based initial heuristic, disclosed transparently in `/review`.

## ADR-005: No Live Paid API Examiner in Sprint 0
- **Date:** 2026-11-27
- **Status:** Accepted
- **Decision:** `/exam/:module` is explicitly labeled `DEMO — NO LIVE EXAMINER` with zero API keys, zero `VITE_*` secrets, and zero Netlify Functions deployed. Provides a 100-point anchored rubric, offline 3-prompt text walkthrough, and live Markdown brief export (`buildManualExamBrief`) for manual ChatGPT evaluation.
