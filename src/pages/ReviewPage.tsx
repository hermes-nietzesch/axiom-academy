import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, Eye, Info, RotateCcw } from 'lucide-react';
import { getAllRecallItems } from '@curriculum/index';
import { useProgress } from '@/features/progress/ProgressContext';
import { getReviewQueue, REVIEW_INTERVALS_DAYS } from '@/features/review/scheduler';

export function ReviewPage() {
  const { state, submitReviewResult } = useProgress();
  const recallItems = getAllRecallItems();
  const { dueNow, upcoming, unscheduled } = getReviewQueue(state, recallItems);

  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [allowEarlyPractice, setAllowEarlyPractice] = useState(false);

  const activeQueue = allowEarlyPractice ? [...dueNow, ...upcoming] : dueNow;

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: true }));
  };

  const handleGradeRecall = (recallId: string, objectiveId: string, correct: boolean) => {
    submitReviewResult({ recallId, objectiveId, correct });
    setRevealedIds((prev) => ({ ...prev, [recallId]: false }));
  };

  return (
    <div className="page-stack">
      <header className="page-header">
        <div style={{ maxWidth: '72ch' }}>
          <span className="badge badge-accent" style={{ marginBottom: '0.45rem' }}>
            Spaced Active Recall · Local Heuristic
          </span>
          <h1>Review Queue</h1>
          <p style={{ margin: 0 }}>
            Durable retention depends on retrieving mechanisms from memory before re-reading notes.
            Items enter the queue automatically after you demonstrate an objective in Lesson 01.
          </p>
        </div>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.86rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={allowEarlyPractice}
            onChange={(e) => setAllowEarlyPractice(e.target.checked)}
          />
          <span>Include upcoming scheduled items ({upcoming.length}) for early practice</span>
        </label>
      </header>

      {/* Honest Heuristic Notice */}
      <div className="callout callout-note">
        <div className="callout-title" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <Info size={14} aria-hidden="true" />
          <span>Rule-Based Initial Heuristic Notice</span>
        </div>
        <p style={{ margin: 0, fontSize: '0.88rem' }}>
          AXIOM Sprint 0 schedules recall at{' '}
          <code>[{REVIEW_INTERVALS_DAYS.join(', ')}]</code> days as a rule-based initial heuristic
          (inspired by spacing literature). Answering correctly advances to the next interval; missing
          an item resets its interval to <strong>1 day</strong>.
        </p>
      </div>

      {/* Due / Active Queue */}
      <section className="panel" aria-labelledby="due-queue-heading">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
          <h2 id="due-queue-heading" style={{ margin: 0 }}>
            {allowEarlyPractice ? 'Active & Upcoming Review Items' : 'Due Now'} ({activeQueue.length})
          </h2>
          <span className="badge">{dueNow.length} strictly due</span>
        </div>

        {activeQueue.length === 0 ? (
          <div className="panel-recessed">
            <p style={{ marginBottom: '0.5rem' }}>
              No recall items are currently due.
              {upcoming.length > 0
                ? ` You have ${upcoming.length} item(s) scheduled for future dates.`
                : ' Complete objectives in Lesson 01 (labs or misconception checks) to schedule your first 1-day recall items.'}
            </p>
            <Link to="/learn/M01/M01-L01" className="btn btn-sm btn-primary">
              Go to M01 Lesson 01
            </Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            {activeQueue.map((entry) => {
              const isRevealed = Boolean(revealedIds[entry.item.id]);
              return (
                <article key={entry.item.id} className="panel-recessed">
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 'var(--space-2)', marginBottom: '0.45rem' }}>
                    <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      {entry.item.objectiveId} · Current interval: {entry.intervalDays}d
                    </span>
                    <span className={`badge ${entry.isDueNow ? 'badge-amber' : 'badge-accent'}`}>
                      {entry.isDueNow ? 'Due Now' : `Scheduled ${entry.dueAt?.slice(0, 10)}`}
                    </span>
                  </div>

                  <p style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                    {entry.item.prompt}
                  </p>

                  {entry.item.codeSnippet && (
                    <pre style={{ marginBottom: 'var(--space-3)' }}>
                      <code>{entry.item.codeSnippet}</code>
                    </pre>
                  )}

                  {!isRevealed ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => toggleReveal(entry.item.id)}
                    >
                      <Eye size={14} aria-hidden="true" />
                      <span>Reveal Reference Answer</span>
                    </button>
                  ) : (
                    <div className="callout callout-note" aria-live="polite">
                      <div className="callout-title">Expected Answer</div>
                      <p style={{ fontSize: '0.88rem', marginBottom: '0.35rem' }}>{entry.item.answer}</p>
                      <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.65rem' }}>
                        Why it matters: {entry.item.whyItMatters}
                      </p>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() =>
                            handleGradeRecall(entry.item.id, entry.item.objectiveId, true)
                          }
                        >
                          <CheckCircle2 size={14} aria-hidden="true" />
                          <span>Recalled Accurately (Advance Interval)</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            handleGradeRecall(entry.item.id, entry.item.objectiveId, false)
                          }
                        >
                          <RotateCcw size={14} aria-hidden="true" />
                          <span>Missed / Shaky (Reset to 1 Day)</span>
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Upcoming & Unscheduled Overview */}
      <section className="grid-2" aria-label="Schedule overview">
        <div className="panel">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Clock size={16} aria-hidden="true" />
            Upcoming Scheduled ({upcoming.length})
          </h3>
          {upcoming.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.86rem' }}>No upcoming items scheduled yet.</p>
          ) : (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {upcoming.map((u) => (
                <li key={u.item.id} className="panel-recessed" style={{ padding: '0.55rem 0.7rem', fontSize: '0.84rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.15rem' }}>
                    <span className="mono">{u.item.objectiveId}</span>
                    <span className="mono" style={{ color: 'var(--accent-primary)' }}>
                      Due {u.dueAt?.slice(0, 10)} ({u.intervalDays}d step)
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-secondary)' }}>{u.item.prompt}</div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="panel">
          <h3>Unscheduled Objectives ({unscheduled.length})</h3>
          {unscheduled.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.86rem' }}>All published recall items have active schedules.</p>
          ) : (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {unscheduled.map((u) => (
                <li key={u.item.id} className="panel-recessed" style={{ padding: '0.55rem 0.7rem', fontSize: '0.84rem' }}>
                  <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    {u.item.objectiveId} · awaiting initial mastery
                  </span>
                  <div style={{ color: 'var(--text-secondary)' }}>{u.item.prompt}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
