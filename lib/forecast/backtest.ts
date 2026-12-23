/**
 * Rolling-origin backtesting.
 * =============================================================================
 * The number that matters about a forecast is how far off it was on months it
 * had never seen.
 *
 * Walk an origin forward through the series. At each origin, fit on the data
 * up to that point ONLY, forecast ahead, and score against the months that
 * follow. Everything is refitted at every origin: fit once on the whole series
 * and the parameters have already seen the months being predicted.
 *
 * Four methods are scored on exactly the same months:
 *
 *   model           exponential smoothing (see holt-winters.ts)
 *   linear          straight-line trend by least squares
 *   naive           repeat the last value
 *   seasonal naive  repeat the value one season ago
 * =============================================================================
 */

import { canFitSeasonality, fit, project } from "./holt-winters";
import { fitLine, projectLine } from "./linear-regression";
import type {
  BacktestPoint,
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

/** Revenue cannot be negative, so no method is scored on a negative guess. */
const floorAtZero = (values: number[]) => values.map((v) => Math.max(0, v));

/**
 * Evaluates the model, a straight line and two repeat-the-past baselines over
 * rolling origins.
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

  const points: BacktestPoint[] = [];
  let origins = 0;

  for (let t = minTrain; t < y.length; t++) {
    const train = y.slice(0, t);
    const stepsAvailable = Math.min(horizon, y.length - t);

    let model: number[];
    try {
      const f = fit(train, {
        seasonLength: m,
        forceKind: options.forceKind,
      });
      model = floorAtZero(project(f, train.length, stepsAvailable));
    } catch {
      // Too little data at this origin, so there is nothing to score.
      continue;
    }
    const linear = floorAtZero(
      projectLine(fitLine(train), train.length, stepsAvailable),
    );

    origins++;

    for (let h = 1; h <= stepsAvailable; h++) {
      const index = t + h - 1;
      // One full season before the predicted month, and only if that month was
      // already known at this origin.
      const lastSeason = index - m;
      points.push({
        index,
        horizon: h,
        actual: y[index],
        model: model[h - 1],
        linear: linear[h - 1],
        naive: train[t - 1],
        seasonalNaive:
          lastSeason >= 0 && lastSeason < t ? y[lastSeason] : null,
      });
    }
  }

  const actuals = points.map((p) => p.actual);
  const score = (predict: (p: BacktestPoint) => number) =>
    summarize(points.map((p) => p.actual - predict(p)), actuals, scale);

  const perHorizon = new Map<number, number[]>();
  for (const p of points) {
    const errors = perHorizon.get(p.horizon) ?? [];
    errors.push(p.actual - p.model);
    perHorizon.set(p.horizon, errors);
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
    model: score((p) => p.model),
    linear: score((p) => p.linear),
    naive: score((p) => p.naive),
    seasonalNaive:
      points.length > 0 && points.every((p) => p.seasonalNaive !== null)
        ? score((p) => p.seasonalNaive as number)
        : null,
    points,
    byHorizon,
    origins,
    horizon,
    method:
      `Rolling-origin backtest: the model was refitted from scratch at ` +
      `${origins} successive origins and scored up to ${horizon} ` +
      `${horizon === 1 ? "period" : "periods"} past each one, on ` +
      `${points.length} out-of-sample ${
        points.length === 1 ? "point" : "points"
      } in total. Training data never includes the period being predicted.`,
  };
}
