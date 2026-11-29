import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CURRICULUM_CATALOG,
  M01_DIAGNOSTIC,
  M01_L01,
  resolveLessonChapters,
} from '@curriculum/index';
import type {
  CurriculumCatalog,
  InstructionalBlock,
  LessonChapter,
  LessonPack,
} from '@curriculum/schemas/lesson.schema';
import { validateCurriculum } from '@curriculum/validate';
import { BlockRenderer } from '@/components/blocks/BlockRenderer';
import {
  BLOCK_REGISTRY,
  resolveLessonBlocks,
  type LessonPackWithBlocks,
} from '@/components/blocks/registry';
import { ProgressProvider } from '@/features/progress/ProgressContext';
import { createInitialProgressState } from '@/features/progress/schema';
import { resetStorageCacheForTesting } from '@/features/progress/storage';
import { recordObjectivePractice } from '@/features/review/scheduler';

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function buildSyntheticM02Fixture(withExplicitBlocks: boolean): {
  catalog: CurriculumCatalog;
  lesson: LessonPackWithBlocks;
} {
  const catalog = cloneJson(CURRICULUM_CATALOG);
  const m02 = catalog.modules.find((m) => m.id === 'M02')!;
  m02.status = 'partial';
  m02.plannedLessons[0].lessonId = 'M02-L01';
  m02.plannedLessons[0].title = 'Lesson 02-01 — HTTP Contracts & JSON Parsing';
  m02.plannedLessons[0].status = 'published';

  const blocks: InstructionalBlock[] = [
    {
      id: 'M02-L01-B-HOOK',
      type: 'mission_hook',
      title: 'Why Status 200 Still Breaks Your Client',
      subtitle: 'Malformed JSON and string status codes in evaluation APIs.',
      scenarioCode: 'status_text = "200"\nprint(status_text == 200)',
      expectedShockOutput: 'False',
      narrative: ['An HTTP 200 response can still contain invalid payload types.'],
      tracebackPreview: {
        code: 'int("rate_limited")',
        errorLine: "ValueError: invalid literal for int() with base 10: 'rate_limited'",
        explanation: 'Parsing non-numeric error text raises ValueError immediately.',
      },
    },
    {
      id: 'M02-L01-B-OBJ',
      type: 'objective_card',
      title: 'M02 Lesson 01 Objectives',
      objectivesRef: ['M02.L01.OBJ1', 'M02.L01.OBJ2'],
    },
    {
      id: 'M02-L01-B-PRED',
      type: 'prediction_commit',
      challengeId: 'M02-L01-PRED1',
    },
    {
      id: 'M02-L01-B-VIS1',
      type: 'mechanism_stepper',
      title: 'Binding Payload Fields',
      objectiveIds: ['M02.L01.OBJ1'],
      component: 'name_binding_stepper',
      instructions: 'Trace how response status names rebind.',
      defaultScenarioId: 'rebinding',
    },
    {
      id: 'M02-L01-B-VIS2',
      type: 'mechanism_stepper',
      title: 'Converting Status Strings',
      objectiveIds: ['M02.L01.OBJ2'],
      component: 'type_conversion_playground',
      instructions: 'Inspect string-to-int conversions safely.',
      defaultScenarioId: 'int',
    },
    {
      id: 'M02-L01-B-EXP',
      type: 'editable_experiment',
      title: 'M02 Payload Experiment',
      objectiveIds: ['M02.L01.OBJ1'],
      prompt: 'Test HTTP status type comparisons before writing the lab.',
      presets: [
        {
          id: 'status-type',
          label: '1. Status Code Type',
          code: 'print(int("200") == 200)',
          note: 'Converts header text to int before comparing.',
        },
      ],
      starterCode: 'print(int("200") == 200)\n',
    },
    {
      id: 'M02-L01-B-WE',
      type: 'worked_example',
      exampleId: 'M02-L01-WE1',
    },
    {
      id: 'M02-L01-B-GP1',
      type: 'guided_scaffold',
      practiceId: 'M02-L01-GP1',
    },
    {
      id: 'M02-L01-B-LAB1',
      type: 'independent_lab',
      labId: 'M02-L01-lab1',
    },
    {
      id: 'M02-L01-B-QUIZ',
      type: 'misconception_check',
      title: 'M02 Concept Checks',
      checkIds: ['M02-L01-Q1'],
    },
    {
      id: 'M02-L01-B-RET1',
      type: 'retrieval_prompt',
      title: 'Explain Status Header Conversion',
      objectiveId: 'M02.L01.OBJ2',
      prompt: 'Explain why "429" == 429 is False in Python.',
      codeSnippet: 'code_str = "429"\nprint(code_str == 429)',
      expectedConcepts: ['str vs int never auto-coerces on ==', 'use int(code_str)'],
      rubricHint: 'Mention Python strong typing on ==.',
    },
    {
      id: 'M02-L01-B-TRANSFER',
      type: 'transfer_problem',
      transferId: 'M02-L01-TR1',
    },
    {
      id: 'M02-L01-B-LAB2',
      type: 'independent_lab',
      labId: 'M02-L01-lab2',
    },
    {
      id: 'M02-L01-B-REF',
      type: 'quick_reference',
      title: 'M02 Quick Reference',
      nextLessonPreview: {
        lessonId: 'M02-L02',
        title: 'Retries, Timeouts & Backoff',
        teaser: 'Handle transient 429 and 503 responses safely.',
      },
    },
  ];

  const lesson: LessonPackWithBlocks = {
    moduleId: 'M02',
    lessonId: 'M02-L01',
    version: '0.1.0',
    title: 'Mission 02-01 — HTTP Contracts & Typed Payloads',
    subtitle: 'Proves BlockRenderer and computeNextAction generalize dynamically to M02.',
    prerequisites: ['M01-L01'],
    objectives: [
      {
        id: 'M02.L01.OBJ1',
        observableSkill: 'Verify HTTP status codes as integers rather than unparsed strings.',
        evidenceRequirements: {
          recognition: true,
          understanding: true,
          implementation: true,
          transfer: false,
          retention: true,
        },
      },
      {
        id: 'M02.L01.OBJ2',
        observableSkill: 'Validate parsed retry-after header values without silent coercion.',
        evidenceRequirements: {
          recognition: true,
          understanding: true,
          implementation: false,
          transfer: true,
          retention: true,
        },
      },
    ],
    estimateMinutes: 30,
    track: 'core',
    predictionChallenge: {
      id: 'M02-L01-PRED1',
      title: 'Predict Status Check Output',
      objectiveIds: ['M02.L01.OBJ1'],
      prompt: 'Predict stdout:',
      code: 'status = "200"\nprint(status == 200, int(status) == 200)',
      options: [
        { id: 'a', label: 'False True', outputText: 'False True' },
        { id: 'b', label: 'True True', outputText: 'True True' },
        { id: 'c', label: 'True False', outputText: 'True False' },
      ],
      correctOptionId: 'a',
      actualOutput: 'False True',
      explanation: 'Strings never equal integers under ==.',
    },
    narrativeBlocks: [
      {
        id: 'M02-L01-N1',
        sectionType: 'concept',
        heading: 'Typed HTTP Status Checks',
        paragraphs: ['Always convert header strings before numeric threshold checks.'],
      },
    ],
    visualBlocks: [
      {
        id: 'M02-L01-VIS-FALLBACK',
        component: 'name_binding_stepper',
        title: 'Fallback Name Stepper',
        objectiveIds: ['M02.L01.OBJ1'],
        instructions: 'Step through status binding.',
        defaultScenarioId: 'rebinding',
      },
    ],
    workedExample: {
      id: 'M02-L01-WE1',
      title: 'Parse Status Header',
      context: 'Synthetic HTTP status check',
      code: 'raw_status = "200"\ncode = int(raw_status)\nprint(code == 200)',
      expectedOutput: 'True',
      lineExplanations: [
        { lines: '1-3', codeExcerpt: 'code = int(raw_status)', explanation: 'Converts text to int.' },
      ],
    },
    guidedPractice: [
      {
        id: 'M02-L01-GP1',
        title: 'Guided Status Check',
        objectiveIds: ['M02.L01.OBJ1'],
        instructions: 'Fill in the status conversion.',
        incompleteCode: 'code = ___\nprint(code == 200)',
        checkpoints: ['Use int("200")'],
        completedReference: 'code = int("200")\nprint(code == 200)',
        explanation: 'Converts to int before comparison.',
      },
    ],
    independentExercise: [
      {
        id: 'M02-L01-lab1',
        title: 'M02 Lab 1: Parse Status Code',
        environment: 'browser',
        estimatedMinutes: 10,
        objectiveIds: ['M02.L01.OBJ1'],
        contextLabel: 'API Client Foundations',
        prompt: 'Convert raw_status = "200" into status_code.',
        requirements: ['Set status_code = int(raw_status)'],
        starterCode: 'raw_status = "200"\nstatus_code = 0\n',
        solutionCode: 'raw_status = "200"\nstatus_code = int(raw_status)\n',
        solutionExplanation: 'Converts raw_status to int.',
        commonErrors: [],
        hintLadder: ['Use int(raw_status).'],
        resourceLimits: { timeoutMs: 5000, maxOutputChars: 16384 },
        expectedOutputs: ['200'],
        tests: [
          {
            id: 'm02-l1-t1',
            label: 'status_code equals 200',
            code: 'assert status_code == 200',
            hintOnFail: 'Convert raw_status with int().',
          },
        ],
      },
      {
        id: 'M02-L01-lab2',
        title: 'M02 Lab 2 (Transfer): Retry Delay Check',
        environment: 'browser',
        estimatedMinutes: 10,
        objectiveIds: ['M02.L01.OBJ2'],
        contextLabel: 'Transfer Task · Rate Limits',
        prompt: 'Convert raw_delay = " 15 " into delay_sec.',
        requirements: ['Set delay_sec = int(raw_delay)'],
        starterCode: 'raw_delay = " 15 "\ndelay_sec = 0\n',
        solutionCode: 'raw_delay = " 15 "\ndelay_sec = int(raw_delay)\n',
        solutionExplanation: 'int() strips surrounding spaces.',
        commonErrors: [],
        hintLadder: ['Use int(raw_delay).'],
        resourceLimits: { timeoutMs: 5000, maxOutputChars: 16384 },
        expectedOutputs: ['200'],
        tests: [
          {
            id: 'm02-l2-t1',
            label: 'delay_sec equals 15',
            code: 'assert delay_sec == 15',
            hintOnFail: 'Convert raw_delay with int().',
          },
        ],
      },
    ],
    misconceptionChecks: [
      {
        id: 'M02-L01-Q1',
        objectiveId: 'M02.L01.OBJ1',
        question: 'What does "200" == 200 evaluate to?',
        options: [
          { id: 'a', text: 'False' },
          { id: 'b', text: 'True' },
          { id: 'c', text: 'TypeError' },
        ],
        correctOptionId: 'a',
        explanation: 'str and int do not match under ==.',
      },
    ],
    recallItems: [
      {
        id: 'M02-L01-REC1',
        moduleId: 'M02',
        lessonId: 'M02-L01',
        objectiveId: 'M02.L01.OBJ1',
        prompt: 'Why convert HTTP status strings before numeric comparisons?',
        answer: 'Because "200" == 200 is False and string > compares lexicographically.',
        whyItMatters: 'Prevents silent HTTP status checks from failing.',
      },
      {
        id: 'M02-L01-REC2',
        moduleId: 'M02',
        lessonId: 'M02-L01',
        objectiveId: 'M02.L01.OBJ2',
        prompt: 'Does int(" 15 ") require .strip()?',
        answer: 'No, int() ignores surrounding whitespace natively.',
        whyItMatters: 'Keeps header parsing concise and clear.',
      },
    ],
    transferChallenge: {
      id: 'M02-L01-TR1',
      title: 'Transfer: Rate-Limit Header Parsing',
      scenario: 'Parse Retry-After header string into integer seconds.',
      deliverablePrompt: 'Complete M02-L01-lab2.',
      linkedLabId: 'M02-L01-lab2',
      successCriteria: ['Parses padded integer header'],
    },
    understandingChecks: [
      {
        id: 'M02-L01-UC1',
        objectiveId: 'M02.L01.OBJ2',
        title: 'Explain Status Conversion',
        prompt: 'Explain why "429" == 429 is False.',
        codeSnippet: 'print("429" == 429)',
        expectedConcepts: ['str vs int comparison is False'],
        rubricHint: 'Reference strong typing in Python.',
      },
    ],
    summary: {
      keyTakeaways: ['Convert HTTP header strings explicitly before comparing numbers.'],
      quickReference: [
        { syntax: 'int(header)', meaning: 'Convert numeric header string', example: 'int("200")' },
      ],
    },
    references: [
      {
        title: 'Python Built-in Types',
        url: 'https://docs.python.org/3/library/stdtypes.html',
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
      {
        objectiveId: 'M02.L01.OBJ2',
        quizIds: [],
        labIds: ['M02-L01-lab2'],
        recallIds: ['M02-L01-REC2'],
      },
    ],
    reviewIntervalsDays: [1, 3, 7, 14, 30],
    reviewerStatus: 'draft',
  };

  if (withExplicitBlocks) {
    lesson.blocks = blocks;
  }

  return { catalog, lesson };
}

describe('B2 Declarative Block Reuse & Dynamic Next-Action Scheduling', () => {
  beforeEach(() => {
    localStorage.clear();
    resetStorageCacheForTesting();
    vi.restoreAllMocks();
    if (typeof Range !== 'undefined') {
      Range.prototype.getClientRects = () => ({
        length: 0,
        item: () => null,
        [Symbol.iterator]: function* () {},
      }) as DOMRectList;
      Range.prototype.getBoundingClientRect = () =>
        ({
          x: 0,
          y: 0,
          width: 0,
          height: 0,
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          toJSON: () => ({}),
        }) as DOMRect;
    }
  });

  afterEach(() => {
    vi.resetModules();
    vi.doUnmock('@curriculum/index');
  });

  it('validates and renders a synthetic M02-L01 lesson with all 12 explicit B2 block types via BlockRenderer', async () => {
    const { catalog, lesson } = buildSyntheticM02Fixture(true);
    const validation = validateCurriculum(
      catalog,
      [M01_L01, lesson as LessonPack],
      [M01_DIAGNOSTIC],
    );
    expect(validation.errors).toEqual([]);
    expect(validation.valid).toBe(true);

    const resolved = resolveLessonBlocks(lesson);
    expect(resolved).toHaveLength(14);
    for (const blockType of Object.keys(BLOCK_REGISTRY)) {
      expect(
        resolved.some((b) => b.type === blockType),
        `Expected resolved blocks to include ${blockType}`,
      ).toBe(true);
    }

    const { container } = render(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(
          ProgressProvider,
          null,
          React.createElement(BlockRenderer, { lesson }),
        ),
      ),
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Why Status 200 Still Breaks Your Client/i }),
      ).toBeInTheDocument();
    });

    for (const blockType of Object.keys(BLOCK_REGISTRY)) {
      if (blockType === 'editable_experiment') {
        expect(screen.getByTestId('editable-experiment')).toBeInTheDocument();
      } else if (blockType === 'retrieval_prompt') {
        expect(screen.getByTestId('understanding-check')).toBeInTheDocument();
      } else {
        expect(
          container.querySelector(`[data-block-type="${blockType}"]`),
          `Expected rendered DOM for block type ${blockType}`,
        ).not.toBeNull();
      }
    }

    expect(screen.getByText(/M02 Lab 1: Parse Status Code/i)).toBeInTheDocument();
    expect(screen.getByText(/M02 Lab 2 \(Transfer\): Retry Delay Check/i)).toBeInTheDocument();
    expect(screen.getByText(/Next Up: M02-L02 — Retries, Timeouts & Backoff/i)).toBeInTheDocument();
    expect(await screen.findByTestId('name-binding-stepper', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(
      await screen.findByTestId('type-conversion-playground', {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('editable-experiment')).toBeInTheDocument();
    expect(screen.getByTestId('understanding-check')).toBeInTheDocument();
  }, 15_000);

  it('proves resolveLessonChapters + BlockRenderer blockIds reuse across a multi-chapter synthetic M02-L01 lesson', async () => {
    const { catalog, lesson } = buildSyntheticM02Fixture(true);
    const chapters: LessonChapter[] = [
      {
        id: 'm02-ch1',
        number: 1,
        title: 'Chapter 1: Contract Hook & Prediction',
        shortLabel: 'Hook',
        summary: 'See why raw status text fails numeric comparisons.',
        estimatedMinutes: 8,
        objectiveIds: ['M02.L01.OBJ1'],
        blockIds: ['M02-L01-B-HOOK', 'M02-L01-B-OBJ', 'M02-L01-B-PRED'],
      },
      {
        id: 'm02-ch2',
        number: 2,
        title: 'Chapter 2: Visual Instruments & Worked Trace',
        shortLabel: 'Instruments',
        summary: 'Explore binding and type conversion interactively.',
        estimatedMinutes: 12,
        objectiveIds: ['M02.L01.OBJ1', 'M02.L01.OBJ2'],
        blockIds: ['M02-L01-B-VIS1', 'M02-L01-B-VIS2', 'M02-L01-B-EXP', 'M02-L01-B-WE'],
      },
      {
        id: 'm02-ch3',
        number: 3,
        title: 'Chapter 3: Scaffolds, Labs & Debrief',
        shortLabel: 'Labs & Debrief',
        summary: 'Complete labs, transfer task, checks, and reference.',
        estimatedMinutes: 10,
        objectiveIds: ['M02.L01.OBJ1', 'M02.L01.OBJ2'],
        blockIds: [
          'M02-L01-B-GP1',
          'M02-L01-B-LAB1',
          'M02-L01-B-QUIZ',
          'M02-L01-B-RET1',
          'M02-L01-B-TRANSFER',
          'M02-L01-B-LAB2',
          'M02-L01-B-REF',
        ],
      },
    ];
    lesson.chapters = chapters;

    const validation = validateCurriculum(
      catalog,
      [M01_L01, lesson as LessonPack],
      [M01_DIAGNOSTIC],
    );
    expect(validation.errors).toEqual([]);
    expect(validation.valid).toBe(true);

    const resolvedChapters = resolveLessonChapters(lesson as LessonPack);
    expect(resolvedChapters).toHaveLength(3);
    expect(resolvedChapters[1].id).toBe('m02-ch2');

    // Render only Chapter 2 blocks via BlockRenderer blockIds prop
    const { container } = render(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(
          ProgressProvider,
          null,
          React.createElement(BlockRenderer, {
            lesson,
            blockIds: resolvedChapters[1].blockIds,
          }),
        ),
      ),
    );

    expect(await screen.findByTestId('name-binding-stepper', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(
      await screen.findByTestId('type-conversion-playground', {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('editable-experiment')).toBeInTheDocument();
    expect(container.querySelector('[data-block-type="worked_example"]')).not.toBeNull();

    // Chapter 1 and Chapter 3 blocks must NOT render when scoped to Chapter 2 blockIds
    expect(container.querySelector('[data-block-type="mission_hook"]')).toBeNull();
    expect(container.querySelector('[data-block-type="independent_lab"]')).toBeNull();
    expect(container.querySelector('[data-block-type="quick_reference"]')).toBeNull();
  }, 15_000);

  it('synthesizes reusable B2 blocks via resolveLessonBlocks when a synthetic M02-L01 omits blocks[]', async () => {
    const { catalog, lesson } = buildSyntheticM02Fixture(false);
    const validation = validateCurriculum(
      catalog,
      [M01_L01, lesson as LessonPack],
      [M01_DIAGNOSTIC],
    );
    expect(validation.errors).toEqual([]);
    expect(validation.valid).toBe(true);

    const resolved = resolveLessonBlocks(lesson);
    const resolvedTypes = new Set(resolved.map((b) => b.type));
    expect(resolvedTypes.has('mission_hook')).toBe(true);
    expect(resolvedTypes.has('objective_card')).toBe(true);
    expect(resolvedTypes.has('prediction_commit')).toBe(true);
    expect(resolvedTypes.has('mechanism_stepper')).toBe(true);
    expect(resolvedTypes.has('worked_example')).toBe(true);
    expect(resolvedTypes.has('guided_scaffold')).toBe(true);
    expect(resolvedTypes.has('independent_lab')).toBe(true);
    expect(resolvedTypes.has('misconception_check')).toBe(true);
    expect(resolvedTypes.has('retrieval_prompt')).toBe(true);
    expect(resolvedTypes.has('transfer_problem')).toBe(true);
    expect(resolvedTypes.has('quick_reference')).toBe(true);

    render(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(
          ProgressProvider,
          null,
          React.createElement(BlockRenderer, { lesson }),
        ),
      ),
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Mission 02-01 — HTTP Contracts & Typed Payloads/i }),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/Next Up: M02-L02/i)).toBeInTheDocument();
  });

  it('proves computeNextAction dynamically recommends M02-L01, its transfer lab, and M02 exam with zero hardcoded lesson IDs', async () => {
    const { catalog, lesson } = buildSyntheticM02Fixture(true);
    const publishedLessons = [M01_L01, lesson as LessonPack];

    vi.resetModules();
    vi.doMock('@curriculum/index', async () => {
      const actual = await vi.importActual<typeof import('@curriculum/index')>('@curriculum/index');
      return {
        ...actual,
        CURRICULUM_CATALOG: catalog,
        PUBLISHED_LESSONS: publishedLessons,
        getModuleById: (moduleId: string) => catalog.modules.find((m) => m.id === moduleId),
        getLessonByIds: (moduleId: string, lessonId: string) =>
          publishedLessons.find((l) => l.moduleId === moduleId && l.lessonId === lessonId),
        getAllRecallItems: () => publishedLessons.flatMap((l) => l.recallItems),
        getAllPublishedObjectives: () =>
          publishedLessons.flatMap((l) =>
            l.objectives.map((objective) => ({
              moduleId: l.moduleId,
              lessonId: l.lessonId,
              objective,
            })),
          ),
      };
    });

    const { computeNextAction } = await import('@/features/progress/ProgressContext');

    const nowIso = '2026-11-28T10:00:00.000Z';
    const futureReview = '2026-12-05T10:00:00.000Z';
    const state = createInitialProgressState(nowIso);

    // Satisfy all M01 objectives and M01 diagnostic so M02 becomes active dynamically
    state.diagnostic = {
      diagnosticId: 'M01-diagnostic',
      completedAt: nowIso,
      questionAnswers: { 'M01-DIAG-Q1': 'b' },
      questionScore: 1,
      questionTotal: 3,
      debugLabPassed: false,
      recommendation: 'strong',
    };
    const markAllCoreMet = (
      objectiveId: string,
      requirements: LessonPack['objectives'][number]['evidenceRequirements'],
    ) => {
      let prog: ReturnType<typeof recordObjectivePractice> | undefined;
      for (const dim of ['recognition', 'understanding', 'implementation', 'transfer'] as const) {
        if (!requirements[dim]) continue;
        prog = recordObjectivePractice(prog, {
          objectiveId,
          passed: true,
          mode: dim === 'implementation' || dim === 'transfer' ? 'assessment' : 'practice',
          evidenceType: dim,
          requirements,
          nowIso,
        });
      }
      if (prog) {
        prog.nextReviewAt = futureReview;
        state.objectives[objectiveId] = prog;
      }
    };

    for (const obj of M01_L01.objectives) {
      markAllCoreMet(obj.id, obj.evidenceRequirements);
    }

    // Step 1: M02-L01 untouched -> recommends /learn/M02/M02-L01
    const recLesson = computeNextAction(state, nowIso);
    expect(recLesson.to).toBe('/learn/M02/M02-L01');
    expect(recLesson.badge).toBe('Core M02-L01');
    expect(recLesson.title).toBe(lesson.title);

    // Step 2: After M02-L01-lab1 passes -> recommends M02-L01-lab2 (transfer task)
    state.labs['M02-L01-lab1'] = {
      labId: 'M02-L01-lab1',
      currentCode: 'status_code = 200',
      latestCode: 'status_code = 200',
      lastTestedSnapshot: null,
      historicalIndependentPass: {
        code: 'status_code = 200',
        timestamp: nowIso,
        variantId: 'v1',
        testVersion: '0.1.0',
      },
      exposedVariants: {},
      activeVariantId: 'v1',
      hintsRevealed: 0,
      solutionRevealed: false,
      passedIndependently: true,
      passedAssisted: false,
      lastPassedCount: 1,
      lastTotalCount: 1,
      lastRunAt: nowIso,
      attempts: [],
    };
    const recLab2 = computeNextAction(state, nowIso);
    expect(recLab2.to).toBe('/lab/M02-L01-lab2');
    expect(recLab2.badge).toBe('Transfer Task');

    // Step 3: After M02-L01-lab2 passes with 1/2 M02 objectives demonstrated -> recommends Mastery Check for M02-L01
    state.labs['M02-L01-lab2'] = {
      ...state.labs['M02-L01-lab1'],
      labId: 'M02-L01-lab2',
    };
    markAllCoreMet(lesson.objectives[0].id, lesson.objectives[0].evidenceRequirements);

    const recMastery = computeNextAction(state, nowIso);
    expect(recMastery.to).toBe('/learn/M02/M02-L01');
    expect(recMastery.badge).toBe('Mastery Check');
    expect(recMastery.description).toContain('1/2 M02-L01 objectives demonstrated independently');
  });
});
