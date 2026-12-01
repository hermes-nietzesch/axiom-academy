import rawCatalog from './modules/catalog.json';
import rawM01L01 from './modules/M01/M01-L01.json';
import rawM01Diag from './modules/M01/M01-diagnostic.json';
import type {
  CurriculumCatalog,
  DiagnosticPack,
  InstructionalBlock,
  LabDefinition,
  LabVariant,
  LessonChapter,
  LessonPack,
  MechanismCheckItem,
  MechanismCheckVariant,
  MisconceptionCheck,
  MisconceptionCheckVariant,
  ModuleCatalogEntry,
  ObjectiveSchema,
  PredictionChallengeVariant,
  RecallItem,
  UnderstandingCheck,
} from './schemas/lesson.schema';
import type { z } from 'zod';

export type CurriculumObjective = z.infer<typeof ObjectiveSchema>;
export type { InstructionalBlock, LessonChapter, UnderstandingCheck };

export const CURRICULUM_CATALOG = rawCatalog as CurriculumCatalog;
export const M01_L01 = rawM01L01 as LessonPack;
export const M01_DIAGNOSTIC = rawM01Diag as DiagnosticPack;

export const PUBLISHED_LESSONS: LessonPack[] = [M01_L01];
export const PUBLISHED_DIAGNOSTICS: DiagnosticPack[] = [M01_DIAGNOSTIC];

export function getModuleById(moduleId: string): ModuleCatalogEntry | undefined {
  return CURRICULUM_CATALOG.modules.find((m) => m.id === moduleId);
}

export function getLessonByIds(moduleId: string, lessonId: string): LessonPack | undefined {
  return PUBLISHED_LESSONS.find(
    (l) => l.moduleId === moduleId && l.lessonId === lessonId,
  );
}

export function getDiagnosticByModuleId(moduleId: string): DiagnosticPack | undefined {
  return PUBLISHED_DIAGNOSTICS.find((d) => d.moduleId === moduleId);
}

export function getLabById(labId: string): {
  lab: LabDefinition;
  moduleId: string;
  sourceLabel: string;
  backPath: string;
} | undefined {
  for (const lesson of PUBLISHED_LESSONS) {
    const found = lesson.independentExercise.find((lab) => lab.id === labId);
    if (found) {
      return {
        lab: found,
        moduleId: lesson.moduleId,
        sourceLabel: `${lesson.moduleId} · ${lesson.title}`,
        backPath: `/learn/${lesson.moduleId}/${lesson.lessonId}`,
      };
    }
  }
  for (const diag of PUBLISHED_DIAGNOSTICS) {
    if (diag.debugLab.id === labId) {
      return {
        lab: diag.debugLab,
        moduleId: diag.moduleId,
        sourceLabel: `${diag.moduleId} · Diagnostic`,
        backPath: `/learn/${diag.moduleId}/diagnostic`,
      };
    }
  }
  return undefined;
}

export function getAllPublishedLabs(): Array<{
  lab: LabDefinition;
  moduleId: string;
  sourceLabel: string;
}> {
  const list: Array<{ lab: LabDefinition; moduleId: string; sourceLabel: string }> = [];
  for (const diag of PUBLISHED_DIAGNOSTICS) {
    list.push({
      lab: diag.debugLab,
      moduleId: diag.moduleId,
      sourceLabel: `${diag.moduleId} Diagnostic`,
    });
  }
  for (const lesson of PUBLISHED_LESSONS) {
    for (const lab of lesson.independentExercise) {
      list.push({
        lab,
        moduleId: lesson.moduleId,
        sourceLabel: `${lesson.lessonId}`,
      });
    }
  }
  return list;
}

export function getAllPublishedObjectives(): Array<{
  moduleId: string;
  lessonId: string;
  objective: CurriculumObjective;
}> {
  return PUBLISHED_LESSONS.flatMap((lesson) =>
    lesson.objectives.map((objective) => ({
      moduleId: lesson.moduleId,
      lessonId: lesson.lessonId,
      objective,
    })),
  );
}

export function getAllRecallItems(): RecallItem[] {
  return PUBLISHED_LESSONS.flatMap((lesson) => lesson.recallItems);
}

export function getLessonByLabId(labId: string): LessonPack | undefined {
  return PUBLISHED_LESSONS.find((lesson) =>
    lesson.independentExercise.some((lab) => lab.id === labId),
  );
}

export function getObjectiveById(objectiveId: string): {
  moduleId: string;
  lessonId: string;
  lessonVersion: string;
  objective: CurriculumObjective;
} | undefined {
  for (const lesson of PUBLISHED_LESSONS) {
    const objective = lesson.objectives.find((o) => o.id === objectiveId);
    if (objective) {
      return {
        moduleId: lesson.moduleId,
        lessonId: lesson.lessonId,
        lessonVersion: lesson.version,
        objective,
      };
    }
  }
  return undefined;
}

export function getResolvedLabVariant(
  lab: LabDefinition,
  variantId = 'v1',
): {
  variantId: string;
  title: string;
  contextLabel: string;
  prompt: string;
  requirements: string[];
  starterCode: string;
  solutionCode: string;
  solutionExplanation: string;
  expectedOutputs: string[];
  tests: LabDefinition['tests'];
  constraints?: LabDefinition['constraints'];
  inputTrials?: LabDefinition['inputTrials'];
  trialGenerator?: LabDefinition['trialGenerator'];
  contentVersion: string;
  testVersion: string;
} {
  if (variantId !== 'v1' && lab.variants) {
    const found: LabVariant | undefined = lab.variants.find((v) => v.variantId === variantId);
    if (found) {
      return {
        variantId: found.variantId,
        title: found.title,
        contextLabel: found.contextLabel,
        prompt: found.prompt,
        requirements: found.requirements,
        starterCode: found.starterCode,
        solutionCode: found.solutionCode,
        solutionExplanation: found.solutionExplanation,
        expectedOutputs: found.expectedOutputs,
        tests: found.tests,
        constraints: found.constraints ?? lab.constraints,
        inputTrials: found.inputTrials ?? lab.inputTrials,
        trialGenerator: found.trialGenerator ?? lab.trialGenerator,
        contentVersion: found.contentVersion ?? lab.contentVersion ?? '0.1.0',
        testVersion: found.testVersion ?? lab.testVersion ?? '0.1.0',
      };
    }
  }
  return {
    variantId: 'v1',
    title: lab.title,
    contextLabel: lab.contextLabel,
    prompt: lab.prompt,
    requirements: lab.requirements,
    starterCode: lab.starterCode,
    solutionCode: lab.solutionCode,
    solutionExplanation: lab.solutionExplanation,
    expectedOutputs: lab.expectedOutputs,
    tests: lab.tests,
    constraints: lab.constraints,
    inputTrials: lab.inputTrials,
    trialGenerator: lab.trialGenerator,
    contentVersion: lab.contentVersion ?? '0.1.0',
    testVersion: lab.testVersion ?? '0.1.0',
  };
}

export function getResolvedQuizVariant(
  check: MisconceptionCheck,
  variantId = 'v1',
): {
  variantId: string;
  question: string;
  codeSnippet?: string;
  options: MisconceptionCheck['options'];
  correctOptionId: string;
  explanation: string;
  contentVersion: string;
} {
  if (variantId !== 'v1' && check.variants) {
    const found: MisconceptionCheckVariant | undefined = check.variants.find(
      (v) => v.variantId === variantId,
    );
    if (found) {
      return {
        variantId: found.variantId,
        question: found.question,
        codeSnippet: found.codeSnippet,
        options: found.options,
        correctOptionId: found.correctOptionId,
        explanation: found.explanation,
        contentVersion: check.contentVersion ?? '0.1.0',
      };
    }
  }
  return {
    variantId: 'v1',
    question: check.question,
    codeSnippet: check.codeSnippet,
    options: check.options,
    correctOptionId: check.correctOptionId,
    explanation: check.explanation,
    contentVersion: check.contentVersion ?? '0.1.0',
  };
}

export function getResolvedPredictionVariant(
  challenge: LessonPack['predictionChallenge'],
  variantId = 'v1',
): {
  variantId: string;
  title: string;
  prompt: string;
  code: string;
  options: LessonPack['predictionChallenge']['options'];
  correctOptionId: string;
  actualOutput: string;
  explanation: string;
} {
  if (variantId !== 'v1' && challenge.variants) {
    const found: PredictionChallengeVariant | undefined = challenge.variants.find(
      (v) => v.variantId === variantId,
    );
    if (found) {
      return {
        variantId: found.variantId,
        title: found.title ?? challenge.title,
        prompt: found.prompt,
        code: found.code,
        options: found.options,
        correctOptionId: found.correctOptionId,
        actualOutput: found.actualOutput,
        explanation: found.explanation,
      };
    }
  }
  return {
    variantId: 'v1',
    title: challenge.title,
    prompt: challenge.prompt,
    code: challenge.code,
    options: challenge.options,
    correctOptionId: challenge.correctOptionId,
    actualOutput: challenge.actualOutput,
    explanation: challenge.explanation,
  };
}

export function getResolvedMechanismVariant(
  item: MechanismCheckItem,
  baseCodeSnippet: string | undefined,
  variantId = 'v1',
): {
  variantId: string;
  codeSnippet?: string;
  prompt: string;
  options: MechanismCheckItem['options'];
  correctOptionId: string;
  explanation: string;
} {
  if (variantId !== 'v1' && item.variants) {
    const found: MechanismCheckVariant | undefined = item.variants.find(
      (v) => v.variantId === variantId,
    );
    if (found) {
      return {
        variantId: found.variantId,
        codeSnippet: found.codeSnippet ?? baseCodeSnippet,
        prompt: found.prompt,
        options: found.options,
        correctOptionId: found.correctOptionId,
        explanation: found.explanation,
      };
    }
  }
  return {
    variantId: 'v1',
    codeSnippet: baseCodeSnippet,
    prompt: item.prompt,
    options: item.options,
    correctOptionId: item.correctOptionId,
    explanation: item.explanation,
  };
}

interface ChapterBlockStub {
  id: string;
  type: InstructionalBlock['type'];
  objectiveIds: string[];
}

function collectStubObjectiveIds(block: InstructionalBlock, lesson: LessonPack): string[] {
  switch (block.type) {
    case 'objective_card':
      return block.objectivesRef;
    case 'prediction_commit':
      return lesson.predictionChallenge.objectiveIds;
    case 'mechanism_stepper':
    case 'editable_experiment':
      return block.objectiveIds;
    case 'guided_scaffold':
      return (
        lesson.guidedPractice.find((g) => g.id === block.practiceId)?.objectiveIds ?? []
      );
    case 'independent_lab':
      return (
        lesson.independentExercise.find((l) => l.id === block.labId)?.objectiveIds ?? []
      );
    case 'retrieval_prompt':
      return [block.objectiveId];
    case 'misconception_check': {
      const checkIdSet = new Set(block.checkIds);
      return lesson.misconceptionChecks
        .filter((c) => checkIdSet.has(c.id))
        .map((c) => c.objectiveId);
    }
    case 'transfer_problem':
      return (
        lesson.independentExercise.find((l) => l.id === lesson.transferChallenge.linkedLabId)
          ?.objectiveIds ?? []
      );
    case 'mission_hook':
    case 'worked_example':
    case 'quick_reference':
      return [];
  }
}

function buildBlockStubs(lesson: LessonPack): ChapterBlockStub[] {
  if (Array.isArray(lesson.blocks) && lesson.blocks.length > 0) {
    return lesson.blocks.map((block) => ({
      id: block.id,
      type: block.type,
      objectiveIds: collectStubObjectiveIds(block, lesson),
    }));
  }

  const stubs: ChapterBlockStub[] = [
    {
      id: `${lesson.lessonId}-BLK-HOOK`,
      type: 'mission_hook',
      objectiveIds: [],
    },
    {
      id: `${lesson.lessonId}-BLK-OBJ`,
      type: 'objective_card',
      objectiveIds: lesson.objectives.map((o) => o.id),
    },
    {
      id: `${lesson.lessonId}-BLK-PRED`,
      type: 'prediction_commit',
      objectiveIds: lesson.predictionChallenge.objectiveIds,
    },
  ];

  for (const vis of lesson.visualBlocks) {
    stubs.push({
      id: vis.id,
      type: 'mechanism_stepper',
      objectiveIds: vis.objectiveIds,
    });
  }

  stubs.push({
    id: lesson.workedExample.id,
    type: 'worked_example',
    objectiveIds: [],
  });

  for (const gp of lesson.guidedPractice) {
    stubs.push({
      id: gp.id,
      type: 'guided_scaffold',
      objectiveIds: gp.objectiveIds,
    });
  }

  for (const lab of lesson.independentExercise) {
    stubs.push({
      id: `${lesson.lessonId}-BLK-${lab.id}`,
      type: 'independent_lab',
      objectiveIds: lab.objectiveIds,
    });
  }

  stubs.push({
    id: `${lesson.lessonId}-BLK-QUIZ`,
    type: 'misconception_check',
    objectiveIds: lesson.misconceptionChecks.map((c) => c.objectiveId),
  });

  for (const uc of lesson.understandingChecks ?? []) {
    stubs.push({
      id: uc.id,
      type: 'retrieval_prompt',
      objectiveIds: [uc.objectiveId],
    });
  }

  stubs.push({
    id: lesson.transferChallenge.id,
    type: 'transfer_problem',
    objectiveIds:
      lesson.independentExercise.find((l) => l.id === lesson.transferChallenge.linkedLabId)
        ?.objectiveIds ?? [],
  });

  stubs.push({
    id: `${lesson.lessonId}-BLK-REF`,
    type: 'quick_reference',
    objectiveIds: lesson.objectives.map((o) => o.id),
  });

  return stubs;
}

/**
 * Returns explicit lesson chapters when present, or synthesizes a clean
 * fallback chapter sequence grouping existing blocks so any future module
 * renders cleanly without Lesson-01-specific assumptions.
 */
export function resolveLessonChapters(lesson: LessonPack): LessonChapter[] {
  if (Array.isArray(lesson.chapters) && lesson.chapters.length > 0) {
    return lesson.chapters;
  }

  const stubs = buildBlockStubs(lesson);
  const transferLabId = lesson.transferChallenge.linkedLabId;
  const transferLabBlockIds = new Set(
    lesson.blocks
      ? lesson.blocks
          .filter((b) => b.type === 'independent_lab' && b.labId === transferLabId)
          .map((b) => b.id)
      : [`${lesson.lessonId}-BLK-${transferLabId}`],
  );

  const groups: Array<{
    id: string;
    title: string;
    shortLabel: string;
    summary: string;
    blocks: ChapterBlockStub[];
  }> = [
    {
      id: `${lesson.lessonId}-ch1-orientation`,
      title: 'Orientation & Prediction',
      shortLabel: 'Orientation',
      summary: lesson.subtitle,
      blocks: stubs.filter(
        (b) =>
          b.type === 'mission_hook' ||
          b.type === 'objective_card' ||
          b.type === 'prediction_commit',
      ),
    },
    {
      id: `${lesson.lessonId}-ch2-mechanisms`,
      title: 'Core Mechanisms & Worked Walkthrough',
      shortLabel: 'Mechanisms',
      summary: 'Explore the interactive visual instruments, sandbox presets, and worked example.',
      blocks: stubs.filter(
        (b) =>
          b.type === 'mechanism_stepper' ||
          b.type === 'editable_experiment' ||
          b.type === 'worked_example',
      ),
    },
    {
      id: `${lesson.lessonId}-ch3-practice`,
      title: 'Guided & Independent Practice',
      shortLabel: 'Practice',
      summary: 'Apply the concepts through progressively faded scaffolds and deterministic labs.',
      blocks: stubs.filter(
        (b) =>
          b.type === 'guided_scaffold' ||
          (b.type === 'independent_lab' && !transferLabBlockIds.has(b.id)),
      ),
    },
    {
      id: `${lesson.lessonId}-ch4-debrief`,
      title: 'Transfer, Verification & Debrief',
      shortLabel: 'Debrief',
      summary: 'Complete the transfer challenge, diagnostic checks, understanding trace, and quick reference.',
      blocks: stubs.filter(
        (b) =>
          b.type === 'transfer_problem' ||
          transferLabBlockIds.has(b.id) ||
          b.type === 'misconception_check' ||
          b.type === 'retrieval_prompt' ||
          b.type === 'quick_reference',
      ),
    },
  ];

  const nonEmpty = groups.filter((g) => g.blocks.length > 0);
  const totalStubCount = Math.max(1, nonEmpty.reduce((acc, g) => acc + g.blocks.length, 0));
  const allObjectiveIds = lesson.objectives.map((o) => o.id);

  return nonEmpty.map((group, idx) => {
    const objSet = new Set<string>();
    for (const b of group.blocks) {
      for (const objId of b.objectiveIds) {
        objSet.add(objId);
      }
    }
    const objectiveIds = objSet.size > 0 ? Array.from(objSet) : allObjectiveIds;
    const proportionalMinutes = Math.max(
      1,
      Math.round((lesson.estimateMinutes * group.blocks.length) / totalStubCount),
    );

    return {
      id: group.id,
      number: idx + 1,
      title: group.title,
      shortLabel: group.shortLabel,
      summary: group.summary,
      estimatedMinutes: proportionalMinutes,
      objectiveIds,
      blockIds: group.blocks.map((b) => b.id),
    };
  });
}
