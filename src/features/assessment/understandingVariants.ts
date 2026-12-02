import type { LessonPack, MechanismCheckItem } from '@curriculum/schemas/lesson.schema';
import {
  getResolvedMechanismVariant,
  getResolvedPredictionVariant,
} from '@curriculum/index';

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createMulberry32(seed: string): () => number {
  let a = hashSeed(seed) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function parseVariantNumber(variantId: string): number {
  const m = /^v(\d+)$/.exec(variantId);
  return m ? Number(m[1]) : 4;
}

function rotateOptions<T>(items: T[], offset: number): T[] {
  const n = items.length;
  const shift = ((offset % n) + n) % n;
  return items.map((_, i) => items[(i + shift) % n]);
}

/**
 * Selects the next unseen variant ID for a prediction or mechanism understanding check.
 * Once all authored variants are exhausted, advances cleanly to `v4`, `v5`, ... so
 * learners can keep practicing with fresh equivalent prompts without ever resetting progress.
 */
export function getNextFreshVariantId({
  authoredVariantIds,
  attemptedVariantIds,
  activeVariantId,
  excludeV1 = false,
}: {
  authoredVariantIds: string[];
  attemptedVariantIds: Iterable<string>;
  activeVariantId: string;
  excludeV1?: boolean;
}): string {
  const blocked = new Set(attemptedVariantIds);
  blocked.add(activeVariantId);
  if (excludeV1) {
    blocked.add('v1');
  }

  const nextAuthored = authoredVariantIds.find((vid) => !blocked.has(vid));
  if (nextAuthored) {
    return nextAuthored;
  }

  let maxNum = 1;
  for (const vid of [...authoredVariantIds, ...blocked]) {
    const m = /^v(\d+)$/.exec(vid);
    if (m) {
      maxNum = Math.max(maxNum, Number(m[1]));
    }
  }
  return `v${maxNum + 1}`;
}

const PREDICTION_VAR_TUPLES: ReadonlyArray<[string, string, string, string, string]> = [
  ['raw_reading', 'cutoff', 'same_check', 'metric', 'initial_val'],
  ['raw_metric', 'target', 'is_equal', 'reading', 'snapshot'],
  ['raw_input', 'bound', 'matches', 'value', 'kept'],
  ['raw_count', 'limit', 'equal_check', 'total', 'anchor'],
  ['raw_level', 'cap', 'same_type', 'level', 'saved_level'],
];

const PREDICTION_BASES = [18, 22, 26, 32, 36, 42, 46, 52, 56, 62, 68, 74, 78, 82, 88, 94];
const PREDICTION_DELTAS = [4, 6, 8, 9, 11, 12];

export function resolvePredictionVariant(
  challenge: LessonPack['predictionChallenge'],
  variantId = 'v1',
  seed = 'default',
): ReturnType<typeof getResolvedPredictionVariant> {
  if (
    variantId === 'v1' ||
    challenge.variants?.some((v) => v.variantId === variantId)
  ) {
    return getResolvedPredictionVariant(challenge, variantId);
  }

  const vNum = parseVariantNumber(variantId);
  const rng = createMulberry32(`${seed}:${challenge.id}:${variantId}`);
  const tupleIdx = (vNum + Math.floor(rng() * PREDICTION_VAR_TUPLES.length)) % PREDICTION_VAR_TUPLES.length;
  const [rawVar, limitVar, cmpVar, valVar, savedVar] = PREDICTION_VAR_TUPLES[tupleIdx];

  const baseIdx = (vNum * 5 + Math.floor(rng() * PREDICTION_BASES.length)) % PREDICTION_BASES.length;
  const base = PREDICTION_BASES[baseIdx];
  const delta = PREDICTION_DELTAS[(vNum + Math.floor(rng() * PREDICTION_DELTAS.length)) % PREDICTION_DELTAS.length];

  const useFloat = (vNum + Math.floor(rng() * 2)) % 2 === 0;
  const useSub = Math.floor(rng() * 2) === 1;
  const op = useSub ? '-' : '+';
  const updated = useSub ? base - delta : base + delta;

  const convFn = useFloat ? 'float' : 'int';
  const baseStr = useFloat ? `${base}.0` : `${base}`;
  const updatedStr = useFloat ? `${updated}.0` : `${updated}`;
  const deltaLiteral = useFloat ? `${delta}.0` : `${delta}`;
  const typeName = useFloat ? 'float' : 'int';
  const otherBaseStr = useFloat ? `${base}` : `${base}.0`;
  const otherTypeName = useFloat ? 'int' : 'float';

  const code = [
    `${rawVar} = "${base}"`,
    `${limitVar} = ${base}`,
    `${cmpVar} = (${rawVar} == ${limitVar})`,
    `${valVar} = ${convFn}(${rawVar})`,
    `${savedVar} = ${valVar}`,
    `${valVar} = ${valVar} ${op} ${deltaLiteral}`,
    `print(${cmpVar}, ${savedVar}, type(${valVar}).__name__)`,
  ].join('\n');

  const actualOutput = `False ${baseStr} ${typeName}`;
  const rawChoices = [
    { text: actualOutput, isCorrect: true },
    { text: `False ${updatedStr} ${typeName}`, isCorrect: false },
    { text: `True ${updatedStr} ${typeName}`, isCorrect: false },
    { text: `False ${otherBaseStr} ${otherTypeName}`, isCorrect: false },
  ];

  const rotated = rotateOptions(rawChoices, Math.floor(rng() * rawChoices.length));
  const optionIds = ['opt-a', 'opt-b', 'opt-c', 'opt-d'] as const;
  const options = rotated.map((c, idx) => ({
    id: optionIds[idx],
    label: c.text,
    outputText: c.text,
  }));
  const correctOptionId = optionIds[rotated.findIndex((c) => c.isCorrect)];

  return {
    variantId,
    title: `Equivalent Understanding Check (${variantId}): Rebinding After Conversion`,
    prompt: 'Read these 7 lines carefully and predict the exact printed stdout line.',
    code,
    options,
    correctOptionId,
    actualOutput,
    explanation: `\`"${base}" == ${base}\` compares \`str\` to \`int\` (\`False\`), \`${convFn}("${base}")\` returns \`${baseStr}\`, \`${savedVar} = ${valVar}\` keeps \`${baseStr}\` while \`${valVar} = ${valVar} ${op} ${deltaLiteral}\` rebinds only \`${valVar}\` to \`${updatedStr}\` (\`${typeName}\`).`,
  };
}

const CONVERSION_CASES = [
  { useFloat: true, rawVar: 'raw_num', parsedVar: 'num_val', cmpVar: 'same_val', val: '36.5' },
  { useFloat: false, rawVar: 'raw_tag', parsedVar: 'int_val', cmpVar: 'matched', val: '28' },
  { useFloat: true, rawVar: 'raw_score', parsedVar: 'score_val', cmpVar: 'is_eq', val: '54.25' },
  { useFloat: false, rawVar: 'raw_qty', parsedVar: 'qty_val', cmpVar: 'same_qty', val: '43' },
  { useFloat: true, rawVar: 'raw_mass', parsedVar: 'mass_val', cmpVar: 'eq_flag', val: '17.5' },
] as const;

const REBIND_VAR_PAIRS: ReadonlyArray<[string, string]> = [
  ['origin', 'probe'],
  ['saved', 'active'],
  ['first_val', 'next_val'],
  ['anchor', 'runner'],
  ['locked_v', 'moving_v'],
];

const REBIND_BASES = [28, 34, 42, 64, 72, 86];
const REBIND_DELTAS = [5, 7, 9, 11, 13];

export function resolveMechanismVariant(
  item: MechanismCheckItem,
  baseCodeSnippet: string | undefined,
  variantId = 'v1',
  seed = 'default',
): ReturnType<typeof getResolvedMechanismVariant> {
  if (
    variantId === 'v1' ||
    item.variants?.some((v) => v.variantId === variantId)
  ) {
    return getResolvedMechanismVariant(item, baseCodeSnippet, variantId);
  }

  const vNum = parseVariantNumber(variantId);
  const rng = createMulberry32(`${seed}:${item.id}:${variantId}`);
  const isConversionCheck =
    item.id === 'M01-L01-MECH-OBJ5' ||
    Boolean(baseCodeSnippet && /(?:float|int)\(/.test(baseCodeSnippet) && baseCodeSnippet.includes('=='));

  const optionIds = ['a', 'b', 'c'] as const;

  if (isConversionCheck) {
    const pick =
      CONVERSION_CASES[(vNum + Math.floor(rng() * CONVERSION_CASES.length)) % CONVERSION_CASES.length];
    const fn = pick.useFloat ? 'float' : 'int';
    const typeName = fn;
    const codeSnippet = [
      `${pick.rawVar} = " ${pick.val} "`,
      `${pick.parsedVar} = ${fn}(${pick.rawVar})`,
      `${pick.cmpVar} = (${pick.rawVar} == ${pick.parsedVar})`,
    ].join('\n');

    const rawChoices = [
      {
        text: `\`${fn}()\` ignores surrounding spaces natively to yield \`${pick.val}\`, while \`==\` keeps \`str\` and \`${typeName}\` unequal.`,
        isCorrect: true,
      },
      {
        text: `\`${fn}()\` edits \`${pick.rawVar}\` in place without spaces so \`${pick.rawVar} == ${pick.parsedVar}\` becomes false afterward.`,
        isCorrect: false,
      },
      {
        text: `\`${fn}()\` strips padding with rounding internally, while \`==\` checks object addresses on differing types.`,
        isCorrect: false,
      },
    ];
    const rotated = rotateOptions(rawChoices, Math.floor(rng() * rawChoices.length));
    const options = rotated.map((c, idx) => ({ id: optionIds[idx], text: c.text }));
    const correctOptionId = optionIds[rotated.findIndex((c) => c.isCorrect)];

    return {
      variantId,
      codeSnippet,
      prompt: `Equivalent check (${variantId}): why does \`${fn}(" ${pick.val} ")\` return \`${pick.val}\` while \`${pick.rawVar} == ${pick.parsedVar}\` is \`False\`?`,
      options,
      correctOptionId,
      explanation: `\`${fn}()\` trims leading and trailing whitespace natively to build \`${pick.val}\` (\`${typeName}\`), whereas \`==\` never coerces \`str\` operands to numbers.`,
    };
  }

  const [keepVar, moveVar] =
    REBIND_VAR_PAIRS[(vNum + Math.floor(rng() * REBIND_VAR_PAIRS.length)) % REBIND_VAR_PAIRS.length];
  const base = REBIND_BASES[(vNum * 3 + Math.floor(rng() * REBIND_BASES.length)) % REBIND_BASES.length];
  const delta = REBIND_DELTAS[(vNum + Math.floor(rng() * REBIND_DELTAS.length)) % REBIND_DELTAS.length];
  const useFloat = (vNum + Math.floor(rng() * 2)) % 2 === 1;
  const useSub = Math.floor(rng() * 2) === 1;
  const op = useSub ? '-' : '+';
  const updated = useSub ? base - delta : base + delta;

  const baseStr = useFloat ? `${base}.0` : `${base}`;
  const deltaStr = useFloat ? `${delta}.0` : `${delta}`;
  const updatedStr = useFloat ? `${updated}.0` : `${updated}`;

  const codeSnippet = [
    `${keepVar} = ${baseStr}`,
    `${moveVar} = ${keepVar}`,
    `${moveVar} = ${moveVar} ${op} ${deltaStr}`,
    `print(${keepVar}, ${moveVar})`,
  ].join('\n');

  const rawChoices = [
    {
      text: `\`${moveVar} ${op} ${deltaStr}\` evaluates first (\`${updatedStr}\`) and rebinds only \`${moveVar}\`, leaving \`${keepVar}\` at \`${baseStr}\`.`,
      isCorrect: true,
    },
    {
      text: `Assigning \`${moveVar} = ${keepVar}\` locks \`${keepVar}\` against modification until \`print()\` flushes both names.`,
      isCorrect: false,
    },
    {
      text: `Reassigning \`${moveVar}\` copies \`${baseStr}\` backward into \`${keepVar}\` so both variable names remain separate.`,
      isCorrect: false,
    },
  ];
  const rotated = rotateOptions(rawChoices, Math.floor(rng() * rawChoices.length));
  const options = rotated.map((c, idx) => ({ id: optionIds[idx], text: c.text }));
  const correctOptionId = optionIds[rotated.findIndex((c) => c.isCorrect)];

  return {
    variantId,
    codeSnippet,
    prompt: `Equivalent check (${variantId}): why does \`${keepVar}\` remain \`${baseStr}\` after \`${moveVar} = ${moveVar} ${op} ${deltaStr}\`?`,
    options,
    correctOptionId,
    explanation: `RHS-first evaluation computes \`${updatedStr}\` and moves only \`${moveVar}\` to that value; \`${keepVar}\` remains bound to \`${baseStr}\`.`,
  };
}
