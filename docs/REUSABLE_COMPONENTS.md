# AXIOM Reusable Visual & Block Architecture

This document defines the reusable visual primitives, interactive instruments (Illustrations A, B, and C), lazy-loading `BlockRenderer` architecture, and extension contracts for future AXIOM curriculum modules (`M02–M12`).

---

## 1. Visual Primitives (`src/components/visuals/primitives/`)

All visual instruments share three composable UI primitives so learners experience a consistent visual grammar across every module without duplicating SVG, state-table, or reduced-motion logic.

### `VisualCanvasFrame.tsx`
Calm editorial wrapper for interactive diagrams and step-by-step simulations.
- **Reusable Expanded Illustration Mode:** Enabled by default (`expandable = true`). Renders a keyboard- and screen-reader-accessible `Expand` trigger (`Maximize2`) that expands the visual frame into a focused full-viewport overlay (`role="dialog"`, `aria-modal="true"`, sticky toolbar, centered `1320px` stage, `Escape` key & explicit `Close` button, `Tab`/`Shift+Tab` focus trap, body scroll lock, focus restoration on close) **without unmounting `{children}`**, guaranteeing step index, custom edits, predictions, and Pyodide outputs remain preserved across expand/collapse.
- **Honest simulation labeling:** Displays `"Deterministic Simulation (matches Python 3.13)"` (or `"Conceptual Execution Simulation (matches Python 3.13)"` / custom `simulationLabel`) clearly separated from real browser Pyodide verification (`Verify in Real Python` / `Run in Pyodide`), and renders inline backticks/bold formatting in `subtitle` via `InlineCodeText`.
- **Transport controls:** Optional `Back`, `Play` / `Pause`, `Next`, `Replay`, `Reset`, and clickable step progress dots (`stepIndex`, `totalSteps`).
- **Reduced motion hook (`usePrefersReducedMotion`):** Listens to both `(prefers-reduced-motion: reduce)` and AXIOM's `html[data-reduced-motion="true"]` attribute via `MutationObserver`.
- **Accessible textual state table slot:** Accepts `accessibleTable` rendered inside a structured `<details>` region (`accessibleTableDefaultOpen = false` by default so tables never compete visually with the primary diagram).

### `TypedValueToken.tsx`
Cohesive badge/card representing a Python value object. **Never relies on color alone** — encodes every type via four redundant visual channels:
1. **Geometry:** `int` (sharp rectangle, `4px` radius), `float` (beveled pill, `11px` radius), `str` (quoted card, `6px` radius), `bool` (capsule, `999px` radius), `NoneType` (dashed ghost card, `6px` radius).
2. **Glyph:** `#` (`int`), `≈` (`float`), `""` (`str`), `◈` (`bool`), `∅` (`NoneType`).
3. **Explicit type tag:** Always prints `int`, `float`, `str`, `bool`, or `NoneType`.
4. **Editorial color tokens:** Sage (`--accent-sage`), Indigo (`--accent-indigo`), Terracotta (`--accent-primary`), Amber (`--amber`), and Neutral (`--border-strong`), with fallbacks to core palette variables.

Exports `getTypeVisualSpec(typeName)` so SVG diagrams (such as `NameBindingStepper`) render the exact same shape geometry, glyph, and color grammar inside `<svg>`.

### `ReferenceArrowSvg.tsx`
Smooth SVG cubic-Bezier connector with `<marker>` arrowheads (`ReferenceArrowDefs` + `ReferenceArrowSvg`).
- `state="changed"`: Terracotta (`var(--accent-primary)`), thick stroke (`2.6`), solid line, subtle `stroke-dashoffset` draw-in animation when `reducedMotion` is `false`.
- `state="unchanged"`: Muted hairline (`var(--border-strong)`), thin stroke (`1.5`).
- `state="removed"`: Faint dashed (`strokeDasharray="5 4"`, reduced opacity) to show a label detaching from an earlier object during rebinding.

---

## 2. Interactive Instruments (Illustrations A, B, and C)

### Illustration A — The Variable Machine (`NameBindingStepper.tsx`)
- **Component key:** `'name_binding_stepper'`
- **Enlarged 3-column editorial layout** (`minmax(185px, 0.85fr) minmax(340px, 1.85fr) minmax(195px, 0.95fr)` inside `.editorial-chapter` up to `1040px` breakout width, with Predict-Next-State cleanly positioned below so the central SVG stage commands primary visual focus):
  1. **Code:** Clickable lines with checkmarks, active pointer, and `ArrowUp`/`ArrowDown` keyboard support.
  2. **Variable Names → Values SVG Canvas:** Enlarged `640px`-wide vector stage with an explicit `RHS evaluates first: 82 + 3 → 85` callout strip, `shared · 2 names` indicator on aliased values, animated terracotta `changed` connector + dashed `removed` ghost trail vs rock-steady `unchanged` reference, and `TypedValueToken`-styled value cards.
  3. **Step Explanation & Key Insight:** Plain-language narration plus a concise Key Insight card.
- **Default flagship scenario (`flagship_rebinding`):** Traces `score = 82`, `original = score`, `score = score + 3`, `same = (score == 85)`, `print(original, score, same)` using honest value-binding language without implying Python always allocates new objects on assignment/arithmetic or claiming CPython `id()` identity.
- **Safe editing & verification:** Includes constrained line editing (literals, aliases, `+`, `-`, `==`, `print` — zero `eval()`) and `Verify in Real Python` via `sharedPythonRuntime.runCode`.

### Illustration B — The Type Laboratory (`TypeConversionPlayground.tsx`)
- **Component key:** `'type_conversion_playground'`
- **Visual Transformation & Conceptual Character Scanner (`type-lab-scanner`):** `Input TypedValueToken` → `[Operation Selector]` → **Conceptual Character Scan** (sequential step-by-step character tiles showing outer whitespace `trim`, `sign`, valid digits/decimal, or the exact incompatible symbol such as `'%'` in `int("88%")` halting with `Raises ValueError`, plus an explicit conceptual-representation note separating pedagogy from CPython parser internals) → `Result TypedValueToken` or a structured **Visual Error Diagnostic Card**.
- **Safe inputs & operations:** Curated inputs (`"85"`, `" 84.5 "`, `" -12 "`, `"+42"`, `"88%"`, `"N/A"`, `"True"`, `"False"`, `85`, `85.0`, `True`, `None`) + deterministic literal parser `parsePythonLiteral` (zero `eval()`), Predict-Before-Evaluate `radiogroup`, `Run in Pyodide` verification, `Replay Scan`, reduced-motion immediate completion, and accessible comparison matrix `<table>`.

### Illustration C — Program Execution (`ProgramExecutionVisualizer.tsx`)
- **Component key:** `'program_execution_visualizer'`
- **Scenarios:**
  - `string_vs_numeric` (default): Compares `"9" > "81"` (character-by-character `'9'` code point 57 > `'8'` code point 56 → `True`) vs `int("9") > int("81")` (`9 > 81` → `False`) and progressive `stdout`.
  - `score_pipeline`: Traces `float(" 84.5 ")` native whitespace handling and threshold check.
  - `traceback_stop`: Demonstrates execution halting immediately at `ValueError` before reaching `print()`.
- **Linked 2-column stage:** Left column pairs top-to-bottom instruction pointer with concise line explanation; right column visually links **Expression Evaluation Lens**, **Variable State** (`data-changed="true"` spotlights *only* the newly bound/updated variable while unchanged variables are subdued without lowering WCAG AA contrast), and progressive **`stdout` terminal strip** (`data-stdout-new="true"` on newly emitted lines), plus `Verify in Real Python` and accessible trace log table.

---

## 3. Declarative Block Registry, Activity Cues & Lazy Loading (`registry.ts`, `BlockRenderer.tsx`)

- **`BLOCK_REGISTRY`** keeps the 12 canonical declarative block types (`mission_hook`, `objective_card`, `prediction_commit`, `mechanism_stepper`, `editable_experiment`, `worked_example`, `guided_scaffold`, `independent_lab`, `misconception_check`, `transfer_problem`, `retrieval_prompt`, `quick_reference`).
- **Subtle 5-Activity Visual Grammar (`data-activity` + `.activity-eyebrow`):** Instructional blocks and interactive modules apply quiet left-accent borders and restrained uppercase eyebrows across five pedagogical modes without decorative clutter:
  - `understand` (`#46487D` / `#AAA5DB` indigo): narrative explanations, mission hooks, objectives, mechanism steppers, worked examples.
  - `explore` (`#9E4A2B` / `#DFA082` terracotta): prediction commits, editable sandboxes, diagnostic exploration.
  - `practice` (`#7D4D0B` / `#E2B46B` amber): faded guided scaffolds and labs toggled into Practice Mode.
  - `demonstrate` (`#3D5B4B` / `#8EB39C` sage): Independent Assessment labs and cross-domain transfer challenges.
  - `remember` (`#7D4D0B` / `#E2B46B` amber): misconception quizzes, understanding retrieval prompts, quick reference takeaways.
- **Lazy-loaded instruments:** `BlockRenderer.tsx` loads `NameBindingStepper`, `TypeConversionPlayground`, `ProgramExecutionVisualizer`, `VariableMemoryVisualizer`, and `ExecutionTraceStepper` via `React.lazy` + `<Suspense fallback={...}>` so initial route JS stays lean.
- **Chapter-scoped rendering:**
  - `BlockRenderer` accepts optional `blockIds?: string[]` and `narrativeBlockIds?: string[]` props so Focus Mode renders one chapter at a time.
  - `MissionHookBlock`, `MechanismStepperBlock`, and `EditableExperimentBlock` accept optional `narrativeBlockIds?: string[]` so each chapter renders only its own conceptual narrative blocks alongside its instrument, while lessons without `narrativeBlockIds` preserve full backward compatibility.

---

## 4. Extension Points for Future Modules (`M02–M12`)

Future modules reuse the same primitives and `mechanism_stepper` contract by adding new scenarios or specialized visualizers without modifying `BlockRenderer`'s core block types:

| Future Module Domain | Reused Primitives | New Visual Extension |
| --- | --- | --- |
| **Branching & Loops (`M01` later / `M02`)** | `VisualCanvasFrame`, `TypedValueToken` | Extend `ProgramExecutionVisualizer` lenses for `if`/`elif`/`else` branch guards and loop iteration counters. |
| **Collections & Aliasing (`M02–M03`)** | `VisualCanvasFrame`, `ReferenceArrowSvg`, `TypedValueToken` | Render multi-slot `list`/`dict` heap containers on the right of `ReferenceArrowSvg` to contrast in-place mutation (`append`) vs rebinding. |
| **Call Stacks & Functions (`M03`)** | `VisualCanvasFrame`, `TypedValueToken` | Stack frame cards wrapping local `TypedValueToken` bindings per call depth. |
| **HTTP & JSON Contracts (`M04`)** | `VisualCanvasFrame`, `TypedValueToken` | Request/response header + status-code transformation bench (reusing Instrument B's error diagnostic card for malformed JSON). |
| **SQL & Relational Tables (`M05`)** | `VisualCanvasFrame` + accessible `<table>` | Row-filter and join-key lens highlighting matched vs filtered rows step by step. |
| **Statistics & Distributions (`M06–M07`)** | `VisualCanvasFrame`, `TypedValueToken` | SVG dot-plot / mean-median sensitivity stage with reduced-motion transitions. |
| **AI Evaluation Pipelines (`M08–M12`)** | `VisualCanvasFrame`, `ProgramExecutionVisualizer` | Multi-stage prompt → parser → metric → threshold trace lens with Pyodide verification. |
