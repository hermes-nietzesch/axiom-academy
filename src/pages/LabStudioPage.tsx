import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Database, Play, RotateCcw, Square } from 'lucide-react';
import { getAllPublishedLabs, getLabById } from '@curriculum/index';
import { useProgress } from '@/features/progress/ProgressContext';
import { sharedPythonRuntime } from '@/features/python/pythonRuntime';
import { PythonLabWorkspace } from '@/components/labs/PythonLabWorkspace';
import { PythonCodeEditor } from '@/components/labs/PythonCodeEditor';
import type { PythonExecutionResult } from '@/features/python/types';

const DEFAULT_SANDBOX_CODE = `# Open Python 3 Sandbox (Isolated Pyodide Worker)
# Try inspecting synthetic evaluation score records:
records = [
    ("MockModel-Alpha", " 84.5 ", 2.5),
    ("MockModel-Beta", "80", 5.0),
    ("MockModel-Delta", "88%", 0.0),
]

for name, raw, bonus in records:
    try:
        val = float(raw.strip())
        print(f"{name}: {val + bonus}")
    except ValueError:
        print(f"{name}: invalid raw score {raw!r}")
`;

export function LabStudioPage() {
  const { id = 'M01-L01-lab1' } = useParams();
  const { state } = useProgress();
  const allLabs = getAllPublishedLabs();

  const [sandboxCode, setSandboxCode] = useState(DEFAULT_SANDBOX_CODE);
  const [sandboxRes, setSandboxRes] = useState<PythonExecutionResult | null>(null);
  const [sandboxBusy, setSandboxBusy] = useState(false);
  const [fixtureJson, setFixtureJson] = useState<string>('');

  const found = id === 'sandbox' ? null : getLabById(id);

  const runSandbox = async () => {
    setSandboxBusy(true);
    try {
      const res = await sharedPythonRuntime.runCode(sandboxCode, {
        timeoutMs: 5000,
        maxOutputChars: 16384,
      });
      setSandboxRes(res);
    } finally {
      setSandboxBusy(false);
    }
  };

  const loadFixturePreview = async () => {
    try {
      const resp = await fetch('/fixtures/m01_eval_scores.json');
      const text = await resp.text();
      setFixtureJson(text);
    } catch {
      setFixtureJson('Unable to load /fixtures/m01_eval_scores.json.');
    }
  };

  return (
    <div className="page-stack">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <Link to={found ? found.backPath : '/'} className="btn btn-sm">
            <ArrowLeft size={14} aria-hidden="true" />
            <span>{found ? 'Back to Lesson' : 'Mission Control'}</span>
          </Link>
          <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            / lab / {id}
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }} role="navigation" aria-label="Switch lab">
          {allLabs.map((entry) => (
            <Link
              key={entry.lab.id}
              to={`/lab/${entry.lab.id}`}
              className={`btn btn-sm ${id === entry.lab.id ? 'btn-primary' : ''}`}
            >
              {entry.lab.id}
            </Link>
          ))}
          <Link
            to="/lab/sandbox"
            className={`btn btn-sm ${id === 'sandbox' ? 'btn-primary' : ''}`}
          >
            Sandbox
          </Link>
        </div>
      </div>

      {id === 'sandbox' ? (
        <div className="lab-shell">
          <div className="lab-header">
            <div>
              <span className="badge badge-accent" style={{ marginBottom: '0.4rem' }}>
                Freeform Browser Python 3 · Isolated Worker
              </span>
              <h1 style={{ marginBottom: '0.2rem' }}>Python Execution Sandbox</h1>
              <p style={{ margin: 0, fontSize: '0.9rem' }}>
                Experiment freely with Python 3. Infinite loops are terminated cleanly after 5
                seconds; output is capped at 16 KB.
              </p>
            </div>
            <button type="button" className="btn btn-sm" onClick={loadFixturePreview}>
              <Database size={14} aria-hidden="true" />
              <span>Inspect Synthetic Fixture JSON</span>
            </button>
          </div>

          <div className="lab-split" style={{ ['--split-left' as string]: '52%' }}>
            <div>
              <div className="lab-toolbar">
                <div className="lab-toolbar-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={runSandbox}
                    disabled={sandboxBusy}
                  >
                    <Play size={14} aria-hidden="true" />
                    <span>Run</span>
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${sandboxBusy ? 'btn-danger' : ''}`}
                    onClick={() => {
                      sharedPythonRuntime.stop();
                      setSandboxBusy(false);
                    }}
                    disabled={!sandboxBusy}
                  >
                    <Square size={13} aria-hidden="true" />
                    <span>Stop</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setSandboxCode(DEFAULT_SANDBOX_CODE);
                      setSandboxRes(null);
                    }}
                  >
                    <RotateCcw size={13} aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              <PythonCodeEditor
                value={sandboxCode}
                onChange={setSandboxCode}
                onRunShortcut={runSandbox}
                theme={state.preferences.theme}
                ariaLabel="Python Sandbox Editor"
              />
            </div>

            <div className="split-handle" aria-hidden="true">
              <span className="split-handle-bar" />
            </div>

            <div style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              <h3 style={{ margin: 0 }}>Console Output</h3>
              <div className="console-pane" aria-live="polite">
                {!sandboxRes ? (
                  <span style={{ color: 'var(--text-muted)' }}>Click Run to execute Python 3 in the isolated worker.</span>
                ) : (
                  <>
                    {sandboxRes.stdout && <div>{sandboxRes.stdout}</div>}
                    {sandboxRes.stderr && <div style={{ color: 'var(--fail)' }}>{sandboxRes.stderr}</div>}
                    {sandboxRes.truncated && (
                      <div style={{ color: 'var(--amber)' }}>[Output capped at 16384 characters]</div>
                    )}
                  </>
                )}
              </div>

              {fixtureJson && (
                <div>
                  <div className="telemetry-label" style={{ marginBottom: '0.35rem' }}>
                    public/fixtures/m01_eval_scores.json
                  </div>
                  <pre
                    tabIndex={0}
                    aria-label="Synthetic m01_eval_scores.json fixture preview"
                    style={{ maxHeight: '220px', overflow: 'auto' }}
                  >
                    <code>{fixtureJson}</code>
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : found ? (
        <PythonLabWorkspace lab={found.lab} showPopoutLink={false} splitLayout />
      ) : (
        <div className="panel">
          <h1>Lab Not Found</h1>
          <p>No lab matches <code>{id}</code>.</p>
          <Link to="/lab/M01-L01-lab1" className="btn btn-primary">
            Open M01 Lesson 01 Lab 1
          </Link>
        </div>
      )}
    </div>
  );
}
