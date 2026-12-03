/**
 * Rolling-origin backtesting.
 * =============================================================================
 * The number that matters about a forecast is how wrong it was on data it had
 * never seen. This module is the whole reason the accuracy figures in the UI
 * mean anything.
 *
 * WHAT WAS HERE BEFORE, AND WHY IT WAS REPLACED
 *
 * The previous implementation compared each actual against `base`, and `base`
 * was defined two lines earlier as `actual * 0.95`. So it reported the error
 * of a 5% offset it had invented itself: MAPE came out near 5 whatever the
 * data did, and when the series was short it returned a hardcoded
 * `{ mae: 45.2, rmse: 52.8, mape: 3.2 }`. None of it measured a forecast.
 *
 * HOW IT WORKS NOW
 *
 * Walk the origin forward through the series. At each origin, fit on the data
 * up to that point ONLY, forecast forward, and score against the actuals that
 * follow. Refitting at every origin is the expensive but correct choice: fit
 * once on everything and the parameters have already seen the test set, which
 * flatters the model.
 *
 * Reported alongside the model, never without it:
 *
 *   naive           repeat the last value
 *   seasonal naive  repeat the value one season ago
 *   MASE            model MAE / in-sample one-step naive MAE
 *
 * MASE is the honest headline. Below 1 the model beats the naive benchmark;
 * at or above 1 it does not, and the right engineering answer is to ship the
 * naive forecast and say so. A forecast with a good-looking MAPE that loses to
 * "same as last month" is not a good forecast.
 * =============================================================================
 */

import { canFitSeasonality, fit, project } from "./holt-winters";
import type {
  BacktestResult,
  ErrorMetrics,
  HorizonError,
  ModelKind,
} from "./types";

function emptyMetrics(): ErrorMetrics {
  return { mae: NaN, rmse: NaN, mape: NaN, mase: NaN, n: 0 };
}

/**
 * MASE denominator: mean absolute error of the in-sample one-step naive
 * forecast. Seasonal naive when the series supports it, first-difference
 * otherwise. Returns NaN if even that is not computable.
 */
export function scalingFactor(y: number[], m: number): number {
  const lag = canFitSeasonality(y.length, m) ? m : 1;
  if (y.length <= lag) return NaN;
  let sum = 0;
  for (let t = lag; t < y.length; t++) sum += Math.abs(y[t] - y[t - lag]);
  return sum / (y.length - lag);
}

function summarize(
  errors: number[],
  actuals: number[],
  scale: number,
): ErrorMetrics {
  if (errors.length === 0) return emptyMetrics();

  const abs = errors.map(Math.abs);
  const mae = abs.reduce((a, b) => a + b, 0) / abs.length;
  const rmse = Math.sqrt(
    errors.reduce((a, e) => a + e * e, 0) / errors.length,
  );

  // MAPE is undefined at zero actuals, so those points are dropped rather
  // than allowed to produce Infinity.
  const pct: number[] = [];
  for (let i = 0; i < errors.length; i++) {
    if (actuals[i] !== 0) pct.push(Math.abs(errors[i] / actuals[i]) * 100);
  }
  const mape = pct.length
    ? pct.reduce((a, b) => a + b, 0) / pct.length
    : NaN;

  return {
    mae,
    rmse,
    mape,
    mase: Number.isFinite(scale) && scale > 0 ? mae / scale : NaN,
    n: errors.length,
  };
}

/**
 * Evaluates the model and both naive baselines over rolling origins.
 *
 * @param horizon how many steps ahead to score at each origin
 * @param minTrain smallest training window; defaults to what the model needs
 */
export function backtest(
  y: number[],
  options: {
    seasonLength?: number;
    horizon?: number;
    minTrain?: number;
    forceKind?: ModelKind;
  } = {},
): BacktestResult {
  const m = options.seasonLength ?? 12;
  const horizon = options.horizon ?? 3;

  // The model needs two cycles to fit seasonally; without that it will select
  // damped Holt, which needs far less.
  const needed = canFitSeasonality(y.length, m) ? m * 2 : 4;
  const minTrain = Math.max(options.minTrain ?? needed, 4);

  const scale = scalingFactor(y, m);

  const modelErrors: number[] = [];
  const modelActuals: number[] = [];
  const naiveErrors: number[] = [];
  const naiveActuals: number[] = [];
  const seasonalErrors: number[] = [];
  const seasonalActuals: number[] = [];
  const perHorizon = new Map<number, number[]>();

  let origins = 0;

  for (let t = minTrain; t < y.length; t++) {
    const train = y.slice(0, t);
    const stepsAvailable = Math.min(horizon, y.length - t);
    if (stepsAvailable < 1) break;

    let predictions: number[];
    try {
      const f = fit(train, {
        seasonLength: m,
        forceKind: options.forceKind,
      });
      predictions = project(f, train.length, stepsAvailable);
    } catch {
      // Too little data at this origin — skip it rather than fabricate.
      continue;
    }

    origins++;

    for (let h = 1; h <= stepsAvailable; h++) {
      const actual = y[t + h - 1];
      const e = actual - predictions[h - 1];

      modelErrors.push(e);
      modelActuals.push(actual);

      if (!perHorizon.has(h)) perHorizon.set(h, []);
      (perHorizon.get(h) as number[]).push(e);

      // Naive: the last observed value, held flat across the horizon.
      naiveErrors.push(actual - train[train.length - 1]);
      naiveActuals.push(actual);

      // Seasonal naive: the value one full season before the target period.
      const seasonalIdx = t + h - 1 - m;
      if (seasonalIdx >= 0) {
        seasonalErrors.push(actual - y[seasonalIdx]);
        seasonalActuals.push(actual);
      }
    }
  }

  const byHorizon: HorizonError[] = [...perHorizon.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([h, errs]) => {
      const mae = errs.reduce((a, e) => a + Math.abs(e), 0) / errs.length;
      const rmse = Math.sqrt(errs.reduce((a, e) => a + e * e, 0) / errs.length);
      const mu = errs.reduce((a, e) => a + e, 0) / errs.length;
      // Sample SD (n-1). With a single observation the SD is undefined, and
      // RMSE stands in so the interval still has a width.
      const sd =
        errs.length > 1
          ? Math.sqrt(
              errs.reduce((a, e) => a + (e - mu) * (e - mu), 0) /
                (errs.length - 1),
            )
          : rmse;
      return { horizon: h, mae, rmse, sd, n: errs.length };
    });

  return {
    model: summarize(modelErrors, modelActuals, scale),
    naive: summarize(naiveErrors, naiveActuals, scale),
    seasonalNaive: seasonalErrors.length
      ? summarize(seasonalErrors, seasonalActuals, scale)
      : null,
    byHorizon,
    origins,
    horizon,
    method:
      `Rolling-origin backtest: the model was refitted from scratch at ` +
      `${origins} successive origins and scored up to ${horizon} ` +
      `${horizon === 1 ? "period" : "periods"} past each one, on ` +
      `${modelErrors.length} out-of-sample ${
        modelErrors.length === 1 ? "point" : "points"
      } in total. Training data never includes the period being predicted.`,
  };
}
