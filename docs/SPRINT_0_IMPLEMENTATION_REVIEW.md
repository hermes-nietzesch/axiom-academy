# AXIOM — Sprint 0 Implementation & Review Dossier

**Document Purpose:** Complete engineering, pedagogical, and QA summary of Sprint 0 for founder inspection, ChatGPT curriculum/learning-mechanics review, and Claude Section 11 architecture/methodology audit.
**Repository State:** Local Git initialized (`main` baseline at `d1d8157`; Sprint 0 implemented on `feat/sprint-0-platform-foundation` at `7badd7e` + this dossier commit). Not merged to `main`.
**Canonical Specification:** `docs/MASTER_SPEC.md` (Version 0.1, 27 November 2026).

---

## 1. Executive Summary & Acceptance Criteria Checklist

Sprint 0 delivers AXIOM's first complete vertical slice without paid APIs, cloud databases, fabricated module content, or placeholder functionality:

| Sprint 0 Ticket Requirement (Spec Section 10) | Status | Implemented Evidence |
|---|---|---|
| 1. Mission control, all 12 module map entries with honest `not_yet_published` status, responsive design, accessible light/dark themes | **Complete** | `src/pages/MissionControlPage.tsx`, `src/components/mission/MissionMap.tsx`, `src/pages/ModuleOverviewPage.tsx`, `curriculum/modules/catalog.json`, `src/styles/tokens.css` |
| 2. M01 diagnostic + Lesson 01 (`"Mission 01 — Make the machine think in variables"`), objectives, synthetic score records + non-clinical example, visual state/trace stepper, prediction challenge, zero clinical thresholds | **Complete** | `curriculum/modules/M01/M01-diagnostic.json`, `curriculum/modules/M01/M01-L01.json`, `src/components/visuals/VariableMemoryVisualizer.tsx`, `src/components/visuals/ExecutionTraceStepper.tsx`, `src/components/lesson/PredictionChallenge.tsx` |
| 3. Browser Python 3 editor with Run, Reset, Stop, stdout/stderr, deterministic tests for 2 independent tasks + diagnostic debug task, lazy worker init, infinite-loop timeout, output cap | **Complete** | `src/components/labs/PythonCodeEditor.tsx`, `src/components/labs/PythonLabWorkspace.tsx`, `src/workers/python.worker.ts`, `src/features/python/harness.ts`, `src/features/python/pythonRuntime.ts` |
| 4. Per-objective progress, attempts, hint use, review queue (explicit rule-based heuristic), reload persistence, export/import, local-only notice | **Complete** | `src/features/progress/*`, `src/features/review/scheduler.ts`, `src/pages/ReviewPage.tsx`, `src/pages/SettingsPage.tsx` |
| 5. Exam route mock with visible `"DEMO — NO LIVE EXAMINER"`, rubric, manual ChatGPT exam brief export, zero API credentials/live calls | **Complete** | `src/pages/ExamDemoPage.tsx`, `src/features/exam/examBrief.ts` |
| 6. Automated unit + Playwright smoke tests, Netlify config, desktop (1440px) & mobile (390px) screenshots in both themes, zero console errors | **Complete** | `tests/unit/*.test.ts` (6 files, 18 tests), `tests/e2e/sprint0.spec.ts`, `netlify.toml`, `docs/screenshots/*.png` |
| 7. Feature branch workflow without merging to `main`; docs & setup instructions | **Complete** | Branch `feat/sprint-0-platform-foundation`, `README.md`, `docs/DECISIONS.md`, `docs/QA_LOG.md` |

---

## 2. Technical Architecture & Design Decisions

### 2.1 Pinned Technology Stack (`package.json`)
- **UI & Routing:** `react@19.3.1`, `react-dom@19.3.1`, `react-router-dom@7.18.7`, `lucide-react@1.82.0`
- **Validation & Persistence:** `zod@4.6.7`, `idb@8.0.4`
- **Code Editor (Custom CodeMirror 6 Wrapper):** `codemirror@6.0.2`, `@codemirror/view@6.44.2`, `@codemirror/state@6.7.6`, `@codemirror/lang-python@6.2.1`, `@codemirror/language@6.13.1`, `@codemirror/commands@6.11.2`, `@lezer/highlight@1.2.5`
- **Build & Test Tooling:** `vite@8.4.0`, `@vitejs/plugin-react@6.3.0`, `typescript@5.9.3`, `vitest@5.1.2`, `jsdom@31.0.1`, `@testing-library/react@16.3.3`, `@testing-library/jest-dom@8.0.0`, `@playwright/test@1.65.1`

### 2.2 Code Splitting & Lazy Runtime Architecture
- `src/App.tsx` lazy-loads `DiagnosticPage`, `LessonPage`, and `LabStudioPage` via `React.lazy` + `<Suspense>` so Mission Control does not download CodeMirror 6 up front.
- Production Vite build (`dist/`) splits into:
  - `index` JS: `486.40 kB` (`146.27 kB` gzip)
  - `PythonLabWorkspace` JS (CodeMirror 6): `478.63 kB` (`159.21 kB` gzip)
  - `LessonPage` JS: `44.16 kB` (`9.81 kB` gzip)
  - `DiagnosticPage` JS: `5.34 kB` (`1.87 kB` gzip)
  - `LabStudioPage` JS: `5.29 kB` (`2.04 kB` gzip)
  - `python.worker` JS: `1.21 kB`
  - CSS bundle: `17.76 kB` (`3.95 kB` gzip)

### 2.3 Browser Python Execution & Isolation (`src/workers/python.worker.ts`, `harness.ts`, `pythonRuntime.ts`)
- **Lazy Worker Spawn:** `PythonRuntimeManager` initializes zero workers on page load. The Web Worker is spawned only on the first `Run`, `Run Tests`, or `Run Snippet` invocation, and imports pinned Pyodide `v0.29.5` from `https://cdn.jsdelivr.net/pyodide/v0.29.5/full/pyodide.mjs`.
- **Per-Run Isolation:** Every execution builds a wrapper script (`buildRunScript` / `buildGradeScript`) that compiles and runs user code in a fresh dictionary namespace `ns = {"__name__": "__main__", "input": _disabled_input}`. Interactive `input()` raises `RuntimeError` cleanly.
- **Output Cap:** Custom `_AxiomCappedStream` limits captured `stdout` and `stderr` to `16,384` characters (`maxOutputChars`) and reports `truncated = true` when exceeded.
- **Timeout & Manual Stop:** `PythonRuntimeManager` arms a `5,000 ms` execution timer once the worker transitions to `running` (separate from the `45,000 ms` WASM initialization timeout). Timeout or manual **Stop** calls `worker.terminate()`, clears the worker handle, resets state to `idle`, and transparently spawns a fresh worker on the next run.
- **No Secrets:** Zero API keys, zero `VITE_*` secret variables, and zero Netlify Functions exist in Sprint 0 (`netlify/functions/README.md`).

### 2.4 Persistence, Mastery State Machine & Spaced Review
- **Storage (`src/features/progress/storage.ts`):** Dual local persistence in IndexedDB (`axiom_academy_v1` / store `progress` / key `learner`) mirrored synchronously to `localStorage` (`axiom_progress_v1`) so pre-hydration theme attributes in `index.html` prevent flash-of-wrong-theme. Validated via `AxiomProgressStateSchema` (`schemaVersion: 1`).
- **Honest Mastery (`src/features/review/scheduler.ts`):**
  - Statuses: `unattempted`, `learning`, `demonstrated`, `review_due` (derived when `nextReviewAt <= now`).
  - `recordObjectivePractice` grants `demonstrated` **only** on an independent pass (`passed === true && hintsUsed === 0 && !solutionRevealed`). Any hint reveal or solution reveal records an assisted pass (`learning`) and does not advance mastery to `demonstrated` until solved independently.
- **Rule-Based Review Heuristic:** Uses `[1, 3, 7, 14, 30]` days. Correct recall advances `reviewStepIndex`; missed recall resets `status` to `learning` and interval to `1` day. Explicitly disclosed in `/review` as a rule-based initial heuristic.
- **Exam Demo & Manual Brief (`src/features/exam/examBrief.ts`):** `/exam/:module` displays a prominent `DEMO — NO LIVE EXAMINER · NO API CREDENTIALS OR PAID CALLS IN SPRINT 0` banner, an anchored 100-point rubric (Conceptual 25, Independent Implementation 35, Debugging 20, Applied Transfer 20; formative target ≥ 80), a 3-prompt offline text walkthrough, and a live Markdown brief exporter (`buildManualExamBrief`) embedding actual local objective statuses, lab outcomes, and latest code (explicitly instructing the LLM examiner to treat learner code as untrusted data).

### 2.5 Theme, Accessibility & Responsive Layout
- **Themes:** Dark (`#0B0F14` canvas, `#121821` surface, `#2DD4BF` teal, `#F59E0B` amber) and Light (`#F7F5F0` warm paper, `#FFFFFF` surface, `#0F766E` deep teal, `#B45309` deep amber).
- **Accessibility:** Skip-to-main-content link, semantic landmarks (`header`, `nav`, `main`, `aside`, `footer`), `aria-live="polite"` regions on execution console/visualizers/quizzes, Escape-to-blur in CodeMirror 6 (preventing keyboard traps), `prefers-reduced-motion` plus explicit `data-reduced-motion` toggle, and verified zero horizontal overflow at `1440px` and `390px`.

---

## 3. Pedagogical & Curriculum Summary (M01 Diagnostic + Lesson 01)

Curriculum content lives in Git-versioned JSON outside UI components (`curriculum/modules/`) and is strictly validated by `curriculum/validate.ts` against `curriculum/schemas/lesson.schema.ts`. Modules `M02`–`M12` contain only catalog metadata and Lesson 01 placeholders with `status: "not_yet_published"`.

### 3.1 M01 Baseline Diagnostic (`curriculum/modules/M01/M01-diagnostic.json`)
- **3 Trace & Semantics Prompts (`M01-DIAG-Q1` to `Q3`):**
  1. Aliasing vs rebinding (`score_a = 72; score_b = score_a; score_a = score_a + 8`)
  2. Strong typing in equality (`"85" == 85` -> `False str`)
  3. CSV string truthiness trap (`bool("False")` -> `True`)
- **1 Live Debugging Lab (`M01-diag-debug`):** Repair `compute_batch_delta(baseline_str, candidate_str)` to strip and float-parse inputs safely, avoid lexicographic string comparison (`"9.5" > "81.0"`), handle ties (`improved=False`), and handle `"N/A"` gracefully without crashing (`4` deterministic tests).

### 3.2 M01 Lesson 01 (`curriculum/modules/M01/M01-L01.json`)
- **Title:** *"Mission 01 — Make the machine think in variables"* (~45 min, core track, `reviewerStatus: "pending_independent_review"`).
- **Objectives:**
  - `M01.L01.OBJ1`: Distinguish assignment (`=`) from equality comparison (`==`) in statements and expressions.
  - `M01.L01.OBJ2`: Inspect and differentiate core Python value types (`int`, `float`, `str`, `bool`).
  - `M01.L01.OBJ3`: Trace sequential variable reassignment and explain why rebinding one name leaves aliases unchanged.
  - `M01.L01.OBJ4`: Predict exact program stdout and intermediate variable values before executing code.
  - `M01.L01.OBJ5`: Convert numeric strings safely using `.strip()`, `float()`/`int()`, and `ValueError` handling without silent bugs.
- **Instructional Sequence:**
  1. **Predict Before Reveal (`M01-L01-PRED1`):** 7-line synthetic score pipeline (`False 85.0 float`); locks choice and optional reasoning before revealing explanation.
  2. **Narrative Mental Model (`M01-L01-N1`–`N4`):** Sticky-label vs typed-object model, `=` vs `==` (and Python's `SyntaxError` guard on `if score = 85:`), safe string conversion, `bool("False")` trap, and warning against faking `0.0` for missing data.
  3. **Interactive Instrument 1 (`VariableMemoryVisualizer`):** 3 interactive scenarios (`Binding & Reassignment`, `= vs == and Type Identity`, `Rebinding & Unreferenced Objects`) with Prev/Play/Pause/Next/Reset controls and dual Namespace + Object Heap view.
  4. **Interactive Instrument 2 (`ExecutionTraceStepper`):** 4 selectable payloads (`" 91.5 "`, `"91"`, `"91.5%"`, `"N/A"`) stepping line-by-line through `.strip()` + `try/except ValueError` with live variable table.
  5. **Worked Example (`M01-L01-WE1`) & Guided Practice (`M01-L01-GP1`):** Line-by-line score normalizer walkthrough plus partially completed non-clinical parcel weight check.
  6. **Two Independent Browser Python Labs:**
     - `M01-L01-lab1` (*Synthetic Evaluation Score Record Parser*): Implement `evaluate_score_record(model_name, raw_score_str, bonus_points, passing_cutoff)` — 6 deterministic tests covering whitespace float string, int string, below-cutoff score, `"88%"`, blank/`"N/A"`/`None`, and `"nan"` (`math.isfinite` guard).
     - `M01-L01-lab2` (*Non-Clinical Transfer: Parcel Dispatch Weight Normalizer*): Implement `prepare_parcel_label(parcel_id, raw_gross_kg, tare_kg, max_weight_kg)` — 5 deterministic tests covering exact limit boundary (`==`), under-limit, overweight, unit suffix `"12kg"`, and non-positive net weight after tare subtraction.
  7. **5 Misconception Checks (`M01-L01-Q1`–`Q5`) & 5 Spaced Recall Items (`M01-L01-REC1`–`REC5`):** Mapped 1-to-1 to `OBJ1`–`OBJ5`, plus Quick Reference table and official Python 3 / Pyodide primary references (`docs.python.org`, `pyodide.org`).

---

## 4. Verification Results & Visual Audit

All checks ran against the final code on `feat/sprint-0-platform-foundation` (details in `docs/QA_LOG.md`):

- **`npm run typecheck` (`tsc --noEmit`):** **PASS** (0 errors).
- **`npm run test` (`vitest run`):** **PASS** — **6 test files, 18 tests passed**:
  - `curriculum.test.ts` (3 tests): schema, unique IDs, prereqs, M02–M12 unpublished, zero clinical thresholds.
  - `pythonExamples.test.ts` (6 tests): executes every snippet, worked example, starter code (must fail), and solution code (must pass 100%) against local Python 3 + output capping check.
  - `pythonRuntime.test.ts` (3 tests): lazy worker creation, timeout termination & recovery, manual `stop()` termination.
  - `progressAndReview.test.ts` (4 tests): independent vs assisted mastery, `[1,3,7,14,30]` scheduling & miss reset, queue partitioning, JSON export/import & invalid schema rejection.
  - `examBrief.test.ts` (1 test): mastery/code inclusion & rubric check.
  - `securityAndSecrets.test.ts` (1 test): zero hardcoded secrets, `VITE_*` secret vars, or OpenAI endpoints.
- **`npm run build`:** **PASS** (987 ms).
- **`npm run test:e2e` (`playwright test` in Chromium):** **PASS** (1/1 in 15.3 s):
  - Verified live Pyodide grading on `M01-L01-lab1` (starter fails `3/6 Passed`; solution passes `6/6 Passed (Independent)`).
  - Verified infinite loop (`while True: pass`) aborted cleanly by **Stop**, followed by clean worker recovery (`worker recovered ok`).
  - Verified reload persistence, `/review` scheduling, `/exam/M01` demo & brief output, `/settings` invalid JSON rejection + export/import round-trip, skip-link keyboard focus, zero horizontal overflow at `1440px` and `390px`, **0 console errors**, **0 page errors**.
- **Visual Audit & Fixes Applied:** Inspected 6 screenshots in `docs/screenshots/` across `1440px` and `390px` in dark and light themes; fixed desktop mobile-menu CSS cascade override, removed `.btn` background transition flicker on theme toggle, added `InlineCodeText` backtick rendering, and shortened header subtitle to prevent 1440px truncation.

---

## 5. Complete Sprint 0 File Inventory (70 Tracked Files)

- **Docs & Root Config:** `.gitignore`, `README.md`, `index.html`, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `netlify.toml`, `netlify/functions/README.md`, `docs/MASTER_SPEC.md`, `docs/DECISIONS.md`, `docs/QA_LOG.md`, `docs/SPRINT_0_IMPLEMENTATION_REVIEW.md`, `docs/screenshots/*.png` (6 files)
- **Curriculum & Fixtures:** `curriculum/index.ts`, `curriculum/validate.ts`, `curriculum/schemas/lesson.schema.ts`, `curriculum/modules/catalog.json`, `curriculum/modules/M01/M01-diagnostic.json`, `curriculum/modules/M01/M01-L01.json`, `public/fixtures/m01_eval_scores.json`
- **Source (`src/`):** `main.tsx`, `App.tsx`, `workers/python.worker.ts`, `styles/{tokens,base,layout,components}.css`, `features/python/{types,harness,pythonRuntime}.ts`, `features/progress/{types,schema,storage,ProgressContext}.tsx`, `features/review/scheduler.ts`, `features/exam/examBrief.ts`, `components/common/InlineCodeText.tsx`, `components/layout/AppShell.tsx`, `components/labs/{PythonCodeEditor,PythonLabWorkspace}.tsx`, `components/lesson/{PredictionChallenge,MisconceptionQuiz}.tsx`, `components/mission/MissionMap.tsx`, `components/visuals/{VariableMemoryVisualizer,ExecutionTraceStepper}.tsx`, `pages/{MissionControl,ModuleOverview,Diagnostic,Lesson,LabStudio,Review,ExamDemo,Portfolio,Settings}Page.tsx`
- **Tests (`tests/`):** `setup.ts`, `unit/{curriculum,examBrief,progressAndReview,pythonExamples,pythonRuntime,securityAndSecrets}.test.ts`, `e2e/sprint0.spec.ts`

---

## 6. Known Limitations

1. **Sprint 0 Curriculum Scope:** Only `M01-diagnostic` and `M01-L01` are published; `M01-L02`–`L09` and `M02`–`M12` are marked `not_yet_published`.
2. **Pyodide Network Requirement (First Load):** Pyodide `v0.29.5` is fetched lazily from `cdn.jsdelivr.net` on first Run until cached by the browser.
3. **Local-Only Persistence:** Stored per browser in IndexedDB + `localStorage` until exported/imported manually via `/settings`; not tamperproof.
4. **Heuristic Spaced Review:** `[1, 3, 7, 14, 30]`-day intervals are an initial rule-based heuristic, not an adaptive empirical memory model.
5. **No Live AI Examiner:** `/exam/:module` is an offline demo + manual ChatGPT brief exporter.
6. **Node Engine Notice:** `jsdom@31.0.1` logs an engine advisory on Node `22.19.0` (requests `^22.22.2`); Vitest passes cleanly.

---

## 7. Prompts Ready for Independent Review

### For ChatGPT (Curriculum, Pedagogy & Assessment Review)
> Review the attached AXIOM Sprint 0 Implementation Dossier (`docs/SPRINT_0_IMPLEMENTATION_REVIEW.md`) alongside `curriculum/modules/M01/M01-diagnostic.json`, `curriculum/modules/M01/M01-L01.json`, and `src/features/exam/examBrief.ts`. Evaluate:
> 1. Pedagogical progression of M01 Diagnostic -> Lesson 01 (predict-before-reveal, visual mental models, worked example, guided practice, independent lab, transfer lab, misconception checks, recall items).
> 2. Python 3 semantic accuracy, edge-case coverage (`nan`, whitespace, `bool("False")`, `=` vs `==`), and whether any hidden ambiguity exists in the lab prompts or test assertions.
> 3. Fairness and honesty of the mastery rules (hints/solution reveal invalidating independent pass) and the ChatGPT manual exam brief.
> List concrete improvements before we author M01 Lessons 02–09.

### For Claude (Section 11 Architecture, Isolation, Accessibility & Security Audit)
> Read `docs/MASTER_SPEC.md` (Section 10 & 11) and audit the `feat/sprint-0-platform-foundation` branch. Inspect `src/workers/python.worker.ts`, `src/features/python/*`, `src/features/progress/*`, `src/features/review/scheduler.ts`, `src/components/labs/*`, `curriculum/validate.ts`, and `tests/`. Report verified findings separated from untested assumptions, citing severity, file/line, reproduction, expected behavior, fix, and regression test.
