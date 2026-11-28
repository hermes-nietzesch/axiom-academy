/// <reference lib="webworker" />

import type {
  WorkerOutboundMessage,
  WorkerRunRequest,
} from '../features/python/types';

// Pinned Pyodide 0.29.5 WebAssembly distribution (Python 3.13 runtime).
const PYODIDE_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v0.29.5/full/';

interface PyodideInstance {
  runPythonAsync: (code: string) => Promise<unknown>;
}

let pyodidePromise: Promise<PyodideInstance> | null = null;

function post(message: WorkerOutboundMessage): void {
  self.postMessage(message);
}

async function ensurePyodide(): Promise<PyodideInstance> {
  if (!pyodidePromise) {
    post({
      type: 'status',
      state: 'loading',
      detail: 'Loading Python 3 WebAssembly runtime (v0.29.5)...',
    });
    pyodidePromise = (async () => {
      const mod = (await import(
        /* @vite-ignore */ `${PYODIDE_INDEX_URL}pyodide.mjs`
      )) as {
        loadPyodide: (opts: { indexURL: string }) => Promise<PyodideInstance>;
      };
      const instance = await mod.loadPyodide({ indexURL: PYODIDE_INDEX_URL });
      post({
        type: 'status',
        state: 'ready',
        detail: 'Python 3 runtime ready',
      });
      return instance;
    })().catch((err) => {
      pyodidePromise = null;
      throw err;
    });
  }
  return pyodidePromise;
}

self.onmessage = async (event: MessageEvent<WorkerRunRequest>) => {
  const { type, requestId, script } = event.data;
  const startedAt = performance.now();

  try {
    const pyodide = await ensurePyodide();

    if (type === 'init') {
      post({
        type: 'result',
        requestId,
        payloadJson: JSON.stringify({ status: 'ok' }),
        durationMs: Math.round(performance.now() - startedAt),
      });
      return;
    }

    if (!script) {
      throw new Error('Missing Python execution script.');
    }

    post({ type: 'status', state: 'running', detail: 'Executing Python 3...' });
    const execStart = performance.now();
    const rawResult = await pyodide.runPythonAsync(script);
    const payloadJson = typeof rawResult === 'string' ? rawResult : String(rawResult);
    const durationMs = Math.round(performance.now() - execStart);

    post({ type: 'status', state: 'ready', detail: 'Execution finished' });
    post({
      type: 'result',
      requestId,
      payloadJson,
      durationMs,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    post({ type: 'status', state: 'error', detail: message });
    post({
      type: 'error',
      requestId,
      message,
      durationMs: Math.round(performance.now() - startedAt),
    });
  }
};
