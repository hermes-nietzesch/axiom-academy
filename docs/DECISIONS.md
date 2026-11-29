# AXIOM Engineering & Product Decisions Log

## ADR-001: Sprint 0 Stack & Exact Pinning
- **Date:** 2026-11-27
- **Status:** Accepted
- **Decision:** Build AXIOM v0.1 Sprint 0 using React `19.3.1`, TypeScript `5.9.3`, Vite `8.4.0`, React Router `7.18.7`, Zod `4.6.7`, CodeMirror 6 (`codemirror@6.0.2` + `@codemirror/lang-python@6.2.1` + `@codemirror/view@6.44.2` + `@codemirror/state@6.7.6`), `idb@8.0.4`, `lucide-react@1.82.0`, Vitest `5.1.2`, and Playwright `1.65.1`, with exact pinned versions in `package.json`.
- **Rationale:** Matches Section 7 of `docs/MASTER_SPEC.md`, avoids React 19 peer wrapper friction by using a thin native CodeMirror 6 wrapper (`PythonCodeEditor.tsx`), and keeps runtime state strictly local without hidden mutable globals.

## ADR-002: Sandboxed Browser Python Runtime & Self-Hosted Pyodide Loading
- **Date:** 2026-11-28 (Updated in Sprint 0.1E)
- **Status:** Accepted (Sprint 0.1E Grading-Integrity Hardened)
- **Decision:** Run Python 3 via self-hosted Pyodide `v0.29.5` inside an opaque-origin `<iframe src="/python-runner.html" sandbox="allow-scripts">` (never `allow-same-origin`) paired with a classic Blob Web Worker (`new Worker(blobUrl)`).
- **Verified Sandbox, Channel & Grading Integrity Controls:**
  - **Opaque-Origin & Private `MessageChannel`:** `IframePythonRunner` pins a cryptographic `sessionToken`, enforces `event.source === iframe.contentWindow` and `event.origin === 'null'` (opaque serialized origin), and uses cryptographically random 128-bit `requestId` values. Inside `python-runner.html`, a per-worker `MessageChannel` transfers `port2` plus a per-worker `channelSecret` to private lexical variables inside the worker; `python-runner.html` listens strictly on `channel.port1.onmessage` and ignores `worker.onmessage`, blocking `import js; js.postMessage(...)` result forgery from learner Python code. `self.postMessage` is also neutralized inside `hardenWorkerGlobals()`.
  - **AST Security & Exercise Constraints:** Before executing learner code during `gradeLab`, `_axiom_check_ast_policy` runs `ast.parse` to detect and flag tampering/introspection constructs (`_getframe`, `f_locals`, `f_globals`, `eval`, `exec`, `compile`, `open`, `__import__`, `js`, `pyodide`, `sys`, `builtins`, etc.) as `status: 'integrity_flagged'` and enforce lab-specific syntax constraints (`forbidImports`, `forbidDefs`, `forbidControlFlow`, `forbidDunderAccess`) as `status: 'constraint_violation'`. Integrity violations are recorded in `runtimeEvents` separately from ordinary educational failures and never award independent credit.
  - **Separate Learner Frame & Interpreter Tampering Detection:** `_axiom_run_learner` never receives `test_code` or `tests` in any local/global Python frame. Before executing learner code, it snapshots `builtins.__dict__` key object IDs and `sys.modules` entries and compares them immediately afterward; any mutation flags `integrity_flagged`. Passing test cases execute subsequently in a separate top-level JS-to-Python `_axiom_run_test_case` call per isolated namespace (`P-3`/`P-3b`).
  - **Separate Trusted Grading via Serialized Snapshots (`N-8`):** Varied-input grading trials (`inputTrials`) execute `_axiom_run_learner` with AST top-level starter assignment substitution, capture a strictly serialized JSON snapshot of variables and `stdout`, and evaluate assertions purely inside trusted parent TypeScript (`evaluateTrialSnapshot`) so expected trial answers never reside in Pyodide memory and hardcoded outputs fail automatically.
- **Residual Risks & Client-Side Security Boundary (N-9):**
  - Browser-local assessment in static client apps is **never tamperproof**: a learner with local DevTools can still inspect client bundles, modify in-memory JavaScript objects, or edit local IndexedDB/`localStorage`. The opaque-origin iframe, CSP (`connect-src 'none'`, `worker-src blob:`), `MessageChannel` authentication, CSPRNG tokens/IDs, AST policy, and separated snapshot evaluation establish a robust boundary against in-Python exploits (`sys._getframe`, `js.postMessage`, `builtins` poisoning, hardcoded answers) while server-verified high-stakes credentialing remains out of scope for Sprint 0.
  - Global deletion (`fetch`, `XHR`, `WebSocket`, `EventSource`, `importScripts`, `indexedDB`, `caches`, `sendBeacon`, `postMessage`) serves as defense-in-depth alongside CSP and iframe sandboxing, not as a standalone security proof.

## ADR-003: Dual Local Persistence (IndexedDB + localStorage Mirror)
- **Date:** 2026-11-28 (Updated in Sprint 0.1E)
- **Status:** Accepted
- **Decision:** Persist `AxiomProgressState` (`schemaVersion: 2`) in IndexedDB (`axiom_academy_v1`) with a synchronous `localStorage` (`axiom_progress_v2`) mirror, Zod validation, corrupt-snapshot quarantine (`axiom_progress_quarantine_v2` in `localStorage` with IndexedDB fallback on quota error), immediate IDB write-back on v1-to-v2 migration, and explicit separation of `legacyUnverified` v1 records from verified v2 mastery totals.

## ADR-004: Strictly Evidence-Derived Mastery & Rule-Based Review Scheduling
- **Date:** 2026-11-28 (Updated in Sprint 0.1E)
- **Status:** Accepted
- **Decision:** Objective `status: 'demonstrated'` is never awarded by a single unassisted answer or MCQ alone; it is strictly derived from satisfying all required core competency dimensions declared per objective (`recognition`, `understanding`, `implementation`, `transfer`). Delayed `retention` is tracked as the fifth dimension via `[1, 3, 7, 14, 30]`-day intervals. Rerunning an already-passed lab variant or running untouched starter code is treated as practice and preserves `historicalAttainment`; failed fresh assessments trigger `needsReview` while keeping `historicalAttainment` intact; self-reported recall updates `retention` only and never restores invalidated implementation competence.

## ADR-005: No Live Paid API Examiner in Sprint 0
- **Date:** 2026-11-27
- **Status:** Accepted
- **Decision:** `/exam/:module` is explicitly labeled `DEMO — NO LIVE EXAMINER` with zero API keys, zero `VITE_*` secrets, and zero Netlify Functions deployed. Provides a 100-point anchored rubric, offline 3-prompt text walkthrough, and live Markdown brief export (`buildManualExamBrief`) for manual ChatGPT evaluation.
