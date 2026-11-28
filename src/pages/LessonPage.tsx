import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Square,
  Terminal,
} from 'lucide-react';
import { getLessonByIds, getModuleById } from '@curriculum/index';
import { useProgress } from '@/features/progress/ProgressContext';
import { getEffectiveObjectiveStatus } from '@/features/review/scheduler';
import { sharedPythonRuntime } from '@/features/python/pythonRuntime';
import { PredictionChallenge } from '@/components/lesson/PredictionChallenge';
import { MisconceptionQuiz } from '@/components/lesson/MisconceptionQuiz';
import { VariableMemoryVisualizer } from '@/components/visuals/VariableMemoryVisualizer';
import { ExecutionTraceStepper } from '@/components/visuals/ExecutionTraceStepper';
import { PythonLabWorkspace } from '@/components/labs/PythonLabWorkspace';
import { PythonCodeEditor } from '@/components/labs/PythonCodeEditor';
import { InlineCodeText } from '@/components/common/InlineCodeText';

export function LessonPage() {
  const { module: moduleId = 'M01', lesson: lessonId = 'M01-L01' } = useParams();
  const mod = getModuleById(moduleId);
  const lesson = getLessonByIds(moduleId, lessonId);
  const { state, saveLessonNote } = useProgress();

  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [scratchCode, setScratchCode] = useState(
    'raw = " 84.5 "\nscore = float(raw.strip())\nprint(score, type(score).__name__)\n',
  );
  const [scratchOut, setScratchOut] = useState<string>('');
  const [scratchBusy, setScratchBusy] = useState(false);
  const [showGuidedAnswer, setShowGuidedAnswer] = useState(false);

  useEffect(() => {
    setShowGuidedAnswer(false);
  }, [lessonId]);

  if (!mod || !lesson) {
    const planned = mod?.plannedLessons.find((l) => l.lessonId === lessonId);
    return (
      <div className="panel" style={{ maxWidth: '72ch' }}>
        <span className="badge" style={{ marginBottom: '0.5rem' }}>
          <Lock size={12} aria-hidden="true" />
          Not yet published
        </span>
        <h1>{planned ? planned.title : `Lesson ${lessonId} is not yet published`}</h1>
        <p>
          Sprint 0 includes the complete M01 Diagnostic and Lesson 01 (<code>M01-L01</code>). Future
          lessons will be authored sequentially after founder review.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          <Link to="/learn/M01/M01-L01" className="btn btn-primary">
            Open M01 Lesson 01
          </Link>
          <Link to="/" className="btn">
            Return to Mission Control
          </Link>
        </div>
      </div>
    );
  }

  const runScratchpad = async () => {
    setScratchBusy(true);
    setConsoleOpen(true);
    try {
      const res = await sharedPythonRuntime.runCode(scratchCode, {
        timeoutMs: 5000,
        maxOutputChars: 8192,
      });
      const text = [res.stdout, res.stderr].filter(Boolean).join('\n');
      setScratchOut(text || `[${res.status}] (${res.durationMs} ms, no output)`);
    } finally {
      setScratchBusy(false);
    }
  };

  const studioClass = [
    'lesson-studio',
    leftCollapsed ? 'left-collapsed' : '',
    rightCollapsed ? 'right-collapsed' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="page-stack">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <Link to={`/modules/${mod.id}`} className="btn btn-sm">
            <ArrowLeft size={14} aria-hidden="true" />
            <span>{mod.code} Overview</span>
          </Link>
          <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            / {lesson.moduleId} / {lesson.lessonId} · v{lesson.version}
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          <span className="badge badge-accent">{lesson.track.toUpperCase()} TRACK</span>
          <span className="badge">~{lesson.estimateMinutes} min</span>
          <span className="badge">Reviewer: {lesson.reviewerStatus.replaceAll('_', ' ')}</span>
        </div>
      </div>

      <div className={studioClass}>
        {/* Left Collapsible Curriculum & Objective Rail */}
        <aside
          className={`lesson-rail-left ${leftCollapsed ? 'collapsed' : ''}`}
          aria-label="Lesson curriculum navigation and objectives"
        >
          <div style={{ display: 'flex', justifyContent: leftCollapsed ? 'center' : 'space-between', alignItems: 'center', width: '100%', marginBottom: leftCollapsed ? 0 : 'var(--space-3)' }}>
            {!leftCollapsed && (
              <span className="telemetry-label">M01 Map &amp; Objectives</span>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setLeftCollapsed((c) => !c)}
              aria-label={leftCollapsed ? 'Expand curriculum rail' : 'Collapse curriculum rail'}
              title={leftCollapsed ? 'Expand curriculum rail' : 'Collapse curriculum rail'}
            >
              {leftCollapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
            </button>
          </div>

          {!leftCollapsed && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.4rem' }}>
                  Section Jump
                </div>
                <nav aria-label="Lesson sections" style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.83rem' }}>
                  <a href="#prediction-heading">1. Predict Before Reveal</a>
                  <a href="#concepts-heading">2. Core Mental Model</a>
                  <a href="#visuals-heading">3. Interactive Instruments</a>
                  <a href="#worked-heading">4. Worked &amp; Guided Practice</a>
                  <a href="#labs-heading">5. Independent Python Labs</a>
                  <a href="#quiz-heading">6. Retrieval Check</a>
                  <a href="#reference-heading">7. Reference &amp; Sources</a>
                </nav>
              </div>

              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.45rem' }}>
                  Objective Mastery
                </div>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {lesson.objectives.map((obj) => {
                    const status = getEffectiveObjectiveStatus(state.objectives[obj.id]);
                    const badgeCls =
                      status === 'demonstrated'
                        ? 'badge-pass'
                        : status === 'review_due'
                          ? 'badge-amber'
                          : status === 'learning'
                            ? 'badge-accent'
                            : '';
                    return (
                      <li key={obj.id} className="panel-recessed" style={{ padding: '0.5rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.2rem' }}>
                          <span className="mono" style={{ fontSize: '0.7rem' }}>{obj.id}</span>
                          <span className={`badge ${badgeCls}`} style={{ fontSize: '0.66rem' }}>
                            {status.replace('_', ' ')}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                          {obj.observableSkill}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.4rem' }}>
                  Module Units
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.78rem' }}>
                  <Link to="/learn/M01/diagnostic">M01 Baseline Diagnostic</Link>
                  {mod.plannedLessons.map((pl) => (
                    <div key={pl.lessonId} style={{ color: pl.status === 'published' ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                      {pl.lessonId} · {pl.status === 'published' ? 'Live' : 'Unpublished'}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* Center Reading & Interactive Canvas */}
        <article className="lesson-center">
          <header className="panel">
            <h1>{lesson.title}</h1>
            <p className="prose" style={{ fontSize: '1.02rem', marginBottom: 'var(--space-3)' }}>
              {lesson.subtitle}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
              {lesson.objectives.map((o) => (
                <span key={o.id} className="badge">
                  {o.id}
                </span>
              ))}
            </div>
          </header>

          {/* 1. Predict Before Reveal */}
          <PredictionChallenge challenge={lesson.predictionChallenge} />

          {/* 2. Narrative Explanation Blocks */}
          <section id="concepts-heading" className="panel" aria-label="Conceptual explanations">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
              {lesson.narrativeBlocks.map((block) => (
                <div key={block.id} className="prose">
                  <h2>{block.heading}</h2>
                  {block.paragraphs.map((p, idx) => (
                    <p key={idx}>
                      <InlineCodeText text={p} />
                    </p>
                  ))}
                  {block.codeSnippet && (
                    <figure style={{ margin: '0 0 var(--space-4)' }}>
                      <figcaption className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                        {block.codeSnippet.caption}
                      </figcaption>
                      <pre>
                        <code>{block.codeSnippet.code}</code>
                      </pre>
                    </figure>
                  )}
                  {block.callout && (
                    <div className={`callout ${block.callout.tone === 'caution' ? 'callout-caution' : 'callout-note'}`}>
                      <div className="callout-title">{block.callout.title}</div>
                      <p style={{ margin: 0, fontSize: '0.9rem' }}>
                        <InlineCodeText text={block.callout.body} />
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* 3. Two Authentic Interactive Visual Instruments */}
          <section id="visuals-heading" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }} aria-label="Interactive visual mental models">
            {lesson.visualBlocks.map((vis) => (
              <div key={vis.id}>
                <div style={{ marginBottom: 'var(--space-2)' }}>
                  <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    {vis.objectiveIds.join(' · ')}
                  </span>
                  <h2 style={{ marginBottom: '0.25rem' }}>{vis.title}</h2>
                  <p style={{ margin: 0, fontSize: '0.9rem' }}>{vis.instructions}</p>
                </div>
                {vis.component === 'variable_memory_visualizer' ? (
                  <VariableMemoryVisualizer defaultScenarioId={vis.defaultScenarioId} />
                ) : (
                  <ExecutionTraceStepper defaultScenarioId={vis.defaultScenarioId} />
                )}
              </div>
            ))}
          </section>

          {/* 4. Worked Example & Guided Practice */}
          <section id="worked-heading" className="panel" aria-label="Worked example and guided practice">
            <span className="badge badge-accent" style={{ marginBottom: '0.4rem' }}>
              Worked Example
            </span>
            <h2>{lesson.workedExample.title}</h2>
            <p className="prose">{lesson.workedExample.context}</p>
            <pre style={{ marginBottom: 'var(--space-3)' }}>
              <code>{lesson.workedExample.code}</code>
            </pre>
            <div className="panel-recessed" style={{ marginBottom: 'var(--space-4)' }}>
              <span className="telemetry-label">Verified Output: </span>
              <code>{lesson.workedExample.expectedOutput}</code>
            </div>

            <h3>Line-by-Line Walkthrough</h3>
            <div className="data-table-wrap" style={{ marginBottom: 'var(--space-6)' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Lines</th>
                    <th>Code</th>
                    <th>Mechanism</th>
                  </tr>
                </thead>
                <tbody>
                  {lesson.workedExample.lineExplanations.map((le) => (
                    <tr key={le.lines}>
                      <td className="mono">{le.lines}</td>
                      <td>
                        <code>{le.codeExcerpt}</code>
                      </td>
                      <td>{le.explanation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {lesson.guidedPractice.map((gp) => (
              <div key={gp.id} className="panel-recessed">
                <span className="badge badge-accent" style={{ marginBottom: '0.4rem' }}>
                  Guided Practice
                </span>
                <h3>{gp.title}</h3>
                <p style={{ fontSize: '0.9rem' }}>{gp.instructions}</p>
                <pre style={{ marginBottom: 'var(--space-3)' }}>
                  <code>{gp.incompleteCode}</code>
                </pre>
                <ul style={{ margin: '0 0 var(--space-3)', paddingLeft: '1.2rem', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                  {gp.checkpoints.map((cp, idx) => (
                    <li key={idx} style={{ marginBottom: '0.25rem' }}>{cp}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setShowGuidedAnswer((s) => !s)}
                >
                  {showGuidedAnswer ? 'Hide Reference Completion' : 'Compare With Reference Completion'}
                </button>
                {showGuidedAnswer && (
                  <div style={{ marginTop: 'var(--space-3)' }}>
                    <pre style={{ marginBottom: 'var(--space-2)' }}>
                      <code>{gp.completedReference}</code>
                    </pre>
                    <p style={{ margin: 0, fontSize: '0.86rem' }}>{gp.explanation}</p>
                  </div>
                )}
              </div>
            ))}
          </section>

          {/* 5. Independent Python Labs */}
          <section id="labs-heading" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }} aria-label="Independent Python coding labs">
            <div>
              <span className="badge badge-accent" style={{ marginBottom: '0.4rem' }}>
                Independent Practice · Real Browser Python 3
              </span>
              <h2>Hands-On Coding Labs (Synthetic Scores + Non-Clinical Transfer)</h2>
              <p className="prose" style={{ margin: 0 }}>
                Write Python 3 functions below and run the deterministic test suite. Passing without
                hints or solution reveals records independent objective mastery.
              </p>
            </div>

            {lesson.independentExercise.map((lab) => (
              <PythonLabWorkspace key={lab.id} lab={lab} />
            ))}
          </section>

          {/* 6. Retrieval Check / Misconception Quiz */}
          <MisconceptionQuiz checks={lesson.misconceptionChecks} />

          {/* 7. Quick Reference, Transfer Summary & Citations */}
          <section id="reference-heading" className="panel" aria-label="Summary, quick reference, and sources">
            <span className="badge badge-accent" style={{ marginBottom: '0.4rem' }}>
              Quick Reference &amp; Transfer Summary
            </span>
            <h2>Key Takeaways</h2>
            <ul style={{ paddingLeft: '1.25rem', color: 'var(--text-secondary)' }}>
              {lesson.summary.keyTakeaways.map((tk, i) => (
                <li key={i} style={{ marginBottom: '0.35rem' }}>{tk}</li>
              ))}
            </ul>

            <div className="data-table-wrap" style={{ marginTop: 'var(--space-4)', marginBottom: 'var(--space-5)' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Syntax</th>
                    <th>Meaning</th>
                    <th>Example</th>
                  </tr>
                </thead>
                <tbody>
                  {lesson.summary.quickReference.map((qr) => (
                    <tr key={qr.syntax}>
                      <td><code>{qr.syntax}</code></td>
                      <td>{qr.meaning}</td>
                      <td><code>{qr.example}</code></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h3>Primary Documentation &amp; Sources</h3>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.86rem' }}>
              {lesson.references.map((ref) => (
                <li key={ref.url} className="panel-recessed" style={{ padding: '0.55rem 0.75rem' }}>
                  <a href={ref.url} target="_blank" rel="noreferrer" style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                    <span>{ref.title}</span>
                    <ExternalLink size={12} aria-hidden="true" />
                  </a>
                  <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                    Accessed {ref.accessDate} · {ref.licenseNotes}
                  </div>
                </li>
              ))}
            </ul>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginTop: 'var(--space-5)' }}>
              <Link to="/review" className="btn btn-primary">
                <span>Check Review Schedule</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link to="/exam/M01" className="btn">
                <span>Try M01 Exam Demo &amp; Export Brief</span>
              </Link>
            </div>
          </section>
        </article>

        {/* Right Contextual Scratchpad & Notes Rail */}
        <aside
          className={`lesson-rail-right ${rightCollapsed ? 'collapsed' : ''}`}
          aria-label="Quick notes and Python scratchpad"
        >
          <div style={{ display: 'flex', justifyContent: rightCollapsed ? 'center' : 'space-between', alignItems: 'center', width: '100%', marginBottom: rightCollapsed ? 0 : 'var(--space-3)' }}>
            {!rightCollapsed && <span className="telemetry-label">Lab Scratchpad &amp; Notes</span>}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setRightCollapsed((c) => !c)}
              aria-label={rightCollapsed ? 'Expand notes panel' : 'Collapse notes panel'}
              title={rightCollapsed ? 'Expand notes panel' : 'Collapse notes panel'}
            >
              {rightCollapsed ? <PanelRightOpen size={14} /> : <PanelRightClose size={14} />}
            </button>
          </div>

          {!rightCollapsed && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <div>
                <label
                  htmlFor="lesson-notes-input"
                  style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}
                >
                  Personal Study Notes (Local Only)
                </label>
                <textarea
                  id="lesson-notes-input"
                  className="textarea-input"
                  placeholder="Write down edge cases or questions for your ChatGPT oral review..."
                  value={state.notes[lesson.lessonId] ?? ''}
                  onChange={(e) => saveLessonNote(lesson.lessonId, e.target.value)}
                />
              </div>

              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                  Quick REPL Scratchpad
                </div>
                <div style={{ border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
                  <PythonCodeEditor
                    value={scratchCode}
                    onChange={setScratchCode}
                    onRunShortcut={runScratchpad}
                    theme={state.preferences.theme}
                    ariaLabel="Lesson quick Python scratchpad"
                  />
                </div>
                <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: '0.45rem' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={runScratchpad}
                    disabled={scratchBusy}
                  >
                    <Play size={13} aria-hidden="true" />
                    <span>Run Snippet</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      sharedPythonRuntime.stop();
                      setScratchBusy(false);
                    }}
                    disabled={!scratchBusy}
                  >
                    <Square size={12} aria-hidden="true" />
                    <span>Stop</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Bottom Expandable Console */}
      <section className="lesson-bottom-console" aria-label="Expandable Python scratchpad console">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0.9rem' }}>
          <span className="mono" style={{ fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <Terminal size={14} aria-hidden="true" />
            Scratchpad Console Output
          </span>
          <button
            type="button"
            className="btn btn-sm"
            aria-expanded={consoleOpen}
            onClick={() => setConsoleOpen((o) => !o)}
          >
            {consoleOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            <span>{consoleOpen ? 'Collapse' : 'Expand'}</span>
          </button>
        </div>
        {consoleOpen && (
          <div style={{ padding: '0 0.9rem 0.8rem' }}>
            <div className="console-pane" aria-live="polite">
              {scratchOut || 'Run a snippet from the right-hand scratchpad to inspect stdout here.'}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
