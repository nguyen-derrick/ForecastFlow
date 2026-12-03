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
   * Mean absolute scaled error. < 1 means the model beats a seasonal-naive
   * forecast; >= 1 means it does not, and you should ship the naive one.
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
  /** Standard deviation of the errors at this horizon. */
  sd: number;
  n: number;
}

export interface BacktestResult {
  model: ErrorMetrics;
  /** Repeat the last observed value. */
  naive: ErrorMetrics;
  /** Repeat the value one season ago. Absent when the series is too short. */
  seasonalNaive: ErrorMetrics | null;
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
