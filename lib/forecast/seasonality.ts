/**
 * Reading the fitted seasonal indices back out of the model.
 *
 * `state.seasonals` is a running array indexed by TIME, not by calendar month:
 * entry i is the seasonal effect for observation i, and the smoother writes
 * one cycle ahead as it goes. So the live estimates are the m entries starting
 * at index n, and mapping them onto calendar months means walking forward from
 * the month after the last observation. Getting that offset wrong silently
 * relabels every month, which is why this lives in one tested place.
 */

import type { FitResult, Observation } from "./types";

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export interface SeasonalIndex {
  /** 0 = January. */
  monthIndex: number;
  monthName: string;
  monthShort: string;
  /** Currency offset from the underlying level. */
  value: number;
}

/**
 * Returns the live seasonal indices in CALENDAR order (January first), or an
 * empty array when the fitted model has no seasonal component.
 */
export function liveSeasonalIndices(
  fitResult: FitResult,
  observations: Observation[],
): SeasonalIndex[] {
  const { params, state } = fitResult;
  if (params.kind !== "holt-winters-additive") return [];

  const m = params.seasonLength;
  if (m !== 12) return [];

  const n = observations.length;
  if (n === 0) return [];

  const lastMonth = Number(observations[n - 1].period.slice(5, 7)) - 1;
  if (!Number.isFinite(lastMonth)) return [];

  const byMonth = new Map<number, number>();
  for (let h = 0; h < m; h++) {
    const value = state.seasonals[n + h];
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    // seasonals[n + h] applies to the period at horizon h + 1.
    byMonth.set((lastMonth + 1 + h) % 12, value);
  }
  if (byMonth.size < m) return [];

  return Array.from({ length: 12 }, (_, monthIndex) => ({
    monthIndex,
    monthName: MONTH_NAMES[monthIndex],
    monthShort: MONTH_SHORT[monthIndex],
    value: byMonth.get(monthIndex) as number,
  }));
}

/** Peak, trough and the swing between them. Null when not seasonal. */
export function seasonalSwing(indices: SeasonalIndex[]): {
  peak: SeasonalIndex;
  trough: SeasonalIndex;
  swing: number;
} | null {
  if (indices.length === 0) return null;
  const sorted = [...indices].sort((a, b) => b.value - a.value);
  const peak = sorted[0];
  const trough = sorted[sorted.length - 1];
  return { peak, trough, swing: peak.value - trough.value };
}
