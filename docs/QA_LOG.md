# AXIOM Sprint 0 Quality Assurance Log

**Branch:** `feat/sprint-0-platform-foundation`
**Commit Target:** Sprint 0 vertical slice (awaiting founder approval before merge to `main`)
**Audit Date:** 2026-11-28

## Automated Verification Summary

| Check | Command | Result | Scope & Notes |
|---|---|---|---|
| TypeScript check | `npm run typecheck` | **PASS** (0 errors) | Strict mode across `src/`, `curriculum/`, `tests/` |
| Unit & Curriculum tests | `npm run test` | **PASS** (6 files, 18 tests) | Schema validation, real local Python 3 execution of M01 examples/labs, `PythonRuntimeManager` lazy/stop/timeout/recovery, objective mastery & `[1,3,7,14,30]` scheduler, export/import validation, exam brief builder, secret scan |
| Production build | `npm run build` | **PASS** (987 ms) | Code-split `LessonPage`, `LabStudioPage`, `DiagnosticPage`, `PythonLabWorkspace`, and `python.worker` |
| End-to-end & Visual smoke | `npm run test:e2e` | **PASS** (1/1 in 15.3 s) | Chromium headless: all routes, real Pyodide starter fail (`3/6 Passed`), real solution pass (`6/6 Passed (Independent)`), infinite loop `Stop` & recovery, reload persistence, review queue, exam demo + brief, Settings JSON export/import & invalid rejection, skip-link focus, 1440px & 390px zero horizontal overflow, **0 console errors**, **0 page errors** |

## Visual Inspection Screenshots (`docs/screenshots/`)

1. `desktop-1440-dark-mission-control.png` — 1440×900 dark theme Mission Control + 12-module map
2. `desktop-1440-light-mission-control.png` — 1440×900 light theme Mission Control
3. `desktop-1440-dark-lesson01.png` — 1440×900 dark theme 3-zone Lesson 01 studio + interactive visualizers
4. `desktop-1440-dark-lab-studio.png` — 1440×900 dark theme split-pane Lab Studio (`6/6 Passed (Independent)`)
5. `mobile-390-dark-mission-control.png` — 390×844 mobile dark theme Mission Control (0 horizontal overflow)
6. `mobile-390-light-lesson01.png` — 390×844 mobile light theme Lesson 01 (0 horizontal overflow)

## Visual Defects Found & Resolved During Audit

1. **CSS cascade on desktop Menu button:** `.btn` in `components.css` overrode `.mobile-menu-btn { display: none; }` in `layout.css`. Fixed via `header .mobile-menu-btn` specificity.
2. **Theme toggle transition artifact:** Background color transition (`140ms`) on `.btn` caused mid-transition grey appearance right after clicking theme toggle. Removed background/color transition from `.btn` for instant crisp theme swaps.
3. **Inline code ticks in lesson/lab prose:** Added `InlineCodeText` component so markdown-style backticks render as styled `<code>` spans.
4. **Header subtitle truncation at 1440px:** Shortened subtitle to `AI Evaluation Academy · v0.1` so it renders untruncated.
