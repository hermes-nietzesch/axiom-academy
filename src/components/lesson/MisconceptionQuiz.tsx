import { useRef, useState } from 'react';
import { CheckCircle2, RefreshCw, XCircle } from 'lucide-react';
import type { MisconceptionCheck } from '@curriculum/schemas/lesson.schema';
import { getResolvedQuizVariant } from '@curriculum/index';
import { useProgress } from '@/features/progress/ProgressContext';
import { deterministicShuffle, positionLetter } from '@/features/assessment/shuffleOptions';
import { InlineCodeText } from '@/components/common/InlineCodeText';

export function MisconceptionQuiz({ checks }: { checks: MisconceptionCheck[] }) {
  const { state, submitQuizVariantAnswer } = useProgress();
  const [draftSelections, setDraftSelections] = useState<Record<string, string>>({});
  const [activeVariants, setActiveVariants] = useState<Record<string, string>>({});
  const optionRefs = useRef<Record<string, Array<HTMLButtonElement | null>>>({});

  const answeredCount = checks.filter((c) => Boolean(state.quizzes[c.id])).length;
  const correctCount = checks.filter(
    (c) => (state.quizzes[c.id]?.firstAttempt?.correct ?? state.quizzes[c.id]?.correct) === true,
  ).length;
  const pct = checks.length > 0 ? Math.round((correctCount / checks.length) * 100) : 0;

  return (
    <section className="panel" data-activity="remember" aria-labelledby="quiz-heading">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 'var(--space-2)',
          marginBottom: 'var(--space-3)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            <span className="activity-eyebrow">Remember</span>
            <span className="badge badge-amber">Retrieval &amp; Misconception Check</span>
          </div>
          <h2 id="quiz-heading" style={{ marginTop: '0.4rem', marginBottom: '0.2rem' }}>
            Concept Verification (5 Objectives)
          </h2>
          <p style={{ margin: 0, fontSize: '0.88rem' }}>
            Select an option, then commit your answer. Your first attempt locks baseline recognition
            evidence; unseen parallel variants let you re-test understanding.
          </p>
        </div>
        <div className="badge" data-testid="quiz-score-badge">
          {answeredCount === checks.length
            ? `First-Attempt Score: ${correctCount}/${checks.length} (${pct}%)`
            : `${answeredCount}/${checks.length} committed`}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
        {checks.map((item, idx) => {
          const saved = state.quizzes[item.id];
          const activeVariantId = activeVariants[item.id] ?? saved?.activeVariantId ?? 'v1';
          const resolved = getResolvedQuizVariant(item, activeVariantId);
          const displayedOptions = deterministicShuffle(
            resolved.options,
            `${state.assessmentSeed ?? 'default'}:${item.id}:${resolved.variantId}`,
          );

          const committedAttempt =
            saved?.variants?.[resolved.variantId] ??
            (saved?.firstAttempt?.variantId === resolved.variantId
              ? saved.firstAttempt
              : !saved?.firstAttempt && resolved.variantId === 'v1' && saved
                ? {
                    selectedOptionId: saved.selectedOptionId,
                    correct: saved.correct,
                    timestamp: saved.timestamp,
                    variantId: 'v1',
                  }
                : undefined);

          const isCommitted = Boolean(committedAttempt);
          const draftKey = `${item.id}:${resolved.variantId}`;
          const selected = committedAttempt?.selectedOptionId ?? draftSelections[draftKey] ?? '';

          const allVariantIds = ['v1', ...(item.variants?.map((v) => v.variantId) ?? [])];
          const unseenVariantId = allVariantIds.find((vid) => {
            if (vid === resolved.variantId) return false;
            if (saved?.variants?.[vid]) return false;
            if (saved?.firstAttempt?.variantId === vid) return false;
            if (!saved?.firstAttempt && saved && vid === 'v1') return false;
            return true;
          });

          const selectedIdx = displayedOptions.findIndex((o) => o.id === selected);
          const rovingIdx = selectedIdx >= 0 ? selectedIdx : 0;

          const handleRadioKeyDown = (
            e: React.KeyboardEvent<HTMLButtonElement>,
            optIdx: number,
          ) => {
            if (isCommitted) return;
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

          const handleCommitAnswer = () => {
            if (isCommitted || !selected) return;
            submitQuizVariantAnswer({
              quizId: item.id,
              objectiveId: item.objectiveId,
              selectedOptionId: selected,
              correct: selected === resolved.correctOptionId,
              variantId: resolved.variantId,
              contentVersion: resolved.contentVersion,
            });
          };

          const handleSwitchVariant = (nextVariantId: string) => {
            setActiveVariants((prev) => ({ ...prev, [item.id]: nextVariantId }));
          };

          return (
            <article key={item.id} className="panel-recessed">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 'var(--space-2)',
                  marginBottom: '0.4rem',
                }}
              >
                <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Check {idx + 1} · {item.objectiveId} · Variant {resolved.variantId}
                </span>
                <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                  {saved?.firstAttempt && resolved.variantId !== saved.firstAttempt.variantId && (
                    <span className="badge">
                      First attempt ({saved.firstAttempt.variantId}):{' '}
                      {saved.firstAttempt.correct ? 'Correct' : 'Incorrect'} (locked)
                    </span>
                  )}
                  {committedAttempt && (
                    <span
                      className={`badge ${committedAttempt.correct ? 'badge-pass' : 'badge-fail'}`}
                    >
                      {committedAttempt.correct ? 'Correct (Committed)' : 'Needs Review (Committed)'}
                    </span>
                  )}
                </div>
              </div>

              <p style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.6rem' }}>
                <InlineCodeText text={resolved.question} />
              </p>

              {resolved.codeSnippet && (
                <pre
                  tabIndex={0}
                  aria-label={`Code snippet for check ${idx + 1} (${resolved.variantId})`}
                  style={{ marginBottom: 'var(--space-3)' }}
                >
                  <code>{resolved.codeSnippet}</code>
                </pre>
              )}

              <div
                className="choice-list"
                role="radiogroup"
                aria-label={`Question ${idx + 1} (${resolved.variantId}) options`}
              >
                {displayedOptions.map((opt, optIdx) => {
                  const isSelected = selected === opt.id;
                  const isCorrect = opt.id === resolved.correctOptionId;
                  let cls = 'choice-option';
                  if (isCommitted) {
                    if (isCorrect) cls += ' correct';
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
                      disabled={isCommitted}
                      className={cls}
                      onKeyDown={(e) => handleRadioKeyDown(e, optIdx)}
                      onClick={() => {
                        if (isCommitted) return;
                        setDraftSelections((prev) => ({ ...prev, [draftKey]: opt.id }));
                      }}
                    >
                      <span className="mono" style={{ fontWeight: 600 }}>
                        {positionLetter(optIdx)}.
                      </span>
                      <span style={{ fontSize: '0.9rem' }}>
                        <InlineCodeText text={opt.text} />
                      </span>
                    </button>
                  );
                })}
              </div>

              {!isCommitted ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 'var(--space-2)',
                    marginTop: 'var(--space-3)',
                  }}
                >
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    disabled={!selected}
                    onClick={handleCommitAnswer}
                  >
                    Commit Answer
                  </button>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {selectedIdx >= 0
                      ? `Option ${positionLetter(selectedIdx)} selected — commit to lock and reveal explanation.`
                      : 'Select an option above (Arrow keys or click).'}
                  </span>
                </div>
              ) : (
                <div style={{ marginTop: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  <div
                    className={`callout ${committedAttempt?.correct ? 'callout-note' : 'callout-caution'}`}
                    aria-live="polite"
                  >
                    <div
                      className="callout-title"
                      style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                    >
                      {committedAttempt?.correct ? (
                        <CheckCircle2 size={14} color="var(--pass)" aria-hidden="true" />
                      ) : (
                        <XCircle size={14} color="var(--amber)" aria-hidden="true" />
                      )}
                      <span>Explanation (Attempt Locked)</span>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.85rem' }}>
                      <InlineCodeText text={resolved.explanation} />
                    </p>
                  </div>

                  {unseenVariantId && (
                    <div>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => handleSwitchVariant(unseenVariantId)}
                      >
                        <RefreshCw size={13} aria-hidden="true" />
                        <span>Try Fresh Equivalent Variant</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
