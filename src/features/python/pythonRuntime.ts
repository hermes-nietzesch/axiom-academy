import type { LabInputTrial, LabTestCase } from '@curriculum/schemas/lesson.schema';
import { generateDynamicTrials } from './trialGenerator';
import type {
  GradePythonOptions,
  GradeTestResult,
  PyodideDownloadProgress,
  PythonExecutionResult,
  PythonExecutionStatus,
  PythonGradeResult,
  PythonRuntimeState,
  PythonRuntimeTimings,
  RunPythonOptions,
  WorkerOutboundMessage,
  WorkerRunRequest,
} from './types';

export type { PyodideDownloadProgress } from './types';

export interface WorkerLike {
  onmessage: ((event: MessageEvent<WorkerOutboundMessage>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage: (message: WorkerRunRequest & { trials?: Array<{ id: string; overrides: Record<string, unknown> }> }) => void;
  terminate: () => void;
}

export type WorkerFactory = (
  onProgress?: (progress: PyodideDownloadProgress) => void,
) => WorkerLike;

const DEFAULT_EXEC_TIMEOUT_MS = 5000;
const DEFAULT_INIT_TIMEOUT_MS = 45000;
const DEFAULT_MAX_OUTPUT_CHARS = 16384;
const RUNNER_CHANNEL = 'axiom-python-runner';
const MAX_INBOUND_PAYLOAD_CHARS = 512 * 1024;
const PYODIDE_BASE_PATH = '/pyodide/v0.29.5/';
const PYODIDE_ASSET_FILES = [
  'pyodide.mjs',
  'pyodide.asm.js',
  'pyodide.asm.wasm',
  'python_stdlib.zip',
  'pyodide-lock.json',
] as const;

const VALID_RUNTIME_STATES = new Set<PythonRuntimeState>([
  'idle',
  'loading',
  'ready',
  'running',
  'error',
]);

interface PyodideAssetBundle {
  mjs: ArrayBuffer;
  asmJs: ArrayBuffer;
  asmWasm: ArrayBuffer;
  stdlib: ArrayBuffer;
  lockJson: ArrayBuffer;
}

let cachedPyodideAssetsPromise: Promise<PyodideAssetBundle> | null = null;
const activeDownloadListeners = new Set<(progress: PyodideDownloadProgress) => void>();

export function resetPyodideAssetCache(): void {
  cachedPyodideAssetsPromise = null;
}

function emitDownloadProgress(progress: PyodideDownloadProgress): void {
  for (const listener of activeDownloadListeners) {
    listener(progress);
  }
}

async function fetchAssetBuffer(
  url: string,
  onProgress: (loaded: number, total: number | null) => void,
): Promise<ArrayBuffer> {
  const response = await fetch(url, { credentials: 'same-origin' });
  if (!response.ok) {
    throw new Error(`Failed to fetch self-hosted Pyodide asset ${url}: HTTP ${response.status}`);
  }

  const headerValue = response.headers?.get('Content-Length');
  const parsedLength = headerValue ? Number(headerValue) : NaN;
  const total = Number.isFinite(parsedLength) && parsedLength > 0 ? parsedLength : null;

  onProgress(0, total);

  const reader = response.body?.getReader();
  if (!reader) {
    const buffer = await response.arrayBuffer();
    onProgress(buffer.byteLength, total ?? buffer.byteLength);
    return buffer;
  }

  const chunks: Uint8Array[] = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.byteLength > 0) {
      chunks.push(value);
      loaded += value.byteLength;
      onProgress(loaded, total);
    }
  }

  const combined = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  onProgress(loaded, total ?? loaded);
  return combined.buffer;
}

function loadPyodideAssetBundle(
  onProgress?: (progress: PyodideDownloadProgress) => void,
): Promise<PyodideAssetBundle> {
  if (onProgress) {
    activeDownloadListeners.add(onProgress);
  }

  if (!cachedPyodideAssetsPromise) {
    const assetState = new Map<string, { loaded: number; total: number | null }>();
    for (const file of PYODIDE_ASSET_FILES) {
      assetState.set(file, { loaded: 0, total: null });
    }

    const reportAggregate = (currentAsset: string) => {
      let loadedBytes = 0;
      let totalBytes = 0;
      let allTotalsKnown = true;

      for (const entry of assetState.values()) {
        loadedBytes += entry.loaded;
        if (entry.total !== null && entry.total > 0) {
          totalBytes += entry.total;
        } else {
          allTotalsKnown = false;
        }
      }

      const percent =
        allTotalsKnown && totalBytes > 0
          ? Math.min(100, Math.round((loadedBytes / totalBytes) * 100))
          : null;

      emitDownloadProgress({
        loadedBytes,
        totalBytes,
        percent,
        currentAsset,
        phase: 'downloading',
      });
    };

    cachedPyodideAssetsPromise = Promise.all(
      PYODIDE_ASSET_FILES.map((filename) =>
        fetchAssetBuffer(`${PYODIDE_BASE_PATH}${filename}`, (loaded, total) => {
          assetState.set(filename, { loaded, total });
          reportAggregate(filename);
        }),
      ),
    )
      .then(([mjs, asmJs, asmWasm, stdlib, lockJson]) => {
        const totalLoaded =
          mjs.byteLength +
          asmJs.byteLength +
          asmWasm.byteLength +
          stdlib.byteLength +
          lockJson.byteLength;
        emitDownloadProgress({
          loadedBytes: totalLoaded,
          totalBytes: totalLoaded,
          percent: 100,
          currentAsset: 'pyodide.asm.wasm',
          phase: 'booting',
        });
        return {
          mjs,
          asmJs,
          asmWasm,
          stdlib,
          lockJson,
        };
      })
      .catch((err) => {
        cachedPyodideAssetsPromise = null;
        throw err;
      })
      .finally(() => {
        activeDownloadListeners.clear();
      });
  } else {
    void cachedPyodideAssetsPromise.then((bundle) => {
      if (!onProgress) return;
      const totalBytes =
        bundle.mjs.byteLength +
        bundle.asmJs.byteLength +
        bundle.asmWasm.byteLength +
        bundle.stdlib.byteLength +
        bundle.lockJson.byteLength;
      onProgress({
        loadedBytes: totalBytes,
        totalBytes,
        percent: 100,
        currentAsset: 'pyodide.asm.wasm',
        phase: 'booting',
      });
      activeDownloadListeners.delete(onProgress);
    });
  }

  return cachedPyodideAssetsPromise;
}

function cloneAssetBundle(bundle: PyodideAssetBundle): PyodideAssetBundle {
  return {
    mjs: bundle.mjs.slice(0),
    asmJs: bundle.asmJs.slice(0),
    asmWasm: bundle.asmWasm.slice(0),
    stdlib: bundle.stdlib.slice(0),
    lockJson: bundle.lockJson.slice(0),
  };
}

function createCryptoToken(prefix?: string): string {
  let token: string;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    token = crypto.randomUUID();
  } else if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  } else {
    throw new Error('Cryptographic random number generator is required for grading security.');
  }
  return prefix ? `${prefix}-${token}` : token;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function evaluateTrialSnapshot(
  trial: LabInputTrial,
  rawTrial: unknown,
  options: { hideDetails?: boolean } = {},
): GradeTestResult {
  const hideDetails = options.hideDetails !== false;
  if (!isRecord(rawTrial) || typeof rawTrial.status !== 'string') {
    return {
      id: trial.id,
      label: trial.label,
      passed: false,
      message: 'Malformed trial execution snapshot.',
      hintOnFail: trial.hintOnFail,
    };
  }
  if (rawTrial.status !== 'ok') {
    const rawErr =
      typeof rawTrial.errorMessage === 'string' && rawTrial.errorMessage
        ? rawTrial.errorMessage
        : `Execution ended with ${rawTrial.status}`;
    const safeErrorType = rawErr.split(':')[0]?.trim() || rawTrial.status;
    return {
      id: trial.id,
      label: trial.label,
      passed: false,
      message: hideDetails
        ? `Varied-input check failed (${rawTrial.status}: ${safeErrorType}). Compute dynamically from the starting input variables instead of fixed values or lookup tables.`
        : `Trial failed (${rawTrial.status}): ${rawErr}`,
      hintOnFail: trial.hintOnFail,
    };
  }

  const snapshot = rawTrial.snapshot;
  if (!isRecord(snapshot) || !isRecord(snapshot.vars)) {
    return {
      id: trial.id,
      label: trial.label,
      passed: false,
      message: 'Missing variable snapshot from isolated execution.',
      hintOnFail: trial.hintOnFail,
    };
  }

  const vars = snapshot.vars;
  for (const [varName, expected] of Object.entries(trial.expectedVars)) {
    const actual = vars[varName];
    if (!isRecord(actual) || typeof actual.type !== 'string') {
      return {
        id: trial.id,
        label: trial.label,
        passed: false,
        message: `Expected variable '${varName}' to be defined (${expected.type}).`,
        hintOnFail: trial.hintOnFail,
      };
    }
    if (actual.type !== expected.type) {
      return {
        id: trial.id,
        label: trial.label,
        passed: false,
        message: `Variable '${varName}' has type ${actual.type}, expected ${expected.type}.`,
        hintOnFail: trial.hintOnFail,
      };
    }
    if (expected.type === 'float') {
      if (actual.nonFinite || typeof actual.value !== 'number') {
        return {
          id: trial.id,
          label: trial.label,
          passed: false,
          message: hideDetails
            ? `Varied-input check failed: variable '${varName}' evaluated to a non-finite float on fresh inputs.`
            : `Variable '${varName}' is non-finite (${String(actual.value)}), expected ${String(expected.value)}.`,
          hintOnFail: trial.hintOnFail,
        };
      }
      const tolerance = expected.tolerance ?? 1e-6;
      if (Math.abs(actual.value - Number(expected.value)) > tolerance) {
        return {
          id: trial.id,
          label: trial.label,
          passed: false,
          message: hideDetails
            ? `Varied-input check failed: '${varName}' did not match the computed result for fresh inputs. Compute from the input variables (each declared on its own line) rather than hardcoded values or lookup tables.`
            : `Expected ${varName} == ${String(expected.value)} (got ${String(actual.value)} — check that your code computes from inputs rather than hardcoded numbers).`,
          hintOnFail: trial.hintOnFail,
        };
      }
    } else if (actual.value !== expected.value) {
      return {
        id: trial.id,
        label: trial.label,
        passed: false,
        message: hideDetails
          ? `Varied-input check failed: '${varName}' did not match the computed result for fresh inputs. Compute dynamically from the input variables rather than hardcoded values or lookup tables.`
          : `Expected ${varName} == ${JSON.stringify(expected.value)} (got ${JSON.stringify(actual.value)} — check that your code computes from inputs rather than hardcoded numbers).`,
        hintOnFail: trial.hintOnFail,
      };
    }
  }

  if (typeof trial.expectedStdout === 'string') {
    const actualStdout = typeof snapshot.stdout === 'string' ? snapshot.stdout.trim() : '';
    if (actualStdout !== trial.expectedStdout.trim()) {
      return {
        id: trial.id,
        label: trial.label,
        passed: false,
        message: hideDetails
          ? 'Varied-input check failed: printed stdout did not match the computed result for fresh inputs.'
          : `Expected printed output '${trial.expectedStdout.trim()}', got '${actualStdout}'.`,
        hintOnFail: trial.hintOnFail,
      };
    }
  }

  return {
    id: trial.id,
    label: trial.label,
    passed: true,
    message: 'Passed',
    hintOnFail: trial.hintOnFail,
  };
}

/**
 * Sandboxed browser transport loading `/python-runner.html` inside an
 * opaque-origin `<iframe sandbox="allow-scripts">` (never `allow-same-origin`).
 * Parent caches self-hosted Pyodide v0.29.5 assets in memory and transfers
 * clones via validated `postMessage` frames.
 */
export class IframePythonRunner implements WorkerLike {
  onmessage: ((event: MessageEvent<WorkerOutboundMessage>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;

  private readonly iframe: HTMLIFrameElement;
  private readonly sessionToken: string;
  private readonly messageHandler: (event: MessageEvent) => void;
  private readonly onProgress?: (progress: PyodideDownloadProgress) => void;
  private bootstrapped = false;
  private readyForRequests = false;
  private terminated = false;
  private queuedRequests: Array<
    WorkerRunRequest & { trials?: Array<{ id: string; overrides: Record<string, unknown> }> }
  > = [];

  constructor(onProgress?: (progress: PyodideDownloadProgress) => void) {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      throw new Error('IframePythonRunner requires a browser DOM environment.');
    }

    this.onProgress = onProgress;

    this.sessionToken = createCryptoToken('sess');
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.tabIndex = -1;
    iframe.title = 'AXIOM Isolated Python Sandbox';
    iframe.style.display = 'none';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.position = 'absolute';
    iframe.style.left = '-9999px';
    iframe.src = '/python-runner.html';
    this.iframe = iframe;

    this.messageHandler = (event: MessageEvent) => {
      this.handleWindowMessage(event);
    };
    window.addEventListener('message', this.messageHandler);
    document.body.appendChild(iframe);
  }

  private handleWindowMessage(event: MessageEvent): void {
    if (this.terminated) return;
    if (event.source !== this.iframe.contentWindow) return;
    // Opaque sandbox="allow-scripts" iframe must always present serialized origin "null"
    if (event.origin !== 'null') return;
    if (!isRecord(event.data) || event.data.channel !== RUNNER_CHANNEL) return;

    const data = event.data;
    if (data.type === 'iframe_ready') {
      if (this.bootstrapped) return;
      this.bootstrapped = true;
      void this.bootstrapSandbox();
      return;
    }

    if (data.sessionToken !== this.sessionToken) {
      return;
    }

    if (data.type === 'worker_crash') {
      const crashMessage =
        typeof data.message === 'string' && data.message
          ? data.message.slice(0, 4096)
          : 'Python worker crashed unexpectedly.';
      this.onerror?.({ message: crashMessage } as ErrorEvent);
      return;
    }

    const validated = this.parseOutboundMessage(data);
    if (!validated) return;

    this.onmessage?.({ data: validated } as MessageEvent<WorkerOutboundMessage>);
  }

  private parseOutboundMessage(data: Record<string, unknown>): WorkerOutboundMessage | null {
    if (data.type === 'status') {
      if (typeof data.state !== 'string' || !VALID_RUNTIME_STATES.has(data.state as PythonRuntimeState)) {
        return null;
      }
      return {
        type: 'status',
        state: data.state as PythonRuntimeState,
        detail: typeof data.detail === 'string' ? data.detail.slice(0, 512) : undefined,
      };
    }

    if (data.type === 'result') {
      if (
        typeof data.requestId !== 'string' ||
        typeof data.payloadJson !== 'string' ||
        data.payloadJson.length > MAX_INBOUND_PAYLOAD_CHARS ||
        typeof data.durationMs !== 'number' ||
        !Number.isFinite(data.durationMs) ||
        data.durationMs < 0
      ) {
        return null;
      }
      return {
        type: 'result',
        requestId: data.requestId,
        payloadJson: data.payloadJson,
        durationMs: data.durationMs,
      };
    }

    if (data.type === 'error') {
      if (
        typeof data.requestId !== 'string' ||
        typeof data.message !== 'string' ||
        typeof data.durationMs !== 'number' ||
        !Number.isFinite(data.durationMs) ||
        data.durationMs < 0
      ) {
        return null;
      }
      return {
        type: 'error',
        requestId: data.requestId,
        message: data.message.slice(0, 4096),
        durationMs: data.durationMs,
      };
    }

    return null;
  }

  private async bootstrapSandbox(): Promise<void> {
    try {
      const bundle = await loadPyodideAssetBundle((progress) => {
        if (!this.terminated) {
          this.onProgress?.(progress);
        }
      });
      if (this.terminated || !this.iframe.contentWindow) return;
      const cloned = cloneAssetBundle(bundle);
      this.iframe.contentWindow.postMessage(
        {
          channel: RUNNER_CHANNEL,
          type: 'bootstrap',
          sessionToken: this.sessionToken,
          assets: cloned,
        },
        '*',
        [cloned.mjs, cloned.asmJs, cloned.asmWasm, cloned.stdlib, cloned.lockJson],
      );
      this.readyForRequests = true;
      const pending = this.queuedRequests.splice(0, this.queuedRequests.length);
      for (const req of pending) {
        this.dispatchToIframe(req);
      }
    } catch (err) {
      if (this.terminated) return;
      const message =
        err instanceof Error ? err.message : 'Failed to initialize sandboxed Python runner.';
      this.onerror?.({ message } as ErrorEvent);
    }
  }

  private dispatchToIframe(
    req: WorkerRunRequest & { trials?: Array<{ id: string; overrides: Record<string, unknown> }> },
  ): void {
    if (this.terminated || !this.iframe.contentWindow) return;
    this.iframe.contentWindow.postMessage(
      {
        channel: RUNNER_CHANNEL,
        sessionToken: this.sessionToken,
        type: req.type,
        requestId: req.requestId,
        code: req.code,
        tests: req.tests,
        constraints: req.constraints,
        trials: req.trials,
        maxOutputChars: req.maxOutputChars,
      },
      '*',
    );
  }

  postMessage(
    message: WorkerRunRequest & { trials?: Array<{ id: string; overrides: Record<string, unknown> }> },
  ): void {
    if (this.terminated) return;
    if (!this.readyForRequests) {
      this.queuedRequests.push(message);
      return;
    }
    this.dispatchToIframe(message);
  }

  terminate(): void {
    if (this.terminated) return;
    this.terminated = true;
    this.readyForRequests = false;
    this.queuedRequests = [];
    this.onmessage = null;
    this.onerror = null;
    window.removeEventListener('message', this.messageHandler);
    this.iframe.src = 'about:blank';
    this.iframe.remove();
  }
}

type StateListener = (
  state: PythonRuntimeState,
  detail?: string,
  downloadProgress?: PyodideDownloadProgress | null,
) => void;

interface PendingRequest {
  requestId: string;
  requestType: WorkerRunRequest['type'];
  mode: 'run' | 'grade';
  targetWorker: WorkerLike;
  startedAt: number;
  wasWarm: boolean;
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
 * Manages isolated Python 3 execution with:
 * - Lazy initialization (no WASM downloaded until first run/grade)
 * - Sandboxed opaque-origin iframe + CSP worker transport in browsers (and pluggable WorkerFactory for tests)
 * - Fresh interpreter per `gradeLab(...)` call to prevent interpreter poisoning (H-2)
 * - Separate init and exec timeouts, clearing `initTimer` as soon as execution starts (L-4)
 * - Measurable streaming asset download progress and `retryInit()` recovery
 * - Immediate manual `stop()` and automatic crash recovery
 */
export class PythonRuntimeManager {
  private worker: WorkerLike | null = null;
  private gradingWorker: WorkerLike | null = null;
  private workerFactory: WorkerFactory;
  private state: PythonRuntimeState = 'idle';
  private detail = 'Python runtime idle (loads on first Run)';
  private downloadProgress: PyodideDownloadProgress | null = null;
  private listeners = new Set<StateListener>();
  private pending: PendingRequest | null = null;
  private usedRequestIds = new Set<string>();

  private coldInitMs: number | null = null;
  private warmRunMs: number | null = null;
  private lastRunMs: number | null = null;

  constructor(workerFactory?: WorkerFactory) {
    this.workerFactory = workerFactory ?? ((onProgress) => new IframePythonRunner(onProgress));
  }

  getState(): { state: PythonRuntimeState; detail: string; hasWorker: boolean } {
    return {
      state: this.state,
      detail: this.detail,
      hasWorker: this.worker !== null || this.gradingWorker !== null,
    };
  }

  getDownloadProgress(): PyodideDownloadProgress | null {
    return this.downloadProgress;
  }

  getTimings(): PythonRuntimeTimings {
    return {
      coldInitMs: this.coldInitMs,
      warmRunMs: this.warmRunMs,
      lastRunMs: this.lastRunMs,
    };
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.state, this.detail, this.downloadProgress);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setDownloadProgress(progress: PyodideDownloadProgress | null): void {
    this.downloadProgress = progress;
    if (progress && this.state === 'loading') {
      this.detail =
        progress.phase === 'booting'
          ? 'Booting Pyodide WebAssembly runtime...'
          : progress.percent !== null
            ? `Downloading ${progress.currentAsset} (${progress.percent}%)...`
            : `Downloading ${progress.currentAsset}...`;
    }
    for (const listener of this.listeners) {
      listener(this.state, this.detail, this.downloadProgress);
    }
  }

  private setState(state: PythonRuntimeState, detail?: string): void {
    this.state = state;
    if (state !== 'loading') {
      this.downloadProgress = null;
    }
    if (detail !== undefined) {
      this.detail = detail;
    }
    for (const listener of this.listeners) {
      listener(this.state, this.detail, this.downloadProgress);
    }
  }

  private attachWorkerHandlers(worker: WorkerLike, mode: 'run' | 'grade'): void {
    worker.onmessage = (event: MessageEvent<WorkerOutboundMessage>) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'status') {
        this.setState(msg.state, msg.detail);

        if (this.pending && this.pending.targetWorker === worker) {
          if (msg.state === 'running' || msg.state === 'ready') {
            if (this.pending.initTimer !== null) {
              this.clearInitTimer(this.pending);
              if (!this.pending.wasWarm && this.coldInitMs === null) {
                this.coldInitMs = Math.max(0, Math.round(performance.now() - this.pending.startedAt));
              }
            }
          }
          if (msg.state === 'running' && !this.pending.execTimer) {
            this.armExecTimer(this.pending);
          }
        }
        return;
      }

      if (
        !this.pending ||
        this.pending.targetWorker !== worker ||
        typeof msg.requestId !== 'string' ||
        msg.requestId !== this.pending.requestId
      ) {
        return;
      }

      const active = this.pending;
      this.clearTimers(active);
      this.pending = null;

      if (mode === 'grade') {
        this.terminateGradingWorker();
      }

      if (msg.type === 'result') {
        if (active.requestType !== 'init') {
          this.lastRunMs = msg.durationMs;
          if (active.wasWarm && mode === 'run') {
            this.warmRunMs = msg.durationMs;
          }
        }
        if (mode === 'grade') {
          this.setState(
            this.worker ? 'ready' : 'idle',
            this.worker ? 'Grading complete' : 'Grading complete (isolated runtime disposed)',
          );
        } else {
          this.setState(
            'ready',
            active.requestType === 'init' ? 'Python 3 runtime ready' : 'Execution complete',
          );
        }
        active.resolve({
          kind: 'ok',
          payloadJson: msg.payloadJson,
          durationMs: msg.durationMs,
        });
      } else if (msg.type === 'error') {
        if (mode === 'run') {
          this.terminateRunWorker();
        }
        this.setState('error', msg.message);
        active.resolve({
          kind: 'worker_error',
          errorMessage: msg.message,
          durationMs: msg.durationMs,
        });
      }
    };

    worker.onerror = (err: ErrorEvent) => {
      const message = err?.message || 'Python worker crashed unexpectedly.';
      if (this.pending && this.pending.targetWorker === worker) {
        const active = this.pending;
        this.clearTimers(active);
        this.pending = null;
        this.terminateWorkerRef(worker, mode);
        this.setState('error', message);
        active.resolve({
          kind: 'worker_error',
          errorMessage: message,
          durationMs: 0,
        });
      } else {
        this.terminateWorkerRef(worker, mode);
        this.setState('error', message);
      }
    };
  }

  private ensureRunWorker(): WorkerLike {
    if (this.worker) return this.worker;
    const worker = this.workerFactory((progress) => {
      if (this.worker === worker) {
        this.setDownloadProgress(progress);
      }
    });
    this.attachWorkerHandlers(worker, 'run');
    this.worker = worker;
    return worker;
  }

  private spawnFreshGradingWorker(): WorkerLike {
    this.terminateGradingWorker();
    const worker = this.workerFactory((progress) => {
      if (this.gradingWorker === worker) {
        this.setDownloadProgress(progress);
      }
    });
    this.attachWorkerHandlers(worker, 'grade');
    this.gradingWorker = worker;
    return worker;
  }

  private clearInitTimer(req: PendingRequest): void {
    if (req.initTimer !== null) {
      clearTimeout(req.initTimer);
      req.initTimer = null;
    }
  }

  private clearTimers(req: PendingRequest): void {
    this.clearInitTimer(req);
    if (req.execTimer !== null) {
      clearTimeout(req.execTimer);
      req.execTimer = null;
    }
  }

  private armExecTimer(req: PendingRequest): void {
    if (req.execTimer !== null) return;
    req.execTimer = setTimeout(() => {
      if (this.pending?.requestId !== req.requestId) return;
      this.clearTimers(req);
      this.pending = null;
      this.terminateWorkerRef(req.targetWorker, req.mode);
      this.setState('idle', `Execution timed out after ${req.execTimeoutMs} ms; worker terminated.`);
      req.resolve({
        kind: 'timeout',
        errorMessage: `Execution timed out after ${req.execTimeoutMs} ms (possible infinite loop). Worker terminated cleanly.`,
        durationMs: req.execTimeoutMs,
      });
    }, req.execTimeoutMs);
  }

  private terminateWorkerRef(worker: WorkerLike, mode: 'run' | 'grade'): void {
    worker.onmessage = null;
    worker.onerror = null;
    worker.terminate();
    if (mode === 'run' && this.worker === worker) {
      this.worker = null;
    }
    if (mode === 'grade' && this.gradingWorker === worker) {
      this.gradingWorker = null;
    }
  }

  private terminateRunWorker(): void {
    if (this.worker) {
      this.terminateWorkerRef(this.worker, 'run');
    }
  }

  private terminateGradingWorker(): void {
    if (this.gradingWorker) {
      this.terminateWorkerRef(this.gradingWorker, 'grade');
    }
  }

  /**
   * Immediately aborts the active execution (if any) by terminating the active worker.
   */
  stop(reason = 'Execution stopped by learner; worker terminated.'): void {
    if (this.pending) {
      const active = this.pending;
      this.clearTimers(active);
      this.pending = null;
      this.terminateWorkerRef(active.targetWorker, active.mode);
      this.setState('idle', reason);
      active.resolve({
        kind: 'stopped',
        errorMessage: reason,
        durationMs: 0,
      });
      return;
    }
    if (this.worker || this.gradingWorker) {
      this.terminateRunWorker();
      this.terminateGradingWorker();
      this.setState('idle', reason);
    }
  }

  /**
   * Resets any failed asset cache or error state and cleanly re-initializes
   * the persistent Python 3 runner so learners can recover from slow or
   * interrupted networks.
   */
  async retryInit(options: Pick<RunPythonOptions, 'initTimeoutMs'> = {}): Promise<void> {
    this.stop('Resetting Python 3 runtime...');
    resetPyodideAssetCache();
    this.coldInitMs = null;
    this.downloadProgress = null;

    const initTimeoutMs = options.initTimeoutMs ?? DEFAULT_INIT_TIMEOUT_MS;
    await this.sendWorkerRequest(
      { type: 'init' },
      'run',
      DEFAULT_EXEC_TIMEOUT_MS,
      initTimeoutMs,
    );
  }

  private sendWorkerRequest(
    request: Omit<WorkerRunRequest, 'requestId'> & {
      trials?: Array<{ id: string; overrides: Record<string, unknown> }>;
    },
    mode: 'run' | 'grade',
    execTimeoutMs: number,
    initTimeoutMs: number,
  ) {
    if (this.pending) {
      this.stop('Superseded by new execution request.');
    }

    let requestId = createCryptoToken('req');
    while (this.usedRequestIds.has(requestId)) {
      requestId = createCryptoToken('req');
    }
    this.usedRequestIds.add(requestId);
    const wasWarm = mode === 'run' && this.worker !== null && this.state === 'ready';
    const targetWorker =
      mode === 'grade' ? this.spawnFreshGradingWorker() : this.ensureRunWorker();

    if (wasWarm) {
      this.setState('running', 'Executing Python 3...');
    } else {
      this.setState(
        'loading',
        mode === 'grade'
          ? 'Spawning isolated grading runtime...'
          : 'Initializing Python 3 worker...',
      );
    }

    return new Promise<{
      kind: 'ok' | 'timeout' | 'stopped' | 'worker_error';
      payloadJson?: string;
      errorMessage?: string;
      durationMs: number;
    }>((resolve) => {
      const pending: PendingRequest = {
        requestId,
        requestType: request.type,
        mode,
        targetWorker,
        startedAt: performance.now(),
        wasWarm,
        execTimeoutMs,
        initTimeoutMs,
        execTimer: null,
        initTimer: null,
        resolve,
      };
      this.pending = pending;

      if (!wasWarm) {
        pending.initTimer = setTimeout(() => {
          if (this.pending?.requestId !== requestId) return;
          this.clearTimers(pending);
          this.pending = null;
          this.terminateWorkerRef(targetWorker, mode);
          this.setState('error', 'Python runtime initialization timed out.');
          resolve({
            kind: 'timeout',
            errorMessage: `Python runtime initialization exceeded ${initTimeoutMs} ms.`,
            durationMs: initTimeoutMs,
          });
        }, initTimeoutMs);
      } else {
        this.armExecTimer(pending);
      }

      targetWorker.postMessage({ ...request, requestId });
    });
  }

  async runCode(code: string, options: RunPythonOptions = {}): Promise<PythonExecutionResult> {
    const timeoutMs = options.timeoutMs ?? DEFAULT_EXEC_TIMEOUT_MS;
    const initTimeoutMs = options.initTimeoutMs ?? DEFAULT_INIT_TIMEOUT_MS;
    const maxOutputChars = options.maxOutputChars ?? DEFAULT_MAX_OUTPUT_CHARS;

    const res = await this.sendWorkerRequest(
      { type: 'run', code, maxOutputChars },
      'run',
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

    try {
      const parsed = JSON.parse(res.payloadJson) as {
        status: 'ok' | 'syntax_error' | 'runtime_error';
        stdout: string;
        stderr: string;
        truncated: boolean;
        errorMessage?: string;
      };

      return {
        status: parsed.status,
        stdout: typeof parsed.stdout === 'string' ? parsed.stdout : '',
        stderr: typeof parsed.stderr === 'string' ? parsed.stderr : '',
        truncated: Boolean(parsed.truncated),
        durationMs: res.durationMs,
        errorMessage: typeof parsed.errorMessage === 'string' ? parsed.errorMessage : undefined,
      };
    } catch {
      return {
        status: 'worker_error',
        stdout: '',
        stderr: 'Malformed execution result from Python runner.',
        truncated: false,
        durationMs: res.durationMs,
        errorMessage: 'Malformed execution result from Python runner.',
      };
    }
  }

  private buildAbortedGradeResult(
    tests: LabTestCase[],
    status: PythonExecutionStatus,
    errorMessage: string,
    durationMs: number,
    stdout = '',
    stderr = errorMessage,
    truncated = false,
    inputTrials: LabInputTrial[] = [],
  ): PythonGradeResult {
    const skippedCases: GradeTestResult[] = [
      ...tests.map((t) => ({
        id: t.id,
        label: t.label,
        passed: false,
        message: errorMessage,
        hintOnFail: t.hintOnFail,
      })),
      ...inputTrials.map((tr) => ({
        id: tr.id,
        label: tr.label,
        passed: false,
        message: errorMessage,
        hintOnFail: tr.hintOnFail,
      })),
    ];
    return {
      status,
      stdout,
      stderr,
      truncated,
      durationMs,
      errorMessage,
      integrityViolation: status === 'integrity_flagged' ? errorMessage : undefined,
      constraintViolation: status === 'constraint_violation' ? errorMessage : undefined,
      allPassed: false,
      passedCount: 0,
      totalCount: skippedCases.length,
      cases: skippedCases,
    };
  }

  /**
   * Executes deterministic grading in a fresh Pyodide instance (H-2) with
   * AST policy enforcement, separate learner/grader calls, per-case namespace
   * isolation (P-3/P-3b), and trusted parent-JS snapshot evaluation for varied trials.
   */
  async gradeLab(code: string, options: GradePythonOptions): Promise<PythonGradeResult> {
    const timeoutMs = options.timeoutMs ?? DEFAULT_EXEC_TIMEOUT_MS;
    const initTimeoutMs = options.initTimeoutMs ?? DEFAULT_INIT_TIMEOUT_MS;
    const maxOutputChars = options.maxOutputChars ?? DEFAULT_MAX_OUTPUT_CHARS;

    const canonicalTests = options.tests;
    const trialSeed = options.trialGenerator
      ? options.trialSeed ?? createCryptoToken('trial')
      : undefined;
    const inputTrials = options.trialGenerator
      ? generateDynamicTrials(options.trialGenerator, trialSeed!)
      : options.inputTrials ?? [];
    const hideTrialDetails = options.revealTrialDetails !== true;
    if (canonicalTests.length === 0) {
      return this.buildAbortedGradeResult(
        canonicalTests,
        'worker_error',
        'No canonical test cases provided.',
        0,
        '',
        'No canonical test cases provided.',
        false,
        inputTrials,
      );
    }

    const res = await this.sendWorkerRequest(
      {
        type: 'grade',
        code,
        tests: canonicalTests.map((t) => ({ id: t.id, code: t.code })),
        constraints: options.constraints,
        trials: inputTrials.map((tr) => ({ id: tr.id, overrides: tr.overrides })),
        maxOutputChars,
      },
      'grade',
      timeoutMs,
      initTimeoutMs,
    );

    if (res.kind !== 'ok' || !res.payloadJson) {
      return this.buildAbortedGradeResult(
        canonicalTests,
        res.kind === 'ok' ? 'worker_error' : res.kind,
        res.errorMessage ?? 'Execution aborted.',
        res.durationMs,
        '',
        res.errorMessage ?? 'Execution aborted.',
        false,
        inputTrials,
      );
    }

    let parsed: {
      status?: unknown;
      stdout?: unknown;
      stderr?: unknown;
      truncated?: unknown;
      errorMessage?: unknown;
      integrityViolation?: unknown;
      constraintViolation?: unknown;
      cases?: unknown;
      trialSnapshots?: unknown;
    };

    try {
      parsed = JSON.parse(res.payloadJson) as typeof parsed;
    } catch {
      return this.buildAbortedGradeResult(
        canonicalTests,
        'worker_error',
        'Malformed grading payload returned by Python runner.',
        res.durationMs,
        '',
        'Malformed grading payload returned by Python runner.',
        false,
        inputTrials,
      );
    }

    const status =
      parsed.status === 'ok' ||
      parsed.status === 'syntax_error' ||
      parsed.status === 'runtime_error' ||
      parsed.status === 'integrity_flagged' ||
      parsed.status === 'constraint_violation'
        ? parsed.status
        : null;
    const stdout = typeof parsed.stdout === 'string' ? parsed.stdout : '';
    const stderr = typeof parsed.stderr === 'string' ? parsed.stderr : '';
    const truncated = Boolean(parsed.truncated);
    const errorMessage =
      typeof parsed.errorMessage === 'string' ? parsed.errorMessage : undefined;
    const integrityViolation =
      typeof parsed.integrityViolation === 'string' ? parsed.integrityViolation : undefined;
    const constraintViolation =
      typeof parsed.constraintViolation === 'string' ? parsed.constraintViolation : undefined;

    if (status === 'integrity_flagged' || status === 'constraint_violation') {
      const flagMsg =
        integrityViolation ||
        constraintViolation ||
        errorMessage ||
        (status === 'integrity_flagged'
          ? 'Integrity check flagged.'
          : 'Exercise syntax constraint violated.');
      return this.buildAbortedGradeResult(
        canonicalTests,
        status,
        flagMsg,
        res.durationMs,
        stdout,
        stderr || flagMsg,
        truncated,
        inputTrials,
      );
    }

    if (!status || !Array.isArray(parsed.cases) || parsed.cases.length !== canonicalTests.length) {
      return this.buildAbortedGradeResult(
        canonicalTests,
        'integrity_flagged',
        'Grading integrity check failed: returned test case count mismatched canonical suite.',
        res.durationMs,
        stdout,
        stderr || 'Grading integrity check failed.',
        truncated,
        inputTrials,
      );
    }

    const validatedCases: GradeTestResult[] = [];
    const seenIds = new Set<string>();

    for (let i = 0; i < canonicalTests.length; i += 1) {
      const canonical = canonicalTests[i];
      const rawCase = parsed.cases[i];
      if (
        !isRecord(rawCase) ||
        typeof rawCase.id !== 'string' ||
        rawCase.id !== canonical.id ||
        seenIds.has(rawCase.id) ||
        typeof rawCase.passed !== 'boolean'
      ) {
        return this.buildAbortedGradeResult(
          canonicalTests,
          'integrity_flagged',
          'Grading integrity check failed: returned test case IDs mismatched canonical suite.',
          res.durationMs,
          stdout,
          stderr || 'Grading integrity check failed.',
          truncated,
          inputTrials,
        );
      }
      seenIds.add(rawCase.id);
      validatedCases.push({
        id: canonical.id,
        label: canonical.label,
        passed: status === 'ok' ? rawCase.passed : false,
        message:
          typeof rawCase.message === 'string'
            ? rawCase.message
            : rawCase.passed
              ? 'Passed'
              : 'Failed',
        hintOnFail: canonical.hintOnFail,
      });
    }

    if (inputTrials.length > 0) {
      if (status !== 'ok') {
        for (const trial of inputTrials) {
          validatedCases.push({
            id: trial.id,
            label: trial.label,
            passed: false,
            message: `Skipped due to ${status}: ${errorMessage ?? 'Execution failed'}`,
            hintOnFail: trial.hintOnFail,
          });
        }
      } else {
        const snapshots = Array.isArray(parsed.trialSnapshots) ? parsed.trialSnapshots : [];
        const snapshotById = new Map<string, unknown>();
        for (const s of snapshots) {
          if (isRecord(s) && typeof s.id === 'string') {
            snapshotById.set(s.id, s);
          }
        }
        for (const trial of inputTrials) {
          validatedCases.push(
            evaluateTrialSnapshot(trial, snapshotById.get(trial.id), {
              hideDetails: hideTrialDetails,
            }),
          );
        }
      }
    }

    const passedCount = validatedCases.filter((c) => c.passed).length;
    const totalCount = validatedCases.length;
    const allPassed = status === 'ok' && totalCount > 0 && passedCount === totalCount;

    return {
      status,
      stdout,
      stderr,
      truncated,
      durationMs: res.durationMs,
      errorMessage,
      allPassed,
      passedCount,
      totalCount,
      cases: validatedCases,
      gradingChannel: inputTrials.length > 0 ? 'snapshot_trusted_js' : 'isolated_test_call',
      trialSeed,
    };
  }
}

export const sharedPythonRuntime = new PythonRuntimeManager();
