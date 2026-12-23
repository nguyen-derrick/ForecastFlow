/** Core types for the forecasting engine. */

/** One historical period. `spend` is optional — not every book tracks it. */
export interface Observation {
  /** "2024-01". ISO year-month, sortable as a string. */
  period: string;
  revenue: number;
  /** Marketing spend in the same period, same currency. */
  spend?: number;
}

/** Which model actually ran. Chosen by the data, not by the user. */
export type ModelKind = "holt-winters-additive" | "holt-damped";

export interface ModelParams {
  kind: ModelKind;
  /** Level smoothing. */
  alpha: number;
  /** Trend smoothing. */
  beta: number;
  /** Seasonal smoothing. Absent for the non-seasonal model. */
  gamma?: number;
  /** Trend damping. 1 = undamped. */
  phi: number;
  /** Periods per season. Absent for the non-seasonal model. */
  seasonLength?: number;
}

export interface FitResult {
  params: ModelParams;
  /** One-step-ahead in-sample predictions, aligned to the input series. */
  fitted: (number | null)[];
  /** actual - fitted, null where no fitted value exists. */
  residuals: (number | null)[];
  /** Final state, used to roll the forecast forward. */
  state: {
    level: number;
    trend: number;
    /** Full seasonal history; the last `seasonLength` entries are live. */
    seasonals: number[];
  };
  /** Sum of squared one-step errors over the fitted range. */
  sse: number;
  /** Why this model kind was chosen over the other. */
  selectionReason: string;
}

export interface ErrorMetrics {
  mae: number;
  rmse: number;
  /** Mean absolute PERCENTAGE error, 0-100. */
  mape: number;
  /**
   * Mean absolute scaled error: MAE divided by the average in-sample miss of
   * a simple repeat-the-past forecast. It is unit free, so it can be compared
   * across datasets. To compare methods on one dataset, use their MAE.
   */
  mase: number;
  /** How many out-of-sample points this was measured on. */
  n: number;
}

/** Error measured at one specific horizon, for the per-horizon interval widths. */
export interface HorizonError {
  horizon: number;
  mae: number;
  rmse: number;
  /** Standard deviation of the errors around their own mean. */
  sd: number;
  n: number;
}

/** One scored forecast: what each method said, next to what happened. */
export interface BacktestPoint {
  /** Position of the predicted month in the series. */
  index: number;
  /** Months between the last month the methods saw and the predicted one. */
  horizon: number;
  actual: number;
  model: number;
  linear: number;
  naive: number;
  /** Null when there is no month a year earlier to repeat. */
  seasonalNaive: number | null;
}

export interface BacktestResult {
  model: ErrorMetrics;
  /** Straight-line trend, refitted at every origin like the model. */
  linear: ErrorMetrics;
  /** Repeat the last observed value. */
  naive: ErrorMetrics;
  /**
   * Repeat the value one season ago. Null unless it can be scored on every
   * point the other methods are scored on, so the comparison stays like for
   * like.
   */
  seasonalNaive: ErrorMetrics | null;
  /** Every scored forecast, in order of origin and then horizon. */
  points: BacktestPoint[];
  byHorizon: HorizonError[];
  /** Number of rolling origins evaluated. */
  origins: number;
  /** Horizon each origin was scored over. */
  horizon: number;
  /** Plain-language account of how this was measured. */
  method: string;
}

export interface ForecastPoint {
  period: string;
  /** Null for future periods. */
  actual: number | null;
  /** In-sample one-step prediction. Null outside the fitted range. */
  fitted: number | null;
  /** Null for historical periods. */
  forecast: number | null;
  /** Prediction interval. Null for historical periods. */
  lower: number | null;
  upper: number | null;
  /** The unadjusted model output, before any scenario is applied. */
  baseline: number | null;
  isForecast: boolean;
  horizon: number | null;
}

export interface Scenario {
  /**
   * Extra compounding growth per period, in percentage points, applied on top
   * of the model's own trend. 0 = ship the model's forecast unchanged.
   */
  growthPerPeriodPct: number;
  /** Change in marketing spend versus the trailing average, in percent. */
  spendChangePct: number;
  /**
   * Revenue elasticity of marketing spend: a 1% spend increase moves revenue
   * by this many percent. Typical paid-acquisition estimates sit at 0.1-0.3.
   */
  spendElasticity: number;
}

export const NEUTRAL_SCENARIO: Scenario = {
  growthPerPeriodPct: 0,
  spendChangePct: 0,
  spendElasticity: 0.15,
};
