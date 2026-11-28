import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Play,
  RotateCcw,
  Square,
  Terminal,
  XCircle,
} from 'lucide-react';
import { sharedPythonRuntime } from '@/features/python/pythonRuntime';
import type { PythonExecutionResult } from '@/features/python/types';
import { InlineCodeText } from '@/components/common/InlineCodeText';

export interface NameBindingStepperProps {
  defaultScenarioId?: string;
}

type PyTypeName = 'int' | 'float' | 'str' | 'bool' | 'NoneType';

interface PyObj {
  id: string;
  typeName: PyTypeName;
  numValue?: number;
  strValue?: string;
  boolValue?: boolean;
  reprValue: string;
}

interface BindingSnapshot {
  name: string;
  objectId: string;
}

interface SimStep {
  lineNumber: number;
  statement: string;
  explanation: string;
  beforeBindings: BindingSnapshot[];
  afterBindings: BindingSnapshot[];
  afterObjects: PyObj[];
  changedVar: string | null;
  previousValueRepr: string | null;
  newValueRepr: string | null;
  newType: PyTypeName | null;
  createdObjectId: string | null;
  stdoutDelta: string | null;
  stdoutSoFar: string[];
  errorMessage: string | null;
  predictionOptions: Array<{
    id: string;
    label: string;
    isCorrect: boolean;
  }>;
}

interface PresetScenario {
  id: string;
  label: string;
  description: string;
  lines: string[];
}

const PRESET_SCENARIOS: PresetScenario[] = [
  {
    id: 'rebinding',
    label: 'Rebinding without mutating alias',
    description:
      'Attaches two names (`score` and `original`) to `82`, then rebinds `score = score + 3` while `original` stays untouched.',
    lines: [
      'score = 82',
      'original = score',
      'score = score + 3',
      'same = (score == 85)',
      'print(original, score, same)',
    ],
  },
  {
    id: 'str_vs_int',
    label: 'String vs Int comparison',
    description:
      'Shows why `"85" == 85` evaluates to `False` while `85.0 == 85` evaluates to `True`.',
    lines: [
      'raw_score = "85"',
      'cutoff = 85',
      'raw_match = (raw_score == cutoff)',
      'numeric_match = (85.0 == cutoff)',
      'print(raw_match, numeric_match)',
    ],
  },
  {
    id: 'score_adjustment',
    label: 'Score adjustment',
    description:
      'Tracks a synthetic float score before and after adding bonus points, then verifies exact cutoff equality.',
    lines: [
      'baseline = 78.5',
      'final_score = baseline',
      'final_score = final_score + 6.5',
      'at_target = (final_score == 85.0)',
      'print(baseline, final_score, at_target)',
    ],
  },
];

const RESERVED_WORDS = new Set([
  'True',
  'False',
  'None',
  'and',
  'or',
  'not',
  'if',
  'else',
  'elif',
  'for',
  'while',
  'def',
  'class',
  'import',
  'from',
  'return',
  'in',
  'is',
  'try',
  'except',
  'print',
]);

const VALID_IDENT_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

function formatPythonFloat(num: number): string {
  if (Number.isNaN(num)) return 'nan';
  if (!Number.isFinite(num)) return num > 0 ? 'inf' : '-inf';
  if (Object.is(num, -0)) return '-0.0';
  const s = String(num);
  if (!s.includes('.') && !s.includes('e') && !s.includes('E')) {
    return `${s}.0`;
  }
  return s;
}

function formatRepr(obj: Omit<PyObj, 'id' | 'reprValue'>): string {
  switch (obj.typeName) {
    case 'int':
      return String(obj.numValue ?? 0);
    case 'float':
      return formatPythonFloat(obj.numValue ?? 0);
    case 'bool':
      return obj.boolValue ? 'True' : 'False';
    case 'NoneType':
      return 'None';
    case 'str': {
      const text = obj.strValue ?? '';
      return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    }
  }
}

function formatPrintArg(obj: PyObj): string {
  if (obj.typeName === 'str') return obj.strValue ?? '';
  return obj.reprValue;
}

function stripOuterParens(expr: string): string {
  const trimmed = expr.trim();
  if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
    let depth = 0;
    let inQuote: string | null = null;
    for (let i = 0; i < trimmed.length; i += 1) {
      const ch = trimmed[i];
      if (inQuote) {
        if (ch === '\\') {
          i += 1;
          continue;
        }
        if (ch === inQuote) inQuote = null;
      } else {
        if (ch === '"' || ch === "'") inQuote = ch;
        else if (ch === '(') depth += 1;
        else if (ch === ')') {
          depth -= 1;
          if (depth === 0 && i < trimmed.length - 1) {
            return trimmed;
          }
        }
      }
    }
    if (depth === 0) {
      return trimmed.slice(1, -1).trim();
    }
  }
  return trimmed;
}

function parseLiteralToken(
  token: string,
): Omit<PyObj, 'id' | 'reprValue'> | null {
  const t = token.trim();
  if (!t) return null;
  if (t === 'True') return { typeName: 'bool', boolValue: true, numValue: 1 };
  if (t === 'False') return { typeName: 'bool', boolValue: false, numValue: 0 };
  if (t === 'None') return { typeName: 'NoneType' };

  if (
    (t.startsWith('"') && t.endsWith('"') && t.length >= 2) ||
    (t.startsWith("'") && t.endsWith("'") && t.length >= 2)
  ) {
    const quote = t[0];
    const inner = t.slice(1, -1);
    let out = '';
    for (let i = 0; i < inner.length; i += 1) {
      const ch = inner[i];
      if (ch === '\\' && i + 1 < inner.length) {
        const next = inner[i + 1];
        if (next === 'n') out += '\n';
        else if (next === 't') out += '\t';
        else if (next === '\\') out += '\\';
        else if (next === quote) out += quote;
        else out += ch + next;
        i += 1;
      } else if (ch === quote) {
        return null;
      } else {
        out += ch;
      }
    }
    return { typeName: 'str', strValue: out };
  }

  if (/^[+-]?(0|[1-9][0-9]*)$/.test(t)) {
    return { typeName: 'int', numValue: Number.parseInt(t, 10) };
  }

  if (/^[+-]?(\d+\.\d*|\.\d+)([eE][+-]?\d+)?$/.test(t) || /^[+-]?\d+[eE][+-]?\d+$/.test(t)) {
    const val = Number.parseFloat(t);
    if (!Number.isNaN(val)) {
      return { typeName: 'float', numValue: val };
    }
  }

  return null;
}

function splitTopLevelOperator(expr: string, op: '==' | '+' | '-'): [string, string] | null {
  let inQuote: string | null = null;
  let depth = 0;
  for (let i = 0; i < expr.length; i += 1) {
    const ch = expr[i];
    if (inQuote) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === inQuote) inQuote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
      continue;
    }
    if (ch === '(') {
      depth += 1;
      continue;
    }
    if (ch === ')') {
      depth -= 1;
      continue;
    }
    if (depth !== 0) continue;

    if (op === '==' && expr.slice(i, i + 2) === '==') {
      return [expr.slice(0, i).trim(), expr.slice(i + 2).trim()];
    }
    if ((op === '+' || op === '-') && ch === op && i > 0) {
      // Avoid matching unary sign right after another operator or start
      const prevNonSpace = expr.slice(0, i).trim().slice(-1);
      if (prevNonSpace && prevNonSpace !== '=' && prevNonSpace !== '+' && prevNonSpace !== '-') {
        return [expr.slice(0, i).trim(), expr.slice(i + 1).trim()];
      }
    }
  }
  return null;
}

function splitTopLevelArgs(argStr: string): string[] {
  const args: string[] = [];
  let inQuote: string | null = null;
  let depth = 0;
  let start = 0;
  for (let i = 0; i < argStr.length; i += 1) {
    const ch = argStr[i];
    if (inQuote) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === inQuote) inQuote = null;
      continue;
    }
    if (ch === '"' || ch === "'") inQuote = ch;
    else if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    else if (ch === ',' && depth === 0) {
      args.push(argStr.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = argStr.slice(start).trim();
  if (tail) args.push(tail);
  return args;
}

function pythonEqual(a: PyObj, b: PyObj): boolean {
  const isNumeric = (o: PyObj) =>
    o.typeName === 'int' || o.typeName === 'float' || o.typeName === 'bool';
  if (isNumeric(a) && isNumeric(b)) {
    return (a.numValue ?? 0) === (b.numValue ?? 0);
  }
  if (a.typeName === 'str' && b.typeName === 'str') {
    return a.strValue === b.strValue;
  }
  if (a.typeName === 'NoneType' && b.typeName === 'NoneType') {
    return true;
  }
  return false;
}

function simulateScript(lines: string[]): { steps: SimStep[]; parseError: string | null } {
  const env = new Map<string, string>(); // varName -> objectId
  const objects = new Map<string, PyObj>();
  let nextObjIdx = 1;
  const stdoutLines: string[] = [];
  const steps: SimStep[] = [];

  const allocObject = (draft: Omit<PyObj, 'id' | 'reprValue'>): PyObj => {
    const id = `val_${nextObjIdx++}`;
    const obj: PyObj = {
      ...draft,
      id,
      reprValue: formatRepr(draft),
    };
    objects.set(id, obj);
    return obj;
  };

  const resolveAtom = (
    raw: string,
  ): { ok: true; obj: PyObj; isExistingAlias: boolean; sourceName?: string } | { ok: false; error: string } => {
    const cleaned = stripOuterParens(raw);
    const lit = parseLiteralToken(cleaned);
    if (lit) {
      return { ok: true, obj: allocObject(lit), isExistingAlias: false };
    }
    if (VALID_IDENT_RE.test(cleaned) && !RESERVED_WORDS.has(cleaned)) {
      const existingId = env.get(cleaned);
      if (!existingId) {
        return { ok: false, error: `NameError: name '${cleaned}' is not defined` };
      }
      const existingObj = objects.get(existingId);
      if (!existingObj) {
        return { ok: false, error: `Internal lookup error for '${cleaned}'` };
      }
      return { ok: true, obj: existingObj, isExistingAlias: true, sourceName: cleaned };
    }
    return {
      ok: false,
      error: `Unsupported expression "${cleaned}". Use literals (int, float, str, bool, None), variable names, +, -, or ==.`,
    };
  };

  const evalRhs = (
    rawExpr: string,
  ):
    | { ok: true; obj: PyObj; kind: 'literal' | 'alias' | 'arith' | 'eq'; detail: string; aliasSource?: string }
    | { ok: false; error: string } => {
    const expr = stripOuterParens(rawExpr);

    const eqParts = splitTopLevelOperator(expr, '==');
    if (eqParts) {
      const left = resolveAtom(eqParts[0]);
      if (!left.ok) return left;
      const right = resolveAtom(eqParts[1]);
      if (!right.ok) return right;
      const eqResult = pythonEqual(left.obj, right.obj);
      const created = allocObject({
        typeName: 'bool',
        boolValue: eqResult,
        numValue: eqResult ? 1 : 0,
      });
      return {
        ok: true,
        obj: created,
        kind: 'eq',
        detail: `Evaluates \`${left.obj.reprValue} == ${right.obj.reprValue}\` (${left.obj.typeName} vs ${right.obj.typeName}) -> \`${created.reprValue}\` (\`bool\`).`,
      };
    }

    const plusParts = splitTopLevelOperator(expr, '+');
    const minusParts = plusParts ? null : splitTopLevelOperator(expr, '-');
    const arithParts = plusParts ?? minusParts;
    if (arithParts) {
      const op = plusParts ? '+' : '-';
      const left = resolveAtom(arithParts[0]);
      if (!left.ok) return left;
      const right = resolveAtom(arithParts[1]);
      if (!right.ok) return right;

      if (op === '+' && left.obj.typeName === 'str' && right.obj.typeName === 'str') {
        const created = allocObject({
          typeName: 'str',
          strValue: `${left.obj.strValue ?? ''}${right.obj.strValue ?? ''}`,
        });
        return {
          ok: true,
          obj: created,
          kind: 'arith',
          detail: `Concatenates strings into a new \`str\` object ${created.reprValue}.`,
        };
      }

      const isNum = (o: PyObj) =>
        o.typeName === 'int' || o.typeName === 'float' || o.typeName === 'bool';
      if (!isNum(left.obj) || !isNum(right.obj)) {
        return {
          ok: false,
          error: `TypeError: unsupported operand type(s) for ${op}: '${left.obj.typeName}' and '${right.obj.typeName}'`,
        };
      }

      const lVal = left.obj.numValue ?? 0;
      const rVal = right.obj.numValue ?? 0;
      const resultNum = op === '+' ? lVal + rVal : lVal - rVal;
      const resultType: PyTypeName =
        left.obj.typeName === 'float' || right.obj.typeName === 'float' ? 'float' : 'int';
      const created = allocObject({ typeName: resultType, numValue: resultNum });
      return {
        ok: true,
        obj: created,
        kind: 'arith',
        detail: `Computes \`${left.obj.reprValue} ${op} ${right.obj.reprValue}\` -> new \`${resultType}\` object \`${created.reprValue}\`.`,
      };
    }

    const atom = resolveAtom(expr);
    if (!atom.ok) return atom;
    if (atom.isExistingAlias) {
      return {
        ok: true,
        obj: atom.obj,
        kind: 'alias',
        aliasSource: atom.sourceName,
        detail: `Attaches label directly to the existing \`${atom.obj.typeName}\` object \`${atom.obj.reprValue}\` currently bound to \`${atom.sourceName}\` (shared reference, no copy).`,
      };
    }
    return {
      ok: true,
      obj: atom.obj,
      kind: 'literal',
      detail: `Creates a \`${atom.obj.typeName}\` value object \`${atom.obj.reprValue}\` and binds the name to it.`,
    };
  };

  for (let idx = 0; idx < lines.length; idx += 1) {
    const rawLine = lines[idx].trim();
    if (!rawLine || rawLine.startsWith('#')) continue;

    const beforeBindings: BindingSnapshot[] = Array.from(env.entries()).map(([name, objectId]) => ({
      name,
      objectId,
    }));

    const printMatch = rawLine.match(/^print\((.*)\)$/);
    if (printMatch) {
      const argExprs = splitTopLevelArgs(printMatch[1]);
      const printedParts: string[] = [];
      let err: string | null = null;
      for (const argExpr of argExprs) {
        const res = evalRhs(argExpr);
        if (!res.ok) {
          err = res.error;
          break;
        }
        printedParts.push(formatPrintArg(res.obj));
      }

      const lineOut = err ? null : printedParts.join(' ');
      if (lineOut !== null) stdoutLines.push(lineOut);

      const activeIds = new Set(env.values());
      const afterObjects = Array.from(objects.values()).filter(
        (o) => activeIds.has(o.id) || beforeBindings.some((b) => b.objectId === o.id),
      );

      steps.push({
        lineNumber: idx + 1,
        statement: rawLine,
        explanation: err
          ? `Execution stopped: \`${err}\``
          : `Evaluates arguments and writes \`${lineOut}\` to stdout without changing any namespace bindings.`,
        beforeBindings,
        afterBindings: beforeBindings.map((b) => ({ ...b })),
        afterObjects,
        changedVar: null,
        previousValueRepr: null,
        newValueRepr: null,
        newType: null,
        createdObjectId: null,
        stdoutDelta: lineOut,
        stdoutSoFar: [...stdoutLines],
        errorMessage: err,
        predictionOptions: [
          {
            id: 'p-stdout',
            label: `Writes "${lineOut ?? 'error'}" to stdout; namespace bindings stay unchanged`,
            isCorrect: true,
          },
          {
            id: 'p-mutate',
            label: 'Converts printed variables into strings in the namespace',
            isCorrect: false,
          },
          {
            id: 'p-clear',
            label: 'Unbinds the printed variable names after printing',
            isCorrect: false,
          },
        ],
      });

      if (err) {
        return { steps, parseError: null };
      }
      continue;
    }

    // Assignment: lhs = rhs (not ==)
    const assignMatch = rawLine.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=(?!=)\s*(.+)$/);
    if (!assignMatch) {
      return {
        steps,
        parseError: `Line ${idx + 1} ("${rawLine}"): Expected \`name = expression\` or \`print(...)\`.`,
      };
    }

    const lhs = assignMatch[1];
    if (RESERVED_WORDS.has(lhs)) {
      return {
        steps,
        parseError: `Line ${idx + 1}: "${lhs}" is a reserved Python keyword and cannot be a variable name.`,
      };
    }

    const rhsRaw = assignMatch[2].trim();
    const prevObjId = env.get(lhs);
    const prevObj = prevObjId ? objects.get(prevObjId) : undefined;
    const evalRes = evalRhs(rhsRaw);

    if (!evalRes.ok) {
      const activeIds = new Set(env.values());
      const afterObjects = Array.from(objects.values()).filter((o) => activeIds.has(o.id));
      steps.push({
        lineNumber: idx + 1,
        statement: rawLine,
        explanation: `Python raises \`${evalRes.error}\` before binding \`${lhs}\`.`,
        beforeBindings,
        afterBindings: beforeBindings.map((b) => ({ ...b })),
        afterObjects,
        changedVar: null,
        previousValueRepr: prevObj?.reprValue ?? null,
        newValueRepr: null,
        newType: null,
        createdObjectId: null,
        stdoutDelta: null,
        stdoutSoFar: [...stdoutLines],
        errorMessage: evalRes.error,
        predictionOptions: [
          { id: 'p-err', label: `Raises ${evalRes.error.split(':')[0]}`, isCorrect: true },
          { id: 'p-none', label: `Binds ${lhs} to None`, isCorrect: false },
          { id: 'p-str', label: `Binds ${lhs} to "${rhsRaw}"`, isCorrect: false },
        ],
      });
      return { steps, parseError: null };
    }

    // Check which other variables currently point to prevObjId (for explanation clarity)
    const sharedWithPrev = prevObjId
      ? beforeBindings.filter((b) => b.name !== lhs && b.objectId === prevObjId).map((b) => b.name)
      : [];

    env.set(lhs, evalRes.obj.id);
    const afterBindings: BindingSnapshot[] = Array.from(env.entries()).map(([name, objectId]) => ({
      name,
      objectId,
    }));

    const referencedOrRecent = new Set<string>([
      ...env.values(),
      ...(prevObjId ? [prevObjId] : []),
    ]);
    const afterObjects = Array.from(objects.values()).filter((o) => referencedOrRecent.has(o.id));

    let explanation = evalRes.detail;
    if (prevObj) {
      if (sharedWithPrev.length > 0) {
        explanation = `Moves ONLY label \`${lhs}\` from \`${prevObj.reprValue}\` to \`${evalRes.obj.reprValue}\` (\`${evalRes.obj.typeName}\`). Alias ${sharedWithPrev.map((n) => `\`${n}\``).join(', ')} remains bound to \`${prevObj.reprValue}\`.`;
      } else {
        explanation = `Rebinds \`${lhs}\` from \`${prevObj.reprValue}\` to \`${evalRes.obj.reprValue}\` (\`${evalRes.obj.typeName}\`).`;
      }
    } else if (evalRes.kind === 'alias' && evalRes.aliasSource) {
      explanation = `Binds \`${lhs}\` to the exact same \`${evalRes.obj.typeName}\` object \`${evalRes.obj.reprValue}\` as \`${evalRes.aliasSource}\`.`;
    }

    // Deterministic prediction choices for upcoming step
    const otherAliases = afterBindings
      .filter((b) => b.name !== lhs && (prevObjId ? b.objectId === prevObjId : false))
      .map((b) => b.name);

    const predictionOptions: SimStep['predictionOptions'] = prevObj && otherAliases.length > 0
      ? [
          {
            id: 'p-rebind-only',
            label: `Moves only ${lhs} -> ${evalRes.obj.reprValue} (${evalRes.obj.typeName}); ${otherAliases.join(', ')} stays ${prevObj.reprValue}`,
            isCorrect: true,
          },
          {
            id: 'p-mutate-alias',
            label: `Updates both ${lhs} and ${otherAliases[0]} to ${evalRes.obj.reprValue}`,
            isCorrect: false,
          },
          {
            id: 'p-no-change',
            label: `Keeps ${lhs} at ${prevObj.reprValue} without rebinding`,
            isCorrect: false,
          },
        ]
      : evalRes.kind === 'eq'
        ? [
            {
              id: 'p-eq-correct',
              label: `Binds ${lhs} to ${evalRes.obj.reprValue} (bool)`,
              isCorrect: true,
            },
            {
              id: 'p-eq-opposite',
              label: `Binds ${lhs} to ${evalRes.obj.boolValue ? 'False' : 'True'} (bool)`,
              isCorrect: false,
            },
            {
              id: 'p-eq-coerce',
              label: `Assigns the right-hand value directly into ${lhs}`,
              isCorrect: false,
            },
          ]
        : [
            {
              id: 'p-bind-correct',
              label: `Binds ${lhs} -> ${evalRes.obj.reprValue} (${evalRes.obj.typeName})`,
              isCorrect: true,
            },
            {
              id: 'p-bind-wrong-type',
              label: `Binds ${lhs} -> ${evalRes.obj.typeName === 'str' ? 'int' : 'str'} value`,
              isCorrect: false,
            },
            {
              id: 'p-bind-error',
              label: `Raises a NameError or TypeError`,
              isCorrect: false,
            },
          ];

    // Rotate prediction options deterministically by line index so correct option isn't always first
    const rotated = predictionOptions.map(
      (_, i) => predictionOptions[(i + idx) % predictionOptions.length],
    );

    steps.push({
      lineNumber: idx + 1,
      statement: rawLine,
      explanation,
      beforeBindings,
      afterBindings,
      afterObjects,
      changedVar: lhs,
      previousValueRepr: prevObj?.reprValue ?? null,
      newValueRepr: evalRes.obj.reprValue,
      newType: evalRes.obj.typeName,
      createdObjectId: evalRes.kind === 'alias' ? null : evalRes.obj.id,
      stdoutDelta: null,
      stdoutSoFar: [...stdoutLines],
      errorMessage: null,
      predictionOptions: rotated,
    });
  }

  return { steps, parseError: null };
}

function resolveInitialPresetId(defaultScenarioId?: string): string {
  if (!defaultScenarioId) return PRESET_SCENARIOS[0].id;
  if (defaultScenarioId === 'reassignment') return 'rebinding';
  if (defaultScenarioId === 'assignment_vs_comparison') return 'str_vs_int';
  const match = PRESET_SCENARIOS.find((p) => p.id === defaultScenarioId);
  return match ? match.id : PRESET_SCENARIOS[0].id;
}

export function NameBindingStepper({ defaultScenarioId }: NameBindingStepperProps) {
  const baseId = useId();
  const [presetId, setPresetId] = useState<string>(() => resolveInitialPresetId(defaultScenarioId));
  const initialPreset = PRESET_SCENARIOS.find((p) => p.id === presetId) ?? PRESET_SCENARIOS[0];
  const [lines, setLines] = useState<string[]>(() => [...initialPreset.lines]);
  const [stepIdx, setStepIdx] = useState(0);
  const [editOpen, setEditOpen] = useState(false);

  // Predict-next-line state keyed by upcoming step index
  const [predictMode, setPredictMode] = useState(true);
  const [selectedPredId, setSelectedPredId] = useState<string>('');
  const [predFeedback, setPredFeedback] = useState<{
    correct: boolean;
    message: string;
  } | null>(null);

  // Real Python verification state
  const [pyResult, setPyResult] = useState<PythonExecutionResult | null>(null);
  const [pyBusy, setPyBusy] = useState(false);
  const isBusyRef = useRef(false);
  const runTokenRef = useRef(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const predOptionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const preset = PRESET_SCENARIOS.find((p) => p.id === presetId) ?? PRESET_SCENARIOS[0];
  const { steps, parseError } = useMemo(() => simulateScript(lines), [lines]);
  const safeIdx = steps.length > 0 ? Math.min(stepIdx, steps.length - 1) : 0;
  const activeStep = steps[safeIdx] ?? null;
  const upcomingStep = safeIdx + 1 < steps.length ? steps[safeIdx + 1] : null;

  useEffect(() => {
    setSelectedPredId('');
    setPredFeedback(null);
  }, [presetId]);

  const goToStep = (nextIdx: number) => {
    setStepIdx(nextIdx);
    setSelectedPredId('');
    setPredFeedback(null);
  };

  const selectPreset = (nextId: string) => {
    const found = PRESET_SCENARIOS.find((p) => p.id === nextId) ?? PRESET_SCENARIOS[0];
    setPresetId(found.id);
    setLines([...found.lines]);
    setStepIdx(0);
    setPyResult(null);
    setPredFeedback(null);
    setSelectedPredId('');
  };

  const handleReset = () => {
    setLines([...preset.lines]);
    setStepIdx(0);
    setPyResult(null);
    setPredFeedback(null);
    setSelectedPredId('');
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % PRESET_SCENARIOS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + PRESET_SCENARIOS.length) % PRESET_SCENARIOS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = PRESET_SCENARIOS.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      selectPreset(PRESET_SCENARIOS[nextIdx].id);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  const handleLineKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === 'ArrowDown' && idx + 1 < steps.length) {
      e.preventDefault();
      goToStep(idx + 1);
      lineRefs.current[idx + 1]?.focus();
    } else if (e.key === 'ArrowUp' && idx > 0) {
      e.preventDefault();
      goToStep(idx - 1);
      lineRefs.current[idx - 1]?.focus();
    }
  };

  const handlePredKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (!upcomingStep) return;
    const opts = upcomingStep.predictionOptions;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      nextIdx = (idx + 1) % opts.length;
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + opts.length) % opts.length;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      setSelectedPredId(opts[nextIdx].id);
      predOptionRefs.current[nextIdx]?.focus();
    }
  };

  const handleStepForward = () => {
    if (!upcomingStep) return;
    const pickedId = selectedPredId;
    setStepIdx((i) => Math.min(steps.length - 1, i + 1));
    setSelectedPredId('');
    if (predictMode && pickedId) {
      const picked = upcomingStep.predictionOptions.find((o) => o.id === pickedId);
      if (picked) {
        setPredFeedback({
          correct: picked.isCorrect,
          message: picked.isCorrect
            ? 'Prediction matched the Python 3 state transition.'
            : `Not quite — Python actually performed: ${
                upcomingStep.predictionOptions.find((o) => o.isCorrect)?.label ?? ''
              }`,
        });
      } else {
        setPredFeedback(null);
      }
      return;
    }
    setPredFeedback(null);
  };

  const handleVerifyInPython = async () => {
    if (isBusyRef.current) return;
    const token = ++runTokenRef.current;
    isBusyRef.current = true;
    setPyBusy(true);
    try {
      const res = await sharedPythonRuntime.runCode(lines.join('\n'), {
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

  // Compute SVG layout coordinates deterministically
  const svgMetrics = useMemo(() => {
    const bindings = activeStep?.afterBindings ?? [];
    const objs = activeStep?.afterObjects ?? [];
    const rowCount = Math.max(bindings.length, objs.length, 1);
    const rowH = 52;
    const topPad = 42;
    const height = topPad + rowCount * rowH + 18;
    const nameX = 16;
    const nameW = 196;
    const objX = 408;
    const objW = 216;
    const objPosMap = new Map<string, { y: number; obj: PyObj }>();
    objs.forEach((obj, i) => {
      objPosMap.set(obj.id, { y: topPad + i * rowH + 18, obj });
    });
    return { bindings, objs, rowH, topPad, height, nameX, nameW, objX, objW, objPosMap };
  }, [activeStep]);

  return (
    <div className="visual-frame" data-testid="name-binding-stepper">
      <div className="visual-toolbar">
        <div
          style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}
          role="tablist"
          aria-label="Name-binding preset scenarios"
        >
          {PRESET_SCENARIOS.map((sc, idx) => {
            const isSelected = sc.id === preset.id;
            return (
              <button
                key={sc.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`${baseId}-tab-${sc.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`${baseId}-panel-${sc.id}`}
                tabIndex={isSelected ? 0 : -1}
                className={`btn btn-sm ${isSelected ? 'btn-primary' : ''}`}
                onClick={() => selectPreset(sc.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
              >
                {sc.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-1)' }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => goToStep(Math.max(0, safeIdx - 1))}
            disabled={safeIdx === 0 || steps.length === 0}
          >
            <ChevronLeft size={14} aria-hidden="true" />
            <span>Back</span>
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={handleStepForward}
            disabled={!upcomingStep || (predictMode && !selectedPredId)}
            title={
              predictMode && upcomingStep && !selectedPredId
                ? 'Choose a prediction for the next line or turn off Predict Next State'
                : 'Step forward to next line'
            }
          >
            <span>{predictMode && selectedPredId ? 'Check & Next' : 'Next'}</span>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleReset}
            aria-label="Reset script and step to line 1"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      <div
        className="visual-body"
        role="tabpanel"
        id={`${baseId}-panel-${preset.id}`}
        aria-labelledby={`${baseId}-tab-${preset.id}`}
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
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', alignItems: 'center' }}>
            <span className="badge badge-accent">
              Deterministic Simulation (matches Python 3 semantics)
            </span>
            <span className="badge tabular" data-testid="name-binding-step-counter">
              Step {steps.length > 0 ? safeIdx + 1 : 0} / {steps.length}
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-sm"
              aria-pressed={predictMode}
              onClick={() => setPredictMode((p) => !p)}
            >
              <span>Predict Before Step: {predictMode ? 'On' : 'Off'}</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              aria-expanded={editOpen}
              onClick={() => setEditOpen((o) => !o)}
            >
              <Edit3 size={13} aria-hidden="true" />
              <span>{editOpen ? 'Close Line Editor' : 'Edit Values / Names'}</span>
            </button>
          </div>
        </div>

        <p style={{ margin: 0, fontSize: '0.88rem' }}>
          <InlineCodeText text={preset.description} />
        </p>

        {/* Safe constrained line editor */}
        {editOpen && (
          <div className="panel-recessed" aria-label="Safe Python line editor">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 'var(--space-2)',
                marginBottom: 'var(--space-2)',
              }}
            >
              <span className="telemetry-label">
                Constrained Line Editor (literals, aliases, +, -, ==, print)
              </span>
              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={lines.length >= 7}
                  onClick={() => {
                    setLines((prev) => [...prev, 'x = 0']);
                    setPyResult(null);
                  }}
                >
                  + Add Line
                </button>
                <button type="button" className="btn btn-sm" onClick={handleReset}>
                  Restore Preset
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {lines.map((lineText, idx) => (
                <div
                  key={idx}
                  style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}
                >
                  <label
                    htmlFor={`${baseId}-line-${idx}`}
                    className="mono"
                    style={{ fontSize: '0.76rem', color: 'var(--text-muted)', minWidth: '28px' }}
                  >
                    L{idx + 1}
                  </label>
                  <input
                    id={`${baseId}-line-${idx}`}
                    type="text"
                    className="text-input mono"
                    style={{ fontSize: '0.84rem' }}
                    value={lineText}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLines((prev) => prev.map((l, i) => (i === idx ? val : l)));
                      goToStep(0);
                      setPyResult(null);
                    }}
                  />
                  {lines.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      aria-label={`Remove line ${idx + 1}`}
                      onClick={() => {
                        setLines((prev) => prev.filter((_, i) => i !== idx));
                        goToStep(0);
                        setPyResult(null);
                      }}
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {parseError && (
          <div className="callout callout-fail" role="alert">
            <div className="callout-title">Constrained Parser Notice</div>
            <p style={{ margin: 0, fontSize: '0.86rem' }}>{parseError}</p>
          </div>
        )}

        {/* Code Trace + SVG Binding Diagram */}
        <div className="grid-2" style={{ alignItems: 'start' }}>
          {/* Left: Highlighted script lines + Predict Next Line */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            <div className="panel-recessed" style={{ padding: 'var(--space-2)' }}>
              <div className="telemetry-label" style={{ padding: '0.2rem 0.45rem 0.4rem' }}>
                Script Execution (ArrowUp / ArrowDown to step)
              </div>
              {steps.map((s, idx) => {
                const isActive = idx === safeIdx;
                return (
                  <button
                    key={`${s.lineNumber}-${idx}`}
                    ref={(el) => {
                      lineRefs.current[idx] = el;
                    }}
                    type="button"
                    className={`trace-code-line ${isActive ? 'active' : ''}`}
                    onClick={() => goToStep(idx)}
                    onKeyDown={(e) => handleLineKeyDown(e, idx)}
                    aria-current={isActive ? 'step' : undefined}
                  >
                    <span style={{ color: isActive ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                      {isActive ? '▶' : ''} {s.lineNumber}
                    </span>
                    <code>{s.statement}</code>
                  </button>
                );
              })}
            </div>

            {predictMode && upcomingStep && (
              <div
                className="panel-recessed"
                aria-label={`Predict effect of line ${upcomingStep.lineNumber}`}
              >
                <div className="telemetry-label" style={{ marginBottom: '0.35rem' }}>
                  Predict Next Line (L{upcomingStep.lineNumber}): <code>{upcomingStep.statement}</code>
                </div>
                <div
                  className="choice-list"
                  role="radiogroup"
                  aria-label="Predicted next state transition"
                >
                  {upcomingStep.predictionOptions.map((opt, optIdx) => {
                    const checked = selectedPredId === opt.id;
                    const rovingIdx = Math.max(
                      0,
                      upcomingStep.predictionOptions.findIndex((o) => o.id === selectedPredId),
                    );
                    return (
                      <button
                        key={opt.id}
                        ref={(el) => {
                          predOptionRefs.current[optIdx] = el;
                        }}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        tabIndex={optIdx === rovingIdx ? 0 : -1}
                        className={`choice-option ${checked ? 'selected' : ''}`}
                        style={{ padding: '0.45rem 0.65rem', fontSize: '0.82rem' }}
                        onClick={() => setSelectedPredId(opt.id)}
                        onKeyDown={(e) => handlePredKeyDown(e, optIdx)}
                      >
                        <span className="mono">{checked ? '●' : '○'}</span>
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {predFeedback && (
              <div
                className={`callout ${predFeedback.correct ? 'callout-note' : 'callout-caution'}`}
                aria-live="polite"
              >
                <div
                  className="callout-title"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                >
                  {predFeedback.correct ? (
                    <CheckCircle2 size={14} color="var(--pass)" aria-hidden="true" />
                  ) : (
                    <XCircle size={14} color="var(--amber)" aria-hidden="true" />
                  )}
                  <span>{predFeedback.correct ? 'Prediction Confirmed' : 'Prediction Mismatch'}</span>
                </div>
                <p style={{ margin: 0, fontSize: '0.84rem' }}>{predFeedback.message}</p>
              </div>
            )}
          </div>

          {/* Right: SVG Namespace -> Typed Value Diagram */}
          <div className="panel-recessed" style={{ padding: 'var(--space-3)' }}>
            <div className="telemetry-label" style={{ marginBottom: 'var(--space-2)' }}>
              Namespace Labels → Typed Value Objects (SVG Model)
            </div>

            {activeStep ? (
              <svg
                viewBox={`0 0 640 ${svgMetrics.height}`}
                role="img"
                aria-label={`Namespace binding diagram at line ${activeStep.lineNumber}`}
                style={{ width: '100%', height: 'auto', overflow: 'visible' }}
              >
                <title>{`Line ${activeStep.lineNumber}: ${activeStep.statement}`}</title>
                <desc>
                  {activeStep.afterBindings
                    .map((b) => {
                      const obj = activeStep.afterObjects.find((o) => o.id === b.objectId);
                      return `${b.name} points to ${obj?.reprValue ?? ''} (${obj?.typeName ?? ''})`;
                    })
                    .join('; ')}
                </desc>
                <defs>
                  <marker
                    id={`${baseId}-arrow-default`}
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--border-strong)" />
                  </marker>
                  <marker
                    id={`${baseId}-arrow-accent`}
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent-primary)" />
                  </marker>
                </defs>

                <text
                  x={svgMetrics.nameX}
                  y={22}
                  fill="var(--text-muted)"
                  fontSize="12"
                  fontFamily="var(--font-mono)"
                  fontWeight="600"
                >
                  NAMESPACE (LABELS)
                </text>
                <text
                  x={svgMetrics.objX}
                  y={22}
                  fill="var(--text-muted)"
                  fontSize="12"
                  fontFamily="var(--font-mono)"
                  fontWeight="600"
                >
                  TYPED VALUE OBJECTS
                </text>

                {/* Connectors rendered first so labels sit cleanly on top */}
                {svgMetrics.bindings.map((binding, bIdx) => {
                  const target = svgMetrics.objPosMap.get(binding.objectId);
                  if (!target) return null;
                  const y1 = svgMetrics.topPad + bIdx * svgMetrics.rowH + 18;
                  const y2 = target.y;
                  const x1 = svgMetrics.nameX + svgMetrics.nameW;
                  const x2 = svgMetrics.objX - 4;
                  const isHighlighted = activeStep.changedVar === binding.name;
                  return (
                    <path
                      key={`edge-${binding.name}`}
                      d={`M ${x1} ${y1} C ${x1 + 78} ${y1}, ${x2 - 78} ${y2}, ${x2} ${y2}`}
                      fill="none"
                      stroke={isHighlighted ? 'var(--accent-primary)' : 'var(--border-strong)'}
                      strokeWidth={isHighlighted ? 2.5 : 1.75}
                      markerEnd={`url(#${baseId}-arrow-${isHighlighted ? 'accent' : 'default'})`}
                    />
                  );
                })}

                {/* Namespace boxes */}
                {svgMetrics.bindings.map((binding, bIdx) => {
                  const y = svgMetrics.topPad + bIdx * svgMetrics.rowH;
                  const isHighlighted = activeStep.changedVar === binding.name;
                  return (
                    <g key={`name-${binding.name}`}>
                      <rect
                        x={svgMetrics.nameX}
                        y={y}
                        width={svgMetrics.nameW}
                        height={36}
                        rx={6}
                        fill={isHighlighted ? 'var(--accent-soft)' : 'var(--bg-surface)'}
                        stroke={isHighlighted ? 'var(--accent-primary)' : 'var(--border-strong)'}
                        strokeWidth={isHighlighted ? 2 : 1}
                      />
                      <text
                        x={svgMetrics.nameX + 12}
                        y={y + 22}
                        fill="var(--text-primary)"
                        fontSize="14"
                        fontFamily="var(--font-mono)"
                        fontWeight="600"
                      >
                        {binding.name}
                      </text>
                      {isHighlighted && (
                        <text
                          x={svgMetrics.nameX + svgMetrics.nameW - 10}
                          y={y + 22}
                          textAnchor="end"
                          fill="var(--accent-primary)"
                          fontSize="11"
                          fontFamily="var(--font-mono)"
                        >
                          bound
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Typed Value Object boxes */}
                {svgMetrics.objs.map((obj, oIdx) => {
                  const y = svgMetrics.topPad + oIdx * svgMetrics.rowH;
                  const refCount = activeStep.afterBindings.filter((b) => b.objectId === obj.id).length;
                  const isOrphaned = refCount === 0;
                  const isNew = activeStep.createdObjectId === obj.id;
                  return (
                    <g key={obj.id} opacity={isOrphaned ? 0.6 : 1}>
                      <rect
                        x={svgMetrics.objX}
                        y={y}
                        width={svgMetrics.objW}
                        height={36}
                        rx={6}
                        fill={isNew ? 'var(--accent-soft)' : 'var(--bg-surface)'}
                        stroke={
                          isNew
                            ? 'var(--accent-primary)'
                            : isOrphaned
                              ? 'var(--amber)'
                              : 'var(--border-strong)'
                        }
                        strokeDasharray={isOrphaned ? '4 3' : undefined}
                        strokeWidth={isNew ? 2 : 1}
                      />
                      <text
                        x={svgMetrics.objX + 12}
                        y={y + 22}
                        fill="var(--text-primary)"
                        fontSize="13.5"
                        fontFamily="var(--font-mono)"
                        fontWeight="600"
                      >
                        {obj.reprValue}
                      </text>
                      <text
                        x={svgMetrics.objX + svgMetrics.objW - 10}
                        y={y + 22}
                        textAnchor="end"
                        fill={isOrphaned ? 'var(--amber)' : 'var(--text-muted)'}
                        fontSize="11"
                        fontFamily="var(--font-mono)"
                      >
                        {isOrphaned ? `${obj.typeName} · unref` : obj.typeName}
                      </text>
                    </g>
                  );
                })}
              </svg>
            ) : (
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Add at least one valid assignment line to visualize bindings.
              </p>
            )}
          </div>
        </div>

        {/* Before / After State Transition + Explanation */}
        {activeStep && (
          <div
            className={`callout ${activeStep.errorMessage ? 'callout-fail' : 'callout-note'}`}
            aria-live="polite"
          >
            <div className="callout-title">
              Line {activeStep.lineNumber}: {activeStep.statement}
            </div>
            <p style={{ margin: '0 0 0.45rem', fontSize: '0.88rem' }}>
              <InlineCodeText text={activeStep.explanation} />
            </p>
            {activeStep.changedVar && (
              <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-primary)' }}>
                Before → After:{' '}
                <strong>{activeStep.changedVar}</strong>:{' '}
                {activeStep.previousValueRepr ?? '(unbound)'} →{' '}
                {activeStep.newValueRepr} ({activeStep.newType})
              </div>
            )}
            {activeStep.stdoutSoFar.length > 0 && (
              <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', marginTop: '0.35rem' }}>
                Simulated stdout: {activeStep.stdoutSoFar.join(' | ')}
              </div>
            )}
          </div>
        )}

        {/* Accessible Textual State Table Equivalent */}
        {activeStep && (
          <div className="data-table-wrap">
            <table
              className="data-table"
              aria-label="Accessible textual state table of variable bindings before and after current line"
            >
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Before Line {activeStep.lineNumber}</th>
                  <th>After Line {activeStep.lineNumber}</th>
                  <th>Type</th>
                  <th>Transition</th>
                </tr>
              </thead>
              <tbody>
                {activeStep.afterBindings.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ color: 'var(--text-muted)' }}>
                      No variables bound yet.
                    </td>
                  </tr>
                ) : (
                  activeStep.afterBindings.map((b) => {
                    const obj = activeStep.afterObjects.find((o) => o.id === b.objectId);
                    const prevBinding = activeStep.beforeBindings.find((pb) => pb.name === b.name);
                    const prevObj = prevBinding
                      ? activeStep.afterObjects.find((o) => o.id === prevBinding.objectId)
                      : undefined;
                    const changed = activeStep.changedVar === b.name;
                    const transitionText = !prevBinding
                      ? 'Newly bound'
                      : changed
                        ? 'Rebound this step'
                        : 'Unchanged';
                    return (
                      <tr
                        key={b.name}
                        style={changed ? { backgroundColor: 'var(--accent-soft)' } : undefined}
                      >
                        <td>
                          <code>{b.name}</code>
                        </td>
                        <td>
                          <code>{prevObj ? prevObj.reprValue : '(unbound)'}</code>
                        </td>
                        <td>
                          <code>{obj?.reprValue ?? '?'}</code>
                        </td>
                        <td>
                          <span className="badge">{obj?.typeName ?? '?'}</span>
                        </td>
                        <td>{transitionText}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Verify in Real Python (Pyodide) */}
        <div
          className="panel-recessed"
          style={{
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
            <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <Terminal size={13} aria-hidden="true" />
              Real Browser Python 3 Verification
            </span>

            <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={handleVerifyInPython}
                disabled={pyBusy || lines.every((l) => !l.trim())}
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
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>
                Pyodide status: {pyResult.status} · {pyResult.durationMs} ms
              </div>
              {pyResult.stdout ? (
                <div>{pyResult.stdout}</div>
              ) : (
                !pyResult.stderr && (
                  <div style={{ color: 'var(--text-muted)' }}>
                    (No stdout produced — add a <code>print(...)</code> line to display values.)
                  </div>
                )
              )}
              {pyResult.stderr && <div style={{ color: 'var(--fail)' }}>{pyResult.stderr}</div>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
