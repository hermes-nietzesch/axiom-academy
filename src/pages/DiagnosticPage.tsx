import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, XCircle } from 'lucide-react';
import { M01_DIAGNOSTIC } from '@curriculum/index';
import { useProgress } from '@/features/progress/ProgressContext';
import { deterministicShuffle, positionLetter } from '@/features/assessment/shuffleOptions';
import { PythonLabWorkspace } from '@/components/labs/PythonLabWorkspace';

export function DiagnosticPage() {
  const { state, completeDiagnostic } = useProgress();
  const [answers, setAnswers] = useState<Record<string, string>>(
    () => state.diagnostic?.questionAnswers ?? {},
  );
  const [submitted, setSubmitted] = useState<boolean>(Boolean(state.diagnostic));
  const [debugPassed, setDebugPassed] = useState<boolean>(
    () => state.diagnostic?.debugLabPassed ?? Boolean(state.labs[M01_DIAGNOSTIC.debugLab.id]?.passedIndependently),
  );

  const allAnswered = M01_DIAGNOSTIC.questions.every((q) => Boolean(answers[q.id]));
  const correctCount = M01_DIAGNOSTIC.questions.filter(
    (q) => answers[q.id] === q.correctOptionId,
  ).length;
  const scoreRatio = correctCount / M01_DIAGNOSTIC.questions.length;
  const recommendation: 'strong' | 'developing' =
    scoreRatio >= M01_DIAGNOSTIC.recommendations.strongThreshold && debugPassed
      ? 'strong'
      : 'developing';

  const handleSaveDiagnostic = (latestDebugPassed = debugPassed) => {
    const rec: 'strong' | 'developing' =
      scoreRatio >= M01_DIAGNOSTIC.recommendations.strongThreshold && latestDebugPassed
        ? 'strong'
        : 'developing';
    setSubmitted(true);
    completeDiagnostic({
      diagnosticId: M01_DIAGNOSTIC.diagnosticId,
      completedAt: new Date().toISOString(),
      questionAnswers: answers,
      questionScore: correctCount,
      questionTotal: M01_DIAGNOSTIC.questions.length,
      debugLabPassed: latestDebugPassed,
      recommendation: rec,
    });
  };

  return (
    <div className="page-stack">
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
        <Link to="/modules/M01" className="btn btn-sm">
          <ArrowLeft size={14} aria-hidden="true" />
          <span>M01 Overview</span>
        </Link>
        <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          / M01 / diagnostic
        </span>
      </div>

      <header className="page-header">
        <div style={{ maxWidth: '72ch' }}>
          <span className="badge badge-accent" style={{ marginBottom: '0.45rem' }}>
            Baseline Calibration · ~{M01_DIAGNOSTIC.estimateMinutes} minutes
          </span>
          <h1>{M01_DIAGNOSTIC.title}</h1>
          <p style={{ margin: 0 }}>{M01_DIAGNOSTIC.summary}</p>
        </div>
        <Link to="/learn/M01/M01-L01" className="btn btn-primary">
          <span>Proceed to Lesson 01</span>
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </header>

      {/* Part 1: Tracing & Type Prediction Questions */}
      <section className="panel" aria-labelledby="diag-q-heading">
        <h2 id="diag-q-heading">Part 1: Code Tracing &amp; Type Semantics</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          {M01_DIAGNOSTIC.questions.map((q, idx) => {
            const selected = answers[q.id] ?? '';
            const isCorrect = selected === q.correctOptionId;

            return (
              <article key={q.id} className="panel-recessed">
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                  <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Prompt {idx + 1} · {q.objectiveTag}
                  </span>
                  {submitted && (
                    <span className={`badge ${isCorrect ? 'badge-pass' : 'badge-fail'}`}>
                      {isCorrect ? 'Accurate' : 'Review Recommended'}
                    </span>
                  )}
                </div>
                <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{q.prompt}</p>
                <pre
                  tabIndex={0}
                  aria-label={`Diagnostic prompt ${idx + 1} code`}
                  style={{ marginBottom: 'var(--space-3)' }}
                >
                  <code>{q.codeSnippet}</code>
                </pre>

                <div className="choice-list" role="radiogroup" aria-label={`Diagnostic prompt ${idx + 1}`}>
                  {deterministicShuffle(
                    q.options,
                    `${state.assessmentSeed ?? 'default'}:${q.id}:v1`,
                  ).map((opt, optIdx) => {
                    const isSelected = selected === opt.id;
                    let cls = 'choice-option';
                    if (submitted) {
                      if (opt.id === q.correctOptionId) cls += ' correct';
                      else if (isSelected) cls += ' incorrect';
                    } else if (isSelected) {
                      cls += ' selected';
                    }

                    return (
                      <button
                        key={opt.id}
                        data-option-id={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        className={cls}
                        onClick={() =>
                          setAnswers((prev) => ({ ...prev, [q.id]: opt.id }))
                        }
                      >
                        <span className="mono" style={{ fontWeight: 600 }}>
                          {positionLetter(optIdx)}.
                        </span>
                        <code>{opt.text}</code>
                      </button>
                    );
                  })}
                </div>

                {submitted && (
                  <div
                    className={`callout ${isCorrect ? 'callout-note' : 'callout-caution'}`}
                    style={{ marginTop: 'var(--space-3)' }}
                    aria-live="polite"
                  >
                    <div className="callout-title" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      {isCorrect ? (
                        <CheckCircle2 size={14} color="var(--pass)" aria-hidden="true" />
                      ) : (
                        <XCircle size={14} color="var(--amber)" aria-hidden="true" />
                      )}
                      <span>Answer Explanation</span>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.86rem' }}>{q.explanation}</p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Part 2: Live Python Debugging Task */}
      <section aria-labelledby="diag-debug-heading">
        <h2 id="diag-debug-heading">Part 2: Hands-On Debugging Task</h2>
        <PythonLabWorkspace
          lab={M01_DIAGNOSTIC.debugLab}
          mode="diagnostic"
          onGradeComplete={(res) => {
            setDebugPassed(res.allPassed);
            if (allAnswered) {
              handleSaveDiagnostic(res.allPassed);
            }
          }}
        />
      </section>

      {/* Diagnostic Evaluation & Recommendation */}
      <section className="panel panel-accent" aria-live="polite">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-3)' }}>
          <div style={{ maxWidth: '68ch' }}>
            <h3 style={{ marginBottom: '0.3rem' }}>Record Diagnostic Baseline</h3>
            {submitted ? (
              <p style={{ margin: 0, fontSize: '0.9rem' }}>
                <strong>
                  Trace checks: {correctCount}/{M01_DIAGNOSTIC.questions.length} · Debug lab:{' '}
                  {debugPassed ? 'Passed' : 'Not yet passed'}
                </strong>
                <br />
                {recommendation === 'strong'
                  ? M01_DIAGNOSTIC.recommendations.strongNote
                  : M01_DIAGNOSTIC.recommendations.developingNote}
              </p>
            ) : (
              <p style={{ margin: 0, fontSize: '0.9rem' }}>
                Answer the 3 trace prompts above and optionally repair the debug task, then record
                your baseline to unlock tailored guidance.
              </p>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!allAnswered}
              onClick={() => handleSaveDiagnostic(debugPassed)}
            >
              {submitted ? 'Update Diagnostic Result' : 'Check Answers & Save Baseline'}
            </button>
            <Link to="/learn/M01/M01-L01" className="btn">
              <span>Start Lesson 01</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
