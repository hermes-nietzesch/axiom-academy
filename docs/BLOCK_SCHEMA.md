# AXIOM Declarative Instructional Block Schema (`B2`)

**Status:** Sprint 0.1B Contract  
**Canonical Schema:** `curriculum/schemas/lesson.schema.ts` (`InstructionalBlockSchema`, `UnderstandingCheckSchema`)  
**Validator:** `curriculum/validate.ts` (`validateCurriculum`)  
**UI Registry:** `src/components/blocks/registry.ts` & `src/components/blocks/BlockRenderer.tsx`

---

## 1. Design Principles

1. **Data-Only JSON:** Every block in `LessonPack.blocks[]` is pure declarative JSON. No JSX, HTML strings, event handlers, or executable scripts are stored in curriculum packs.
2. **Backward-Compatible Adoption:** `blocks[]` and `understandingChecks[]` are optional on `LessonPackSchema` so existing synthetic test fixtures without `blocks[]` continue to validate and render via fallback, while `M01-L01.json` populates the full declarative sequence.
3. **Evidence Separation:** `retrieval_prompt` (`understandingChecks`) captures short execution traces and written reasoning for the `understanding` competency dimension without mislabeling self-reported explanations as deterministic `implementation` or `transfer` mastery.
4. **Strict Referential Integrity:** `curriculum/validate.ts` verifies that all block IDs within a lesson are unique and that every referenced `objectiveId`, `challengeId`, `exampleId`, `practiceId`, `labId`, `checkIds[]`, and `transferId` resolves to a valid entity defined in that `LessonPack`.

---

## 2. The 12 `InstructionalBlock` Variants

`InstructionalBlockSchema` is a Zod `discriminatedUnion` on the `"type"` field:

| # | `type` | Required Fields | Optional Fields | Purpose & Target Component |
|---|---|---|---|---|
| 1 | `mission_hook` | `id`, `title`, `subtitle`, `narrative: string[]` | `scenarioCode`, `expectedShockOutput`, `tracebackPreview: { code, errorLine, explanation }` | Opening hook, code-vs-output framing, and introductory traceback preview. |
| 2 | `objective_card` | `id`, `title`, `objectivesRef: string[]` | — | Renders referenced lesson objectives and current local mastery badges. |
| 3 | `prediction_commit` | `id`, `challengeId` | — | Links to `lesson.predictionChallenge`; locks prediction + reasoning before revealing output. |
| 4 | `mechanism_stepper` | `id`, `title`, `objectiveIds: string[]`, `component`, `instructions`, `defaultScenarioId` | — | Interactive instrument (`name_binding_stepper`, `type_conversion_playground`, `variable_memory_visualizer`, or `execution_trace_stepper`). |
| 5 | `editable_experiment` | `id`, `title`, `objectiveIds: string[]`, `prompt`, `presets: Array<{ id, label, code, note }>`, `starterCode` | — | Ungraded Pyodide playground with runnable presets placed before graded labs. |
| 6 | `worked_example` | `id`, `exampleId` | — | Links to `lesson.workedExample` with line-by-line mechanism walkthrough. |
| 7 | `guided_scaffold` | `id`, `practiceId` | — | Links to `lesson.guidedPractice` entry for progressively faded scaffolding. |
| 8 | `independent_lab` | `id`, `labId` | — | Links to `lesson.independentExercise` entry rendered via `PythonLabWorkspace`. |
| 9 | `misconception_check` | `id`, `title`, `checkIds: string[]` | — | Renders `MisconceptionQuiz` filtered to `checkIds` with first-attempt lock and `v2` variants. |
| 10 | `transfer_problem` | `id`, `transferId` | — | Links to `lesson.transferChallenge` framing the non-clinical domain transfer task. |
| 11 | `retrieval_prompt` | `id`, `title`, `objectiveId`, `prompt`, `expectedConcepts: string[]`, `rubricHint` | `codeSnippet` | Short trace + written reasoning check (`UnderstandingCheck`) logged locally for `understanding` evidence. |
| 12 | `quick_reference` | `id`, `title`, `nextLessonPreview: { lessonId, title, teaser }` | — | Key takeaways, syntax quick-reference table, primary documentation citations, and next-lesson teaser. |

---

## 3. `understandingChecks[]` Contract

```ts
export const UnderstandingCheckSchema = z.object({
  id: z.string().min(1),
  objectiveId: z.string().min(1),
  title: z.string().min(1),
  prompt: z.string().min(1),
  codeSnippet: z.string().optional(),
  expectedConcepts: z.array(z.string().min(1)).min(1),
  rubricHint: z.string().min(1),
});
```

- `curriculum/validate.ts` enforces global uniqueness across `understandingChecks[].id` and checks that `objectiveId` exists in `lesson.objectives`.
- `retrieval_prompt` blocks inside `blocks[]` carry the same prompt contract and are also validated against `lesson.objectives`.

---

## 4. Validator Rules (`curriculum/validate.ts`)

When `lesson.blocks` is present:
- **Block ID uniqueness:** No two blocks in the same lesson may share an `id`.
- **Objective references:** `objective_card.objectivesRef`, `mechanism_stepper.objectiveIds`, `editable_experiment.objectiveIds`, and `retrieval_prompt.objectiveId` must all exist in `lesson.objectives`.
- **Preset uniqueness:** `editable_experiment.presets[].id` must be unique within the block.
- **Cross-field links:**
  - `prediction_commit.challengeId` must match `lesson.predictionChallenge.id`.
  - `worked_example.exampleId` must match `lesson.workedExample.id`.
  - `guided_scaffold.practiceId` must match an entry in `lesson.guidedPractice`.
  - `independent_lab.labId` must match an entry in `lesson.independentExercise`.
  - `misconception_check.checkIds[]` must each match an entry in `lesson.misconceptionChecks`.
  - `transfer_problem.transferId` must match `lesson.transferChallenge.id`.
