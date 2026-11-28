import rawCatalog from './modules/catalog.json';
import rawM01L01 from './modules/M01/M01-L01.json';
import rawM01Diag from './modules/M01/M01-diagnostic.json';
import type {
  CurriculumCatalog,
  DiagnosticPack,
  InstructionalBlock,
  LabDefinition,
  LabVariant,
  LessonPack,
  MisconceptionCheck,
  MisconceptionCheckVariant,
  ModuleCatalogEntry,
  ObjectiveSchema,
  RecallItem,
  UnderstandingCheck,
} from './schemas/lesson.schema';
import type { z } from 'zod';

export type CurriculumObjective = z.infer<typeof ObjectiveSchema>;
export type { InstructionalBlock, UnderstandingCheck };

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
