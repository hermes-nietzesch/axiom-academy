import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, Check, Copy, Download, MessageSquare } from 'lucide-react';
import { getModuleById } from '@curriculum/index';
import { useProgress } from '@/features/progress/ProgressContext';
import { AXIOM_EXAM_RUBRIC, buildManualExamBrief } from '@/features/exam/examBrief';

const DEMO_PROMPTS = [
  {
    id: 'demo-p1',
    title: 'Prompt 1 of 3 · Concept Explanation (25 pts weight)',
    question:
      'In Python, a learner says: "Variables are boxes that store values, so when y = x, changing x changes y." Explain concisely why that model breaks and what actually happens during `x = 10; y = x; x = 25`.',
    rubricCue:
      'Strong response states that names bind to typed objects in memory; `y = x` attaches `y` to `10`, and `x = 25` rebinds `x` to a new object `25` leaving `y` on `10`.',
  },
  {
    id: 'demo-p2',
    title: 'Prompt 2 of 3 · Code Tracing & Debugging (20 pts weight)',
    question:
      'An evaluation pipeline evaluates `bool("False")` and compares `raw_a = "9.5"` > `raw_b = "81.0"`. Both run without raising an error, yet both produce wrong decisions. Why?',
    rubricCue:
      'Strong response identifies string non-emptiness (`bool("False") is True`) and lexicographic string ordering (`"9" > "8"`), recommending explicit parsing via `.strip()`, `float(...)`, and `try/except ValueError`.',
  },
  {
    id: 'demo-p3',
    title: 'Prompt 3 of 3 · Applied Reasoning (20 pts weight)',
    question:
      'Why is returning `0.0` when `float("N/A")` raises `ValueError` dangerous in an AI evaluation harness, and what should your function return instead?',
    rubricCue:
      'Strong response explains that coercing missing scores to `0.0` corrupts summary statistics by conflating missing measurements with zero performance; return `None` with an explicit validity flag.',
  },
];

export function ExamDemoPage() {
  const { module: moduleId = 'M01' } = useParams();
  const mod = getModuleById(moduleId) ?? getModuleById('M01')!;
  const { state } = useProgress();

  const [demoStep, setDemoStep] = useState(0);
  const [demoResponses, setDemoResponses] = useState<Record<string, string>>({});
  const [showDemoCue, setShowDemoCue] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  const briefMarkdown = useMemo(() => buildManualExamBrief(mod, state), [mod, state]);

  const handleCopyBrief = async () => {
    try {
      await navigator.clipboard.writeText(briefMarkdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* fallback ignored if clipboard blocked */
    }
  };

  const handleDownloadBrief = () => {
    const blob = new Blob([briefMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `axiom-${mod.id.toLowerCase()}-exam-brief.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activePrompt = DEMO_PROMPTS[demoStep];

  return (
    <div className="page-stack">
      {/* Unmistakable Sprint 0 Demo Banner */}
      <div className="callout callout-caution" role="region" aria-label="Exam mode notice">
        <div className="callout-title" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <AlertTriangle size={15} aria-hidden="true" />
          <span>DEMO — NO LIVE EXAMINER · NO API CALLS OR CREDENTIALS IN SPRINT 0</span>
        </div>
        <p style={{ margin: 0, fontSize: '0.88rem' }}>
          This route demonstrates the anchored oral &amp; coding exam structure locally. No OpenAI
          Realtime or paid API connection is active. To run a real oral interview today, export the
          generated Markdown brief below and paste it into ChatGPT.
        </p>
      </div>

      <header className="page-header">
        <div style={{ maxWidth: '72ch' }}>
          <span className="badge badge-amber" style={{ marginBottom: '0.45rem' }}>
            Simulated Exam Demo · {mod.code}
          </span>
          <h1>{mod.code}: {mod.title} — Oral &amp; Coding Exam</h1>
          <p style={{ margin: 0 }}>
            Anchored 100-point rubric combining deterministic code evidence with conceptual and
            debugging reasoning. Oral fluency alone cannot pass a coding module.
          </p>
        </div>

        <Link to={`/modules/${mod.id}`} className="btn btn-sm">
          Back to {mod.code} Overview
        </Link>
      </header>

      {/* Anchored 100-Point Rubric */}
      <section className="panel" aria-labelledby="rubric-heading">
        <h2 id="rubric-heading">Anchored Grading Rubric (100 Points · Formative Target ≥ 80)</h2>
        <div
          className="data-table-wrap"
          tabIndex={0}
          role="region"
          aria-label="Anchored 100-point grading rubric table"
        >
          <table className="data-table">
            <thead>
              <tr>
                <th>Dimension</th>
                <th>Weight</th>
                <th>Observable Standard</th>
              </tr>
            </thead>
            <tbody>
              {AXIOM_EXAM_RUBRIC.map((cat) => (
                <tr key={cat.id}>
                  <td><strong>{cat.label}</strong></td>
                  <td className="mono tabular">{cat.maxPoints} pts</td>
                  <td>{cat.criteria}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Simulated 1-Question-at-a-Time Walkthrough */}
      <section className="panel" aria-labelledby="sim-exam-heading">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 'var(--space-3)' }}>
          <div>
            <span className="badge badge-amber">Simulated Text Walkthrough (Offline Demo)</span>
            <h2 id="sim-exam-heading" style={{ marginTop: '0.4rem', marginBottom: 0 }}>
              {activePrompt.title}
            </h2>
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
            {DEMO_PROMPTS.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                className={`btn btn-sm ${idx === demoStep ? 'btn-primary' : ''}`}
                onClick={() => setDemoStep(idx)}
              >
                Q{idx + 1}
              </button>
            ))}
          </div>
        </div>

        <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{activePrompt.question}</p>

        <label htmlFor="demo-answer-box" style={{ display: 'block', fontSize: '0.84rem', marginBottom: '0.35rem' }}>
          Draft your written explanation (text fallback / self-practice):
        </label>
        <textarea
          id="demo-answer-box"
          className="textarea-input"
          placeholder="Type how you would explain this orally..."
          value={demoResponses[activePrompt.id] ?? ''}
          onChange={(e) =>
            setDemoResponses((prev) => ({ ...prev, [activePrompt.id]: e.target.value }))
          }
        />

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginTop: 'var(--space-3)' }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() =>
              setShowDemoCue((prev) => ({ ...prev, [activePrompt.id]: !prev[activePrompt.id] }))
            }
          >
            <MessageSquare size={14} aria-hidden="true" />
            <span>{showDemoCue[activePrompt.id] ? 'Hide Rubric Cue' : 'Inspect Examiner Rubric Cue'}</span>
          </button>
          {demoStep < DEMO_PROMPTS.length - 1 && (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setDemoStep((s) => s + 1)}
            >
              Next Demo Question
            </button>
          )}
        </div>

        {showDemoCue[activePrompt.id] && (
          <div className="callout callout-note" style={{ marginTop: 'var(--space-3)' }} aria-live="polite">
            <div className="callout-title">Examiner Rubric Anchor</div>
            <p style={{ margin: 0, fontSize: '0.86rem' }}>{activePrompt.rubricCue}</p>
          </div>
        )}
      </section>

      {/* Manual ChatGPT Exam Brief Export */}
      <section className="panel" aria-labelledby="brief-export-heading">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
          <div>
            <span className="badge badge-accent">Live Local Evidence Export</span>
            <h2 id="brief-export-heading" style={{ marginTop: '0.4rem', marginBottom: '0.2rem' }}>
              Export Manual Exam Brief for ChatGPT
            </h2>
            <p style={{ margin: 0, fontSize: '0.88rem' }}>
              Includes your actual objective mastery statuses, deterministic test results, and latest
              code so ChatGPT can examine you against the official AXIOM rubric.
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <button type="button" className="btn btn-primary" onClick={handleCopyBrief}>
              {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
              <span>{copied ? 'Copied Markdown Brief' : 'Copy Exam Brief'}</span>
            </button>
            <button type="button" className="btn" onClick={handleDownloadBrief}>
              <Download size={15} aria-hidden="true" />
              <span>Download .md</span>
            </button>
          </div>
        </div>

        <pre
          tabIndex={0}
          aria-label="Generated exam brief Markdown preview"
          style={{ maxHeight: '340px', overflow: 'auto' }}
          data-testid="exam-brief-preview"
        >
          <code>{briefMarkdown}</code>
        </pre>
      </section>
    </div>
  );
}
