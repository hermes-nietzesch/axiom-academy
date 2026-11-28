import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Lock, CheckCircle2, Clock } from 'lucide-react';
import { CURRICULUM_CATALOG, getAllPublishedObjectives } from '@curriculum/index';
import type { ModuleCatalogEntry } from '@curriculum/schemas/lesson.schema';
import { useProgress } from '@/features/progress/ProgressContext';
import { getEffectiveObjectiveStatus } from '@/features/review/scheduler';

const PHASES: ModuleCatalogEntry['phase'][] = [
  'Foundations',
  'Data & Inference',
  'Evaluation Science',
  'Safety, Clinical & Capstone',
];

export function MissionMap() {
  const { state } = useProgress();
  const [selectedId, setSelectedId] = useState<string>('M01');

  const allPublishedObjectives = getAllPublishedObjectives();
  const selectedModule =
    CURRICULUM_CATALOG.modules.find((m) => m.id === selectedId) ??
    CURRICULUM_CATALOG.modules[0];

  const getModuleMetrics = (mod: ModuleCatalogEntry) => {
    const objs = allPublishedObjectives.filter((o) => o.moduleId === mod.id);
    const demonstrated = objs.filter(
      (o) => getEffectiveObjectiveStatus(state.objectives[o.objective.id]) === 'demonstrated',
    ).length;
    const reviewDue = objs.filter(
      (o) => getEffectiveObjectiveStatus(state.objectives[o.objective.id]) === 'review_due',
    ).length;
    const publishedLessons = mod.plannedLessons.filter((l) => l.status === 'published').length;
    return {
      totalObjectives: objs.length,
      demonstrated,
      reviewDue,
      publishedLessons,
      totalLessons: mod.plannedLessons.length,
    };
  };

  return (
    <section aria-labelledby="mission-map-heading" className="panel">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 'var(--space-3)', marginBottom: 'var(--space-4)' }}>
        <div>
          <span className="badge badge-accent">12-Module Dependency Graph</span>
          <h2 id="mission-map-heading" style={{ marginTop: '0.4rem', marginBottom: '0.2rem' }}>
            Curriculum Mission Map
          </h2>
          <p style={{ margin: 0, fontSize: '0.88rem' }}>
            Sprint 0 ships M01 Diagnostic + Lesson 01. Modules M02–M12 are truthfully marked{' '}
            <code>not yet published</code> until authored and verified.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          <span className="badge badge-accent">Available (Partial)</span>
          <span className="badge badge-amber">Review Due</span>
          <span className="badge">Not Yet Published</span>
        </div>
      </div>

      <div className="mission-phases">
        {PHASES.map((phaseName, phaseIdx) => {
          const mods = CURRICULUM_CATALOG.modules.filter((m) => m.phase === phaseName);
          return (
            <div key={phaseName} className="phase-column">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="telemetry-label">Phase {phaseIdx + 1}</span>
                <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {mods.map((m) => m.code).join('·')}
                </span>
              </div>
              <div style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: '0.2rem' }}>
                {phaseName}
              </div>

              {mods.map((mod) => {
                const metrics = getModuleMetrics(mod);
                const isSelected = mod.id === selectedModule.id;
                const isPublished = mod.status !== 'not_yet_published';
                const pct =
                  metrics.totalObjectives > 0
                    ? Math.round((metrics.demonstrated / metrics.totalObjectives) * 100)
                    : 0;

                return (
                  <button
                    key={mod.id}
                    type="button"
                    className={`module-node ${isSelected ? 'selected' : ''} ${!isPublished ? 'unpublished' : ''}`}
                    onClick={() => setSelectedId(mod.id)}
                    aria-pressed={isSelected}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                      <span className="mono" style={{ fontWeight: 600, fontSize: '0.82rem', color: isPublished ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                        {mod.code}
                      </span>
                      {metrics.reviewDue > 0 ? (
                        <span className="badge badge-amber">
                          <Clock size={11} aria-hidden="true" />
                          Review due
                        </span>
                      ) : isPublished ? (
                        <span className="badge badge-accent">
                          Available ({metrics.publishedLessons}/{metrics.totalLessons})
                        </span>
                      ) : (
                        <span className="badge">
                          <Lock size={11} aria-hidden="true" />
                          Not yet published
                        </span>
                      )}
                    </div>

                    <div style={{ fontWeight: 600, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                      {mod.title}
                    </div>

                    <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      Prereqs: {mod.prerequisites.length > 0 ? mod.prerequisites.join(', ') : 'None'} · {mod.estimatedCoreHours}
                    </div>

                    {isPublished && (
                      <div>
                        <div className="progress-track" aria-hidden="true">
                          <div className="progress-fill" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                          {metrics.demonstrated}/{metrics.totalObjectives} objectives demonstrated
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Selected Module Inspector */}
      <div className="panel-recessed" style={{ marginTop: 'var(--space-4)' }} aria-live="polite">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 'var(--space-3)', alignItems: 'flex-start' }}>
          <div style={{ maxWidth: '72ch' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: '0.4rem' }}>
              <span className="badge badge-accent">{selectedModule.code}</span>
              <span className="badge">{selectedModule.phase}</span>
              <span className="badge">
                {selectedModule.status === 'not_yet_published'
                  ? 'Not yet published'
                  : 'Partial · Lesson 01 + Diagnostic Live'}
              </span>
            </div>
            <h3 style={{ marginBottom: '0.35rem' }}>{selectedModule.title}</h3>
            <p style={{ marginBottom: '0.45rem', fontSize: '0.9rem' }}>{selectedModule.summary}</p>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              <strong>Practical Output:</strong> {selectedModule.practicalOutput}
              <br />
              <strong>Interview Focus:</strong> {selectedModule.interviewFocus}
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Link to={`/modules/${selectedModule.id}`} className="btn btn-primary">
              <span>Inspect {selectedModule.code} Overview</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
            {selectedModule.id === 'M01' && (
              <Link to="/learn/M01/M01-L01" className="btn">
                <CheckCircle2 size={15} aria-hidden="true" />
                <span>Open Lesson 01</span>
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
