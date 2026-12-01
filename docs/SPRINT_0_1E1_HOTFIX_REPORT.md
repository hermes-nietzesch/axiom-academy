# AXIOM Research Academy — Sprint 0.1E.1 Acceptance Hotfix Report

- **Repository:** `hermes-nietzesch/axiom-academy`
- **Branch:** `feat/sprint-0-platform-foundation`
- **Verified Remote Baseline SHA:** `e2dc38b51e37dcbcb78fdc3664bf5a9756145f9b`
- **Tested Code Commit SHA:** `c8eca233eba29b629106f042ac08af82c69534d1`
- **Scope:** Narrow acceptance hotfix per `AXIOM_Transfer/05_Active_Work/SPRINT_0_1E1_HOTFIX.md` and `AXIOM_Transfer/02_Audits/AXIOM_SPRINT_0_1E_FINAL_VERIFICATION.md`
- **Merge / Deploy Status:** Not merged to `main` (`main` untouched); not deployed publicly (requires founder approval)

---

## 1. Acceptance Criteria & Implemented Fixes

### R-1 — Varied Input Integrity, Lookup-Table Rejection, Alternative Solutions & Private Feedback
- **Per-Attempt Seeded Trial Generator (`src/features/python/trialGenerator.ts`):**
  - Replaced static replay reliance with a deterministic, seeded FNV-1a + Mulberry32 PRNG (`generateDynamicTrials`) driven by a fresh per-attempt CSPRNG `trialSeed` (`crypto.getRandomValues` / `crypto.randomUUID` fallback in `PythonRuntimeManager.gradeLab`, persisted on `LabAttemptRecord.trialSeed`).
  - Covers both labs and both variants via curriculum-configured `trialGenerator` specs (`kind: 'score_normalization'` on `M01-L01-lab1` `v1`/`v2`, `kind: 'parcel_weight'` on `M01-L01-lab2` `v1`/`v2`), using binary-exact quarter steps (`0.25`) so floating-point checks stay exact.
  - Expected outputs and varied input overrides stay inside trusted parent TypeScript (`snapshot_trusted_js` channel), never shipped in public `tests` assertions.
- **Hidden Feedback Privacy (`src/features/python/pythonRuntime.ts`):**
  - Updated `evaluateTrialSnapshot(..., hideDetails = true)` and `gradeLab(..., revealTrialDetails = false)` so learner-facing feedback redacts concrete hidden input values, expected variable values, expected stdout, and `KeyError` lookup keys (returning conceptual mismatch / `KeyError` hints instead).
  - Scrubbed curriculum `inputTrials[].label` values in `curriculum/modules/M01/M01-L01.json` to conceptual labels (`Hidden varied-input check 1...`, `Hidden varied-input check 2...`).
- **Legitimate Alternative Solutions & AST Overrides (`public/python-runner.html`, `src/workers/python.worker.ts`):**
  - Passed `_enumerate_fn = enumerate` to `_make_axiom_helpers` and extended `_run_learner` AST statement overriding to rewrite top-level tuple/list-unpacked input assignments (e.g., `raw_score, bonus, target_score = " 78.5 ", 6.5, 85.0`) as well as single-name assignments.
  - Clarified starting input declaration requirements across all four labs/variants in `M01-L01.json` (`Keep each starting input declaration on its own top-level line unchanged...`).
  - Verified legitimate alternatives pass (`float(raw_score.strip())`, tuple-unpacked inputs, reversed `target_score == final_score`, `round(..., 2)` / `not (net_kg > exact_limit_kg)`).

### R-2 — Recoverable Learning Progression (Fresh & Migrated v1)
- **Equivalent Recovery Variants (`curriculum/modules/M01/M01-L01.json`, `curriculum/schemas/lesson.schema.ts`, `curriculum/index.ts`, `curriculum/validate.ts`):**
  - Authored fresh equivalent variants (`v2`, `v3`) for `M01-L01-PRED1`, `M01-L01-MECH-OBJ3`, and `M01-L01-MECH-OBJ5` (kept in sync across `understandingChecks` and `blocks[]`), alongside schema validation in `validate.ts`.
  - Updated `PredictionAttempt`, `UnderstandingCheckAttempt`, `ProgressContext`, `PredictionChallenge.tsx`, and `UnderstandingCheck.tsx` to lock per-variant submissions (`variants[variantId]`) while allowing learners whose `v1` attempt failed (or migrated from v1 without verified `evidenceRecords`) to attempt an unseen equivalent `v2`/`v3` check and earn verified `understanding`.
- **Two Defects Diagnosed & Fixed During Recovery Testing:**
  1. `src/features/review/scheduler.ts`: When a migrated v1 objective had `legacyUnverified === true` and a past `nextReviewAt` timestamp, reaching fresh verified `coreMet === true` kept the stale v1 `nextReviewAt`, leaving `getEffectiveObjectiveStatus` as `'review_due'` instead of `'demonstrated'`. Updated `hasVerifiedActiveSchedule = base.nextReviewAt !== null && !base.legacyUnverified` so newly verified mastery starts a fresh schedule window and reaches `5 / 5`.
  2. `src/components/lesson/PredictionChallenge.tsx`: Removed `draftSelections` / `challenge.id` from the `useEffect` dependency array syncing `saved?.activeVariantId` so selecting a draft option on `v2` no longer snaps `activeVariantId` back to `v1`.

### C9 & Audit Check 8 — Rubric Exposure Prevention
- **`src/components/lesson/UnderstandingCheck.tsx` & `src/features/progress/ProgressContext.tsx`:**
  - Clicking `Save & Compare Key Concepts` before committing `v1` (or having pre-existing revealed reflection notes prior to `v1` commit) invokes `recordUnderstandingRubricExposure(checkId, objectiveId)`, marking `rubricExposedBeforeV1: true`.
  - Submitting `v1` on a rubric-exposed check records `assisted: true` (`Formative Only (Rubric Exposed)`), preventing independent `understanding` credit on `v1`; the learner must pass an unseen equivalent check (`v2`/`v3`).
  - Added `recordUnderstandingRubricExposure` non-empty `objectiveId` resolution (`objectiveId` argument / curriculum lookup fallback) so schema validation via `AxiomProgressStateSchema` never quarantines persisted notes across reload.
- **`src/features/review/scheduler.ts` (`deriveObjectiveCompetency`, `recordObjectivePractice`):**
  - Enforced `!record.assisted` / `!isAssisted` checks on `recognition` and `understanding` as well as `implementation` and `transfer`.

### C10 — Browser Test Synchronization
- **`tests/e2e/sprint0_1e.spec.ts`:**
  - Replaced stale text assertions with `.poll(...)` synchronization waiting on `runtimeEvents.length`, `labs[id].attempts.length`, and `lastTestedSnapshot.timestamp` after test runs, eliminating race conditions against prior badges/banners in steps 2 and 5.

### Small Corrections & Balance
- **Mobile 360px Wrapping (`src/styles/components.css`):** Changed `.badge` from `white-space: nowrap` to `max-width: 100%; white-space: normal; overflow-wrap: anywhere; line-height: 1.35;`, eliminating horizontal overflow in Chapter 5 at 360px width.
- **Legacy Label Preservation (`src/features/review/scheduler.ts`, `src/pages/LessonPage.tsx`, `src/pages/ModuleOverviewPage.tsx`):** Preserved `legacyUnverified: coreMet ? false : Boolean(base.legacyUnverified)` through partial new evidence and rendered `legacy historical (unverified)` instead of ambiguous `historical` while unverified.
- **Option-Length Balancing (`curriculum/modules/M01/M01-L01.json`):** Balanced option phrasing lengths on `Q1 v1`/`v2`, `Q2 v1`, `Q5 v1`, and `MECH-OBJ3`/`MECH-OBJ5` variants while preserving existing test-matched substrings (`Both return a boolean`, ``raises a `SyntaxError` ``).
- **Test Isolation & Strict Selector Cleanup (`src/features/progress/storage.ts`, `tests/unit/sprint0_1e_integrity.test.ts`, `tests/e2e/sprint0_1b.spec.ts`):** Chained `clearAllStoredProgress()` onto `writeQueue`, exported `flushPendingSavesForTesting()`, and disambiguated Chapter 3 `<h2>` heading (`level: 2`) in `sprint0_1b.spec.ts`.

---

## 2. Changed Files (`e2dc38b..c8eca23`, 23 files)

- **Added (1):**
  - [trialGenerator.ts](file:///c:/Users/henry/Documents/AXIOM/src/features/python/trialGenerator.ts)
- **Modified Curriculum & Schemas (4):**
  - [lesson.schema.ts](file:///c:/Users/henry/Documents/AXIOM/curriculum/schemas/lesson.schema.ts)
  - [index.ts](file:///c:/Users/henry/Documents/AXIOM/curriculum/index.ts)
  - [validate.ts](file:///c:/Users/henry/Documents/AXIOM/curriculum/validate.ts)
  - [M01-L01.json](file:///c:/Users/henry/Documents/AXIOM/curriculum/modules/M01/M01-L01.json)
- **Modified Runtime, Progress, Review, Components, Pages & Styles (15):**
  - [python-runner.html](file:///c:/Users/henry/Documents/AXIOM/public/python-runner.html)
  - [python.worker.ts](file:///c:/Users/henry/Documents/AXIOM/src/workers/python.worker.ts)
  - [pythonRuntime.ts](file:///c:/Users/henry/Documents/AXIOM/src/features/python/pythonRuntime.ts)
  - [types.ts](file:///c:/Users/henry/Documents/AXIOM/src/features/python/types.ts)
  - [types.ts](file:///c:/Users/henry/Documents/AXIOM/src/features/progress/types.ts)
  - [schema.ts](file:///c:/Users/henry/Documents/AXIOM/src/features/progress/schema.ts)
  - [storage.ts](file:///c:/Users/henry/Documents/AXIOM/src/features/progress/storage.ts)
  - [ProgressContext.tsx](file:///c:/Users/henry/Documents/AXIOM/src/features/progress/ProgressContext.tsx)
  - [scheduler.ts](file:///c:/Users/henry/Documents/AXIOM/src/features/review/scheduler.ts)
  - [PythonLabWorkspace.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/labs/PythonLabWorkspace.tsx)
  - [PredictionChallenge.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/lesson/PredictionChallenge.tsx)
  - [UnderstandingCheck.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/lesson/UnderstandingCheck.tsx)
  - [LessonPage.tsx](file:///c:/Users/henry/Documents/AXIOM/src/pages/LessonPage.tsx)
  - [ModuleOverviewPage.tsx](file:///c:/Users/henry/Documents/AXIOM/src/pages/ModuleOverviewPage.tsx)
  - [components.css](file:///c:/Users/henry/Documents/AXIOM/src/styles/components.css)
- **Modified Tests (3):**
  - [sprint0_1e_integrity.test.ts](file:///c:/Users/henry/Documents/AXIOM/tests/unit/sprint0_1e_integrity.test.ts)
  - [sprint0_1b.spec.ts](file:///c:/Users/henry/Documents/AXIOM/tests/e2e/sprint0_1b.spec.ts)
  - [sprint0_1e.spec.ts](file:///c:/Users/henry/Documents/AXIOM/tests/e2e/sprint0_1e.spec.ts)

---

## 3. Verification Results (Run Against Final Code Tree / SHA `c8eca233eba29b629106f042ac08af82c69534d1`)

| Command | Outcome | Observed Details |
| :--- | :--- | :--- |
| `npm run typecheck` | Pass | `tsc --noEmit` exited `0` (0 TypeScript errors) |
| `npm run test` | Pass | `vitest run` — **9 / 9 test files passed**, **58 / 58 tests passed** in `133.61s` (`curriculum.test.ts` 10/10, `progressAndReview.test.ts` 5/5, `pythonRuntime.test.ts` 8/8, `securityAndSecrets.test.ts` 3/3, `examBrief.test.ts` 3/3, `sprint0_1d.test.tsx` 6/6, `blockReuse.test.ts` 4/4, `pythonExamples.test.ts` 10/10, `sprint0_1e_integrity.test.ts` 9/9) |
| `npm run build` | Pass | `prebuild` verified 5 Pyodide `v0.29.5` assets (`0 copied`); `tsc --noEmit && vite build` transformed `2328 modules` and built in `1.35s` |
| `npm run test:e2e` | Pass | `playwright test` against local Vite preview `http://127.0.0.1:4173/` — **13 / 13 E2E tests passed** in `3.2m` across `sprint0.spec.ts` (3/3), `sprint0_1b.spec.ts` (1/1), `sprint0_1c.spec.ts` (3/3), `sprint0_1d.spec.ts` (2/2), and `sprint0_1e.spec.ts` (4/4) |

### Key Verified Scenarios
1. **R-1 Live & Node Pyodide Proof (`sprint0_1e_integrity.test.ts`, `sprint0_1e.spec.ts`):** Lookup-table bypasses failed across `M01-L01-lab1` (`v1`, `v2`) and `M01-L01-lab2` (`v1`, `v2`) with no hidden expected values or `KeyError` lookup keys leaked; genuine alternative solutions passed; per-attempt `trialSeed` values differed across runs.
2. **R-2 & C9 Recovery Proof (`sprint0_1e_integrity.test.ts`, `sprint0_1e.spec.ts`):** Fresh learners who missed `M01-L01-PRED1`, exposed `MECH-OBJ3` rubric before `v1` commit, and missed `MECH-OBJ5` `v1` recovered cleanly via unseen `v2` variants to `5 / 5` demonstrated mastery without resetting progress.
3. **Migrated v1 Learner Proof (`sprint0_1e_integrity.test.ts`, `sprint0_1e.spec.ts`):** Legacy `axiom_progress_v1` learners with pre-revealed `PRED1` and unverified `OBJ1` retained `(1 legacy unverified)` / `legacy historical (unverified)` on partial evidence (`Q1`), then recovered via fresh `PRED1 v2` + remaining checks/labs to `5 / 5` with `legacyUnverified` cleared.
4. **Mobile 360px Accessibility & Overflow Sweep (`sprint0.spec.ts`, `sprint0_1d.spec.ts`, `sprint0_1e.spec.ts`):** Verified zero horizontal overflow at 360px across Chapter 3, Chapter 4, Chapter 5 (`.badge` wrap fix), Mission Control, Lab Studio, Exam Demo, and Portfolio, with zero `@axe-core/playwright` violations.

---

## 4. Limitations & Open Deployment Gates

- **Client-Local Browser Execution & Storage Limits:** All Pyodide execution, curriculum bundles, trial generators, and IndexedDB/`localStorage` persistence run locally in the learner's browser. These mechanisms enforce pedagogical guardrails and deterministic grading against code/variant shortcuts, but browser-local state is not tamperproof against a user modifying DevTools, local storage, or client memory without a server-side grader.
- **N-1 Production Header Check (Unverified Local Deploy Gate):** Cross-Origin Isolation / security headers configured in [netlify.toml](file:///c:/Users/henry/Documents/AXIOM/netlify.toml) (`COOP`/`COEP`/`CSP`) were not verified against a live Netlify deploy preview in this local-only hotfix turn; Netlify deployment remains gated behind founder approval.
- **Transient Parallel CPU Note in Unit Suite:** Under an earlier parallel run before code edits were complete, `blockReuse.test.ts` hit one 5s lazy-import timeout (`NameBindingStepper`) under concurrent CPU load; on subsequent full `npm run test` runs (including the final clean run after all edits), all 9/9 files and 58/58 tests passed cleanly without modification.
