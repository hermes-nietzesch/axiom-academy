import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  Lock,
} from 'lucide-react';
import { CURRICULUM_CATALOG, getAllPublishedObjectives } from '@curriculum/index';
import type { ModuleCatalogEntry } from '@curriculum/schemas/lesson.schema';
import type { CompetencyDimension } from '@/features/progress/types';
import { useProgress } from '@/features/progress/ProgressContext';
import {
  COMPETENCY_DIMENSIONS,
  getEffectiveObjectiveStatus,
} from '@/features/review/scheduler';

const PHASES: ModuleCatalogEntry['phase'][] = [
  'Foundations',
  'Data & Inference',
  'Evaluation Science',
  'Safety, Clinical & Capstone',
];

const CAPABILITY_INFO: Record<
  CompetencyDimension,
  { label: string; subtitle: string }
> = {
  recognition: {
    label: 'Recognition',
    subtitle: 'Spot bugs & predict output',
  },
  understanding: {
    label: 'Understanding',
    subtitle: 'Explain why code behaves that way',
  },
  implementation: {
    label: 'Independent Implementation',
    subtitle: 'Write working code unassisted',
  },
  transfer: {
    label: 'Transfer',
    subtitle: 'Apply ideas to new problems',
  },
  retention: {
    label: 'Retention',
    subtitle: 'Recall cleanly across days',
  },
};

interface ConnectorEdge {
  id: string;
  fromId: string;
  toId: string;
  d: string;
  relation: 'incoming' | 'outgoing' | 'ambient';
}

export function MissionMap() {
  const { state, getObjectiveDimensions } = useProgress();
  const [selectedId, setSelectedId] = useState<string>('M01');
  const [edges, setEdges] = useState<ConnectorEdge[]>([]);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const nodeRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const allPublishedObjectives = useMemo(() => getAllPublishedObjectives(), []);

  const selectedModule =
    CURRICULUM_CATALOG.modules.find((m) => m.id === selectedId) ??
    CURRICULUM_CATALOG.modules[0];

  const downstreamMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const mod of CURRICULUM_CATALOG.modules) {
      map[mod.id] = [];
    }
    for (const mod of CURRICULUM_CATALOG.modules) {
      for (const prereq of mod.prerequisites) {
        if (map[prereq]) map[prereq].push(mod.id);
      }
    }
    return map;
  }, []);

  const capabilitySummary = useMemo(() => {
    return COMPETENCY_DIMENSIONS.map((dim) => {
      let required = 0;
      let satisfied = 0;
      for (const entry of allPublishedObjectives) {
        const isReq = Boolean(entry.objective.evidenceRequirements[dim]);
        if (!isReq) continue;
        required += 1;
        const derived = getObjectiveDimensions(entry.objective.id);
        if (derived.dimensions[dim]) {
          satisfied += 1;
        }
      }
      return {
        dim,
        label: CAPABILITY_INFO[dim].label,
        subtitle: CAPABILITY_INFO[dim].subtitle,
        required,
        satisfied,
      };
    });
  }, [allPublishedObjectives, getObjectiveDimensions]);

  const computeEdges = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const stageRect = stage.getBoundingClientRect();
    if (stageRect.width < 640) {
      setEdges([]);
      setStageSize({ width: 0, height: 0 });
      return;
    }

    const nextEdges: ConnectorEdge[] = [];
    for (const targetMod of CURRICULUM_CATALOG.modules) {
      const targetEl = nodeRefs.current[targetMod.id];
      if (!targetEl) continue;
      const tRect = targetEl.getBoundingClientRect();

      for (const prereqId of targetMod.prerequisites) {
        const sourceEl = nodeRefs.current[prereqId];
        if (!sourceEl) continue;
        const sRect = sourceEl.getBoundingClientRect();

        const x1 = sRect.right - stageRect.left;
        const y1 = sRect.top + sRect.height / 2 - stageRect.top;
        const x2 = tRect.left - stageRect.left;
        const y2 = tRect.top + tRect.height / 2 - stageRect.top;

        let d: string;
        if (x2 - x1 > 16) {
          const dx = Math.max(24, (x2 - x1) * 0.5);
          d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
        } else {
          const sx = sRect.left + sRect.width / 2 - stageRect.left;
          const sy = sRect.bottom - stageRect.top;
          const tx = tRect.left + tRect.width / 2 - stageRect.left;
          const ty = tRect.top - stageRect.top;
          d = `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${tx.toFixed(1)} ${ty.toFixed(1)}`;
        }

        const relation: ConnectorEdge['relation'] =
          targetMod.id === selectedModule.id
            ? 'incoming'
            : prereqId === selectedModule.id
              ? 'outgoing'
              : 'ambient';

        nextEdges.push({
          id: `${prereqId}->${targetMod.id}`,
          fromId: prereqId,
          toId: targetMod.id,
          d,
          relation,
        });
      }
    }

    setStageSize({
      width: Math.round(stageRect.width),
      height: Math.round(stageRect.height),
    });
    setEdges(nextEdges);
  }, [selectedModule.id]);

  useLayoutEffect(() => {
    computeEdges();
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', computeEdges);
      return () => window.removeEventListener('resize', computeEdges);
    }
    const observer = new ResizeObserver(() => computeEdges());
    observer.observe(stage);
    return () => observer.disconnect();
  }, [computeEdges]);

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

  const selectedUnlocks = downstreamMap[selectedModule.id] ?? [];

  return (
    <section aria-labelledby="mission-map-heading" className="panel">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: 'var(--space-3)',
          marginBottom: 'var(--space-5)',
        }}
      >
        <div style={{ maxWidth: '66ch' }}>
          <span className="badge badge-accent">12-Module Curriculum Journey</span>
          <h2 id="mission-map-heading" style={{ marginTop: '0.45rem', marginBottom: '0.25rem' }}>
            Competencies &amp; Curriculum Map
          </h2>
          <p style={{ margin: 0, fontSize: '0.92rem' }}>
            See which engineering capabilities you have demonstrated so far and explore how the 12
            modules connect. Currently <code>M01</code> is published (1/9 lessons + diagnostic);{' '}
            <code>M02–M12</code> remain marked not yet published.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          <span className="badge badge-accent">
            <BookOpen size={12} aria-hidden="true" />
            Available
          </span>
          <span className="badge badge-amber">
            <Clock size={12} aria-hidden="true" />
            Review due
          </span>
          <span className="badge">
            <Lock size={12} aria-hidden="true" />
            Not yet published
          </span>
        </div>
      </div>

      {/* Humane 5-Competency Dimensions Bar */}
      <div
        aria-label="Five-capability mastery summary"
        style={{ marginBottom: 'var(--space-6)' }}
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
          <span className="telemetry-label">What competencies have I developed?</span>
          <span className="editorial-meta">
            Derived from verified evidence only · no synthetic XP
          </span>
        </div>
        <div className="capability-strip">
          {capabilitySummary.map((cap) => {
            const allDone = cap.required > 0 && cap.satisfied === cap.required;
            return (
              <div
                key={cap.dim}
                className={`capability-pill ${allDone ? 'satisfied' : ''}`}
              >
                <div className="capability-pill-head">
                  <span>{cap.label}</span>
                  {allDone ? (
                    <CheckCircle2 size={14} color="var(--pass)" aria-hidden="true" />
                  ) : (
                    <Circle size={13} color="var(--text-muted)" aria-hidden="true" />
                  )}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                  {cap.subtitle}
                </div>
                <div className="capability-pill-meta" style={{ marginTop: '0.15rem' }}>
                  {cap.satisfied}/{cap.required} objectives
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Screen-reader dependency summary for graph relationships */}
      <div className="sr-only">
        <h3>Module Prerequisite Relationships</h3>
        <ul>
          {CURRICULUM_CATALOG.modules.map((mod) => (
            <li key={mod.id}>
              {mod.code} {mod.title}: prerequisites{' '}
              {mod.prerequisites.length > 0 ? mod.prerequisites.join(', ') : 'none'}; unlocks{' '}
              {(downstreamMap[mod.id] ?? []).length > 0
                ? downstreamMap[mod.id].join(', ')
                : 'capstone completion'}
              .
            </li>
          ))}
        </ul>
      </div>

      {/* Calm Interconnected 12-Module Prerequisite Graph */}
      <div className="mission-graph-stage" ref={stageRef}>
        {edges.length > 0 && stageSize.width > 0 && (
          <svg
            className="mission-svg-overlay"
            viewBox={`0 0 ${stageSize.width} ${stageSize.height}`}
            width={stageSize.width}
            height={stageSize.height}
            aria-hidden="true"
          >
            <defs>
              <marker
                id="axiom-arrow-ambient"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="var(--border-strong)" />
              </marker>
              <marker
                id="axiom-arrow-active"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="var(--accent-primary)" />
              </marker>
            </defs>
            {edges
              .filter((e) => e.relation === 'ambient')
              .map((edge) => (
                <path
                  key={edge.id}
                  d={edge.d}
                  fill="none"
                  stroke="var(--border-strong)"
                  strokeWidth="1.2"
                  strokeOpacity="0.35"
                  markerEnd="url(#axiom-arrow-ambient)"
                />
              ))}
            {edges
              .filter((e) => e.relation !== 'ambient')
              .map((edge) => (
                <path
                  key={edge.id}
                  d={edge.d}
                  fill="none"
                  stroke="var(--accent-primary)"
                  strokeWidth="2.1"
                  strokeDasharray={edge.relation === 'incoming' ? undefined : '5 3'}
                  markerEnd="url(#axiom-arrow-active)"
                />
              ))}
          </svg>
        )}

        <div className="mission-phases">
          {PHASES.map((phaseName, phaseIdx) => {
            const mods = CURRICULUM_CATALOG.modules.filter((m) => m.phase === phaseName);
            return (
              <div key={phaseName} className="phase-column">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="telemetry-label">Phase {phaseIdx + 1}</span>
                  <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {mods.map((m) => m.code).join(' · ')}
                  </span>
                </div>
                <div style={{ fontWeight: 600, fontSize: '0.94rem', marginBottom: '0.15rem' }}>
                  {phaseName}
                </div>

                {mods.map((mod) => {
                  const metrics = getModuleMetrics(mod);
                  const isSelected = mod.id === selectedModule.id;
                  const isPublished = mod.status !== 'not_yet_published';
                  const isRelated =
                    selectedModule.prerequisites.includes(mod.id) ||
                    selectedUnlocks.includes(mod.id);
                  const pct =
                    metrics.totalObjectives > 0
                      ? Math.round((metrics.demonstrated / metrics.totalObjectives) * 100)
                      : 0;

                  return (
                    <button
                      key={mod.id}
                      ref={(el) => {
                        nodeRefs.current[mod.id] = el;
                      }}
                      data-module-id={mod.id}
                      type="button"
                      className={`module-node ${isSelected ? 'selected' : ''} ${
                        isRelated ? 'related' : ''
                      } ${!isPublished ? 'unpublished' : ''}`}
                      onClick={() => setSelectedId(mod.id)}
                      aria-pressed={isSelected}
                      aria-describedby={`module-rel-${mod.id}`}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          width: '100%',
                          gap: '0.35rem',
                        }}
                      >
                        <span
                          className="mono"
                          style={{
                            fontWeight: 600,
                            fontSize: '0.82rem',
                            color: isPublished ? 'var(--accent-primary)' : 'var(--text-muted)',
                          }}
                        >
                          {mod.code}
                        </span>
                        {metrics.reviewDue > 0 ? (
                          <span className="badge badge-amber">
                            <Clock size={11} aria-hidden="true" />
                            Review due
                          </span>
                        ) : isPublished ? (
                          <span className="badge badge-accent">
                            <BookOpen size={11} aria-hidden="true" />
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

                      <div
                        style={{
                          fontSize: '0.78rem',
                          color: 'var(--text-secondary)',
                          lineHeight: 1.4,
                        }}
                      >
                        {mod.practicalOutput}
                      </div>

                      <div
                        id={`module-rel-${mod.id}`}
                        style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}
                      >
                        Prereqs:{' '}
                        <span className="mono">
                          {mod.prerequisites.length > 0 ? mod.prerequisites.join(', ') : 'None'}
                        </span>
                        {' · '}
                        <span>{mod.estimatedCoreHours}</span>
                      </div>

                      {isPublished && (
                        <div>
                          <div className="progress-track" aria-hidden="true">
                            <div className="progress-fill" style={{ width: `${pct}%` }} />
                          </div>
                          <div
                            className="mono"
                            style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}
                          >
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
      </div>

      {/* Calm Selected Module Inspector */}
      <div className="panel-recessed" style={{ marginTop: 'var(--space-5)' }} aria-live="polite">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: 'var(--space-4)',
            alignItems: 'flex-start',
          }}
        >
          <div style={{ maxWidth: '70ch' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: '0.45rem' }}>
              <span className="badge badge-accent mono">{selectedModule.code}</span>
              <span className="badge">{selectedModule.phase}</span>
              <span className="badge">
                {selectedModule.status === 'not_yet_published'
                  ? 'Not yet published'
                  : 'Available (1/9 lessons + diagnostic)'}
              </span>
            </div>
            <h3 style={{ marginBottom: '0.35rem' }}>{selectedModule.title}</h3>
            <p style={{ marginBottom: '0.55rem', fontSize: '0.92rem' }}>{selectedModule.summary}</p>
            <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: '0.6rem' }}>
              <strong>Practical Output:</strong> {selectedModule.practicalOutput}
              <br />
              <strong>Interview Focus:</strong> {selectedModule.interviewFocus}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Prerequisites:</span>
              {selectedModule.prerequisites.length === 0 ? (
                <span className="badge">Entry Module (None)</span>
              ) : (
                selectedModule.prerequisites.map((preId) => (
                  <button
                    key={preId}
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setSelectedId(preId)}
                  >
                    <span className="mono">{preId}</span>
                  </button>
                ))
              )}
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginLeft: '0.35rem' }}>
                Unlocks:
              </span>
              {selectedUnlocks.length === 0 ? (
                <span className="badge">Capstone Defense</span>
              ) : (
                selectedUnlocks.map((nextId) => (
                  <button
                    key={nextId}
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setSelectedId(nextId)}
                  >
                    <span className="mono">{nextId}</span>
                  </button>
                ))
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Link to={`/modules/${selectedModule.id}`} className="btn btn-primary">
              <span>Inspect {selectedModule.code} Overview</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
            {selectedModule.id === 'M01' && (
              <Link to="/learn/M01/M01-L01" className="btn">
                <BookOpen size={15} aria-hidden="true" />
                <span>Open Lesson 01</span>
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
