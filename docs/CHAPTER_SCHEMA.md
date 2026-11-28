# AXIOM Chapter & Block Composition Architecture (`M01–M12`)

This document defines how AXIOM organizes lessons into focused, progressive **chapters** (`chapters[]`) composed over reusable **instructional blocks** (`blocks[]`) without hardcoding Lesson 01 assumptions.

---

## 1. Schema Overview (`curriculum/schemas/lesson.schema.ts`)

### `LessonChapterSchema`

Each chapter in `LessonPack.chapters` has the following structure:

```ts
export const LessonChapterSchema = z.object({
  id: z.string().min(1),
  number: z.number().int().positive(),
  title: z.string().min(1),
  shortLabel: z.string().min(1),
  summary: z.string().min(1),
  estimatedMinutes: z.number().int().positive(),
  objectiveIds: z.array(z.string().min(1)).min(1),
  blockIds: z.array(z.string().min(1)).min(1),
  keyTakeaways: z.array(z.string().min(1)).optional(),
  deepDive: z.object({
    title: z.string().min(1),
    body: z.string().min(1),
  }).optional(),
});
```

- `chapters` is optional on `LessonPackSchema` so legacy lessons or minimal test fixtures (`M02-L01` synthetic tests) remain valid.
- `resolveLessonChapters(lesson)` in `curriculum/index.ts` returns `lesson.chapters` when present, or synthesizes a clean sequential fallback chapter list grouping `lesson.blocks` (or legacy `LessonPack` fields) into **Orientation**, **Mechanisms**, **Practice**, and **Debrief** without any Lesson-01-specific branching.

### Chapter-Scoped Narrative Blocks (`narrativeBlockIds`)

To keep `BLOCK_REGISTRY` at the canonical 12 block types while ensuring Focus Mode renders only the narrative relevant to the active chapter:

- `MissionHookBlockSchema` and `MechanismStepperBlockSchema` support optional `narrativeBlockIds?: string[]`.
- When blocks declare `narrativeBlockIds`, `BlockRenderer` renders only those matching `lesson.narrativeBlocks` entries inline with the referencing block.
- When no block declares `narrativeBlockIds`, `BlockRenderer` falls back cleanly to rendering `lesson.narrativeBlocks` once after `prediction_commit`.

### Supported `MechanismStepperComponentSchema` Instruments

- `name_binding_stepper` (Illustration A — The Variable Machine)
- `type_conversion_playground` (Illustration B — The Type Laboratory)
- `program_execution_visualizer` (Illustration C — Program Execution & Comparison Lens)
- `variable_memory_visualizer` (legacy/reference binding view)
- `execution_trace_stepper` (control-flow / trace stepper for future modules)

---

## 2. Validator Invariants (`curriculum/validate.ts`)

When `lesson.chapters` is defined, `validateCurriculum` enforces:

1. **Non-empty `lesson.blocks`:** A lesson with `chapters[]` must also define `blocks[]`.
2. **Unique chapter IDs:** No duplicate `chapter.id` within a lesson.
3. **Sequential numbering:** `chapter.number` must equal `1, 2, ..., N` in array order.
4. **Valid & unshared `blockIds`:** Every `blockId` in `chapter.blockIds` must exist in `lesson.blocks`, and no `blockId` may appear in more than one chapter.
5. **Valid `objectiveIds`:** Every `objectiveId` in `chapter.objectiveIds` must exist in `lesson.objectives`.
6. **Valid `narrativeBlockIds`:** Every ID in `block.narrativeBlockIds` (on `mission_hook` or `mechanism_stepper`) must exist in `lesson.narrativeBlocks`.

---

## 3. Canonical 5-Chapter Pattern (`M01-L01` Reference & `M02–M12` Blueprint)

Future lessons across Modules `M02–M12` should follow the same 5-chapter narrative arc, swapping only the domain scenarios, mechanisms, and lab contracts:

| Chapter | Canonical Role | Typical Blocks | Pedagogical Purpose |
| --- | --- | --- | --- |
| **1. Hook & Mental Model** | Anchor the mystery & interpreter rules | `mission_hook`, `objective_card`, `mechanism_stepper` (`program_execution_visualizer` / `execution_trace_stepper`), `prediction_commit` | Reveal why a naive assumption fails; commit to a prediction before running code. |
| **2. Core Mechanism** | Interactive state/reference instrument | `mechanism_stepper` (`name_binding_stepper` or module instrument), `editable_experiment` | Build an accurate visual mental model and test variations immediately in browser Python. |
| **3. Laboratory & Worked Example** | Edge cases, conversions & trace | `mechanism_stepper` (`type_conversion_playground` or module lab), `worked_example` | Stress-test boundaries, exceptions, and type rules before seeing a complete annotated solution. |
| **4. Engineering Task** | Faded scaffold → Independent Lab 1 | `guided_scaffold` (1..2 faded checkpoints), `independent_lab` (Lab 1 + `v2` variant) | Transition from fill-in checkpoints to unassisted Assessment Mode verification. |
| **5. Mission Debrief** | Transfer, Checks & Retention Honesty | `transfer_problem`, `independent_lab` (Lab 2 + `v2` variant), `misconception_check`, `retrieval_prompt`, `quick_reference` | Prove cross-domain transfer, check misconceptions, write self-explanations, and schedule spaced review. |

### Retention Honesty Rule

Every Module Debrief (`Chapter 5`) and `summary.keyTakeaways` must explicitly remind learners that **completing a lesson in one sitting measures initial performance, not long-term retention**. Durable mastery requires delayed recall through the spaced review intervals (`reviewIntervalsDays`).

---

## 4. Authoring Checklist for New Modules (`M02–M12`)

1. Author `objectives[]` with honest `evidenceRequirements` and bidirectional `assessmentMapping[]`.
2. Order `narrativeBlocks[]` in chapter reading order (`Ch1 -> Ch2 -> Ch3`) and attach each ID via `narrativeBlockIds` on its host `mission_hook` or `mechanism_stepper` block.
3. Partition all `blocks[]` cleanly across `chapters[]` (`1..N`) with realistic `estimatedMinutes` summing to `estimateMinutes`.
4. Include unseen `v2` variants on both `independentExercise` labs and `misconceptionChecks` so Independent Assessment Mode has fresh retest items.
5. Run `npx vitest run tests/unit/curriculum.test.ts tests/unit/pythonExamples.test.ts` and `npx tsc --noEmit` to verify schema invariants and real Pyodide execution of every snippet and lab test suite.
