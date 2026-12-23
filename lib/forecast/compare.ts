/** Ranks the backtested methods, closest first. */

import type { BacktestResult, ErrorMetrics } from "./types";

export type MethodId = "model" | "linear" | "naive" | "seasonalNaive";

export interface MethodScore {
  id: MethodId;
  /** Average miss as a percentage of the month's actual revenue. */
  errorPct: number;
  metrics: ErrorMetrics;
}

export interface Comparison {
  /** Sorted by average miss. Ties keep the simpler method first. */
  ranked: MethodScore[];
  best: MethodScore;
  /** The forecasting model's own row, wherever it finished. */
  model: MethodScore;
  /** Forecasts scored, and the number of different months they cover. */
  forecasts: number;
  months: number;
}

/** Two methods closer than this, in percentage points, count as level. */
export const NEAR_TIE = 0.5;

/** Null when the history is too short to test, or has no revenue to miss. */
export function compareMethods(accuracy: BacktestResult): Comparison | null {
  const simplestFirst: [MethodId, ErrorMetrics | null][] = [
    ["naive", accuracy.naive],
    ["seasonalNaive", accuracy.seasonalNaive],
    ["linear", accuracy.linear],
    ["model", accuracy.model],
  ];

  const ranked = simplestFirst
    .flatMap(([id, metrics]) =>
      metrics && Number.isFinite(metrics.mape)
        ? [{ id, errorPct: metrics.mape, metrics }]
        : [],
    )
    .sort((a, b) => a.errorPct - b.errorPct);

  const model = ranked.find((r) => r.id === "model");
  if (!model) return null;

  return {
    ranked,
    best: ranked[0],
    model,
    forecasts: accuracy.points.length,
    months: new Set(accuracy.points.map((p) => p.index)).size,
  };
}

/** What each method is called on screen, and what it does. */
export function describeMethods(seasonal: boolean): Record<
  MethodId,
  { name: string; short: string; what: string }
> {
  return {
    model: seasonal
      ? {
          name: "Seasonal Model",
          short: "the seasonal model",
          what: "Follows the trend and the pattern that repeats each year. This is the forecast shown.",
        }
      : {
          name: "Trend Model",
          short: "the trend model",
          what: "Follows the recent trend. This is the forecast shown.",
        },
    linear: {
      name: "Linear Regression",
      short: "linear regression",
      what: "Draws the best straight line through every past month and extends it.",
    },
    naive: {
      name: "Same as Last Month",
      short: "repeating last month",
      what: "Repeats the most recent month.",
    },
    seasonalNaive: {
      name: "Same Month Last Year",
      short: "repeating last year",
      what: "Repeats the same month from a year earlier.",
    },
  };
}

/** One or two sentences on who won, whoever that was. */
export function verdict(c: Comparison, seasonal: boolean): string {
  const methods = describeMethods(seasonal);
  const start = (s: string) => s[0].toUpperCase() + s.slice(1);

  if (c.best.id === "model") {
    const second = c.ranked[1];
    if (!second) return `${start(methods.model.short)} was closest.`;
    const gap = second.errorPct - c.model.errorPct;
    return gap < NEAR_TIE
      ? `${start(methods.model.short)} was closest, almost level with ${methods[second.id].short}.`
      : `${start(methods.model.short)} was closest, ${gap.toFixed(1)} points better than ${methods[second.id].short}.`;
  }

  const behind =
    c.model.errorPct - c.best.errorPct < NEAR_TIE ? "just ahead of" : "ahead of";
  return `${start(methods[c.best.id].short)} was closest here, ${behind} ${methods.model.short}. Treat this forecast with care.`;
}
