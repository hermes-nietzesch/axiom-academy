# AXIOM Sprint 0.1C Verification & Architecture Report

**Date:** 2026-11-28  
**Branch:** `feat/sprint-0-platform-foundation`  
**Commits:** `f6aba53` (Sprint 0.1A), `bc11e9a` (Sprint 0.1B), plus Sprint 0.1C working tree (pending commit)  
**Verifier:** `verifier-c`  
**Toolchain:** Node `v22.19.0` (`.nvmrc` pinned), TypeScript `5.9.3`, Vite `8.4.0`, Vitest `5.1.2`, Playwright `1.65.1`, `@axe-core/playwright` `4.14.1`, Pyodide `0.29.5`

---

## 1. Executive Summary

Sprint 0.1C elevates AXIOM from a single-scroll dark-first prototype into a **calm, minimalist editorial textbook & interactive Python instrument bench** with Warm Paper Light (`#F8F6F1`) as the initial default theme, self-hosted `@fontsource/*` typography (zero external Google Fonts requests), a reusable **5-chapter Focus Mode** architecture (`M01-L01` `v0.3.0`), three composable interactive visual instruments (**Illustrations A, B, and C** built over shared primitives and lazy-loaded via `React.lazy`), measurable Pyodide streaming download progress with **`Retry Runtime Init`** recovery, and preserved Sprint 0.1A/0.1B sandbox & assessment-hygiene invariants.

All four verification gates exited `0` after final edits:
- `npm run typecheck`: **PASS** (`0` errors)
- `npm run test`: **PASS** (`7` files, `43/43` tests in `25.46s`, including Node `pyodide@0.29.5`)
- `npm run build`: **PASS** (`2,326` modules bundled in `1.32s`, `99` self-hosted `@fontsource` font assets totaling `1,272,544` bytes, zero external CDN/font links)
- `npm run test:e2e`: **PASS** (`7/7` Playwright Chromium tests in `2.1m`, zero `console.error`, zero `pageerror`, zero external font requests, zero `critical`/`serious` WCAG 2.2 AA Axe violations)

### Defects Caught & Resolved During Sprint 0.1C Verification
1. **First-Edit Lab Code Draft Drop (`src/features/progress/ProgressContext.tsx`, `src/components/labs/PythonLabWorkspace.tsx`):** `saveLabCode(labId, code)` called `ensureLabRecord(prev.labs, labId, code)` before checking `(current.currentCode ?? current.latestCode) === code`, which evaluated to `true` whenever `prev.labs[labId]` did not yet exist — silently dropping a learner's first code edit across Focus <-> Workbench switches or reloads. Fixed by `@coordinator` (`ProgressContext.tsx` now checks `prev.labs[labId]` before `ensureLabRecord`) and hardened by `@editorial-ui-eng` (`PythonLabWorkspace.tsx` calls `flushPendingSaves()` on unmount and `LessonPage.tsx` syncs `activeLabIndex` on chapter change).
2. **WCAG 2.2 AA `target-size` on Step Progress Dots (`src/components/visuals/primitives/VisualCanvasFrame.tsx`):** Interactive step-jump `<button>` pills (`22px × 9px` / `9px × 9px`) failed Axe's `24×24px` minimum target size. Fixed by `@visuals-eng` using a `24px × 24px` transparent centered `<button>` wrapping an inner `<span aria-hidden="true">` pill, plus high-contrast `var(--text-primary)` line/badge ink inside `TypedValueToken.tsx`, `NameBindingStepper.tsx`, and `ProgramExecutionVisualizer.tsx`.
3. **WCAG 2.2 AA `color-contrast` on Badges (`src/styles/tokens.css`, `docs/DESIGN_SYSTEM.md`):** `@axe-core/playwright` flagged `.badge-amber` in Light mode (`/learn/M01/diagnostic`) and `.badge-accent` in Dark mode (`/`, `/learn/M01/diagnostic`, `/learn/M01/M01-L01`, `/lab/M01-L01-lab1`). Fixed by `@design-system-eng`: light `--amber` `#8F5A12` -> `#7D4D0B` (`>= 5.48:1` on `--amber-soft`), dark `--accent-primary` `#D18B6A` -> `#DFA082` (`>= 5.07:1` on `--accent-soft` across all dark surfaces), and dark `--fail` `#E58B8E` -> `#EB989B`.

---

## 2. Design System, Reusable Components & Chapter Schema

- **Design System ([`docs/DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md)):**
  - **Typography:** Self-hosted `@fontsource/source-serif-4@5.3.1` (`400/600/700`), `@fontsource/ibm-plex-sans@5.3.0` (`400/500/600`), and `@fontsource/jetbrains-mono@5.3.0` (`400/500/600`) imported in `src/main.tsx`. `netlify.toml` enforces `style-src 'self' 'unsafe-inline'; font-src 'self';`.
  - **Color Palettes:** Warm paper Light (`#F8F6F1` canvas, `#FFFFFF` surface, `#EFEBE3` recessed, `#9E4A2B` terracotta primary, `#3D5B4B` sage, `#46487D` indigo, `#7D4D0B` amber) as default; Evening Graphite Dark (`#15191E` canvas, `#1D232A` surface, `#272E36` recessed, `#DFA082` primary, `#8EB39C` sage, `#AAA5DB` indigo).
  - **Editorial & Mobile Rules:** `~70ch` reading measure (`--measure`), `>= 44px` touch targets under `@media (max-width: 960px)`, and `html[data-reduced-motion="true"]` + `@media (prefers-reduced-motion: reduce)` support.
- **Reusable Visual Architecture ([`docs/REUSABLE_COMPONENTS.md`](REUSABLE_COMPONENTS.md)):**
  - **Shared Primitives (`src/components/visuals/primitives/`):** `VisualCanvasFrame.tsx` (transport controls, simulation badge, `usePrefersReducedMotion`, accessible `<details>` state table), `TypedValueToken.tsx` (4-channel redundant encoding: shape geometry + glyph + explicit type tag + color + `getTypeVisualSpec`), and `ReferenceArrowSvg.tsx` (`changed`, `unchanged`, `removed` cubic-Bezier connectors).
  - **Interactive Instruments:** Illustration A (`NameBindingStepper.tsx` — 3-column layout, flagship `flagship_rebinding` `score = 82; original = score; score = score + 3`, persistent `predHistory`, safe editor, `Verify in Real Python`), Illustration B (`TypeConversionPlayground.tsx` — Visual Transformation Bench, Interpretation Cue, structured Visual Error Diagnostic Card, `parsePythonLiteral`, `Run in Pyodide`), and Illustration C (`ProgramExecutionVisualizer.tsx` — `string_vs_numeric` `"9" > "81"` char-by-char Unicode lens, `score_pipeline`, `traceback_stop`, progressive `stdout`, `Verify in Real Python`).
  - **Lazy Loading & Chapter Scoping (`src/components/blocks/BlockRenderer.tsx`, `registry.ts`):** All 5 visualizers load via `React.lazy` + `<Suspense>`, and `BlockRenderer` filters cleanly via `blockIds?: string[]` and `narrativeBlockIds?: string[]`.
- **Chapter & Block Composition ([`docs/CHAPTER_SCHEMA.md`](CHAPTER_SCHEMA.md)):**
  - `LessonChapterSchema` in `curriculum/schemas/lesson.schema.ts`, enforced by `curriculum/validate.ts` (unique chapter IDs, sequential `1..N` numbers, `blocks[]` required with `chapters[]`, valid non-duplicated `blockIds`, valid `objectiveIds`, valid `narrativeBlockIds`).
  - `resolveLessonChapters(lesson)` in `curriculum/index.ts` returns `lesson.chapters` or synthesizes a generic fallback sequence (`Orientation`, `Mechanisms`, `Practice`, `Debrief`) for any future `M02–M12` lesson.

---

## 3. Sprint 0.1B vs Sprint 0.1C Comparison

| Dimension | Sprint 0.1B (`bc11e9a`) | Sprint 0.1C (Current) |
| :--- | :--- | :--- |
| **Initial Default Theme** | Dark Graphite (`#0d1117`) | Warm Paper Light (`#F8F6F1`, `data-theme="light"`) with full Dark (`#15191E`) parity |
| **Fonts & CSP** | External Google Fonts `<link>` in `index.html`; `fonts.googleapis.com` / `fonts.gstatic.com` in `netlify.toml` | Self-hosted `@fontsource/*` (`source-serif-4`, `ibm-plex-sans`, `jetbrains-mono`) bundled locally; `font-src 'self'`; **0** external font requests |
| **Lesson Reading Flow** | Single long scroll rendering all 14 blocks at once in Focus Mode | **5-chapter Focus Mode** (`M01-L01` `v0.3.0`) with horizontal Chapter Stepper, collapsible Chapters sidebar, Chapter End takeaways/deep-dive/Prev-Next, Mission Debrief, and `localStorage` reading-position persistence (`axiom_lesson_reading_pos_v1`) |
| **Visual Instruments** | 2 custom instruments (`NameBindingStepper`, `TypeConversionPlayground`) imported eagerly | **3 instruments** (added `ProgramExecutionVisualizer` for `"9" > "81"`) built on 3 reusable primitives (`VisualCanvasFrame`, `TypedValueToken`, `ReferenceArrowSvg`) + **5 lazy-loaded Vite chunks** (`React.lazy` + `<Suspense>`) |
| **Pyodide Loading & Errors** | Opaque `"Loading Pyodide..."` status; no structured cache-reset retry action | Byte/percentage streaming asset progress (`PyodideDownloadProgress` across all 5 assets) + **`Retry Runtime Init`** button (`retryInit()` + `resetPyodideAssetCache()`) |
| **Workbench Synchronization** | Scroll & notes preserved; first code edit before running tests risked loss | `saveLabCode` fixed + `flushPendingSaves()` on unmount + `activeLabIndex` chapter sync; chapter, scroll, notes, code drafts, and assessment state persist cleanly |

---

## 4. Requirement-by-Requirement Acceptance Matrix

| Sprint 0.1C Scope / Preserved Safeguard | Verification Evidence | Status |
| :--- | :--- | :--- |
| **Sec 1–2: Self-hosted editorial fonts & zero external font CDNs** | `package.json`, `src/main.tsx`, `index.html`, `netlify.toml`; `vite build` emitted 99 `.woff`/`.woff2` assets (`1,272,544` B); E2E verified `document.fonts` loaded `Source Serif 4`, `IBM Plex Sans`, `JetBrains Mono` with `0` external font requests | **PASS** |
| **Sec 3–4: Light `#F8F6F1` default, Dark `#15191E` parity, WCAG 2.2 AA contrast & 44px mobile targets** | `src/styles/tokens.css`, `base.css`, `layout.css`, `components.css`, `src/features/progress/schema.ts`; E2E verified `rgb(248, 246, 241)` default and `@axe-core/playwright` (`wcag22aa`) passed with `0` serious/critical violations across 9 routes × 2 themes + all 5 chapters | **PASS** |
| **Sec 5–7: Calm Mission Control, 5-capability subtitles, 12-module SVG map, Chaptered Focus Mode & Workbench** | `AppShell.tsx`, `MissionControlPage.tsx`, `MissionMap.tsx`, `LessonPage.tsx`; E2E verified 5-chapter stepper/drawer/Prev-Next navigation, `axiom_lesson_reading_pos_v1` reload persistence, Focus <-> Workbench draft/notes preservation, and collapsed mobile drawers | **PASS** |
| **Sec 8–10: Reusable primitives & Illustrations A, B, C (`React.lazy`)** | `primitives/*`, `NameBindingStepper.tsx`, `TypeConversionPlayground.tsx`, `ProgramExecutionVisualizer.tsx`, `BlockRenderer.tsx`; `vite build` split 5 lazy chunks; E2E verified all 3 instruments + `Verify in Real Python` / `Run in Pyodide`; `blockReuse.test.ts` verified multi-chapter synthetic `M02-L01` reuse | **PASS** |
| **Sec 11–12: `LessonChapterSchema`, validator invariants, `resolveLessonChapters`, `M01-L01.json` `v0.3.0`** | `curriculum.test.ts` (10/10) + `pythonExamples.test.ts` (10/10) verified 5 valid chapters in `M01-L01`, fallback chapter synthesis, and rejection of duplicate chapter IDs, non-sequential numbers, duplicate `blockIds`, unknown `blockIds`, and unknown `objectiveIds` | **PASS** |
| **Sec 13–14: Measurable Pyodide streaming progress, `Retry Runtime Init`, reduced motion & keyboard navigation** | `pythonRuntime.test.ts` (8/8) verified `downloadProgress` lifecycle and `retryInit()` recovery; E2E aborted `/pyodide/v0.29.5/pyodide.asm.wasm` once, verified `pyodide-error-card` + `"Retry Runtime Init"` recovery, `data-reduced-motion="true"`, and keyboard navigation | **PASS** |
| **Sec 15–17: Preserved Sprint 0.1A/0.1B security, isolation & attempt hygiene (`B-1`..`B-5`, `H-1`..`H-4`, `P-1`..`P-9`, `M-1`..`M-6`)** | `securityAndSecrets.test.ts` (3/3), `examBrief.test.ts` (3/3), `progressAndReview.test.ts` (5/5), `pythonExamples.test.ts` (10/10), `sprint0.spec.ts`, `sprint0_1b.spec.ts` all passed 100% | **PASS** |

---

## 5. File-by-File Summary

- **`design-system-eng`:** `package.json`, `package-lock.json`, `src/main.tsx`, `index.html`, `netlify.toml`, `src/features/progress/schema.ts`, `src/styles/{tokens,base,layout,components}.css`, `src/features/python/{types,pythonRuntime}.ts`, [`docs/DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md).
- **`chapter-curriculum-eng`:** `curriculum/schemas/lesson.schema.ts`, `curriculum/validate.ts`, `curriculum/index.ts`, `curriculum/modules/M01/M01-L01.json`, [`docs/CHAPTER_SCHEMA.md`](CHAPTER_SCHEMA.md).
- **`visuals-eng`:** `src/components/visuals/primitives/{VisualCanvasFrame,TypedValueToken,ReferenceArrowSvg}.tsx`, `src/components/visuals/{ProgramExecutionVisualizer,NameBindingStepper,TypeConversionPlayground}.tsx`, `src/components/blocks/{registry.ts,BlockRenderer.tsx}`, [`docs/REUSABLE_COMPONENTS.md`](REUSABLE_COMPONENTS.md).
- **`editorial-ui-eng`:** `src/components/layout/AppShell.tsx`, `src/pages/{MissionControlPage,LessonPage}.tsx`, `src/components/mission/MissionMap.tsx`, `src/components/labs/PythonLabWorkspace.tsx`.
- **`coordinator`:** `src/features/progress/ProgressContext.tsx` (`saveLabCode` first-edit persistence fix).
- **`verifier-c`:** `tests/unit/{blockReuse,curriculum,pythonRuntime}.test.ts`, `tests/e2e/{sprint0,sprint0_1b,sprint0_1c}.spec.ts`, `docs/screenshots/sprint-0-1c/*.png`, `docs/recordings/sprint-0-1c/*.webm`, `docs/SPRINT_0_1C_REPORT.md`, `docs/QA_LOG.md`, `README.md`.

---

## 6. Automated Gates, Bundle/Font Metrics & Benchmarks

### Command Results (Observed After Final Edits)
- **`npm run typecheck`** (`tsc --noEmit`): exited `0` (`0` diagnostics).
- **`npm run test`** (`vitest run`): **7 passed files, 43 passed tests (`25.46s`)**:
  - `tests/unit/securityAndSecrets.test.ts` — 3 passed (`120ms`)
  - `tests/unit/examBrief.test.ts` — 3 passed (`21ms`)
  - `tests/unit/curriculum.test.ts` — 10 passed (`195ms`)
  - `tests/unit/progressAndReview.test.ts` — 5 passed (`254ms`)
  - `tests/unit/pythonRuntime.test.ts` — 8 passed (`706ms`)
  - `tests/unit/blockReuse.test.ts` — 4 passed (`5,557ms`)
  - `tests/unit/pythonExamples.test.ts` — 10 passed (`24,136ms`, Node `pyodide@0.29.5` + `P-1`/`P-2`/`P-3`/`P-5` in `17,879ms`)
- **`npm run build`** (`copy-pyodide.mjs` + `tsc --noEmit && vite build`): exited `0` (`1.32s`, `2,326` modules):
  - Main JS & CSS: `index-CH5UUC_f.js` (`554.93 kB` / `164.21 kB` gzip), `PythonLabWorkspace-yU50VhNX.js` (`485.52 kB` / `161.28 kB` gzip), `LessonPage-Bcy2eeCo.js` (`62.63 kB` / `15.02 kB` gzip), `index-CrndyHW2.css` (`72.17 kB` / `27.11 kB` gzip).
  - Lazy visual chunks: `NameBindingStepper` (`31.87 kB` / `10.38 kB` gzip), `TypeConversionPlayground` (`29.93 kB` / `8.45 kB` gzip), `ProgramExecutionVisualizer` (`25.51 kB` / `6.42 kB` gzip), `VariableMemoryVisualizer` (`10.88 kB` / `3.04 kB` gzip), `ExecutionTraceStepper` (`10.24 kB` / `2.50 kB` gzip), `TypedValueToken` (`9.49 kB` / `3.07 kB` gzip).
  - Self-hosted `@fontsource` assets: `99` `.woff`/`.woff2` files totaling `1,272,544` bytes (`~1.21 MB`, loaded lazily by browser unicode-range subsetting).
- **`npm run test:e2e`** (`playwright test` against `vite preview` on `127.0.0.1:4173`): **7 passed tests (`2.1m`)**:
  - `sprint0.spec.ts` (3 tests: `52.3s`, `49.6s`, `2.4s`) — routes, `/favicon.svg` `200`, `B-1`..`B-5` & `H-2`, keyboard nav, `360/390/768/1440` zero overflow, Axe WCAG 2.2 AA (`0` serious/critical violations across 9 routes × Light & Dark), `--headless=new` check.
  - `sprint0_1b.spec.ts` (1 test: `57.8s`) — SVG map, Focus Mode default, Instruments A & B, Workbench preservation, top-level Lab 1 (`1/6` -> `6/6`), Lab 2 `v2`, Review, Exam.
  - `sprint0_1c.spec.ts` (3 tests: `1.2m`, `9.0s`, `39.0s`) — Light `#F8F6F1` default, self-hosted fonts (`0` external font requests), 5-chapter navigation, reading position & draft reload persistence, Illustrations A/B/C, interrupted-network Pyodide `Retry Runtime Init` recovery, `data-reduced-motion="true"`, keyboard-only chapter/instrument navigation, Axe WCAG 2.2 AA across all 5 chapters (Light & Dark), screenshots, and 3 `.webm` recordings.

### Observed Browser Pyodide Benchmarks (Headless Chromium on `127.0.0.1:4173`)
| Benchmark Run | Cold Init + First Verify (Wall ms) | Warm Subsequent Run (Wall ms) | External Font Requests |
| :--- | :---: | :---: | :---: |
| `sprint0_1c.spec.ts` (`test-results/pyodide-benchmark-01c.json`) | `10,220 ms` | `363 ms` | `0` |
| `sprint0_1b.spec.ts` (`test-results/pyodide-benchmark.json`) | `10,190 ms` | `202 ms` | `0` |

---

## 7. Curated Visual Artifacts

### Screenshots (`docs/screenshots/sprint-0-1c/`)
1. `mission-control-light.png` & `mission-control-dark.png` — Warm Paper Light default & Dark Graphite Mission Control (`1440×900`)
2. `lesson-focus-ch1-light.png`, `lesson-focus-ch2-light.png`, `lesson-focus-ch3-light.png`, `lesson-focus-ch5-light.png` — 5-Chapter Focus Mode progression & Ch5 Mission Debrief
3. `lesson-workbench-ch4-light.png` — Workbench Mode split view preserving Chapter 4 brief & Lab 1 draft
4. `illustration-c-execution.png` — Illustration C (`ProgramExecutionVisualizer`, `"9" > "81"` step 8/8 trace, Expression Evaluation Lens, progressive stdout)
5. `illustration-a-binding.png` — Illustration A (`NameBindingStepper`, `score = 82; original = score; score = score + 3` with dashed removed-reference ghost arrow & Predict Next Line)
6. `illustration-b-type-lab.png` — Illustration B (`TypeConversionPlayground`, `"88%"` -> `int(x)` Visual Transformation Bench & structured `ValueError` Diagnostic Card)
7. `mobile-360-light-lesson-ch1.png`, `mobile-390-light-lesson-ch1.png`, `mobile-390-dark-lesson-ch1.png`, `mobile-360-dark-mission-control.png` — Mobile responsive views (`0` horizontal overflow, collapsed drawers)

### Recordings (`docs/recordings/sprint-0-1c/`)
1. `01-focus-chapters-and-illustration-c.webm` (`2.56 MB`) — Focus Mode Ch1, Illustration C `"9" > "81"` trace + real Python verification, Ch1 -> Ch2 transition, and Focus <-> Workbench toggle
2. `02-illustration-a-binding-and-edit.webm` (`2.00 MB`) — Illustration A Predict-Next-State, rebinding ghost arrow, safe literal editing (`score = 90`), and Pyodide verification (`90 93 False`)
3. `03-illustration-b-type-lab-and-debrief.webm` (`2.32 MB`) — Illustration B `" 84.5 "` `float(x)` + `"88%"` `ValueError` diagnostic + Pyodide run + Ch5 Mission Debrief

---

## 8. Known Limitations

- **Client-Side Persistence Non-Tamperproof:** Progress (`IndexedDB` + `localStorage`) and manual `/exam/M01` Markdown briefs remain client-side; AXIOM separates verified independent passes from untested `currentCode` and self-reported recall honestly rather than asserting server-side anti-cheat guarantees.
- **Large Vendor Chunks (`index-*.js` / `PythonLabWorkspace-*.js`):** CodeMirror 6 keeps the lab workspace chunk near `485.52 kB` and main entry at `554.93 kB` (`164.21 kB` gzip), while all 5 visualizers are split into small `10–32 kB` lazy chunks.
- **Benign RTL `act(...)` Stderr Notice:** `tests/unit/progressAndReview.test.ts` emits a benign React Testing Library `act(...)` stderr note during `ProgressProvider`'s async initial hydration before `waitFor(() => expect(ctx.hydrated).toBe(true))`; all 5 tests pass deterministically.
