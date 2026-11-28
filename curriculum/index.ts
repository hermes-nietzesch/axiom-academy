import rawCatalog from './modules/catalog.json';
import rawM01L01 from './modules/M01/M01-L01.json';
import rawM01Diag from './modules/M01/M01-diagnostic.json';
import type {
  CurriculumCatalog,
  DiagnosticPack,
  LabDefinition,
  LessonPack,
  ModuleCatalogEntry,
  ObjectiveSchema,
  RecallItem,
} from './schemas/lesson.schema';
import type { z } from 'zod';

export type CurriculumObjective = z.infer<typeof ObjectiveSchema>;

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
