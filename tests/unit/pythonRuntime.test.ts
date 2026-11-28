import { describe, expect, it, vi } from 'vitest';
import {
  PythonRuntimeManager,
  type WorkerLike,
} from '@/features/python/pythonRuntime';
import type { WorkerOutboundMessage, WorkerRunRequest } from '@/features/python/types';

class MockWorker implements WorkerLike {
  onmessage: ((event: MessageEvent<WorkerOutboundMessage>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  terminated = false;
  requests: WorkerRunRequest[] = [];
  behavior: 'normal' | 'hang' = 'normal';

  postMessage(req: WorkerRunRequest) {
    this.requests.push(req);
    setTimeout(() => {
      if (this.terminated) return;
      this.onmessage?.({
        data: { type: 'status', state: 'running', detail: 'Running' },
      } as MessageEvent<WorkerOutboundMessage>);

      if (this.behavior === 'hang') {
        return; // Simulate infinite loop
      }

      setTimeout(() => {
        if (this.terminated) return;
        this.onmessage?.({
          data: {
            type: 'result',
            requestId: req.requestId,
            durationMs: 12,
            payloadJson: JSON.stringify({
              status: 'ok',
              stdout: 'hello\n',
              stderr: '',
              truncated: false,
            }),
          },
        } as MessageEvent<WorkerOutboundMessage>);
      }, 10);
    }, 5);
  }

  terminate() {
    this.terminated = true;
  }
}

describe('PythonRuntimeManager isolation, lazy load, stop, and timeout', () => {
  it('initializes lazily only on first execution', async () => {
    const workers: MockWorker[] = [];
    const manager = new PythonRuntimeManager(() => {
      const w = new MockWorker();
      workers.push(w);
      return w;
    });

    expect(manager.getState().hasWorker).toBe(false);
    expect(manager.getState().state).toBe('idle');
    expect(workers).toHaveLength(0);

    const res = await manager.runCode('print("hello")');
    expect(workers).toHaveLength(1);
    expect(res.status).toBe('ok');
    expect(res.stdout).toBe('hello\n');
    expect(manager.getState().state).toBe('ready');
  });

  it('terminates worker on timeout and recovers cleanly with a fresh worker on next run', async () => {
    const workers: MockWorker[] = [];
    const manager = new PythonRuntimeManager(() => {
      const w = new MockWorker();
      w.behavior = workers.length === 0 ? 'hang' : 'normal';
      workers.push(w);
      return w;
    });

    const timeoutRes = await manager.runCode('while True: pass', { timeoutMs: 40 });
    expect(timeoutRes.status).toBe('timeout');
    expect(workers[0].terminated).toBe(true);
    expect(manager.getState().hasWorker).toBe(false);

    const nextRes = await manager.runCode('print("recovered")');
    expect(workers).toHaveLength(2);
    expect(nextRes.status).toBe('ok');
    expect(nextRes.stdout).toBe('hello\n');
  });

  it('terminates worker immediately on manual stop()', async () => {
    const workers: MockWorker[] = [];
    const manager = new PythonRuntimeManager(() => {
      const w = new MockWorker();
      w.behavior = 'hang';
      workers.push(w);
      return w;
    });

    const promise = manager.runCode('while True: pass', { timeoutMs: 5000 });
    await vi.waitFor(() => expect(workers).toHaveLength(1));

    manager.stop();
    const res = await promise;
    expect(res.status).toBe('stopped');
    expect(workers[0].terminated).toBe(true);
    expect(manager.getState().state).toBe('idle');
  });
});
