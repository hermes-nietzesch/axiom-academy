import type { LabInputTrial, LabTrialGenerator } from '@curriculum/schemas/lesson.schema';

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

/**
 * Formats a JS number to match Python 3 `float` stringification (`str(85.0)` -> `'85.0'`).
 */
export function formatPythonFloat(n: number): string {
  const clean = Math.round(n * 1e6) / 1e6;
  return Number.isInteger(clean) ? `${clean}.0` : String(clean);
}

function buildStepPool(
  min: number,
  max: number,
  step: number,
  excludes: number[] = [],
): number[] {
  const pool: number[] = [];
  const totalSteps = Math.max(1, Math.floor((max - min + 1e-9) / step));
  for (let i = 0; i <= totalSteps; i += 1) {
    const val = Math.round((min + i * step) * 1e6) / 1e6;
    if (val > max + 1e-9) break;
    const excluded = excludes.some((ex) => Math.abs(ex - val) < 1e-9);
    if (!excluded) {
      pool.push(val);
    }
  }
  return pool;
}

function pickFromPool(rng: () => number, pool: number[], fallback: number): number {
  if (pool.length === 0) return fallback;
  const idx = Math.floor(rng() * pool.length);
  return pool[Math.min(pool.length - 1, Math.max(0, idx))];
}

/**
 * Deterministically generates fresh varied-input grading trials from a seed and
 * curriculum-authored parameter bounds so fixed values and lookup tables fail reliably.
 * Trial labels and failure hints intentionally omit concrete values so independent
 * assessment feedback cannot leak hidden test cases.
 */
export function generateDynamicTrials(
  spec: LabTrialGenerator,
  seed: string,
): LabInputTrial[] {
  const rng = createMulberry32(seed);
  const { params, trialCount } = spec;
  const usedBases = [...(params.excludeBaseValues ?? [])];
  const trials: LabInputTrial[] = [];

  for (let i = 0; i < trialCount; i += 1) {
    const basePool = buildStepPool(params.baseMin, params.baseMax, params.step, usedBases);
    const base = pickFromPool(rng, basePool, params.baseMin + i * params.step);
    usedBases.push(base);

    const deltaPool = buildStepPool(params.deltaMin, params.deltaMax, params.deltaStep);
    const delta = pickFromPool(rng, deltaPool, params.deltaMin);

    const rawText = params.padSpaces ? ` ${formatPythonFloat(base)} ` : formatPythonFloat(base);

    if (spec.kind === 'score_normalization') {
      const exactMatch = i === 0;
      const computedFinal = Math.round((base + delta) * 1e6) / 1e6;
      const offsetPool = [2.5, 4.0, -3.5, 7.5];
      const offset = exactMatch
        ? 0
        : pickFromPool(rng, offsetPool, 3.5);
      const targetScore = Math.round((computedFinal + offset) * 1e6) / 1e6;

      trials.push({
        id: `dyn-score-trial-${i + 1}`,
        label: exactMatch
          ? `Hidden varied-input check ${i + 1} — matching target`
          : `Hidden varied-input check ${i + 1} — non-matching target`,
        overrides: {
          raw_score: rawText,
          bonus: delta,
          target_score: targetScore,
        },
        expectedVars: {
          parsed_score: { type: 'float', value: base },
          baseline_score: { type: 'float', value: base },
          final_score: { type: 'float', value: computedFinal },
          exact_target: { type: 'bool', value: exactMatch },
        },
        expectedStdout: `${formatPythonFloat(base)} ${formatPythonFloat(computedFinal)} ${
          exactMatch ? 'True' : 'False'
        }`,
        hintOnFail:
          'Compute parsed_score, baseline_score, final_score, and exact_target dynamically from the starting input variables (each declared on its own line) rather than fixed values or lookup tables.',
      });
    } else {
      const net = Math.round((base - delta) * 1e6) / 1e6;
      const isFirstUnder = i === 0 && params.firstTrialMode === 'under';
      const isFirstExact = i === 0 && params.firstTrialMode !== 'under';

      let exactLimit: number;
      if (isFirstExact) {
        exactLimit = net;
      } else if (isFirstUnder) {
        const margin = pickFromPool(rng, [1.5, 2.5, 3.0], 2.0);
        exactLimit = Math.round((net + margin) * 1e6) / 1e6;
      } else {
        const overMargin = pickFromPool(rng, [1.5, 2.25, 3.25], 1.5);
        exactLimit = Math.round((net - overMargin) * 1e6) / 1e6;
      }

      const atExactLimit = Math.abs(net - exactLimit) < 1e-9;
      const withinLimit = net <= exactLimit + 1e-9;

      trials.push({
        id: `dyn-parcel-trial-${i + 1}`,
        label: withinLimit
          ? `Hidden varied-input check ${i + 1} — within weight limit`
          : `Hidden varied-input check ${i + 1} — overweight parcel`,
        overrides: {
          raw_gross_kg: rawText,
          tare_kg: delta,
          exact_limit_kg: exactLimit,
        },
        expectedVars: {
          gross_kg: { type: 'float', value: base },
          net_kg: { type: 'float', value: net },
          at_exact_limit: { type: 'bool', value: atExactLimit },
          within_limit: { type: 'bool', value: withinLimit },
        },
        expectedStdout: `${formatPythonFloat(base)} ${formatPythonFloat(net)} ${
          atExactLimit ? 'True' : 'False'
        } ${withinLimit ? 'True' : 'False'}`,
        hintOnFail:
          'Compute gross_kg, net_kg, at_exact_limit (==), and within_limit (<=) dynamically from the starting input variables rather than fixed values or lookup tables.',
      });
    }
  }

  return trials;
}
