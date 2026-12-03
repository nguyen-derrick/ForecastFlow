/**
 * Seeded synthetic revenue history.
 * =============================================================================
 * The app ships with a dataset so it never opens on an empty state. That
 * dataset is GENERATED from a documented process rather than typed out, for
 * the same reason the forecast is computed rather than typed: a reader can
 * check the process, and the process is the interesting part.
 *
 * The process, in order:
 *
 *   level        exponential baseline growth from a starting MRR
 *   seasonality  fixed monthly multipliers — a real SaaS calendar, with a
 *                December spike, a January dip and a summer trough
 *   spend effect revenue responds to marketing spend with a ONE-MONTH LAG and
 *                diminishing returns, so spend is a genuine leading indicator
 *                rather than a copy of the revenue line
 *   noise        AR(1): this month's shock carries part of last month's, which
 *                is how real revenue misses behave — they cluster, they do not
 *                alternate
 *
 * The AR(1) term is the detail that makes this worth generating. Independent
 * noise would make every forecasting model look better than it should,
 * because nothing would be left to get wrong except the mean.
 * =============================================================================
 */

import { addMonths } from "./periods";
import type { Observation } from "./types";

/** mulberry32 — small, fast, and identical across machines. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Box-Muller, for noise with normal tails rather than uniform ones. */
function normal(rng: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * Monthly seasonal multipliers, January first. Centered on 1.0 so they shift
 * the shape of the year without changing its total.
 */
export const SEASONAL_SHAPE = [
  0.92, // Jan — budget resets, slow start
  0.95, // Feb
  1.04, // Mar — quarter-end push
  0.98, // Apr
  1.0, // May
  1.06, // Jun — H1 close
  0.93, // Jul — summer trough
  0.91, // Aug — deepest trough
  1.05, // Sep — Q3 close, back from summer
  1.01, // Oct
  1.01, // Nov
  1.14, // Dec — year-end budget flush
];
// These sum to exactly 12.00, so the shape redistributes revenue across the
// year without inflating the annual total. An uncentered shape would smuggle
// a second growth term into the series and make the trend fit look better
// than it is. The test suite guards the sum against future edits.


export interface GenerateOptions {
  /** Changing this changes the whole series deterministically. */
  seed?: number;
  months?: number;
  /** Period of the first observation. */
  startPeriod?: string;
  startRevenue?: number;
  /** Compounding baseline growth per month, as a fraction. */
  monthlyGrowth?: number;
  /** SD of the monthly shock, as a fraction of revenue. */
  noise?: number;
  /** AR(1) coefficient: how much of last month's shock carries forward. */
  noisePersistence?: number;
  /** Average monthly marketing spend as a fraction of revenue. */
  spendRatio?: number;
}

export function generateHistory(options: GenerateOptions = {}): Observation[] {
  const {
    seed = 20260301,
    months = 36,
    startPeriod = "2024-01",
    startRevenue = 82_000,
    monthlyGrowth = 0.021,
    noise = 0.045,
    noisePersistence = 0.45,
    spendRatio = 0.18,
  } = options;

  const rng = mulberry32(seed);
  const out: Observation[] = [];

  let shock = 0;
  // Spend wanders around its target on its own schedule, so it is not a
  // rescaled copy of revenue.
  let spendDrift = 0;

  for (let i = 0; i < months; i++) {
    const period = addMonths(startPeriod, i);
    const monthIndex = (Number(period.slice(5, 7)) - 1 + 12) % 12;

    const trendLevel = startRevenue * Math.pow(1 + monthlyGrowth, i);
    const seasonal = SEASONAL_SHAPE[monthIndex];

    spendDrift = 0.7 * spendDrift + 0.3 * normal(rng) * 0.22;
    const spend = Math.max(
      1_000,
      trendLevel * spendRatio * (1 + spendDrift),
    );

    // Spend lifts revenue with a one-month lag and diminishing returns.
    // Measured against the PREVIOUS month's expected spend so the effect is
    // a deviation from normal, not a second trend term.
    let spendEffect = 1;
    if (i > 0) {
      const prevSpend = out[i - 1].spend as number;
      const prevExpected =
        startRevenue * Math.pow(1 + monthlyGrowth, i - 1) * spendRatio;
      const relative = prevSpend / prevExpected;
      spendEffect = Math.pow(relative, 0.18);
    }

    shock = noisePersistence * shock + Math.sqrt(1 - noisePersistence ** 2) * normal(rng);

    const revenue = trendLevel * seasonal * spendEffect * (1 + noise * shock);

    out.push({
      period,
      revenue: Math.round(revenue / 100) * 100,
      spend: Math.round(spend / 100) * 100,
    });
  }

  return out;
}

/**
 * A deliberately SHORT series — one year, so a 12-month seasonal model cannot
 * be fitted from it. Kept as a selectable preset because the model's downgrade
 * to damped Holt, and the sentence explaining why, is a feature of the app
 * rather than an error to hide.
 */
export function generateShortHistory(): Observation[] {
  return generateHistory({ months: 12, startPeriod: "2026-01", seed: 7781 });
}

export const DATASETS = {
  "36-month": {
    label: "36 months",
    description:
      "Three full years. Enough for a 12-period seasonal model, and enough " +
      "history left over to backtest it honestly.",
    build: () => generateHistory(),
  },
  "12-month": {
    label: "12 months",
    description:
      "One year. Too short to estimate 12 monthly seasonal indices, so the " +
      "engine falls back to a damped trend model and explains the downgrade.",
    build: () => generateShortHistory(),
  },
} as const;

export type DatasetKey = keyof typeof DATASETS;
