import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Clock,
  Code2,
  FileCheck2,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import {
  CURRICULUM_CATALOG,
  PUBLISHED_LESSONS,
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
  const historicalCount = publishedObjectives.filter(
    ({ objective }) => Boolean(state.objectives[objective.id]?.historicalAttainment),
  ).length;
  const legacyUnverifiedCount = publishedObjectives.filter(
    ({ objective }) => Boolean(state.objectives[objective.id]?.legacyUnverified),
  ).length;

  const publishedLabs = getAllPublishedLabs();
  const labsPassedCount = publishedLabs.filter(({ lab }) => {
    const lp = state.labs[lab.id];
    return Boolean(lp?.passedIndependently || lp?.passedAssisted);
  }).length;

  const publishedModulesCount = CURRICULUM_CATALOG.modules.filter(
    (m) => m.status !== 'not_yet_published',
  ).length;

  const activeLesson = PUBLISHED_LESSONS[0];
  const estimatedMinutes = activeLesson?.estimateMinutes ?? 60;

  return (
    <div className="page-stack">
      <header className="page-header">
        <div style={{ maxWidth: '70ch' }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 'var(--space-2)',
              marginBottom: 'var(--space-2)',
            }}
          >
            <span className="badge badge-accent">Mission Control</span>
            <span className="badge">Local Browser Persistence</span>
          </div>
          <h1>AXIOM Research Academy</h1>
          <p className="prose" style={{ marginBottom: 0 }}>
            An editorial textbook, live browser Python 3 instrument bench, and evidence-backed
            mastery workspace for AI engineering and evaluation science.
          </p>
        </div>
      </header>

      {/* Dominant Current Learning Activity / Resume Learning Card */}
      <section className="panel mission-next-card" aria-labelledby="next-action-heading">
        <div className="mission-next-grid">
          <div style={{ maxWidth: '66ch' }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 'var(--space-2)',
                marginBottom: 'var(--space-2)',
              }}
            >
              <span className="badge badge-accent">{nextAction.badge}</span>
              <span className="badge">
                <Clock size={12} aria-hidden="true" />
                ~{estimatedMinutes} min lesson
              </span>
              {dueReviewCount > 0 ? (
                <span className="badge badge-amber">
                  <RotateCcw size={12} aria-hidden="true" />
                  {dueReviewCount} scheduled review{dueReviewCount === 1 ? '' : 's'} due today
                </span>
              ) : (
                <span className="badge">0 reviews due today</span>
              )}
            </div>

            <div className="editorial-meta" style={{ marginBottom: '0.2rem' }}>
              Resume Learning · Where you are now
            </div>
            <h2 id="next-action-heading" style={{ marginBottom: 'var(--space-2)' }}>
              {nextAction.title}
            </h2>
            <p className="prose" style={{ marginBottom: 'var(--space-4)' }}>
              {nextAction.description}
            </p>

            {/* Concise Evidence Summary Strip (keeps E2E data-testid selectors cleanly) */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 'var(--space-4)',
                fontSize: '0.86rem',
                color: 'var(--text-muted)',
              }}
            >
              <span>
                Objectives demonstrated:{' '}
                <strong
                  className="mono tabular"
                  style={{ color: 'var(--text-primary)' }}
                  data-testid="telemetry-objectives"
                >
                  {demonstratedCount} / {publishedObjectives.length}
                </strong>
                {historicalCount > demonstratedCount && (
                  <span style={{ marginLeft: '0.35rem', fontSize: '0.78rem' }}>
                    ({historicalCount} historical)
                  </span>
                )}
                {legacyUnverifiedCount > 0 && (
                  <span style={{ marginLeft: '0.35rem', fontSize: '0.78rem' }}>
                    ({legacyUnverifiedCount} legacy unverified)
                  </span>
                )}
              </span>
              <span>
                Deterministic labs passed:{' '}
                <strong
                  className="mono tabular"
                  style={{ color: 'var(--text-primary)' }}
                  data-testid="telemetry-labs"
                >
                  {labsPassedCount} / {publishedLabs.length}
                </strong>
              </span>
              <span>
                Today&apos;s reviews:{' '}
                <strong
                  className="mono tabular"
                  style={{ color: 'var(--text-primary)' }}
                  data-testid="telemetry-reviews"
                >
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

      {/* Humane 5-Competency Dimensions + 12-Module Journey Map */}
      <MissionMap />

      {/* Quiet Local Integrity Notice */}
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
              Local Sandbox &amp; Scientific Integrity
            </h3>
            <p style={{ margin: 0, fontSize: '0.86rem' }}>
              Everything runs locally in your browser without paid APIs or cloud sync. Python code
              executes inside an opaque-origin sandboxed iframe with Pyodide 0.29.5, per-case
              namespace isolation, a 5-second timeout, and a 16 KB output cap.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
