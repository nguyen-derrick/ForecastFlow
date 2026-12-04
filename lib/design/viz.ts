/**
 * Lens Design System — shared visualization layer
 * -----------------------------------------------------------------------------
 * Identical in ChurnLens and ForecastFlow. Everything here resolves to the CSS
 * custom properties in app/tokens.css, so a theme change happens in one place
 * and charts follow automatically — including the light/dark swap, which is a
 * selected palette rather than an inverted one.
 *
 * Read tokens.css before changing any color in here. The categorical order is
 * a validated CVD-safety mechanism, not a preference.
 */

/** A CSS custom property reference, usable anywhere a color string is taken. */
const v = (name: string) => `var(--${name})`;

/* ---------------------------------------------------------------------------
   Categorical series
   --------------------------------------------------------------------------- */

/**
 * The categorical slots, in FIXED order. Index 0 is always the first series.
 *
 * Never cycle this array. A ninth series is not a generated hue — it folds
 * into an "Other" bucket, becomes small multiples, or the chart is faceted.
 */
export const SERIES = [
  v("viz-1"),
  v("viz-2"),
  v("viz-3"),
  v("viz-4"),
  v("viz-5"),
  v("viz-6"),
  v("viz-7"),
  v("viz-8"),
] as const;

/**
 * Hard cap for forms where every series can sit beside every other one —
 * scatter, bubble, choropleth, small multiples. Only the first three slots
 * clear the all-pairs CVD and normal-vision floors in both modes; slot 4 puts
 * yellow next to orange, which fails. Past three: fold to "Other" or facet.
 */
export const ALL_PAIRS_SERIES_CAP = 3;

/**
 * Slots that fall below 3:1 against the LIGHT surface (0-indexed: orange,
 * aqua, yellow, magenta). Using one of these obliges visible direct labels or
 * the table view — <ChartFrame> provides the latter. This is the relief rule.
 */
export const LOW_CONTRAST_LIGHT_SLOTS = [1, 2, 3, 4] as const;

export function seriesColor(index: number): string {
  if (index < 0 || index >= SERIES.length) {
    throw new Error(
      `seriesColor: slot ${index} is out of range. The palette has ${SERIES.length} ` +
        `slots and is never cycled — fold extra series into "Other" or facet the chart.`,
    );
  }
  return SERIES[index];
}

/* ---------------------------------------------------------------------------
   Sequential + status
   --------------------------------------------------------------------------- */

/** One hue, light to dark. For continuous magnitude only. */
export const SEQUENTIAL = [
  v("seq-100"),
  v("seq-250"),
  v("seq-400"),
  v("seq-450"),
  v("seq-550"),
  v("seq-700"),
] as const;

/**
 * For DISCRETE ordered marks (tiers, funnel stages) the step nearest the
 * surface must still clear 2:1, so an ordinal ramp starts one step in.
 */
export const ORDINAL = SEQUENTIAL.slice(1, 5);

export type StatusTone = "good" | "warning" | "serious" | "critical" | "neutral";

/** Status FILLS. Reserved — never reused as a series color. */
export const STATUS_FILL: Record<StatusTone, string> = {
  good: v("good"),
  warning: v("warning"),
  serious: v("serious"),
  critical: v("critical"),
  neutral: v("ink-3"),
};

/** Status as TEXT. The raw fills are illegal as small text. */
export const STATUS_INK: Record<StatusTone, string> = {
  good: v("good-ink"),
  warning: v("warning-ink"),
  serious: v("serious-ink"),
  critical: v("critical-ink"),
  neutral: v("ink-2"),
};

/** Yellow and warning take a dark label; everything else takes white. */
export function labelOnFill(tone: StatusTone | number): string {
  const invert = tone === "warning" || tone === 3; /* slot 4 = yellow */
  return invert ? v("on-fill-inverted") : v("on-fill");
}

/* ---------------------------------------------------------------------------
   Chart chrome — Recharts-shaped style objects
   --------------------------------------------------------------------------- */

export const GRID = v("grid");
export const AXIS_LINE = v("axis");
export const SURFACE = v("surface-1");

/** Axis tick labels: secondary ink, tabular figures so ticks align. */
export const tickStyle = {
  fill: v("ink-2"),
  fontSize: 11,
  fontVariantNumeric: "tabular-nums",
} as const;

/** Recessive grid: horizontal hairlines only. Vertical grid is noise. */
export const gridProps = {
  stroke: GRID,
  strokeDasharray: "0",
  vertical: false,
} as const;

export const xAxisProps = {
  tick: tickStyle,
  axisLine: { stroke: AXIS_LINE },
  tickLine: false,
  dy: 6,
} as const;

export const yAxisProps = {
  tick: tickStyle,
  axisLine: false,
  tickLine: false,
  width: 56,
} as const;

/** Tooltip surface. Matches Panel so the tooltip reads as part of the system. */
export const tooltipStyle = {
  background: v("surface-1"),
  border: `1px solid ${v("line-strong")}`,
  borderRadius: "var(--r-md)",
  boxShadow: "var(--shadow-3)",
  fontSize: 12,
  padding: "8px 10px",
  color: v("ink-1"),
} as const;

/** Hover band behind the crosshair — a wash, never a hard fill. */
export const cursorStyle = {
  stroke: v("line-strong"),
  strokeWidth: 1,
  strokeDasharray: "3 3",
} as const;

export const barCursorStyle = { fill: "rgba(128,128,128,0.08)" } as const;

/* Mark specs. Thin marks, 4px rounded data-ends, >=8px hit targets. */
export const LINE_WIDTH = 2;
export const BAR_RADIUS: [number, number, number, number] = [4, 4, 0, 0];
export const DOT_RADIUS = 4;
export const ACTIVE_DOT_RADIUS = 5;
/** A 2px surface ring keeps overlapping marks legible. */
export const activeDot = {
  r: ACTIVE_DOT_RADIUS,
  strokeWidth: 2,
  stroke: SURFACE,
} as const;
/** 2px spacer between adjacent/stacked fills. */
export const STACK_GAP = { stroke: SURFACE, strokeWidth: 2 } as const;

/* ---------------------------------------------------------------------------
   Formatters
   --------------------------------------------------------------------------- */

/** $1.2M / $84.5k / $920 — for axis ticks and tiles where space is tight. */
export function compactCurrency(n: number, currency = "USD"): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  const sym = currency === "USD" ? "$" : "";
  if (abs >= 1_000_000_000) return `${sign}${sym}${(abs / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${sign}${sym}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${sign}${sym}${Math.round(abs / 1000)}k`;
  if (abs >= 1_000) return `${sign}${sym}${(abs / 1000).toFixed(1)}k`;
  return `${sign}${sym}${Math.round(abs)}`;
}

/** $1,284,500 — for tooltips and tables, where the exact figure matters. */
export function fullCurrency(n: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

export function percent(n: number, digits = 1): string {
  return `${n >= 0 ? "" : "-"}${Math.abs(n).toFixed(digits)}%`;
}

/** Always carries its sign — for deltas, where direction is the point. */
export function signedPercent(n: number, digits = 1): string {
  return `${n > 0 ? "+" : n < 0 ? "-" : ""}${Math.abs(n).toFixed(digits)}%`;
}

export function count(n: number): string {
  return new Intl.NumberFormat("en-US").format(Math.round(n));
}

/** 2 sig figs below 10, else whole — for error metrics in model units. */
export function metric(n: number): string {
  if (!Number.isFinite(n)) return "—";
  if (Math.abs(n) >= 100) return Math.round(n).toLocaleString("en-US");
  if (Math.abs(n) >= 10) return n.toFixed(1);
  return n.toFixed(2);
}
