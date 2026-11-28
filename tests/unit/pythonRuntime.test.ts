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
  behavior: 'normal' | 'hang' | 'hang_init' | 'slow_init' | 'tampered_cases' | 'bad_count' = 'normal';
  initDelayMs = 5;
  execDelayMs = 10;

  postMessage(req: WorkerRunRequest) {
    this.requests.push(req);

    if (this.behavior === 'hang_init') {
      setTimeout(() => {
        if (this.terminated) return;
        this.onmessage?.({
          data: { type: 'status', state: 'loading', detail: 'Loading Pyodide...' },
        } as MessageEvent<WorkerOutboundMessage>);
      }, 5);
      return;
    }

    setTimeout(() => {
      if (this.terminated) return;
      this.onmessage?.({
        data: { type: 'status', state: 'running', detail: 'Running' },
      } as MessageEvent<WorkerOutboundMessage>);

      if (this.behavior === 'hang') {
        return; // Simulate infinite loop after transitioning to running
      }

      setTimeout(() => {
        if (this.terminated) return;

        if (req.type === 'grade') {
          const tests = req.tests ?? [];
          let cases = tests.map((t) => ({ id: t.id, passed: true, message: 'Passed' }));
          if (this.behavior === 'tampered_cases' && cases.length > 0) {
            cases[0] = { id: 'tampered-id', passed: true, message: 'Passed' };
          } else if (this.behavior === 'bad_count') {
            cases = cases.slice(0, Math.max(0, cases.length - 1));
          }

          this.onmessage?.({
            data: {
              type: 'result',
              requestId: req.requestId,
              durationMs: this.execDelayMs,
              payloadJson: JSON.stringify({
                status: 'ok',
                stdout: '',
                stderr: '',
                truncated: false,
                cases,
              }),
            },
          } as MessageEvent<WorkerOutboundMessage>);
          return;
        }

        this.onmessage?.({
          data: {
            type: 'result',
            requestId: req.requestId,
            durationMs: this.execDelayMs,
            payloadJson: JSON.stringify({
              status: 'ok',
              stdout: 'hello\n',
              stderr: '',
              truncated: false,
            }),
          },
        } as MessageEvent<WorkerOutboundMessage>);
      }, this.execDelayMs);
    }, this.initDelayMs);
  }

  terminate() {
    this.terminated = true;
  }
}

describe('PythonRuntimeManager isolation, lazy load, L-4 initTimer, stop, timings, and grading integrity', () => {
  it('initializes lazily only on first execution and records coldInitMs, warmRunMs, and lastRunMs', async () => {
    const workers: MockWorker[] = [];
    const manager = new PythonRuntimeManager(() => {
      const w = new MockWorker();
      w.initDelayMs = 15;
      w.execDelayMs = 12;
      workers.push(w);
      return w;
    });

    expect(manager.getState().hasWorker).toBe(false);
    expect(manager.getState().state).toBe('idle');
    expect(workers).toHaveLength(0);
    expect(manager.getTimings()).toEqual({
      coldInitMs: null,
      warmRunMs: null,
      lastRunMs: null,
    });

    const res = await manager.runCode('print("hello")');
    expect(workers).toHaveLength(1);
    expect(res.status).toBe('ok');
    expect(res.stdout).toBe('hello\n');
    expect(manager.getState().state).toBe('ready');

    const afterCold = manager.getTimings();
    expect(afterCold.coldInitMs).toBeTypeOf('number');
    expect(afterCold.coldInitMs!).toBeGreaterThanOrEqual(0);
    expect(afterCold.warmRunMs).toBeNull();
    expect(afterCold.lastRunMs).toBe(12);

    // Second run is warm on the same worker
    const res2 = await manager.runCode('print("warm")');
    expect(workers).toHaveLength(1);
    expect(res2.status).toBe('ok');

    const afterWarm = manager.getTimings();
    expect(afterWarm.warmRunMs).toBe(12);
    expect(afterWarm.lastRunMs).toBe(12);
  });

  it('clears initTimer on transition to running so slow init gets full execTimeoutMs (L-4)', async () => {
    const workers: MockWorker[] = [];
    const manager = new PythonRuntimeManager(() => {
      const w = new MockWorker();
      w.behavior = 'slow_init';
      // Init takes 65ms (just under initTimeoutMs=90ms); execution takes 70ms (total 135ms > 90ms)
      w.initDelayMs = 65;
      w.execDelayMs = 70;
      workers.push(w);
      return w;
    });

    const res = await manager.runCode('print("slow init ok")', {
      initTimeoutMs: 90,
      timeoutMs: 120,
    });

    // If initTimer had not been cleared on 'running', the 90ms timer would have killed the 135ms run
    expect(res.status).toBe('ok');
    expect(res.stdout).toBe('hello\n');
    expect(workers[0].terminated).toBe(false);
  });

  it('times out cold initialization if worker never transitions to running within initTimeoutMs', async () => {
    const workers: MockWorker[] = [];
    const manager = new PythonRuntimeManager(() => {
      const w = new MockWorker();
      w.behavior = 'hang_init';
      workers.push(w);
      return w;
    });

    const res = await manager.runCode('print("never")', {
      initTimeoutMs: 45,
      timeoutMs: 5000,
    });

    expect(res.status).toBe('timeout');
    expect(res.errorMessage).toContain('initialization exceeded');
    expect(workers[0].terminated).toBe(true);
    expect(manager.getState().state).toBe('error');
  });

  it('terminates worker on exec timeout and recovers cleanly with a fresh worker on next run', async () => {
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

  it('spawns a fresh isolated worker per gradeLab call and rejects tampered case IDs/counts', async () => {
    const workers: MockWorker[] = [];
    const manager = new PythonRuntimeManager(() => {
      const w = new MockWorker();
      if (workers.length === 2) w.behavior = 'tampered_cases';
      if (workers.length === 3) w.behavior = 'bad_count';
      workers.push(w);
      return w;
    });

    const canonicalTests = [
      { id: 't1', label: 'Case 1', code: 'assert True', hintOnFail: 'Hint 1' },
      { id: 't2', label: 'Case 2', code: 'assert True', hintOnFail: 'Hint 2' },
    ];

    // Run sandbox first (workers[0])
    await manager.runCode('print("sandbox")');
    expect(workers[0].terminated).toBe(false);

    // Grade run uses fresh worker (workers[1]) and terminates it afterwards
    const grade1 = await manager.gradeLab('x = 1', { tests: canonicalTests });
    expect(workers).toHaveLength(2);
    expect(grade1.allPassed).toBe(true);
    expect(workers[1].terminated).toBe(true);
    expect(workers[0].terminated).toBe(false);

    // Tampered case ID is rejected as worker_error (H-1)
    const tampered = await manager.gradeLab('x = 1', { tests: canonicalTests });
    expect(tampered.status).toBe('worker_error');
    expect(tampered.allPassed).toBe(false);
    expect(tampered.errorMessage).toContain('IDs mismatched');

    // Mismatched case count is rejected as worker_error (H-1)
    const badCount = await manager.gradeLab('x = 1', { tests: canonicalTests });
    expect(badCount.status).toBe('worker_error');
    expect(badCount.allPassed).toBe(false);
    expect(badCount.errorMessage).toContain('count mismatched');
  });
});
