import { z } from 'zod';

export const ModuleIdSchema = z.string().regex(/^M(0[1-9]|1[0-2])$/);
export const ModuleStatusSchema = z.enum(['published', 'partial', 'not_yet_published']);

export const PlannedLessonSummarySchema = z.object({
  lessonId: z.string().min(1),
  title: z.string().min(1),
  status: z.enum(['published', 'not_yet_published']),
  estimateMinutes: z.number().int().positive(),
  track: z.enum(['core', 'depth']).default('core'),
});

export const ModuleCatalogEntrySchema = z.object({
  id: ModuleIdSchema,
  code: ModuleIdSchema,
  phase: z.enum([
    'Foundations',
    'Data & Inference',
    'Evaluation Science',
    'Safety, Clinical & Capstone',
  ]),
  title: z.string().min(1),
  summary: z.string().min(1),
  status: ModuleStatusSchema,
  prerequisites: z.array(ModuleIdSchema),
  estimatedCoreHours: z.string().min(1),
  practicalOutput: z.string().min(1),
  interviewFocus: z.string().min(1),
  diagnosticId: z.string().nullable(),
  plannedLessons: z.array(PlannedLessonSummarySchema).min(1),
});

export const CurriculumCatalogSchema = z.object({
  version: z.string().min(1),
  updatedAt: z.string().min(1),
  modules: z.array(ModuleCatalogEntrySchema).length(12),
});

export const CompetencyDimensionSchema = z.enum([
  'recognition',
  'understanding',
  'implementation',
  'transfer',
  'retention',
]);

export const EvidenceRequirementsSchema = z.object({
  recognition: z.boolean().default(false),
  understanding: z.boolean().default(false),
  implementation: z.boolean().default(false),
  transfer: z.boolean().default(false),
  retention: z.boolean().default(false),
});

export const ObjectiveSchema = z.object({
  id: z.string().min(1),
  observableSkill: z.string().min(1),
  evidenceRequirements: EvidenceRequirementsSchema,
});

export const ReferenceSchema = z.object({
  title: z.string().min(1),
  url: z.string().url(),
  accessDate: z.string().min(1),
  licenseNotes: z.string().min(1),
});

export const LabTestCaseSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  code: z.string().min(1),
  hintOnFail: z.string().min(1),
});

export const LabConstraintsSchema = z.object({
  forbidImports: z.boolean().optional(),
  allowedImports: z.array(z.string().min(1)).optional(),
  forbidDefs: z.boolean().optional(),
  forbidControlFlow: z.boolean().optional(),
  forbidDunderAccess: z.boolean().optional(),
  forbidDynamicExec: z.boolean().optional(),
});

export const LabExpectedVarSchema = z.object({
  type: z.enum(['int', 'float', 'str', 'bool', 'NoneType']),
  value: z.union([z.number(), z.string(), z.boolean(), z.null()]),
  tolerance: z.number().nonnegative().optional(),
});

export const LabInputTrialSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  overrides: z.record(z.string().min(1), z.union([z.string(), z.number(), z.boolean()])),
  expectedVars: z.record(z.string().min(1), LabExpectedVarSchema),
  expectedStdout: z.string().optional(),
  hintOnFail: z.string().min(1),
});

export const LabTrialGeneratorSchema = z.object({
  kind: z.enum(['score_normalization', 'parcel_weight']),
  trialCount: z.number().int().min(2).max(6).default(2),
  params: z.object({
    baseMin: z.number(),
    baseMax: z.number(),
    step: z.number().positive().default(0.25),
    deltaMin: z.number(),
    deltaMax: z.number(),
    deltaStep: z.number().positive().default(0.25),
    padSpaces: z.boolean().default(true),
    firstTrialMode: z.enum(['exact', 'under']).optional(),
    excludeBaseValues: z.array(z.number()).optional(),
  }),
});

export const LabVariantSchema = z.object({
  variantId: z.string().min(1),
  title: z.string().min(1),
  contextLabel: z.string().min(1),
  prompt: z.string().min(1),
  requirements: z.array(z.string().min(1)).min(1),
  starterCode: z.string().min(1),
  solutionCode: z.string().min(1),
  solutionExplanation: z.string().min(1),
  expectedOutputs: z.array(z.string().min(1)).min(1),
  tests: z.array(LabTestCaseSchema).min(1),
  constraints: LabConstraintsSchema.optional(),
  inputTrials: z.array(LabInputTrialSchema).optional(),
  trialGenerator: LabTrialGeneratorSchema.optional(),
  contentVersion: z.string().min(1).optional(),
  testVersion: z.string().min(1).optional(),
});

export const LabDefinitionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  environment: z.enum(['browser', 'native']),
  estimatedMinutes: z.number().int().positive(),
  objectiveIds: z.array(z.string().min(1)).min(1),
  contextLabel: z.string().min(1),
  prompt: z.string().min(1),
  requirements: z.array(z.string().min(1)).min(1),
  starterCode: z.string().min(1),
  solutionCode: z.string().min(1),
  solutionExplanation: z.string().min(1),
  commonErrors: z.array(
    z.object({
      symptom: z.string().min(1),
      cause: z.string().min(1),
      fix: z.string().min(1),
    }),
  ),
  hintLadder: z.array(z.string().min(1)).min(1),
  resourceLimits: z.object({
    timeoutMs: z.number().int().min(500).max(15000),
    maxOutputChars: z.number().int().min(1024).max(65536),
  }),
  expectedOutputs: z.array(z.string().min(1)).min(1),
  tests: z.array(LabTestCaseSchema).min(1),
  constraints: LabConstraintsSchema.optional(),
  inputTrials: z.array(LabInputTrialSchema).optional(),
  trialGenerator: LabTrialGeneratorSchema.optional(),
  contentVersion: z.string().min(1).optional(),
  testVersion: z.string().min(1).optional(),
  optionalStretch: z.boolean().optional(),
  variants: z.array(LabVariantSchema).optional(),
});

export const NarrativeBlockSchema = z.object({
  id: z.string().min(1),
  sectionType: z.enum(['hook', 'concept', 'pitfall', 'synthesis']),
  heading: z.string().min(1),
  paragraphs: z.array(z.string().min(1)).min(1),
  codeSnippet: z
    .object({
      language: z.literal('python'),
      caption: z.string().min(1),
      code: z.string().min(1),
    })
    .optional(),
  callout: z
    .object({
      tone: z.enum(['note', 'caution', 'tip']),
      title: z.string().min(1),
      body: z.string().min(1),
    })
    .optional(),
});

export const MechanismStepperComponentSchema = z.enum([
  'name_binding_stepper',
  'type_conversion_playground',
  'program_execution_visualizer',
  'variable_memory_visualizer',
  'execution_trace_stepper',
]);

export const VisualBlockSchema = z.object({
  id: z.string().min(1),
  component: MechanismStepperComponentSchema,
  title: z.string().min(1),
  objectiveIds: z.array(z.string().min(1)).min(1),
  instructions: z.string().min(1),
  defaultScenarioId: z.string().min(1),
});

export const PredictionChallengeVariantSchema = z.object({
  variantId: z.string().min(1),
  title: z.string().min(1).optional(),
  prompt: z.string().min(1),
  code: z.string().min(1),
  options: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        outputText: z.string().min(1),
      }),
    )
    .min(3),
  correctOptionId: z.string().min(1),
  actualOutput: z.string().min(1),
  explanation: z.string().min(1),
});

export const PredictionChallengeSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  objectiveIds: z.array(z.string().min(1)).min(1),
  prompt: z.string().min(1),
  code: z.string().min(1),
  options: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        outputText: z.string().min(1),
      }),
    )
    .min(3),
  correctOptionId: z.string().min(1),
  actualOutput: z.string().min(1),
  explanation: z.string().min(1),
  variants: z.array(PredictionChallengeVariantSchema).optional(),
});

export const WorkedExampleSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  context: z.string().min(1),
  code: z.string().min(1),
  expectedOutput: z.string().min(1),
  lineExplanations: z.array(
    z.object({
      lines: z.string().min(1),
      codeExcerpt: z.string().min(1),
      explanation: z.string().min(1),
    }),
  ),
});

export const GuidedPracticeSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  objectiveIds: z.array(z.string().min(1)).min(1),
  instructions: z.string().min(1),
  incompleteCode: z.string().min(1),
  checkpoints: z.array(z.string().min(1)).min(1),
  completedReference: z.string().min(1),
  explanation: z.string().min(1),
});

export const MisconceptionCheckVariantSchema = z.object({
  variantId: z.string().min(1),
  question: z.string().min(1),
  codeSnippet: z.string().optional(),
  options: z
    .array(
      z.object({
        id: z.string().min(1),
        text: z.string().min(1),
      }),
    )
    .min(3),
  correctOptionId: z.string().min(1),
  explanation: z.string().min(1),
});

export const MisconceptionCheckSchema = z.object({
  id: z.string().min(1),
  objectiveId: z.string().min(1),
  question: z.string().min(1),
  codeSnippet: z.string().optional(),
  options: z
    .array(
      z.object({
        id: z.string().min(1),
        text: z.string().min(1),
      }),
    )
    .min(3),
  correctOptionId: z.string().min(1),
  explanation: z.string().min(1),
  contentVersion: z.string().min(1).optional(),
  variants: z.array(MisconceptionCheckVariantSchema).optional(),
});

export const RecallItemSchema = z.object({
  id: z.string().min(1),
  moduleId: ModuleIdSchema,
  lessonId: z.string().min(1),
  objectiveId: z.string().min(1),
  prompt: z.string().min(1),
  codeSnippet: z.string().optional(),
  answer: z.string().min(1),
  whyItMatters: z.string().min(1),
});

export const TransferChallengeSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  scenario: z.string().min(1),
  deliverablePrompt: z.string().min(1),
  linkedLabId: z.string().min(1),
  successCriteria: z.array(z.string().min(1)).min(1),
});

export const MechanismCheckVariantSchema = z.object({
  variantId: z.string().min(1),
  codeSnippet: z.string().optional(),
  prompt: z.string().min(1),
  options: z
    .array(
      z.object({
        id: z.string().min(1),
        text: z.string().min(1),
      }),
    )
    .min(3),
  correctOptionId: z.string().min(1),
  explanation: z.string().min(1),
});

export const MechanismCheckItemSchema = z.object({
  id: z.string().min(1),
  prompt: z.string().min(1),
  options: z
    .array(
      z.object({
        id: z.string().min(1),
        text: z.string().min(1),
      }),
    )
    .min(3),
  correctOptionId: z.string().min(1),
  explanation: z.string().min(1),
  variants: z.array(MechanismCheckVariantSchema).optional(),
});

export const UnderstandingCheckSchema = z.object({
  id: z.string().min(1),
  objectiveId: z.string().min(1),
  title: z.string().min(1),
  prompt: z.string().min(1),
  codeSnippet: z.string().optional(),
  expectedConcepts: z.array(z.string().min(1)).min(1),
  rubricHint: z.string().min(1),
  mechanismCheck: MechanismCheckItemSchema.optional(),
});

export const ExperimentPresetSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  code: z.string().min(1),
  note: z.string().min(1),
});

export const MissionHookBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal('mission_hook'),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  scenarioCode: z.string().min(1).optional(),
  expectedShockOutput: z.string().min(1).optional(),
  narrative: z.array(z.string().min(1)).min(1),
  narrativeBlockIds: z.array(z.string().min(1)).optional(),
  tracebackPreview: z
    .object({
      code: z.string().min(1),
      errorLine: z.string().min(1),
      explanation: z.string().min(1),
    })
    .optional(),
});

export const ObjectiveCardBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal('objective_card'),
  title: z.string().min(1),
  objectivesRef: z.array(z.string().min(1)).min(1),
});

export const PredictionCommitBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal('prediction_commit'),
  challengeId: z.string().min(1),
});

export const MechanismStepperBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal('mechanism_stepper'),
  title: z.string().min(1),
  objectiveIds: z.array(z.string().min(1)).min(1),
  component: MechanismStepperComponentSchema,
  instructions: z.string().min(1),
  defaultScenarioId: z.string().min(1),
  narrativeBlockIds: z.array(z.string().min(1)).optional(),
});

export const EditableExperimentBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal('editable_experiment'),
  title: z.string().min(1),
  objectiveIds: z.array(z.string().min(1)).min(1),
  prompt: z.string().min(1),
  presets: z.array(ExperimentPresetSchema).min(1),
  starterCode: z.string().min(1),
  narrativeBlockIds: z.array(z.string().min(1)).optional(),
});

export const WorkedExampleBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal('worked_example'),
  exampleId: z.string().min(1),
});

export const GuidedScaffoldBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal('guided_scaffold'),
  practiceId: z.string().min(1),
});

export const IndependentLabBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal('independent_lab'),
  labId: z.string().min(1),
});

export const MisconceptionCheckBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal('misconception_check'),
  title: z.string().min(1),
  checkIds: z.array(z.string().min(1)).min(1),
});

export const TransferProblemBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal('transfer_problem'),
  transferId: z.string().min(1),
});

export const RetrievalPromptBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal('retrieval_prompt'),
  title: z.string().min(1),
  objectiveId: z.string().min(1),
  prompt: z.string().min(1),
  codeSnippet: z.string().optional(),
  expectedConcepts: z.array(z.string().min(1)).min(1),
  rubricHint: z.string().min(1),
  mechanismCheck: MechanismCheckItemSchema.optional(),
});

export const QuickReferenceBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal('quick_reference'),
  title: z.string().min(1),
  nextLessonPreview: z.object({
    lessonId: z.string().min(1),
    title: z.string().min(1),
    teaser: z.string().min(1),
  }),
});

export const InstructionalBlockSchema = z.discriminatedUnion('type', [
  MissionHookBlockSchema,
  ObjectiveCardBlockSchema,
  PredictionCommitBlockSchema,
  MechanismStepperBlockSchema,
  EditableExperimentBlockSchema,
  WorkedExampleBlockSchema,
  GuidedScaffoldBlockSchema,
  IndependentLabBlockSchema,
  MisconceptionCheckBlockSchema,
  TransferProblemBlockSchema,
  RetrievalPromptBlockSchema,
  QuickReferenceBlockSchema,
]);

export const LessonChapterSchema = z.object({
  id: z.string().min(1),
  number: z.number().int().positive(),
  title: z.string().min(1),
  shortLabel: z.string().min(1),
  navSubtitle: z.string().min(1).optional(),
  summary: z.string().min(1),
  estimatedMinutes: z.number().int().positive(),
  objectiveIds: z.array(z.string().min(1)).min(1),
  blockIds: z.array(z.string().min(1)).min(1),
  keyTakeaways: z.array(z.string().min(1)).optional(),
  deepDive: z.object({ title: z.string().min(1), body: z.string().min(1) }).optional(),
});

export const LessonPackSchema = z.object({
  moduleId: ModuleIdSchema,
  lessonId: z.string().min(1),
  version: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  prerequisites: z.array(z.string()),
  objectives: z.array(ObjectiveSchema).min(1),
  estimateMinutes: z.number().int().positive(),
  track: z.enum(['core', 'depth']),
  predictionChallenge: PredictionChallengeSchema,
  narrativeBlocks: z.array(NarrativeBlockSchema).min(1),
  visualBlocks: z.array(VisualBlockSchema).min(1),
  workedExample: WorkedExampleSchema,
  guidedPractice: z.array(GuidedPracticeSchema).min(1),
  independentExercise: z.array(LabDefinitionSchema).min(1),
  misconceptionChecks: z.array(MisconceptionCheckSchema).min(1),
  recallItems: z.array(RecallItemSchema).min(1),
  transferChallenge: TransferChallengeSchema,
  understandingChecks: z.array(UnderstandingCheckSchema).optional(),
  blocks: z.array(InstructionalBlockSchema).min(1).optional(),
  chapters: z.array(LessonChapterSchema).min(1).optional(),
  summary: z.object({
    keyTakeaways: z.array(z.string().min(1)).min(1),
    quickReference: z.array(
      z.object({
        syntax: z.string().min(1),
        meaning: z.string().min(1),
        example: z.string().min(1),
      }),
    ),
  }),
  references: z.array(ReferenceSchema).min(1),
  assessmentMapping: z.array(
    z.object({
      objectiveId: z.string().min(1),
      quizIds: z.array(z.string().min(1)),
      labIds: z.array(z.string().min(1)),
      recallIds: z.array(z.string().min(1)),
    }),
  ),
  reviewIntervalsDays: z.array(z.number().int().positive()).min(1),
  reviewerStatus: z.enum(['draft', 'pending_independent_review', 'approved']),
});

export const DiagnosticQuestionSchema = z.object({
  id: z.string().min(1),
  objectiveTag: z.string().min(1),
  prompt: z.string().min(1),
  codeSnippet: z.string().min(1),
  options: z
    .array(
      z.object({
        id: z.string().min(1),
        text: z.string().min(1),
      }),
    )
    .min(3),
  correctOptionId: z.string().min(1),
  explanation: z.string().min(1),
});

export const DiagnosticPackSchema = z.object({
  diagnosticId: z.string().min(1),
  moduleId: ModuleIdSchema,
  version: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().min(1),
  estimateMinutes: z.number().int().positive(),
  questions: z.array(DiagnosticQuestionSchema).min(1),
  debugLab: LabDefinitionSchema,
  recommendations: z.object({
    strongThreshold: z.number().min(0).max(1),
    strongNote: z.string().min(1),
    developingNote: z.string().min(1),
  }),
});

export type CompetencyDimension = z.infer<typeof CompetencyDimensionSchema>;
export type EvidenceRequirements = z.infer<typeof EvidenceRequirementsSchema>;
export type CurriculumCatalog = z.infer<typeof CurriculumCatalogSchema>;
export type ModuleCatalogEntry = z.infer<typeof ModuleCatalogEntrySchema>;
export type LessonPack = z.infer<typeof LessonPackSchema>;
export type LabDefinition = z.infer<typeof LabDefinitionSchema>;
export type LabVariant = z.infer<typeof LabVariantSchema>;
export type LabTestCase = z.infer<typeof LabTestCaseSchema>;
export type LabConstraints = z.infer<typeof LabConstraintsSchema>;
export type LabInputTrial = z.infer<typeof LabInputTrialSchema>;
export type LabTrialGenerator = z.infer<typeof LabTrialGeneratorSchema>;
export type LabExpectedVar = z.infer<typeof LabExpectedVarSchema>;
export type PredictionChallengeVariant = z.infer<typeof PredictionChallengeVariantSchema>;
export type MechanismCheckItem = z.infer<typeof MechanismCheckItemSchema>;
export type MechanismCheckVariant = z.infer<typeof MechanismCheckVariantSchema>;
export type RecallItem = z.infer<typeof RecallItemSchema>;
export type DiagnosticPack = z.infer<typeof DiagnosticPackSchema>;
export type MisconceptionCheck = z.infer<typeof MisconceptionCheckSchema>;
export type MisconceptionCheckVariant = z.infer<typeof MisconceptionCheckVariantSchema>;
export type MechanismStepperComponent = z.infer<typeof MechanismStepperComponentSchema>;
export type UnderstandingCheck = z.infer<typeof UnderstandingCheckSchema>;
export type ExperimentPreset = z.infer<typeof ExperimentPresetSchema>;
export type InstructionalBlock = z.infer<typeof InstructionalBlockSchema>;
export type LessonChapter = z.infer<typeof LessonChapterSchema>;
