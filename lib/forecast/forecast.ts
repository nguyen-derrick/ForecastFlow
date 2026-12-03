/**
 * Forecast orchestration: fit, project, interval, scenario.
 * =============================================================================
 * This is the one function the UI calls. Everything it returns is computed
 * from the observations passed in — there are no hardcoded future values
 * anywhere in this codebase, which is the whole point of the rewrite.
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

/** 95% interval. 1.96 assumes roughly normal errors — see intervalCaveat. */
const Z_95 = 1.96;

export interface ForecastOutput {
  points: ForecastPoint[];
  fitResult: FitResult;
  accuracy: BacktestResult;
  /** Sustained multiplier the scenario applied to every forecast period. */
  spendMultiplier: number;
  /** Honest note on what the interval does and does not account for. */
  intervalCaveat: string;
  /** Total of the forecast periods only, after the scenario. */
  forecastTotal: number;
  /** Same total with a neutral scenario, for the lift comparison. */
  baselineTotal: number;
}

/**
 * Interval half-width at horizon h, in currency units.
 *
 * Widths come from the SPREAD OF ACTUAL BACKTEST ERRORS at each horizon, not
 * from a closed-form variance that assumes the model is correctly specified.
 * If the model is systematically wrong three months out, that shows up as a
 * wide interval three months out.
 *
 * Past the backtested range the last measured SD is extended by sqrt(h/hMax),
 * the random-walk rate. That is an assumption, not a measurement, and
 * `intervalCaveat` says so in the UI.
 */
function halfWidth(accuracy: BacktestResult, h: number): number {
  const byH = accuracy.byHorizon;
  if (byH.length === 0) return 0;

  const exact = byH.find((e) => e.horizon === h);
  if (exact) return Z_95 * exact.sd;

  const last = byH[byH.length - 1];
  return Z_95 * last.sd * Math.sqrt(h / last.horizon);
}

export function runForecast(
  observations: Observation[],
  options: {
    horizon?: number;
    seasonLength?: number;
    scenario?: Scenario;
    /** Horizon the backtest scores at each origin. */
    backtestHorizon?: number;
  } = {},
): ForecastOutput {
  const horizon = options.horizon ?? 12;
  const seasonLength = options.seasonLength ?? 12;
  const scenario = options.scenario ?? NEUTRAL_SCENARIO;

  if (observations.length < 4) {
    throw new Error(
      `Need at least 4 observations to forecast; got ${observations.length}.`,
    );
  }

  const sorted = [...observations].sort((a, b) => a.period.localeCompare(b.period));
  const y = sorted.map((o) => o.revenue);

  const fitResult = fit(y, { seasonLength });
  const accuracy = backtest(y, {
    seasonLength,
    horizon: Math.min(options.backtestHorizon ?? 3, Math.max(1, y.length - 4)),
  });

  const rawForecast = project(fitResult, y.length, horizon);

  /**
   * A SUSTAINED spend change shifts the revenue level by a constant factor; it
   * does not compound. Extra growth, by contrast, compounds period over
   * period. Conflating the two is what made the old slider wrong: it applied
   * one flat multiplier to every future month and called it a growth rate.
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
    const baseline = rawForecast[h - 1];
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
    `Bands are 95% intervals built from the spread of actual backtest errors ` +
    `at each horizon${
      tested > 0 && horizon > tested
        ? `, measured out to ${tested} ${tested === 1 ? "period" : "periods"} and ` +
          `extended past that at the square-root-of-horizon rate — beyond period ` +
          `${tested} the width is an assumption, not a measurement`
        : ""
    }. They assume errors stay roughly normal and the process does not change; ` +
    `they do not cover a pricing change, a lost anchor customer, or anything ` +
    `else the history has not already seen.`;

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
