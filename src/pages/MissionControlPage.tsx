import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Code2,
  FileCheck2,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import {
  CURRICULUM_CATALOG,
  getAllPublishedLabs,
  getAllPublishedObjectives,
} from '@curriculum/index';
import { useProgress } from '@/features/progress/ProgressContext';
import { getEffectiveObjectiveStatus } from '@/features/review/scheduler';
import { MissionMap } from '@/components/mission/MissionMap';

export function MissionControlPage() {
  const { state, dueReviewCount, nextAction } = useProgress();

  const publishedObjectives = getAllPublishedObjectives();
  const demonstratedCount = publishedObjectives.filter(
    ({ objective }) =>
      getEffectiveObjectiveStatus(state.objectives[objective.id]) === 'demonstrated',
  ).length;

  const publishedLabs = getAllPublishedLabs();
  const labsPassedCount = publishedLabs.filter(({ lab }) => {
    const lp = state.labs[lab.id];
    return Boolean(lp?.passedIndependently || lp?.passedAssisted);
  }).length;

  const publishedModulesCount = CURRICULUM_CATALOG.modules.filter(
    (m) => m.status !== 'not_yet_published',
  ).length;

  return (
    <div className="page-stack">
      <header className="page-header">
        <div style={{ maxWidth: '72ch' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: '0.45rem' }}>
            <span className="badge badge-accent">Mission Control · Sprint 0.1B</span>
            <span className="badge">Local Browser Persistence</span>
          </div>
          <h1>AXIOM Research Academy</h1>
          <p className="prose" style={{ marginBottom: 0 }}>
            An interactive illustrated textbook, deterministic Python instrument bench, and
            observable-evidence workbench for AI engineering and evaluation science.
          </p>
        </div>
      </header>

      {/* One Dominant Next Mission Card */}
      <section className="panel mission-next-card" aria-labelledby="next-action-heading">
        <div className="mission-next-grid">
          <div style={{ maxWidth: '68ch' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: '0.5rem' }}>
              <span className="badge badge-accent">{nextAction.badge}</span>
              {dueReviewCount > 0 && (
                <span className="badge badge-amber">
                  <RotateCcw size={12} aria-hidden="true" />
                  {dueReviewCount} review due
                </span>
              )}
            </div>
            <h2 id="next-action-heading" style={{ marginBottom: '0.35rem' }}>
              Next Mission: {nextAction.title}
            </h2>
            <p className="prose" style={{ marginBottom: 'var(--space-3)' }}>
              {nextAction.description}
            </p>

            {/* Compact Evidence Line (replaces SaaS KPI card walls) */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 'var(--space-4)',
                fontSize: '0.84rem',
                color: 'var(--text-muted)',
              }}
            >
              <span>
                Objectives demonstrated:{' '}
                <strong className="mono tabular" style={{ color: 'var(--text-primary)' }} data-testid="telemetry-objectives">
                  {demonstratedCount} / {publishedObjectives.length}
                </strong>
              </span>
              <span>
                Deterministic labs passed:{' '}
                <strong className="mono tabular" style={{ color: 'var(--text-primary)' }} data-testid="telemetry-labs">
                  {labsPassedCount} / {publishedLabs.length}
                </strong>
              </span>
              <span>
                Review queue:{' '}
                <strong className="mono tabular" style={{ color: 'var(--text-primary)' }} data-testid="telemetry-reviews">
                  {dueReviewCount} due
                </strong>
              </span>
              <span>
                Published modules:{' '}
                <strong className="mono tabular" style={{ color: 'var(--text-primary)' }}>
                  {publishedModulesCount} / {CURRICULUM_CATALOG.modules.length}
                </strong>
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Link to={nextAction.to} className="btn btn-primary">
              <span>{nextAction.ctaLabel}</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
            {nextAction.to !== '/learn/M01/M01-L01' && (
              <Link to="/learn/M01/M01-L01" className="btn">
                <BookOpen size={15} aria-hidden="true" />
                <span>Open Lesson 01</span>
              </Link>
            )}
            {nextAction.to !== '/learn/M01/diagnostic' && (
              <Link to="/learn/M01/diagnostic" className="btn">
                <FileCheck2 size={15} aria-hidden="true" />
                <span>M01 Diagnostic</span>
              </Link>
            )}
            <Link to="/lab/sandbox" className="btn">
              <Code2 size={15} aria-hidden="true" />
              <span>Python Sandbox</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Connected 12-Module SVG Prerequisite Map + 5-Capability Mastery Summary */}
      <MissionMap />

      {/* Secondary Compact Sprint Scope & Scientific Integrity Footer Card */}
      <section className="panel-recessed" aria-labelledby="scope-notice-heading">
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)' }}>
          <ShieldCheck
            size={18}
            color="var(--accent-primary)"
            style={{ flexShrink: 0, marginTop: '2px' }}
            aria-hidden="true"
          />
          <div>
            <h3 id="scope-notice-heading" style={{ fontSize: '0.95rem', marginBottom: '0.2rem' }}>
              Sprint 0.1 Scope &amp; Scientific Integrity Notice
            </h3>
            <p style={{ margin: 0, fontSize: '0.85rem' }}>
              Runs 100% locally in your browser without paid API keys or cloud sync. Learner Python
              code executes inside an opaque-origin sandboxed iframe with Pyodide 0.29.5, per-case
              namespace isolation, a 5-second timeout, and a 16 KB output cap. All datasets are
              synthetic and non-clinical.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
