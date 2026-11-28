import { useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import type { MisconceptionCheck } from '@curriculum/schemas/lesson.schema';
import { useProgress } from '@/features/progress/ProgressContext';

export function MisconceptionQuiz({ checks }: { checks: MisconceptionCheck[] }) {
  const { state, submitQuizAnswer } = useProgress();
  const [draftSelections, setDraftSelections] = useState<Record<string, string>>({});

  const answeredCount = checks.filter((c) => Boolean(state.quizzes[c.id])).length;
  const correctCount = checks.filter((c) => state.quizzes[c.id]?.correct).length;
  const pct = checks.length > 0 ? Math.round((correctCount / checks.length) * 100) : 0;

  return (
    <section className="panel" aria-labelledby="quiz-heading">
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: 'var(--space-3)' }}>
        <div>
          <span className="badge badge-accent">Retrieval &amp; Misconception Check</span>
          <h2 id="quiz-heading" style={{ marginTop: '0.4rem', marginBottom: '0.2rem' }}>
            Concept Verification (5 Objectives)
          </h2>
          <p style={{ margin: 0, fontSize: '0.88rem' }}>
            Formative baseline target: 80% (4/5), paired with independent lab execution.
          </p>
        </div>
        <div className="badge" data-testid="quiz-score-badge">
          {answeredCount === checks.length
            ? `Score: ${correctCount}/${checks.length} (${pct}%)`
            : `${answeredCount}/${checks.length} answered`}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
        {checks.map((item, idx) => {
          const saved = state.quizzes[item.id];
          const selected = saved?.selectedOptionId ?? draftSelections[item.id] ?? '';

          return (
            <article key={item.id} className="panel-recessed">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-2)', marginBottom: '0.4rem' }}>
                <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Check {idx + 1} · {item.objectiveId}
                </span>
                {saved && (
                  <span className={`badge ${saved.correct ? 'badge-pass' : 'badge-fail'}`}>
                    {saved.correct ? 'Correct' : 'Needs Review'}
                  </span>
                )}
              </div>

              <p style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.6rem' }}>
                {item.question}
              </p>

              {item.codeSnippet && (
                <pre style={{ marginBottom: 'var(--space-3)' }}>
                  <code>{item.codeSnippet}</code>
                </pre>
              )}

              <div className="choice-list" role="radiogroup" aria-label={`Question ${idx + 1} options`}>
                {item.options.map((opt) => {
                  const isSelected = selected === opt.id;
                  const isCorrect = opt.id === item.correctOptionId;
                  let cls = 'choice-option';
                  if (saved) {
                    if (isCorrect) cls += ' correct';
                    else if (isSelected) cls += ' incorrect';
                  } else if (isSelected) {
                    cls += ' selected';
                  }

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      className={cls}
                      onClick={() => {
                        setDraftSelections((prev) => ({ ...prev, [item.id]: opt.id }));
                        submitQuizAnswer({
                          quizId: item.id,
                          objectiveId: item.objectiveId,
                          selectedOptionId: opt.id,
                          correct: opt.id === item.correctOptionId,
                        });
                      }}
                    >
                      <span className="mono" style={{ fontWeight: 600 }}>
                        {opt.id.toUpperCase()}.
                      </span>
                      <span style={{ fontSize: '0.9rem' }}>{opt.text}</span>
                    </button>
                  );
                })}
              </div>

              {saved && (
                <div
                  className={`callout ${saved.correct ? 'callout-note' : 'callout-caution'}`}
                  style={{ marginTop: 'var(--space-3)' }}
                  aria-live="polite"
                >
                  <div className="callout-title" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    {saved.correct ? (
                      <CheckCircle2 size={14} color="var(--pass)" aria-hidden="true" />
                    ) : (
                      <XCircle size={14} color="var(--amber)" aria-hidden="true" />
                    )}
                    <span>Explanation</span>
                  </div>
                  <p style={{ margin: 0, fontSize: '0.85rem' }}>{item.explanation}</p>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
