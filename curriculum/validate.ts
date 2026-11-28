import {
  CurriculumCatalogSchema,
  DiagnosticPackSchema,
  LessonPackSchema,
  type CurriculumCatalog,
  type DiagnosticPack,
  type LessonPack,
} from './schemas/lesson.schema';

export interface CurriculumValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates the curriculum catalog, published lesson packs, and diagnostic packs
 * for schema conformance, globally unique IDs, valid cross-references, and test coverage.
 */
export function validateCurriculum(
  rawCatalog: unknown,
  rawLessons: unknown[],
  rawDiagnostics: unknown[],
): CurriculumValidationResult {
  const errors: string[] = [];

  const catalogResult = CurriculumCatalogSchema.safeParse(rawCatalog);
  if (!catalogResult.success) {
    for (const issue of catalogResult.error.issues) {
      errors.push(`Catalog schema error at ${issue.path.join('.')}: ${issue.message}`);
    }
    return { valid: false, errors };
  }

  const catalog: CurriculumCatalog = catalogResult.data;
  const moduleIds = new Set<string>();
  const catalogLessonIds = new Set<string>();

  for (const mod of catalog.modules) {
    if (moduleIds.has(mod.id)) {
      errors.push(`Duplicate module ID in catalog: ${mod.id}`);
    }
    moduleIds.add(mod.id);
    for (const lesson of mod.plannedLessons) {
      if (catalogLessonIds.has(lesson.lessonId)) {
        errors.push(`Duplicate planned lessonId in catalog: ${lesson.lessonId}`);
      }
      catalogLessonIds.add(lesson.lessonId);
    }
  }

  for (const mod of catalog.modules) {
    for (const prereq of mod.prerequisites) {
      if (!moduleIds.has(prereq)) {
        errors.push(`Module ${mod.id} references unknown prerequisite ${prereq}`);
      }
      if (prereq === mod.id) {
        errors.push(`Module ${mod.id} cannot list itself as a prerequisite`);
      }
    }
  }

  const seenLessonIds = new Set<string>();
  const seenObjectiveIds = new Set<string>();
  const seenLabIds = new Set<string>();
  const seenQuizIds = new Set<string>();
  const seenRecallIds = new Set<string>();

  const lessons: LessonPack[] = [];
  for (const rawLesson of rawLessons) {
    const parsed = LessonPackSchema.safeParse(rawLesson);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push(`Lesson schema error at ${issue.path.join('.')}: ${issue.message}`);
      }
      continue;
    }
    lessons.push(parsed.data);
  }

  for (const lesson of lessons) {
    if (!moduleIds.has(lesson.moduleId)) {
      errors.push(`Lesson ${lesson.lessonId} references unknown module ${lesson.moduleId}`);
    }
    if (!catalogLessonIds.has(lesson.lessonId)) {
      errors.push(`Lesson ${lesson.lessonId} is not listed in catalog.json`);
    }
    if (seenLessonIds.has(lesson.lessonId)) {
      errors.push(`Duplicate lessonId: ${lesson.lessonId}`);
    }
    seenLessonIds.add(lesson.lessonId);

    const lessonObjectiveIds = new Set<string>();
    for (const obj of lesson.objectives) {
      if (seenObjectiveIds.has(obj.id)) {
        errors.push(`Duplicate objective ID: ${obj.id}`);
      }
      seenObjectiveIds.add(obj.id);
      lessonObjectiveIds.add(obj.id);
    }

    const predOptionIds = new Set(lesson.predictionChallenge.options.map((o) => o.id));
    if (!predOptionIds.has(lesson.predictionChallenge.correctOptionId)) {
      errors.push(
        `Lesson ${lesson.lessonId} predictionChallenge.correctOptionId is not among options`,
      );
    }

    const lessonLabIds = new Set<string>();
    for (const lab of lesson.independentExercise) {
      if (seenLabIds.has(lab.id)) {
        errors.push(`Duplicate lab ID: ${lab.id}`);
      }
      seenLabIds.add(lab.id);
      lessonLabIds.add(lab.id);
      for (const objId of lab.objectiveIds) {
        if (!lessonObjectiveIds.has(objId)) {
          errors.push(`Lab ${lab.id} references unknown objective ${objId}`);
        }
      }
    }

    if (!lessonLabIds.has(lesson.transferChallenge.linkedLabId)) {
      errors.push(
        `Lesson ${lesson.lessonId} transferChallenge.linkedLabId (${lesson.transferChallenge.linkedLabId}) does not match an independent lab`,
      );
    }

    const lessonQuizIds = new Set<string>();
    for (const check of lesson.misconceptionChecks) {
      if (seenQuizIds.has(check.id)) {
        errors.push(`Duplicate misconceptionCheck ID: ${check.id}`);
      }
      seenQuizIds.add(check.id);
      lessonQuizIds.add(check.id);
      if (!lessonObjectiveIds.has(check.objectiveId)) {
        errors.push(`Misconception check ${check.id} references unknown objective ${check.objectiveId}`);
      }
      const optIds = new Set(check.options.map((o) => o.id));
      if (!optIds.has(check.correctOptionId)) {
        errors.push(`Misconception check ${check.id} correctOptionId is not in options`);
      }
    }

    const lessonRecallIds = new Set<string>();
    for (const item of lesson.recallItems) {
      if (seenRecallIds.has(item.id)) {
        errors.push(`Duplicate recall item ID: ${item.id}`);
      }
      seenRecallIds.add(item.id);
      lessonRecallIds.add(item.id);
      if (!lessonObjectiveIds.has(item.objectiveId)) {
        errors.push(`Recall item ${item.id} references unknown objective ${item.objectiveId}`);
      }
    }

    for (const mapping of lesson.assessmentMapping) {
      if (!lessonObjectiveIds.has(mapping.objectiveId)) {
        errors.push(`assessmentMapping references unknown objective ${mapping.objectiveId}`);
      }
      for (const qId of mapping.quizIds) {
        if (!lessonQuizIds.has(qId)) {
          errors.push(`assessmentMapping references unknown quizId ${qId}`);
        }
      }
      for (const lId of mapping.labIds) {
        if (!lessonLabIds.has(lId)) {
          errors.push(`assessmentMapping references unknown labId ${lId}`);
        }
      }
      for (const rId of mapping.recallIds) {
        if (!lessonRecallIds.has(rId)) {
          errors.push(`assessmentMapping references unknown recallId ${rId}`);
        }
      }
    }

    for (const ref of lesson.references) {
      if (!ref.url.startsWith('https://')) {
        errors.push(`Reference "${ref.title}" must use HTTPS URL`);
      }
    }
  }

  for (const rawDiag of rawDiagnostics) {
    const parsed = DiagnosticPackSchema.safeParse(rawDiag);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push(`Diagnostic schema error at ${issue.path.join('.')}: ${issue.message}`);
      }
      continue;
    }
    const diag: DiagnosticPack = parsed.data;
    if (!moduleIds.has(diag.moduleId)) {
      errors.push(`Diagnostic ${diag.diagnosticId} references unknown module ${diag.moduleId}`);
    }
    if (seenLabIds.has(diag.debugLab.id)) {
      errors.push(`Duplicate lab ID in diagnostic: ${diag.debugLab.id}`);
    }
    seenLabIds.add(diag.debugLab.id);
    for (const q of diag.questions) {
      const optIds = new Set(q.options.map((o) => o.id));
      if (!optIds.has(q.correctOptionId)) {
        errors.push(`Diagnostic question ${q.id} correctOptionId is not in options`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
