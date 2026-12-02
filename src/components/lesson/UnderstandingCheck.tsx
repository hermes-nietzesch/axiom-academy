import { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, RefreshCw, Save, ShieldCheck, XCircle } from 'lucide-react';
import type { MechanismCheckItem } from '@curriculum/schemas/lesson.schema';
import {
  getNextFreshVariantId,
  resolveMechanismVariant,
} from '@/features/assessment/understandingVariants';
import { useProgress } from '@/features/progress/ProgressContext';
import { InlineCodeText } from '@/components/common/InlineCodeText';
import { deterministicShuffle, positionLetter } from '@/features/assessment/shuffleOptions';

export interface UnderstandingCheckProps {
  id: string;
  lessonId?: string;
  title: string;
  objectiveId: string;
  prompt: string;
  codeSnippet?: string;
  expectedConcepts: string[];
  rubricHint: string;
  mechanismCheck?: MechanismCheckItem;
}

interface StoredUnderstandingNote {
  traceAnswer: string;
  reasoning: string;
  updatedAt: string;
}

function parseStoredNote(raw: string | undefined): StoredUnderstandingNote | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredUnderstandingNote>;
    if (typeof parsed.reasoning === 'string' || typeof parsed.traceAnswer === 'string') {
      return {
        traceAnswer: parsed.traceAnswer ?? '',
        reasoning: parsed.reasoning ?? '',
        updatedAt: parsed.updatedAt ?? '',
      };
    }
  } catch {
    return { traceAnswer: '', reasoning: raw, updatedAt: '' };
  }
  return null;
}

export function UnderstandingCheck({
  id,
  lessonId,
  title,
  objectiveId,
  prompt,
  codeSnippet,
  expectedConcepts,
  rubricHint,
  mechanismCheck,
}: UnderstandingCheckProps) {
  const inputBaseId = useId();
  const {
    state,
    saveLessonNote,
    submitUnderstandingCheck,
    recordUnderstandingRubricExposure,
  } = useProgress();
  const storageKey = lessonId ? `understanding:${lessonId}:${id}` : `understanding:${id}`;
  const stored = parseStoredNote(state.notes[storageKey]);

  const [traceAnswer, setTraceAnswer] = useState<string>(stored?.traceAnswer ?? '');
  const [reasoning, setReasoning] = useState<string>(stored?.reasoning ?? '');
  const [revealed, setRevealed] = useState<boolean>(
    Boolean(stored && (stored.reasoning || stored.traceAnswer)),
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const savedMech = mechanismCheck
    ? state.understandingChecks?.[mechanismCheck.id]
    : undefined;
  const [activeVariantId, setActiveVariantId] = useState<string>(
    savedMech?.activeVariantId ?? 'v1',
  );
  const [draftSelections, setDraftSelections] = useState<Record<string, string>>({});
  const mechOptionRefs = useRef<Record<string, Array<HTMLButtonElement | null>>>({});

  useEffect(() => {
    const nextStored = parseStoredNote(state.notes[storageKey]);
    if (nextStored) {
      setTraceAnswer(nextStored.traceAnswer);
      setReasoning(nextStored.reasoning);
      setRevealed(Boolean(nextStored.reasoning || nextStored.traceAnswer));
    }
  }, [storageKey, state.notes]);

  useEffect(() => {
    if (savedMech?.activeVariantId) {
      setActiveVariantId(savedMech.activeVariantId);
    }
  }, [savedMech?.activeVariantId]);

  const v1Committed = Boolean(
    savedMech?.variants?.v1 ||
      (!savedMech?.firstAttempt && savedMech?.selectedOptionId),
  );
  const isV1RubricExposed = Boolean(
    savedMech?.rubricExposedBeforeV1 ||
      (revealed && !v1Committed),
  );

  // Sync exposure if a learner loaded existing revealed notes before v1 commit
  useEffect(() => {
    if (mechanismCheck && revealed && !v1Committed && !savedMech?.rubricExposedBeforeV1) {
      recordUnderstandingRubricExposure(mechanismCheck.id, objectiveId);
    }
  }, [
    mechanismCheck,
    objectiveId,
    revealed,
    v1Committed,
    savedMech?.rubricExposedBeforeV1,
    recordUnderstandingRubricExposure,
  ]);

  const assessmentSeed = state.assessmentSeed ?? 'default';
  const resolvedMech = mechanismCheck
    ? resolveMechanismVariant(mechanismCheck, codeSnippet, activeVariantId, assessmentSeed)
    : null;

  const committedAttempt =
    mechanismCheck && resolvedMech
      ? savedMech?.variants?.[resolvedMech.variantId] ??
        (savedMech?.firstAttempt?.variantId === resolvedMech.variantId
          ? savedMech.firstAttempt
          : !savedMech?.firstAttempt &&
              resolvedMech.variantId === 'v1' &&
              savedMech?.selectedOptionId
            ? {
                selectedOptionId: savedMech.selectedOptionId,
                correct: savedMech.correct,
                timestamp: savedMech.timestamp,
                variantId: 'v1',
                assisted: savedMech.rubricExposedBeforeV1,
              }
            : undefined)
      : undefined;

  const hasVerifiedMechPass = Boolean(
    mechanismCheck &&
      state.evidenceRecords.some(
        (rec) =>
          rec.itemId === mechanismCheck.id &&
          rec.evidenceType === 'understanding' &&
          rec.outcome === 'pass' &&
          !rec.assisted,
      ),
  );

  const allVariantIds = mechanismCheck
    ? ['v1', ...(mechanismCheck.variants?.map((v) => v.variantId) ?? [])]
    : [];
  const attemptedVariantIds = new Set<string>(Object.keys(savedMech?.variants ?? {}));
  if (savedMech?.firstAttempt?.variantId) {
    attemptedVariantIds.add(savedMech.firstAttempt.variantId);
  }
  if (!savedMech?.firstAttempt && savedMech?.selectedOptionId) {
    attemptedVariantIds.add('v1');
  }
  const nextFreshVariantId = mechanismCheck && resolvedMech
    ? getNextFreshVariantId({
        authoredVariantIds: allVariantIds,
        attemptedVariantIds,
        activeVariantId: resolvedMech.variantId,
        excludeV1: isV1RubricExposed,
      })
    : undefined;
  const priorLockedRetries = Array.from(attemptedVariantIds).filter(
    (vid) => vid !== resolvedMech?.variantId && vid !== savedMech?.firstAttempt?.variantId,
  );

  const handleSaveAndCompare = () => {
    if (!traceAnswer.trim() && !reasoning.trim()) {
      setValidationError(
        'Write your short trace or explanation first before comparing key concepts.',
      );
      return;
    }
    setValidationError(null);
    if (mechanismCheck && !v1Committed) {
      recordUnderstandingRubricExposure(mechanismCheck.id, objectiveId);
    }
    const payload: StoredUnderstandingNote = {
      traceAnswer: traceAnswer.trim(),
      reasoning: reasoning.trim(),
      updatedAt: new Date().toISOString(),
    };
    saveLessonNote(storageKey, JSON.stringify(payload));
    setRevealed(true);
  };

  const displayedMechOptions =
    mechanismCheck && resolvedMech
      ? deterministicShuffle(
          resolvedMech.options,
          `${state.assessmentSeed ?? 'default'}:${mechanismCheck.id}:${resolvedMech.variantId}`,
        )
      : [];
  const draftKey =
    mechanismCheck && resolvedMech
      ? `${mechanismCheck.id}:${resolvedMech.variantId}`
      : id;
  const activeMechId =
    committedAttempt?.selectedOptionId ?? draftSelections[draftKey] ?? '';
  const selectedMechIdx = displayedMechOptions.findIndex((o) => o.id === activeMechId);
  const rovingMechIdx = selectedMechIdx >= 0 ? selectedMechIdx : 0;

  const handleMechKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    optIdx: number,
  ) => {
    if (committedAttempt || displayedMechOptions.length === 0) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      nextIdx = (optIdx + 1) % displayedOptionsLength(displayedMechOptions.length);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      nextIdx = (optIdx - 1 + displayedMechOptions.length) % displayedMechOptions.length;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      const nextOpt = displayedMechOptions[nextIdx];
      setDraftSelections((prev) => ({ ...prev, [draftKey]: nextOpt.id }));
      mechOptionRefs.current[draftKey]?.[nextIdx]?.focus();
    }
  };

  function displayedOptionsLength(len: number): number {
    return len > 0 ? len : 1;
  }

  const handleCommitMechanism = () => {
    if (!mechanismCheck || !resolvedMech || committedAttempt || !activeMechId) return;
    const isAssistedSubmission = resolvedMech.variantId === 'v1' && isV1RubricExposed;
    submitUnderstandingCheck({
      checkId: mechanismCheck.id,
      objectiveId,
      selectedOptionId: activeMechId,
      correct: activeMechId === resolvedMech.correctOptionId,
      variantId: resolvedMech.variantId,
      assisted: isAssistedSubmission,
    });
  };

  const handleSwitchVariant = (nextVid: string) => {
    setActiveVariantId(nextVid);
  };

  const isActiveV1Exposed =
    resolvedMech?.variantId === 'v1' &&
    Boolean(isV1RubricExposed || committedAttempt?.assisted);

  return (
    <section
      id={id}
      className="panel"
      data-activity="remember"
      aria-labelledby={`${inputBaseId}-heading`}
      data-testid="understanding-check"
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 'var(--space-2)',
          marginBottom: 'var(--space-2)',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', alignItems: 'center' }}>
          <span className="activity-eyebrow">Remember</span>
          <span className="badge badge-accent">Understanding Check</span>
          <span className="badge badge-amber">Self-Reported Explanation (Local Only)</span>
        </div>
        <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
          {objectiveId}
        </span>
      </div>

      <h3 id={`${inputBaseId}-heading`} style={{ marginBottom: '0.35rem' }}>
        {title}
      </h3>
      <p style={{ fontSize: '0.92rem' }}>
        <InlineCodeText text={prompt} />
      </p>

      {codeSnippet && (
        <pre
          tabIndex={0}
          aria-label={`${title} code snippet`}
          style={{ marginBottom: 'var(--space-3)' }}
        >
          <code>{codeSnippet}</code>
        </pre>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        <div>
          <label
            htmlFor={`${inputBaseId}-trace`}
            style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, marginBottom: '0.3rem' }}
          >
            Short Trace / Expected Output
          </label>
          <input
            id={`${inputBaseId}-trace`}
            type="text"
            className="text-input mono"
            placeholder="e.g., 82 85 True"
            value={traceAnswer}
            onChange={(e) => setTraceAnswer(e.target.value)}
          />
        </div>

        <div>
          <label
            htmlFor={`${inputBaseId}-reasoning`}
            style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, marginBottom: '0.3rem' }}
          >
            Your Explanation (Why did this happen?)
          </label>
          <textarea
            id={`${inputBaseId}-reasoning`}
            className="textarea-input"
            placeholder="Explain in 1-3 sentences which variable rebound, what object types were created, or why an error occurs..."
            value={reasoning}
            onChange={(e) => setReasoning(e.target.value)}
          />
        </div>
      </div>

      {validationError && (
        <p role="alert" style={{ color: 'var(--fail)', fontSize: '0.84rem', margin: '0.5rem 0 0' }}>
          {validationError}
        </p>
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-2)',
          marginTop: 'var(--space-3)',
        }}
      >
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={handleSaveAndCompare}
        >
          <Save size={14} aria-hidden="true" />
          <span>{revealed ? 'Update Local Note' : 'Save & Compare Key Concepts'}</span>
        </button>

        <span
          style={{
            fontSize: '0.78rem',
            color: 'var(--text-muted)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.3rem',
          }}
        >
          <Info size={13} aria-hidden="true" />
          <span>Saved locally as study reflection — does not count as verified implementation.</span>
        </span>
      </div>

      {revealed && (
        <div
          className="callout callout-note"
          style={{ marginTop: 'var(--space-4)' }}
          aria-live="polite"
        >
          <div
            className="callout-title"
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <CheckCircle2 size={14} color="var(--accent-primary)" aria-hidden="true" />
            <span>Self-Check Comparison &amp; Key Concepts</span>
          </div>

          {expectedConcepts.length > 0 && (
            <ul style={{ margin: '0.35rem 0 0.5rem', paddingLeft: '1.2rem', fontSize: '0.86rem' }}>
              {expectedConcepts.map((concept, idx) => (
                <li key={idx} style={{ marginBottom: '0.2rem' }}>
                  <InlineCodeText text={concept} />
                </li>
              ))}
            </ul>
          )}

          <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            <strong>Rubric hint:</strong> <InlineCodeText text={rubricHint} />
          </p>
        </div>
      )}

      {mechanismCheck && resolvedMech && (
        <div
          className="panel-recessed"
          style={{ marginTop: 'var(--space-4)' }}
          data-testid={`mechanism-check-${mechanismCheck.id}`}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 'var(--space-2)',
              marginBottom: '0.5rem',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', alignItems: 'center' }}>
              <span className="badge badge-pass">
                <ShieldCheck size={12} aria-hidden="true" />
                Deterministic Mechanism Verification ({objectiveId})
              </span>
              {resolvedMech.variantId !== 'v1' && (
                <span className="badge badge-indigo">Variant {resolvedMech.variantId}</span>
              )}
            </div>
            {hasVerifiedMechPass ? (
              <span className="badge badge-pass">Understanding Verified</span>
            ) : isActiveV1Exposed ? (
              <span className="badge badge-amber">Formative Only (Rubric Exposed)</span>
            ) : committedAttempt && !committedAttempt.correct ? (
              <span className="badge badge-fail">Needs Review</span>
            ) : null}
          </div>

          {isActiveV1Exposed && (
            <div
              className="callout callout-caution"
              style={{ marginBottom: 'var(--space-3)' }}
              role="note"
            >
              <div className="callout-title" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <AlertTriangle size={14} aria-hidden="true" />
                <span>Rubric Revealed Before Assessment (Formative Only)</span>
              </div>
              <p style={{ margin: 0, fontSize: '0.84rem' }}>
                Key concepts for Variant v1 were revealed before committing an answer, so Variant v1 cannot grant independent understanding credit. Use a fresh equivalent mechanism check below to verify independent understanding.
              </p>
            </div>
          )}

          {savedMech?.firstAttempt && resolvedMech.variantId !== savedMech.firstAttempt.variantId && (
            <div style={{ marginBottom: '0.45rem', display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
              <span className="badge">
                First attempt ({savedMech.firstAttempt.variantId}):{' '}
                {savedMech.firstAttempt.assisted
                  ? 'Formative only (rubric exposed)'
                  : savedMech.firstAttempt.correct
                    ? 'Verified'
                    : 'Missed'}{' '}
                (locked)
              </span>
              {priorLockedRetries.length > 0 && (
                <span className="badge">
                  Prior retries locked: {priorLockedRetries.join(', ')}
                </span>
              )}
            </div>
          )}

          {resolvedMech.variantId !== 'v1' && resolvedMech.codeSnippet && (
            <pre
              tabIndex={0}
              aria-label={`Equivalent trace code snippet (${resolvedMech.variantId})`}
              style={{ marginBottom: 'var(--space-3)' }}
            >
              <code>{resolvedMech.codeSnippet}</code>
            </pre>
          )}

          <p style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '0.6rem' }}>
            <InlineCodeText text={resolvedMech.prompt} />
          </p>

          <div
            className="choice-list"
            role="radiogroup"
            aria-label={`Mechanism check options for ${objectiveId} (${resolvedMech.variantId})`}
          >
            {displayedMechOptions.map((opt, optIdx) => {
              const isSelected = activeMechId === opt.id;
              const isCorrectOpt = opt.id === resolvedMech.correctOptionId;
              let cls = 'choice-option';
              if (committedAttempt) {
                if (isCorrectOpt) cls += ' correct';
                else if (isSelected) cls += ' incorrect';
              } else if (isSelected) {
                cls += ' selected';
              }

              return (
                <button
                  key={opt.id}
                  data-option-id={opt.id}
                  ref={(el) => {
                    if (!mechOptionRefs.current[draftKey]) {
                      mechOptionRefs.current[draftKey] = [];
                    }
                    mechOptionRefs.current[draftKey][optIdx] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  tabIndex={optIdx === rovingMechIdx ? 0 : -1}
                  disabled={Boolean(committedAttempt)}
                  className={cls}
                  onKeyDown={(e) => handleMechKeyDown(e, optIdx)}
                  onClick={() =>
                    !committedAttempt &&
                    setDraftSelections((prev) => ({ ...prev, [draftKey]: opt.id }))
                  }
                >
                  <span className="mono" style={{ fontWeight: 600 }}>
                    {positionLetter(optIdx)}.
                  </span>
                  <span style={{ fontSize: '0.88rem' }}>
                    <InlineCodeText text={opt.text} />
                  </span>
                </button>
              );
            })}
          </div>

          {!committedAttempt ? (
            <div style={{ marginTop: 'var(--space-3)', display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={!activeMechId}
                onClick={handleCommitMechanism}
              >
                Verify Mechanism Explanation
              </button>
              {isActiveV1Exposed && nextFreshVariantId && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => handleSwitchVariant(nextFreshVariantId)}
                >
                  <RefreshCw size={13} aria-hidden="true" />
                  <span>Try Fresh Equivalent Mechanism Check</span>
                </button>
              )}
            </div>
          ) : (
            <div style={{ marginTop: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              <div
                className={`callout ${
                  committedAttempt.correct && !committedAttempt.assisted
                    ? 'callout-note'
                    : 'callout-caution'
                }`}
                aria-live="polite"
              >
                <div className="callout-title" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  {committedAttempt.correct && !committedAttempt.assisted ? (
                    <CheckCircle2 size={14} color="var(--pass)" aria-hidden="true" />
                  ) : (
                    <XCircle size={14} color="var(--amber)" aria-hidden="true" />
                  )}
                  <span>
                    {committedAttempt.assisted
                      ? 'Formative Feedback (Rubric Exposed — No Credit)'
                      : 'Mechanism Explanation'}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: '0.85rem' }}>
                  <InlineCodeText text={resolvedMech.explanation} />
                </p>
              </div>

              {!hasVerifiedMechPass && nextFreshVariantId && (
                <div>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => handleSwitchVariant(nextFreshVariantId)}
                  >
                    <RefreshCw size={13} aria-hidden="true" />
                    <span>Try Fresh Equivalent Mechanism Check</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
