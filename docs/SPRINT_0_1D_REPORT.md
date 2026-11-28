# AXIOM Sprint 0.1D — Final Educational Experience Refinement Report

**Date:** 2026-11-28  
**Branch:** `feat/sprint-0-platform-foundation` (`main` untouched at `d1d8157`, zero public deployment)  
**Prior Commits:** `7badd7e` (Sprint 0), `6d4b888` (Sprint 0 Dossier), `f6aba53` (Sprint 0.1A), `bc11e9a` (Sprint 0.1B), `96186f9` (Sprint 0.1C)  
**Toolchain:** Node `v22.19.0`, npm `11.5.2`, TypeScript `5.9.3`, Vite `8.4.0`, Vitest `5.1.2`, Playwright `1.65.1`, `@axe-core/playwright` `4.14.1`, Pyodide `0.29.5`

---

## 1. Executive Summary

Sprint 0.1D preserves AXIOM's founder-approved Sprint 0.1C minimalist editorial design system (Warm Paper Light `#F8F6F1` default & Evening Graphite Dark `#15191E`, self-hosted `@fontsource` typography, 5-chapter Focus Mode, and Workbench Mode) and elevates the instructional mechanics across four targeted refinements:

1. **Enlarged Focal Illustrations + Reusable Expanded Mode:** Focus Mode expands `[data-block-type="mechanism_stepper"]` slots up to `1040px` while holding reading prose at `74ch`, folds accessible state tables below (`accessibleTableDefaultOpen = false`), and adds a single reusable Expanded Illustration Mode inside `VisualCanvasFrame.tsx` (`role="dialog"`, `aria-modal="true"`, sticky toolbar, `1320px` canvas, `Escape` key + accessible Close button, focus trap, focus restoration, and zero unmounting so step index, edits, predictions, and Pyodide outputs survive expand/collapse).
2. **Illustrations A, B, and C Refinements:**
   - **Illustration A (`NameBindingStepper.tsx` + `ReferenceArrowSvg.tsx`):** Enlarged `640px` vector diagram, `RHS evaluates first: 82 + 3 → 85` callout strip, `shared · 2 names` counter, smooth animated terracotta `changed` arrow + dashed `removed` ghost trail vs rock-steady `unchanged` reference, Predict panel positioned cleanly beneath the 3-column stage, and honest value-binding wording without implying guaranteed fresh object allocations.
   - **Illustration B (`TypeConversionPlayground.tsx`):** Compact unified literal/operation header bar promoting the **Visual Transformation & Conceptual Character Scanner (`type-lab-scanner`)** (`int("88%")` step-by-step character validation highlighting `'%'` ✗ `fail` → `Raises ValueError`, native whitespace `trim` + signed integer support `" -12 "` / `"+42"`, reduced-motion immediate completion, `Replay Scan`, and an explicit disclaimer marking the scanner as a conceptual representation rather than CPython's literal C parser internals).
   - **Illustration C (`ProgramExecutionVisualizer.tsx`):** Tight 2-column linked stage connecting Instruction Pointer → Expression Evaluation Lens → **Changed-Only Variable State** (`data-changed="true"` spotlighting only the updated variable while unchanged bindings stay visually subdued with full WCAG AA contrast) → progressive **`stdout`** (`data-stdout-new="true"`), explicitly labeled `"Conceptual Execution Simulation (matches Python 3.13)"` alongside real Pyodide verification.
3. **Simplified Chapter Navigation & 5-Activity Distinction:** Added `navSubtitle` to `LessonChapterSchema` and simplified `LessonPage.tsx` sidebar navigation to intuitive questions (`Why can "9" > "81" be True?`, `What really happens when you change a variable?`, etc.), collapsing Lesson Objectives and M01 Sequence into progressive-disclosure `<details>` panels. Added subtle `data-activity="understand|explore|practice|demonstrate|remember"` left-border cues and uppercase `.activity-eyebrow` labels across all instructional blocks.
4. **Beginner-First `M01-L01` Presentation (`v0.4.0`):** Ordered core explanations from familiar problem → intuition → illustration → formal terminology → code example without removing any objectives, pitfalls, depth caveats, or test rigor.

---

## 2. File-by-File Change Summary

| File | Role of Change |
| :--- | :--- |
| [VisualCanvasFrame.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/visuals/primitives/VisualCanvasFrame.tsx) | Reusable Expanded Illustration Mode (`expandable`, `isExpanded`, `role="dialog"`, `Escape`, focus trap, body scroll lock, focus restoration, non-unmounting child slot), compact toolbar, `accessibleTableDefaultOpen = false`, and `InlineCodeText` subtitle rendering. |
| [ReferenceArrowSvg.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/visuals/primitives/ReferenceArrowSvg.tsx) | Added `data-arrow-state` (`changed`, `unchanged`, `removed`) and smoother cubic-bezier stroke draw-in transition (`320ms`). |
| [NameBindingStepper.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/visuals/NameBindingStepper.tsx) | Enlarged `640px` SVG stage, widened Column 2 (`1.85fr`), added `name-binding-rhs-eval` badge, shared-binding indicator, moved Predict Next Line below 3-column canvas, set `accessibleTableDefaultOpen={false}`, refined copy to avoid implying guaranteed fresh allocations. |
| [TypeConversionPlayground.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/visuals/TypeConversionPlayground.tsx) | Exported `analyzeConversionChars()`, added `" -12 "` & `"+42"` curated inputs, compacted Steps 1–2 bar, elevated `type-lab-scanner` with animated/reduced-motion character scan tiles, `Replay Scan`, and explicit conceptual-parser disclaimer. |
| [ProgramExecutionVisualizer.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/visuals/ProgramExecutionVisualizer.tsx) | Reorganized into linked 2-column stage, labeled `"Conceptual Execution Simulation (matches Python 3.13)"`, added `data-changed` contrast-safe variable spotlighting and `data-stdout-new` output line highlighting. |
| [InlineCodeText.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/common/InlineCodeText.tsx) | Supported nested `` `code` `` spans inside `**bold**` spans so narrative text renders `<strong><code>...</code></strong>` without literal asterisks or backticks. |
| [layout.css](file:///c:/Users/henry/Documents/AXIOM/src/styles/layout.css) | Expanded `.lesson-focus-canvas` breakout width (`1040px`) while keeping chapter header/section prose at `74ch`. |
| [components.css](file:///c:/Users/henry/Documents/AXIOM/src/styles/components.css) | Added `.visual-frame-expanded` modal layout + mobile padding, `.block-list-stack` / `.block-reading-measure`, `[data-activity="..."]` + `.activity-eyebrow` styles, and reduced-motion-safe animation keyframes. |
| [lesson.schema.ts](file:///c:/Users/henry/Documents/AXIOM/curriculum/schemas/lesson.schema.ts) | Added optional `navSubtitle` string field to `LessonChapterSchema`. |
| [M01-L01.json](file:///c:/Users/henry/Documents/AXIOM/curriculum/modules/M01/M01-L01.json) | Bumped `version` to `0.4.0`; added concise beginner-friendly `navSubtitle` to all 5 chapters; refined chapter summaries and `narrativeBlocks` into problem → intuition → formal terminology order while preserving all technical content and test suites. |
| [LessonPage.tsx](file:///c:/Users/henry/Documents/AXIOM/src/pages/LessonPage.tsx) | Displayed `ch.navSubtitle ?? ch.summary` in sidebar navigation and moved Lesson Objectives + M01 Sequence into progressive-disclosure `<details>` containers. |
| [BlockRenderer.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/blocks/BlockRenderer.tsx) | Added subtle `data-activity` + `.activity-eyebrow` markers (`understand`, `practice`, `demonstrate`, `remember`) and `.block-reading-measure` wrappers preserving breakout width for interactive visualizers. |
| [PredictionChallenge.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/lesson/PredictionChallenge.tsx), [EditableExperiment.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/lesson/EditableExperiment.tsx), [PythonLabWorkspace.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/labs/PythonLabWorkspace.tsx), [MisconceptionQuiz.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/lesson/MisconceptionQuiz.tsx), [UnderstandingCheck.tsx](file:///c:/Users/henry/Documents/AXIOM/src/components/lesson/UnderstandingCheck.tsx) | Added matching subtle `data-activity` and `.activity-eyebrow` context tags (`Explore`, `Practice` / `Demonstrate`, `Remember`). |
| [sprint0_1d.test.tsx](file:///c:/Users/henry/Documents/AXIOM/tests/unit/sprint0_1d.test.tsx) | 6 new RTL/Vitest tests for Expanded Mode + Escape + state retention across Instruments A/B/C, `analyzeConversionChars`, reduced-motion scan reveal, changed-only highlighting, `navSubtitle`, `data-activity`, and `InlineCodeText` nested code/bold rendering. |
| [sprint0_1d.spec.ts](file:///c:/Users/henry/Documents/AXIOM/tests/e2e/sprint0_1d.spec.ts) | Playwright E2E suite testing expanded mode, state retention, visual state transitions, Pyodide verification, 5-activity cues, Focus/Workbench state, `360/390/768/1440` × Light/Dark zero-overflow & `@axe-core/playwright` (`wcag22aa`), plus screenshot and 3 focused `.webm` recording generators. |
| [REUSABLE_COMPONENTS.md](file:///c:/Users/henry/Documents/AXIOM/docs/REUSABLE_COMPONENTS.md) | Documented Expanded Illustration Mode contract, updated Instruments A/B/C visual behaviors, and the 5-activity visual grammar. |

---

## 3. Complete Automated Test & Accessibility Results

All four verification gates ran cleanly after final edits (`Exit Code 0`):

| Gate | Command | Result |
| :--- | :--- | :--- |
| TypeScript Check | `npm run typecheck` (`tsc --noEmit`) | **PASS** (`0` errors) |
| Unit & Pyodide Probe Suite | `npm run test` (`vitest run`) | **PASS** (`8` files, `49/49` tests in `22.71s`, including Node `pyodide@0.29.5` & Sprint 0.1D unit tests `6/6`) |
| Production Bundle | `npm run build` (`vite build`) | **PASS** (`2,326` modules bundled in `1.26s`, self-hosted `@fontsource` + Pyodide `v0.29.5` assets verified) |
| Full Browser E2E Suite | `npm run test:e2e` (`playwright test`) | **PASS** (`9/9` Playwright Chromium tests in `2.3m`: `sprint0.spec.ts` `3/3`, `sprint0_1b.spec.ts` `1/1`, `sprint0_1c.spec.ts` `3/3`, `sprint0_1d.spec.ts` `2/2`; `0` console/page errors) |

### Responsive & WCAG 2.2 AA Verification Matrix (`sprint0.spec.ts` + `sprint0_1c.spec.ts` + `sprint0_1d.spec.ts`)
- **Viewports verified with 0 horizontal overflow:** `360px × 800px`, `390px × 844px`, `768px × 1024px`, `1440px × 900px` (tested in both Light `#F8F6F1` and Dark `#15191E`, including `360px` Expanded Illustration Mode).
- **`@axe-core/playwright` (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`):** `0` critical/serious violations across all routes, all 5 chapters, and Expanded Illustration Mode (Light & Dark). *Note:* An initial low-opacity dimming attempt on unchanged `ProgramExecutionVisualizer` variable tokens triggered Axe's `color-contrast` check in Light Expanded Mode (`3.25:1` and `2.4:1`); replaced with saturation/recessed styling at full text opacity (`1.0`) so WCAG AA >= 4.5:1 holds across both changed and unchanged elements.

---

## 4. Curated Visual Evidence (Screenshots & Focused Recordings)

### Screenshots (`docs/screenshots/sprint-0-1d/`)
- [`illustration-a-desktop-light.png`](screenshots/sprint-0-1d/illustration-a-desktop-light.png) — Illustration A (`score = score + 3`) showing `RHS evaluates first: 82 + 3 → 85`, animated `rebound` arrow to `85`, dashed ghost trail, and `original` `unchanged` on `82`.
- [`illustration-a-expanded-light.png`](screenshots/sprint-0-1d/illustration-a-expanded-light.png) — Illustration A in Reusable Expanded Illustration Mode (`role="dialog"`, `Close Esc`, step/prediction preserved).
- [`illustration-b-scanner-error-light.png`](screenshots/sprint-0-1d/illustration-b-scanner-error-light.png) — Illustration B conceptual character scanner showing `int("88%")` scanning `'8'` ✓, `'8'` ✓, `'%'` ✗ `fail` → `ValueError` explanation and conceptual parser notice.
- [`illustration-b-expanded-dark.png`](screenshots/sprint-0-1d/illustration-b-expanded-dark.png) — Illustration B in Dark Expanded Canvas with full Visual Transformation pipeline + character scan + diagnostic card.
- [`illustration-c-execution-light.png`](screenshots/sprint-0-1d/illustration-c-execution-light.png) — Illustration C linked stage at Step 3 (`"9" > "81"` → `True`) with changed-only spotlight on `text_wins`.
- [`illustration-c-expanded-light.png`](screenshots/sprint-0-1d/illustration-c-expanded-light.png) — Illustration C in Expanded Canvas at Step 8 showing progressive `stdout` highlight (`As numbers: False`).
- [`lesson-simplified-sidebar-light.png`](screenshots/sprint-0-1d/lesson-simplified-sidebar-light.png) — Focus Mode with simplified beginner-friendly sidebar `navSubtitle`s and `Understand` activity eyebrow.
- [`tablet-768-light-lesson.png`](screenshots/sprint-0-1d/tablet-768-light-lesson.png) — `768px` tablet Light viewport showing beginner-first narrative copy (`**right-hand side (\`RHS\`)**`) and zero horizontal overflow.
- [`mobile-360-light-illustration-a.png`](screenshots/sprint-0-1d/mobile-360-light-illustration-a.png) — `360px` mobile Light viewport showing readable Variable Names → Values SVG inside Focus Mode.
- [`mobile-390-dark-illustration-b.png`](screenshots/sprint-0-1d/mobile-390-dark-illustration-b.png) — `390px` mobile Dark viewport showing Illustration B transformation pipeline and character tiles without overflow.

### Focused Conceptual Recordings (`docs/recordings/sprint-0-1d/`)
Each recording opens directly inside Expanded Illustration Mode so the entire clip centers on conceptual state transitions rather than page scrolling:
- [`01-illustration-a-binding-transitions.webm`](recordings/sprint-0-1d/01-illustration-a-binding-transitions.webm) — Step-by-step `score = 82` → `original = score` (shared 2 names) → `score = score + 3` (`82 + 3 → 85`, `score` moving while `original` stays anchored on `82`).
- [`02-illustration-b-character-scanner.webm`](recordings/sprint-0-1d/02-illustration-b-character-scanner.webm) — Sequential character-scanning animation on `int("88%")` halting at `'%'` (`ValueError`) followed by `float(" 84.5 ")` native outer whitespace trimming → `84.5 (float)`.
- [`03-illustration-c-execution-state.webm`](recordings/sprint-0-1d/03-illustration-c-execution-state.webm) — Linked instruction pointer, `'9' (#57) > '8' (#56)` lens, changed-only variable highlight, numeric conversion & `9 > 81 → False`, progressive `stdout`, and `Escape` close back to normal lesson flow.

---

## 5. Requirement-by-Requirement Acceptance Matrix

| Sprint 0.1D Requirement | Implementation & Verification Evidence | Status |
| :--- | :--- | :--- |
| **Sec 2: Enlarge educational illustrations** | `1040px` breakout chapter canvas (`layout.css`), wider `1.85fr` SVG stage (`NameBindingStepper`), `accessibleTableDefaultOpen={false}`, compact header bars. Visually verified at desktop/tablet/mobile. | **PASS** |
| **Sec 3: Illustration A — Variable binding** | `NameBindingStepper.tsx` + `ReferenceArrowSvg.tsx`: `score = 82`, `original = score`, `score = score + 3` (`82 + 3 → 85`), animated terracotta `changed` arrow + ghost trail vs calm `unchanged` arrow, editable lines, predictions, Pyodide verification, honest wording. Verified in unit + E2E. | **PASS** |
| **Sec 4: Illustration B — Type Laboratory** | `TypeConversionPlayground.tsx` (`analyzeConversionChars`, `type-lab-scanner`): step-by-step character tiles for `int("88%")` → `'%'` ✗ `ValueError`, valid whitespace & signs (`" 84.5 "`, `" -12 "`, `"+42"`), reduced-motion reveal, Pyodide verification, explicit conceptual-parser disclaimer. Verified in unit + E2E. | **PASS** |
| **Sec 5: Illustration C — Program execution** | `ProgramExecutionVisualizer.tsx`: linked 2-column stage with instruction pointer, enlarged Evaluation Lens, changed-only variable highlighting (`data-changed`), new `stdout` highlight (`data-stdout-new`), conceptual simulation label vs real Pyodide verification. Verified in unit + E2E. | **PASS** |
| **Sec 6: Reusable Expanded Illustration Mode** | Single reusable implementation inside `VisualCanvasFrame.tsx` (`expandable`, `role="dialog"`, `Escape`, focus trap, focus return, single mounted React tree preserving step/edits/predictions across expand/collapse, desktop + `360px` mobile verified). | **PASS** |
| **Sec 7: Simplify chapter navigation** | `LessonChapterSchema.navSubtitle`, `M01-L01.json` beginner-intuitive sidebar questions, progressive disclosure `<details>` for Objectives & M01 Sequence in `LessonPage.tsx`. Verified in unit + E2E + screenshot. | **PASS** |
| **Sec 8: Subtle visual distinction of 5 activities** | Consistent `data-activity="understand|explore|practice|demonstrate|remember"` left-border tints and compact `.activity-eyebrow` labels across `BlockRenderer`, `PredictionChallenge`, `EditableExperiment`, `PythonLabWorkspace`, `MisconceptionQuiz`, and `UnderstandingCheck`. Verified in unit + E2E + Axe. | **PASS** |
| **Sec 9: Beginner-first communication** | `M01-L01.json` `v0.4.0` orders problem → intuitive idea → illustration → formal terminology → code without dropping depth or objectives. Schema-validated (`curriculum.test.ts`). | **PASS** |
| **Sec 10: Preserve all Sprint 0.1A/B/C safeguards** | All prior unit (`43/43`) and E2E (`7/7`) tests continue to pass untouched alongside new Sprint 0.1D unit (`6/6`) and E2E (`2/2`) suites; no paid APIs, no extra lessons/modules, no merge to `main`. | **PASS** |
| **Sec 11–12: Tests, viewports, themes, media, report** | `typecheck`, `vitest` (`49/49`), `vite build`, `playwright` (`9/9`), `360/390/768/1440` Light/Dark, Axe `wcag22aa`, 10 screenshots, 3 focused recordings, this report, local preview on `:4173`. | **PASS** |

---

## 6. Known Limitations & Honest Boundaries

1. **Conceptual simulations vs CPython internals:** Illustration A's line editor intentionally restricts code to top-level assignments, simple arithmetic (`+`/`-`), equality (`==`), and `print(...)`, and Illustration B's character scanner is an educational visualization of Python 3.13 rules (not CPython's C tokenizer/parser). Full Python 3.13 semantics remain backed by the `Verify in Real Python` / `Run in Pyodide` buttons.
2. **Client-side persistence scope:** All learner progress, notes, prediction locks, and assessment records continue to live in browser `localStorage` (`axiom_progress_v2`), which is local-only and user-clearable rather than server-authenticated.
3. **Curriculum scope:** Only `M01-diagnostic` and `M01-L01` (`v0.4.0`) are authored; `M01-L02+` and `M02–M12` remain `not_yet_published` pending founder approval of Sprint 0.1D.
