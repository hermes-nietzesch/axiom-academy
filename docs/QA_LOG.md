# AXIOM Sprint 0 & Sprint 0.1 Quality Assurance Log

**Branch:** `feat/sprint-0-platform-foundation`  
**Audit Dates:** 2026-11-28 (Sprint 0 -> Sprint 0.1A -> Sprint 0.1B -> Sprint 0.1C)

---

## Sprint 0.1C Verification Summary (Final Gate)

| Check | Command | Result | Scope & Observed Output |
|---|---|---|---|
| TypeScript check | `npm run typecheck` | **PASS** (0 errors) | `tsc --noEmit` across `src/`, `curriculum/`, `tests/` |
| Unit & Node-Pyodide tests | `npm run test` | **PASS** (7 files, 43 tests in `25.46s`) | `securityAndSecrets` (3), `examBrief` (3), `curriculum` (10 — includes 5-chapter `M01-L01`, `resolveLessonChapters` fallback, and chapter validator rejection tests), `progressAndReview` (5), `pythonRuntime` (8 — includes `downloadProgress` lifecycle and `retryInit()` recovery), `blockReuse` (4 — async Suspense `findByTestId` + multi-chapter synthetic `M02-L01` `resolveLessonChapters`/`BlockRenderer` `blockIds` reuse), `pythonExamples` (10 under Node `pyodide@0.29.5`) |
| Production build | `npm run build` | **PASS** (`1.32s`) | `copy-pyodide.mjs` verified 5 self-hosted Pyodide `v0.29.5` assets; `tsc --noEmit && vite build` bundled 2,326 modules (`index-*.js` `554.93 kB` / `164.21 kB` gzip; `PythonLabWorkspace-*.js` `485.52 kB`; `LessonPage-*.js` `62.63 kB`; 5 lazy visualizer chunks `10.24–31.87 kB`; 99 self-hosted `@fontsource` `.woff`/`.woff2` files totaling `1,272,544` bytes; 0 external font links) |
| Playwright E2E + Axe | `npm run test:e2e` | **PASS** (7/7 tests in `2.1m`) | `sprint0.spec.ts` (3: `52.3s`, `49.6s`, `2.4s`), `sprint0_1b.spec.ts` (1: `57.8s`), `sprint0_1c.spec.ts` (3: `1.2m`, `9.0s`, `39.0s`). Verified Light `#F8F6F1` default & Dark `#15191E` parity, 0 external Google Fonts requests, 5-chapter Focus Mode + persistence, Focus <-> Workbench draft sync, Illustrations A/B/C + real Pyodide (`10,220 ms` cold / `363 ms` warm), interrupted-network `pyodide.asm.wasm` `Retry Runtime Init` recovery, `data-reduced-motion="true"`, keyboard-only navigation, `360/390/768/1440` zero overflow, `@axe-core/playwright` WCAG 2.2 AA (`0` serious/critical violations across 9 routes × 2 themes + all 5 chapters), 14 curated PNGs (`docs/screenshots/sprint-0-1c/`), and 3 `.webm` recordings (`docs/recordings/sprint-0-1c/`) |

### Sprint 0.1C Defects Caught & Resolved During Verification
1. **`ProgressContext.tsx` (`saveLabCode`) & `PythonLabWorkspace.tsx`:** `saveLabCode` passed the edited `code` as `fallbackCode` to `ensureLabRecord`, causing `(current.currentCode ?? current.latestCode) === code` to short-circuit on the first edit of an unseen lab. Fixed by `coordinator` (`ProgressContext.tsx`) plus `flushPendingSaves()` on unmount (`PythonLabWorkspace.tsx`) and `activeLabIndex` sync (`LessonPage.tsx`) by `editorial-ui-eng`.
2. **`VisualCanvasFrame.tsx` WCAG 2.2 AA `target-size`:** Interactive step progress dot buttons (`22px × 9px` / `9px × 9px`) were below `24×24px`. Fixed by `visuals-eng` using `24×24px` transparent `<button>` targets wrapping inner `<span aria-hidden="true">` pills, plus `var(--text-primary)` line/badge contrast updates.
3. **`tokens.css` WCAG 2.2 AA `color-contrast`:** Light `.badge-amber` (`#8F5A12` on `--amber-soft`) and Dark `.badge-accent` (`#D18B6A` on `--accent-soft`) fell slightly below `4.5:1`. Fixed by `design-system-eng` (Light `--amber` `#7D4D0B`, Dark `--accent-primary` `#DFA082`, Dark `--fail` `#EB989B`).

---

## Sprint 0.1B Verification Summary (Final Gate)

| Check | Command | Result | Scope & Observed Output |
|---|---|---|---|
| TypeScript check | `npm run typecheck` | **PASS** (0 errors) | `tsc --noEmit` across `src/`, `curriculum/`, `tests/` |
| Unit & Node-Pyodide tests | `npm run test` | **PASS** (7 files, 38 tests in `25.36s`) | `securityAndSecrets` (3), `examBrief` (3), `pythonRuntime` (6), `curriculum` (8), `progressAndReview` (5), `blockReuse` (3 — synthetic `M02-L01` `BlockRenderer` + `resolveLessonBlocks` + dynamic `computeNextAction`), `pythonExamples` (10 under Node `pyodide@0.29.5` covering `M01-L01` snippets, `blocks[]`, `understandingChecks`, top-level labs + `v2`, `M01-diagnostic` `P-9`, `archive/M01-L08-cumulative-parsers.json`, `P-1`–`P-5`, and optional host CPython 3) |
| Production build | `npm run build` | **PASS** (`1.39s`) | `copy-pyodide.mjs` verified 5 self-hosted Pyodide `v0.29.5` assets (`12.29 MB` total); `tsc --noEmit && vite build` built 2,313 modules (`index-*.js` `541.81 kB` / `160.27 kB` gzip; `LessonPage-*.js` `125.01 kB`; `PythonLabWorkspace-*.js` `482.95 kB`) |
| Playwright E2E + Axe | `npm run test:e2e` | **PASS** (4/4 tests) | `sprint0_1b.spec.ts` (`44.3s`) + `sprint0.spec.ts` (3 tests: `39.3s`, `54.3s`, `3.1s`). Verified Mission Control SVG map + 5-capability strip, Focus Mode default (no bottom console, mobile collapsed drawers), Instrument A (`NameBindingStepper` predict/step/back/reset/edit/Pyodide), Instrument B (`TypeConversionPlayground` literal/predict/evaluate/Pyodide), Workbench Mode scroll/draft/mode preservation, top-level Lab 1 starter-fail (`1/6`) & solution-pass (`6/6`), `UnderstandingCheck`, live probes `B-1`..`B-5` & `H-2`, keyboard navigation, `360/390/768/1440` zero overflow, `@axe-core/playwright` WCAG 2.2 AA (0 serious/critical violations across 9 routes × dark/light), and `--headless=new` `/favicon.svg` `200` with **0 console errors** and **0 page errors** |

### Sprint 0.1B Defects Caught & Resolved During Verification
1. **`NameBindingStepper.tsx` prediction feedback wipe (`NameBindingStepper.tsx`):** `useEffect(..., [presetId, safeIdx])` cleared `predFeedback` immediately after `handleStepForward()` incremented `stepIdx`. Fixed by `instruments-eng` so `predFeedback` persists after `Check & Next` and clears only on preset change, `Back`, line click, or edit.
2. **WCAG 2.2 AA `scrollable-region-focusable` on `<pre>` code blocks (`BlockRenderer.tsx`, `UnderstandingCheck.tsx`, `PredictionChallenge.tsx`):** `@axe-core/playwright` flagged overflowing `<pre>` code containers on `/learn/M01/M01-L01` (`light`). Fixed by `instruments-eng` and `coordinator` with `tabIndex={0}` and accessible labels.
3. **Cross-module lesson prerequisite lookup (`ProgressContext.tsx`):** `computeNextAction` checked module-local `completedLessonIds` when evaluating `lesson.prerequisites`. Fixed by `coordinator` to evaluate objective mastery across `PUBLISHED_LESSONS`.

---

## Sprint 0.1A Verification Summary (`docs/SPRINT_0_1A_REPORT.md`)

- `npm run typecheck` (exit 0), `npm run test` (6 files, 34 tests passed in `21.90s`), `npm run build` (`1.23s`), `npm run test:e2e` (3/3 passed in `1.4m`).
- Resolved `PythonLabWorkspace.tsx` `handleStop` race (`B-4`), `SettingsPage.tsx` & `index.html` schema v2 alignment + `netlify.toml` CSP hash, 4 serious `@axe-core/playwright` violations (`AppShell.tsx`, `VariableMemoryVisualizer.tsx`, `ExecutionTraceStepper.tsx`, `PythonCodeEditor.tsx`, `ExamDemoPage.tsx`, `tokens.css`), and `dist/pyodide/` CDN scan exclusion.

---

## Curated Visual Inspection Screenshots (`docs/screenshots/sprint-0-1/`)

1. `desktop-1440-dark-mission-control.png` & `desktop-1440-light-mission-control.png` — Connected SVG prerequisite map + 5-capability strip + dominant Next Mission card
2. `desktop-1440-dark-lesson01-focus.png` & `desktop-1440-light-lesson01-focus.png` — Lesson 01 Focus Mode default (centered `~74ch` canvas, no sticky bottom console)
3. `desktop-1440-dark-lesson01-workbench.png` — Lesson 01 Workbench Mode split view + `role="separator"` splitter
4. `desktop-1440-dark-instrument-a-before.png` & `desktop-1440-dark-instrument-a-after.png` — Instrument A (`NameBindingStepper`) before/after SVG bindings + Predict-Before-Step
5. `desktop-1440-dark-instrument-b.png` — Instrument B (`TypeConversionPlayground`) `"88%"` -> `ValueError` prediction & explanation
6. `desktop-1440-dark-guided-scaffold.png` — Faded `GuidedScaffoldView` checkpoint reveal
7. `desktop-1440-dark-independent-assessment.png` — Top-level Lab 1 (`M01-L01-lab1`) Independent Assessment Mode
8. `desktop-1440-dark-feedback-reassessment.png` & `desktop-1440-dark-lab-studio.png` — Practice feedback (`hint_on_fail` + hint) and fresh `v2` assessment pass (`3/3 Passed (Independent)`)
9. `desktop-1440-dark-review.png` — `/review` queue with self-reported retention boundary
10. `desktop-1440-dark-exam-export.png` — `/exam/M01` demo banner, 100-pt rubric & separated brief
11. `mobile-390-dark-mission-control.png` & `mobile-360-dark-mission-control.png` — Mobile Mission Control (`390px` & `360px`, 0 overflow)
12. `mobile-390-light-lesson01.png` & `mobile-360-light-lesson01.png` — Mobile Lesson 01 Focus Mode (`390px` & `360px`, drawers collapsed, hook immediately below header, 0 overflow)
