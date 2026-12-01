import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, FileCheck2, Lock } from 'lucide-react';
import {
  getModuleById,
  M01_DIAGNOSTIC,
  M01_L01,
} from '@curriculum/index';
import { useProgress } from '@/features/progress/ProgressContext';
import {
  COMPETENCY_DIMENSIONS,
  getEffectiveObjectiveStatus,
} from '@/features/review/scheduler';

export function ModuleOverviewPage() {
  const { id = 'M01' } = useParams();
  const mod = getModuleById(id);
  const { state, getObjectiveDimensions } = useProgress();

  if (!mod) {
    return (
      <div className="panel">
        <h1>Module Not Found</h1>
        <p>No module matches identifier <code>{id}</code>.</p>
        <Link to="/" className="btn btn-primary">
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Return to Mission Control</span>
        </Link>
      </div>
    );
  }

  const isM01 = mod.id === 'M01';

  return (
    <div className="page-stack">
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
        <Link to="/" className="btn btn-sm">
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Mission Control</span>
        </Link>
        <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          / modules / {mod.code}
        </span>
      </div>

      <header className="page-header">
        <div style={{ maxWidth: '72ch' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: '0.45rem' }}>
            <span className="badge badge-accent">{mod.code}</span>
            <span className="badge">{mod.phase}</span>
            <span className={`badge ${mod.status === 'not_yet_published' ? '' : 'badge-accent'}`}>
              {mod.status === 'not_yet_published'
                ? 'Not yet published'
                : 'Partial · Diagnostic + Lesson 01 Live'}
            </span>
          </div>
          <h1>{mod.title}</h1>
          <p style={{ marginBottom: '0.5rem' }}>{mod.summary}</p>
          <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Prerequisites: {mod.prerequisites.length > 0 ? mod.prerequisites.join(', ') : 'None'} ·
            Estimated core hours: {mod.estimatedCoreHours}
          </div>
        </div>

        {isM01 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Link to="/learn/M01/diagnostic" className="btn">
              <FileCheck2 size={15} aria-hidden="true" />
              <span>{state.diagnostic ? 'Review Diagnostic' : 'Start Diagnostic'}</span>
            </Link>
            <Link to="/learn/M01/M01-L01" className="btn btn-primary">
              <span>Launch Lesson 01</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        )}
      </header>

      <section className="grid-2">
        <div className="panel">
          <span className="telemetry-label">Practical Output Target</span>
          <h3 style={{ marginTop: '0.35rem' }}>{mod.practicalOutput}</h3>
          <p style={{ margin: 0, fontSize: '0.9rem' }}>
            Every module culminates in a verifiable deliverable using synthetic or sanctioned data.
          </p>
        </div>

        <div className="panel">
          <span className="telemetry-label">Interview &amp; Oral Exam Focus</span>
          <h3 style={{ marginTop: '0.35rem' }}>{mod.interviewFocus}</h3>
          <Link to={`/exam/${mod.id}`} className="btn btn-sm" style={{ marginTop: '0.4rem' }}>
            Open {mod.code} Exam Demo &amp; Brief
          </Link>
        </div>
      </section>

      {isM01 ? (
        <>
          {/* M01 Diagnostic + Lesson 01 Live Cards */}
          <section className="grid-2" aria-label="Published M01 learning units">
            <div className="panel panel-accent">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                <span className="badge badge-accent">Diagnostic · ~{M01_DIAGNOSTIC.estimateMinutes} min</span>
                {state.diagnostic ? (
                  <span className="badge badge-pass">
                    Completed ({state.diagnostic.questionScore}/{state.diagnostic.questionTotal})
                  </span>
                ) : (
                  <span className="badge">Not Attempted</span>
                )}
              </div>
              <h3>{M01_DIAGNOSTIC.title}</h3>
              <p style={{ fontSize: '0.88rem' }}>{M01_DIAGNOSTIC.summary}</p>
              <Link to="/learn/M01/diagnostic" className="btn btn-sm btn-primary">
                <span>{state.diagnostic ? 'Revisit Diagnostic' : 'Begin Diagnostic'}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>

            <div className="panel panel-accent">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                <span className="badge badge-accent">Lesson 01 · ~{M01_L01.estimateMinutes} min</span>
                <span className="badge badge-pass">Published</span>
              </div>
              <h3>{M01_L01.title}</h3>
              <p style={{ fontSize: '0.88rem' }}>{M01_L01.subtitle}</p>
              <Link to="/learn/M01/M01-L01" className="btn btn-sm btn-primary">
                <span>Open Interactive Lesson</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </section>

          {/* Objective Mastery Table */}
          <section className="panel" aria-labelledby="m01-obj-heading">
            <h2 id="m01-obj-heading">Lesson 01 Observable Objectives</h2>
            <div
              className="data-table-wrap"
              tabIndex={0}
              role="region"
              aria-label="Lesson 01 observable objectives and competency dimensions table"
            >
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Objective ID</th>
                    <th>Observable Skill</th>
                    <th>Readiness &amp; Flags</th>
                    <th>Competency Dimensions</th>
                    <th>Independent Passes</th>
                  </tr>
                </thead>
                <tbody>
                  {M01_L01.objectives.map((obj) => {
                    const prog = state.objectives[obj.id];
                    const status = getEffectiveObjectiveStatus(prog);
                    const derived = getObjectiveDimensions(obj.id);
                    const badgeCls =
                      status === 'demonstrated'
                        ? 'badge-pass'
                        : status === 'review_due'
                          ? 'badge-amber'
                          : status === 'learning'
                            ? 'badge-accent'
                            : '';
                    return (
                      <tr key={obj.id}>
                        <td className="mono">{obj.id}</td>
                        <td>{obj.observableSkill}</td>
                        <td>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                            <span className={`badge ${badgeCls}`}>
                              {status.replace('_', ' ')}
                            </span>
                            {prog?.historicalAttainment && !prog?.legacyUnverified && (
                              <span className="badge badge-pass">historical attainment</span>
                            )}
                            {prog?.legacyUnverified && (
                              <span className="badge badge-amber">
                                {prog?.historicalAttainment
                                  ? 'legacy historical (unverified)'
                                  : 'legacy unverified'}
                              </span>
                            )}
                            {prog?.needsReview && (
                              <span className="badge badge-fail" title={prog.needsReviewReason ?? undefined}>
                                needs review{prog.needsReviewReason ? `: ${prog.needsReviewReason}` : ''}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                            {COMPETENCY_DIMENSIONS.map((dim) => {
                              const met = derived.dimensions[dim];
                              const required = Boolean(obj.evidenceRequirements[dim]);
                              const cls = met
                                ? 'badge-pass'
                                : required
                                  ? 'badge-amber'
                                  : '';
                              return (
                                <span
                                  key={dim}
                                  className={`badge ${cls}`}
                                  title={
                                    met
                                      ? `${dim}: verified`
                                      : required
                                        ? `${dim}: required`
                                        : `${dim}: optional`
                                  }
                                >
                                  {dim}: {met ? '✓' : required ? 'pending' : '—'}
                                </span>
                              );
                            })}
                          </div>
                        </td>
                        <td className="mono tabular">{prog?.independentPasses ?? 0}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Planned M01 Curriculum Roadmap */}
          <section className="panel" aria-labelledby="m01-roadmap-heading">
            <h2 id="m01-roadmap-heading">M01 Curriculum Sequence</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              {mod.plannedLessons.map((lesson) => (
                <div
                  key={lesson.lessonId}
                  className="panel-recessed"
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 'var(--space-2)',
                  }}
                >
                  <div>
                    <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginRight: '0.6rem' }}>
                      {lesson.lessonId}
                    </span>
                    <strong>{lesson.title}</strong>
                  </div>
                  {lesson.status === 'published' ? (
                    <Link to={`/learn/M01/${lesson.lessonId}`} className="btn btn-sm btn-primary">
                      <CheckCircle2 size={14} aria-hidden="true" />
                      <span>Published · Open</span>
                    </Link>
                  ) : (
                    <span className="badge">
                      <Lock size={11} aria-hidden="true" />
                      Not yet published
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>
        </>
      ) : (
        <section className="panel" aria-labelledby="unpublished-heading">
          <span className="badge" style={{ marginBottom: '0.5rem' }}>
            <Lock size={12} aria-hidden="true" />
            Not yet published in Sprint 0
          </span>
          <h2 id="unpublished-heading">{mod.code} Curriculum Pack Pending Authoring</h2>
          <p className="prose">
            Per the AXIOM specification, Sprint 0 delivers only the complete M01 vertical slice so the
            platform engine, Python runtime, and pedagogy can be verified by the founder before
            authoring M02–M12. No placeholder lessons have been fabricated.
          </p>
          {mod.prerequisites.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginTop: 'var(--space-3)' }}>
              {mod.prerequisites.map((p) => (
                <Link key={p} to={`/modules/${p}`} className="btn btn-sm">
                  Inspect Prerequisite: {p}
                </Link>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
