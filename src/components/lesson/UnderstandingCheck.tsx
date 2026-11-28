import { useEffect, useId, useState } from 'react';
import { CheckCircle2, Info, Save } from 'lucide-react';
import { useProgress } from '@/features/progress/ProgressContext';
import { InlineCodeText } from '@/components/common/InlineCodeText';

export interface UnderstandingCheckProps {
  id: string;
  lessonId?: string;
  title: string;
  objectiveId: string;
  prompt: string;
  codeSnippet?: string;
  expectedConcepts: string[];
  rubricHint: string;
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
}: UnderstandingCheckProps) {
  const inputBaseId = useId();
  const { state, saveLessonNote } = useProgress();
  const storageKey = lessonId ? `understanding:${lessonId}:${id}` : `understanding:${id}`;
  const stored = parseStoredNote(state.notes[storageKey]);

  const [traceAnswer, setTraceAnswer] = useState<string>(stored?.traceAnswer ?? '');
  const [reasoning, setReasoning] = useState<string>(stored?.reasoning ?? '');
  const [revealed, setRevealed] = useState<boolean>(Boolean(stored && (stored.reasoning || stored.traceAnswer)));
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    const nextStored = parseStoredNote(state.notes[storageKey]);
    if (nextStored) {
      setTraceAnswer(nextStored.traceAnswer);
      setReasoning(nextStored.reasoning);
      setRevealed(Boolean(nextStored.reasoning || nextStored.traceAnswer));
    }
  }, [storageKey, state.notes]);

  const handleSaveAndCompare = () => {
    if (!traceAnswer.trim() && !reasoning.trim()) {
      setValidationError('Write your short trace or explanation first before comparing key concepts.');
      return;
    }
    setValidationError(null);
    const payload: StoredUnderstandingNote = {
      traceAnswer: traceAnswer.trim(),
      reasoning: reasoning.trim(),
      updatedAt: new Date().toISOString(),
    };
    saveLessonNote(storageKey, JSON.stringify(payload));
    setRevealed(true);
  };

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
    </section>
  );
}
