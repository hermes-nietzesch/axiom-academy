import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Play,
  Square,
  Terminal,
} from 'lucide-react';
import { sharedPythonRuntime } from '@/features/python/pythonRuntime';
import type { PythonExecutionResult } from '@/features/python/types';
import { InlineCodeText } from '@/components/common/InlineCodeText';
import {
  VisualCanvasFrame,
  usePrefersReducedMotion,
} from './primitives/VisualCanvasFrame';
import { TypedValueToken, type PyValueTypeName } from './primitives/TypedValueToken';

export interface ProgramExecutionVisualizerProps {
  defaultScenarioId?: string;
}

interface ExecVariable {
  name: string;
  valueRepr: string;
  typeName: PyValueTypeName;
  updated?: boolean;
}

type EvaluationLens =
  | {
      kind: 'literal';
      expr: string;
      valueRepr: string;
      typeName: PyValueTypeName;
      note: string;
    }
  | {
      kind: 'str_compare';
      leftStr: string;
      rightStr: string;
      operator: '>';
      compareIndex: number;
      leftChar: string;
      rightChar: string;
      leftCodePoint: number;
      rightCodePoint: number;
      result: boolean;
      note: string;
    }
  | {
      kind: 'num_compare';
      leftNum: number;
      rightNum: number;
      operator: '>' | '>=';
      result: boolean;
      note: string;
    }
  | {
      kind: 'convert';
      fnName: 'int' | 'float';
      rawRepr: string;
      trimmedRepr?: string;
      outputRepr: string;
      outputType: PyValueTypeName;
      note: string;
    }
  | {
      kind: 'stdout';
      callExpr: string;
      printedLine: string;
      note: string;
    }
  | {
      kind: 'error';
      errorName: string;
      errorMessage: string;
      failingChar?: string;
      note: string;
    };

interface ExecStep {
  lineNumber: number;
  statement: string;
  explanation: string;
  keyInsight: string;
  updatedBinding: string | null;
  variables: ExecVariable[];
  stdoutSoFar: string[];
  lens: EvaluationLens;
  isHalted?: boolean;
}

interface ExecScenario {
  id: string;
  label: string;
  title: string;
  subtitle: string;
  lines: string[];
  steps: ExecStep[];
}

const EXEC_SCENARIOS: ExecScenario[] = [
  {
    id: 'string_vs_numeric',
    label: '"9" > "81" vs 9 > 81',
    title: 'Program Execution: String vs Numeric Comparison',
    subtitle:
      'Step through Python evaluating `"9" > "81"` character-by-character versus converting to integers for `9 > 81`.',
    lines: [
      'raw_a = "9"',
      'raw_b = "81"',
      'text_wins = (raw_a > raw_b)',
      'num_a = int(raw_a)',
      'num_b = int(raw_b)',
      'num_wins = (num_a > num_b)',
      'print("As text:", text_wins)',
      'print("As numbers:", num_wins)',
    ],
    steps: [
      {
        lineNumber: 1,
        statement: 'raw_a = "9"',
        explanation:
          'Creates a `str` object `"9"` (text character, NOT the number 9) and binds `raw_a` to it. Nothing is printed yet.',
        keyInsight: 'Quotes make `"9"` a text string (`str`), so Python tracks characters, not numeric quantity.',
        updatedBinding: 'raw_a',
        variables: [{ name: 'raw_a', valueRepr: '"9"', typeName: 'str', updated: true }],
        stdoutSoFar: [],
        lens: {
          kind: 'literal',
          expr: '"9"',
          valueRepr: '"9"',
          typeName: 'str',
          note: 'Source literal "9" constructs a 1-character str object.',
        },
      },
      {
        lineNumber: 2,
        statement: 'raw_b = "81"',
        explanation:
          'Creates a 2-character `str` object `"81"` and binds `raw_b` to it.',
        keyInsight: 'Assigning variables stores values in memory silently — no stdout appears until `print()` runs.',
        updatedBinding: 'raw_b',
        variables: [
          { name: 'raw_a', valueRepr: '"9"', typeName: 'str' },
          { name: 'raw_b', valueRepr: '"81"', typeName: 'str', updated: true },
        ],
        stdoutSoFar: [],
        lens: {
          kind: 'literal',
          expr: '"81"',
          valueRepr: '"81"',
          typeName: 'str',
          note: 'Source literal "81" constructs a 2-character str: [\'8\', \'1\'].',
        },
      },
      {
        lineNumber: 3,
        statement: 'text_wins = (raw_a > raw_b)',
        explanation:
          'Compares `"9" > "81"` lexicographically from left to right. At index 0, `\'9\'` (Unicode 57) > `\'8\'` (Unicode 56), so Python immediately returns `True` without checking `\'1\'`!',
        keyInsight: 'String `>` compares character-by-character like dictionary order — never by numeric magnitude.',
        updatedBinding: 'text_wins',
        variables: [
          { name: 'raw_a', valueRepr: '"9"', typeName: 'str' },
          { name: 'raw_b', valueRepr: '"81"', typeName: 'str' },
          { name: 'text_wins', valueRepr: 'True', typeName: 'bool', updated: true },
        ],
        stdoutSoFar: [],
        lens: {
          kind: 'str_compare',
          leftStr: '9',
          rightStr: '81',
          operator: '>',
          compareIndex: 0,
          leftChar: '9',
          rightChar: '8',
          leftCodePoint: 57,
          rightCodePoint: 56,
          result: true,
          note: "Index 0 decides immediately: '9' (code point 57) > '8' (code point 56) -> True.",
        },
      },
      {
        lineNumber: 4,
        statement: 'num_a = int(raw_a)',
        explanation:
          'Calls `int("9")`, parsing the character `"9"` into an exact integer `9` (`int`) and binding `num_a`.',
        keyInsight: '`int()` converts numeric text into a real `int` so arithmetic and `>` use numerical order.',
        updatedBinding: 'num_a',
        variables: [
          { name: 'raw_a', valueRepr: '"9"', typeName: 'str' },
          { name: 'raw_b', valueRepr: '"81"', typeName: 'str' },
          { name: 'text_wins', valueRepr: 'True', typeName: 'bool' },
          { name: 'num_a', valueRepr: '9', typeName: 'int', updated: true },
        ],
        stdoutSoFar: [],
        lens: {
          kind: 'convert',
          fnName: 'int',
          rawRepr: '"9"',
          outputRepr: '9',
          outputType: 'int',
          note: 'Parses text "9" into integer object 9 (int).',
        },
      },
      {
        lineNumber: 5,
        statement: 'num_b = int(raw_b)',
        explanation:
          'Calls `int("81")`, parsing `"81"` into integer `81` (`int`) and binding `num_b`.',
        keyInsight: 'Original `raw_b` remains `"81"` (`str`); `int()` produces the exact integer `81`.',
        updatedBinding: 'num_b',
        variables: [
          { name: 'raw_a', valueRepr: '"9"', typeName: 'str' },
          { name: 'raw_b', valueRepr: '"81"', typeName: 'str' },
          { name: 'text_wins', valueRepr: 'True', typeName: 'bool' },
          { name: 'num_a', valueRepr: '9', typeName: 'int' },
          { name: 'num_b', valueRepr: '81', typeName: 'int', updated: true },
        ],
        stdoutSoFar: [],
        lens: {
          kind: 'convert',
          fnName: 'int',
          rawRepr: '"81"',
          outputRepr: '81',
          outputType: 'int',
          note: 'Parses text "81" into integer object 81 (int).',
        },
      },
      {
        lineNumber: 6,
        statement: 'num_wins = (num_a > num_b)',
        explanation:
          'Compares `9 > 81` numerically. Because 9 is smaller than 81, Python evaluates this to `False` (`bool`).',
        keyInsight: 'Once both operands are `int`, `>` compares true mathematical magnitude (`9 > 81` -> `False`).',
        updatedBinding: 'num_wins',
        variables: [
          { name: 'raw_a', valueRepr: '"9"', typeName: 'str' },
          { name: 'raw_b', valueRepr: '"81"', typeName: 'str' },
          { name: 'text_wins', valueRepr: 'True', typeName: 'bool' },
          { name: 'num_a', valueRepr: '9', typeName: 'int' },
          { name: 'num_b', valueRepr: '81', typeName: 'int' },
          { name: 'num_wins', valueRepr: 'False', typeName: 'bool', updated: true },
        ],
        stdoutSoFar: [],
        lens: {
          kind: 'num_compare',
          leftNum: 9,
          rightNum: 81,
          operator: '>',
          result: false,
          note: 'Numeric magnitude check: 9 is less than 81 -> False.',
        },
      },
      {
        lineNumber: 7,
        statement: 'print("As text:", text_wins)',
        explanation:
          'Writes `"As text: True"` to `stdout`. Variable bindings in memory remain unchanged.',
        keyInsight: '`print()` formats its arguments into text on `stdout` without mutating any variables.',
        updatedBinding: null,
        variables: [
          { name: 'raw_a', valueRepr: '"9"', typeName: 'str' },
          { name: 'raw_b', valueRepr: '"81"', typeName: 'str' },
          { name: 'text_wins', valueRepr: 'True', typeName: 'bool' },
          { name: 'num_a', valueRepr: '9', typeName: 'int' },
          { name: 'num_b', valueRepr: '81', typeName: 'int' },
          { name: 'num_wins', valueRepr: 'False', typeName: 'bool' },
        ],
        stdoutSoFar: ['As text: True'],
        lens: {
          kind: 'stdout',
          callExpr: 'print("As text:", text_wins)',
          printedLine: 'As text: True',
          note: 'Streams space-joined text representation to stdout.',
        },
      },
      {
        lineNumber: 8,
        statement: 'print("As numbers:", num_wins)',
        explanation:
          'Writes `"As numbers: False"` as the second line of `stdout` and finishes execution.',
        keyInsight: 'Two lines of output confirm why type matters before comparing benchmark scores.',
        updatedBinding: null,
        variables: [
          { name: 'raw_a', valueRepr: '"9"', typeName: 'str' },
          { name: 'raw_b', valueRepr: '"81"', typeName: 'str' },
          { name: 'text_wins', valueRepr: 'True', typeName: 'bool' },
          { name: 'num_a', valueRepr: '9', typeName: 'int' },
          { name: 'num_b', valueRepr: '81', typeName: 'int' },
          { name: 'num_wins', valueRepr: 'False', typeName: 'bool' },
        ],
        stdoutSoFar: ['As text: True', 'As numbers: False'],
        lens: {
          kind: 'stdout',
          callExpr: 'print("As numbers:", num_wins)',
          printedLine: 'As numbers: False',
          note: 'Appends second output line to stdout.',
        },
      },
    ],
  },
  {
    id: 'score_pipeline',
    label: 'Score Pipeline Trace',
    title: 'Program Execution: Score Normalization Pipeline',
    subtitle:
      'Trace top-to-bottom execution as padded score text is converted with `float()` and tested against `85.0`.',
    lines: [
      'raw_score = " 84.5 "',
      'cutoff = 85.0',
      'parsed = float(raw_score)',
      'passed = (parsed >= cutoff)',
      'print(parsed, passed)',
    ],
    steps: [
      {
        lineNumber: 1,
        statement: 'raw_score = " 84.5 "',
        explanation:
          'Binds `raw_score` to the `str` object `" 84.5 "` including its leading and trailing spaces.',
        keyInsight: 'Text arriving from CSV or logs often has padding whitespace.',
        updatedBinding: 'raw_score',
        variables: [{ name: 'raw_score', valueRepr: '" 84.5 "', typeName: 'str', updated: true }],
        stdoutSoFar: [],
        lens: {
          kind: 'literal',
          expr: '" 84.5 "',
          valueRepr: '" 84.5 "',
          typeName: 'str',
          note: 'Constructs a str with spaces before and after 84.5.',
        },
      },
      {
        lineNumber: 2,
        statement: 'cutoff = 85.0',
        explanation: 'Creates `float` `85.0` and binds `cutoff` to it.',
        keyInsight: 'A decimal point creates a `float` object even when the fractional digit is `.0`.',
        updatedBinding: 'cutoff',
        variables: [
          { name: 'raw_score', valueRepr: '" 84.5 "', typeName: 'str' },
          { name: 'cutoff', valueRepr: '85.0', typeName: 'float', updated: true },
        ],
        stdoutSoFar: [],
        lens: {
          kind: 'literal',
          expr: '85.0',
          valueRepr: '85.0',
          typeName: 'float',
          note: 'Constructs float 85.0.',
        },
      },
      {
        lineNumber: 3,
        statement: 'parsed = float(raw_score)',
        explanation:
          'Python\'s `float()` natively ignores surrounding whitespace around `" 84.5 "` and returns `84.5` (`float`).',
        keyInsight: '`float()` and `int()` trim leading/trailing spaces automatically — `.strip()` is not required for whitespace alone.',
        updatedBinding: 'parsed',
        variables: [
          { name: 'raw_score', valueRepr: '" 84.5 "', typeName: 'str' },
          { name: 'cutoff', valueRepr: '85.0', typeName: 'float' },
          { name: 'parsed', valueRepr: '84.5', typeName: 'float', updated: true },
        ],
        stdoutSoFar: [],
        lens: {
          kind: 'convert',
          fnName: 'float',
          rawRepr: '" 84.5 "',
          trimmedRepr: '"84.5"',
          outputRepr: '84.5',
          outputType: 'float',
          note: 'Native whitespace trim: " 84.5 " -> "84.5" -> 84.5 (float).',
        },
      },
      {
        lineNumber: 4,
        statement: 'passed = (parsed >= cutoff)',
        explanation: 'Evaluates `84.5 >= 85.0` numerically and binds `passed` to `False` (`bool`).',
        keyInsight: 'Comparison expressions produce `bool` values (`True` or `False`) that can be bound to names.',
        updatedBinding: 'passed',
        variables: [
          { name: 'raw_score', valueRepr: '" 84.5 "', typeName: 'str' },
          { name: 'cutoff', valueRepr: '85.0', typeName: 'float' },
          { name: 'parsed', valueRepr: '84.5', typeName: 'float' },
          { name: 'passed', valueRepr: 'False', typeName: 'bool', updated: true },
        ],
        stdoutSoFar: [],
        lens: {
          kind: 'num_compare',
          leftNum: 84.5,
          rightNum: 85.0,
          operator: '>=',
          result: false,
          note: 'Numeric check: 84.5 >= 85.0 -> False.',
        },
      },
      {
        lineNumber: 5,
        statement: 'print(parsed, passed)',
        explanation: 'Emits `84.5 False` to `stdout` and ends the script cleanly.',
        keyInsight: 'Code executes strictly top-to-bottom; only `print()` writes to `stdout`.',
        updatedBinding: null,
        variables: [
          { name: 'raw_score', valueRepr: '" 84.5 "', typeName: 'str' },
          { name: 'cutoff', valueRepr: '85.0', typeName: 'float' },
          { name: 'parsed', valueRepr: '84.5', typeName: 'float' },
          { name: 'passed', valueRepr: 'False', typeName: 'bool' },
        ],
        stdoutSoFar: ['84.5 False'],
        lens: {
          kind: 'stdout',
          callExpr: 'print(parsed, passed)',
          printedLine: '84.5 False',
          note: 'Formats 84.5 and False into stdout.',
        },
      },
    ],
  },
  {
    id: 'traceback_stop',
    label: 'Traceback Halt',
    title: 'Program Execution: How a Traceback Stops Execution',
    subtitle:
      'See how Python stops immediately at the failing line and never reaches subsequent `print(...)` calls.',
    lines: [
      'label = "N/A"',
      'score = int(label)',
      'print("Score:", score)',
    ],
    steps: [
      {
        lineNumber: 1,
        statement: 'label = "N/A"',
        explanation: 'Binds `label` to the `str` object `"N/A"`.',
        keyInsight: 'No error occurs yet because `"N/A"` is a completely valid `str`.',
        updatedBinding: 'label',
        variables: [{ name: 'label', valueRepr: '"N/A"', typeName: 'str', updated: true }],
        stdoutSoFar: [],
        lens: {
          kind: 'literal',
          expr: '"N/A"',
          valueRepr: '"N/A"',
          typeName: 'str',
          note: 'Valid str literal "N/A".',
        },
      },
      {
        lineNumber: 2,
        statement: 'score = int(label)',
        explanation:
          'Python tries to parse `"N/A"` as a base-10 integer, encounters `\'N\'`, raises `ValueError`, and halts BEFORE binding `score`. Line 3 never runs.',
        keyInsight: 'Read tracebacks bottom-up: the bottom line names `ValueError` and the failing value `\'N/A\'`.',
        updatedBinding: null,
        variables: [{ name: 'label', valueRepr: '"N/A"', typeName: 'str' }],
        stdoutSoFar: [],
        isHalted: true,
        lens: {
          kind: 'error',
          errorName: 'ValueError',
          errorMessage: "invalid literal for int() with base 10: 'N/A'",
          failingChar: 'N',
          note: "Execution halts on Line 2 before `score` is ever created; Line 3 never executes.",
        },
      },
    ],
  },
];

function resolveInitialScenarioId(defaultScenarioId?: string): string {
  if (!defaultScenarioId) return EXEC_SCENARIOS[0].id;
  const match = EXEC_SCENARIOS.find((s) => s.id === defaultScenarioId);
  return match ? match.id : EXEC_SCENARIOS[0].id;
}

function renderLensPanel(lens: EvaluationLens) {
  switch (lens.kind) {
    case 'literal':
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <code className="mono" style={{ fontSize: '0.84rem' }}>{lens.expr}</code>
            <span aria-hidden="true" className="mono" style={{ color: 'var(--text-muted)' }}>→</span>
            <TypedValueToken valueRepr={lens.valueRepr} typeName={lens.typeName} size="sm" highlight />
          </div>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{lens.note}</p>
        </div>
      );

    case 'str_compare':
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 'var(--space-3)',
            }}
          >
            {/* Left string characters */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                raw_a:
              </span>
              {Array.from(lens.leftStr).map((ch, idx) => (
                <span
                  key={idx}
                  className="mono"
                  style={{
                    display: 'inline-flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    padding: '0.25rem 0.45rem',
                    borderRadius: 'var(--radius-sm)',
                    border:
                      idx === lens.compareIndex
                        ? '2px solid var(--accent-primary)'
                        : '1px solid var(--border-subtle)',
                    backgroundColor:
                      idx === lens.compareIndex ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                  }}
                >
                  <span>&apos;{ch}&apos;</span>
                  <span style={{ fontSize: '0.66rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                    #{idx === lens.compareIndex ? lens.leftCodePoint : ch.charCodeAt(0)}
                  </span>
                </span>
              ))}
            </div>

            <span className="mono" style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>
              {lens.operator}
            </span>

            {/* Right string characters */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
              <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                raw_b:
              </span>
              {Array.from(lens.rightStr).map((ch, idx) => (
                <span
                  key={idx}
                  className="mono"
                  style={{
                    display: 'inline-flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    padding: '0.25rem 0.45rem',
                    borderRadius: 'var(--radius-sm)',
                    border:
                      idx === lens.compareIndex
                        ? '2px solid var(--accent-primary)'
                        : '1px solid var(--border-subtle)',
                    backgroundColor:
                      idx === lens.compareIndex ? 'var(--accent-soft)' : 'var(--bg-recessed)',
                    color: idx > lens.compareIndex ? 'var(--text-muted)' : 'var(--text-primary)',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                  }}
                >
                  <span>&apos;{ch}&apos;</span>
                  <span style={{ fontSize: '0.66rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                    #{idx === lens.compareIndex ? lens.rightCodePoint : ch.charCodeAt(0)}
                  </span>
                </span>
              ))}
            </div>

            <span aria-hidden="true" className="mono" style={{ color: 'var(--text-muted)' }}>→</span>
            <TypedValueToken
              valueRepr={lens.result ? 'True' : 'False'}
              typeName="bool"
              size="sm"
              highlight
            />
          </div>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{lens.note}</p>
        </div>
      );

    case 'num_compare':
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)' }}>
            <TypedValueToken valueRepr={String(lens.leftNum)} typeName={Number.isInteger(lens.leftNum) ? 'int' : 'float'} size="sm" />
            <span className="mono" style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>
              {lens.operator}
            </span>
            <TypedValueToken valueRepr={String(lens.rightNum)} typeName={Number.isInteger(lens.rightNum) ? 'int' : 'float'} size="sm" />
            <span aria-hidden="true" className="mono" style={{ color: 'var(--text-muted)' }}>→</span>
            <TypedValueToken
              valueRepr={lens.result ? 'True' : 'False'}
              typeName="bool"
              size="sm"
              highlight
            />
          </div>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{lens.note}</p>
        </div>
      );

    case 'convert':
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)' }}>
            <TypedValueToken valueRepr={lens.rawRepr} typeName="str" size="sm" />
            <span className="badge mono">{lens.fnName}()</span>
            {lens.trimmedRepr && (
              <>
                <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  trim → <code>{lens.trimmedRepr}</code>
                </span>
              </>
            )}
            <span aria-hidden="true" className="mono" style={{ color: 'var(--text-muted)' }}>→</span>
            <TypedValueToken
              valueRepr={lens.outputRepr}
              typeName={lens.outputType}
              size="sm"
              highlight
            />
          </div>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{lens.note}</p>
        </div>
      );

    case 'stdout':
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)' }}>
            <code className="mono" style={{ fontSize: '0.82rem' }}>{lens.callExpr}</code>
            <span aria-hidden="true" className="mono" style={{ color: 'var(--text-muted)' }}>→</span>
            <span className="badge badge-pass mono">stdout: {lens.printedLine}</span>
          </div>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{lens.note}</p>
        </div>
      );

    case 'error':
      return (
        <div
          className="callout callout-fail"
          style={{ padding: 'var(--space-3)' }}
          role="status"
        >
          <div
            className="callout-title"
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <AlertTriangle size={14} aria-hidden="true" />
            <span>Execution Halted: {lens.errorName}</span>
          </div>
          <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--fail)', marginBottom: '0.25rem' }}>
            {lens.errorName}: {lens.errorMessage}
          </div>
          <p style={{ margin: 0, fontSize: '0.82rem' }}>{lens.note}</p>
        </div>
      );
  }
}

/**
 * Illustration C — Program Execution Visualizer.
 * Step-by-step execution trace with Expression Evaluation Lens,
 * live TypedValueToken variable state, progressive stdout strip,
 * and Pyodide verification.
 */
export function ProgramExecutionVisualizer({
  defaultScenarioId,
}: ProgramExecutionVisualizerProps) {
  const baseId = useId();
  const reducedMotion = usePrefersReducedMotion();
  const [scenarioId, setScenarioId] = useState<string>(() =>
    resolveInitialScenarioId(defaultScenarioId),
  );
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);

  const [pyResult, setPyResult] = useState<PythonExecutionResult | null>(null);
  const [pyBusy, setPyBusy] = useState(false);
  const isBusyRef = useRef(false);
  const runTokenRef = useRef(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const scenario = EXEC_SCENARIOS.find((s) => s.id === scenarioId) ?? EXEC_SCENARIOS[0];
  const safeIdx = Math.min(stepIdx, scenario.steps.length - 1);
  const activeStep = scenario.steps[safeIdx];

  useEffect(() => {
    if (!playing) return;
    const delayMs = reducedMotion ? 1600 : 1250;
    const timer = window.setInterval(() => {
      setStepIdx((prev) => {
        if (prev + 1 >= scenario.steps.length) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, delayMs);
    return () => window.clearInterval(timer);
  }, [playing, scenario.steps.length, reducedMotion]);

  const selectScenario = (id: string) => {
    setScenarioId(id);
    setStepIdx(0);
    setPlaying(false);
    setPyResult(null);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % EXEC_SCENARIOS.length;
    else if (e.key === 'ArrowLeft')
      nextIdx = (idx - 1 + EXEC_SCENARIOS.length) % EXEC_SCENARIOS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = EXEC_SCENARIOS.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      selectScenario(EXEC_SCENARIOS[nextIdx].id);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  const handleLineKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === 'ArrowDown' && idx + 1 < scenario.steps.length) {
      e.preventDefault();
      setPlaying(false);
      setStepIdx(idx + 1);
      lineRefs.current[idx + 1]?.focus();
    } else if (e.key === 'ArrowUp' && idx > 0) {
      e.preventDefault();
      setPlaying(false);
      setStepIdx(idx - 1);
      lineRefs.current[idx - 1]?.focus();
    }
  };

  const handleVerifyInPython = async () => {
    if (isBusyRef.current) return;
    const token = ++runTokenRef.current;
    isBusyRef.current = true;
    setPyBusy(true);
    try {
      const res = await sharedPythonRuntime.runCode(scenario.lines.join('\n'), {
        timeoutMs: 5000,
        maxOutputChars: 8192,
      });
      if (runTokenRef.current !== token) return;
      setPyResult(res);
    } finally {
      if (runTokenRef.current === token) {
        isBusyRef.current = false;
        setPyBusy(false);
      }
    }
  };

  const handleStopPython = () => {
    sharedPythonRuntime.stop();
    isBusyRef.current = false;
    setPyBusy(false);
  };

  const tabBar = (
    <div
      style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}
      role="tablist"
      aria-label="Program execution trace scenarios"
    >
      {EXEC_SCENARIOS.map((sc, idx) => {
        const selected = sc.id === scenario.id;
        return (
          <button
            key={sc.id}
            ref={(el) => {
              tabRefs.current[idx] = el;
            }}
            id={`${baseId}-tab-${sc.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${baseId}-panel-${sc.id}`}
            tabIndex={selected ? 0 : -1}
            className={`btn btn-sm ${selected ? 'btn-primary' : ''}`}
            onClick={() => selectScenario(sc.id)}
            onKeyDown={(e) => handleTabKeyDown(e, idx)}
          >
            {sc.label}
          </button>
        );
      })}
    </div>
  );

  const accessibleTraceTable = useMemo(
    () => (
      <div
        className="data-table-wrap"
        tabIndex={0}
        role="region"
        aria-label="Program execution trace log table"
      >
        <table
          className="data-table"
          aria-label="Accessible textual execution trace log"
        >
          <thead>
            <tr>
              <th>Step</th>
              <th>Line</th>
              <th>Instruction</th>
              <th>Updated Binding</th>
              <th>Stdout So Far</th>
            </tr>
          </thead>
          <tbody>
            {scenario.steps.map((s, idx) => {
              const isCurrent = idx === safeIdx;
              return (
                <tr
                  key={`${s.lineNumber}-${idx}`}
                  style={isCurrent ? { backgroundColor: 'var(--accent-soft)' } : undefined}
                >
                  <td className="mono">
                    {idx + 1}
                    {isCurrent ? ' (current)' : ''}
                  </td>
                  <td className="mono">L{s.lineNumber}</td>
                  <td>
                    <code>{s.statement}</code>
                  </td>
                  <td>
                    {s.updatedBinding ? (
                      <code>{s.updatedBinding}</code>
                    ) : s.isHalted ? (
                      <span className="badge badge-fail">Halted</span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>—</span>
                    )}
                  </td>
                  <td className="mono">
                    {s.stdoutSoFar.length > 0 ? s.stdoutSoFar.join(' | ') : '(none)'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    ),
    [scenario.steps, safeIdx],
  );

  return (
    <VisualCanvasFrame
      testId="program-execution-visualizer"
      title={scenario.title}
      subtitle={scenario.subtitle}
      simulationLabel="Conceptual Execution Simulation (matches Python 3.13)"
      stepIndex={safeIdx}
      totalSteps={scenario.steps.length}
      stepCounterTestId="program-execution-step-counter"
      isPlaying={playing}
      canBack={safeIdx > 0}
      canNext={safeIdx < scenario.steps.length - 1}
      onBack={() => {
        setPlaying(false);
        setStepIdx((i) => Math.max(0, i - 1));
      }}
      onTogglePlay={() => {
        if (safeIdx >= scenario.steps.length - 1) {
          setStepIdx(0);
          setPlaying(true);
        } else {
          setPlaying((p) => !p);
        }
      }}
      onNext={() => {
        setPlaying(false);
        setStepIdx((i) => Math.min(scenario.steps.length - 1, i + 1));
      }}
      onReplay={() => {
        setStepIdx(0);
        setPlaying(true);
      }}
      onReset={() => {
        setPlaying(false);
        setStepIdx(0);
        setPyResult(null);
      }}
      onSelectStep={(idx) => {
        setPlaying(false);
        setStepIdx(idx);
      }}
      resetAriaLabel="Reset execution trace to line 1"
      toolbarExtra={tabBar}
      accessibleTable={accessibleTraceTable}
      accessibleTableSummary="Accessible Textual Execution Log (All Steps)"
      accessibleTableDefaultOpen={false}
    >
      <style>{`
        .axiom-exec-stage {
          container-type: inline-size;
        }
        .axiom-exec-grid {
          display: grid;
          grid-template-columns: minmax(220px, 0.85fr) minmax(0, 1.45fr);
          gap: var(--space-3);
          align-items: start;
        }
        @container (max-width: 680px) {
          .axiom-exec-grid {
            grid-template-columns: minmax(0, 1fr);
          }
        }
        @media (max-width: 720px) {
          .axiom-exec-grid {
            grid-template-columns: minmax(0, 1fr);
          }
        }
      `}</style>

      <div
        className="axiom-exec-stage"
        role="tabpanel"
        id={`${baseId}-panel-${scenario.id}`}
        aria-labelledby={`${baseId}-tab-${scenario.id}`}
        style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
      >
        {/* Linked 2-Column Stage: Left Code Pointer -> Right Evaluation + Changed Variable + Stdout */}
        <div className="axiom-exec-grid">
          {/* Left Column: Source Code Pointer + Explanation */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            <div className="panel-recessed" style={{ padding: 'var(--space-3)' }}>
              <div className="telemetry-label" style={{ marginBottom: 'var(--space-2)' }}>
                1. Instruction Pointer
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                {scenario.lines.map((lineText, idx) => {
                  const lineNum = idx + 1;
                  const matchingStepIdx = scenario.steps.findIndex(
                    (s) => s.lineNumber === lineNum,
                  );
                  const isActive = activeStep.lineNumber === lineNum;
                  const isDone =
                    matchingStepIdx !== -1 && matchingStepIdx < safeIdx;
                  const isUnreached = matchingStepIdx === -1;

                  return (
                    <button
                      key={lineNum}
                      ref={(el) => {
                        lineRefs.current[matchingStepIdx] = el;
                      }}
                      type="button"
                      className={`trace-code-line ${isActive ? 'active' : ''}`}
                      disabled={isUnreached}
                      onClick={() => {
                        if (matchingStepIdx !== -1) {
                          setPlaying(false);
                          setStepIdx(matchingStepIdx);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (matchingStepIdx !== -1) handleLineKeyDown(e, matchingStepIdx);
                      }}
                      aria-current={isActive ? 'step' : undefined}
                      style={{
                        opacity: isUnreached ? 0.45 : 1,
                        cursor: isUnreached ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <span
                        style={{
                          color: isActive
                            ? activeStep.isHalted
                              ? 'var(--fail)'
                              : 'var(--text-primary)'
                            : isDone
                              ? 'var(--pass)'
                              : 'var(--text-muted)',
                          fontWeight: isActive ? 700 : 500,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.2rem',
                        }}
                      >
                        {isActive ? '▶' : isDone ? <Check size={11} aria-hidden="true" /> : '·'}{' '}
                        {lineNum}
                      </span>
                      <code style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                        {lineText}
                      </code>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              className={`callout ${activeStep.isHalted ? 'callout-fail' : 'callout-note'}`}
              style={{ padding: 'var(--space-3)' }}
              aria-live="polite"
            >
              <div className="callout-title">
                Line {activeStep.lineNumber}: {activeStep.statement}
              </div>
              <p style={{ margin: '0 0 0.4rem', fontSize: '0.86rem' }}>
                <InlineCodeText text={activeStep.explanation} />
              </p>
              <div
                style={{
                  fontSize: '0.79rem',
                  color: 'var(--text-secondary)',
                  paddingTop: '0.3rem',
                  borderTop: '1px solid var(--border-subtle)',
                }}
              >
                <strong>Key Insight:</strong> <InlineCodeText text={activeStep.keyInsight} />
              </div>
            </div>
          </div>

          {/* Right Column: Enlarged Expression Evaluation + Changed-Only Variable State + Stdout */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            {/* 2. Expression Evaluation Lens */}
            <div
              className="panel-recessed"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1.5px solid var(--border-strong)',
                padding: 'var(--space-4)',
              }}
              aria-live="polite"
            >
              <div className="telemetry-label" style={{ marginBottom: 'var(--space-2)' }}>
                2. Expression Evaluation Lens
              </div>
              {renderLensPanel(activeStep.lens)}
            </div>

            {/* 3. Changed-Only Variable State */}
            <div
              className="panel-recessed"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                padding: 'var(--space-3)',
              }}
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
                <span className="telemetry-label">3. Variable State</span>
                {activeStep.updatedBinding ? (
                  <span className="badge badge-accent mono">
                    Updated Binding: {activeStep.updatedBinding}
                  </span>
                ) : (
                  <span className="badge mono">
                    {activeStep.isHalted ? 'No new binding (Halted)' : 'Bindings Unchanged'}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                {activeStep.variables.map((v) => {
                  const isUpdated = Boolean(v.updated);
                  const shouldSubdue = activeStep.updatedBinding !== null && !isUpdated;
                  return (
                    <div
                      key={v.name}
                      data-var-name={v.name}
                      data-changed={isUpdated ? 'true' : 'false'}
                      className={isUpdated ? 'axiom-token-arrive' : undefined}
                      style={{
                        filter: shouldSubdue ? 'saturate(0.45)' : 'none',
                        transform: isUpdated ? 'translateY(-1px)' : 'none',
                        transition: reducedMotion ? 'none' : 'transform 180ms ease, filter 180ms ease',
                      }}
                    >
                      <TypedValueToken
                        label={v.name}
                        valueRepr={v.valueRepr}
                        typeName={v.typeName}
                        highlight={isUpdated}
                        badgeText={isUpdated ? 'updated' : undefined}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 4. Progressive Program Output (stdout) */}
            <div className="panel-recessed" style={{ padding: 'var(--space-3)' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 'var(--space-2)',
                }}
              >
                <span
                  className="telemetry-label"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                >
                  <Terminal size={13} aria-hidden="true" />
                  <span>4. Program Output (stdout)</span>
                </span>
                <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  {activeStep.stdoutSoFar.length} line{activeStep.stdoutSoFar.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="console-pane" aria-live="polite">
                {activeStep.stdoutSoFar.length > 0 ? (
                  activeStep.stdoutSoFar.map((line, i) => {
                    const isNewLine =
                      activeStep.lens.kind === 'stdout' &&
                      i === activeStep.stdoutSoFar.length - 1;
                    return (
                      <div
                        key={i}
                        data-stdout-new={isNewLine ? 'true' : 'false'}
                        style={
                          isNewLine
                            ? {
                                paddingLeft: '0.45rem',
                                borderLeft: '3px solid var(--pass)',
                                backgroundColor: 'var(--pass-soft)',
                                borderRadius: '2px',
                                fontWeight: 600,
                              }
                            : { color: 'var(--text-muted)' }
                        }
                      >
                        {line}
                      </div>
                    );
                  })
                ) : (
                  <span style={{ color: 'var(--text-muted)' }}>
                    {activeStep.isHalted
                      ? '(No stdout produced — traceback halted execution before print().)'
                      : '(No stdout yet — values sit in variables until print(...) runs.)'}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Verify in Real Python (Pyodide) */}
        <div
          className="panel-recessed"
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 'var(--space-2)',
            }}
          >
            <span
              className="mono"
              style={{
                fontSize: '0.78rem',
                color: 'var(--text-muted)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <Terminal size={13} aria-hidden="true" />
              Real Browser Python 3.13 Verification (Pyodide)
            </span>

            <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={handleVerifyInPython}
                disabled={pyBusy}
              >
                <Play size={13} aria-hidden="true" />
                <span>{pyBusy ? 'Running Python...' : 'Verify in Real Python'}</span>
              </button>
              {pyBusy && (
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={handleStopPython}
                >
                  <Square size={12} aria-hidden="true" />
                  <span>Stop</span>
                </button>
              )}
            </div>
          </div>

          {pyResult && (
            <div className="console-pane" aria-live="polite">
              <div
                style={{
                  fontSize: '0.74rem',
                  color: 'var(--text-muted)',
                  marginBottom: '0.25rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <CheckCircle2 size={12} aria-hidden="true" />
                <span>
                  Pyodide status: {pyResult.status} · {pyResult.durationMs} ms
                </span>
              </div>
              {pyResult.stdout && <div>{pyResult.stdout}</div>}
              {pyResult.stderr && <div style={{ color: 'var(--fail)' }}>{pyResult.stderr}</div>}
            </div>
          )}
        </div>
      </div>
    </VisualCanvasFrame>
  );
}

export default ProgramExecutionVisualizer;
