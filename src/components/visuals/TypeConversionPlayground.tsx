import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  Play,
  RotateCw,
  Square,
  Terminal,
  XCircle,
} from 'lucide-react';
import { sharedPythonRuntime } from '@/features/python/pythonRuntime';
import type { PythonExecutionResult } from '@/features/python/types';
import { InlineCodeText } from '@/components/common/InlineCodeText';
import {
  VisualCanvasFrame,
  usePrefersReducedMotion,
} from './primitives/VisualCanvasFrame';
import { TypedValueToken, type PyValueTypeName } from './primitives/TypedValueToken';

export interface TypeConversionPlaygroundProps {
  defaultScenarioId?: string;
}

type PyValue =
  | { kind: 'int'; value: number; bigVal?: bigint; repr: string }
  | { kind: 'float'; value: number; repr: string }
  | { kind: 'str'; value: string; repr: string }
  | { kind: 'bool'; value: boolean; repr: string }
  | { kind: 'NoneType'; value: null; repr: string };

type OperationId =
  | 'type'
  | 'int'
  | 'float'
  | 'str'
  | 'bool'
  | 'eq_85'
  | 'eq_85_float'
  | 'compare_9_81';

interface OperationMeta {
  id: OperationId;
  label: string;
  exprTemplate: (rawLiteral: string) => string;
}

interface InterpretationCue {
  title: string;
  rule: string;
  trimmedText?: string;
  failingChar?: string;
  failingIndex?: number;
  highlightChars?: string[];
}

interface EvaluationOutcome {
  ok: boolean;
  resultRepr: string;
  resultType: string;
  resultTokenType?: PyValueTypeName;
  errorName?: string;
  errorDetail?: string;
  errorRule?: string;
  why: string;
  cue: InterpretationCue;
  choices: Array<{ id: string; label: string; isCorrect: boolean }>;
  pythonVerifyCode: string;
}

const CURATED_INPUTS: Array<{ literal: string; tag: PyValueTypeName }> = [
  { literal: '"85"', tag: 'str' },
  { literal: '" 84.5 "', tag: 'str' },
  { literal: '" -12 "', tag: 'str' },
  { literal: '"+42"', tag: 'str' },
  { literal: '"88%"', tag: 'str' },
  { literal: '"N/A"', tag: 'str' },
  { literal: '"True"', tag: 'str' },
  { literal: '"False"', tag: 'str' },
  { literal: '85', tag: 'int' },
  { literal: '85.0', tag: 'float' },
  { literal: 'True', tag: 'bool' },
  { literal: 'None', tag: 'NoneType' },
];

export interface ConceptualCharToken {
  index: number;
  char: string;
  displayChar: string;
  role: 'whitespace' | 'sign' | 'digit' | 'decimal' | 'exponent' | 'underscore' | 'keyword' | 'invalid';
  status: 'trimmed' | 'valid' | 'error' | 'skipped';
  note: string;
}

/**
 * Conceptual character-by-character breakdown illustrating Python 3.13 string-to-number rules.
 * Explicitly conceptual: helps learners see why signs/outer spaces pass and why `'%'` or `'.'` in `int()` fails.
 */
export function analyzeConversionChars(
  text: string,
  mode: 'int' | 'float',
): {
  tokens: ConceptualCharToken[];
  firstErrorIndex: number | null;
  firstErrorReason: string | null;
} {
  const chars = Array.from(text);
  const tokens: ConceptualCharToken[] = [];
  let leadCount = 0;
  while (leadCount < chars.length && /\s/.test(chars[leadCount])) leadCount += 1;
  let trailStart = chars.length;
  while (trailStart > leadCount && /\s/.test(chars[trailStart - 1])) trailStart -= 1;

  const trimmed = chars.slice(leadCount, trailStart).join('');
  const trimmedLower = trimmed.toLowerCase();
  const isSpecialFloat =
    mode === 'float' &&
    ['nan', '+nan', '-nan', 'inf', '+inf', '-inf', 'infinity', '+infinity', '-infinity'].includes(
      trimmedLower,
    );

  let seenDot = false;
  let seenExp = false;
  let firstErrorIndex: number | null = null;
  let firstErrorReason: string | null = null;

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const displayChar = ch === ' ' ? '␣' : ch === '\t' ? '\\t' : ch === '\n' ? '\\n' : ch;

    if (i < leadCount || i >= trailStart) {
      tokens.push({
        index: i,
        char: ch,
        displayChar,
        role: 'whitespace',
        status: firstErrorIndex !== null && i >= trailStart ? 'skipped' : 'trimmed',
        note: 'outer whitespace trimmed',
      });
      continue;
    }

    if (firstErrorIndex !== null) {
      tokens.push({
        index: i,
        char: ch,
        displayChar,
        role: 'invalid',
        status: 'skipped',
        note: 'unreached after abort',
      });
      continue;
    }

    const rel = i - leadCount;
    const bodyLen = trailStart - leadCount;

    if (isSpecialFloat) {
      if ((ch === '+' || ch === '-') && rel === 0) {
        tokens.push({
          index: i,
          char: ch,
          displayChar,
          role: 'sign',
          status: 'valid',
          note: 'sign',
        });
      } else {
        tokens.push({
          index: i,
          char: ch,
          displayChar,
          role: 'keyword',
          status: 'valid',
          note: 'IEEE-754 token',
        });
      }
      continue;
    }

    if ((ch === '+' || ch === '-') && rel === 0) {
      if (bodyLen === 1) {
        firstErrorIndex = i;
        firstErrorReason = `Sign '${ch}' has no digits after it.`;
        tokens.push({
          index: i,
          char: ch,
          displayChar,
          role: 'sign',
          status: 'error',
          note: 'missing digits',
        });
      } else {
        tokens.push({
          index: i,
          char: ch,
          displayChar,
          role: 'sign',
          status: 'valid',
          note: 'leading sign',
        });
      }
      continue;
    }

    if (/[0-9]/.test(ch)) {
      tokens.push({
        index: i,
        char: ch,
        displayChar,
        role: 'digit',
        status: 'valid',
        note: 'digit',
      });
      continue;
    }

    if (ch === '_') {
      const prev = rel > 0 ? chars[i - 1] : '';
      const next = i + 1 < trailStart ? chars[i + 1] : '';
      if (/[0-9]/.test(prev) && /[0-9]/.test(next)) {
        tokens.push({
          index: i,
          char: ch,
          displayChar,
          role: 'underscore',
          status: 'valid',
          note: 'digit separator',
        });
      } else {
        firstErrorIndex = i;
        firstErrorReason = "Underscore '_' is only allowed between digits.";
        tokens.push({
          index: i,
          char: ch,
          displayChar,
          role: 'invalid',
          status: 'error',
          note: 'bad separator',
        });
      }
      continue;
    }

    if (mode === 'float' && ch === '.' && !seenDot && !seenExp) {
      const prevDigit = rel > 0 && /[0-9]/.test(chars[i - 1]);
      const nextDigit = i + 1 < trailStart && /[0-9]/.test(chars[i + 1]);
      if (prevDigit || nextDigit) {
        seenDot = true;
        tokens.push({
          index: i,
          char: ch,
          displayChar,
          role: 'decimal',
          status: 'valid',
          note: 'decimal point',
        });
        continue;
      }
    }

    if (mode === 'float' && (ch === 'e' || ch === 'E') && !seenExp && rel > 0) {
      const hasMantissaDigit = /[0-9]/.test(trimmed.slice(0, rel));
      const rest = trimmed.slice(rel + 1);
      if (hasMantissaDigit && /^[+-]?\d/.test(rest)) {
        seenExp = true;
        tokens.push({
          index: i,
          char: ch,
          displayChar,
          role: 'exponent',
          status: 'valid',
          note: 'exponent',
        });
        continue;
      }
    }

    if (mode === 'float' && (ch === '+' || ch === '-') && rel > 0 && (chars[i - 1] === 'e' || chars[i - 1] === 'E')) {
      const nextIsDigit = i + 1 < trailStart && /[0-9]/.test(chars[i + 1]);
      if (nextIsDigit) {
        tokens.push({
          index: i,
          char: ch,
          displayChar,
          role: 'sign',
          status: 'valid',
          note: 'exp sign',
        });
        continue;
      }
    }

    firstErrorIndex = i;
    if (mode === 'int' && ch === '.') {
      firstErrorReason = "'.' is not valid in int() — use float() for decimals.";
    } else if (/\s/.test(ch)) {
      firstErrorReason = 'Internal whitespace between characters is not allowed.';
    } else {
      firstErrorReason = `Incompatible character '${ch}' cannot be parsed by ${mode}().`;
    }
    tokens.push({
      index: i,
      char: ch,
      displayChar,
      role: 'invalid',
      status: 'error',
      note: 'incompatible',
    });
  }

  return { tokens, firstErrorIndex, firstErrorReason };
}

const OPERATIONS: OperationMeta[] = [
  { id: 'type', label: 'type(x)', exprTemplate: (lit) => `type(${lit}).__name__` },
  { id: 'int', label: 'int(x)', exprTemplate: (lit) => `int(${lit})` },
  { id: 'float', label: 'float(x)', exprTemplate: (lit) => `float(${lit})` },
  { id: 'str', label: 'str(x)', exprTemplate: (lit) => `str(${lit})` },
  { id: 'bool', label: 'bool(x)', exprTemplate: (lit) => `bool(${lit})` },
  { id: 'eq_85', label: 'x == 85', exprTemplate: (lit) => `(${lit}) == 85` },
  { id: 'eq_85_float', label: 'x == 85.0', exprTemplate: (lit) => `(${lit}) == 85.0` },
  {
    id: 'compare_9_81',
    label: '"9" > "81" vs 9 > 81',
    exprTemplate: () => '("9" > "81", 9 > 81)',
  },
];

function formatPyFloat(n: number): string {
  if (Number.isNaN(n)) return 'nan';
  if (!Number.isFinite(n)) return n > 0 ? 'inf' : '-inf';
  if (Object.is(n, -0)) return '-0.0';
  const abs = Math.abs(n);
  if (abs >= 1e16 || (n !== 0 && abs < 1e-4)) {
    return n.toExponential().replace(/e([+-])(\d)$/, 'e$10$2');
  }
  const s = String(n);
  if (!s.includes('.') && !s.includes('e') && !s.includes('E')) return `${s}.0`;
  return s;
}

function formatPyStrRepr(s: string): string {
  const escapedCommon = s
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
  if (s.includes("'") && !s.includes('"')) {
    return `"${escapedCommon}"`;
  }
  return `'${escapedCommon.replace(/'/g, "\\'")}'`;
}

function findFirstInvalidChar(text: string, allowDecimal: boolean): { char: string; index: number } | null {
  const trimmed = text.trim();
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (/[0-9_]/.test(ch)) continue;
    if ((ch === '+' || ch === '-') && i === 0) continue;
    if (allowDecimal && ch === '.') continue;
    return { char: ch, index: i };
  }
  return null;
}

/**
 * Pure deterministic Python 3.13 literal parser — zero JS eval().
 */
export function parsePythonLiteral(rawInput: string): { value: PyValue } | { error: string } {
  const s = rawInput.trim();
  if (!s) {
    return { error: 'Enter a single Python literal such as "85", 85, 85.0, True, or None.' };
  }

  if (s === 'True') return { value: { kind: 'bool', value: true, repr: 'True' } };
  if (s === 'False') return { value: { kind: 'bool', value: false, repr: 'False' } };
  if (s === 'None') return { value: { kind: 'NoneType', value: null, repr: 'None' } };

  if (
    (s.startsWith('"') && s.endsWith('"') && s.length >= 2) ||
    (s.startsWith("'") && s.endsWith("'") && s.length >= 2)
  ) {
    const quote = s[0];
    const body = s.slice(1, -1);
    let parsed = '';
    for (let i = 0; i < body.length; i += 1) {
      const ch = body[i];
      if (ch === '\\' && i + 1 < body.length) {
        const next = body[i + 1];
        if (next === 'n') parsed += '\n';
        else if (next === 'r') parsed += '\r';
        else if (next === 't') parsed += '\t';
        else if (next === '\\') parsed += '\\';
        else if (next === quote || next === '"' || next === "'") parsed += next;
        else if (/^[xuUN0-7]$/.test(next)) {
          return {
            error: `Escape sequence "\\${next}" is outside this conceptual simulator's scope — use Run in Pyodide to evaluate it in real CPython 3.13.`,
          };
        } else {
          parsed += ch + next;
        }
        i += 1;
      } else if (ch === quote) {
        return { error: 'Unescaped quote inside string literal.' };
      } else {
        parsed += ch;
      }
    }
    return { value: { kind: 'str', value: parsed, repr: formatPyStrRepr(parsed) } };
  }

  if (/^[+-]?(0(?:_?0)*|[1-9](?:_?[0-9])*)$/.test(s)) {
    const clean = s.replace(/_/g, '');
    try {
      const bigVal = BigInt(clean);
      const num = Number(bigVal);
      return {
        value: {
          kind: 'int',
          value: Object.is(num, -0) ? 0 : num,
          bigVal,
          repr: bigVal.toString(),
        },
      };
    } catch {
      return { error: 'Invalid integer literal.' };
    }
  }

  // Explicitly reject non-ASCII Unicode digits in the conceptual simulator rather than silently failing
  if (/[^\x00-\x7F]/.test(s)) {
    return {
      error:
        'Non-ASCII characters outside quotes are not supported in the conceptual simulator — use Run in Pyodide for full Python 3.13 behavior.',
    };
  }

  const noUnder = s.replace(/_/g, '');
  if (
    /^[+-]?(\d+\.\d*|\.\d+)([eE][+-]?\d+)?$/.test(noUnder) ||
    /^[+-]?\d+[eE][+-]?\d+$/.test(noUnder)
  ) {
    const hasUnderscoreEdge = /(_\.|\._|^_|_$|__)/.test(s);
    if (!hasUnderscoreEdge) {
      const num = Number.parseFloat(noUnder);
      return { value: { kind: 'float', value: num, repr: formatPyFloat(num) } };
    }
  }

  return {
    error: `Unsupported literal "${s}". Accepted single literals: quoted strings ("85"), ints (85), floats (85.0), True/False, or None.`,
  };
}

function parsePythonIntString(text: string): { num: number; repr: string } | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  // ASCII-only base-10 integer scan; rejects float/symbol strings (non-ASCII Unicode digits rejected explicitly by simulator boundary)
  if (!/^[+-]?\d(?:_?\d)*$/.test(trimmed) || /__|_$/.test(trimmed)) {
    return null;
  }
  const clean = trimmed.replace(/_/g, '');
  const big = BigInt(clean);
  const num = Number(big);
  return {
    num: Object.is(num, -0) ? 0 : num,
    repr: big.toString(),
  };
}

function parsePythonFloatString(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower === 'nan' || lower === '+nan' || lower === '-nan') return Number.NaN;
  if (lower === 'inf' || lower === '+inf' || lower === 'infinity' || lower === '+infinity') {
    return Number.POSITIVE_INFINITY;
  }
  if (lower === '-inf' || lower === '-infinity') return Number.NEGATIVE_INFINITY;
  if (
    /^[+-]?(\d(?:_?\d)*\.(\d(?:_?\d)*)?|\.?\d(?:_?\d)*)([eE][+-]?\d(?:_?\d)*)?$/.test(trimmed) &&
    !/(_\.|\._|__|_$)/.test(trimmed)
  ) {
    return Number.parseFloat(trimmed.replace(/_/g, ''));
  }
  return null;
}

function rotateChoices(
  choices: Array<{ id: string; label: string; isCorrect: boolean }>,
  seedText: string,
): Array<{ id: string; label: string; isCorrect: boolean }> {
  let sum = 0;
  for (let i = 0; i < seedText.length; i += 1) sum += seedText.charCodeAt(i);
  const shift = sum % choices.length;
  return choices.map((_, idx) => choices[(idx + shift) % choices.length]);
}

function evaluatePythonOperation(
  val: PyValue,
  rawLiteral: string,
  op: OperationId,
): EvaluationOutcome {
  const safeLit = rawLiteral.trim();
  const makeVerifyCode = (expr: string) =>
    `try:\n    _res = ${expr}\n    print(repr(_res), type(_res).__name__)\nexcept Exception as _e:\n    print(type(_e).__name__ + ":", _e)`;

  if (op === 'type') {
    const resultRepr = `'${val.kind}'`;
    const why =
      val.kind === 'str'
        ? `Quotes around ${val.repr} tell Python to construct a \`str\` object — even when the characters inside look like digits or booleans.`
        : val.kind === 'float'
          ? `A decimal point (like \`85.0\`) makes the literal a \`float\`, even when its fractional part is \`.0\`.`
          : val.kind === 'bool'
            ? `Unquoted \`${val.repr}\` is a Python \`bool\` literal (a subclass of \`int\`).`
            : val.kind === 'NoneType'
              ? `Unquoted \`None\` is Python's singleton \`NoneType\` representing intentional absence of a value.`
              : `Whole digits without quotes or a decimal point construct an exact \`int\` object.`;

    const wrongTypes = (['str', 'int', 'float', 'bool', 'NoneType'] as const)
      .filter((t) => t !== val.kind)
      .slice(0, 3);

    return {
      ok: true,
      resultRepr,
      resultType: 'str (type name)',
      resultTokenType: 'str',
      why,
      cue: {
        title: 'Literal Syntax Inspection',
        rule: `Python inspects literal syntax directly: ${val.repr} constructs a ${val.kind} object.`,
      },
      choices: rotateChoices(
        [
          { id: 'c0', label: `${val.kind}`, isCorrect: true },
          ...wrongTypes.map((wt, i) => ({ id: `c${i + 1}`, label: wt, isCorrect: false })),
        ],
        `${safeLit}:type`,
      ),
      pythonVerifyCode: makeVerifyCode(`type(${safeLit}).__name__`),
    };
  }

  if (op === 'int') {
    if (val.kind === 'int') {
      return {
        ok: true,
        resultRepr: val.repr,
        resultType: 'int',
        resultTokenType: 'int',
        why: `\`${val.repr}\` is already an \`int\`, so \`int(${val.repr})\` returns ${val.repr} directly.`,
        cue: { title: 'Identity Conversion', rule: 'Input is already an exact int.' },
        choices: rotateChoices(
          [
            { id: 'c0', label: `${val.repr} (int)`, isCorrect: true },
            { id: 'c1', label: `${formatPyFloat(val.value)} (float)`, isCorrect: false },
            { id: 'c2', label: `ValueError`, isCorrect: false },
            { id: 'c3', label: `TypeError`, isCorrect: false },
          ],
          `${safeLit}:int`,
        ),
        pythonVerifyCode: makeVerifyCode(`int(${safeLit})`),
      };
    }
    if (val.kind === 'bool') {
      const out = val.value ? 1 : 0;
      return {
        ok: true,
        resultRepr: String(out),
        resultType: 'int',
        resultTokenType: 'int',
        why: `In Python, \`bool\` is a subclass of \`int\`: \`int(True)\` is \`1\` and \`int(False)\` is \`0\`.`,
        cue: { title: 'Bool Subclass Rule', rule: 'True maps to 1; False maps to 0.' },
        choices: rotateChoices(
          [
            { id: 'c0', label: `${out} (int)`, isCorrect: true },
            { id: 'c1', label: `ValueError`, isCorrect: false },
            { id: 'c2', label: `TypeError`, isCorrect: false },
            { id: 'c3', label: `${val.repr} (bool)`, isCorrect: false },
          ],
          `${safeLit}:int`,
        ),
        pythonVerifyCode: makeVerifyCode(`int(${safeLit})`),
      };
    }
    if (val.kind === 'float') {
      if (Number.isNaN(val.value)) {
        return {
          ok: false,
          resultRepr: 'ValueError',
          resultType: 'Exception',
          errorName: 'ValueError',
          errorDetail: 'cannot convert float NaN to integer',
          errorRule: 'Python int has infinite precision but no NaN representation.',
          why: 'Python integers have no `NaN` representation, so `int(float("nan"))` raises `ValueError`.',
          cue: { title: 'NaN Guard', rule: 'int() rejects non-finite NaN floats.' },
          choices: rotateChoices(
            [
              { id: 'c0', label: 'ValueError', isCorrect: true },
              { id: 'c1', label: '0 (int)', isCorrect: false },
              { id: 'c2', label: 'None', isCorrect: false },
              { id: 'c3', label: 'TypeError', isCorrect: false },
            ],
            `${safeLit}:int`,
          ),
          pythonVerifyCode: makeVerifyCode(`int(${safeLit})`),
        };
      }
      if (!Number.isFinite(val.value)) {
        return {
          ok: false,
          resultRepr: 'OverflowError',
          resultType: 'Exception',
          errorName: 'OverflowError',
          errorDetail: 'cannot convert float infinity to integer',
          errorRule: 'Infinite floats cannot map to a finite integer.',
          why: 'Infinite floats cannot be represented as a finite `int`, raising `OverflowError`.',
          cue: { title: 'Infinity Guard', rule: 'int() rejects inf/-inf floats.' },
          choices: rotateChoices(
            [
              { id: 'c0', label: 'OverflowError', isCorrect: true },
              { id: 'c1', label: 'ValueError', isCorrect: false },
              { id: 'c2', label: '0 (int)', isCorrect: false },
              { id: 'c3', label: 'TypeError', isCorrect: false },
            ],
            `${safeLit}:int`,
          ),
          pythonVerifyCode: makeVerifyCode(`int(${safeLit})`),
        };
      }
      const truncated = Math.trunc(val.value);
      return {
        ok: true,
        resultRepr: String(truncated),
        resultType: 'int',
        resultTokenType: 'int',
        why: `\`int(${val.repr})\` truncates toward zero (dropping any fractional part) and returns exact \`int\` \`${truncated}\`.`,
        cue: {
          title: 'Truncation Toward Zero',
          rule: `Drops decimal fraction from ${val.repr} without rounding -> ${truncated}.`,
        },
        choices: rotateChoices(
          [
            { id: 'c0', label: `${truncated} (int)`, isCorrect: true },
            { id: 'c1', label: `${val.repr} (float)`, isCorrect: false },
            { id: 'c2', label: 'ValueError', isCorrect: false },
            { id: 'c3', label: 'TypeError', isCorrect: false },
          ],
          `${safeLit}:int`,
        ),
        pythonVerifyCode: makeVerifyCode(`int(${safeLit})`),
      };
    }
    if (val.kind === 'NoneType') {
      return {
        ok: false,
        resultRepr: 'TypeError',
        resultType: 'Exception',
        errorName: 'TypeError',
        errorDetail: "int() argument must be a string, a bytes-like object or a real number, not 'NoneType'",
        errorRule: 'None is not a string or number — Python raises TypeError (not ValueError).',
        why: '`None` is not a string or number, so `int(None)` raises `TypeError` (not `ValueError`!).',
        cue: {
          title: 'Wrong Input Type Family',
          rule: 'int() accepts str, bytes, or real numbers — never NoneType.',
        },
        choices: rotateChoices(
          [
            { id: 'c0', label: 'TypeError', isCorrect: true },
            { id: 'c1', label: 'ValueError', isCorrect: false },
            { id: 'c2', label: '0 (int)', isCorrect: false },
            { id: 'c3', label: 'None (NoneType)', isCorrect: false },
          ],
          `${safeLit}:int`,
        ),
        pythonVerifyCode: makeVerifyCode(`int(${safeLit})`),
      };
    }

    // str
    const parsedInt = parsePythonIntString(val.value);
    if (parsedInt === null) {
      const hasDot = /\d\.\d/.test(val.value);
      const invalidChar = findFirstInvalidChar(val.value, false);
      const why = hasDot
        ? `\`int(${val.repr})\` raises \`ValueError\` because the string contains a decimal point — \`int()\` only parses whole-number strings; convert with \`float()\` first if decimals are expected.`
        : `\`int(${val.repr})\` raises \`ValueError\` because ${val.repr} is not a valid base-10 integer literal.`;
      return {
        ok: false,
        resultRepr: 'ValueError',
        resultType: 'Exception',
        errorName: 'ValueError',
        errorDetail: `invalid literal for int() with base 10: ${val.repr}`,
        errorRule: hasDot
          ? 'int() rejects decimal points inside strings — use float() for decimal text.'
          : 'int() refuses to silently strip non-digit symbols or text markers.',
        why,
        cue: {
          title: 'Strict Base-10 Character Scan',
          rule: invalidChar
            ? `Scanner hit '${invalidChar.char}' at index ${invalidChar.index} and aborted.`
            : 'String did not match a valid base-10 integer.',
          failingChar: invalidChar?.char,
          failingIndex: invalidChar?.index,
          highlightChars: Array.from(val.value.trim()),
        },
        choices: rotateChoices(
          [
            { id: 'c0', label: 'ValueError', isCorrect: true },
            { id: 'c1', label: '0 (int)', isCorrect: false },
            { id: 'c2', label: 'None (NoneType)', isCorrect: false },
            { id: 'c3', label: 'TypeError', isCorrect: false },
          ],
          `${safeLit}:int`,
        ),
        pythonVerifyCode: makeVerifyCode(`int(${safeLit})`),
      };
    }

    const hadSpaces = val.value !== val.value.trim();
    const intRepr = parsedInt.repr;
    return {
      ok: true,
      resultRepr: intRepr,
      resultType: 'int',
      resultTokenType: 'int',
      why: hadSpaces
        ? `\`int(${val.repr})\` strips surrounding whitespace natively (without needing \`.strip()\`) and returns exact \`int\` \`${intRepr}\`.`
        : `\`int(${val.repr})\` parses the base-10 digits and returns \`int\` \`${intRepr}\`.`,
      cue: {
        title: hadSpaces ? 'Native Whitespace Trim' : 'Exact Base-10 Parse',
        rule: hadSpaces
          ? `Outer whitespace trimmed automatically: ${val.repr} -> "${val.value.trim()}" -> ${intRepr}.`
          : `All characters are valid base-10 digits -> ${intRepr}.`,
        trimmedText: hadSpaces ? val.value.trim() : undefined,
      },
      choices: rotateChoices(
        [
          { id: 'c0', label: `${intRepr} (int)`, isCorrect: true },
          { id: 'c1', label: `${formatPyFloat(parsedInt.num)} (float)`, isCorrect: false },
          { id: 'c2', label: 'ValueError', isCorrect: false },
          { id: 'c3', label: `${val.repr} (str)`, isCorrect: false },
        ],
        `${safeLit}:int`,
      ),
      pythonVerifyCode: makeVerifyCode(`int(${safeLit})`),
    };
  }

  if (op === 'float') {
    if (val.kind === 'float') {
      return {
        ok: true,
        resultRepr: val.repr,
        resultType: 'float',
        resultTokenType: 'float',
        why: `\`${val.repr}\` is already a \`float\`, returning \`${val.repr}\`.`,
        cue: { title: 'Identity Conversion', rule: 'Input is already a float.' },
        choices: rotateChoices(
          [
            { id: 'c0', label: `${val.repr} (float)`, isCorrect: true },
            { id: 'c1', label: `${Math.trunc(val.value)} (int)`, isCorrect: false },
            { id: 'c2', label: 'ValueError', isCorrect: false },
            { id: 'c3', label: 'TypeError', isCorrect: false },
          ],
          `${safeLit}:float`,
        ),
        pythonVerifyCode: makeVerifyCode(`float(${safeLit})`),
      };
    }
    if (val.kind === 'int') {
      const fRepr = formatPyFloat(val.value);
      return {
        ok: true,
        resultRepr: fRepr,
        resultType: 'float',
        resultTokenType: 'float',
        why: `\`float(${val.repr})\` converts integer \`${val.repr}\` to floating-point \`${fRepr}\`.`,
        cue: { title: 'Exact-to-Float Promotion', rule: `Converts int ${val.repr} to float ${fRepr}.` },
        choices: rotateChoices(
          [
            { id: 'c0', label: `${fRepr} (float)`, isCorrect: true },
            { id: 'c1', label: `${val.repr} (int)`, isCorrect: false },
            { id: 'c2', label: 'ValueError', isCorrect: false },
            { id: 'c3', label: `'${fRepr}' (str)`, isCorrect: false },
          ],
          `${safeLit}:float`,
        ),
        pythonVerifyCode: makeVerifyCode(`float(${safeLit})`),
      };
    }
    if (val.kind === 'bool') {
      const fRepr = val.value ? '1.0' : '0.0';
      return {
        ok: true,
        resultRepr: fRepr,
        resultType: 'float',
        resultTokenType: 'float',
        why: `Because \`bool\` inherits from \`int\`, \`float(${val.repr})\` converts \`${val.repr}\` to \`${fRepr}\`.`,
        cue: { title: 'Bool Subclass Rule', rule: 'True maps to 1.0; False maps to 0.0.' },
        choices: rotateChoices(
          [
            { id: 'c0', label: `${fRepr} (float)`, isCorrect: true },
            { id: 'c1', label: 'ValueError', isCorrect: false },
            { id: 'c2', label: 'TypeError', isCorrect: false },
            { id: 'c3', label: `${val.repr} (bool)`, isCorrect: false },
          ],
          `${safeLit}:float`,
        ),
        pythonVerifyCode: makeVerifyCode(`float(${safeLit})`),
      };
    }
    if (val.kind === 'NoneType') {
      return {
        ok: false,
        resultRepr: 'TypeError',
        resultType: 'Exception',
        errorName: 'TypeError',
        errorDetail: "float() argument must be a string or a real number, not 'NoneType'",
        errorRule: 'None is neither a string nor a real number, so float(None) raises TypeError.',
        why: '`float(None)` raises `TypeError` because `None` is neither a string nor a real number (a `try/except ValueError` alone would NOT catch `TypeError`!).',
        cue: {
          title: 'Wrong Input Type Family',
          rule: 'float() requires str or real number — passing None raises TypeError.',
        },
        choices: rotateChoices(
          [
            { id: 'c0', label: 'TypeError', isCorrect: true },
            { id: 'c1', label: 'ValueError', isCorrect: false },
            { id: 'c2', label: '0.0 (float)', isCorrect: false },
            { id: 'c3', label: 'None (NoneType)', isCorrect: false },
          ],
          `${safeLit}:float`,
        ),
        pythonVerifyCode: makeVerifyCode(`float(${safeLit})`),
      };
    }

    // str
    const parsedF = parsePythonFloatString(val.value);
    if (parsedF === null) {
      const invalidChar = findFirstInvalidChar(val.value, true);
      return {
        ok: false,
        resultRepr: 'ValueError',
        resultType: 'Exception',
        errorName: 'ValueError',
        errorDetail: `could not convert string to float: ${val.repr}`,
        errorRule: 'Python refuses to guess or drop non-numeric characters like "%" or "N/A".',
        why: `\`float(${val.repr})\` raises \`ValueError\` because characters like \`%\` or text markers like \`N/A\` cannot be parsed as a floating-point number.`,
        cue: {
          title: 'Character Scan Failed',
          rule: invalidChar
            ? `Parser hit non-numeric character '${invalidChar.char}' at index ${invalidChar.index} -> ValueError.`
            : `Cannot parse ${val.repr} as a floating-point number.`,
          failingChar: invalidChar?.char,
          failingIndex: invalidChar?.index,
          highlightChars: Array.from(val.value.trim()),
        },
        choices: rotateChoices(
          [
            { id: 'c0', label: 'ValueError', isCorrect: true },
            { id: 'c1', label: '0.0 (float)', isCorrect: false },
            { id: 'c2', label: 'None (NoneType)', isCorrect: false },
            { id: 'c3', label: 'TypeError', isCorrect: false },
          ],
          `${safeLit}:float`,
        ),
        pythonVerifyCode: makeVerifyCode(`float(${safeLit})`),
      };
    }

    const fRepr = formatPyFloat(parsedF);
    const hadSpaces = val.value !== val.value.trim();
    return {
      ok: true,
      resultRepr: fRepr,
      resultType: 'float',
      resultTokenType: 'float',
      why: hadSpaces
        ? `\`float(${val.repr})\` works natively without calling \`.strip()\` — Python's \`float()\` trims leading and trailing whitespace automatically and returns \`${fRepr}\`.`
        : Number.isNaN(parsedF) || !Number.isFinite(parsedF)
          ? `\`float(${val.repr})\` succeeds without raising \`ValueError\`, producing special IEEE-754 float \`${fRepr}\` (which is why \`math.isfinite()\` guards are needed for real score pipelines!).`
          : `\`float(${val.repr})\` parses the numeric text into \`float\` \`${fRepr}\`.`,
      cue: {
        title: hadSpaces ? 'Native Whitespace Trim' : 'Floating-Point Parse',
        rule: hadSpaces
          ? `Trims outer spaces automatically: ${val.repr} -> "${val.value.trim()}" -> ${fRepr}.`
          : `Parses characters into float ${fRepr}.`,
        trimmedText: hadSpaces ? val.value.trim() : undefined,
      },
      choices: rotateChoices(
        [
          { id: 'c0', label: `${fRepr} (float)`, isCorrect: true },
          { id: 'c1', label: 'ValueError', isCorrect: false },
          { id: 'c2', label: `${val.repr} (str)`, isCorrect: false },
          { id: 'c3', label: 'TypeError', isCorrect: false },
        ],
        `${safeLit}:float`,
      ),
      pythonVerifyCode: makeVerifyCode(`float(${safeLit})`),
    };
  }

  if (op === 'str') {
    const text =
      val.kind === 'str'
        ? val.value
        : val.kind === 'NoneType'
          ? 'None'
          : val.repr;
    const resultRepr = formatPyStrRepr(text);
    return {
      ok: true,
      resultRepr,
      resultType: 'str',
      resultTokenType: 'str',
      why: `\`str()\` never raises \`ValueError\` on core literals — it returns the human-readable \`str\` representation ${resultRepr}.`,
      cue: {
        title: 'String Formatting',
        rule: `Produces human-readable text ${resultRepr} without modifying the original value.`,
      },
      choices: rotateChoices(
        [
          { id: 'c0', label: `${resultRepr} (str)`, isCorrect: true },
          { id: 'c1', label: `${val.repr} (${val.kind})`, isCorrect: false },
          { id: 'c2', label: 'ValueError', isCorrect: false },
          { id: 'c3', label: 'TypeError', isCorrect: false },
        ],
        `${safeLit}:str`,
      ),
      pythonVerifyCode: makeVerifyCode(`str(${safeLit})`),
    };
  }

  if (op === 'bool') {
    const truthy =
      val.kind === 'NoneType'
        ? false
        : val.kind === 'bool'
          ? val.value
          : val.kind === 'int' || val.kind === 'float'
            ? val.value !== 0
            : val.value.length > 0;
    const repr = truthy ? 'True' : 'False';
    const why =
      val.kind === 'str'
        ? val.value.length > 0
          ? `Trap alert: ANY non-empty string has \`bool(s) == True\`! Python checks whether the string length is non-zero, never reading words like \`"False"\`.`
          : `Only the empty string \`""\` is falsy (\`bool("") == False\`).`
        : val.kind === 'NoneType'
          ? `\`None\` is always falsy (\`bool(None) == False\`).`
          : `Numeric \`0\` / \`0.0\` is falsy; any non-zero number is truthy.`;
    return {
      ok: true,
      resultRepr: repr,
      resultType: 'bool',
      resultTokenType: 'bool',
      why,
      cue: {
        title: val.kind === 'str' ? 'Length Check (Not Word Meaning!)' : 'Truthiness Rule',
        rule:
          val.kind === 'str'
            ? `len(${val.repr}) == ${val.value.length} (${val.value.length > 0 ? '> 0 -> True' : '== 0 -> False'}).`
            : `${val.repr} evaluates to ${repr}.`,
      },
      choices: rotateChoices(
        [
          { id: 'c0', label: `${repr} (bool)`, isCorrect: true },
          { id: 'c1', label: `${truthy ? 'False' : 'True'} (bool)`, isCorrect: false },
          { id: 'c2', label: 'ValueError', isCorrect: false },
          { id: 'c3', label: 'TypeError', isCorrect: false },
        ],
        `${safeLit}:bool`,
      ),
      pythonVerifyCode: makeVerifyCode(`bool(${safeLit})`),
    };
  }

  if (op === 'eq_85' || op === 'eq_85_float') {
    const target = op === 'eq_85' ? '85' : '85.0';
    const isNum = val.kind === 'int' || val.kind === 'float' || val.kind === 'bool';
    const numVal =
      val.kind === 'bool'
        ? val.value
          ? 1
          : 0
        : val.kind === 'int' || val.kind === 'float'
          ? val.value
          : null;
    const eq = isNum && numVal === 85;
    const repr = eq ? 'True' : 'False';

    const why =
      val.kind === 'str'
        ? `\`${val.repr} == ${target}\` is \`False\` because Python is strongly typed and NEVER auto-converts strings to numbers during \`==\` comparison.`
        : val.kind === 'NoneType'
          ? `\`None == ${target}\` is \`False\` without raising an error.`
          : eq
            ? `\`${val.repr} == ${target}\` is \`True\` because \`int\` \`85\` and \`float\` \`85.0\` represent the exact same mathematical numeric value.`
            : `\`${val.repr} == ${target}\` evaluates to \`False\` because the numeric values differ.`;

    return {
      ok: true,
      resultRepr: repr,
      resultType: 'bool',
      resultTokenType: 'bool',
      why,
      cue: {
        title: 'Strong Typing on ==',
        rule:
          val.kind === 'str'
            ? `str ${val.repr} and ${op === 'eq_85' ? 'int 85' : 'float 85.0'} belong to different type families -> False without coercion.`
            : eq
              ? 'Numeric value equality holds across int 85 and float 85.0 -> True.'
              : `Numeric values differ -> False.`,
      },
      choices: rotateChoices(
        [
          { id: 'c0', label: `${repr} (bool)`, isCorrect: true },
          { id: 'c1', label: `${eq ? 'False' : 'True'} (bool)`, isCorrect: false },
          { id: 'c2', label: 'TypeError', isCorrect: false },
          { id: 'c3', label: 'ValueError', isCorrect: false },
        ],
        `${safeLit}:${op}`,
      ),
      pythonVerifyCode: makeVerifyCode(`(${safeLit}) == ${target}`),
    };
  }

  // compare_9_81
  const why =
    '`"9" > "81"` compares strings lexicographically character-by-character (`\'9\'` has Unicode codepoint 57 > `\'8\'` codepoint 56), returning `True`! Converting to numbers (`9 > 81`) compares numeric magnitude and returns `False`.';
  return {
    ok: true,
    resultRepr: '"9" > "81" -> True   |   9 > 81 -> False',
    resultType: '(bool, bool)',
    why,
    cue: {
      title: 'Lexicographic vs Numeric Ordering',
      rule: "Strings compare char-by-char ('9' > '8' -> True); ints compare magnitude (9 > 81 -> False).",
    },
    choices: rotateChoices(
      [
        { id: 'c0', label: '"9" > "81" is True, and 9 > 81 is False', isCorrect: true },
        { id: 'c1', label: '"9" > "81" is False, and 9 > 81 is False', isCorrect: false },
        { id: 'c2', label: '"9" > "81" is True, and 9 > 81 is True', isCorrect: false },
        { id: 'c3', label: 'TypeError when comparing two strings with >', isCorrect: false },
      ],
      `${safeLit}:compare_9_81`,
    ),
    pythonVerifyCode: makeVerifyCode('("9" > "81", 9 > 81)'),
  };
}

/**
 * Illustration B — The Type Laboratory.
 * Interactive transformation bench showing input TypedValueToken -> operation ->
 * interpretation cue -> result TypedValueToken or Visual Error Diagnostic Card.
 */
export function TypeConversionPlayground({ defaultScenarioId }: TypeConversionPlaygroundProps) {
  const baseId = useId();
  const reducedMotion = usePrefersReducedMotion();
  const initialOp: OperationId =
    defaultScenarioId === 'compare_9_81'
      ? 'compare_9_81'
      : defaultScenarioId === 'eq_85'
        ? 'eq_85'
        : defaultScenarioId === 'int'
          ? 'int'
          : 'float';

  const [rawInput, setRawInput] = useState<string>('" 84.5 "');
  const [operation, setOperation] = useState<OperationId>(initialOp);
  const [predictionId, setPredictionId] = useState<string>('');
  const [revealed, setRevealed] = useState(false);
  const [predictError, setPredictError] = useState<string | null>(null);
  const [scanCursor, setScanCursor] = useState<number>(0);
  const [scanReplayNonce, setScanReplayNonce] = useState<number>(0);

  const [pyResult, setPyResult] = useState<PythonExecutionResult | null>(null);
  const [pyBusy, setPyBusy] = useState(false);
  const isBusyRef = useRef(false);
  const runTokenRef = useRef(0);
  const opRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const choiceRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const parsed = useMemo(() => parsePythonLiteral(rawInput), [rawInput]);
  const outcome = useMemo(() => {
    if ('error' in parsed) return null;
    return evaluatePythonOperation(parsed.value, rawInput, operation);
  }, [parsed, rawInput, operation]);

  const charAnalysis = useMemo(() => {
    if ('error' in parsed || parsed.value.kind !== 'str') return null;
    if (operation !== 'int' && operation !== 'float') return null;
    return analyzeConversionChars(parsed.value.value, operation);
  }, [parsed, operation]);

  const scanTargetIdx = useMemo(() => {
    if (!charAnalysis) return 0;
    return charAnalysis.firstErrorIndex !== null
      ? charAnalysis.firstErrorIndex + 1
      : charAnalysis.tokens.length;
  }, [charAnalysis]);

  useEffect(() => {
    if (!revealed || !charAnalysis) {
      setScanCursor(0);
      return;
    }
    if (reducedMotion) {
      setScanCursor(scanTargetIdx);
      return;
    }
    setScanCursor(0);
    let current = 0;
    const timer = window.setInterval(() => {
      current += 1;
      setScanCursor(current);
      if (current >= scanTargetIdx) {
        window.clearInterval(timer);
      }
    }, 170);
    return () => window.clearInterval(timer);
  }, [revealed, charAnalysis, scanTargetIdx, reducedMotion, scanReplayNonce]);

  const activeOpMeta = OPERATIONS.find((o) => o.id === operation) ?? OPERATIONS[0];

  const handleSelectInput = (lit: string) => {
    setRawInput(lit);
    setPredictionId('');
    setRevealed(false);
    setPredictError(null);
    setPyResult(null);
  };

  const handleSelectOp = (nextOp: OperationId) => {
    setOperation(nextOp);
    setPredictionId('');
    setRevealed(false);
    setPredictError(null);
    setPyResult(null);
  };

  const handleOpKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % OPERATIONS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + OPERATIONS.length) % OPERATIONS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = OPERATIONS.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      handleSelectOp(OPERATIONS[nextIdx].id);
      opRefs.current[nextIdx]?.focus();
    }
  };

  const handleChoiceKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (revealed || !outcome) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      nextIdx = (idx + 1) % outcome.choices.length;
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + outcome.choices.length) % outcome.choices.length;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      setPredictionId(outcome.choices[nextIdx].id);
      setPredictError(null);
      choiceRefs.current[nextIdx]?.focus();
    }
  };

  const handleEvaluate = () => {
    if (!outcome) return;
    if (!predictionId) {
      setPredictError('Select your predicted result first before evaluating.');
      return;
    }
    setPredictError(null);
    setRevealed(true);
  };

  const handleRunInPyodide = async () => {
    if (!outcome || isBusyRef.current) return;
    const token = ++runTokenRef.current;
    isBusyRef.current = true;
    setPyBusy(true);
    try {
      const res = await sharedPythonRuntime.runCode(outcome.pythonVerifyCode, {
        timeoutMs: 5000,
        maxOutputChars: 4096,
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

  const handleStopPyodide = () => {
    sharedPythonRuntime.stop();
    isBusyRef.current = false;
    setPyBusy(false);
  };

  const predictionCorrect =
    revealed && outcome
      ? outcome.choices.find((c) => c.id === predictionId)?.isCorrect === true
      : false;

  const accessibleMatrix = useMemo(
    () => (
      <div
        className="data-table-wrap"
        tabIndex={0}
        role="region"
        aria-label="Curated Python 3 conversion and comparison matrix"
      >
        <table className="data-table" aria-label="Curated Python 3 conversion and comparison matrix">
          <thead>
            <tr>
              <th>Literal x</th>
              <th>type(x)</th>
              <th>int(x)</th>
              <th>float(x)</th>
              <th>x == 85</th>
              <th>x == 85.0</th>
            </tr>
          </thead>
          <tbody>
            {CURATED_INPUTS.map((item) => {
              const p = parsePythonLiteral(item.literal);
              if ('error' in p) return null;
              const tRes = evaluatePythonOperation(p.value, item.literal, 'type');
              const iRes = evaluatePythonOperation(p.value, item.literal, 'int');
              const fRes = evaluatePythonOperation(p.value, item.literal, 'float');
              const eqIntRes = evaluatePythonOperation(p.value, item.literal, 'eq_85');
              const eqFloatRes = evaluatePythonOperation(p.value, item.literal, 'eq_85_float');
              return (
                <tr key={item.literal}>
                  <td>
                    <code>{item.literal}</code>
                  </td>
                  <td>
                    <code>{tRes.resultRepr}</code>
                  </td>
                  <td>
                    <code>{iRes.resultRepr}</code>
                  </td>
                  <td>
                    <code>{fRes.resultRepr}</code>
                  </td>
                  <td>
                    <code>{eqIntRes.resultRepr}</code>
                  </td>
                  <td>
                    <code>{eqFloatRes.resultRepr}</code>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    ),
    [],
  );

  return (
    <VisualCanvasFrame
      testId="type-conversion-playground"
      title="The Type Laboratory"
      subtitle="See how Python inspects literals, parses characters, rejects invalid symbols with ValueError, and compares types."
      simulationLabel="Deterministic Python 3.13 Rules (Zero eval)"
      accessibleTable={accessibleMatrix}
      accessibleTableSummary="Accessible Reference Table: All Curated Inputs in Python 3"
      accessibleTableDefaultOpen={false}
    >
      {/* Compact Unified Controls Bar: Input + Operation */}
      <div
        className="panel-recessed"
        style={{ padding: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-2)',
          }}
        >
          <span className="telemetry-label">1. Input Literal (x)</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', alignItems: 'center' }}>
            <label
              htmlFor={`${baseId}-custom-literal`}
              className="mono"
              style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}
            >
              x =
            </label>
            <input
              id={`${baseId}-custom-literal`}
              type="text"
              className="text-input mono"
              style={{ maxWidth: '210px', fontSize: '0.86rem', padding: '0.32rem 0.55rem' }}
              value={rawInput}
              onChange={(e) => handleSelectInput(e.target.value)}
              placeholder='e.g. " 84.5 " or "88%"'
            />
            {'value' in parsed ? (
              <span className="badge">{parsed.value.kind}</span>
            ) : (
              <span className="badge badge-fail">Invalid syntax</span>
            )}
          </div>
        </div>

        <div
          style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}
          role="group"
          aria-label="Curated safe Python literals"
        >
          {CURATED_INPUTS.map((item) => {
            const isActive = rawInput.trim() === item.literal;
            return (
              <button
                key={item.literal}
                type="button"
                className={`btn btn-sm mono ${isActive ? 'btn-primary' : ''}`}
                style={{ minHeight: '28px', padding: '0.2rem 0.5rem', fontSize: '0.78rem' }}
                aria-pressed={isActive}
                onClick={() => handleSelectInput(item.literal)}
              >
                {item.literal}
              </button>
            );
          })}
        </div>

        {'error' in parsed && (
          <p role="alert" style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--fail)' }}>
            {parsed.error}
          </p>
        )}

        <div
          style={{
            borderTop: '1px solid var(--border-subtle)',
            paddingTop: 'var(--space-2)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 'var(--space-2)',
          }}
        >
          <span className="telemetry-label" style={{ marginRight: '0.2rem' }}>
            2. Operation:
          </span>
          <div
            style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}
            role="tablist"
            aria-label="Type conversion and comparison operations"
          >
            {OPERATIONS.map((op, idx) => {
              const selected = op.id === operation;
              return (
                <button
                  key={op.id}
                  ref={(el) => {
                    opRefs.current[idx] = el;
                  }}
                  id={`${baseId}-op-${op.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`${baseId}-eval-panel`}
                  tabIndex={selected ? 0 : -1}
                  className={`btn btn-sm mono ${selected ? 'btn-primary' : ''}`}
                  style={{ minHeight: '28px', padding: '0.2rem 0.55rem', fontSize: '0.79rem' }}
                  onClick={() => handleSelectOp(op.id)}
                  onKeyDown={(e) => handleOpKeyDown(e, idx)}
                >
                  {op.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Primary Visual Stage: Transformation Bench + Conceptual Character Scanner */}
      {'value' in parsed && outcome && (
        <div
          data-testid="type-lab-scanner"
          className="panel-recessed"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1.5px solid var(--border-strong)',
            padding: 'var(--space-4)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-3)',
          }}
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
            <span className="telemetry-label">Visual Transformation &amp; Character Inspection</span>
            {revealed && charAnalysis && (
              <button
                type="button"
                className="btn btn-sm"
                style={{ minHeight: '28px', padding: '0.2rem 0.55rem' }}
                onClick={() => setScanReplayNonce((n) => n + 1)}
              >
                <RotateCw size={12} aria-hidden="true" />
                <span>Replay Scan</span>
              </button>
            )}
          </div>

          {/* Enlarged Input -> Operation -> Output Pipeline */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 'var(--space-3)',
              padding: 'var(--space-3)',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'var(--bg-recessed)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <TypedValueToken
              label="input x"
              valueRepr={parsed.value.repr}
              typeName={parsed.value.kind}
              size="lg"
            />

            <ArrowRight size={20} color="var(--text-muted)" aria-hidden="true" />

            <span
              className="badge badge-accent mono"
              style={{ fontSize: '0.95rem', fontWeight: 600, padding: '0.42rem 0.85rem' }}
            >
              {activeOpMeta.label}
            </span>

            <ArrowRight size={20} color="var(--text-muted)" aria-hidden="true" />

            {!revealed ? (
              <span
                className="badge mono"
                style={{
                  borderStyle: 'dashed',
                  fontSize: '0.88rem',
                  padding: '0.48rem 0.85rem',
                  color: 'var(--text-muted)',
                }}
              >
                ? (Predict below &amp; Evaluate)
              </span>
            ) : outcome.ok ? (
              outcome.resultTokenType ? (
                <div className="axiom-token-arrive">
                  <TypedValueToken
                    label="result"
                    valueRepr={outcome.resultRepr}
                    typeName={outcome.resultTokenType}
                    size="lg"
                    highlight
                  />
                </div>
              ) : (
                <span
                  className="badge badge-pass mono axiom-token-arrive"
                  style={{ fontSize: '0.92rem', padding: '0.45rem 0.8rem' }}
                >
                  {outcome.resultRepr}
                </span>
              )
            ) : (
              <span
                className="badge badge-fail mono axiom-token-arrive"
                style={{ fontSize: '0.92rem', fontWeight: 700, padding: '0.45rem 0.85rem' }}
              >
                <AlertOctagon size={15} aria-hidden="true" />
                <span>Raises {outcome.errorName}</span>
              </span>
            )}
          </div>

          {/* Memorable Conceptual Character Scanner (for str -> int/float) */}
          {charAnalysis && charAnalysis.tokens.length > 0 && (
            <div
              className="panel-recessed"
              style={{
                padding: 'var(--space-3)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-2)',
              }}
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
                <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--accent-primary)' }}>
                  Conceptual Character Scan · {operation}({parsed.value.repr})
                </span>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  {!revealed
                    ? 'Inspect the characters Python must interpret before running Evaluate.'
                    : outcome.cue.rule}
                </span>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'stretch',
                  gap: '0.45rem',
                  paddingTop: '0.2rem',
                }}
                aria-label="Conceptual character validation tiles"
              >
                {charAnalysis.tokens.map((tok, idx) => {
                  const visited = revealed && idx < scanCursor;
                  const isActiveNow = revealed && idx === scanCursor - 1;
                  const isError = visited && tok.status === 'error';
                  const isTrimmed = visited && tok.status === 'trimmed';
                  const isValid = visited && tok.status === 'valid';
                  const isSkipped = revealed && tok.status === 'skipped' && scanCursor >= scanTargetIdx;

                  const borderColor = isError
                    ? 'var(--fail)'
                    : isValid
                      ? 'var(--pass)'
                      : isTrimmed
                        ? 'var(--border-strong)'
                        : 'var(--border-subtle)';
                  const bgColor = isError
                    ? 'var(--fail-soft)'
                    : isValid
                      ? 'var(--pass-soft)'
                      : isSkipped
                        ? 'var(--bg-recessed)'
                        : 'var(--bg-surface)';
                  const fgColor = isError
                    ? 'var(--fail)'
                    : isValid
                      ? 'var(--pass)'
                      : isSkipped
                        ? 'var(--text-muted)'
                        : 'var(--text-primary)';

                  return (
                    <div
                      key={idx}
                      data-char-index={idx}
                      data-char-status={visited ? tok.status : isSkipped ? 'skipped' : 'pending'}
                      className={isActiveNow ? 'axiom-scan-active' : undefined}
                      style={{
                        minWidth: '52px',
                        padding: '0.42rem 0.55rem',
                        borderRadius: 'var(--radius-sm)',
                        border: `${isError || isActiveNow ? '2px' : '1.5px'} ${isTrimmed || isSkipped ? 'dashed' : 'solid'} ${borderColor}`,
                        backgroundColor: bgColor,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '0.18rem',
                      }}
                    >
                      <span
                        className="mono"
                        style={{
                          fontSize: '1.08rem',
                          fontWeight: 700,
                          color: fgColor,
                          lineHeight: 1.2,
                        }}
                      >
                        {tok.displayChar}
                      </span>
                      <span
                        className="mono"
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 600,
                          color: isError ? 'var(--fail)' : isValid ? 'var(--pass)' : 'var(--text-muted)',
                        }}
                      >
                        {!visited
                          ? isSkipped
                            ? 'skipped'
                            : `pos ${idx}`
                          : isError
                            ? '✗ fail'
                            : isTrimmed
                              ? 'trim'
                              : `✓ ${tok.note === 'digit' ? 'digit' : tok.note}`}
                      </span>
                    </div>
                  );
                })}
              </div>

              {revealed && charAnalysis.firstErrorReason && scanCursor >= scanTargetIdx && (
                <div
                  className="callout callout-fail"
                  style={{ padding: '0.55rem 0.8rem', marginTop: '0.15rem' }}
                  role="status"
                >
                  <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--fail)' }}>
                    Aborted at incompatible character {`'${charAnalysis.tokens[charAnalysis.firstErrorIndex ?? 0]?.displayChar}'`}: {charAnalysis.firstErrorReason}
                  </div>
                </div>
              )}

              <p
                style={{
                  margin: '0.15rem 0 0',
                  fontSize: '0.76rem',
                  color: 'var(--text-muted)',
                  fontStyle: 'italic',
                }}
              >
                Conceptual representation of character validation — illustrates Python 3.13 rules, not a literal implementation of CPython&apos;s internal parser.
              </p>
            </div>
          )}

          {/* Special Side-by-Side Lens when "9" > "81" vs 9 > 81 is active */}
          {operation === 'compare_9_81' && (
            <div
              className="panel-recessed"
              style={{
                padding: 'var(--space-3)',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                gap: 'var(--space-3)',
              }}
            >
              <div
                style={{
                  padding: 'var(--space-2) var(--space-3)',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--accent-primary)', fontWeight: 600 }}>
                  Text Comparison: &quot;9&quot; &gt; &quot;81&quot;
                </div>
                <div className="mono" style={{ fontSize: '0.94rem', marginTop: '0.25rem' }}>
                  &apos;9&apos; (#57) &gt; &apos;8&apos; (#56) → <strong>{revealed ? 'True' : '?'}</strong>
                </div>
              </div>
              <div
                style={{
                  padding: 'var(--space-2) var(--space-3)',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--accent-sage)', fontWeight: 600 }}>
                  Numeric Comparison: 9 &gt; 81
                </div>
                <div className="mono" style={{ fontSize: '0.94rem', marginTop: '0.25rem' }}>
                  magnitude 9 &gt; 81 → <strong>{revealed ? 'False' : '?'}</strong>
                </div>
              </div>
            </div>
          )}

          {/* General Interpretation Cue for non-char-scanner modes */}
          {revealed && !charAnalysis && (
            <div
              className="panel-recessed"
              style={{
                padding: '0.55rem 0.8rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.25rem',
              }}
            >
              <div className="mono" style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--accent-primary)' }}>
                Interpretation Cue · {outcome.cue.title}
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                {outcome.cue.rule}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Step 3: Predict & Evaluate */}
      {outcome && (
        <div
          id={`${baseId}-eval-panel`}
          role="tabpanel"
          aria-labelledby={`${baseId}-op-${operation}`}
          className="panel-recessed"
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 'var(--space-2)',
              marginBottom: 'var(--space-2)',
            }}
          >
            <div className="telemetry-label">
              3. Predict Result for <code>{activeOpMeta.exprTemplate(rawInput.trim())}</code>
            </div>
            {revealed && (
              <span className={`badge ${predictionCorrect ? 'badge-pass' : 'badge-amber'}`}>
                {predictionCorrect ? 'Prediction Matched' : 'Revealed'}
              </span>
            )}
          </div>

          <div className="choice-list" role="radiogroup" aria-label="Predicted evaluation outcome">
            {outcome.choices.map((choice, optIdx) => {
              const isSelected = predictionId === choice.id;
              const rovingIdx = Math.max(
                0,
                outcome.choices.findIndex((c) => c.id === predictionId),
              );
              let cls = 'choice-option';
              if (revealed) {
                if (choice.isCorrect) cls += ' correct';
                else if (isSelected) cls += ' incorrect';
              } else if (isSelected) {
                cls += ' selected';
              }

              return (
                <button
                  key={choice.id}
                  ref={(el) => {
                    choiceRefs.current[optIdx] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  tabIndex={optIdx === rovingIdx ? 0 : -1}
                  disabled={revealed}
                  className={cls}
                  style={{ padding: '0.5rem 0.75rem' }}
                  onClick={() => {
                    setPredictionId(choice.id);
                    setPredictError(null);
                  }}
                  onKeyDown={(e) => handleChoiceKeyDown(e, optIdx)}
                >
                  <span className="mono">{isSelected ? '●' : '○'}</span>
                  <code style={{ background: 'none', border: 'none', padding: 0 }}>{choice.label}</code>
                </button>
              );
            })}
          </div>

          {predictError && (
            <p role="alert" style={{ color: 'var(--fail)', fontSize: '0.84rem', margin: '0.5rem 0 0' }}>
              {predictError}
            </p>
          )}

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 'var(--space-2)',
              alignItems: 'center',
              marginTop: 'var(--space-3)',
            }}
          >
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={handleEvaluate}
              disabled={revealed}
            >
              Evaluate
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={handleRunInPyodide}
              disabled={pyBusy}
            >
              <Play size={13} aria-hidden="true" />
              <span>{pyBusy ? 'Running Pyodide...' : 'Run in Pyodide'}</span>
            </button>

            {pyBusy && (
              <button type="button" className="btn btn-sm btn-danger" onClick={handleStopPyodide}>
                <Square size={12} aria-hidden="true" />
                <span>Stop</span>
              </button>
            )}
          </div>

          {revealed && outcome.ok && (
            <div
              className="callout callout-note"
              style={{ marginTop: 'var(--space-3)' }}
              aria-live="polite"
            >
              <div
                className="callout-title"
                style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
              >
                <CheckCircle2 size={14} color="var(--pass)" aria-hidden="true" />
                <span>
                  Result: {outcome.resultRepr} ({outcome.resultType})
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '0.86rem' }}>
                <InlineCodeText text={outcome.why} />
              </p>
            </div>
          )}

          {/* Structured Visual Error Diagnostic Card */}
          {revealed && !outcome.ok && (
            <div
              className="callout callout-fail"
              style={{ marginTop: 'var(--space-3)' }}
              aria-live="polite"
            >
              <div
                className="callout-title"
                style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
              >
                <XCircle size={14} color="var(--fail)" aria-hidden="true" />
                <span>
                  Result: {outcome.resultRepr} ({outcome.resultType})
                </span>
              </div>
              <div
                style={{
                  display: 'grid',
                  gap: '0.35rem',
                  marginTop: '0.35rem',
                  fontSize: '0.84rem',
                }}
              >
                <div>
                  <strong>What failed:</strong>{' '}
                  <code className="mono" style={{ color: 'var(--fail)' }}>
                    {outcome.errorName}: {outcome.errorDetail}
                  </code>
                </div>
                <div>
                  <strong>Why Python raised it:</strong> <InlineCodeText text={outcome.why} />
                </div>
                {outcome.errorRule && (
                  <div>
                    <strong>Rule that applies:</strong> {outcome.errorRule}
                  </div>
                )}
              </div>
            </div>
          )}

          {pyResult && (
            <div className="console-pane" style={{ marginTop: 'var(--space-3)' }} aria-live="polite">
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
                <Terminal size={12} aria-hidden="true" />
                Pyodide verification ({pyResult.status} · {pyResult.durationMs} ms)
              </div>
              {pyResult.stdout && <div>{pyResult.stdout}</div>}
              {pyResult.stderr && <div style={{ color: 'var(--fail)' }}>{pyResult.stderr}</div>}
            </div>
          )}
        </div>
      )}
    </VisualCanvasFrame>
  );
}

export default TypeConversionPlayground;
