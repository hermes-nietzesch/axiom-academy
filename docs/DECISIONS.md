# AXIOM Engineering & Product Decisions Log

## ADR-001: Sprint 0 Stack & Exact Pinning
- **Date:** 2026-11-27
- **Status:** Accepted
- **Decision:** Build AXIOM v0.1 Sprint 0 using React `19.3.1`, TypeScript `5.9.3`, Vite `8.4.0`, React Router `7.18.7`, Zod `4.6.7`, CodeMirror 6 (`codemirror@6.0.2` + `@codemirror/lang-python@6.2.1` + `@codemirror/view@6.44.2` + `@codemirror/state@6.7.6`), `idb@8.0.4`, `lucide-react@1.82.0`, Vitest `5.1.2`, and Playwright `1.65.1`, with exact pinned versions in `package.json`.
- **Rationale:** Matches Section 7 of `docs/MASTER_SPEC.md`, avoids React 19 peer wrapper friction by using a thin native CodeMirror 6 wrapper (`PythonCodeEditor.tsx`), and keeps runtime state strictly local without hidden mutable globals.

## ADR-002: Browser Python Runtime Isolation & Lazy Pyodide Loading
- **Date:** 2026-11-27
- **Status:** Accepted
- **Decision:** Run Python 3 via Pyodide `v0.29.5` (pinned jsDelivr CDN ES module) inside a dedicated Web Worker (`src/workers/python.worker.ts`), loaded lazily only on first `Run`, `Run Tests`, or `Run Snippet` action.
- **Controls:**
  - Fresh isolated execution namespace `ns = {"__name__": "__main__"}` per run.
  - `input()` disabled cleanly with `RuntimeError`.
  - `_AxiomCappedStream` caps stdout and stderr at `16,384` characters (`maxOutputChars`).
  - Main-thread timeout (`5,000 ms`, armed once the worker transitions from `loading` to `running`) and manual `Stop` button terminate the Web Worker immediately (`worker.terminate()`), resetting state cleanly so the next run spawns a fresh worker.
- **Limitation:** Requires network reachability to `cdn.jsdelivr.net` on first worker load per browser cache. Future sprint may self-host Pyodide assets for full offline support.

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
