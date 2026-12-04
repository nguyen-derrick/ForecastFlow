/**
 * Holt-Winters exponential smoothing — additive seasonality, damped trend.
 * =============================================================================
 * Recurrences (additive seasonality, damping factor phi):
 *
 *   level_t  = a*(y_t - s_{t-m}) + (1-a)*(level_{t-1} + phi*trend_{t-1})
 *   trend_t  = b*(level_t - level_{t-1}) + (1-b)*phi*trend_{t-1}
 *   s_t      = g*(y_t - level_{t-1} - phi*trend_{t-1}) + (1-g)*s_{t-m}
 *   yhat_t+h = level_t + (sum_{i=1..h} phi^i)*trend_t + s_{t+h-m*ceil(h/m)}
 *
 * The damping term matters for a revenue forecast specifically. Undamped Holt
 * extrapolates the last observed trend forever, so a strong recent quarter
 * compounds into an absurd number 18 months out. phi < 1 bleeds the trend
 * toward zero, which is both more accurate at long horizons and more
 * defensible in a planning meeting.
 *
 * MODEL SELECTION IS A DATA CONSTRAINT, NOT A SETTING
 *
 * Estimating m seasonal indices needs at least two full cycles — with 12
 * monthly observations you cannot estimate 12 monthly effects, because there
 * is exactly one January and no way to separate "January is weak" from "the
 * series started low". Asked for seasonality on a series that cannot support
 * it, `fit` returns damped Holt instead and says why in `selectionReason`.
 * The UI surfaces that sentence rather than hiding the downgrade.
 * =============================================================================
 */

import type { FitResult, ModelKind, ModelParams } from "./types";

/** Two full cycles is the minimum for additive seasonal estimation. */
export const MIN_CYCLES_FOR_SEASONALITY = 2;

export function canFitSeasonality(n: number, seasonLength: number): boolean {
  return seasonLength > 1 && n >= seasonLength * MIN_CYCLES_FOR_SEASONALITY;
}

/** Geometric sum phi + phi^2 + ... + phi^h, which is just h when phi === 1. */
export function dampedTrendSum(phi: number, h: number): number {
  if (h <= 0) return 0;
  if (phi >= 1) return h;
  return (phi * (1 - Math.pow(phi, h))) / (1 - phi);
}

function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/* ---------------------------------------------------------------------------
   Initialization
   --------------------------------------------------------------------------- */

/**
 * Seasonal start values, averaged across every complete cycle and then
 * centered to sum to zero — which is what "additive" requires. Skipping the
 * centering step leaves a constant baked into the seasonals that then fights
 * the level term for the whole fit.
 */
function initSeasonal(y: number[], m: number) {
  const cycles = Math.floor(y.length / m);
  const cycleMeans: number[] = [];
  for (let c = 0; c < cycles; c++) {
    cycleMeans.push(mean(y.slice(c * m, c * m + m)));
  }

  const seasonals: number[] = [];
  for (let j = 0; j < m; j++) {
    const devs: number[] = [];
    for (let c = 0; c < cycles; c++) {
      devs.push(y[c * m + j] - cycleMeans[c]);
    }
    seasonals.push(mean(devs));
  }

  // Center: additive seasonal effects must sum to zero.
  const offset = mean(seasonals);
  for (let j = 0; j < m; j++) seasonals[j] -= offset;

  const trend =
    cycles >= 2 ? (cycleMeans[1] - cycleMeans[0]) / m : (y[y.length - 1] - y[0]) / (y.length - 1);

  // ALIGNMENT. `cycleMeans[0]` is the level at the MIDPOINT of the first
  // cycle, around t = (m-1)/2, but the recurrence consumes this state as the
  // level at t = -1 (it computes yhat_0 from it). Handing over the midpoint
  // level leaves a standing bias of trend * ((m-1)/2 + 1) that the smoother
  // never fully works off, so back-cast it to t = -1 first.
  const level = cycleMeans[0] + offset - trend * ((m - 1) / 2 + 1);

  return { level, trend, seasonals };
}

function initNonSeasonal(y: number[]) {
  // Average the opening points so one noisy first month does not set the
  // level, and take the trend over that same short window.
  const w = Math.min(3, y.length);
  const trend = w > 1 ? (y[w - 1] - y[0]) / (w - 1) : 0;
  // Same alignment correction as the seasonal case: the window mean estimates
  // the level at the window's midpoint, and the recurrence needs the level at
  // t = -1. On a noiseless straight line this makes the fit exact; without it
  // every projection sits half a window of trend too low.
  const level = mean(y.slice(0, w)) - trend * ((w - 1) / 2 + 1);
  return { level, trend, seasonals: [] as number[] };
}

/* ---------------------------------------------------------------------------
   Core pass
   --------------------------------------------------------------------------- */

/**
 * Runs the recurrences once for a fixed parameter set and returns the
 * one-step-ahead in-sample predictions plus the final state.
 *
 * `fitted[t]` is the prediction for y[t] made from state at t-1, so it is a
 * genuine one-step-ahead error and not a smoothed value compared to itself.
 */
export function smooth(
  y: number[],
  params: ModelParams,
): Omit<FitResult, "params" | "selectionReason"> {
  const { alpha, beta, phi } = params;
  const seasonal = params.kind === "holt-winters-additive";
  const m = seasonal ? (params.seasonLength as number) : 0;
  const gamma = seasonal ? (params.gamma as number) : 0;

  const init = seasonal ? initSeasonal(y, m) : initNonSeasonal(y);
  let level = init.level;
  let trend = init.trend;

  // seasonals[i] is the seasonal effect for time index i. Seeded for the first
  // cycle, then extended one cycle ahead at every step.
  const seasonals = seasonal ? [...init.seasonals] : [];

  const fitted: (number | null)[] = [];
  const residuals: (number | null)[] = [];
  let sse = 0;

  // Skip the periods the initialization consumed: their "prediction" would be
  // partly built from the value being predicted.
  const warmup = seasonal ? m : Math.min(3, y.length);

  for (let t = 0; t < y.length; t++) {
    const prevLevel = level;
    const prevTrend = trend;
    const s = seasonal ? seasonals[t] : 0;

    const yhat = prevLevel + phi * prevTrend + s;

    if (t >= warmup) {
      fitted.push(yhat);
      const e = y[t] - yhat;
      residuals.push(e);
      sse += e * e;
    } else {
      fitted.push(null);
      residuals.push(null);
    }

    level = alpha * (y[t] - s) + (1 - alpha) * (prevLevel + phi * prevTrend);
    trend = beta * (level - prevLevel) + (1 - beta) * phi * prevTrend;
    if (seasonal) {
      seasonals[t + m] =
        gamma * (y[t] - prevLevel - phi * prevTrend) + (1 - gamma) * s;
    }
  }

  return { fitted, residuals, state: { level, trend, seasonals }, sse };
}

/**
 * Projects h periods beyond the fitted range.
 *
 * The seasonal index wraps with `n + ((h-1) % m)`, which reuses the most
 * recent estimate for each phase of the cycle once the horizon runs past one
 * full season.
 */
export function project(fit: FitResult, n: number, h: number): number[] {
  const { level, trend, seasonals } = fit.state;
  const { phi, kind } = fit.params;
  const seasonal = kind === "holt-winters-additive";
  const m = seasonal ? (fit.params.seasonLength as number) : 0;

  const out: number[] = [];
  for (let step = 1; step <= h; step++) {
    const s = seasonal ? (seasonals[n + ((step - 1) % m)] ?? 0) : 0;
    out.push(level + dampedTrendSum(phi, step) * trend + s);
  }
  return out;
}

/* ---------------------------------------------------------------------------
   Parameter fitting
   --------------------------------------------------------------------------- */

/**
 * Deterministic coarse-to-fine grid search minimizing one-step SSE.
 *
 * Grid search rather than Nelder-Mead or L-BFGS for three reasons: the
 * parameter space is 3-4 bounded dimensions, the result is reproducible to the
 * last digit on every machine, and nobody reviewing this has to take a
 * numerical optimizer's convergence on faith. The refinement pass recovers
 * most of the precision a real optimizer would buy.
 */
export function fit(
  y: number[],
  options: { seasonLength?: number; forceKind?: ModelKind } = {},
): FitResult {
  if (y.length < 4) {
    throw new Error(
      `Need at least 4 observations to fit a trend model; got ${y.length}.`,
    );
  }

  const m = options.seasonLength ?? 12;
  const seasonalPossible = canFitSeasonality(y.length, m);

  let kind: ModelKind;
  let selectionReason: string;

  if (options.forceKind) {
    kind = options.forceKind;
    selectionReason =
      kind === "holt-winters-additive"
        ? `Seasonal model requested explicitly with a season length of ${m}.`
        : "Non-seasonal model requested explicitly.";
    if (kind === "holt-winters-additive" && !seasonalPossible) {
      throw new Error(
        `Cannot fit ${m} seasonal indices from ${y.length} observations: ` +
          `additive seasonality needs at least ${m * MIN_CYCLES_FOR_SEASONALITY}.`,
      );
    }
  } else if (seasonalPossible) {
    kind = "holt-winters-additive";
    const cycles = Math.floor(y.length / m);
    selectionReason =
      `${y.length} observations cover ${cycles} full cycles of ${m}, ` +
      `so the ${m}-period seasonal pattern is estimable.`;
  } else {
    kind = "holt-damped";
    selectionReason =
      `${y.length} observations is under the ${m * MIN_CYCLES_FOR_SEASONALITY} ` +
      `needed for a ${m}-period seasonal model, so trend is fitted without ` +
      `seasonality. With one observation per phase, a seasonal index cannot be ` +
      `separated from the level.`;
  }

  const candidate = (a: number, b: number, g: number, p: number): ModelParams =>
    kind === "holt-winters-additive"
      ? { kind, alpha: a, beta: b, gamma: g, phi: p, seasonLength: m }
      : { kind, alpha: a, beta: b, phi: p };

  let best: { params: ModelParams; sse: number } | null = null;

  const search = (
    alphas: number[],
    betas: number[],
    gammas: number[],
    phis: number[],
  ) => {
    for (const a of alphas) {
      for (const b of betas) {
        for (const g of kind === "holt-winters-additive" ? gammas : [0]) {
          // Descending, so that on an effective tie the LEAST damped model
          // wins. Damping should have to earn its place by fitting better.
          for (const p of [...phis].sort((x, z) => z - x)) {
            const params = candidate(a, b, g, p);
            const { sse, residuals } = smooth(y, params);
            // Guard against a parameter set that produced no scored points.
            if (!residuals.some((r) => r !== null)) continue;
            if (!Number.isFinite(sse)) continue;
            if (!best || sse < best.sse) best = { params, sse };
          }
        }
      }
    }
  };

  const coarse = [0.1, 0.3, 0.5, 0.7, 0.9];
  const phiCoarse = [0.8, 0.9, 0.95, 1];
  search(coarse, [0.05, 0.15, 0.3, 0.5], coarse, phiCoarse);

  if (!best) {
    throw new Error("Grid search produced no valid parameter set.");
  }
  const coarseBest = best as { params: ModelParams; sse: number };

  // Refine in a narrow band around the coarse winner.
  const around = (x: number, span: number, lo = 0.01, hi = 0.99) => {
    const vals = [x - span, x - span / 2, x, x + span / 2, x + span]
      .map((n) => Math.min(hi, Math.max(lo, Number(n.toFixed(4)))));
    return [...new Set(vals)];
  };

  search(
    around(coarseBest.params.alpha, 0.1),
    around(coarseBest.params.beta, 0.08),
    around(coarseBest.params.gamma ?? 0.3, 0.1),
    around(coarseBest.params.phi, 0.05, 0.6, 1),
  );

  const winner = best as { params: ModelParams; sse: number };
  const pass = smooth(y, winner.params);

  return {
    params: winner.params,
    selectionReason,
    fitted: pass.fitted,
    residuals: pass.residuals,
    state: pass.state,
    sse: pass.sse,
  };
}
