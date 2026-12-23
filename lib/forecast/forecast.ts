/**
 * Forecast orchestration.
 * =============================================================================
 * Two steps, split because they cost very different amounts:
 *
 *   analyze        fit the model and backtest it. Depends on the data only.
 *   buildForecast  project ahead, add the range and apply the what-if
 *                  settings. Cheap enough to run on every slider movement.
 *
 * `runForecast` does both. Everything returned is computed from the
 * observations passed in.
 * =============================================================================
 */

import { backtest } from "./backtest";
import { fit, project } from "./holt-winters";
import { addMonths } from "./periods";
import type {
  BacktestResult,
  FitResult,
  ForecastPoint,
  Observation,
  Scenario,
} from "./types";
import { NEUTRAL_SCENARIO } from "./types";

/** 95% interval. 1.96 assumes roughly normal errors; see intervalCaveat. */
const Z_95 = 1.96;

export interface ForecastOutput {
  points: ForecastPoint[];
  fitResult: FitResult;
  accuracy: BacktestResult;
  /** Sustained multiplier the scenario applied to every forecast period. */
  spendMultiplier: number;
  /** Note on what the interval does and does not account for. */
  intervalCaveat: string;
  /** Total of the forecast periods only, after the scenario. */
  forecastTotal: number;
  /** Same total with a neutral scenario, for the lift comparison. */
  baselineTotal: number;
}

/** Everything about a dataset that the what-if settings cannot change. */
export interface Analysis {
  /** Input in calendar order. */
  observations: Observation[];
  fitResult: FitResult;
  accuracy: BacktestResult;
}

/**
 * Interval half-width at horizon h, in currency units.
 *
 * Widths come from the size of actual backtest errors at each horizon, not
 * from a closed-form variance that assumes the model is correctly specified.
 * RMSE is used rather than the standard deviation because the standard
 * deviation is measured around the average error: a model that is always 10%
 * low would look precise. RMSE counts that miss.
 *
 * The width never shrinks as the horizon grows. Past the backtested range it
 * is extended by sqrt(h/hMax), the random-walk rate. That part is an
 * assumption, not a measurement, and `intervalCaveat` says so.
 */
function halfWidth(accuracy: BacktestResult, h: number): number {
  const byH = accuracy.byHorizon;
  if (byH.length === 0) return 0;

  const widest = Math.max(
    ...byH.filter((e) => e.horizon <= h).map((e) => e.rmse),
  );
  const tested = byH[byH.length - 1].horizon;
  return Z_95 * widest * Math.sqrt(Math.max(1, h / tested));
}

export interface ForecastOptions {
  horizon?: number;
  seasonLength?: number;
  scenario?: Scenario;
  /** Horizon the backtest scores at each origin. */
  backtestHorizon?: number;
}

export function runForecast(
  observations: Observation[],
  options: ForecastOptions = {},
): ForecastOutput {
  return buildForecast(analyze(observations, options), options);
}

export function analyze(
  observations: Observation[],
  options: Pick<ForecastOptions, "seasonLength" | "backtestHorizon"> = {},
): Analysis {
  const seasonLength = options.seasonLength ?? 12;

  if (observations.length < 4) {
    throw new Error(
      `Need at least 4 observations to forecast; got ${observations.length}.`,
    );
  }

  const sorted = [...observations].sort((a, b) => a.period.localeCompare(b.period));
  const y = sorted.map((o) => o.revenue);

  return {
    observations: sorted,
    fitResult: fit(y, { seasonLength }),
    accuracy: backtest(y, {
      seasonLength,
      horizon: Math.min(options.backtestHorizon ?? 3, Math.max(1, y.length - 4)),
    }),
  };
}

export function buildForecast(
  analysis: Analysis,
  options: Pick<ForecastOptions, "horizon" | "scenario"> = {},
): ForecastOutput {
  const { observations: sorted, fitResult, accuracy } = analysis;
  const horizon = options.horizon ?? 12;
  const scenario = options.scenario ?? NEUTRAL_SCENARIO;

  const rawForecast = project(fitResult, sorted.length, horizon);

  /**
   * A sustained spend change shifts the revenue level by a constant factor; it
   * does not compound. Extra growth, by contrast, compounds month over month.
   */
  const spendMultiplier = Math.pow(
    1 + scenario.spendChangePct / 100,
    scenario.spendElasticity,
  );

  const points: ForecastPoint[] = [];

  sorted.forEach((obs, i) => {
    points.push({
      period: obs.period,
      actual: obs.revenue,
      fitted: fitResult.fitted[i],
      forecast: null,
      lower: null,
      upper: null,
      baseline: null,
      isForecast: false,
      horizon: null,
    });
  });

  const lastPeriod = sorted[sorted.length - 1].period;
  let forecastTotal = 0;
  let baselineTotal = 0;

  for (let h = 1; h <= horizon; h++) {
    // A steep decline can carry the model below zero; revenue stops there.
    const baseline = Math.max(0, rawForecast[h - 1]);
    const growthFactor = Math.pow(1 + scenario.growthPerPeriodPct / 100, h);
    const factor = growthFactor * spendMultiplier;
    const adjusted = baseline * factor;

    // The interval scales with the point forecast: a scenario that lifts
    // revenue 20% is assumed to carry 20% more absolute error with it.
    const hw = halfWidth(accuracy, h) * factor;

    forecastTotal += adjusted;
    baselineTotal += baseline;

    points.push({
      period: addMonths(lastPeriod, h),
      actual: null,
      fitted: null,
      forecast: adjusted,
      // Never let an interval imply negative revenue.
      lower: Math.max(0, adjusted - hw),
      upper: adjusted + hw,
      baseline,
      isForecast: true,
      horizon: h,
    });
  }

  const tested = accuracy.byHorizon.length;
  const intervalCaveat =
    `The range is a 95% interval built from the size of past misses` +
    (tested > 0 && horizon > tested
      ? `, measured up to ${tested} ${tested === 1 ? "month" : "months"} ahead ` +
        `and widened with the square root of time after that`
      : "") +
    `. It cannot allow for things the history has never seen, such as a price ` +
    `change or a lost customer.`;

  return {
    points,
    fitResult,
    accuracy,
    spendMultiplier,
    intervalCaveat,
    forecastTotal,
    baselineTotal,
  };
}
