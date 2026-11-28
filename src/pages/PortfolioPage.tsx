import { Link } from 'react-router-dom';
import { Download, ExternalLink, FolderGit2 } from 'lucide-react';
import { CURRICULUM_CATALOG, getAllPublishedLabs } from '@curriculum/index';
import { useProgress } from '@/features/progress/ProgressContext';

export function PortfolioPage() {
  const { state } = useProgress();
  const labs = getAllPublishedLabs();

  const downloadLabPython = (labId: string, code: string) => {
    const blob = new Blob([code], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${labId.toLowerCase()}.py`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="page-stack">
      <header className="page-header">
        <div style={{ maxWidth: '72ch' }}>
          <span className="badge badge-accent" style={{ marginBottom: '0.45rem' }}>
            Evidence-Backed Deliverables · Local Only
          </span>
          <h1>Portfolio &amp; Capstone Ledger</h1>
          <p style={{ margin: 0 }}>
            AXIOM never manufactures fake certificates or badges. Only locally executed,
            deterministically tested deliverables appear as completed artifacts.
          </p>
        </div>
      </header>

      <section className="panel" aria-labelledby="artifacts-heading">
        <h2 id="artifacts-heading">Published M01 Lab Artifacts</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          {labs.map(({ lab, sourceLabel }) => {
            const lp = state.labs[lab.id];
            const passed = Boolean(lp?.passedIndependently || lp?.passedAssisted);
            return (
              <div
                key={lab.id}
                className="panel-recessed"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 'var(--space-3)',
                }}
              >
                <div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: '0.3rem' }}>
                    <span className="mono" style={{ fontSize: '0.78rem' }}>{lab.id}</span>
                    <span className="badge">{sourceLabel}</span>
                    {lp?.passedIndependently ? (
                      <span className="badge badge-pass">Passed Independently</span>
                    ) : lp?.passedAssisted ? (
                      <span className="badge badge-amber">Passed Assisted</span>
                    ) : (
                      <span className="badge">Not Yet Passed</span>
                    )}
                  </div>
                  <div style={{ fontWeight: 600 }}>{lab.title}</div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                  <Link to={`/lab/${lab.id}`} className="btn btn-sm">
                    <ExternalLink size={13} aria-hidden="true" />
                    <span>Open Lab</span>
                  </Link>
                  {passed && lp?.latestCode && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => downloadLabPython(lab.id, lp.latestCode)}
                    >
                      <Download size={13} aria-hidden="true" />
                      <span>Download .py</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="panel" aria-labelledby="capstone-heading">
        <h2 id="capstone-heading" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <FolderGit2 size={18} aria-hidden="true" />
          12-Module Cumulative Output Plan
        </h2>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Module</th>
                <th>Status</th>
                <th>Practical Portfolio Output</th>
              </tr>
            </thead>
            <tbody>
              {CURRICULUM_CATALOG.modules.map((m) => (
                <tr key={m.id}>
                  <td className="mono">{m.code} · {m.title}</td>
                  <td>
                    <span className={`badge ${m.status === 'not_yet_published' ? '' : 'badge-accent'}`}>
                      {m.status === 'not_yet_published' ? 'Not yet published' : 'Partial (L01)'}
                    </span>
                  </td>
                  <td>{m.practicalOutput}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
