import { useRef, useState } from 'react';
import { CheckCircle2, LockOpen, XCircle } from 'lucide-react';
import type { LessonPack } from '@curriculum/schemas/lesson.schema';
import { useProgress } from '@/features/progress/ProgressContext';
import { deterministicShuffle } from '@/features/assessment/shuffleOptions';

export function PredictionChallenge({
  challenge,
}: {
  challenge: LessonPack['predictionChallenge'];
}) {
  const { state, submitPrediction } = useProgress();
  const saved = state.predictions[challenge.id];

  const [selectedId, setSelectedId] = useState<string>(saved?.selectedOptionId ?? '');
  const [reasoning, setReasoning] = useState<string>(saved?.reasoningNote ?? '');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const displayedOptions = deterministicShuffle(
    challenge.options,
    `${state.assessmentSeed ?? 'default'}:${challenge.id}:v1`,
  );

  const selectedIdx = displayedOptions.findIndex((o) => o.id === selectedId);
  const rovingIdx = selectedIdx >= 0 ? selectedIdx : 0;

  const handleRadioKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    optIdx: number,
  ) => {
    if (saved?.revealed) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      nextIdx = (optIdx + 1) % displayedOptions.length;
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      nextIdx = (optIdx - 1 + displayedOptions.length) % displayedOptions.length;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      const nextOpt = displayedOptions[nextIdx];
      setSelectedId(nextOpt.id);
      optionRefs.current[nextIdx]?.focus();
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
      correct: selectedId === challenge.correctOptionId,
    });
  };

  return (
    <section
      className="panel"
      data-activity="explore"
      aria-labelledby="prediction-heading"
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: 'var(--space-2)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          <span className="activity-eyebrow">Explore</span>
          <span className="badge badge-accent">Predict Before Reveal</span>
        </div>
        <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
          {challenge.objectiveIds.join(' · ')}
        </span>
      </div>

      <h2 id="prediction-heading">{challenge.title}</h2>
      <p style={{ fontSize: '0.94rem' }}>{challenge.prompt}</p>

      <pre tabIndex={0} aria-label="Prediction code snippet" style={{ marginBottom: 'var(--space-4)' }}>
        <code>{challenge.code}</code>
      </pre>

      <div className="choice-list" role="radiogroup" aria-label="Predicted stdout options">
        {displayedOptions.map((opt, optIdx) => {
          const isSelected = selectedId === opt.id;
          const isRevealed = Boolean(saved?.revealed);
          const isCorrectOption = opt.id === challenge.correctOptionId;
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
                optionRefs.current[optIdx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isSelected}
              tabIndex={optIdx === rovingIdx ? 0 : -1}
              className={cls}
              onKeyDown={(e) => handleRadioKeyDown(e, optIdx)}
              onClick={() => !saved?.revealed && setSelectedId(opt.id)}
              disabled={Boolean(saved?.revealed)}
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
          onChange={(e) => setReasoning(e.target.value)}
          disabled={Boolean(saved?.revealed)}
        />
      </div>

      {errorMsg && (
        <p role="alert" style={{ color: 'var(--fail)', fontSize: '0.85rem', marginTop: 'var(--space-2)', marginBottom: 0 }}>
          {errorMsg}
        </p>
      )}

      {!saved?.revealed ? (
        <div style={{ marginTop: 'var(--space-3)' }}>
          <button type="button" className="btn btn-primary" onClick={handleReveal}>
            <LockOpen size={15} aria-hidden="true" />
            <span>Lock Prediction &amp; Reveal Output</span>
          </button>
        </div>
      ) : (
        <div
          className={`callout ${saved.correct ? 'callout-note' : 'callout-caution'}`}
          style={{ marginTop: 'var(--space-4)' }}
          aria-live="polite"
        >
          <div className="callout-title" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            {saved.correct ? (
              <CheckCircle2 size={15} color="var(--pass)" aria-hidden="true" />
            ) : (
              <XCircle size={15} color="var(--amber)" aria-hidden="true" />
            )}
            <span>
              {saved.correct
                ? 'Prediction matched exact Python output'
                : `Actual output: ${challenge.actualOutput}`}
            </span>
          </div>
          <p style={{ margin: 0, fontSize: '0.88rem' }}>{challenge.explanation}</p>
        </div>
      )}
    </section>
  );
}
