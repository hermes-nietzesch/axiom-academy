import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Code2, FileCheck2, ShieldCheck } from 'lucide-react';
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
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: '0.4rem' }}>
            <span className="badge badge-accent">Mission Control · Sprint 0 Vertical Slice</span>
            <span className="badge">Local Browser Persistence</span>
          </div>
          <h1>AXIOM Research Academy</h1>
          <p className="prose" style={{ marginBottom: 0 }}>
            Interactive training workbench for AI engineering, deterministic evaluation, and
            fictional-case clinical intelligence. Progress is tracked by observable objectives, not
            time spent or badges.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          <Link to="/learn/M01/diagnostic" className="btn">
            <FileCheck2 size={15} aria-hidden="true" />
            <span>M01 Diagnostic</span>
          </Link>
          <Link to="/learn/M01/M01-L01" className="btn btn-primary">
            <BookOpen size={15} aria-hidden="true" />
            <span>Open Lesson 01</span>
          </Link>
        </div>
      </header>

      {/* Telemetry Strip */}
      <section aria-label="Learning telemetry" className="grid-4">
        <div className="telemetry-card">
          <span className="telemetry-label">Objectives Demonstrated</span>
          <span className="telemetry-value tabular" data-testid="telemetry-objectives">
            {demonstratedCount} / {publishedObjectives.length}
          </span>
          <span className="telemetry-note">Independent M01 Lesson 01 mastery</span>
        </div>

        <div className="telemetry-card">
          <span className="telemetry-label">Deterministic Labs Passed</span>
          <span className="telemetry-value tabular" data-testid="telemetry-labs">
            {labsPassedCount} / {publishedLabs.length}
          </span>
          <span className="telemetry-note">Diagnostic + Lesson 01 labs</span>
        </div>

        <div className="telemetry-card">
          <span className="telemetry-label">Spaced Review Queue</span>
          <span className="telemetry-value tabular" data-testid="telemetry-reviews">
            {dueReviewCount} due
          </span>
          <span className="telemetry-note">Rule-based 1/3/7/14/30-day heuristic</span>
        </div>

        <div className="telemetry-card">
          <span className="telemetry-label">Published Curriculum</span>
          <span className="telemetry-value tabular">
            {publishedModulesCount} / {CURRICULUM_CATALOG.modules.length} modules
          </span>
          <span className="telemetry-note">M01 partial · M02–M12 unpublished</span>
        </div>
      </section>

      {/* Next Recommended Action */}
      <section className="panel panel-accent" aria-labelledby="next-action-heading">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-4)' }}>
          <div style={{ maxWidth: '68ch' }}>
            <span className="badge badge-accent" style={{ marginBottom: '0.45rem' }}>
              {nextAction.badge}
            </span>
            <h2 id="next-action-heading" style={{ marginBottom: '0.3rem' }}>
              Next Action: {nextAction.title}
            </h2>
            <p style={{ margin: 0 }}>{nextAction.description}</p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Link to={nextAction.to} className="btn btn-primary">
              <span>{nextAction.ctaLabel}</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link to="/lab/sandbox" className="btn">
              <Code2 size={15} aria-hidden="true" />
              <span>Python Sandbox</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 12-Module Dependency Map */}
      <MissionMap />

      {/* Honest Sprint 0 Scope & Guardrails */}
      <section className="panel-recessed" aria-labelledby="scope-notice-heading">
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)' }}>
          <ShieldCheck size={20} color="var(--accent-primary)" style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
          <div>
            <h3 id="scope-notice-heading" style={{ marginBottom: '0.25rem' }}>
              Sprint 0 Scope &amp; Scientific Integrity Notice
            </h3>
            <p style={{ margin: 0, fontSize: '0.88rem' }}>
              This vertical slice runs 100% locally in your browser without paid API keys, cloud sync,
              or clinical treatment thresholds. Code executes inside an isolated Pyodide Web Worker with
              a 5-second timeout and 16 KB output cap. Medical examples are strictly fictional and
              illustrative — never accredited training or clinical advice.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
