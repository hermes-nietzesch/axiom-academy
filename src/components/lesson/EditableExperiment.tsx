import { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Square, Terminal } from 'lucide-react';
import { useProgress } from '@/features/progress/ProgressContext';
import { sharedPythonRuntime } from '@/features/python/pythonRuntime';
import type { PythonExecutionResult, PythonRuntimeState } from '@/features/python/types';
import { PythonCodeEditor } from '@/components/labs/PythonCodeEditor';
import { InlineCodeText } from '@/components/common/InlineCodeText';

export interface EditableExperimentPreset {
  id: string;
  label: string;
  code: string;
  note: string;
}

export interface EditableExperimentProps {
  id?: string;
  title: string;
  objectiveIds?: string[];
  prompt: string;
  presets: EditableExperimentPreset[];
  starterCode: string;
}

export function EditableExperiment({
  id = 'editable-experiment',
  title,
  objectiveIds = [],
  prompt,
  presets,
  starterCode,
}: EditableExperimentProps) {
  const { state } = useProgress();
  const initialPreset = presets[0] ?? null;
  const [activePresetId, setActivePresetId] = useState<string>(initialPreset?.id ?? '');
  const [code, setCode] = useState<string>(initialPreset?.code ?? starterCode);
  const [runtimeState, setRuntimeState] = useState<PythonRuntimeState>(
    () => sharedPythonRuntime.getState().state,
  );
  const [isBusy, setIsBusy] = useState(false);
  const [result, setResult] = useState<PythonExecutionResult | null>(null);

  const isBusyRef = useRef(false);
  const runTokenRef = useRef(0);

  useEffect(() => {
    return sharedPythonRuntime.subscribe((next) => {
      setRuntimeState(next);
    });
  }, []);

  const activePreset = presets.find((p) => p.id === activePresetId) ?? initialPreset;

  const handleSelectPreset = (preset: EditableExperimentPreset) => {
    setActivePresetId(preset.id);
    setCode(preset.code);
    setResult(null);
  };

  const handleReset = () => {
    const resetCode = activePreset?.code ?? starterCode;
    setCode(resetCode);
    setResult(null);
  };

  const handleRun = async () => {
    if (isBusyRef.current) return;
    const token = ++runTokenRef.current;
    isBusyRef.current = true;
    setIsBusy(true);
    try {
      const res = await sharedPythonRuntime.runCode(code, {
        timeoutMs: 5000,
        maxOutputChars: 8192,
      });
      if (runTokenRef.current !== token) return;
      setResult(res);
    } finally {
      if (runTokenRef.current === token) {
        isBusyRef.current = false;
        setIsBusy(false);
      }
    }
  };

  const handleStop = () => {
    sharedPythonRuntime.stop();
    isBusyRef.current = false;
    setIsBusy(false);
  };

  return (
    <section
      id={id}
      className="lab-shell"
      data-activity="explore"
      aria-label={title}
      data-testid="editable-experiment"
    >
      <div className="lab-header">
        <div style={{ maxWidth: '68ch' }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 'var(--space-2)',
              marginBottom: 'var(--space-2)',
            }}
          >
            <span className="activity-eyebrow">Explore</span>
            <span className="badge badge-accent">Editable Sandbox · Real Browser Python 3</span>
            {objectiveIds.length > 0 && (
              <span className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                {objectiveIds.join(' · ')}
              </span>
            )}
          </div>
          <h3 style={{ marginBottom: '0.35rem' }}>{title}</h3>
          <p style={{ margin: 0, fontSize: '0.9rem' }}>
            <InlineCodeText text={prompt} />
          </p>
        </div>

        {presets.length > 0 && (
          <div
            style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-1)' }}
            role="group"
            aria-label="Experiment presets"
          >
            {presets.map((preset) => {
              const selected = preset.id === activePreset?.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={selected}
                  className={`btn btn-sm ${selected ? 'btn-primary' : ''}`}
                  onClick={() => handleSelectPreset(preset)}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {activePreset?.note && (
        <div
          style={{
            padding: 'var(--space-3) var(--space-4)',
            borderBottom: '1px solid var(--border-subtle)',
            backgroundColor: 'var(--bg-surface)',
            fontSize: '0.86rem',
            color: 'var(--text-secondary)',
          }}
        >
          <InlineCodeText text={activePreset.note} />
        </div>
      )}

      <div className="lab-toolbar">
        <div className="lab-toolbar-actions">
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={handleRun}
            disabled={isBusy}
          >
            <Play size={14} aria-hidden="true" />
            <span>{isBusy ? 'Running...' : 'Run Experiment'}</span>
          </button>

          <button
            type="button"
            className={`btn btn-sm ${isBusy ? 'btn-danger' : ''}`}
            onClick={handleStop}
            disabled={!isBusy && runtimeState !== 'loading' && runtimeState !== 'running'}
          >
            <Square size={13} aria-hidden="true" />
            <span>Stop</span>
          </button>

          <button
            type="button"
            className="btn btn-sm"
            onClick={handleReset}
            disabled={isBusy}
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        <span
          className={`badge ${
            runtimeState === 'running' || runtimeState === 'loading'
              ? 'badge-amber'
              : runtimeState === 'ready'
                ? 'badge-accent'
                : runtimeState === 'error'
                  ? 'badge-fail'
                  : ''
          }`}
          aria-live="polite"
        >
          {runtimeState === 'idle' && 'Python Idle'}
          {runtimeState === 'loading' && 'Loading Pyodide...'}
          {runtimeState === 'running' && 'Running...'}
          {runtimeState === 'ready' && 'Worker Ready'}
          {runtimeState === 'error' && 'Worker Error'}
        </span>
      </div>

      <PythonCodeEditor
        value={code}
        onChange={setCode}
        onRunShortcut={handleRun}
        theme={state.preferences.theme}
        ariaLabel={`${title} Python experiment editor`}
        isBusy={isBusy}
      />

      <div style={{ padding: 'var(--space-4)' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 'var(--space-2)',
          }}
        >
          <span
            className="mono"
            style={{
              fontSize: '0.78rem',
              color: 'var(--text-muted)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
            }}
          >
            <Terminal size={13} aria-hidden="true" />
            Experiment Output
          </span>
          {result && (
            <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              {result.status} · {result.durationMs} ms
            </span>
          )}
        </div>

        <div className="console-pane" aria-live="polite">
          {!result ? (
            <span style={{ color: 'var(--text-muted)' }}>
              Edit the snippet above and click <strong>Run Experiment</strong> (or{' '}
              <code>Ctrl/Cmd+Enter</code>) to observe real Python 3 output.
            </span>
          ) : (
            <>
              {result.stdout ? (
                <div>{result.stdout}</div>
              ) : (
                !result.stderr && <div style={{ color: 'var(--text-muted)' }}>(no stdout produced)</div>
              )}
              {result.stderr && (
                <div style={{ color: 'var(--fail)', marginTop: result.stdout ? '0.5rem' : 0 }}>
                  {result.stderr}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
