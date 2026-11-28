import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { InlineCodeText } from '@/components/common/InlineCodeText';

interface HeapObject {
  id: string;
  typeName: 'str' | 'int' | 'float' | 'bool';
  reprValue: string;
  referencedBy: string[];
  isNew?: boolean;
}

interface BindingRow {
  name: string;
  targetId: string;
}

interface MemoryStep {
  lineNumber: number;
  statement: string;
  explanation: string;
  bindings: BindingRow[];
  heap: HeapObject[];
  evalResult?: { expression: string; value: string; typeName: string };
}

interface MemoryScenario {
  id: string;
  label: string;
  description: string;
  steps: MemoryStep[];
}

const SCENARIOS: MemoryScenario[] = [
  {
    id: 'reassignment',
    label: '1. Binding & Reassignment',
    description: 'Watch how reassigning `score` creates a new float object without modifying `parsed`.',
    steps: [
      {
        lineNumber: 1,
        statement: 'raw = "82.5"',
        explanation: 'Creates a `str` object `"82.5"` on the heap and binds the label `raw` to it.',
        bindings: [{ name: 'raw', targetId: 'obj_1' }],
        heap: [{ id: 'obj_1', typeName: 'str', reprValue: '"82.5"', referencedBy: ['raw'], isNew: true }],
      },
      {
        lineNumber: 2,
        statement: 'parsed = float(raw)',
        explanation: 'Converts `"82.5"` into a new `float` object `82.5` and binds `parsed` to it.',
        bindings: [
          { name: 'raw', targetId: 'obj_1' },
          { name: 'parsed', targetId: 'obj_2' },
        ],
        heap: [
          { id: 'obj_1', typeName: 'str', reprValue: '"82.5"', referencedBy: ['raw'] },
          { id: 'obj_2', typeName: 'float', reprValue: '82.5', referencedBy: ['parsed'], isNew: true },
        ],
      },
      {
        lineNumber: 3,
        statement: 'final = parsed',
        explanation: 'Attaches a second label `final` to the exact same `82.5` object. Nothing is copied.',
        bindings: [
          { name: 'raw', targetId: 'obj_1' },
          { name: 'parsed', targetId: 'obj_2' },
          { name: 'final', targetId: 'obj_2' },
        ],
        heap: [
          { id: 'obj_1', typeName: 'str', reprValue: '"82.5"', referencedBy: ['raw'] },
          { id: 'obj_2', typeName: 'float', reprValue: '82.5', referencedBy: ['parsed', 'final'] },
        ],
      },
      {
        lineNumber: 4,
        statement: 'final = final + 2.5',
        explanation: 'Computes a brand-new `float` object `85.0` and moves ONLY the `final` label to it. `parsed` still points to `82.5`.',
        bindings: [
          { name: 'raw', targetId: 'obj_1' },
          { name: 'parsed', targetId: 'obj_2' },
          { name: 'final', targetId: 'obj_3' },
        ],
        heap: [
          { id: 'obj_1', typeName: 'str', reprValue: '"82.5"', referencedBy: ['raw'] },
          { id: 'obj_2', typeName: 'float', reprValue: '82.5', referencedBy: ['parsed'] },
          { id: 'obj_3', typeName: 'float', reprValue: '85.0', referencedBy: ['final'], isNew: true },
        ],
      },
    ],
  },
  {
    id: 'assignment_vs_comparison',
    label: '2. = vs == and Type Identity',
    description: 'See why `"85" == 85` is `False` while `85 == 85.0` is `True`.',
    steps: [
      {
        lineNumber: 1,
        statement: 'raw_tag = "85"',
        explanation: '`=` assigns the `str` object `"85"` to `raw_tag`.',
        bindings: [{ name: 'raw_tag', targetId: 'obj_1' }],
        heap: [{ id: 'obj_1', typeName: 'str', reprValue: '"85"', referencedBy: ['raw_tag'], isNew: true }],
      },
      {
        lineNumber: 2,
        statement: 'cutoff = 85',
        explanation: '`=` assigns the `int` object `85` to `cutoff`.',
        bindings: [
          { name: 'raw_tag', targetId: 'obj_1' },
          { name: 'cutoff', targetId: 'obj_2' },
        ],
        heap: [
          { id: 'obj_1', typeName: 'str', reprValue: '"85"', referencedBy: ['raw_tag'] },
          { id: 'obj_2', typeName: 'int', reprValue: '85', referencedBy: ['cutoff'], isNew: true },
        ],
      },
      {
        lineNumber: 3,
        statement: 'str_match = (raw_tag == cutoff)',
        explanation: '`==` compares `str` `"85"` with `int` `85` without coercing types. Result: `bool` `False`.',
        bindings: [
          { name: 'raw_tag', targetId: 'obj_1' },
          { name: 'cutoff', targetId: 'obj_2' },
          { name: 'str_match', targetId: 'obj_3' },
        ],
        heap: [
          { id: 'obj_1', typeName: 'str', reprValue: '"85"', referencedBy: ['raw_tag'] },
          { id: 'obj_2', typeName: 'int', reprValue: '85', referencedBy: ['cutoff'] },
          { id: 'obj_3', typeName: 'bool', reprValue: 'False', referencedBy: ['str_match'], isNew: true },
        ],
        evalResult: { expression: '"85" == 85', value: 'False', typeName: 'bool' },
      },
      {
        lineNumber: 4,
        statement: 'num_match = (float(raw_tag) == cutoff)',
        explanation: '`float("85")` produces `85.0`. Comparing numeric `float` `85.0 == 85` evaluates to `True`!',
        bindings: [
          { name: 'raw_tag', targetId: 'obj_1' },
          { name: 'cutoff', targetId: 'obj_2' },
          { name: 'str_match', targetId: 'obj_3' },
          { name: 'num_match', targetId: 'obj_4' },
        ],
        heap: [
          { id: 'obj_1', typeName: 'str', reprValue: '"85"', referencedBy: ['raw_tag'] },
          { id: 'obj_2', typeName: 'int', reprValue: '85', referencedBy: ['cutoff'] },
          { id: 'obj_3', typeName: 'bool', reprValue: 'False', referencedBy: ['str_match'] },
          { id: 'obj_4', typeName: 'bool', reprValue: 'True', referencedBy: ['num_match'], isNew: true },
        ],
        evalResult: { expression: '85.0 == 85', value: 'True', typeName: 'bool' },
      },
    ],
  },
  {
    id: 'orphaned_object',
    label: '3. Rebinding & Unreferenced Objects',
    description: 'Observe what happens to the old object `" 90 "` when `score_text` is rebound.',
    steps: [
      {
        lineNumber: 1,
        statement: 'score_text = " 90 "',
        explanation: 'Initial raw string object with whitespace.',
        bindings: [{ name: 'score_text', targetId: 'obj_1' }],
        heap: [{ id: 'obj_1', typeName: 'str', reprValue: '" 90 "', referencedBy: ['score_text'], isNew: true }],
      },
      {
        lineNumber: 2,
        statement: 'score_text = score_text.strip()',
        explanation: '`.strip()` creates a new `str` `"90"`. `score_text` rebinds to `"90"`, leaving `" 90 "` unreferenced (eligible for garbage collection).',
        bindings: [{ name: 'score_text', targetId: 'obj_2' }],
        heap: [
          { id: 'obj_1', typeName: 'str', reprValue: '" 90 "', referencedBy: [] },
          { id: 'obj_2', typeName: 'str', reprValue: '"90"', referencedBy: ['score_text'], isNew: true },
        ],
      },
      {
        lineNumber: 3,
        statement: 'score_val = int(score_text)',
        explanation: '`int("90")` produces an exact `int` `90` bound to `score_val`, while `score_text` remains `"90"`.',
        bindings: [
          { name: 'score_text', targetId: 'obj_2' },
          { name: 'score_val', targetId: 'obj_3' },
        ],
        heap: [
          { id: 'obj_2', typeName: 'str', reprValue: '"90"', referencedBy: ['score_text'] },
          { id: 'obj_3', typeName: 'int', reprValue: '90', referencedBy: ['score_val'], isNew: true },
        ],
      },
    ],
  },
];

export function VariableMemoryVisualizer({
  defaultScenarioId = 'reassignment',
}: {
  defaultScenarioId?: string;
}) {
  const [scenarioId, setScenarioId] = useState(defaultScenarioId);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const scenario = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0];
  const step = scenario.steps[Math.min(stepIdx, scenario.steps.length - 1)];

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setStepIdx((prev) => {
        if (prev + 1 >= scenario.steps.length) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1500);
    return () => clearInterval(timer);
  }, [playing, scenario.steps.length]);

  const selectScenario = (id: string) => {
    setScenarioId(id);
    setStepIdx(0);
    setPlaying(false);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') {
      nextIdx = (idx + 1) % SCENARIOS.length;
    } else if (e.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + SCENARIOS.length) % SCENARIOS.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = SCENARIOS.length - 1;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      selectScenario(SCENARIOS[nextIdx].id);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div className="visual-frame" data-testid="variable-memory-visualizer">
      <div className="visual-toolbar">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }} role="tablist" aria-label="Memory model scenarios">
          {SCENARIOS.map((sc, idx) => {
            const isSelected = sc.id === scenario.id;
            return (
              <button
                key={sc.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`memory-tab-${sc.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`memory-tabpanel-${sc.id}`}
                tabIndex={isSelected ? 0 : -1}
                className={`btn btn-sm ${isSelected ? 'btn-primary' : ''}`}
                onClick={() => selectScenario(sc.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
              >
                {sc.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setPlaying(false);
              setStepIdx((i) => Math.max(0, i - 1));
            }}
            disabled={stepIdx === 0}
          >
            <ChevronLeft size={14} aria-hidden="true" />
            <span>
              Prev<span className="sr-only"> memory step</span>
            </span>
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              if (stepIdx >= scenario.steps.length - 1) setStepIdx(0);
              setPlaying((p) => !p);
            }}
            aria-label={playing ? 'Pause playback' : 'Play steps'}
          >
            {playing ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
            <span>{playing ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setPlaying(false);
              setStepIdx((i) => Math.min(scenario.steps.length - 1, i + 1));
            }}
            disabled={stepIdx >= scenario.steps.length - 1}
            aria-label="Next memory step"
          >
            <span>Next</span>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setPlaying(false);
              setStepIdx(0);
            }}
            aria-label="Reset scenario"
          >
            <RotateCcw size={13} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        className="visual-body"
        role="tabpanel"
        id={`memory-tabpanel-${scenario.id}`}
        aria-labelledby={`memory-tab-${scenario.id}`}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 'var(--space-2)', alignItems: 'center' }}>
          <p style={{ margin: 0, fontSize: '0.88rem' }}>
            <InlineCodeText text={scenario.description} />
          </p>
          <span className="badge badge-accent tabular" data-testid="memory-step-counter">
            Step {stepIdx + 1} / {scenario.steps.length}
          </span>
        </div>

        {/* Code lines */}
        <div className="panel-recessed" style={{ padding: 'var(--space-2)' }}>
          {scenario.steps.map((s, idx) => (
            <button
              key={s.lineNumber}
              type="button"
              className={`trace-code-line ${idx === stepIdx ? 'active' : ''}`}
              onClick={() => {
                setPlaying(false);
                setStepIdx(idx);
              }}
            >
              <span style={{ color: 'var(--text-muted)' }}>L{s.lineNumber}</span>
              <code>{s.statement}</code>
            </button>
          ))}
        </div>

        {/* Visual Diagram: Namespace -> Object Heap */}
        <div className="grid-2" aria-live="polite">
          <div className="panel-recessed">
            <div className="telemetry-label" style={{ marginBottom: 'var(--space-2)' }}>
              Namespace (Labels)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {step.bindings.map((b) => {
                const target = step.heap.find((h) => h.id === b.targetId);
                return (
                  <div
                    key={b.name}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      padding: '0.45rem 0.65rem',
                      borderRadius: 'var(--radius-sm)',
                      border: `1px solid ${target?.isNew ? 'var(--accent-border)' : 'var(--border-subtle)'}`,
                      backgroundColor: 'var(--bg-surface)',
                    }}
                  >
                    <code style={{ fontWeight: 600 }}>{b.name}</code>
                    <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--accent-primary)' }}>
                      → {b.targetId} ({target?.reprValue})
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="panel-recessed">
            <div className="telemetry-label" style={{ marginBottom: 'var(--space-2)' }}>
              Object Heap (Typed Values)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {step.heap.map((obj) => {
                const orphaned = obj.referencedBy.length === 0;
                return (
                  <div
                    key={obj.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      padding: '0.45rem 0.65rem',
                      borderRadius: 'var(--radius-sm)',
                      border: `1px solid ${
                        obj.isNew
                          ? 'var(--accent-border)'
                          : orphaned
                            ? 'var(--amber-border)'
                            : 'var(--border-subtle)'
                      }`,
                      backgroundColor: obj.isNew ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      opacity: orphaned ? 0.68 : 1,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <span className="badge">{obj.typeName}</span>
                      <code style={{ fontWeight: 600 }}>{obj.reprValue}</code>
                    </div>
                    <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {obj.id} {orphaned ? '· unreferenced' : `· refs: ${obj.referencedBy.join(', ')}`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Explanation & accessible state summary */}
        <div className="callout callout-note" aria-live="polite">
          <div className="callout-title">Line {step.lineNumber}: {step.statement}</div>
          <p style={{ margin: 0, fontSize: '0.88rem' }}>
            <InlineCodeText text={step.explanation} />
          </p>
          {step.evalResult && (
            <div className="mono" style={{ marginTop: '0.4rem', fontSize: '0.8rem', color: 'var(--accent-primary)' }}>
              Evaluated expression: {step.evalResult.expression} → {step.evalResult.value} ({step.evalResult.typeName})
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
