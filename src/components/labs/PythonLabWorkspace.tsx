import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  HelpCircle,
  Maximize2,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Square,
  Terminal,
  XCircle,
} from 'lucide-react';
import type { LabDefinition } from '@curriculum/schemas/lesson.schema';
import { getResolvedLabVariant } from '@curriculum/index';
import { useProgress } from '@/features/progress/ProgressContext';
import type { RuntimeEvent } from '@/features/progress/types';
import { sharedPythonRuntime } from '@/features/python/pythonRuntime';
import type {
  PyodideDownloadProgress,
  PythonExecutionResult,
  PythonGradeResult,
  PythonRuntimeState,
} from '@/features/python/types';
import { InlineCodeText } from '@/components/common/InlineCodeText';
import { PythonCodeEditor } from './PythonCodeEditor';

interface PythonLabWorkspaceProps {
  lab: LabDefinition;
  mode?: 'diagnostic' | 'practice' | 'assessment';
  showPopoutLink?: boolean;
  splitLayout?: boolean;
  onGradeComplete?: (result: PythonGradeResult) => void;
}

const RUNTIME_ONLY_STATUSES = new Set(['stopped', 'timeout', 'worker_error']);

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function PythonLabWorkspace({
  lab,
  mode,
  showPopoutLink = true,
  splitLayout = false,
  onGradeComplete,
}: PythonLabWorkspaceProps) {
  const {
    state,
    saveLabCode,
    flushPendingSaves,
    recordAssistanceEvent,
    recordRuntimeEvent,
    switchLabVariant,
    recordLabGrade,
  } = useProgress();

  const savedLab = state.labs[lab.id];
  const activeVariantId = savedLab?.activeVariantId ?? 'v1';
  const resolvedLab = getResolvedLabVariant(lab, activeVariantId);

  const variantExposure = savedLab?.exposedVariants?.[activeVariantId];
  const isVariantAssisted = Boolean(
    variantExposure?.assisted ||
      (activeVariantId === 'v1' &&
        ((savedLab?.hintsRevealed ?? 0) > 0 || savedLab?.solutionRevealed)),
  );
  const isVariantAlreadyPassed = Boolean(
    savedLab?.historicalIndependentPass?.variantId === activeVariantId ||
      savedLab?.attempts.some(
        (a) => a.allPassed && a.independent && (a.variantId ?? 'v1') === activeVariantId,
      ),
  );

  const isDiagnostic = mode === 'diagnostic';
  const [selectedMode, setSelectedMode] = useState<'practice' | 'assessment'>(() =>
    mode === 'practice' || isVariantAlreadyPassed ? 'practice' : 'assessment',
  );

  const effectiveMode: 'diagnostic' | 'practice' | 'assessment' = isDiagnostic
    ? 'diagnostic'
    : isVariantAssisted || isVariantAlreadyPassed
      ? 'practice'
      : selectedMode;

  const [code, setCode] = useState<string>(
    savedLab?.currentCode ?? savedLab?.latestCode ?? resolvedLab.starterCode,
  );
  const [runtimeState, setRuntimeState] = useState<PythonRuntimeState>(
    () => sharedPythonRuntime.getState().state,
  );
  const [runtimeDetail, setRuntimeDetail] = useState<string>(
    () => sharedPythonRuntime.getState().detail,
  );
  const [downloadProgress, setDownloadProgress] = useState<PyodideDownloadProgress | null>(
    () => sharedPythonRuntime.getDownloadProgress(),
  );
  const [retryingInit, setRetryingInit] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [runResult, setRunResult] = useState<PythonExecutionResult | null>(null);
  const [gradeResult, setGradeResult] = useState<PythonGradeResult | null>(null);
  const [confirmReveal, setConfirmReveal] = useState(false);
  const [pitfallOpen, setPitfallOpen] = useState(false);
  const [splitPercent, setSplitPercent] = useState(52);

  const runTokenRef = useRef(0);
  const isBusyRef = useRef(false);

  useEffect(() => {
    const latestSaved = state.labs[lab.id];
    const nextResolved = getResolvedLabVariant(lab, latestSaved?.activeVariantId ?? 'v1');
    runTokenRef.current += 1;
    isBusyRef.current = false;
    setIsBusy(false);
    setCode(latestSaved?.currentCode ?? latestSaved?.latestCode ?? nextResolved.starterCode);
    setRunResult(null);
    setGradeResult(null);
    setConfirmReveal(false);
    setPitfallOpen(false);
  }, [lab.id, activeVariantId]);

  useEffect(() => {
    return sharedPythonRuntime.subscribe((nextState, detail, progress) => {
      setRuntimeState(nextState);
      if (detail) setRuntimeDetail(detail);
      setDownloadProgress(progress ?? null);
    });
  }, []);

  useEffect(() => {
    return () => {
      flushPendingSaves();
    };
  }, [flushPendingSaves]);

  const hintsRevealed =
    variantExposure?.hintsRevealed ?? (activeVariantId === 'v1' ? savedLab?.hintsRevealed ?? 0 : 0);
  const solutionRevealed =
    variantExposure?.solutionRevealed ??
    (activeVariantId === 'v1' ? savedLab?.solutionRevealed ?? false : false);

  const allVariantIds = ['v1', ...(lab.variants?.map((v) => v.variantId) ?? [])];
  const unseenVariantId = allVariantIds.find((vid) => {
    if (vid === activeVariantId) return false;
    const exp = savedLab?.exposedVariants?.[vid];
    if (exp?.assisted) return false;
    if (vid === 'v1' && ((savedLab?.hintsRevealed ?? 0) > 0 || savedLab?.solutionRevealed)) {
      return false;
    }
    const alreadyAttempted = savedLab?.attempts.some((a) => (a.variantId ?? 'v1') === vid);
    return !alreadyAttempted;
  });

  const handleCodeChange = (next: string) => {
    setCode(next);
    saveLabCode(lab.id, next);
  };

  const handleSelectMode = (nextMode: 'practice' | 'assessment') => {
    if (isDiagnostic) return;
    if (nextMode === 'assessment') {
      if (isVariantAssisted || isVariantAlreadyPassed) return;
      setSelectedMode('assessment');
      return;
    }
    if (effectiveMode === 'assessment') {
      recordAssistanceEvent({
        labId: lab.id,
        event: 'left_assessment',
        variantId: activeVariantId,
        starterCode: code,
      });
    }
    setSelectedMode('practice');
  };

  const handleSwitchFreshVariant = () => {
    if (!unseenVariantId) return;
    const nextResolved = getResolvedLabVariant(lab, unseenVariantId);
    switchLabVariant({
      labId: lab.id,
      variantId: unseenVariantId,
      starterCode: nextResolved.starterCode,
    });
    setSelectedMode('assessment');
    setCode(nextResolved.starterCode);
    setRunResult(null);
    setGradeResult(null);
    setConfirmReveal(false);
    setPitfallOpen(false);
  };

  const handleRunCode = async () => {
    if (isBusyRef.current) return;
    const token = ++runTokenRef.current;
    isBusyRef.current = true;
    setIsBusy(true);
    setGradeResult(null);
    try {
      const res = await sharedPythonRuntime.runCode(code, {
        timeoutMs: lab.resourceLimits.timeoutMs,
        maxOutputChars: lab.resourceLimits.maxOutputChars,
      });
      if (runTokenRef.current !== token) return;
      setRunResult(res);
    } finally {
      if (runTokenRef.current === token) {
        isBusyRef.current = false;
        setIsBusy(false);
      }
    }
  };

  const handleRunTests = async () => {
    if (isBusyRef.current) return;
    const token = ++runTokenRef.current;
    isBusyRef.current = true;
    setIsBusy(true);
    setRunResult(null);
    try {
      const res = await sharedPythonRuntime.gradeLab(code, {
        tests: resolvedLab.tests,
        constraints: resolvedLab.constraints,
        inputTrials: resolvedLab.inputTrials,
        trialGenerator: resolvedLab.trialGenerator,
        revealTrialDetails: false,
        timeoutMs: lab.resourceLimits.timeoutMs,
        maxOutputChars: lab.resourceLimits.maxOutputChars,
      });
      if (runTokenRef.current !== token) return;

      if (RUNTIME_ONLY_STATUSES.has(res.status)) {
        recordRuntimeEvent({
          kind: res.status as RuntimeEvent['kind'],
          itemId: lab.id,
          timestamp: new Date().toISOString(),
          detail:
            res.errorMessage ?? res.stderr ?? `Execution ended with status ${res.status}`,
        });
        setGradeResult(null);
        setRunResult(res);
        return;
      }

      if (!res.allPassed && effectiveMode !== 'assessment') {
        recordAssistanceEvent({
          labId: lab.id,
          event: 'hint_on_fail',
          variantId: activeVariantId,
          starterCode: code,
        });
      }

      setGradeResult(res);
      recordLabGrade({
        labId: lab.id,
        code,
        objectiveIds: lab.objectiveIds,
        result: res,
        mode: effectiveMode,
        variantId: activeVariantId,
      });
      onGradeComplete?.(res);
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

  const handleRetryRuntimeInit = async () => {
    if (retryingInit) return;
    setRetryingInit(true);
    setRunResult(null);
    setGradeResult(null);
    try {
      await sharedPythonRuntime.retryInit();
    } finally {
      setRetryingInit(false);
    }
  };

  const handleResetStarter = () => {
    setCode(resolvedLab.starterCode);
    saveLabCode(lab.id, resolvedLab.starterCode);
    setRunResult(null);
    setGradeResult(null);
  };

  const handleRevealNextHint = () => {
    const nextCount = Math.min(hintsRevealed + 1, lab.hintLadder.length);
    recordAssistanceEvent({
      labId: lab.id,
      event: 'hint',
      variantId: activeVariantId,
      starterCode: code,
      totalHintsRevealed: nextCount,
    });
  };

  const handleConfirmRevealSolution = () => {
    recordAssistanceEvent({
      labId: lab.id,
      event: 'solution_reveal',
      variantId: activeVariantId,
      starterCode: code,
    });
    setConfirmReveal(false);
  };

  const handleTogglePitfalls = (open: boolean) => {
    setPitfallOpen(open);
    if (open && effectiveMode !== 'assessment') {
      recordAssistanceEvent({
        labId: lab.id,
        event: 'pitfall',
        variantId: activeVariantId,
        starterCode: code,
      });
    }
  };

  const activeResult = gradeResult ?? runResult;
  const isAssessmentMode = effectiveMode === 'assessment';
  const hasWorkerError =
    runtimeState === 'error' ||
    runResult?.status === 'worker_error' ||
    gradeResult?.status === 'worker_error';

  const progressPercent = downloadProgress?.percent ?? null;
  const expectedTrialCount =
    resolvedLab.trialGenerator?.trialCount ?? resolvedLab.inputTrials?.length ?? 0;
  const expectedCheckCount = resolvedLab.tests.length + expectedTrialCount;

  const editorPane = (
    <div style={{ minWidth: 0 }}>
      <div className="lab-toolbar">
        <div className="lab-toolbar-actions">
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleRunCode}
            disabled={isBusy}
          >
            <Play size={14} aria-hidden="true" />
            <span>Run</span>
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleRunTests}
            disabled={isBusy}
          >
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>Run Tests ({expectedCheckCount})</span>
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
            onClick={handleResetStarter}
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
          {runtimeState === 'loading' &&
            (progressPercent !== null
              ? `Loading Pyodide (${progressPercent}%)`
              : 'Loading Pyodide...')}
          {runtimeState === 'running' && 'Running...'}
          {runtimeState === 'ready' && 'Worker Ready'}
          {runtimeState === 'error' && 'Worker Error'}
        </span>
      </div>

      {/* Measurable Pyodide Initialization Progress Bar */}
      {runtimeState === 'loading' && (
        <div
          className="panel-recessed"
          role="status"
          aria-live="polite"
          data-testid="pyodide-progress-panel"
          style={{
            borderRadius: 0,
            borderLeft: 0,
            borderRight: 0,
            borderTop: 0,
            padding: 'var(--space-2) var(--space-3)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.35rem',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 'var(--space-2)',
              flexWrap: 'wrap',
              fontSize: '0.78rem',
            }}
          >
            <span className="mono" style={{ color: 'var(--text-primary)' }}>
              {downloadProgress
                ? downloadProgress.phase === 'booting'
                  ? `Booting ${downloadProgress.currentAsset}...`
                  : `Downloading ${downloadProgress.currentAsset}`
                : runtimeDetail}
            </span>
            <span className="mono tabular" style={{ color: 'var(--text-muted)' }}>
              {downloadProgress && downloadProgress.totalBytes > 0
                ? `${formatBytes(downloadProgress.loadedBytes)} / ${formatBytes(downloadProgress.totalBytes)}${
                    progressPercent !== null ? ` (${progressPercent}%)` : ''
                  }`
                : downloadProgress && downloadProgress.loadedBytes > 0
                  ? `${formatBytes(downloadProgress.loadedBytes)} downloaded`
                  : 'Preparing sandbox...'}
            </span>
          </div>
          <div
            className="progress-bar-track"
            role="progressbar"
            aria-label="Pyodide initialization progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercent ?? 0}
          >
            <div
              className="progress-bar-fill"
              style={{ width: `${progressPercent ?? 15}%` }}
            />
          </div>
        </div>
      )}

      {/* Recoverable Runtime Error Card */}
      {hasWorkerError && (
        <div
          className="callout callout-fail"
          role="alert"
          data-testid="pyodide-error-card"
          style={{
            borderRadius: 0,
            borderRight: 0,
            borderTop: 0,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-3)',
          }}
        >
          <div style={{ flex: '1 1 240px' }}>
            <div className="callout-title">Python 3 Worker Initialization Error</div>
            <p style={{ margin: 0, fontSize: '0.84rem' }}>
              {runResult?.errorMessage ??
                gradeResult?.errorMessage ??
                runtimeDetail ??
                'The isolated Pyodide WebAssembly worker could not be initialized.'}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={handleRetryRuntimeInit}
            disabled={retryingInit || runtimeState === 'loading'}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>{retryingInit ? 'Retrying...' : 'Retry Runtime Init'}</span>
          </button>
        </div>
      )}

      <PythonCodeEditor
        value={code}
        onChange={handleCodeChange}
        onRunShortcut={handleRunTests}
        theme={state.preferences.theme}
        ariaLabel={`${resolvedLab.title} Python code editor`}
        isBusy={isBusy}
      />
    </div>
  );

  const outputPane = (
    <div
      style={{
        padding: 'var(--space-4)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-4)',
        minWidth: 0,
      }}
    >
      {/* Runtime status & stdout/stderr */}
      <section aria-label="Execution console output">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 'var(--space-2)',
            gap: 'var(--space-2)',
            flexWrap: 'wrap',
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
            Console Output
          </span>
          {activeResult && (
            <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              {activeResult.status} · {activeResult.durationMs} ms
            </span>
          )}
        </div>

        <div className="console-pane" aria-live="polite">
          {!activeResult ? (
            <span style={{ color: 'var(--text-muted)' }}>
              {runtimeDetail}. Click <strong>Run</strong> to execute your script or{' '}
              <strong>Run Tests</strong> to verify all {expectedCheckCount} deterministic
              checks.
            </span>
          ) : (
            <>
              {activeResult.stdout ? (
                <div>{activeResult.stdout}</div>
              ) : (
                !activeResult.stderr && (
                  <div style={{ color: 'var(--text-muted)' }}>(no stdout produced)</div>
                )
              )}
              {activeResult.stderr && (
                <div
                  style={{
                    color: 'var(--fail)',
                    marginTop: activeResult.stdout ? '0.5rem' : 0,
                  }}
                >
                  {activeResult.stderr}
                </div>
              )}
              {activeResult.truncated && (
                <div style={{ color: 'var(--amber)', marginTop: '0.5rem' }}>
                  [Output capped at {lab.resourceLimits.maxOutputChars} characters]
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Deterministic Test Results */}
      <section aria-label="Deterministic test results">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 'var(--space-2)',
            gap: 'var(--space-2)',
            flexWrap: 'wrap',
          }}
        >
          <h4 style={{ margin: 0, fontSize: '0.92rem' }}>
            Deterministic Test Suite ({expectedCheckCount} cases · Variant{' '}
            {resolvedLab.variantId})
          </h4>
          {gradeResult && (
            <span
              className={`badge ${
                gradeResult.allPassed && gradeResult.status === 'ok' ? 'badge-pass' : 'badge-fail'
              }`}
            >
              {gradeResult.status === 'integrity_flagged'
                ? `Integrity Check Flagged (0/${gradeResult.totalCount} Passed)`
                : gradeResult.status === 'constraint_violation'
                  ? `Syntax Constraint Violated (0/${gradeResult.totalCount} Passed)`
                  : `${gradeResult.passedCount}/${gradeResult.totalCount} Passed`}
              {gradeResult.allPassed &&
                gradeResult.status === 'ok' &&
                (isDiagnostic
                  ? ' (Diagnostic)'
                  : isVariantAssisted
                    ? ' (Assisted)'
                    : ' (Independent)')}
            </span>
          )}
        </div>

        {gradeResult &&
          (gradeResult.status === 'integrity_flagged' ||
            gradeResult.status === 'constraint_violation') && (
            <div
              className="callout callout-fail"
              role="alert"
              data-testid="lab-policy-alert"
              style={{ marginBottom: 'var(--space-3)' }}
            >
              <div className="callout-title">
                {gradeResult.status === 'integrity_flagged'
                  ? 'Integrity Violation Detected — No Credit Awarded'
                  : 'Exercise Syntax Constraint Violated'}
              </div>
              <p style={{ margin: 0, fontSize: '0.85rem' }}>
                {gradeResult.integrityViolation ??
                  gradeResult.constraintViolation ??
                  gradeResult.errorMessage}
              </p>
            </div>
          )}

        {!gradeResult ? (
          <div
            className="panel-recessed"
            style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}
          >
            {runResult && RUNTIME_ONLY_STATUSES.has(runResult.status) ? (
              <span>
                Execution ended with <code>{runResult.status}</code>. Runtime interruptions are
                logged to diagnostics and never count as scored test failures.
              </span>
            ) : (
              <span>No test run recorded in this view yet.</span>
            )}
            {savedLab?.lastRunAt && (
              <span
                className="mono"
                style={{ display: 'block', marginTop: '0.35rem', fontSize: '0.76rem' }}
              >
                Last saved run: {savedLab.lastPassedCount}/{savedLab.lastTotalCount} passed ·{' '}
                {savedLab.historicalIndependentPass
                  ? `Independent pass recorded (${savedLab.historicalIndependentPass.variantId})`
                  : savedLab.passedIndependently
                    ? 'Independent pass recorded'
                    : savedLab.passedAssisted
                      ? 'Assisted pass recorded'
                      : 'Not yet passed'}
              </span>
            )}
          </div>
        ) : (
          <ul
            style={{
              listStyle: 'none',
              padding: 0,
              margin: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.45rem',
            }}
          >
            {gradeResult.cases.map((tc) => (
              <li
                key={tc.id}
                style={{
                  padding: '0.55rem 0.7rem',
                  borderRadius: 'var(--radius-sm)',
                  border: `1px solid ${tc.passed ? 'var(--pass-border)' : 'var(--fail-border)'}`,
                  backgroundColor: tc.passed ? 'var(--pass-soft)' : 'var(--fail-soft)',
                  fontSize: '0.84rem',
                }}
              >
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600 }}
                >
                  {tc.passed ? (
                    <CheckCircle2 size={15} color="var(--pass)" aria-hidden="true" />
                  ) : (
                    <XCircle size={15} color="var(--fail)" aria-hidden="true" />
                  )}
                  <span>{tc.label}</span>
                </div>
                {!tc.passed && (
                  <div
                    style={{
                      marginTop: '0.3rem',
                      fontSize: '0.8rem',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <code style={{ display: 'inline-block', marginBottom: '0.25rem' }}>
                      {tc.message}
                    </code>
                    {!isAssessmentMode && <div>Hint: {tc.hintOnFail}</div>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Progressive Hint Ladder & Optional Solution Reveal (hidden in Assessment Mode) */}
      {!isAssessmentMode && (
        <section
          aria-label="Hints and reference solution"
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
        >
          <div
            style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', alignItems: 'center' }}
          >
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleRevealNextHint}
              disabled={hintsRevealed >= lab.hintLadder.length}
            >
              <HelpCircle size={14} aria-hidden="true" />
              <span>
                {hintsRevealed >= lab.hintLadder.length
                  ? `All ${lab.hintLadder.length} hints revealed`
                  : `Reveal Hint (${hintsRevealed}/${lab.hintLadder.length})`}
              </span>
            </button>

            {!solutionRevealed && !confirmReveal && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setConfirmReveal(true)}
              >
                <Eye size={14} aria-hidden="true" />
                <span>Reveal Reference Solution</span>
              </button>
            )}

            {isVariantAssisted && !isDiagnostic && (
              <span className="badge badge-amber">
                Assisted on variant {activeVariantId} — independent credit disabled on this variant
              </span>
            )}
          </div>

          {confirmReveal && !solutionRevealed && (
            <div className="callout callout-caution">
              <div className="callout-title">Confirm solution reveal</div>
              <p style={{ marginBottom: 'var(--space-2)', fontSize: '0.86rem' }}>
                Revealing the reference solution records this variant as assisted rather than
                independent.
              </p>
              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleConfirmRevealSolution}
                >
                  Yes, show solution
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setConfirmReveal(false)}
                >
                  Keep trying myself
                </button>
              </div>
            </div>
          )}

          {hintsRevealed > 0 && (
            <div className="panel-recessed">
              <div className="callout-title">
                Hints ({hintsRevealed}/{lab.hintLadder.length})
              </div>
              <ol style={{ margin: '0.3rem 0 0', paddingLeft: '1.25rem', fontSize: '0.86rem' }}>
                {lab.hintLadder.slice(0, hintsRevealed).map((hint, idx) => (
                  <li key={idx} style={{ marginBottom: '0.3rem', color: 'var(--text-secondary)' }}>
                    {hint}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {solutionRevealed && (
            <div className="panel-recessed">
              <div className="callout-title">Reference Solution ({resolvedLab.variantId})</div>
              <pre
                tabIndex={0}
                aria-label={`Reference solution code for variant ${resolvedLab.variantId}`}
                style={{ marginTop: '0.4rem', marginBottom: '0.5rem' }}
              >
                <code>{resolvedLab.solutionCode}</code>
              </pre>
              <p style={{ margin: 0, fontSize: '0.85rem' }}>{resolvedLab.solutionExplanation}</p>
            </div>
          )}
        </section>
      )}
    </div>
  );

  return (
    <div
      className="lab-shell"
      data-lab-id={lab.id}
      data-activity={isDiagnostic ? 'explore' : isAssessmentMode ? 'demonstrate' : 'practice'}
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
            <span className="activity-eyebrow">
              {isDiagnostic ? 'Explore' : isAssessmentMode ? 'Demonstrate' : 'Practice'}
            </span>
            <span className="badge badge-accent">{resolvedLab.contextLabel}</span>
            <span className="badge">
              Browser Python · {lab.resourceLimits.timeoutMs / 1000}s timeout ·{' '}
              {Math.round(lab.resourceLimits.maxOutputChars / 1024)}KB cap
            </span>
            {isDiagnostic ? (
              <span className="badge badge-amber">
                Diagnostic Calibration Only (No Lesson Mastery)
              </span>
            ) : isAssessmentMode ? (
              <span className="badge badge-pass">
                <ShieldCheck size={12} aria-hidden="true" />
                Assessment Mode (Unassisted)
              </span>
            ) : (
              <span className="badge badge-amber">
                {isVariantAlreadyPassed
                  ? 'Practice Mode (Historical Pass Preserved)'
                  : 'Practice Mode (Hints & Diagnostics Enabled)'}
              </span>
            )}
            {savedLab?.historicalIndependentPass && (
              <span className="badge badge-pass">
                Independent Pass ({savedLab.historicalIndependentPass.variantId})
              </span>
            )}
            {!savedLab?.historicalIndependentPass && savedLab?.passedAssisted && (
              <span className="badge badge-amber">Assisted Pass</span>
            )}
          </div>
          <h3 style={{ marginBottom: '0.35rem' }}>{resolvedLab.title}</h3>
          <p style={{ marginBottom: 'var(--space-2)', fontSize: '0.92rem' }}>
            <InlineCodeText text={resolvedLab.prompt} />
          </p>
          <ul
            style={{
              margin: 0,
              paddingLeft: '1.2rem',
              fontSize: '0.84rem',
              color: 'var(--text-secondary)',
            }}
          >
            {resolvedLab.requirements.map((req, i) => (
              <li key={i} style={{ marginBottom: '0.2rem' }}>
                <InlineCodeText text={req} />
              </li>
            ))}
          </ul>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-2)',
            alignItems: 'flex-end',
          }}
        >
          {!isDiagnostic && (
            <div
              style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-1)', justifyContent: 'flex-end' }}
              role="group"
              aria-label="Lab attempt mode"
            >
              <button
                type="button"
                className={`btn btn-sm ${effectiveMode === 'assessment' ? 'btn-primary' : ''}`}
                disabled={isVariantAssisted || isVariantAlreadyPassed}
                onClick={() => handleSelectMode('assessment')}
                title={
                  isVariantAssisted
                    ? 'Variant already assisted — switch to a fresh variant for independent assessment'
                    : isVariantAlreadyPassed
                      ? 'Variant already passed independently — subsequent runs are practice unless you switch to a fresh variant'
                      : 'Hide hints, pitfalls, and solutions to earn independent mastery credit'
                }
              >
                Independent Assessment Mode
              </button>
              <button
                type="button"
                className={`btn btn-sm ${effectiveMode === 'practice' ? 'btn-primary' : ''}`}
                onClick={() => handleSelectMode('practice')}
              >
                Practice Mode
              </button>
            </div>
          )}

          {!isDiagnostic && (isVariantAssisted || isVariantAlreadyPassed) && unseenVariantId && (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={handleSwitchFreshVariant}
            >
              <RefreshCw size={13} aria-hidden="true" />
              <span>Switch to Fresh Assessment Variant</span>
            </button>
          )}

          {showPopoutLink && (
            <Link to={`/lab/${lab.id}`} className="btn btn-sm">
              <Maximize2 size={13} aria-hidden="true" />
              <span>Open in Split Studio</span>
            </Link>
          )}
          <span className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
            Variant {resolvedLab.variantId} · Objectives: {lab.objectiveIds.join(', ')}
          </span>
        </div>
      </div>

      {splitLayout ? (
        <div
          className="lab-split"
          style={{ ['--split-left' as string]: `${splitPercent}%` }}
        >
          {editorPane}
          <div
            role="separator"
            tabIndex={0}
            className="split-handle"
            aria-label="Adjust split pane width"
            aria-orientation="vertical"
            aria-valuemin={35}
            aria-valuemax={68}
            aria-valuenow={splitPercent}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                setSplitPercent((p) => Math.max(35, p - 4));
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                setSplitPercent((p) => Math.min(68, p + 4));
              }
            }}
            onClick={() => setSplitPercent((p) => (p === 52 ? 60 : p === 60 ? 44 : 52))}
            title="Click or use ArrowLeft/ArrowRight to resize panels"
          >
            <span className="split-handle-bar" aria-hidden="true" />
          </div>
          {outputPane}
        </div>
      ) : (
        <>
          {editorPane}
          {outputPane}
        </>
      )}

      {!isAssessmentMode && lab.commonErrors.length > 0 && (
        <details
          open={pitfallOpen}
          onToggle={(e) => handleTogglePitfalls((e.currentTarget as HTMLDetailsElement).open)}
          style={{
            borderTop: '1px solid var(--border-subtle)',
            padding: 'var(--space-3) var(--space-4)',
            backgroundColor: 'var(--bg-recessed)',
          }}
        >
          <summary
            style={{
              cursor: 'pointer',
              fontSize: '0.84rem',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <AlertTriangle size={14} aria-hidden="true" />
            Common Pitfalls &amp; Diagnostics ({lab.commonErrors.length})
          </summary>
          <div style={{ marginTop: 'var(--space-3)', display: 'grid', gap: 'var(--space-2)' }}>
            {lab.commonErrors.map((err, i) => (
              <div
                key={i}
                className="panel"
                style={{ padding: 'var(--space-3)', fontSize: '0.84rem' }}
              >
                <div>
                  <strong>Symptom:</strong> {err.symptom}
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  <strong>Cause:</strong> {err.cause}
                </div>
                <div style={{ color: 'var(--accent-primary)' }}>
                  <strong>Fix:</strong> {err.fix}
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
