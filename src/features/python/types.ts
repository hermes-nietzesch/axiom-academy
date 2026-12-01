import type {
  LabConstraints,
  LabInputTrial,
  LabTestCase,
  LabTrialGenerator,
} from '@curriculum/schemas/lesson.schema';

export type PythonRuntimeState = 'idle' | 'loading' | 'ready' | 'running' | 'error';

export interface PyodideDownloadProgress {
  loadedBytes: number;
  totalBytes: number;
  percent: number | null;
  currentAsset: string;
  phase: 'downloading' | 'booting';
}

export interface GradeTestSpec {
  id: string;
  code: string;
}

export interface GradeTestResult {
  id: string;
  label: string;
  passed: boolean;
  message: string;
  hintOnFail: string;
}

export type PythonExecutionStatus =
  | 'ok'
  | 'syntax_error'
  | 'runtime_error'
  | 'timeout'
  | 'stopped'
  | 'worker_error'
  | 'integrity_flagged'
  | 'constraint_violation';

export interface PythonSnapshotVar {
  type: string;
  repr?: string;
  value?: unknown;
  nonFinite?: boolean;
}

export interface PythonExecutionSnapshot {
  stdout: string;
  vars: Record<string, PythonSnapshotVar>;
}

export interface PythonExecutionResult {
  status: PythonExecutionStatus;
  stdout: string;
  stderr: string;
  truncated: boolean;
  durationMs: number;
  errorMessage?: string;
  integrityViolation?: string;
  constraintViolation?: string;
}

export interface PythonGradeResult extends PythonExecutionResult {
  allPassed: boolean;
  passedCount: number;
  totalCount: number;
  cases: GradeTestResult[];
  gradingChannel?: 'snapshot_trusted_js' | 'isolated_test_call';
  trialSeed?: string;
}

export interface PythonRuntimeTimings {
  coldInitMs: number | null;
  warmRunMs: number | null;
  lastRunMs: number | null;
}

export interface WorkerRunRequest {
  type: 'init' | 'run' | 'grade';
  requestId: string;
  script?: string;
  code?: string;
  tests?: GradeTestSpec[];
  constraints?: LabConstraints;
  inputTrials?: LabInputTrial[];
  maxOutputChars?: number;
}

export interface WorkerStatusMessage {
  type: 'status';
  state: PythonRuntimeState;
  detail?: string;
}

export interface WorkerResultMessage {
  type: 'result';
  requestId: string;
  payloadJson: string;
  durationMs: number;
}

export interface WorkerErrorMessage {
  type: 'error';
  requestId: string;
  message: string;
  durationMs: number;
}

export type WorkerOutboundMessage =
  | WorkerStatusMessage
  | WorkerResultMessage
  | WorkerErrorMessage;

export interface RunPythonOptions {
  timeoutMs?: number;
  maxOutputChars?: number;
  initTimeoutMs?: number;
}

export interface GradePythonOptions extends RunPythonOptions {
  tests: LabTestCase[];
  constraints?: LabConstraints;
  inputTrials?: LabInputTrial[];
  trialGenerator?: LabTrialGenerator;
  trialSeed?: string;
  revealTrialDetails?: boolean;
}
