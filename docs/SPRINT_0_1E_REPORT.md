# AXIOM Research Academy — Sprint 0.1E Implementation & Verification Report

**Sprint Scope:** Final Assessment Integrity Corrections (**B-1..B-4**, **N-1..N-9**)  
**Branch:** `feat/sprint-0-platform-foundation` (NOT merged to `main`, NOT deployed publicly)  
**Sprint 0.1D Base Commit:** `99667218630dd9d1fa23510ef6f53f12e75a8a61`  
**Verified Sprint 0.1E Code & Tests Commit:** `b591fdfda32008fa673e336ffb7c11936952234d` (`48 files changed, 4140 insertions(+), 776 deletions(-)`)  
**Runtime Engine:** Self-hosted Pyodide `v0.29.5` (Python 3 WebAssembly) + Vite 8.4.0  
**Local Preview URL:** `http://127.0.0.1:4173/`

---

## 1. Executive Summary

Sprint 0.1E resolves the four blocking acceptance audit defects (**B-1** through **B-4**), strengthens varied-input grading against hardcoded lab answers (**N-8**), and addresses all remaining audit items (**N-1** through **N-9**) while preserving the Sprint 0.1C/0.1D design system and zero-paid-API constraint:

1. **B-1 — Isolated Python Execution & Anti-Tampering Hardening:**
   - Replaced shared `worker.onmessage` transport with a private `MessageChannel` (`channel.port2` + random `channelSecret`) inside `public/python-runner.html` and `src/workers/python.worker.ts`, neutering `self.postMessage` inside the worker and verifying `event.origin === 'null'` + CSPRNG `sessionToken` + CSPRNG `requestId` in `src/features/python/pythonRuntime.ts`.
   - Separated learner execution (`_run_learner`) from test execution (`_run_test_case`) so `test_code` never exists on any stack frame reachable by `sys._getframe()`, added pre-execution AST policy enforcement (`_check_ast_policy` blocking sensitive module imports, `eval`/`exec`/`compile`, frame/dunder attributes, and lab syntax constraints), and added post-execution `builtins.__dict__` / `sys.modules` tamper diffing.
   - Added `inputTrials` with AST starter-input RHS substitution and JSON snapshot extraction so trusted parent JS (`evaluateTrialSnapshot`) grades varied inputs outside Pyodide.
2. **B-2 — Multi-Dimensional Evidence-Derived Mastery:**
   - Removed single-pass promotion to `'demonstrated'` from `src/features/review/scheduler.ts`.
   - `getEffectiveObjectiveStatus` and `deriveObjectiveCompetency` now require every objective's required core dimensions (`recognition`, `understanding`, `implementation`, `transfer` from `curriculum/schemas/lesson.schema.ts` and `M01-L01.json`) to be satisfied via deterministic evidence before granting `'demonstrated'`.
   - Added deterministic `mechanismCheck` items (`M01-L01-MECH-OBJ3`, `M01-L01-MECH-OBJ5`) cleanly separated from self-reported free-text notes in `UnderstandingCheck.tsx`.
3. **B-3 — Deterministic Seeded Shuffling & Balanced Answer Keys:**
   - Implemented `deterministicShuffle` and `positionLetter` (`src/features/assessment/shuffleOptions.ts`) keyed by each learner's CSPRNG `assessmentSeed` persisted across reloads in `schema.ts`, `storage.ts`, and `ProgressContext.tsx`.
   - Balanced authored keys in `M01-L01.json` (`a` 40%, `b` 30%, `c` 30%), replaced off-scope `Q1 v2` / `REC1` items, and added a >60% answer-position concentration validator check in `curriculum/validate.ts`.
4. **B-4 — Historical Attainment Preservation & Practice Protection:**
   - `recordLabGrade` and `scheduler.ts` preserve `historicalIndependentPass` / `historicalAttainment` when re-running an already-passed lab variant (treated as practice) or submitting untouched starter code, and only flag `needsReview` on genuine non-starter failed attempts on a fresh unpassed variant.
   - `ExamDemoPage` / `examBrief.ts` separates verified `historicalIndependentPass` evidence from divergent `currentCode`.

---

## 2. File-by-File Summary (`9966721..b591fdf`)

### Created (4 files)
- `A` [shuffleOptions.ts](file:///c:/Users/henry/Documents/AXIOM/src/features/assessment/shuffleOptions.ts) — `deterministicShuffle` and `positionLetter` helpers for seeded MCQ/mechanism option randomization.
- `A` [nodePyodideRunner.ts](file:///c:/Users/henry/Documents/AXIOM/tests/unit/helpers/nodePyodideRunner.ts) — Shared Node Pyodide worker harness extracting `PYTHON_EXECUTOR_HELPER` verbatim from `public/python-runner.html`.
- `A` [sprint0_1e_integrity.test.ts](file:///c:/Users/henry/Documents/AXIOM/tests/unit/sprint0_1e_integrity.test.ts) — 6 unit/integration tests verifying B-1 exploits/AST constraints/N-8 varied-input trials, B-2/B-4/N-4 mastery invariants, B-3 shuffling & validator key-skew rejection, and N-3/N-7 edge cases & IDB migration.
- `A` [sprint0_1e.spec.ts](file:///c:/Users/henry/Documents/AXIOM/tests/e2e/sprint0_1e.spec.ts) — Live Chromium Playwright E2E suite verifying B-1 exploits, N-8 anti-hardcoding, B-4 protection, B-2/B-3 multi-dimensional evidence & seeded reload stability, and N-5 360px mobile Axe WCAG + `scrollable-region-focusable` across all key routes.

### Modified (44 files)
- **Curriculum & Schema (5):** [lesson.schema.ts](file:///c:/Users/henry/Documents/AXIOM/curriculum/schemas/lesson.schema.ts), [index.ts](file:///c:/Users/henry/Documents/AXIOM/curriculum/index.ts), [validate.ts](file:///c:/Users/henry/Documents/AXIOM/curriculum/validate.ts), [M01-L01.json](file:///c:/Users/henry/Documents/AXIOM/curriculum/modules/M01/M01-L01.json) (`v0.5.0`), [M01-diagnostic.json](file:///c:/Users/henry/Documents/AXIOM/curriculum/modules/M01/M01-diagnostic.json).
- **Python Runtime & Sandbox (4):** [python-runner.html](file:///c:/Users/henry/Documents/AXIOM/public/python-runner.html), [python.worker.ts](file:///c:/Users/henry/Documents/AXIOM/src/workers/python.worker.ts), [pythonRuntime.ts](file:///c:/Users/henry/Documents/AXIOM/src/features/python/pythonRuntime.ts), [types.ts](file:///c:/Users/henry/Documents/AXIOM/src/features/python/types.ts).
- **Progress, Review Scheduler & Exam Brief (7):** [scheduler.ts](file:///c:/Users/henry/Documents/AXIOM/src/features/review/scheduler.ts), [ProgressContext.tsx](file:///c:/Users/henry/Documents/AXIOM/src/features/progress/ProgressContext.tsx), [schema.ts](file:///c:/Users/henry/Documents/AXIOM/src/features/progress/schema.ts), [storage.ts](file:///c:/Users/henry/Documents/AXIOM/src/features/progress/storage.ts), [types.ts](file:///c:/Users/henry/Documents/AXIOM/src/features/progress/types.ts), [examBrief.ts](file:///c:/Users/henry/Documents/AXIOM/src/features/exam/examBrief.ts), [PythonLabWorkspace.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/labs/PythonLabWorkspace.tsx).
- **Assessment, Blocks & Visual Simulators (9):** [BlockRenderer.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/blocks/BlockRenderer.tsx), [registry.ts](file:///c:/Users/henry/Documents/AXIOM/src/components/blocks/registry.ts), [MisconceptionQuiz.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/lesson/MisconceptionQuiz.tsx), [PredictionChallenge.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/lesson/PredictionChallenge.tsx), [UnderstandingCheck.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/lesson/UnderstandingCheck.tsx), [ExecutionTraceStepper.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/visuals/ExecutionTraceStepper.tsx), [NameBindingStepper.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/visuals/NameBindingStepper.tsx), [ProgramExecutionVisualizer.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/visuals/ProgramExecutionVisualizer.tsx), [TypeConversionPlayground.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/visuals/TypeConversionPlayground.tsx).
- **Pages & Styles (9):** [DiagnosticPage.tsx](file:///c:/Users/henry/Documents/AXIOM/src/pages/DiagnosticPage.tsx), [ExamDemoPage.tsx](file:///c:/Users/henry/Documents/AXIOM/src/pages/ExamDemoPage.tsx), [LabStudioPage.tsx](file:///c:/Users/henry/Documents/AXIOM/src/pages/LabStudioPage.tsx), [LessonPage.tsx](file:///c:/Users/henry/Documents/AXIOM/src/pages/LessonPage.tsx), [MissionControlPage.tsx](file:///c:/Users/henry/Documents/AXIOM/src/pages/MissionControlPage.tsx), [ModuleOverviewPage.tsx](file:///c:/Users/henry/Documents/AXIOM/src/pages/ModuleOverviewPage.tsx), [PortfolioPage.tsx](file:///c:/Users/henry/Documents/AXIOM/src/pages/PortfolioPage.tsx), [ReviewPage.tsx](file:///c:/Users/henry/Documents/AXIOM/src/pages/ReviewPage.tsx), [components.css](file:///c:/Users/henry/Documents/AXIOM/src/styles/components.css).
- **Deploy Config, Docs & Existing Tests (10):** [netlify.toml](file:///c:/Users/henry/Documents/AXIOM/netlify.toml), [DECISIONS.md](file:///c:/Users/henry/Documents/AXIOM/docs/DECISIONS.md), [blockReuse.test.ts](file:///c:/Users/henry/Documents/AXIOM/tests/unit/blockReuse.test.ts), [examBrief.test.ts](file:///c:/Users/henry/Documents/AXIOM/tests/unit/examBrief.test.ts), [progressAndReview.test.ts](file:///c:/Users/henry/Documents/AXIOM/tests/unit/progressAndReview.test.ts), [pythonExamples.test.ts](file:///c:/Users/henry/Documents/AXIOM/tests/unit/pythonExamples.test.ts), [pythonRuntime.test.ts](file:///c:/Users/henry/Documents/AXIOM/tests/unit/pythonRuntime.test.ts), [sprint0.spec.ts](file:///c:/Users/henry/Documents/AXIOM/tests/e2e/sprint0.spec.ts), [sprint0_1b.spec.ts](file:///c:/Users/henry/Documents/AXIOM/tests/e2e/sprint0_1b.spec.ts), [sprint0_1d.spec.ts](file:///c:/Users/henry/Documents/AXIOM/tests/e2e/sprint0_1d.spec.ts).

*(Plus this report added in the documentation follow-up commit.)*

---

## 3. Verified Automated Checks

Executed sequentially after the final code and test edits (verified commit `b591fdfda32008fa673e336ffb7c11936952234d`):

| Command | Result | Exact Observed Outcome |
| --- | --- | --- |
| `npm run typecheck` | Pass | `tsc --noEmit` exited `0` (0 TypeScript errors) |
| `npm run test` | Pass | `vitest run` — **9 / 9 test files passed**, **55 / 55 tests passed** in `90.28s` (`curriculum.test.ts` 10/10, `progressAndReview.test.ts` 5/5, `pythonRuntime.test.ts` 8/8, `securityAndSecrets.test.ts` 3/3, `examBrief.test.ts` 3/3, `sprint0_1d.test.tsx` 6/6, `blockReuse.test.ts` 4/4, `pythonExamples.test.ts` 10/10, `sprint0_1e_integrity.test.ts` 6/6) |
| `npm run build` | Pass | `prebuild` verified 5 Pyodide `v0.29.5` assets; `tsc --noEmit && vite build` transformed 2,327 modules and built in `1.21s` |
| `npm run test:e2e` | Pass | `playwright test` — **12 / 12 E2E tests passed** in `2.9m` against `http://127.0.0.1:4173/` across `sprint0.spec.ts` (3/3), `sprint0_1b.spec.ts` (1/1), `sprint0_1c.spec.ts` (3/3), `sprint0_1d.spec.ts` (2/2), and `sprint0_1e.spec.ts` (3/3) |

---

## 4. Blocking & High-Priority Verification Evidence (`B-1..B-4`, `N-8`)

- **B-1 (Runtime Isolation & Exploit Mitigation):**
  - *Unit (`sprint0_1e_integrity.test.ts`):* Proved `sys._getframe(1).f_locals["test_code"] = "pass"`, forged `js.postMessage` result spoofing, `builtins` poisoning, and `requestId = 1` predictability are rejected (`status: 'integrity_flagged'`, `passedCount: 0`, cryptographic `requestId`, `gradingChannel: 'snapshot_trusted_js'`). Also proved AST constraints block disallowed `def` / `if` / `import math` on introductory top-level labs (`status: 'constraint_violation'`) while permitting them on `M01-diag-debug`.
  - *Live Browser (`sprint0_1e.spec.ts` on `/lab/M01-L01-lab1`):* Frame-walk exploit and forged `js.postMessage` loop both render `Integrity Check Flagged (0/8 Passed)`, display `[data-testid="lab-policy-alert"]`, record `kind === 'integrity_flagged'` in `runtimeEvents`, and leave `passedIndependently` falsy.
- **N-8 (Varied-Input Anti-Hardcoding Grading):**
  - *Unit + Browser (`sprint0_1e_integrity.test.ts`, `sprint0_1e.spec.ts`):* Submitting literal outputs (`raw_score = " 78.5 "`, `bonus = 6.5`, `target_score = 85.0`, `parsed_score = 78.5`, `baseline_score = 78.5`, `final_score = 85.0`, `exact_target = True`) passes the 6 nominal checks (`6/8 Passed`) and fails both AST-substituted varied `inputTrials` evaluated in trusted parent JS (`snapshot_trusted_js`). Genuine `float(raw_score)` solutions pass `8/8 Passed (Independent)`.
- **B-2 (Multi-Dimensional Mastery):**
  - *Unit (`progressAndReview.test.ts`, `sprint0_1e_integrity.test.ts`) + Browser (`sprint0.spec.ts`, `sprint0_1e.spec.ts`):* Single-item MCQ commits or passing Lab 1 alone never mark `M01.L01.OBJ1..5` `'demonstrated'` (`0 / 5` on Mission Control until required dimensions align). `M01.L01.OBJ4` (`recognition` + `understanding`) reaches `'demonstrated'` via `PRED1` + `Q4`, while `OBJ1..OBJ3, OBJ5` require `recognition`, `understanding`, `implementation`, and `transfer`. Self-reported reflection notes in `UnderstandingCheck` never award `understanding`; deterministic `mechanismCheck` (`M01-L01-MECH-OBJ3`) is required.
- **B-3 (Seeded Shuffling & Balanced Answer Keys):**
  - *Unit (`curriculum.test.ts`, `sprint0_1e_integrity.test.ts`) + Browser (`sprint0_1e.spec.ts`):* Confirmed `assessmentSeed` persists cleanly immediately after initial hydration so Question 1 option `[data-option-id]` order stays identical across `page.reload()`, keyboard `ArrowDown` updates roving selection cleanly, and `validateCurriculum` rejects skewed option sets with >60% concentration on a single key index.
- **B-4 (Preserved Historical Attainment & Starter-Code Protection):**
  - *Unit + Browser (`sprint0_1e_integrity.test.ts`, `sprint0_1e.spec.ts`, `sprint0.spec.ts`):* After an independent pass on Lab 1 `v1`, the workspace switches to `Practice Mode (Historical Pass Preserved)` and disables `Independent Assessment Mode` for `v1`; introducing a failing edit or running untouched starter code on Lab 2 preserves `historicalIndependentPass.variantId === 'v1'` and never forces `needsReview = true` or `implementationInvalidated`. `ExamDemoPage` separates `historicalIndependentPass` from unverified `currentCode` edits.

---

## 5. Security Boundary Disclosure (Honest Browser-Local Limits)

AXIOM Sprint 0.1E runs 100% locally in the user's browser with **no backend grading server, no user accounts, and no server-side signing keys**. Accordingly, **no browser-local runtime can be described as tamperproof**:
- A learner with access to Browser DevTools or local IndexedDB / `localStorage` (`axiom_progress_v2`) can inspect scripts, intercept in-memory JS state, or hand-edit stored progress JSON on their own machine.
- Sprint 0.1E hardens the Python runner boundary against accidental leaks and *in-Pyodide* Python code exploits (`_getframe`, `builtins` tampering, `js.postMessage` forgery, AST bypasses, hardcoded literal answers), and establishes the clean architectural seam (`constraints` + varied-input `inputTrials` + multi-dimensional `EvidenceRecord` schema) needed when a server-verified examiner is introduced in a later milestone.
- Portfolio / Exam Brief views explicitly label browser-local evidence as locally verified self-study records rather than remotely proctored credentials.

---

## 6. Known Limitations & Deployment Gate Status

1. **N-1 Live Production / Deploy-Preview Header Verification Pending Deployment:**
   `netlify.toml` was reviewed and updated with explicit documentation preserving sandboxed `/python-runner.html` CSP, `X-Frame-Options`, and `Cache-Control` rules, but **no public deployment or Netlify deploy preview was performed** in this sprint (per Founder constraint: never deploy publicly and never merge to `main`). Verifying live production HTTP response headers via `curl -sI <deploy-preview-url>/python-runner.html` remains an open deployment gate prior to production release.
2. **Client-Side Persistence Only:** All progress lives in browser IndexedDB (`axiom_academy_v1`) and `localStorage` (`axiom_progress_v2`), backed up manually via Settings JSON export/import.
3. **Single Published Lesson Module (`M01-L01`):** Modules `M02–M12` remain explicitly locked/unpublished per curriculum governance.

---

## 7. Requirement Acceptance Matrix (`B-1..B-4`, `N-1..N-9`)

| ID | Requirement Summary | Status | Primary Evidence |
| --- | --- | --- | --- |
| **B-1** | Isolate Pyodide grading (`MessageChannel`, frame separation, AST policy, builtins/modules check, CSPRNG tokens/requestIds, parent-JS trial eval) | **Pass (Local Verified)** | `sprint0_1e_integrity.test.ts`, `sprint0_1e.spec.ts`, `pythonRuntime.test.ts` |
| **B-2** | Multi-dimensional evidence mastery (`recognition`, `understanding`, `implementation`, `transfer`); deterministic `mechanismCheck`; no single-pass promotion | **Pass** | `progressAndReview.test.ts`, `sprint0_1e_integrity.test.ts`, `sprint0_1e.spec.ts`, `sprint0.spec.ts` |
| **B-3** | Seeded option shuffling persisted across reload, position letters (`A./B./C.`), balanced `M01-L01` keys, validator >60% concentration guard | **Pass** | `curriculum.test.ts`, `sprint0_1e_integrity.test.ts`, `sprint0_1e.spec.ts` |
| **B-4** | Preserve `historicalIndependentPass` / `historicalAttainment`; practice mode default on re-runs; untouched starter safety; clear Exam Brief separation | **Pass** | `examBrief.test.ts`, `sprint0_1e_integrity.test.ts`, `sprint0.spec.ts`, `sprint0_1e.spec.ts` |
| **N-1** | Verify Netlify headers (`netlify.toml` CSP/frame headers) against deploy preview | **Pending Deploy Gate** | `netlify.toml` updated & documented; live `curl -sI` deferred until deploy preview |
| **N-2** | Exact Python 3.13 `TypeError` wording in `NameBindingStepper` | **Pass** | `NameBindingStepper.tsx`, `sprint0_1d.test.tsx`, `sprint0_1c.spec.ts` |
| **N-3** | `TypeConversionPlayground` `BigInt` ints, Python repr edge cases, unsupported escape rejection | **Pass** | `TypeConversionPlayground.tsx`, `sprint0_1e_integrity.test.ts` |
| **N-4** | Self-reported recall updates `retention` only without restoring invalidated implementation | **Pass** | `scheduler.ts`, `progressAndReview.test.ts`, `sprint0_1e_integrity.test.ts` |
| **N-5** | Keyboard-focusable (`tabIndex={0}` / `region`) horizontal scroll tables & `<pre>` containers on 360px mobile | **Pass** | `sprint0_1e.spec.ts` (0 `scrollable-region-focusable` across routes at 360px) |
| **N-6** | Remove fixed sleeps/wait hacks in `sprint0_1d.spec.ts`; wait for animations/hydration deterministically | **Pass** | `sprint0_1d.spec.ts` (2/2 pass in E2E) |
| **N-7** | Immediate IDB write-back on `v1 -> v2` migration + IDB quarantine fallback on `QuotaExceededError` | **Pass** | `storage.ts`, `progressAndReview.test.ts`, `sprint0_1e_integrity.test.ts` |
| **N-8** | Varied-input AST trial grading + upgraded `v2` lab parity + beginner-compatible `Q1 v2`/`REC1` | **Pass** | `curriculum.test.ts`, `pythonExamples.test.ts`, `sprint0_1e_integrity.test.ts`, `sprint0_1e.spec.ts` |
| **N-9** | Architecture docs updated (`docs/DECISIONS.md` ADR-002/003/004 & Sprint 0.1E report) | **Pass** | `docs/DECISIONS.md`, `docs/SPRINT_0_1E_REPORT.md` |
