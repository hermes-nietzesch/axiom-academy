import { useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { InlineCodeText } from '@/components/common/InlineCodeText';

interface TraceVariable {
  name: string;
  value: string;
  typeName: string;
  changed?: boolean;
}

interface TraceFrame {
  lineNumber: number;
  note: string;
  expressionCheck?: string;
  variables: TraceVariable[];
  outcomeBanner?: { tone: 'pass' | 'amber'; text: string };
}

interface TraceScenario {
  id: string;
  label: string;
  rawInput: string;
  frames: TraceFrame[];
}

const CODE_LINES = [
  '1  raw_score = <INPUT>',
  '2  cleaned = raw_score.strip()',
  '3  try:',
  '4      parsed = float(cleaned)',
  '5      is_valid = True',
  '6  except ValueError:',
  '7      parsed = None',
  '8      is_valid = False',
  '9  exact_match = (parsed == 91.5)',
];

const TRACE_SCENARIOS: TraceScenario[] = [
  {
    id: 'clean_float',
    label: '" 91.5 "',
    rawInput: '" 91.5 "',
    frames: [
      {
        lineNumber: 1,
        note: 'Assigns raw string `" 91.5 "` with leading and trailing spaces.',
        variables: [{ name: 'raw_score', value: '" 91.5 "', typeName: 'str', changed: true }],
      },
      {
        lineNumber: 2,
        note: '`.strip()` creates a trimmed string `"91.5"`.',
        expressionCheck: '" 91.5 ".strip() -> "91.5"',
        variables: [
          { name: 'raw_score', value: '" 91.5 "', typeName: 'str' },
          { name: 'cleaned', value: '"91.5"', typeName: 'str', changed: true },
        ],
      },
      {
        lineNumber: 4,
        note: '`float("91.5")` succeeds cleanly without raising `ValueError`.',
        expressionCheck: 'float("91.5") -> 91.5',
        variables: [
          { name: 'raw_score', value: '" 91.5 "', typeName: 'str' },
          { name: 'cleaned', value: '"91.5"', typeName: 'str' },
          { name: 'parsed', value: '91.5', typeName: 'float', changed: true },
        ],
      },
      {
        lineNumber: 5,
        note: 'Sets `is_valid = True` and skips lines 6–8 (`except` block).',
        variables: [
          { name: 'raw_score', value: '" 91.5 "', typeName: 'str' },
          { name: 'cleaned', value: '"91.5"', typeName: 'str' },
          { name: 'parsed', value: '91.5', typeName: 'float' },
          { name: 'is_valid', value: 'True', typeName: 'bool', changed: true },
        ],
      },
      {
        lineNumber: 9,
        note: 'Evaluates `91.5 == 91.5` (`True`) and binds `exact_match`.',
        expressionCheck: '91.5 == 91.5 -> True (bool)',
        variables: [
          { name: 'raw_score', value: '" 91.5 "', typeName: 'str' },
          { name: 'cleaned', value: '"91.5"', typeName: 'str' },
          { name: 'parsed', value: '91.5', typeName: 'float' },
          { name: 'is_valid', value: 'True', typeName: 'bool' },
          { name: 'exact_match', value: 'True', typeName: 'bool', changed: true },
        ],
        outcomeBanner: { tone: 'pass', text: 'Parsed float 91.5 · exact_match = True' },
      },
    ],
  },
  {
    id: 'int_string',
    label: '"91"',
    rawInput: '"91"',
    frames: [
      {
        lineNumber: 1,
        note: 'Assigns `"91"` (`str`).',
        variables: [{ name: 'raw_score', value: '"91"', typeName: 'str', changed: true }],
      },
      {
        lineNumber: 2,
        note: '`.strip()` returns `"91"`.',
        variables: [
          { name: 'raw_score', value: '"91"', typeName: 'str' },
          { name: 'cleaned', value: '"91"', typeName: 'str', changed: true },
        ],
      },
      {
        lineNumber: 4,
        note: '`float("91")` produces `91.0` (`float`), NOT `int`.',
        expressionCheck: 'float("91") -> 91.0 (float)',
        variables: [
          { name: 'raw_score', value: '"91"', typeName: 'str' },
          { name: 'cleaned', value: '"91"', typeName: 'str' },
          { name: 'parsed', value: '91.0', typeName: 'float', changed: true },
        ],
      },
      {
        lineNumber: 5,
        note: 'Sets `is_valid = True`.',
        variables: [
          { name: 'raw_score', value: '"91"', typeName: 'str' },
          { name: 'cleaned', value: '"91"', typeName: 'str' },
          { name: 'parsed', value: '91.0', typeName: 'float' },
          { name: 'is_valid', value: 'True', typeName: 'bool', changed: true },
        ],
      },
      {
        lineNumber: 9,
        note: '`91.0 == 91.5` evaluates to `False`.',
        expressionCheck: '91.0 == 91.5 -> False (bool)',
        variables: [
          { name: 'raw_score', value: '"91"', typeName: 'str' },
          { name: 'cleaned', value: '"91"', typeName: 'str' },
          { name: 'parsed', value: '91.0', typeName: 'float' },
          { name: 'is_valid', value: 'True', typeName: 'bool' },
          { name: 'exact_match', value: 'False', typeName: 'bool', changed: true },
        ],
        outcomeBanner: { tone: 'pass', text: 'Parsed float 91.0 · exact_match = False' },
      },
    ],
  },
  {
    id: 'percent_malformed',
    label: '"91.5%"',
    rawInput: '"91.5%"',
    frames: [
      {
        lineNumber: 1,
        note: 'Assigns `"91.5%"` (`str`) containing a trailing percent sign.',
        variables: [{ name: 'raw_score', value: '"91.5%"', typeName: 'str', changed: true }],
      },
      {
        lineNumber: 2,
        note: '`.strip()` only removes whitespace, so `cleaned` is still `"91.5%"`.',
        variables: [
          { name: 'raw_score', value: '"91.5%"', typeName: 'str' },
          { name: 'cleaned', value: '"91.5%"', typeName: 'str', changed: true },
        ],
      },
      {
        lineNumber: 4,
        note: '`float("91.5%")` raises `ValueError`! Execution jumps immediately to line 6.',
        expressionCheck: 'ValueError: could not convert string to float: "91.5%"',
        variables: [
          { name: 'raw_score', value: '"91.5%"', typeName: 'str' },
          { name: 'cleaned', value: '"91.5%"', typeName: 'str' },
        ],
      },
      {
        lineNumber: 7,
        note: 'Inside `except ValueError:`, binds `parsed = None` (`NoneType`) instead of crashing or faking `0.0`.',
        variables: [
          { name: 'raw_score', value: '"91.5%"', typeName: 'str' },
          { name: 'cleaned', value: '"91.5%"', typeName: 'str' },
          { name: 'parsed', value: 'None', typeName: 'NoneType', changed: true },
        ],
      },
      {
        lineNumber: 8,
        note: 'Marks `is_valid = False` explicitly.',
        variables: [
          { name: 'raw_score', value: '"91.5%"', typeName: 'str' },
          { name: 'cleaned', value: '"91.5%"', typeName: 'str' },
          { name: 'parsed', value: 'None', typeName: 'NoneType' },
          { name: 'is_valid', value: 'False', typeName: 'bool', changed: true },
        ],
      },
      {
        lineNumber: 9,
        note: '`None == 91.5` evaluates safely to `False` without TypeError.',
        expressionCheck: 'None == 91.5 -> False (bool)',
        variables: [
          { name: 'raw_score', value: '"91.5%"', typeName: 'str' },
          { name: 'cleaned', value: '"91.5%"', typeName: 'str' },
          { name: 'parsed', value: 'None', typeName: 'NoneType' },
          { name: 'is_valid', value: 'False', typeName: 'bool' },
          { name: 'exact_match', value: 'False', typeName: 'bool', changed: true },
        ],
        outcomeBanner: { tone: 'amber', text: 'Caught ValueError safely · is_valid = False' },
      },
    ],
  },
  {
    id: 'na_string',
    label: '"N/A"',
    rawInput: '"N/A"',
    frames: [
      {
        lineNumber: 1,
        note: 'Assigns missing-value marker `"N/A"`.',
        variables: [{ name: 'raw_score', value: '"N/A"', typeName: 'str', changed: true }],
      },
      {
        lineNumber: 2,
        note: '`.strip()` returns `"N/A"`.',
        variables: [
          { name: 'raw_score', value: '"N/A"', typeName: 'str' },
          { name: 'cleaned', value: '"N/A"', typeName: 'str', changed: true },
        ],
      },
      {
        lineNumber: 4,
        note: '`float("N/A")` raises `ValueError` and jumps to `except ValueError:`.',
        expressionCheck: 'ValueError: could not convert string to float: "N/A"',
        variables: [
          { name: 'raw_score', value: '"N/A"', typeName: 'str' },
          { name: 'cleaned', value: '"N/A"', typeName: 'str' },
        ],
      },
      {
        lineNumber: 8,
        note: 'Sets `parsed = None` and `is_valid = False`.',
        variables: [
          { name: 'raw_score', value: '"N/A"', typeName: 'str' },
          { name: 'cleaned', value: '"N/A"', typeName: 'str' },
          { name: 'parsed', value: 'None', typeName: 'NoneType', changed: true },
          { name: 'is_valid', value: 'False', typeName: 'bool', changed: true },
        ],
      },
      {
        lineNumber: 9,
        note: '`exact_match` resolves to `False`.',
        variables: [
          { name: 'raw_score', value: '"N/A"', typeName: 'str' },
          { name: 'cleaned', value: '"N/A"', typeName: 'str' },
          { name: 'parsed', value: 'None', typeName: 'NoneType' },
          { name: 'is_valid', value: 'False', typeName: 'bool' },
          { name: 'exact_match', value: 'False', typeName: 'bool', changed: true },
        ],
        outcomeBanner: { tone: 'amber', text: 'Missing record flagged without fake 0.0' },
      },
    ],
  },
];

export function ExecutionTraceStepper({
  defaultScenarioId = 'clean_float',
}: {
  defaultScenarioId?: string;
}) {
  const [scenarioId, setScenarioId] = useState(defaultScenarioId);
  const [frameIdx, setFrameIdx] = useState(0);

  const scenario = TRACE_SCENARIOS.find((s) => s.id === scenarioId) ?? TRACE_SCENARIOS[0];
  const frame = scenario.frames[Math.min(frameIdx, scenario.frames.length - 1)];

  const selectScenario = (id: string) => {
    setScenarioId(id);
    setFrameIdx(0);
  };

  return (
    <div className="visual-frame" data-testid="execution-trace-stepper">
      <div className="visual-toolbar">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)' }}>
          <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Input Payload:
          </span>
          {TRACE_SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              className={`btn btn-sm mono ${sc.id === scenario.id ? 'btn-primary' : ''}`}
              onClick={() => selectScenario(sc.id)}
            >
              {sc.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setFrameIdx((i) => Math.max(0, i - 1))}
            disabled={frameIdx === 0}
          >
            <ChevronLeft size={14} aria-hidden="true" />
            <span>
              Step Back<span className="sr-only"> (previous execution line)</span>
            </span>
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setFrameIdx((i) => Math.min(scenario.frames.length - 1, i + 1))}
            disabled={frameIdx >= scenario.frames.length - 1}
          >
            <span>
              Step Forward<span className="sr-only"> (next execution line)</span>
            </span>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setFrameIdx(0)}
            aria-label="Reset trace"
          >
            <RotateCcw size={13} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="visual-body">
        <div className="grid-2">
          <div className="panel-recessed" style={{ padding: 'var(--space-2)' }}>
            <div className="telemetry-label" style={{ padding: '0.25rem 0.5rem' }}>
              Execution Pointer (Line {frame.lineNumber})
            </div>
            {CODE_LINES.map((rawLine, idx) => {
              const lineNum = idx + 1;
              const displayLine = rawLine.replace('<INPUT>', scenario.rawInput).slice(3);
              const isActive = frame.lineNumber === lineNum;
              const matchingFrameIdx = scenario.frames.findIndex((f) => f.lineNumber === lineNum);
              return (
                <button
                  key={lineNum}
                  type="button"
                  className={`trace-code-line ${isActive ? 'active' : ''}`}
                  disabled={matchingFrameIdx === -1}
                  onClick={() => {
                    if (matchingFrameIdx !== -1) setFrameIdx(matchingFrameIdx);
                  }}
                >
                  <span style={{ color: isActive ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                    {isActive ? '▶' : ''} {lineNum}
                  </span>
                  <code style={{ whiteSpace: 'pre' }}>{displayLine}</code>
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            <div
              className="data-table-wrap"
              tabIndex={0}
              role="region"
              aria-label="Variables at current execution step"
            >
              <table className="data-table" aria-label="Variables at current execution step">
                <thead>
                  <tr>
                    <th>Variable</th>
                    <th>Value</th>
                    <th>Type</th>
                  </tr>
                </thead>
                <tbody>
                  {frame.variables.map((v) => (
                    <tr
                      key={v.name}
                      style={v.changed ? { backgroundColor: 'var(--accent-soft)' } : undefined}
                    >
                      <td>
                        <code>{v.name}</code>
                      </td>
                      <td>
                        <code>{v.value}</code>
                      </td>
                      <td>
                        <span className="badge">{v.typeName}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="callout callout-note" aria-live="polite">
              <div className="callout-title" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Step {frameIdx + 1} / {scenario.frames.length}</span>
                <span>Line {frame.lineNumber}</span>
              </div>
              <p style={{ margin: 0, fontSize: '0.86rem' }}>
                <InlineCodeText text={frame.note} />
              </p>
              {frame.expressionCheck && (
                <div className="mono" style={{ marginTop: '0.4rem', fontSize: '0.78rem', color: 'var(--accent-primary)' }}>
                  {frame.expressionCheck}
                </div>
              )}
            </div>

            {frame.outcomeBanner && (
              <div
                className={`badge ${frame.outcomeBanner.tone === 'pass' ? 'badge-pass' : 'badge-amber'}`}
                style={{ alignSelf: 'flex-start' }}
              >
                {frame.outcomeBanner.text}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
