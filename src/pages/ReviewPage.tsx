import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, Eye, Info, RotateCcw } from 'lucide-react';
import { getAllRecallItems, PUBLISHED_LESSONS } from '@curriculum/index';
import { useProgress } from '@/features/progress/ProgressContext';
import { getReviewQueue, REVIEW_INTERVALS_DAYS } from '@/features/review/scheduler';

interface LoggedRecallAttempt {
  recallId: string;
  objectiveId: string;
  response: string;
  earlyPractice: boolean;
  timestamp: string;
  selfReportedCorrect?: boolean;
}

export function ReviewPage() {
  const { state, submitReviewResult } = useProgress();
  const recallItems = getAllRecallItems();
  const { dueNow, upcoming, unscheduled } = getReviewQueue(state, recallItems);

  const [draftResponses, setDraftResponses] = useState<Record<string, string>>({});
  const [revealedResponses, setRevealedResponses] = useState<Record<string, string>>({});
  const [loggedAttempts, setLoggedAttempts] = useState<LoggedRecallAttempt[]>([]);
  const [lastOutcomeBanner, setLastOutcomeBanner] = useState<string | null>(null);
  const [allowEarlyPractice, setAllowEarlyPractice] = useState(false);

  const activeQueue = allowEarlyPractice ? [...dueNow, ...upcoming] : dueNow;
  const fallbackLesson = PUBLISHED_LESSONS[0];

  const handleReveal = (recallId: string, objectiveId: string, isDueNow: boolean) => {
    const trimmed = (draftResponses[recallId] ?? '').trim();
    if (!trimmed) return;
    setRevealedResponses((prev) => ({ ...prev, [recallId]: trimmed }));
    setLoggedAttempts((prev) => [
      {
        recallId,
        objectiveId,
        response: trimmed,
        earlyPractice: !isDueNow,
        timestamp: new Date().toISOString(),
      },
      ...prev.slice(0, 19),
    ]);
  };

  const handleGradeRecall = (
    recallId: string,
    objectiveId: string,
    correct: boolean,
    isDueNow: boolean,
  ) => {
    submitReviewResult({ recallId, objectiveId, correct });
    setLoggedAttempts((prev) =>
      prev.map((entry, idx) =>
        idx === 0 && entry.recallId === recallId && entry.selfReportedCorrect === undefined
          ? { ...entry, selfReportedCorrect: correct }
          : entry,
      ),
    );
    setRevealedResponses((prev) => {
      const next = { ...prev };
      delete next[recallId];
      return next;
    });
    setDraftResponses((prev) => ({ ...prev, [recallId]: '' }));
    setLastOutcomeBanner(
      !isDueNow
        ? 'Early practice — logged without advancing your spaced review interval.'
        : correct
          ? `Self-reported recall logged for ${objectiveId}. Retention tracking updated.`
          : `Missed recall logged for ${objectiveId}. Interval reset to 1 day and flagged for review.`,
    );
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
            Type your recall response first, then reveal the reference answer and log your
            self-reported retention check.
          </p>
        </div>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '0.86rem',
            cursor: 'pointer',
          }}
        >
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
        <div
          className="callout-title"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
        >
          <Info size={14} aria-hidden="true" />
          <span>Rule-Based Initial Heuristic &amp; Evidence Boundary</span>
        </div>
        <p style={{ margin: 0, fontSize: '0.88rem' }}>
          AXIOM schedules recall at <code>[{REVIEW_INTERVALS_DAYS.join(', ')}]</code> days as a
          rule-based heuristic. Self-Reported Recall updates <strong>retention tracking only</strong>{' '}
          and never replaces deterministic coding checks.
        </p>
      </div>

      {lastOutcomeBanner && (
        <div role="status" className="callout callout-note" aria-live="polite">
          <div className="callout-title">Review Logged</div>
          <p style={{ margin: 0, fontSize: '0.88rem' }}>{lastOutcomeBanner}</p>
        </div>
      )}

      {/* Due / Active Queue */}
      <section className="panel" aria-labelledby="due-queue-heading">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 'var(--space-3)',
          }}
        >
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
                : ' Complete independent lesson objectives to schedule your first 1-day recall items.'}
            </p>
            <Link
              to={
                fallbackLesson
                  ? `/learn/${fallbackLesson.moduleId}/${fallbackLesson.lessonId}`
                  : '/'
              }
              className="btn btn-sm btn-primary"
            >
              {fallbackLesson
                ? `Go to ${fallbackLesson.moduleId} ${fallbackLesson.lessonId}`
                : 'Open Curriculum'}
            </Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            {activeQueue.map((entry) => {
              const revealedAttempt = revealedResponses[entry.item.id];
              const isRevealed = Boolean(revealedAttempt);
              const draftText = draftResponses[entry.item.id] ?? '';
              const canReveal = draftText.trim().length > 0;
              const lessonPath = `/learn/${entry.item.moduleId}/${entry.item.lessonId}`;

              return (
                <article key={entry.item.id} className="panel-recessed">
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      gap: 'var(--space-2)',
                      marginBottom: '0.45rem',
                    }}
                  >
                    <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      {entry.item.objectiveId} · {entry.item.lessonId} · Current interval:{' '}
                      {entry.intervalDays}d
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                      <span className={`badge ${entry.isDueNow ? 'badge-amber' : 'badge-accent'}`}>
                        {entry.isDueNow ? 'Due Now' : `Scheduled ${entry.dueAt?.slice(0, 10)}`}
                      </span>
                      <Link to={lessonPath} className="btn btn-sm">
                        Go to Lesson ({entry.item.lessonId})
                      </Link>
                    </div>
                  </div>

                  {!entry.isDueNow && (
                    <div
                      className="callout callout-caution"
                      style={{ marginBottom: 'var(--space-3)' }}
                    >
                      <p style={{ margin: 0, fontSize: '0.84rem' }}>
                        Early practice — logged without advancing your spaced review interval.
                      </p>
                    </div>
                  )}

                  <p style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                    {entry.item.prompt}
                  </p>

                  {entry.item.codeSnippet && (
                    <pre
                      tabIndex={0}
                      aria-label={`Code snippet for ${entry.item.objectiveId} review item`}
                      style={{ marginBottom: 'var(--space-3)' }}
                    >
                      <code>{entry.item.codeSnippet}</code>
                    </pre>
                  )}

                  {!isRevealed ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                      <label
                        htmlFor={`recall-response-${entry.item.id}`}
                        style={{ fontSize: '0.82rem', fontWeight: 600 }}
                      >
                        Your Recall Response (Required before reveal)
                      </label>
                      <textarea
                        id={`recall-response-${entry.item.id}`}
                        className="textarea-input"
                        placeholder="Write your recalled answer from memory before revealing the reference answer..."
                        value={draftText}
                        onChange={(e) =>
                          setDraftResponses((prev) => ({
                            ...prev,
                            [entry.item.id]: e.target.value,
                          }))
                        }
                      />
                      <div>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={!canReveal}
                          onClick={() =>
                            handleReveal(entry.item.id, entry.item.objectiveId, entry.isDueNow)
                          }
                        >
                          <Eye size={14} aria-hidden="true" />
                          <span>Reveal Reference Answer</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="callout callout-note" aria-live="polite">
                      <div className="callout-title">Your Attempt vs. Expected Answer</div>
                      <div
                        className="panel"
                        style={{ padding: 'var(--space-2) var(--space-3)', marginBottom: 'var(--space-2)' }}
                      >
                        <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          Your Recalled Response (Logged)
                        </div>
                        <p style={{ margin: '0.2rem 0 0', fontSize: '0.86rem' }}>{revealedAttempt}</p>
                      </div>

                      <p style={{ fontSize: '0.88rem', marginBottom: '0.35rem' }}>
                        <strong>Reference Answer:</strong> {entry.item.answer}
                      </p>
                      <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.65rem' }}>
                        Why it matters: {entry.item.whyItMatters}
                      </p>

                      <div
                        style={{
                          borderTop: '1px solid var(--border-subtle)',
                          paddingTop: 'var(--space-2)',
                        }}
                      >
                        <div style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.2rem' }}>
                          Self-Reported Recall
                        </div>
                        <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 'var(--space-2)' }}>
                          Self-report updates retention tracking only and does not replace deterministic
                          coding checks.
                        </p>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() =>
                              handleGradeRecall(
                                entry.item.id,
                                entry.item.objectiveId,
                                true,
                                entry.isDueNow,
                              )
                            }
                          >
                            <CheckCircle2 size={14} aria-hidden="true" />
                            <span>
                              {entry.isDueNow
                                ? 'Recalled Accurately (Advance Interval)'
                                : 'Recalled Accurately (Early Practice)'}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() =>
                              handleGradeRecall(
                                entry.item.id,
                                entry.item.objectiveId,
                                false,
                                entry.isDueNow,
                              )
                            }
                          >
                            <RotateCcw size={14} aria-hidden="true" />
                            <span>Missed / Shaky (Reset to 1 Day)</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {loggedAttempts.length > 0 && (
        <section className="panel" aria-label="Session recall attempts">
          <h3 style={{ marginBottom: 'var(--space-2)' }}>
            Session Recall Attempts ({loggedAttempts.length})
          </h3>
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
            {loggedAttempts.map((a, idx) => (
              <li
                key={`${a.recallId}-${a.timestamp}-${idx}`}
                className="panel-recessed"
                style={{ padding: '0.55rem 0.7rem', fontSize: '0.84rem' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem' }}>
                  <span className="mono">{a.objectiveId} · {a.recallId}</span>
                  <span className="badge">
                    {a.earlyPractice ? 'Early practice' : 'Scheduled'} ·{' '}
                    {a.selfReportedCorrect === undefined
                      ? 'Revealed'
                      : a.selfReportedCorrect
                        ? 'Self-reported accurate'
                        : 'Self-reported missed'}
                  </span>
                </div>
                <div style={{ marginTop: '0.25rem', color: 'var(--text-secondary)' }}>
                  {a.response}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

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
              {upcoming.map((u) => (
                <li
                  key={u.item.id}
                  className="panel-recessed"
                  style={{ padding: '0.55rem 0.7rem', fontSize: '0.84rem' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.15rem' }}>
                    <span className="mono">{u.item.objectiveId}</span>
                    <span className="mono" style={{ color: 'var(--accent-primary)' }}>
                      Due {u.dueAt?.slice(0, 10)} ({u.intervalDays}d step)
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                    {u.item.prompt}
                  </div>
                  <Link to={`/learn/${u.item.moduleId}/${u.item.lessonId}`} style={{ fontSize: '0.78rem' }}>
                    Go to {u.item.lessonId}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="panel">
          <h3>Unscheduled Objectives ({unscheduled.length})</h3>
          {unscheduled.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.86rem' }}>
              All published recall items have active schedules.
            </p>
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
              {unscheduled.map((u) => (
                <li
                  key={u.item.id}
                  className="panel-recessed"
                  style={{ padding: '0.55rem 0.7rem', fontSize: '0.84rem' }}
                >
                  <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    {u.item.objectiveId} · awaiting initial mastery
                  </span>
                  <div style={{ color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                    {u.item.prompt}
                  </div>
                  <Link to={`/learn/${u.item.moduleId}/${u.item.lessonId}`} style={{ fontSize: '0.78rem' }}>
                    Go to {u.item.lessonId}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
