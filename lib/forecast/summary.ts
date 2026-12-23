/** The headline figures shown at the top of the app. */

import type { ForecastOutput } from "./forecast";
import type { ForecastPoint } from "./types";

export interface ForecastSummary {
  /** Total of the forecast months, with any what-if settings applied. */
  total: number;
  /**
   * Total of the same calendar months in the history: the last 12 months for
   * a 12-month forecast, the same quarter last year for a 3-month one. Null
   * when the history does not reach back far enough.
   */
  previous: number | null;
  /** Percent change from `previous` to `total`. */
  changePct: number | null;
  /** Percent change the what-if settings make to the model's own total. */
  liftPct: number;
  /**
   * Every month's low end added up, and every month's high end. This assumes
   * all months miss in the same direction, so it is on the wide side. Null
   * when there was too little history to test the model.
   */
  range: { low: number; high: number } | null;
  /** The forecast month with the most revenue. */
  peak: ForecastPoint;
}

export function summarize(output: ForecastOutput): ForecastSummary {
  const history = output.points.filter((p) => !p.isForecast);
  const ahead = output.points.filter((p) => p.isForecast);
  const total = output.forecastTotal;

  // Step back whole years, so a short forecast is compared with the same
  // season rather than with whichever months came last.
  const back = Math.ceil(ahead.length / 12) * 12;
  const start = history.length - back;
  const previous =
    start >= 0
      ? history
          .slice(start, start + ahead.length)
          .reduce((sum, p) => sum + (p.actual ?? 0), 0)
      : null;

  return {
    total,
    previous,
    changePct:
      previous !== null && previous > 0 ? (total / previous - 1) * 100 : null,
    liftPct:
      output.baselineTotal > 0 ? (total / output.baselineTotal - 1) * 100 : 0,
    range:
      output.accuracy.points.length > 0
        ? {
            low: ahead.reduce((sum, p) => sum + (p.lower ?? 0), 0),
            high: ahead.reduce((sum, p) => sum + (p.upper ?? 0), 0),
          }
        : null,
    peak: ahead.reduce((best, p) =>
      (p.forecast ?? 0) > (best.forecast ?? 0) ? p : best,
    ),
  };
}
