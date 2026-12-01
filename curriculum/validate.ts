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

function detectPrerequisiteCycles(modules: CurriculumCatalog['modules'], errors: string[]): void {
  const prereqMap = new Map<string, string[]>();
  for (const mod of modules) {
    prereqMap.set(mod.id, mod.prerequisites);
  }

  // 0 = unvisited, 1 = visiting (on active DFS stack), 2 = visited
  const state = new Map<string, 0 | 1 | 2>();
  const reportedCycles = new Set<string>();

  const dfs = (nodeId: string, trail: string[]): void => {
    const currentState = state.get(nodeId) ?? 0;
    if (currentState === 2) return;
    if (currentState === 1) {
      const cycleStart = trail.indexOf(nodeId);
      const cycle = [...trail.slice(Math.max(0, cycleStart)), nodeId].join(' -> ');
      if (!reportedCycles.has(cycle)) {
        reportedCycles.add(cycle);
        errors.push(`Prerequisite cycle detected in module graph: ${cycle}`);
      }
      return;
    }

    state.set(nodeId, 1);
    const prereqs = prereqMap.get(nodeId) ?? [];
    for (const prereq of prereqs) {
      if (prereqMap.has(prereq)) {
        dfs(prereq, [...trail, nodeId]);
      }
    }
    state.set(nodeId, 2);
  };

  for (const mod of modules) {
    if ((state.get(mod.id) ?? 0) === 0) {
      dfs(mod.id, []);
    }
  }
}

/**
 * Validates the curriculum catalog, published lesson packs, and diagnostic packs
 * for schema conformance, globally unique IDs, prerequisite acyclicity,
 * bidirectional assessmentMapping parity, objective evidenceRequirements, and HTTPS references.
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

  detectPrerequisiteCycles(catalog.modules, errors);

  const seenLessonIds = new Set<string>();
  const seenObjectiveIds = new Set<string>();
  const seenLabIds = new Set<string>();
  const seenQuizIds = new Set<string>();
  const seenRecallIds = new Set<string>();
  const seenUnderstandingCheckIds = new Set<string>();
  const seenDiagnosticIds = new Set<string>();
  const seenDiagnosticQuestionIds = new Set<string>();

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

      const hasAnyRequirement = Object.values(obj.evidenceRequirements).some(Boolean);
      if (!hasAnyRequirement) {
        errors.push(
          `Objective ${obj.id} must declare at least one true dimension in evidenceRequirements`,
        );
      }
    }

    const predOptionIds = new Set(lesson.predictionChallenge.options.map((o) => o.id));
    if (!predOptionIds.has(lesson.predictionChallenge.correctOptionId)) {
      errors.push(
        `Lesson ${lesson.lessonId} predictionChallenge.correctOptionId is not among options`,
      );
    }
    if (lesson.predictionChallenge.variants) {
      const seenPredVariants = new Set<string>(['v1']);
      for (const variant of lesson.predictionChallenge.variants) {
        if (seenPredVariants.has(variant.variantId)) {
          errors.push(
            `Duplicate variantId "${variant.variantId}" in predictionChallenge ${lesson.predictionChallenge.id}`,
          );
        }
        seenPredVariants.add(variant.variantId);
        const varOptIds = new Set(variant.options.map((o) => o.id));
        if (!varOptIds.has(variant.correctOptionId)) {
          errors.push(
            `predictionChallenge ${lesson.predictionChallenge.id} variant ${variant.variantId} correctOptionId is not among options`,
          );
        }
      }
    }

    const labById = new Map<string, LessonPack['independentExercise'][number]>();
    for (const lab of lesson.independentExercise) {
      if (seenLabIds.has(lab.id)) {
        errors.push(`Duplicate lab ID: ${lab.id}`);
      }
      seenLabIds.add(lab.id);
      labById.set(lab.id, lab);

      for (const objId of lab.objectiveIds) {
        if (!lessonObjectiveIds.has(objId)) {
          errors.push(`Lab ${lab.id} references unknown objective ${objId}`);
        }
      }

      const seenTestIds = new Set<string>();
      for (const tc of lab.tests) {
        if (seenTestIds.has(tc.id)) {
          errors.push(`Duplicate test case ID ${tc.id} in lab ${lab.id}`);
        }
        seenTestIds.add(tc.id);
      }

      const seenTrialIds = new Set<string>();
      for (const trial of lab.inputTrials ?? []) {
        if (seenTrialIds.has(trial.id)) {
          errors.push(`Duplicate inputTrial ID ${trial.id} in lab ${lab.id}`);
        }
        seenTrialIds.add(trial.id);
      }
      if (lab.trialGenerator) {
        const { baseMin, baseMax, deltaMin, deltaMax } = lab.trialGenerator.params;
        if (baseMax <= baseMin) {
          errors.push(`Lab ${lab.id} trialGenerator requires baseMax > baseMin`);
        }
        if (deltaMax < deltaMin) {
          errors.push(`Lab ${lab.id} trialGenerator requires deltaMax >= deltaMin`);
        }
      }

      if (lab.variants) {
        const seenVariantIds = new Set<string>(['v1']);
        for (const variant of lab.variants) {
          if (seenVariantIds.has(variant.variantId)) {
            errors.push(`Duplicate variantId "${variant.variantId}" in lab ${lab.id}`);
          }
          seenVariantIds.add(variant.variantId);
          const seenVariantTestIds = new Set<string>();
          for (const tc of variant.tests) {
            if (seenVariantTestIds.has(tc.id)) {
              errors.push(
                `Duplicate test case ID ${tc.id} in lab ${lab.id} variant ${variant.variantId}`,
              );
            }
            seenVariantTestIds.add(tc.id);
          }
          const seenVariantTrialIds = new Set<string>();
          for (const trial of variant.inputTrials ?? []) {
            if (seenVariantTrialIds.has(trial.id)) {
              errors.push(
                `Duplicate inputTrial ID ${trial.id} in lab ${lab.id} variant ${variant.variantId}`,
              );
            }
            seenVariantTrialIds.add(trial.id);
          }
          if (variant.trialGenerator) {
            const { baseMin, baseMax, deltaMin, deltaMax } = variant.trialGenerator.params;
            if (baseMax <= baseMin) {
              errors.push(
                `Lab ${lab.id} variant ${variant.variantId} trialGenerator requires baseMax > baseMin`,
              );
            }
            if (deltaMax < deltaMin) {
              errors.push(
                `Lab ${lab.id} variant ${variant.variantId} trialGenerator requires deltaMax >= deltaMin`,
              );
            }
          }
        }
      }
    }

    if (!labById.has(lesson.transferChallenge.linkedLabId)) {
      errors.push(
        `Lesson ${lesson.lessonId} transferChallenge.linkedLabId (${lesson.transferChallenge.linkedLabId}) does not match an independent lab`,
      );
    }

    const quizById = new Map<string, LessonPack['misconceptionChecks'][number]>();
    for (const check of lesson.misconceptionChecks) {
      if (seenQuizIds.has(check.id)) {
        errors.push(`Duplicate misconceptionCheck ID: ${check.id}`);
      }
      seenQuizIds.add(check.id);
      quizById.set(check.id, check);

      if (!lessonObjectiveIds.has(check.objectiveId)) {
        errors.push(`Misconception check ${check.id} references unknown objective ${check.objectiveId}`);
      }
      const optIds = new Set(check.options.map((o) => o.id));
      if (!optIds.has(check.correctOptionId)) {
        errors.push(`Misconception check ${check.id} correctOptionId is not in options`);
      }

      if (check.variants) {
        const seenVariantIds = new Set<string>(['v1']);
        for (const variant of check.variants) {
          if (seenVariantIds.has(variant.variantId)) {
            errors.push(`Duplicate variantId "${variant.variantId}" in misconceptionCheck ${check.id}`);
          }
          seenVariantIds.add(variant.variantId);
          const variantOptIds = new Set(variant.options.map((o) => o.id));
          if (!variantOptIds.has(variant.correctOptionId)) {
            errors.push(
              `Misconception check ${check.id} variant ${variant.variantId} correctOptionId is not in options`,
            );
          }
        }
      }
    }

    // B-3: Check for excessive authored correct-answer position concentration in question sets >= 4 items
    const correctIndexCounts = new Map<number, number>();
    let totalQuizItems = 0;
    const recordAnswerPos = (
      itemLabel: string,
      options: Array<{ id: string }>,
      correctId: string,
    ) => {
      const idx = options.findIndex((o) => o.id === correctId);
      if (idx === -1) return;
      totalQuizItems += 1;
      correctIndexCounts.set(idx, (correctIndexCounts.get(idx) ?? 0) + 1);
      if (options.length < 3) {
        errors.push(`${itemLabel} must define at least 3 answer options`);
      }
    };
    for (const check of lesson.misconceptionChecks) {
      recordAnswerPos(check.id, check.options, check.correctOptionId);
      for (const variant of check.variants ?? []) {
        recordAnswerPos(`${check.id}:${variant.variantId}`, variant.options, variant.correctOptionId);
      }
    }
    if (totalQuizItems >= 4) {
      for (const [posIdx, count] of correctIndexCounts.entries()) {
        const share = count / totalQuizItems;
        if (share > 0.6) {
          errors.push(
            `Lesson ${lesson.lessonId} answer-position concentration too high: option index ${posIdx} holds ${count}/${totalQuizItems} (${Math.round(share * 100)}%, max 60%) correct answers.`,
          );
        }
      }
    }

    const recallById = new Map<string, LessonPack['recallItems'][number]>();
    for (const item of lesson.recallItems) {
      if (seenRecallIds.has(item.id)) {
        errors.push(`Duplicate recall item ID: ${item.id}`);
      }
      seenRecallIds.add(item.id);
      recallById.set(item.id, item);

      if (!lessonObjectiveIds.has(item.objectiveId)) {
        errors.push(`Recall item ${item.id} references unknown objective ${item.objectiveId}`);
      }
    }

    if (lesson.understandingChecks) {
      for (const uc of lesson.understandingChecks) {
        if (seenUnderstandingCheckIds.has(uc.id)) {
          errors.push(`Duplicate understandingCheck ID: ${uc.id}`);
        }
        seenUnderstandingCheckIds.add(uc.id);
        if (!lessonObjectiveIds.has(uc.objectiveId)) {
          errors.push(
            `Understanding check ${uc.id} references unknown objective ${uc.objectiveId}`,
          );
        }
        if (uc.mechanismCheck) {
          const mechOptIds = new Set(uc.mechanismCheck.options.map((o) => o.id));
          if (!mechOptIds.has(uc.mechanismCheck.correctOptionId)) {
            errors.push(
              `Understanding check ${uc.id} mechanismCheck.correctOptionId is not in options`,
            );
          }
          if (uc.mechanismCheck.variants) {
            const seenMechVars = new Set<string>(['v1']);
            for (const mv of uc.mechanismCheck.variants) {
              if (seenMechVars.has(mv.variantId)) {
                errors.push(
                  `Duplicate variantId "${mv.variantId}" in understandingCheck ${uc.id} mechanismCheck`,
                );
              }
              seenMechVars.add(mv.variantId);
              const mvOpts = new Set(mv.options.map((o) => o.id));
              if (!mvOpts.has(mv.correctOptionId)) {
                errors.push(
                  `Understanding check ${uc.id} mechanismCheck variant ${mv.variantId} correctOptionId is not in options`,
                );
              }
            }
          }
        }
      }
    }

    const narrativeBlockIdSet = new Set<string>();
    for (const nb of lesson.narrativeBlocks) {
      if (narrativeBlockIdSet.has(nb.id)) {
        errors.push(`Duplicate narrativeBlock ID ${nb.id} in lesson ${lesson.lessonId}`);
      }
      narrativeBlockIdSet.add(nb.id);
    }

    const seenBlockIds = new Set<string>();
    if (lesson.blocks) {
      const guidedPracticeIds = new Set(lesson.guidedPractice.map((g) => g.id));

      for (const block of lesson.blocks) {
        if (seenBlockIds.has(block.id)) {
          errors.push(`Duplicate block ID ${block.id} in lesson ${lesson.lessonId}`);
        }
        seenBlockIds.add(block.id);

        switch (block.type) {
          case 'objective_card':
            for (const objId of block.objectivesRef) {
              if (!lessonObjectiveIds.has(objId)) {
                errors.push(
                  `Block ${block.id} (objective_card) references unknown objective ${objId}`,
                );
              }
            }
            break;
          case 'prediction_commit':
            if (block.challengeId !== lesson.predictionChallenge.id) {
              errors.push(
                `Block ${block.id} (prediction_commit) references unknown challengeId ${block.challengeId}`,
              );
            }
            break;
          case 'mechanism_stepper':
            for (const objId of block.objectiveIds) {
              if (!lessonObjectiveIds.has(objId)) {
                errors.push(
                  `Block ${block.id} (mechanism_stepper) references unknown objective ${objId}`,
                );
              }
            }
            if (block.narrativeBlockIds) {
              for (const nbId of block.narrativeBlockIds) {
                if (!narrativeBlockIdSet.has(nbId)) {
                  errors.push(
                    `Block ${block.id} (mechanism_stepper) references unknown narrativeBlockId ${nbId}`,
                  );
                }
              }
            }
            break;
          case 'editable_experiment': {
            for (const objId of block.objectiveIds) {
              if (!lessonObjectiveIds.has(objId)) {
                errors.push(
                  `Block ${block.id} (editable_experiment) references unknown objective ${objId}`,
                );
              }
            }
            const seenPresetIds = new Set<string>();
            for (const preset of block.presets) {
              if (seenPresetIds.has(preset.id)) {
                errors.push(
                  `Block ${block.id} (editable_experiment) has duplicate preset ID ${preset.id}`,
                );
              }
              seenPresetIds.add(preset.id);
            }
            if (block.narrativeBlockIds) {
              for (const nbId of block.narrativeBlockIds) {
                if (!narrativeBlockIdSet.has(nbId)) {
                  errors.push(
                    `Block ${block.id} (editable_experiment) references unknown narrativeBlockId ${nbId}`,
                  );
                }
              }
            }
            break;
          }
          case 'worked_example':
            if (block.exampleId !== lesson.workedExample.id) {
              errors.push(
                `Block ${block.id} (worked_example) references unknown exampleId ${block.exampleId}`,
              );
            }
            break;
          case 'guided_scaffold':
            if (!guidedPracticeIds.has(block.practiceId)) {
              errors.push(
                `Block ${block.id} (guided_scaffold) references unknown practiceId ${block.practiceId}`,
              );
            }
            break;
          case 'independent_lab':
            if (!labById.has(block.labId)) {
              errors.push(
                `Block ${block.id} (independent_lab) references unknown labId ${block.labId}`,
              );
            }
            break;
          case 'misconception_check':
            for (const checkId of block.checkIds) {
              if (!quizById.has(checkId)) {
                errors.push(
                  `Block ${block.id} (misconception_check) references unknown checkId ${checkId}`,
                );
              }
            }
            break;
          case 'transfer_problem':
            if (block.transferId !== lesson.transferChallenge.id) {
              errors.push(
                `Block ${block.id} (transfer_problem) references unknown transferId ${block.transferId}`,
              );
            }
            break;
          case 'retrieval_prompt':
            if (!lessonObjectiveIds.has(block.objectiveId)) {
              errors.push(
                `Block ${block.id} (retrieval_prompt) references unknown objective ${block.objectiveId}`,
              );
            }
            if (block.mechanismCheck) {
              const mechOptIds = new Set(block.mechanismCheck.options.map((o) => o.id));
              if (!mechOptIds.has(block.mechanismCheck.correctOptionId)) {
                errors.push(
                  `Block ${block.id} mechanismCheck.correctOptionId is not in options`,
                );
              }
              if (block.mechanismCheck.variants) {
                const seenMechVars = new Set<string>(['v1']);
                for (const mv of block.mechanismCheck.variants) {
                  if (seenMechVars.has(mv.variantId)) {
                    errors.push(
                      `Duplicate variantId "${mv.variantId}" in block ${block.id} mechanismCheck`,
                    );
                  }
                  seenMechVars.add(mv.variantId);
                  const mvOpts = new Set(mv.options.map((o) => o.id));
                  if (!mvOpts.has(mv.correctOptionId)) {
                    errors.push(
                      `Block ${block.id} mechanismCheck variant ${mv.variantId} correctOptionId is not in options`,
                    );
                  }
                }
              }
            }
            break;
          case 'mission_hook':
            if (block.narrativeBlockIds) {
              for (const nbId of block.narrativeBlockIds) {
                if (!narrativeBlockIdSet.has(nbId)) {
                  errors.push(
                    `Block ${block.id} (mission_hook) references unknown narrativeBlockId ${nbId}`,
                  );
                }
              }
            }
            break;
          case 'quick_reference':
            break;
        }
      }
    }

    if (lesson.chapters) {
      if (!lesson.blocks || lesson.blocks.length === 0) {
        errors.push(
          `Lesson ${lesson.lessonId} defines chapters[] without lesson.blocks[]`,
        );
      }

      const seenChapterIds = new Set<string>();
      const claimedBlockIds = new Set<string>();

      lesson.chapters.forEach((chapter, idx) => {
        if (seenChapterIds.has(chapter.id)) {
          errors.push(`Duplicate chapter ID ${chapter.id} in lesson ${lesson.lessonId}`);
        }
        seenChapterIds.add(chapter.id);

        if (chapter.number !== idx + 1) {
          errors.push(
            `Chapter ${chapter.id} in lesson ${lesson.lessonId} must have sequential number ${idx + 1}, got ${chapter.number}`,
          );
        }

        for (const objId of chapter.objectiveIds) {
          if (!lessonObjectiveIds.has(objId)) {
            errors.push(
              `Chapter ${chapter.id} in lesson ${lesson.lessonId} references unknown objective ${objId}`,
            );
          }
        }

        for (const blockId of chapter.blockIds) {
          if (lesson.blocks && !seenBlockIds.has(blockId)) {
            errors.push(
              `Chapter ${chapter.id} in lesson ${lesson.lessonId} references unknown blockId ${blockId}`,
            );
          }
          if (claimedBlockIds.has(blockId)) {
            errors.push(
              `Block ID ${blockId} is duplicated across chapters in lesson ${lesson.lessonId}`,
            );
          }
          claimedBlockIds.add(blockId);
        }
      });
    }

    // Bidirectional parity between assessmentMapping and labs/quizzes/recall items (M-5)
    const mappingByObjective = new Map<string, LessonPack['assessmentMapping'][number]>();
    for (const mapping of lesson.assessmentMapping) {
      if (!lessonObjectiveIds.has(mapping.objectiveId)) {
        errors.push(`assessmentMapping references unknown objective ${mapping.objectiveId}`);
        continue;
      }
      if (mappingByObjective.has(mapping.objectiveId)) {
        errors.push(`Duplicate assessmentMapping entry for objective ${mapping.objectiveId}`);
        continue;
      }
      mappingByObjective.set(mapping.objectiveId, mapping);

      const seenMappedQuizzes = new Set<string>();
      for (const qId of mapping.quizIds) {
        if (seenMappedQuizzes.has(qId)) {
          errors.push(`assessmentMapping for ${mapping.objectiveId} lists duplicate quizId ${qId}`);
        }
        seenMappedQuizzes.add(qId);
        const quiz = quizById.get(qId);
        if (!quiz) {
          errors.push(`assessmentMapping references unknown quizId ${qId}`);
        } else if (quiz.objectiveId !== mapping.objectiveId) {
          errors.push(
            `assessmentMapping parity error: ${mapping.objectiveId} lists quizId ${qId}, whose objectiveId is ${quiz.objectiveId}`,
          );
        }
      }

      const seenMappedLabs = new Set<string>();
      for (const lId of mapping.labIds) {
        if (seenMappedLabs.has(lId)) {
          errors.push(`assessmentMapping for ${mapping.objectiveId} lists duplicate labId ${lId}`);
        }
        seenMappedLabs.add(lId);
        const lab = labById.get(lId);
        if (!lab) {
          errors.push(`assessmentMapping references unknown labId ${lId}`);
        } else if (!lab.objectiveIds.includes(mapping.objectiveId)) {
          errors.push(
            `assessmentMapping parity error: ${mapping.objectiveId} lists labId ${lId}, but ${lId}.objectiveIds does not include ${mapping.objectiveId}`,
          );
        }
      }

      const seenMappedRecalls = new Set<string>();
      for (const rId of mapping.recallIds) {
        if (seenMappedRecalls.has(rId)) {
          errors.push(`assessmentMapping for ${mapping.objectiveId} lists duplicate recallId ${rId}`);
        }
        seenMappedRecalls.add(rId);
        const recall = recallById.get(rId);
        if (!recall) {
          errors.push(`assessmentMapping references unknown recallId ${rId}`);
        } else if (recall.objectiveId !== mapping.objectiveId) {
          errors.push(
            `assessmentMapping parity error: ${mapping.objectiveId} lists recallId ${rId}, whose objectiveId is ${recall.objectiveId}`,
          );
        }
      }
    }

    for (const objId of lessonObjectiveIds) {
      if (!mappingByObjective.has(objId)) {
        errors.push(`Lesson ${lesson.lessonId} objective ${objId} is missing an assessmentMapping entry`);
      }
    }

    for (const lab of lesson.independentExercise) {
      for (const objId of lab.objectiveIds) {
        const mapping = mappingByObjective.get(objId);
        if (mapping && !mapping.labIds.includes(lab.id)) {
          errors.push(
            `assessmentMapping parity error: lab ${lab.id} targets ${objId}, but assessmentMapping for ${objId} omits ${lab.id}`,
          );
        }
      }
    }

    for (const check of lesson.misconceptionChecks) {
      const mapping = mappingByObjective.get(check.objectiveId);
      if (mapping && !mapping.quizIds.includes(check.id)) {
        errors.push(
          `assessmentMapping parity error: quiz ${check.id} targets ${check.objectiveId}, but assessmentMapping for ${check.objectiveId} omits ${check.id}`,
        );
      }
    }

    for (const item of lesson.recallItems) {
      const mapping = mappingByObjective.get(item.objectiveId);
      if (mapping && !mapping.recallIds.includes(item.id)) {
        errors.push(
          `assessmentMapping parity error: recall ${item.id} targets ${item.objectiveId}, but assessmentMapping for ${item.objectiveId} omits ${item.id}`,
        );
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
    if (seenDiagnosticIds.has(diag.diagnosticId)) {
      errors.push(`Duplicate diagnosticId: ${diag.diagnosticId}`);
    }
    seenDiagnosticIds.add(diag.diagnosticId);

    if (!moduleIds.has(diag.moduleId)) {
      errors.push(`Diagnostic ${diag.diagnosticId} references unknown module ${diag.moduleId}`);
    }
    if (seenLabIds.has(diag.debugLab.id)) {
      errors.push(`Duplicate lab ID in diagnostic: ${diag.debugLab.id}`);
    }
    seenLabIds.add(diag.debugLab.id);

    const seenDiagTestIds = new Set<string>();
    for (const tc of diag.debugLab.tests) {
      if (seenDiagTestIds.has(tc.id)) {
        errors.push(`Duplicate test case ID ${tc.id} in diagnostic lab ${diag.debugLab.id}`);
      }
      seenDiagTestIds.add(tc.id);
    }

    for (const q of diag.questions) {
      if (seenDiagnosticQuestionIds.has(q.id)) {
        errors.push(`Duplicate diagnostic question ID: ${q.id}`);
      }
      seenDiagnosticQuestionIds.add(q.id);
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
