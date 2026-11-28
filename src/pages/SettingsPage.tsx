import React, { useState } from 'react';
import { AlertTriangle, Download, RotateCcw, ShieldAlert, Trash2, Upload } from 'lucide-react';
import { useProgress } from '@/features/progress/ProgressContext';
import {
  exportProgressJson,
  parseAndValidateImportJson,
} from '@/features/progress/storage';

export function SettingsPage() {
  const {
    state,
    quarantinedRaw,
    lastStorageError,
    clearQuarantinedProgress,
    setTheme,
    setReducedMotion,
    importProgressState,
    resetProgressState,
  } = useProgress();

  const [importText, setImportText] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ tone: 'pass' | 'fail'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleDownloadExport = () => {
    const json = exportProgressJson(state);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `axiom-progress-v2-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg({ tone: 'pass', text: 'Exported local progress JSON file.' });
  };

  const handleImportString = async (raw: string) => {
    const result = parseAndValidateImportJson(raw);
    if (!result.ok) {
      setStatusMsg({ tone: 'fail', text: result.error });
      return;
    }
    await importProgressState(result.state);
    setStatusMsg({
      tone: 'pass',
      text: 'Imported and validated progress snapshot into local browser storage.',
    });
    setImportText('');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await handleImportString(text);
    e.target.value = '';
  };

  const handleDownloadQuarantined = () => {
    if (!quarantinedRaw) return;
    const blob = new Blob([quarantinedRaw.raw], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `axiom-quarantined-${quarantinedRaw.timestamp.slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleResetAll = async () => {
    await resetProgressState();
    setConfirmReset(false);
    setStatusMsg({ tone: 'pass', text: 'Cleared all local progress and preferences.' });
  };

  return (
    <div className="page-stack">
      <header className="page-header">
        <div style={{ maxWidth: '72ch' }}>
          <span className="badge badge-accent" style={{ marginBottom: '0.45rem' }}>
            Local Storage &amp; Accessibility Preferences
          </span>
          <h1>Settings &amp; Data Portability</h1>
          <p style={{ margin: 0 }}>
            All Sprint 0 progress is stored strictly inside this browser (IndexedDB + localStorage
            mirror). Export a JSON backup anytime to move across browsers or devices.
          </p>
        </div>
      </header>

      {lastStorageError && (
        <div role="alert" className="callout callout-fail">
          <div className="callout-title" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <AlertTriangle size={14} color="var(--fail)" aria-hidden="true" />
            <span>Storage Write Error</span>
          </div>
          <p style={{ margin: 0, fontSize: '0.88rem' }}>
            Failed to persist your latest progress update to browser storage: {lastStorageError}.
            Export a JSON backup below to avoid losing changes.
          </p>
        </div>
      )}

      {statusMsg && (
        <div
          role="status"
          className={`callout ${statusMsg.tone === 'pass' ? 'callout-note' : 'callout-fail'}`}
          aria-live="polite"
        >
          <div className="callout-title">
            {statusMsg.tone === 'pass' ? 'Saved' : 'Import Error'}
          </div>
          <p style={{ margin: 0, fontSize: '0.88rem' }}>{statusMsg.text}</p>
        </div>
      )}

      {/* Appearance & Accessibility */}
      <section className="panel" aria-labelledby="prefs-heading">
        <h2 id="prefs-heading">Appearance &amp; Motion</h2>
        <div className="grid-2">
          <div className="panel-recessed">
            <div style={{ fontWeight: 600, marginBottom: '0.4rem' }}>Color Theme</div>
            <p style={{ fontSize: '0.85rem', marginBottom: 'var(--space-3)' }}>
              Graphite/navy dark theme or warm archival paper light theme (WCAG 2.2 AA contrast).
            </p>
            <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
              <button
                type="button"
                className={`btn btn-sm ${state.preferences.theme === 'dark' ? 'btn-primary' : ''}`}
                onClick={() => setTheme('dark')}
                aria-pressed={state.preferences.theme === 'dark'}
              >
                Dark (Graphite)
              </button>
              <button
                type="button"
                className={`btn btn-sm ${state.preferences.theme === 'light' ? 'btn-primary' : ''}`}
                onClick={() => setTheme('light')}
                aria-pressed={state.preferences.theme === 'light'}
              >
                Light (Warm Paper)
              </button>
            </div>
          </div>

          <div className="panel-recessed">
            <div style={{ fontWeight: 600, marginBottom: '0.4rem' }}>Reduced Motion</div>
            <p style={{ fontSize: '0.85rem', marginBottom: 'var(--space-3)' }}>
              Disable UI transitions across visualizers and navigation controls.
            </p>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={state.preferences.reducedMotion}
                onChange={(e) => setReducedMotion(e.target.checked)}
              />
              <span>Force reduced motion</span>
            </label>
          </div>
        </div>
      </section>

      {/* Export / Import */}
      <section className="panel" aria-labelledby="portability-heading">
        <h2 id="portability-heading">Export &amp; Import Local Progress</h2>
        <div className="grid-2">
          <div className="panel-recessed">
            <h3>Export Snapshot</h3>
            <p style={{ fontSize: '0.86rem' }}>
              Downloads schema-versioned JSON (<code>schemaVersion: 2</code>) containing objective
              mastery, lab code, review intervals, diagnostic results, and notes.
            </p>
            <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
              Last updated: {state.updatedAt} · Objectives tracked: {Object.keys(state.objectives).length} · Labs saved: {Object.keys(state.labs).length}
            </div>
            <button type="button" className="btn btn-primary" onClick={handleDownloadExport}>
              <Download size={15} aria-hidden="true" />
              <span>Export Progress JSON</span>
            </button>
          </div>

          <div className="panel-recessed">
            <h3>Import Snapshot</h3>
            <p style={{ fontSize: '0.86rem' }}>
              Upload a previously exported <code>.json</code> file or paste JSON below. Invalid
              schemas are rejected safely without overwriting your current data.
            </p>

            <div style={{ marginBottom: 'var(--space-3)' }}>
              <label htmlFor="import-file" className="btn btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} aria-hidden="true" />
                <span>Choose JSON File</span>
                <input
                  id="import-file"
                  type="file"
                  accept="application/json,.json"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
            </div>

            <label htmlFor="import-json-text" className="sr-only">
              Paste progress JSON
            </label>
            <textarea
              id="import-json-text"
              className="textarea-input mono"
              style={{ fontSize: '0.78rem' }}
              placeholder="Or paste exported AXIOM progress JSON here..."
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-sm"
              style={{ marginTop: 'var(--space-2)' }}
              disabled={!importText.trim()}
              onClick={() => handleImportString(importText)}
            >
              Validate &amp; Import Pasted JSON
            </button>
          </div>
        </div>
      </section>

      {/* Quarantined Storage Recovery */}
      {quarantinedRaw && (
        <section className="panel" aria-labelledby="quarantine-heading">
          <h2
            id="quarantine-heading"
            style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}
          >
            <AlertTriangle size={18} color="var(--amber)" aria-hidden="true" />
            Quarantined Storage Recovery
          </h2>
          <p style={{ fontSize: '0.88rem' }}>
            A corrupted or invalid progress payload was rescued from{' '}
            <code>{quarantinedRaw.source}</code> on{' '}
            <span className="mono">{quarantinedRaw.timestamp}</span> instead of being silently
            discarded. Error: <code>{quarantinedRaw.error}</code>
          </p>
          <label htmlFor="quarantined-raw-json" className="sr-only">
            Quarantined raw JSON blob
          </label>
          <textarea
            id="quarantined-raw-json"
            readOnly
            className="textarea-input mono"
            style={{ fontSize: '0.78rem', minHeight: '110px', marginBottom: 'var(--space-3)' }}
            value={quarantinedRaw.raw}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <button type="button" className="btn btn-sm btn-primary" onClick={handleDownloadQuarantined}>
              <Download size={14} aria-hidden="true" />
              <span>Download Quarantined Blob</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                clearQuarantinedProgress();
                setStatusMsg({ tone: 'pass', text: 'Cleared quarantined storage record.' });
              }}
            >
              <Trash2 size={14} aria-hidden="true" />
              <span>Clear Quarantine</span>
            </button>
          </div>
        </section>
      )}

      {/* Reset Control */}
      <section className="panel" aria-labelledby="reset-heading">
        <h2 id="reset-heading" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <ShieldAlert size={18} color="var(--fail)" aria-hidden="true" />
          Clear Local Progress
        </h2>
        <p style={{ fontSize: '0.88rem' }}>
          Permanently erases all local AXIOM progress stored in IndexedDB and localStorage on this
          browser. Export a backup first if you want to keep your code and objective records.
        </p>

        {!confirmReset ? (
          <button type="button" className="btn btn-danger" onClick={() => setConfirmReset(true)}>
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset All Local Progress</span>
          </button>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <button type="button" className="btn btn-danger" onClick={handleResetAll}>
              Confirm Permanent Reset
            </button>
            <button type="button" className="btn" onClick={() => setConfirmReset(false)}>
              Cancel
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
