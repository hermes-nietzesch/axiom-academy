import type {
  LessonChapter,
  LessonPack,
  MechanismCheckItem,
} from '@curriculum/schemas/lesson.schema';

export type MechanismStepperComponent =
  | 'name_binding_stepper'
  | 'type_conversion_playground'
  | 'program_execution_visualizer'
  | 'variable_memory_visualizer'
  | 'execution_trace_stepper';

export interface MissionHookBlock {
  id: string;
  type: 'mission_hook';
  title: string;
  subtitle: string;
  scenarioCode?: string;
  expectedShockOutput?: string;
  narrative: string[];
  narrativeBlockIds?: string[];
  tracebackPreview?: {
    code: string;
    errorLine: string;
    explanation: string;
  };
}

export interface ObjectiveCardBlock {
  id: string;
  type: 'objective_card';
  title: string;
  objectivesRef: string[];
}

export interface PredictionCommitBlock {
  id: string;
  type: 'prediction_commit';
  challengeId: string;
}

export interface MechanismStepperBlock {
  id: string;
  type: 'mechanism_stepper';
  title: string;
  objectiveIds: string[];
  component: MechanismStepperComponent;
  instructions: string;
  defaultScenarioId: string;
  narrativeBlockIds?: string[];
}

export interface EditableExperimentBlock {
  id: string;
  type: 'editable_experiment';
  title: string;
  objectiveIds: string[];
  prompt: string;
  presets: Array<{
    id: string;
    label: string;
    code: string;
    note: string;
  }>;
  starterCode: string;
  narrativeBlockIds?: string[];
}

export interface WorkedExampleBlock {
  id: string;
  type: 'worked_example';
  exampleId: string;
}

export interface GuidedScaffoldBlock {
  id: string;
  type: 'guided_scaffold';
  practiceId: string;
}

export interface IndependentLabBlock {
  id: string;
  type: 'independent_lab';
  labId: string;
}

export interface MisconceptionCheckBlock {
  id: string;
  type: 'misconception_check';
  title: string;
  checkIds: string[];
}

export interface TransferProblemBlock {
  id: string;
  type: 'transfer_problem';
  transferId: string;
}

export interface RetrievalPromptBlock {
  id: string;
  type: 'retrieval_prompt';
  title: string;
  objectiveId: string;
  prompt: string;
  codeSnippet?: string;
  expectedConcepts: string[];
  rubricHint: string;
  mechanismCheck?: MechanismCheckItem;
}

export interface QuickReferenceBlock {
  id: string;
  type: 'quick_reference';
  title: string;
  nextLessonPreview: {
    lessonId: string;
    title: string;
    teaser: string;
  };
}

export type InstructionalBlock =
  | MissionHookBlock
  | ObjectiveCardBlock
  | PredictionCommitBlock
  | MechanismStepperBlock
  | EditableExperimentBlock
  | WorkedExampleBlock
  | GuidedScaffoldBlock
  | IndependentLabBlock
  | MisconceptionCheckBlock
  | TransferProblemBlock
  | RetrievalPromptBlock
  | QuickReferenceBlock;

export type BlockType = InstructionalBlock['type'];

export interface UnderstandingCheckItem {
  id: string;
  objectiveId: string;
  title: string;
  prompt: string;
  codeSnippet?: string;
  expectedConcepts: string[];
  rubricHint: string;
  mechanismCheck?: MechanismCheckItem;
}

export type LessonPackWithBlocks = LessonPack & {
  blocks?: InstructionalBlock[];
  understandingChecks?: UnderstandingCheckItem[];
  chapters?: LessonChapter[];
};

export interface BlockRegistryEntry {
  type: BlockType;
  label: string;
  description: string;
  sectionAnchor: string;
}

export const BLOCK_REGISTRY: Record<BlockType, BlockRegistryEntry> = {
  mission_hook: {
    type: 'mission_hook',
    label: 'Mission Hook',
    description: 'Anchoring scenario, surprising behavior preview, and optional traceback orientation.',
    sectionAnchor: 'hook-heading',
  },
  objective_card: {
    type: 'objective_card',
    label: 'Objective Card',
    description: 'Observable learning objectives with live mastery status indicators.',
    sectionAnchor: 'objectives-heading',
  },
  prediction_commit: {
    type: 'prediction_commit',
    label: 'Predict Before Reveal',
    description: 'Pre-execution mental-model commitment before revealing Python output.',
    sectionAnchor: 'prediction-heading',
  },
  mechanism_stepper: {
    type: 'mechanism_stepper',
    label: 'Mechanism Stepper',
    description: 'Interactive visual instrument illustrating Python execution and binding semantics.',
    sectionAnchor: 'visuals-heading',
  },
  editable_experiment: {
    type: 'editable_experiment',
    label: 'Editable Experiment',
    description: 'Low-friction preset sandbox backed by real browser Pyodide execution.',
    sectionAnchor: 'experiment-heading',
  },
  worked_example: {
    type: 'worked_example',
    label: 'Worked Example',
    description: 'Annotated canonical script with line-by-line mechanism explanations.',
    sectionAnchor: 'worked-heading',
  },
  guided_scaffold: {
    type: 'guided_scaffold',
    label: 'Guided Scaffold',
    description: 'Progressively faded interactive checkpoints before independent labs.',
    sectionAnchor: 'guided-heading',
  },
  independent_lab: {
    type: 'independent_lab',
    label: 'Independent Lab',
    description: 'Real Pyodide coding workspace with deterministic test suite and assessment mode.',
    sectionAnchor: 'labs-heading',
  },
  misconception_check: {
    type: 'misconception_check',
    label: 'Misconception Check',
    description: 'Locked first-attempt diagnostic questions with unseen parallel variants.',
    sectionAnchor: 'quiz-heading',
  },
  transfer_problem: {
    type: 'transfer_problem',
    label: 'Transfer Problem',
    description: 'Cross-domain transfer brief linked to an unassisted verification lab.',
    sectionAnchor: 'transfer-heading',
  },
  retrieval_prompt: {
    type: 'retrieval_prompt',
    label: 'Understanding Check',
    description: 'Short trace and self-reported written explanation stored locally in study notes.',
    sectionAnchor: 'retrieval-heading',
  },
  quick_reference: {
    type: 'quick_reference',
    label: 'Quick Reference',
    description: 'Key takeaways, syntax cheat sheet, primary docs citations, and next lesson preview.',
    sectionAnchor: 'reference-heading',
  },
};

/**
 * Builds an ordered list of B2 blocks from a LessonPack.
 * Uses `lesson.blocks` when present; otherwise synthesizes a complete block sequence
 * from legacy LessonPack fields so synthetic test lessons always render cleanly.
 */
export function resolveLessonBlocks(lesson: LessonPackWithBlocks): InstructionalBlock[] {
  if (Array.isArray(lesson.blocks) && lesson.blocks.length > 0) {
    return lesson.blocks;
  }

  const synthesized: InstructionalBlock[] = [
    {
      id: `${lesson.lessonId}-BLK-HOOK`,
      type: 'mission_hook',
      title: lesson.title,
      subtitle: lesson.subtitle,
      narrative: lesson.narrativeBlocks[0]?.paragraphs ?? [lesson.subtitle],
      scenarioCode: lesson.narrativeBlocks[0]?.codeSnippet?.code,
    },
    {
      id: `${lesson.lessonId}-BLK-OBJ`,
      type: 'objective_card',
      title: 'Lesson Objectives',
      objectivesRef: lesson.objectives.map((o) => o.id),
    },
    {
      id: `${lesson.lessonId}-BLK-PRED`,
      type: 'prediction_commit',
      challengeId: lesson.predictionChallenge.id,
    },
  ];

  for (const vis of lesson.visualBlocks) {
    synthesized.push({
      id: vis.id,
      type: 'mechanism_stepper',
      title: vis.title,
      objectiveIds: vis.objectiveIds,
      component: vis.component,
      instructions: vis.instructions,
      defaultScenarioId: vis.defaultScenarioId,
    });
  }

  synthesized.push({
    id: lesson.workedExample.id,
    type: 'worked_example',
    exampleId: lesson.workedExample.id,
  });

  for (const gp of lesson.guidedPractice) {
    synthesized.push({
      id: gp.id,
      type: 'guided_scaffold',
      practiceId: gp.id,
    });
  }

  for (const lab of lesson.independentExercise) {
    synthesized.push({
      id: `${lesson.lessonId}-BLK-${lab.id}`,
      type: 'independent_lab',
      labId: lab.id,
    });
  }

  synthesized.push({
    id: `${lesson.lessonId}-BLK-QUIZ`,
    type: 'misconception_check',
    title: 'Concept Verification',
    checkIds: lesson.misconceptionChecks.map((c) => c.id),
  });

  if (lesson.understandingChecks) {
    for (const uc of lesson.understandingChecks) {
      synthesized.push({
        id: uc.id,
        type: 'retrieval_prompt',
        title: uc.title,
        objectiveId: uc.objectiveId,
        prompt: uc.prompt,
        codeSnippet: uc.codeSnippet,
        expectedConcepts: uc.expectedConcepts,
        rubricHint: uc.rubricHint,
        mechanismCheck: uc.mechanismCheck,
      });
    }
  }

  synthesized.push({
    id: lesson.transferChallenge.id,
    type: 'transfer_problem',
    transferId: lesson.transferChallenge.id,
  });

  synthesized.push({
    id: `${lesson.lessonId}-BLK-REF`,
    type: 'quick_reference',
    title: 'Key Takeaways & Quick Reference',
    nextLessonPreview: {
      lessonId: `${lesson.moduleId}-L02`,
      title: 'Next Lesson Preview',
      teaser: 'Continue to the next unit in this module once published.',
    },
  });

  return synthesized;
}
