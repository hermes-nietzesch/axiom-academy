import { buildGradeScript, buildRunScript } from './harness';
import type {
  GradePythonOptions,
  GradeTestResult,
  PythonExecutionResult,
  PythonGradeResult,
  PythonRuntimeState,
  RunPythonOptions,
  WorkerOutboundMessage,
  WorkerRunRequest,
} from './types';

export interface WorkerLike {
  onmessage: ((event: MessageEvent<WorkerOutboundMessage>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage: (message: WorkerRunRequest) => void;
  terminate: () => void;
}

export type WorkerFactory = () => WorkerLike;

const DEFAULT_EXEC_TIMEOUT_MS = 5000;
const DEFAULT_INIT_TIMEOUT_MS = 45000;
const DEFAULT_MAX_OUTPUT_CHARS = 16384;

type StateListener = (state: PythonRuntimeState, detail?: string) => void;

interface PendingRequest {
  requestId: string;
  execTimeoutMs: number;
  initTimeoutMs: number;
  execTimer: ReturnType<typeof setTimeout> | null;
  initTimer: ReturnType<typeof setTimeout> | null;
  resolve: (value: {
    kind: 'ok' | 'timeout' | 'stopped' | 'worker_error';
    payloadJson?: string;
    errorMessage?: string;
    durationMs: number;
  }) => void;
}

/**
 * Manages a lazy, isolated Pyodide Web Worker with:
 * - Lazy initialization (no WASM downloaded until first run/init)
 * - Main-thread execution timeout (terminates worker on infinite loop)
 * - Immediate manual Stop (terminates worker and resets clean state)
 * - Automatic fresh worker creation on subsequent runs
 */
export class PythonRuntimeManager {
  private worker: WorkerLike | null = null;
  private workerFactory: WorkerFactory;
  private state: PythonRuntimeState = 'idle';
  private detail = 'Python runtime idle (loads on first Run)';
  private listeners = new Set<StateListener>();
  private pending: PendingRequest | null = null;
  private requestCounter = 0;

  constructor(workerFactory?: WorkerFactory) {
    this.workerFactory =
      workerFactory ??
      (() =>
        new Worker(new URL('../../workers/python.worker.ts', import.meta.url), {
          type: 'module',
        }) as unknown as WorkerLike);
  }

  getState(): { state: PythonRuntimeState; detail: string; hasWorker: boolean } {
    return {
      state: this.state,
      detail: this.detail,
      hasWorker: this.worker !== null,
    };
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.state, this.detail);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setState(state: PythonRuntimeState, detail?: string): void {
    this.state = state;
    if (detail !== undefined) {
      this.detail = detail;
    }
    for (const listener of this.listeners) {
      listener(this.state, this.detail);
    }
  }

  private ensureWorker(): WorkerLike {
    if (this.worker) return this.worker;

    const worker = this.workerFactory();
    worker.onmessage = (event: MessageEvent<WorkerOutboundMessage>) => {
      const msg = event.data;
      if (msg.type === 'status') {
        this.setState(msg.state, msg.detail);
        if (msg.state === 'running' && this.pending && !this.pending.execTimer) {
          this.armExecTimer(this.pending);
        }
        return;
      }

      if (!this.pending || msg.requestId !== this.pending.requestId) {
        return;
      }

      const active = this.pending;
      this.clearTimers(active);
      this.pending = null;

      if (msg.type === 'result') {
        this.setState('ready', 'Execution complete');
        active.resolve({
          kind: 'ok',
          payloadJson: msg.payloadJson,
          durationMs: msg.durationMs,
        });
      } else if (msg.type === 'error') {
        this.setState('error', msg.message);
        active.resolve({
          kind: 'worker_error',
          errorMessage: msg.message,
          durationMs: msg.durationMs,
        });
      }
    };

    worker.onerror = (err: ErrorEvent) => {
      const message = err.message || 'Python worker crashed unexpectedly.';
      if (this.pending) {
        const active = this.pending;
        this.clearTimers(active);
        this.pending = null;
        this.terminateWorker();
        this.setState('error', message);
        active.resolve({
          kind: 'worker_error',
          errorMessage: message,
          durationMs: 0,
        });
      } else {
        this.terminateWorker();
        this.setState('error', message);
      }
    };

    this.worker = worker;
    return worker;
  }

  private clearTimers(req: PendingRequest): void {
    if (req.execTimer !== null) {
      clearTimeout(req.execTimer);
      req.execTimer = null;
    }
    if (req.initTimer !== null) {
      clearTimeout(req.initTimer);
      req.initTimer = null;
    }
  }

  private armExecTimer(req: PendingRequest): void {
    if (req.execTimer !== null) return;
    req.execTimer = setTimeout(() => {
      if (this.pending?.requestId !== req.requestId) return;
      this.clearTimers(req);
      this.pending = null;
      this.terminateWorker();
      this.setState('idle', `Execution timed out after ${req.execTimeoutMs} ms; worker terminated.`);
      req.resolve({
        kind: 'timeout',
        errorMessage: `Execution timed out after ${req.execTimeoutMs} ms (possible infinite loop). Worker terminated cleanly.`,
        durationMs: req.execTimeoutMs,
      });
    }, req.execTimeoutMs);
  }

  private terminateWorker(): void {
    if (this.worker) {
      this.worker.onmessage = null;
      this.worker.onerror = null;
      this.worker.terminate();
      this.worker = null;
    }
  }

  /**
   * Immediately aborts the active execution (if any) by terminating the worker.
   */
  stop(reason = 'Execution stopped by learner; worker terminated.'): void {
    if (this.pending) {
      const active = this.pending;
      this.clearTimers(active);
      this.pending = null;
      this.terminateWorker();
      this.setState('idle', reason);
      active.resolve({
        kind: 'stopped',
        errorMessage: reason,
        durationMs: 0,
      });
      return;
    }
    if (this.worker) {
      this.terminateWorker();
      this.setState('idle', reason);
    }
  }

  private sendWorkerRequest(
    request: Omit<WorkerRunRequest, 'requestId'>,
    execTimeoutMs: number,
    initTimeoutMs: number,
  ) {
    if (this.pending) {
      this.stop('Superseded by new execution request.');
    }

    const requestId = `req-${++this.requestCounter}`;
    const worker = this.ensureWorker();

    if (this.state === 'ready' || this.state === 'error') {
      this.setState('running', 'Executing Python 3...');
    } else if (this.state === 'idle') {
      this.setState('loading', 'Initializing Python 3 worker...');
    }

    return new Promise<{
      kind: 'ok' | 'timeout' | 'stopped' | 'worker_error';
      payloadJson?: string;
      errorMessage?: string;
      durationMs: number;
    }>((resolve) => {
      const pending: PendingRequest = {
        requestId,
        execTimeoutMs,
        initTimeoutMs,
        execTimer: null,
        initTimer: null,
        resolve,
      };
      this.pending = pending;

      pending.initTimer = setTimeout(() => {
        if (this.pending?.requestId !== requestId) return;
        this.clearTimers(pending);
        this.pending = null;
        this.terminateWorker();
        this.setState('error', 'Python runtime initialization timed out.');
        resolve({
          kind: 'timeout',
          errorMessage: `Python runtime initialization exceeded ${initTimeoutMs} ms.`,
          durationMs: initTimeoutMs,
        });
      }, initTimeoutMs);

      if (this.state === 'running') {
        this.armExecTimer(pending);
      }

      worker.postMessage({ ...request, requestId });
    });
  }

  async runCode(code: string, options: RunPythonOptions = {}): Promise<PythonExecutionResult> {
    const timeoutMs = options.timeoutMs ?? DEFAULT_EXEC_TIMEOUT_MS;
    const initTimeoutMs = options.initTimeoutMs ?? DEFAULT_INIT_TIMEOUT_MS;
    const maxOutputChars = options.maxOutputChars ?? DEFAULT_MAX_OUTPUT_CHARS;

    const script = buildRunScript(code, maxOutputChars);
    const res = await this.sendWorkerRequest(
      { type: 'run', script },
      timeoutMs,
      initTimeoutMs,
    );

    if (res.kind !== 'ok' || !res.payloadJson) {
      return {
        status: res.kind === 'ok' ? 'worker_error' : res.kind,
        stdout: '',
        stderr: res.errorMessage ?? '',
        truncated: false,
        durationMs: res.durationMs,
        errorMessage: res.errorMessage,
      };
    }

    const parsed = JSON.parse(res.payloadJson) as {
      status: 'ok' | 'syntax_error' | 'runtime_error';
      stdout: string;
      stderr: string;
      truncated: boolean;
      errorMessage?: string;
    };

    return {
      status: parsed.status,
      stdout: parsed.stdout,
      stderr: parsed.stderr,
      truncated: parsed.truncated,
      durationMs: res.durationMs,
      errorMessage: parsed.errorMessage,
    };
  }

  async gradeLab(code: string, options: GradePythonOptions): Promise<PythonGradeResult> {
    const timeoutMs = options.timeoutMs ?? DEFAULT_EXEC_TIMEOUT_MS;
    const initTimeoutMs = options.initTimeoutMs ?? DEFAULT_INIT_TIMEOUT_MS;
    const maxOutputChars = options.maxOutputChars ?? DEFAULT_MAX_OUTPUT_CHARS;

    const script = buildGradeScript(code, options.tests, maxOutputChars);
    const res = await this.sendWorkerRequest(
      { type: 'grade', script },
      timeoutMs,
      initTimeoutMs,
    );

    if (res.kind !== 'ok' || !res.payloadJson) {
      const skippedCases: GradeTestResult[] = options.tests.map((t) => ({
        id: t.id,
        label: t.label,
        passed: false,
        message: res.errorMessage ?? 'Execution aborted.',
        hintOnFail: t.hintOnFail,
      }));
      return {
        status: res.kind === 'ok' ? 'worker_error' : res.kind,
        stdout: '',
        stderr: res.errorMessage ?? '',
        truncated: false,
        durationMs: res.durationMs,
        errorMessage: res.errorMessage,
        allPassed: false,
        passedCount: 0,
        totalCount: skippedCases.length,
        cases: skippedCases,
      };
    }

    const parsed = JSON.parse(res.payloadJson) as {
      status: 'ok' | 'syntax_error' | 'runtime_error';
      stdout: string;
      stderr: string;
      truncated: boolean;
      errorMessage?: string;
      cases: GradeTestResult[];
    };

    const passedCount = parsed.cases.filter((c) => c.passed).length;
    const totalCount = parsed.cases.length;
    const allPassed = parsed.status === 'ok' && totalCount > 0 && passedCount === totalCount;

    return {
      status: parsed.status,
      stdout: parsed.stdout,
      stderr: parsed.stderr,
      truncated: parsed.truncated,
      durationMs: res.durationMs,
      errorMessage: parsed.errorMessage,
      allPassed,
      passedCount,
      totalCount,
      cases: parsed.cases,
    };
  }
}

export const sharedPythonRuntime = new PythonRuntimeManager();
