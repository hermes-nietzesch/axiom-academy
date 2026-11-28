# AXIOM Sprint 0.1 Handoff & Acceptance Matrix

**Date:** 2026-11-28  
**Branch:** `feat/sprint-0-platform-foundation`  
**Verifiers:** `verifier-a` (Sprint 0.1A) & `verifier-b` (Sprint 0.1B)  
**Environment:** Node `v22.19.0` (`.nvmrc` pinned), `vitest@5.1.2`, `@playwright/test@1.65.1`, `@axe-core/playwright@4.14.1`, `pyodide@0.29.5`

---

## 1. Automated Verification Gate Summary (Post-Final Edits)

| Gate | Command | Scope & Observed Result | Status |
|---|---|---|---|
| TypeScript | `npm run typecheck` | `tsc --noEmit` across `src/`, `curriculum/`, `tests/` — **0 errors** | **PASS** |
| Unit & Node-Pyodide | `npm run test` | `vitest run` — **7 files, 38 tests passed** (`25.36s` total): `securityAndSecrets.test.ts` (3), `examBrief.test.ts` (3), `pythonRuntime.test.ts` (6), `curriculum.test.ts` (8), `progressAndReview.test.ts` (5), `blockReuse.test.ts` (3), `pythonExamples.test.ts` (10 under Node `pyodide@0.29.5` + optional host Python 3) | **PASS** |
| Production Build | `npm run build` | `copy-pyodide.mjs` verified 5 Pyodide `v0.29.5` assets in `public/pyodide/v0.29.5/`; `tsc --noEmit && vite build` built 2,313 modules in `1.39s` | **PASS** |
| Playwright E2E + Axe | `npm run test:e2e` | `playwright test` against `vite preview` (`127.0.0.1:4173`) — **4/4 tests passed**: `sprint0_1b.spec.ts` (1 test, `44.3s`) + `sprint0.spec.ts` (3 tests: probes/keyboard/persistence `39.3s`, responsive `360/390/768/1440` + `@axe-core/playwright` WCAG 2.2 AA dark/light `54.3s`, full Chromium `--headless=new` `/favicon.svg` 200 `3.1s`); **0 console errors, 0 page errors, 0 serious/critical Axe violations, 0 horizontal overflow** | **PASS** |
| Git Hygiene | `git status --short docs/screenshots` | Approved Sprint 0.1B screenshots curated exclusively in `docs/screenshots/sprint-0-1/`; raw run artifacts stay gitignored in `test-results/screenshots/` | **PASS** |

---

## 2. Required Acceptance Matrix (`A1–A5`, `B1–B4`, `H1–H4`, `M1–M6`, `L1–L9`)

| ID | Requirement / Finding | Status | Commit / File(s) | Reproduction / Verification Path | Automated Test | Actual Result | Verification Class | Remaining Risk |
|---|---|---|---|---|---|---|---|---|
| **A1** | Evidence-based Schema v2 (`evidenceRecords`, `runtimeEvents`, separated `currentCode` / `lastTestedSnapshot` / `historicalIndependentPass`, locked quiz `firstAttempt`, `legacyUnverified`) | **PASS** | `f6aba53` / `src/features/progress/{types,schema,ProgressContext}.*` | Submit quiz -> retry locked; run lab -> edit draft -> verify snapshots stay separate; migrate v1 payload | `tests/unit/progressAndReview.test.ts` (`M-3`, `S-A`–`S-F`), `tests/e2e/sprint0.spec.ts` (`B-1`, `B-4`) | `schemaVersion: 2`, append-only `evidenceRecords`, non-fabricated `legacyUnverified` migration | **Reproduced** | Client-controlled browser storage remains non-tamperproof (disclosed in UI & exam brief) |
| **A2** | Attempt hygiene & anti-gaming (Practice vs Independent Assessment Mode, `assistanceEvents`, unseen `v2` variants, calibration-only diagnostic) | **PASS** | `f6aba53` / `MisconceptionQuiz.tsx`, `PythonLabWorkspace.tsx`, `DiagnosticPage.tsx`, `curriculum/index.ts` | Trigger `hint_on_fail`/`hint`/`pitfall` on Lab 2 `v1` -> verify Assessment disabled -> switch to `v2` -> passes independently | `tests/e2e/sprint0.spec.ts` (`B-1`, `B-5`), `tests/unit/progressAndReview.test.ts` (`M-6`) | `assistanceEvents` logged (`left_assessment`, `hint_on_fail`, `hint`, `pitfall`); `v2` restores Assessment Mode | **Reproduced** | Only `v1` and `v2` variants exist in Sprint 0.1; exhausting both requires resetting/practice |
| **A3** | Sandboxed Python runtime (self-hosted Pyodide `v0.29.5`, opaque `<iframe sandbox="allow-scripts">`, CSP `connect-src 'none'`, fresh worker per `gradeLab`, per-case isolation) | **PASS** | `f6aba53` / `public/python-runner.html`, `scripts/copy-pyodide.mjs`, `src/features/python/{pythonRuntime,harness,types}.ts`, `src/workers/python.worker.ts` | Execute `js.fetch` & `js.indexedDB.open` in `/lab/sandbox`; poison `builtins.float` then grade Lab 1 | `tests/e2e/sprint0.spec.ts` (`B-2`, `H-2`), `tests/unit/pythonExamples.test.ts` (`P-1`–`P-5`), `tests/unit/pythonRuntime.test.ts` | `FETCH_BLOCKED`, `IDB_BLOCKED`, 0 exfil requests; Lab 1 grades `6/6 Passed (Independent)` | **Reproduced** | Opaque iframe + Blob worker relies on Chromium/WebAssembly runtime isolation; native Python/CLI tooling remains out of browser scope |
| **A4** | Competency dimensions (5 booleans), scheduler invariants (`S-A`–`S-F`), dynamic `computeNextAction`, honest `buildManualExamBrief` | **PASS** | `f6aba53` + `ProgressContext.tsx` / `scheduler.ts`, `examBrief.ts`, `validate.ts` | Early recall practice before due date; cross-module `M02-L01` fixture; diverge Lab 1 draft after pass & inspect `/exam/M01` | `tests/unit/progressAndReview.test.ts`, `tests/unit/examBrief.test.ts`, `tests/unit/blockReuse.test.ts` | `reviewStepIndex` unchanged on early practice; `computeNextAction` recommends `M02-L01` dynamically; exam brief separates verified vs untested code | **Reproduced** | `[1,3,7,14,30]`-day intervals are an explicit rule-based heuristic, not an empirical forgetting curve |
| **A5** | Tooling, Node `.nvmrc`, `/favicon.svg`, `netlify.toml` CSP, WCAG 2.2 AA contrast & ARIA, storage quarantine UI | **PASS** | `f6aba53` / `.nvmrc`, `package.json`, `public/favicon.svg`, `netlify.toml`, `SettingsPage.tsx`, `tokens.css` | Launch `--headless=new`, verify `/favicon.svg` 200, sweep 9 routes × 2 themes × 4 widths with Axe, inspect quarantine recovery | `tests/e2e/sprint0.spec.ts`, `tests/unit/securityAndSecrets.test.ts` | `/favicon.svg` `200 image/svg+xml`, 0 Axe critical/serious issues, 0 overflow, 0 leaked secrets in `dist/` | **Reproduced** | `index.html` retains Google Fonts `<link>` with system font fallback when offline |
| **B1** | North Star UX: Mission Control SVG prerequisite map + 5-capability strip, Focus Mode default (no bottom console, collapsed mobile drawers), Workbench Mode preservation, `IBM Plex Sans` typography | **PASS** | Sprint 0.1B / `MissionControlPage.tsx`, `MissionMap.tsx`, `LessonPage.tsx`, `src/styles/*.css` | Load `/` & `/learn/M01/M01-L01` at `1440px`, `390px`, `360px`; click `M02`; toggle `Focus Mode` <-> `Workbench Mode`, scroll, reload | `tests/e2e/sprint0_1b.spec.ts`, `tests/e2e/sprint0.spec.ts` | SVG connectors + 5 capabilities visible; `.lesson-bottom-console` absent; mobile drawers collapsed; mode/scroll/notes preserved | **Reproduced** | `M02`–`M12` modules remain `not_yet_published` placeholders |
| **B2** | Reusable declarative block schema (`12` types), Zod validation, `BLOCK_REGISTRY`, `BlockRenderer`, `resolveLessonBlocks`, `EditableExperiment`, `UnderstandingCheck` | **PASS** | Sprint 0.1B / `lesson.schema.ts`, `validate.ts`, `docs/BLOCK_SCHEMA.md`, `src/components/blocks/*`, `EditableExperiment.tsx`, `UnderstandingCheck.tsx` | Render synthetic `M02-L01` (both explicit `blocks[]` & fallback synthesis) through `BlockRenderer` | `tests/unit/blockReuse.test.ts`, `tests/unit/curriculum.test.ts` | All 12 block types validated & rendered cleanly for synthetic `M02-L01` | **Reproduced** | Only `M01-L01` authors explicit `blocks[]` in production curriculum so far |
| **B3** | Gold-standard `M01-L01.json` (60 min, `"9" > "81"` hook, top-level labs + `v2`), Interactive Instruments A (`NameBindingStepper`) & B (`TypeConversionPlayground`), diagnostic `L-2`/`P-9`, `archive/M01-L08-cumulative-parsers.json` | **PASS** | Sprint 0.1B / `M01-L01.json`, `M01-diagnostic.json`, `archive/M01-L08-cumulative-parsers.json`, `NameBindingStepper.tsx`, `TypeConversionPlayground.tsx` | Step/predict/edit/Verify in Instrument A; select/predict/evaluate/Run in Instrument B; run all JSON snippets & labs in Node Pyodide | `tests/unit/pythonExamples.test.ts`, `tests/e2e/sprint0_1b.spec.ts` | All snippets pass; Instrument A `Prediction Confirmed` & Pyodide verified; Instrument B `ValueError` & native whitespace verified; top-level Lab 1 `1/6` -> `6/6` | **Reproduced** | `NameBindingStepper` constrained editor intentionally supports literals, aliases, `+`, `-`, `==`, `print` (not general Python syntax) |
| **B4** | Full Sprint 0.1B verification, cold/warm Pyodide benchmarks, bundle sizes, curated screenshots in `docs/screenshots/sprint-0-1/`, `SPRINT_0_1_HANDOFF.md`, `QA_LOG.md`, `README.md` | **PASS** | Sprint 0.1B / `tests/unit/{blockReuse,pythonExamples}.test.ts`, `tests/e2e/sprint0_1b.spec.ts`, `docs/{SPRINT_0_1_HANDOFF,QA_LOG}.md`, `README.md`, `docs/screenshots/sprint-0-1/*` | Run `typecheck`, `test`, `build`, `test:e2e`, inspect screenshots, measure `dist/` & Pyodide timings | `npm run typecheck`, `npm run test`, `npm run build`, `npm run test:e2e` | All 4 gates green; 18 curated screenshots verified & copied; `test-results/` stays gitignored | **Reproduced** | Browser benchmark reflects loopback `127.0.0.1`; remote cold fetch latency scales with user bandwidth |
| **H1** | Grader tampering (`_tests` in Python `__main__` globals; unvalidated case IDs/counts) | **PASS** | `f6aba53` / `src/features/python/{pythonRuntime,harness}.ts`, `public/python-runner.html`, `python.worker.ts` | Define fake `_tests` and poison `builtins.len` in learner code during `gradeLab` | `tests/unit/pythonExamples.test.ts` (`P-1`), `tests/unit/pythonRuntime.test.ts` | Tampered `_tests` fails grading; mismatched case IDs/counts raise `worker_error` | **Reproduced** | Client JS still controls local browser memory (expected for local v0.1 self-assessment) |
| **H2** | Interpreter poisoning across runs (`builtins` / `sys.modules` mutations persisting into grading) | **PASS** | `f6aba53` / `src/features/python/pythonRuntime.ts` (`gradeLab` spawns fresh worker/iframe) | Poison `builtins.float` and `math.isfinite` in `/lab/sandbox`, then grade Lab 1 | `tests/e2e/sprint0.spec.ts` (`H-2`), `tests/unit/pythonExamples.test.ts` (`P-2`, `P-5`) | Sandbox poisoning succeeds locally while subsequent `gradeLab` passes `6/6` in fresh instance | **Reproduced** | Fresh worker spawn adds minor overhead on graded runs (~hundreds of ms with cached buffers) |
| **H3** | Unsandboxed execution / same-origin storage & network access from learner Python | **PASS** | `f6aba53` / `public/python-runner.html`, `src/features/python/pythonRuntime.ts`, `netlify.toml` | Run `js.fetch("/audit-exfil")` and `js.indexedDB.open(...)` in `/lab/sandbox` | `tests/e2e/sprint0.spec.ts` (`B-2`) | Both calls blocked (`FETCH_BLOCKED`, `IDB_BLOCKED`); 0 requests sent | **Reproduced** | `IframePythonRunner` security relies on omitting `allow-same-origin` and CSP enforcement in modern browsers |
| **H4** | Runtime interruptions (`stopped`, `timeout`, `worker_error`) scored as failed attempts or demoting mastery | **PASS** | `f6aba53` / `ProgressContext.tsx`, `PythonLabWorkspace.tsx`, `schema.ts` | Pass Lab 1 -> edit to `while True: pass` -> `Run Tests` -> click `Stop` | `tests/unit/progressAndReview.test.ts` (`H-4`), `tests/e2e/sprint0.spec.ts` (`B-4`) | `runtimeEvents` records `stopped`; `M01.L01.OBJ2` stays `demonstrated` | **Reproduced** | None |
| **M1** | Failed practice runs demoting previously demonstrated objective mastery | **PASS** | `f6aba53` / `src/features/review/scheduler.ts` | Record independent pass, then failed practice run on same objective | `tests/unit/progressAndReview.test.ts` (`M-1`) | `historicalAttainment: true` and `status: 'demonstrated'` preserved | **Reproduced** | Only failed unseen assessment variant or failed due review flags `needsReview` |
| **M2** | Self-reported recall (`ReviewPage`) restoring invalidated implementation or granting mastery without coding passes | **PASS** | `f6aba53` / `src/features/review/scheduler.ts`, `src/pages/ReviewPage.tsx` | Submit `self_reported` recall when `independentPasses === 0` or `implementationInvalidated === true` | `tests/unit/progressAndReview.test.ts` (`M-2`, `S-E`, `S-F`), `tests/e2e/sprint0.spec.ts` | `retention` updates only; `implementation` stays `false` and `status` stays `learning` | **Reproduced** | None |
| **M3** | Schema v1 -> v2 migration fabricating passes or silent wipe on corrupt storage | **PASS** | `f6aba53` / `src/features/progress/{schema,storage}.ts`, `SettingsPage.tsx` | Migrate Sprint 0 `schemaVersion: 1` state; load `{corrupt_json_blob: true` | `tests/unit/progressAndReview.test.ts` (`M-3`, `M-4`) | Migrates with `legacyUnverified: true` & `evidenceRecords: []`; corrupt JSON quarantined in `axiom_progress_quarantine_v2` | **Reproduced** | None |
| **M4** | Stale IndexedDB overwriting newer `localStorage`, unserialized writes, silent write errors | **PASS** | `f6aba53` / `src/features/progress/storage.ts`, `ProgressContext.tsx`, `SettingsPage.tsx` | Load older IDB + newer `localStorage`; simulate `QuotaExceededError` on write | `tests/unit/progressAndReview.test.ts` (`M-4`) | Newest `updatedAt` wins; `lastStorageError` surfaces in UI alert banner | **Reproduced** | Browser private-browsing quota limits cannot be bypassed; user prompted to export JSON |
| **M5** | Curriculum `assessmentMapping` <-> `objectiveIds` bidirectional parity drift | **PASS** | `f6aba53` / `curriculum/validate.ts`, `curriculum/modules/M01/M01-L01.json` | Introduce mismatch in `assessmentMapping.labIds` and run `validateCurriculum` | `tests/unit/curriculum.test.ts` (`M-5`) | Validator rejects both directions with explicit parity error; `M01-L01` passes | **Reproduced** | None |
| **M6** | Baseline diagnostic pass awarding lesson objective mastery | **PASS** | `f6aba53` / `DiagnosticPage.tsx`, `ProgressContext.tsx`, `scheduler.ts` | Complete diagnostic MCQs + `M01-diag-debug` (`mode: 'diagnostic'`) | `tests/unit/progressAndReview.test.ts` (`M-6`) | Lesson `objectives` remain empty; `deriveObjectiveCompetency` shows `0` independent passes | **Reproduced** | None |
| **L1** | Lab requirements untestable or contradicted by tests (`.strip()` unnecessary with `float()`, ambiguous Lab 1 req 3) | **PASS** | `curriculum/modules/M01/M01-L01.json`, `archive/M01-L08-cumulative-parsers.json` | Inspect `M01-L01.json` & `archive` lab requirements + teach native `int()`/`float()` whitespace handling | `tests/unit/pythonExamples.test.ts` | Misleading `.strip()` requirement and ambiguous rounding removed; top-level labs accept any valid conversion | **Reproduced** | None |
| **L2** | Diagnostic starter false crash comment (`M01-diagnostic.json` starter didn't crash on `"N/A"`, only concatenated) | **PASS** | Sprint 0.1B / `curriculum/modules/M01/M01-diagnostic.json` | Inspect `debugLab.starterCode` and run tests under Pyodide | `tests/unit/pythonExamples.test.ts` | Starter comment accurately describes silent string concatenation vs `float("N/A")` `ValueError`; starter fails, solution passes `5/5` | **Reproduced** | None |
| **L3** | Exam brief Markdown code-fence injection via triple backticks inside learner code | **PASS** | `f6aba53` / `src/features/exam/examBrief.ts` | Pass learner code containing ```` ``` ```` and ````` ````` ````` into `buildManualExamBrief` | `tests/unit/examBrief.test.ts` (`L-3`) | `computeSafeBacktickFence` uses `maxRun + 1` (min 4) + `BEGIN_UNTRUSTED_LEARNER_DATA` markers | **Reproduced** | Explicit disclaimer notes delimiters alone do not defeat LLM prompt injection |
| **L4** | `initTimer` not cleared when worker enters `running` (penalizing slow WASM init) | **PASS** | `f6aba53` / `src/features/python/pythonRuntime.ts` | Simulate 65ms init + 70ms run under `initTimeoutMs: 90, timeoutMs: 120` | `tests/unit/pythonRuntime.test.ts` (`L-4`) | `initTimer` clears immediately on `running`; slow init + full exec succeeds | **Reproduced** | None |
| **L5** | Double `Ctrl/Cmd+Enter` & stale async execution race overwriting latest lab output | **PASS** | `f6aba53` / `PythonCodeEditor.tsx`, `PythonLabWorkspace.tsx`, `EditableExperiment.tsx`, `NameBindingStepper.tsx`, `TypeConversionPlayground.tsx` | Guarded via `isBusyRef` + monotonic `runTokenRef` across all runners | Code-reviewed in `PythonCodeEditor.tsx:96`, `PythonLabWorkspace.tsx:175-207`, `NameBindingStepper.tsx:825-836` | Stale async results discarded; `Mod-Enter` ignored while busy | **Code-Reviewed** | No dedicated concurrency stress test in unit suite |
| **L6** | Tests ran on unpinned host CPython; E2E depended on `cdn.jsdelivr.net` | **PASS** | `f6aba53` / `package.json`, `scripts/copy-pyodide.mjs`, `tests/unit/pythonExamples.test.ts`, `public/python-runner.html` | Run example/lab suite under pinned Node `pyodide@0.29.5` and E2E against self-hosted `/pyodide/v0.29.5/` | `tests/unit/pythonExamples.test.ts`, `tests/e2e/sprint0.spec.ts` | All example/lab tests run in `pyodide@0.29.5`; E2E loads self-hosted assets with zero CDN requests | **Reproduced** | Optional host CPython check remains secondary when `python` is on PATH |
| **L7** | Accessibility contrast & ARIA keyboard widgets (`tablist`, `radiogroup`, `separator`, scrollable `<pre>`) | **PASS** | `f6aba53` + Sprint 0.1B / `tokens.css`, `AppShell.tsx`, `BlockRenderer.tsx`, `PredictionChallenge.tsx`, `UnderstandingCheck.tsx`, `VariableMemoryVisualizer.tsx`, `MisconceptionQuiz.tsx`, `PythonLabWorkspace.tsx`, `LessonPage.tsx` | Run `@axe-core/playwright` (`wcag22aa`) across 9 routes × 2 themes + Arrow-key navigation checks | `tests/e2e/sprint0.spec.ts`, `tests/e2e/sprint0_1b.spec.ts` | **0 critical/serious Axe violations**; keyboard Arrow/Home/End/Tab verified across all interactive widgets | **Reproduced** | `focus` / `workbench` splitter Arrow-key tested at `1440px` desktop |
| **L8** | Secret scan omitted `tests/` and built `dist/` output | **PASS** | `f6aba53` / `tests/unit/securityAndSecrets.test.ts` | Scan `src/`, `curriculum/`, `tests/`, `index.html`, `netlify.toml`, and built `dist/assets/*` + HTML | `tests/unit/securityAndSecrets.test.ts` | 3/3 secret & CDN checks pass across source, tests, and `dist/` | **Reproduced** | Skips upstream `dist/pyodide/` vendor bundle (which contains Pyodide's internal fallback string) |
| **L9** | Missing `/favicon.svg` 404 console error on page load | **PASS** | `f6aba53` / `public/favicon.svg`, `index.html` | Request `/favicon.svg` and load `/` in both default headless and `--headless=new` | `tests/e2e/sprint0.spec.ts` | HTTP `200`, `Content-Type: image/svg+xml`, 0 console/page errors | **Reproduced** | None |

*(Additional Sprint 0.1A browser probe IDs verified in `tests/e2e/sprint0.spec.ts`: **B-1** quiz lock + `v2`, **B-2** iframe/CSP exfil block, **B-4** Stop-after-Pass + exam brief separation, **B-5** Practice assistance + `v2` restoration; **P-1/P-2/P-3/P-3b/P-5/P-9** Pyodide isolation & non-finite float probes in `tests/unit/pythonExamples.test.ts`.)*

---

## 3. Dependency Versions (Pinned in `package.json`)

- **Runtime:** `react@19.3.1`, `react-dom@19.3.1`, `react-router-dom@7.18.7`, `zod@4.6.7`, `idb@8.0.4`, `lucide-react@1.82.0`, `codemirror@6.0.2`, `@codemirror/view@6.44.2`, `@codemirror/state@6.7.6`, `@codemirror/lang-python@6.2.1`, `@codemirror/language@6.13.1`, `@codemirror/commands@6.11.2`, `@lezer/highlight@1.2.5`.
- **Dev & Test Tooling:** `vite@8.4.0`, `@vitejs/plugin-react@6.3.0`, `typescript@5.9.3`, `vitest@5.1.2`, `jsdom@29.0.0`, `@testing-library/react@16.3.3`, `@testing-library/jest-dom@8.0.0`, `@playwright/test@1.65.1`, `@axe-core/playwright@4.14.1`, `pyodide@0.29.5`, `@types/node@26.6.11`, `@types/react@19.3.3`, `@types/react-dom@19.3.0`.
- **Node Engine:** `>=22.19.0 <23 || >=24.0.0` (`.nvmrc` = `22.19.0`).

---

## 4. Cold/Warm Pyodide Benchmarks & Bundle / Asset Sizes

### 4.1 Observed Pyodide Timings (`test-results/pyodide-benchmark.json`)
- **Cold boot + first verification (`NameBindingStepper` -> `Verify in Real Python`):** **`5,847 ms`** wall time (`tests/e2e/sprint0_1b.spec.ts`).
- **Warm run (`TypeConversionPlayground` -> `Run in Pyodide`):** **`201 ms`** wall time.
- **Fresh-worker `gradeLab` (`Lab 2 v2` in `desktop-1440-dark-lab-studio.png`):** **`8 ms`** reported Python execution time once parent Pyodide `ArrayBuffer`s are cached.
- **Network / Bandwidth Assumptions:** Measured in Playwright headless Chromium against local `vite preview` (`http://127.0.0.1:4173`) with near-zero loopback RTT and unthrottled disk transfer. Real-world first-run cold boot adds network transfer time for the `11.72 MiB` self-hosted Pyodide `v0.29.5` payload until browser-cached.

### 4.2 Production Bundle & Lazy Asset Sizes (`dist/`)
- **Initial Load (`/` Mission Control — zero CodeMirror or Pyodide downloaded upfront):**
  - `dist/index.html`: `1.88 kB` (`0.82 kB` gzip)
  - `dist/assets/index-CqS-JWm_.css`: `21.43 kB` (`4.44 kB` gzip)
  - `dist/assets/index-C2ZDI5Gg.js`: `541.81 kB` (`160.27 kB` gzip)
  - `dist/favicon.svg`: `0.41 kB` (`408 B`)
- **Route-Split Lazy Chunks:**
  - `dist/assets/LessonPage-Cn0J3WMx.js`: `125.01 kB` (`29.50 kB` gzip)
  - `dist/assets/PythonLabWorkspace-D0K_6wKm.js` (CodeMirror 6): `482.95 kB` (`160.58 kB` gzip)
  - `dist/assets/DiagnosticPage-QihBt4RH.js`: `5.35 kB` (`1.88 kB` gzip)
  - `dist/assets/LabStudioPage-DtlibYDL.js`: `5.29 kB` (`2.04 kB` gzip)
  - `dist/python-runner.html`: `21.21 kB` (`21,213 B`)
- **Self-Hosted Pyodide `v0.29.5` (`dist/pyodide/v0.29.5/`, fetched lazily on first Run):**
  - `pyodide.asm.wasm`: `8,647,684 B`
  - `python_stdlib.zip`: `2,424,003 B`
  - `pyodide.asm.js`: `1,074,322 B`
  - `pyodide-lock.json`: `122,027 B`
  - `pyodide.mjs`: `17,616 B`
  - **Total Pyodide payload:** `12,285,652 B` (`11.72 MiB` raw).

---

## 5. Deployment CSP Summary (`netlify.toml` & `public/python-runner.html`)

- **App Routes (`/*` in `netlify.toml`):**
  - `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - `Content-Security-Policy`: `default-src 'self'`; `script-src 'self' 'sha256-jByFiJgT+0d0CdpoTdT35CPpliOWiySHPgavi1PqabQ=' 'wasm-unsafe-eval'`; `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`; `font-src 'self' https://fonts.gstatic.com`; `img-src 'self' data:`; `connect-src 'self'`; `frame-src 'self'`; `worker-src 'self' blob:`; `object-src 'none'`; `base-uri 'self'`; `frame-ancestors 'none'`.
- **Sandboxed Python Runner (`/python-runner.html` in `netlify.toml` + `<meta>` CSP):**
  - Loaded inside `<iframe src="/python-runner.html" sandbox="allow-scripts">` (never `allow-same-origin`).
  - `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`
  - `Content-Security-Policy`: `default-src 'none'; script-src 'unsafe-inline' blob: 'wasm-unsafe-eval'; worker-src blob:; connect-src 'none'; frame-ancestors 'self'`.
  - Classic `blob:` Web Worker locks down `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `importScripts`, `indexedDB`, `caches`, and `navigator.sendBeacon` via non-configurable `Object.defineProperty(..., { value: undefined })`.

---

## 6. Migration Instructions (`v1 -> v2` + Quarantine Recovery)

1. **Automatic Browser Migration:** On startup (`loadProgressDetailed()`), AXIOM checks `localStorage` (`axiom_progress_v2`, falling back to `axiom_progress_v1`) and IndexedDB (`axiom_academy_v1` / store `progress` / key `learner`), runs `migrateV1ToV2(raw)`, and picks whichever snapshot has the newest `updatedAt` timestamp.
2. **Legacy Mastery Honesty (`M-3`):** Migrated v1 objectives retain notes, preferences, diagnostic history, predictions, quizzes, and lab code/attempts while setting `legacyUnverified: true` without fabricating `evidenceRecords` or `historicalIndependentPass` records.
3. **JSON Import Migration:** Pasting or uploading a Sprint 0 `schemaVersion: 1` export on `/settings` runs `parseAndValidateImportJson` -> `migrateV1ToV2`, upgrading cleanly to `schemaVersion: 2`.
4. **Quarantine Recovery:** Any corrupt JSON or schema-invalid payload in `localStorage` or IndexedDB is saved to `localStorage['axiom_progress_quarantine_v2']` instead of being silently deleted. Open `/settings` -> **Quarantined Storage Recovery** to inspect, download the raw JSON blob, or clear quarantine.

---

## 7. Known Limitations

1. **Curriculum Scope:** Only `M01-diagnostic` and `M01-L01` are published (`M01` `1/9`); `M01-L02`–`L09` and `M02`–`M12` remain truthfully marked `not_yet_published`. Cumulative parser labs are archived in `curriculum/modules/M01/archive/M01-L08-cumulative-parsers.json`.
2. **Client-Side Persistence Non-Tamperproof:** Progress is browser-local (IndexedDB + `localStorage` mirror) and user-controlled; never marketed as a proctored or verified credential.
3. **Rule-Based Spaced Review Heuristic:** `[1, 3, 7, 14, 30]`-day intervals are an explicit initial heuristic, not an empirical forgetting curve.
4. **No Live Paid Examiner:** `/exam/:module` is an explicit offline demo + manual ChatGPT Markdown brief exporter (`0` API keys, `0` Netlify Functions).
5. **Rollup Chunk Size Info:** Vite emits a non-blocking size notice for `dist/assets/index-*.js` (`541.81 kB`) and `PythonLabWorkspace-*.js` (`482.95 kB`) due to CodeMirror 6 bundling.
