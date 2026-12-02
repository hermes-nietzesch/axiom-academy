import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, LockOpen, RefreshCw, XCircle } from 'lucide-react';
import type { LessonPack } from '@curriculum/schemas/lesson.schema';
import {
  getNextFreshVariantId,
  resolvePredictionVariant,
} from '@/features/assessment/understandingVariants';
import { useProgress } from '@/features/progress/ProgressContext';
import { deterministicShuffle } from '@/features/assessment/shuffleOptions';
import { InlineCodeText } from '@/components/common/InlineCodeText';

export function PredictionChallenge({
  challenge,
}: {
  challenge: LessonPack['predictionChallenge'];
}) {
  const { state, submitPrediction } = useProgress();
  const saved = state.predictions[challenge.id];

  const [activeVariantId, setActiveVariantId] = useState<string>(
    saved?.activeVariantId ?? 'v1',
  );
  const [draftSelections, setDraftSelections] = useState<Record<string, string>>({});
  const [draftReasoning, setDraftReasoning] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string>('');
  const optionRefs = useRef<Record<string, Array<HTMLButtonElement | null>>>({});

  const assessmentSeed = state.assessmentSeed ?? 'default';
  const resolved = resolvePredictionVariant(challenge, activeVariantId, assessmentSeed);
  const committedAttempt =
    saved?.variants?.[resolved.variantId] ??
    (saved?.firstAttempt?.variantId === resolved.variantId
      ? saved.firstAttempt
      : !saved?.firstAttempt && resolved.variantId === 'v1' && saved?.revealed
        ? {
            selectedOptionId: saved.selectedOptionId,
            reasoningNote: saved.reasoningNote,
            correct: saved.correct,
            timestamp: saved.timestamp,
            variantId: 'v1',
          }
        : undefined);

  const isRevealed = Boolean(committedAttempt);
  const draftKey = `${challenge.id}:${resolved.variantId}`;
  const selectedId = committedAttempt?.selectedOptionId ?? draftSelections[draftKey] ?? '';
  const reasoning = committedAttempt?.reasoningNote ?? draftReasoning[draftKey] ?? '';

  useEffect(() => {
    if (saved?.activeVariantId) {
      setActiveVariantId(saved.activeVariantId);
    }
  }, [saved?.activeVariantId]);

  const hasVerifiedUnderstandingPass = state.evidenceRecords.some(
    (rec) =>
      rec.itemId === challenge.id &&
      rec.evidenceType === 'understanding' &&
      rec.outcome === 'pass' &&
      !rec.assisted,
  );

  const allVariantIds = ['v1', ...(challenge.variants?.map((v) => v.variantId) ?? [])];
  const attemptedVariantIds = new Set<string>(Object.keys(saved?.variants ?? {}));
  if (saved?.firstAttempt?.variantId) {
    attemptedVariantIds.add(saved.firstAttempt.variantId);
  }
  if (!saved?.firstAttempt && saved?.revealed) {
    attemptedVariantIds.add('v1');
  }
  const nextFreshVariantId = getNextFreshVariantId({
    authoredVariantIds: allVariantIds,
    attemptedVariantIds,
    activeVariantId: resolved.variantId,
    excludeV1: Boolean(saved?.revealed),
  });
  const priorLockedRetries = Array.from(attemptedVariantIds).filter(
    (vid) => vid !== resolved.variantId && vid !== saved?.firstAttempt?.variantId,
  );

  const displayedOptions = deterministicShuffle(
    resolved.options,
    `${state.assessmentSeed ?? 'default'}:${challenge.id}:${resolved.variantId}`,
  );

  const selectedIdx = displayedOptions.findIndex((o) => o.id === selectedId);
  const rovingIdx = selectedIdx >= 0 ? selectedIdx : 0;

  const handleRadioKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    optIdx: number,
  ) => {
    if (isRevealed) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      nextIdx = (optIdx + 1) % displayedOptions.length;
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      nextIdx = (optIdx - 1 + displayedOptions.length) % displayedOptions.length;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      const nextOpt = displayedOptions[nextIdx];
      setDraftSelections((prev) => ({ ...prev, [draftKey]: nextOpt.id }));
      optionRefs.current[draftKey]?.[nextIdx]?.focus();
    }
  };

  const handleReveal = () => {
    if (!selectedId) {
      setErrorMsg('Select one predicted output before revealing the execution result.');
      return;
    }
    setErrorMsg('');
    submitPrediction({
      challengeId: challenge.id,
      selectedOptionId: selectedId,
      reasoningNote: reasoning.trim(),
      correct: selectedId === resolved.correctOptionId,
      variantId: resolved.variantId,
    });
  };

  const handleSwitchVariant = (nextVid: string) => {
    setErrorMsg('');
    setActiveVariantId(nextVid);
  };

  const needsRecovery = Boolean(saved?.revealed && !hasVerifiedUnderstandingPass);

  return (
    <section
      className="panel"
      data-activity="explore"
      aria-labelledby="prediction-heading"
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 'var(--space-2)',
          marginBottom: 'var(--space-2)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          <span className="activity-eyebrow">Explore</span>
          <span className="badge badge-accent">Predict Before Reveal</span>
          {hasVerifiedUnderstandingPass ? (
            <span className="badge badge-pass">Understanding Verified</span>
          ) : saved?.revealed ? (
            <span className="badge badge-amber">Recovery Check Available</span>
          ) : null}
          {resolved.variantId !== 'v1' && (
            <span className="badge badge-indigo">Recovery Variant {resolved.variantId}</span>
          )}
        </div>
        <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
          {challenge.objectiveIds.join(' · ')}
        </span>
      </div>

      {saved?.firstAttempt && resolved.variantId !== saved.firstAttempt.variantId && (
        <div style={{ marginBottom: 'var(--space-2)', display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          <span className="badge">
            Opening prediction ({saved.firstAttempt.variantId}):{' '}
            {saved.firstAttempt.correct ? 'Matched' : 'Formative misprediction'} (locked)
          </span>
          {priorLockedRetries.length > 0 && (
            <span className="badge">
              Prior retries locked: {priorLockedRetries.join(', ')}
            </span>
          )}
        </div>
      )}

      <h2 id="prediction-heading">{resolved.title}</h2>
      <p style={{ fontSize: '0.94rem' }}>{resolved.prompt}</p>

      <pre tabIndex={0} aria-label="Prediction code snippet" style={{ marginBottom: 'var(--space-4)' }}>
        <code>{resolved.code}</code>
      </pre>

      <div className="choice-list" role="radiogroup" aria-label={`Predicted stdout options (${resolved.variantId})`}>
        {displayedOptions.map((opt, optIdx) => {
          const isSelected = selectedId === opt.id;
          const isCorrectOption = opt.id === resolved.correctOptionId;
          let cls = 'choice-option';
          if (isRevealed) {
            if (isCorrectOption) cls += ' correct';
            else if (isSelected) cls += ' incorrect';
          } else if (isSelected) {
            cls += ' selected';
          }

          return (
            <button
              key={opt.id}
              data-option-id={opt.id}
              ref={(el) => {
                if (!optionRefs.current[draftKey]) {
                  optionRefs.current[draftKey] = [];
                }
                optionRefs.current[draftKey][optIdx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isSelected}
              tabIndex={optIdx === rovingIdx ? 0 : -1}
              className={cls}
              onKeyDown={(e) => handleRadioKeyDown(e, optIdx)}
              onClick={() => !isRevealed && setDraftSelections((prev) => ({ ...prev, [draftKey]: opt.id }))}
              disabled={isRevealed}
            >
              <span className="mono" style={{ fontWeight: 600 }}>
                {isSelected ? '●' : '○'}
              </span>
              <code>{opt.label}</code>
            </button>
          );
        })}
      </div>

      <div style={{ marginTop: 'var(--space-3)' }}>
        <label htmlFor="prediction-reasoning" style={{ display: 'block', fontSize: '0.84rem', fontWeight: 500, marginBottom: '0.35rem' }}>
          Your brief reasoning (optional, strengthens recall):
        </label>
        <textarea
          id="prediction-reasoning"
          className="textarea-input"
          placeholder="e.g., Why is same_before_cast False, and why didn't final_score change to 90.0?"
          value={reasoning}
          onChange={(e) =>
            setDraftReasoning((prev) => ({ ...prev, [draftKey]: e.target.value }))
          }
          disabled={isRevealed}
        />
      </div>

      {errorMsg && (
        <p role="alert" style={{ color: 'var(--fail)', fontSize: '0.85rem', marginTop: 'var(--space-2)', marginBottom: 0 }}>
          {errorMsg}
        </p>
      )}

      {!isRevealed ? (
        <div style={{ marginTop: 'var(--space-3)' }}>
          <button type="button" className="btn btn-primary" onClick={handleReveal}>
            <LockOpen size={15} aria-hidden="true" />
            <span>Lock Prediction &amp; Reveal Output</span>
          </button>
        </div>
      ) : (
        <div style={{ marginTop: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          <div
            className={`callout ${committedAttempt?.correct ? 'callout-note' : 'callout-caution'}`}
            aria-live="polite"
          >
            <div className="callout-title" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              {committedAttempt?.correct ? (
                <CheckCircle2 size={15} color="var(--pass)" aria-hidden="true" />
              ) : (
                <XCircle size={15} color="var(--amber)" aria-hidden="true" />
              )}
              <span>
                {committedAttempt?.correct
                  ? 'Prediction matched exact Python output'
                  : `Actual output: ${resolved.actualOutput}`}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '0.88rem' }}>
              <InlineCodeText text={resolved.explanation} />
            </p>
          </div>

          {needsRecovery && (
            <div className="panel-recessed" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
              <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                First mispredictions (and migrated predictions) are formative. After reviewing the explanation above, prove your understanding on a fresh trace:
              </span>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => handleSwitchVariant(nextFreshVariantId)}
              >
                <RefreshCw size={13} aria-hidden="true" />
                <span>Try Fresh Equivalent Understanding Check</span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
