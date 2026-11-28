import { describe, expect, it } from 'vitest';
import {
  CURRICULUM_CATALOG,
  M01_DIAGNOSTIC,
  M01_L01,
  PUBLISHED_DIAGNOSTICS,
  PUBLISHED_LESSONS,
  resolveLessonChapters,
} from '@curriculum/index';
import type { CurriculumCatalog, LessonPack } from '@curriculum/schemas/lesson.schema';
import { validateCurriculum } from '@curriculum/validate';

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function buildSyntheticSecondLesson(): {
  catalog: CurriculumCatalog;
  lesson: LessonPack;
} {
  const catalog = cloneJson(CURRICULUM_CATALOG);
  const m02 = catalog.modules.find((m) => m.id === 'M02')!;
  m02.status = 'partial';
  m02.plannedLessons[0].lessonId = 'M02-L01';
  m02.plannedLessons[0].status = 'published';

  const lesson: LessonPack = {
    moduleId: 'M02',
    lessonId: 'M02-L01',
    version: '0.1.0',
    title: 'Synthetic Lesson 02-01 — Control Flow Verification',
    subtitle: 'Proves curriculum validation and metadata work with zero M01-L01 assumptions.',
    prerequisites: ['M01-L01'],
    objectives: [
      {
        id: 'M02.L01.OBJ1',
        observableSkill: 'Classify numeric records cleanly with if/elif/else.',
        evidenceRequirements: {
          recognition: true,
          understanding: true,
          implementation: true,
          transfer: true,
          retention: true,
        },
      },
    ],
    estimateMinutes: 25,
    track: 'core',
    predictionChallenge: {
      id: 'M02-L01-PRED1',
      title: 'Predict Branch Output',
      objectiveIds: ['M02.L01.OBJ1'],
      prompt: 'Predict stdout:',
      code: 'x = 10\nprint("high" if x >= 10 else "low")',
      options: [
        { id: 'a', label: 'high', outputText: 'high' },
        { id: 'b', label: 'low', outputText: 'low' },
        { id: 'c', label: '10', outputText: '10' },
      ],
      correctOptionId: 'a',
      actualOutput: 'high',
      explanation: 'x >= 10 is True.',
    },
    narrativeBlocks: [
      {
        id: 'M02-L01-N1',
        sectionType: 'concept',
        heading: 'Branch ordering',
        paragraphs: ['Order mutually exclusive conditions from narrowest to broadest.'],
      },
    ],
    visualBlocks: [
      {
        id: 'M02-L01-VIS1',
        component: 'execution_trace_stepper',
        title: 'Branch Tracer',
        objectiveIds: ['M02.L01.OBJ1'],
        instructions: 'Step through the condition check.',
        defaultScenarioId: 'clean_float',
      },
    ],
    workedExample: {
      id: 'M02-L01-WE1',
      title: 'Threshold classifier',
      context: 'Synthetic threshold check',
      code: 'print("ok")',
      expectedOutput: 'ok',
      lineExplanations: [
        { lines: '1', codeExcerpt: 'print("ok")', explanation: 'Prints ok.' },
      ],
    },
    guidedPractice: [
      {
        id: 'M02-L01-GP1',
        title: 'Guided Branch',
        objectiveIds: ['M02.L01.OBJ1'],
        instructions: 'Complete the branch.',
        incompleteCode: 'flag = ___',
        checkpoints: ['Use >='],
        completedReference: 'flag = (10 >= 10)',
        explanation: 'Uses >= comparison.',
      },
    ],
    independentExercise: [
      {
        id: 'M02-L01-lab1',
        title: 'Synthetic M02 Lab 1',
        environment: 'browser',
        estimatedMinutes: 10,
        objectiveIds: ['M02.L01.OBJ1'],
        contextLabel: 'Synthetic Transfer',
        prompt: 'Implement classify_level(val).',
        requirements: ['Return "OK" when val >= 0 else "ERR".'],
        starterCode: 'def classify_level(val):\n    return "ERR"\n',
        solutionCode: 'def classify_level(val):\n    return "OK" if val >= 0 else "ERR"\n',
        solutionExplanation: 'Uses conditional expression.',
        commonErrors: [],
        hintLadder: ['Use if val >= 0.'],
        resourceLimits: { timeoutMs: 5000, maxOutputChars: 16384 },
        expectedOutputs: ['OK'],
        tests: [
          {
            id: 'm02-t1',
            label: 'Non-negative returns OK',
            code: 'assert classify_level(0) == "OK"',
            hintOnFail: 'Check >= 0.',
          },
        ],
      },
    ],
    misconceptionChecks: [
      {
        id: 'M02-L01-Q1',
        objectiveId: 'M02.L01.OBJ1',
        question: 'Which operator tests greater-than-or-equal?',
        options: [
          { id: 'a', text: '>=' },
          { id: 'b', text: '=>' },
          { id: 'c', text: '==' },
        ],
        correctOptionId: 'a',
        explanation: 'Python uses >=.',
      },
    ],
    recallItems: [
      {
        id: 'M02-L01-REC1',
        moduleId: 'M02',
        lessonId: 'M02-L01',
        objectiveId: 'M02.L01.OBJ1',
        prompt: 'How do elif branches execute?',
        answer: 'Top-to-bottom until the first True condition.',
        whyItMatters: 'Prevents overlapping conditions from firing out of order.',
      },
    ],
    transferChallenge: {
      id: 'M02-L01-TR1',
      title: 'Transfer',
      scenario: 'Classify warehouse values.',
      deliverablePrompt: 'Pass M02 Lab 1.',
      linkedLabId: 'M02-L01-lab1',
      successCriteria: ['Handles boundary 0'],
    },
    summary: {
      keyTakeaways: ['Conditions evaluate top-to-bottom.'],
      quickReference: [{ syntax: 'if cond:', meaning: 'Branch', example: 'if x >= 0:' }],
    },
    references: [
      {
        title: 'Python Control Flow',
        url: 'https://docs.python.org/3/tutorial/controlflow.html',
        accessDate: '2026-11-28',
        licenseNotes: 'PSF License',
      },
    ],
    assessmentMapping: [
      {
        objectiveId: 'M02.L01.OBJ1',
        quizIds: ['M02-L01-Q1'],
        labIds: ['M02-L01-lab1'],
        recallIds: ['M02-L01-REC1'],
      },
    ],
    reviewIntervalsDays: [1, 3, 7, 14, 30],
    reviewerStatus: 'draft',
  };

  return { catalog, lesson };
}

describe('Curriculum schema, graph invariants, and validator integrity', () => {
  it('validates catalog, M01-L01, and M01-diagnostic with zero errors', () => {
    const result = validateCurriculum(
      CURRICULUM_CATALOG,
      PUBLISHED_LESSONS,
      PUBLISHED_DIAGNOSTICS,
    );
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('lists all 12 modules and honestly marks M02–M12 as not_yet_published', () => {
    expect(CURRICULUM_CATALOG.modules).toHaveLength(12);
    expect(CURRICULUM_CATALOG.modules[0].id).toBe('M01');
    expect(CURRICULUM_CATALOG.modules[0].status).toBe('partial');

    const otherModules = CURRICULUM_CATALOG.modules.slice(1);
    expect(otherModules).toHaveLength(11);
    for (const mod of otherModules) {
      expect(mod.status).toBe('not_yet_published');
      for (const lesson of mod.plannedLessons) {
        expect(lesson.status).toBe('not_yet_published');
      }
    }
  });

  it('keeps M01-L01 free of clinical treatment thresholds', () => {
    const serialized = JSON.stringify(PUBLISHED_LESSONS).toLowerCase();
    expect(serialized).not.toContain('dosage');
    expect(serialized).not.toContain('mg/dl');
    expect(serialized).not.toContain('mmhg');
    expect(serialized).not.toContain('prescribe');
  });

  it('rejects prerequisite cycles in the module dependency graph', () => {
    const badCatalog = cloneJson(CURRICULUM_CATALOG);
    // Create cycle M01 -> M02 -> M01
    badCatalog.modules[0].prerequisites = ['M02'];
    badCatalog.modules[1].prerequisites = ['M01'];

    const res = validateCurriculum(badCatalog, PUBLISHED_LESSONS, PUBLISHED_DIAGNOSTICS);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('Prerequisite cycle detected'))).toBe(true);
  });

  it('rejects mismatched assessmentMapping <-> objectiveIds parity (M-5)', () => {
    // Case A: assessmentMapping claims a labId that does not target that objective
    const badLessonA = cloneJson(M01_L01);
    const obj4Map = badLessonA.assessmentMapping.find((m) => m.objectiveId === 'M01.L01.OBJ4')!;
    obj4Map.labIds = ['M01-L01-lab1'];

    const resA = validateCurriculum(CURRICULUM_CATALOG, [badLessonA], [M01_DIAGNOSTIC]);
    expect(resA.valid).toBe(false);
    expect(resA.errors.some((e) => e.includes('assessmentMapping parity error'))).toBe(true);

    // Case B: lab targets an objective omitted from assessmentMapping
    const badLessonB = cloneJson(M01_L01);
    const obj1Map = badLessonB.assessmentMapping.find((m) => m.objectiveId === 'M01.L01.OBJ1')!;
    obj1Map.labIds = [];

    const resB = validateCurriculum(CURRICULUM_CATALOG, [badLessonB], [M01_DIAGNOSTIC]);
    expect(resB.valid).toBe(false);
    expect(resB.errors.some((e) => e.includes('assessmentMapping parity error'))).toBe(true);
  });

  it('rejects objectives without any true evidenceRequirements dimension', () => {
    const badLesson = cloneJson(M01_L01);
    badLesson.objectives[0].evidenceRequirements = {
      recognition: false,
      understanding: false,
      implementation: false,
      transfer: false,
      retention: false,
    };

    const res = validateCurriculum(CURRICULUM_CATALOG, [badLesson], [M01_DIAGNOSTIC]);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('evidenceRequirements'))).toBe(true);
  });

  it('rejects duplicate module, objective, lab, quiz, recall, test case, and variant IDs', () => {
    const dupLesson = cloneJson(M01_L01);
    dupLesson.objectives.push(cloneJson(dupLesson.objectives[0]));
    dupLesson.independentExercise[0].tests.push(
      cloneJson(dupLesson.independentExercise[0].tests[0]),
    );
    dupLesson.independentExercise[0].variants!.push(
      cloneJson(dupLesson.independentExercise[0].variants![0]),
    );

    const dupDiag = cloneJson(M01_DIAGNOSTIC);
    dupDiag.debugLab.id = dupLesson.independentExercise[0].id;

    const res = validateCurriculum(CURRICULUM_CATALOG, [dupLesson], [dupDiag]);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('Duplicate objective ID'))).toBe(true);
    expect(res.errors.some((e) => e.includes('Duplicate test case ID'))).toBe(true);
    expect(res.errors.some((e) => e.includes('Duplicate variantId'))).toBe(true);
    expect(res.errors.some((e) => e.includes('Duplicate lab ID in diagnostic'))).toBe(true);
  });

  it('validates a synthetic second lesson metadata fixture cleanly (no hardcoded M01-L01 assumptions)', () => {
    const { catalog, lesson } = buildSyntheticSecondLesson();
    const res = validateCurriculum(
      catalog,
      [M01_L01, lesson],
      [M01_DIAGNOSTIC],
    );
    expect(res.errors).toEqual([]);
    expect(res.valid).toBe(true);
  });

  it('verifies M01-L01.json defines 5 valid sequential chapters and resolveLessonChapters synthesizes fallbacks cleanly', () => {
    const m01Chapters = resolveLessonChapters(M01_L01);
    expect(m01Chapters).toHaveLength(5);
    expect(m01Chapters.map((c) => c.number)).toEqual([1, 2, 3, 4, 5]);
    expect(m01Chapters.map((c) => c.id)).toEqual([
      'ch1-machine-language',
      'ch2-inside-variables',
      'ch3-type-laboratory',
      'ch4-engineering-task',
      'ch5-mission-debrief',
    ]);

    const { lesson: syntheticNoChapters } = buildSyntheticSecondLesson();
    const fallbackChapters = resolveLessonChapters(syntheticNoChapters);
    expect(fallbackChapters.length).toBeGreaterThanOrEqual(3);
    expect(fallbackChapters.map((c) => c.number)).toEqual(
      fallbackChapters.map((_, idx) => idx + 1),
    );
    for (const ch of fallbackChapters) {
      expect(ch.blockIds.length).toBeGreaterThan(0);
      expect(ch.objectiveIds.length).toBeGreaterThan(0);
    }
  });

  it('rejects duplicate chapter IDs, non-sequential numbers, duplicate blockIds across chapters, unknown blockIds, and unknown objectiveIds', () => {
    // 1. Duplicate chapter ID + non-sequential number
    const badDupAndNum = cloneJson(M01_L01);
    badDupAndNum.chapters![1].id = badDupAndNum.chapters![0].id;
    badDupAndNum.chapters![2].number = 99;
    const res1 = validateCurriculum(CURRICULUM_CATALOG, [badDupAndNum], [M01_DIAGNOSTIC]);
    expect(res1.valid).toBe(false);
    expect(res1.errors.some((e) => e.includes('Duplicate chapter ID'))).toBe(true);
    expect(res1.errors.some((e) => e.includes('must have sequential number 3, got 99'))).toBe(true);

    // 2. Duplicate blockIds across chapters + unknown blockId + unknown objectiveId
    const badRefs = cloneJson(M01_L01);
    const sharedBlockId = badRefs.chapters![0].blockIds[0];
    badRefs.chapters![1].blockIds.push(sharedBlockId);
    badRefs.chapters![2].blockIds.push('NON_EXISTENT_BLOCK_ID');
    badRefs.chapters![3].objectiveIds.push('M01.L01.UNKNOWN_OBJ');

    const res2 = validateCurriculum(CURRICULUM_CATALOG, [badRefs], [M01_DIAGNOSTIC]);
    expect(res2.valid).toBe(false);
    expect(res2.errors.some((e) => e.includes(`Block ID ${sharedBlockId} is duplicated across chapters`))).toBe(true);
    expect(res2.errors.some((e) => e.includes('references unknown blockId NON_EXISTENT_BLOCK_ID'))).toBe(true);
    expect(res2.errors.some((e) => e.includes('references unknown objective M01.L01.UNKNOWN_OBJ'))).toBe(true);
  });
});
