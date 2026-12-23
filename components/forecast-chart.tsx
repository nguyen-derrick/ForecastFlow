"use client";

/**
 * Past sales, forecast and likely range.
 *
 * Past and forecast are one color because they are one measure. The solid
 * filled line is what happened, the dashed line is what is predicted, and the
 * shaded band is how far off it could be.
 */

import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { axisScale } from "@/lib/axis";
import { compactCurrency, fullCurrency } from "@/lib/format";
import { formatPeriod } from "@/lib/forecast/periods";
import type { ForecastPoint } from "@/lib/forecast/types";

interface Row {
  period: string;
  past: number | null;
  forecast: number | null;
  range: [number, number] | null;
  /** The forecast before the sliders moved. */
  before: number | null;
}

export const axisText = { fill: "var(--s-dim)", fontSize: 13 } as const;

export function ForecastChart({
  points,
  peak,
  changed,
  hasRange,
  summary,
}: {
  points: ForecastPoint[];
  peak: ForecastPoint;
  /** True when a slider has moved the forecast. */
  changed: boolean;
  hasRange: boolean;
  /** Spoken description of the chart. */
  summary: string;
}) {
  const last = points.findIndex((p) => p.isForecast) - 1;

  const rows: Row[] = points.map((p, i) => {
    // The forecast line starts from the last real month so the two lines meet.
    // It is a drawing detail: the tooltip and the table leave it out.
    const join = i === last ? p.actual : null;
    return {
      period: p.period,
      past: p.actual,
      forecast: join ?? p.forecast,
      range:
        !hasRange ? null
        : join !== null ? [join, join]
        : p.lower !== null && p.upper !== null ? [p.lower, p.upper]
        : null,
      before: changed ? (join ?? p.baseline) : null,
    };
  });

  const { top, ticks: yTicks } = axisScale(
    Math.max(...rows.map((r) => Math.max(r.past ?? 0, r.forecast ?? 0, r.range?.[1] ?? 0))),
  );
  // January and July for long histories, every other month for short ones.
  const ticks = rows
    .map((r) => r.period)
    .filter((period) =>
      rows.length > 30
        ? /-(01|07)$/.test(period)
        : rows.length > 14 ? /-(01|04|07|10)$/.test(period) : true,
    );

  return (
    <figure className="ff-plot ff-plot-main" role="img" aria-label={summary}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 26, right: 14, left: 0, bottom: 0 }} accessibilityLayer={false}>
          <CartesianGrid stroke="var(--s-edge)" vertical={false} />
          <XAxis
            dataKey="period"
            ticks={ticks}
            interval="equidistantPreserveStart"
            minTickGap={18}
            tickFormatter={formatPeriod}
            tick={axisText}
            tickLine={false}
            axisLine={{ stroke: "var(--s-edge-2)" }}
            dy={7}
            height={32}
          />
          <YAxis
            domain={[0, top]}
            ticks={yTicks}
            tickFormatter={(v: number) => compactCurrency(v)}
            tick={axisText}
            tickLine={false}
            axisLine={false}
            width={52}
          />

          <ReferenceArea
            x1={rows[0].period}
            x2={rows[last].period}
            fill="none"
            label={{ value: "Past Sales", position: "insideTopLeft", fill: "var(--s-ink)", fontSize: 14, fontWeight: 600, offset: 10 }}
          />
          <ReferenceArea
            x1={rows[last].period}
            x2={rows[rows.length - 1].period}
            fill="none"
            label={{ value: "Forecast", position: "insideTopLeft", fill: "var(--brand)", fontSize: 14, fontWeight: 600, offset: 10 }}
          />

          <Area dataKey="past" type="linear" stroke="none" fill="var(--brand-soft)" fillOpacity={1} isAnimationActive={false} activeDot={false} />
          <Area className="ff-reveal" dataKey="range" type="linear" stroke="none" fill="var(--ff-band)" fillOpacity={1} isAnimationActive={false} activeDot={false} />
          <ReferenceLine x={rows[last].period} stroke="var(--s-edge-2)" strokeWidth={1.5} strokeDasharray="4 4" />

          {/* Always mounted, and empty until a slider moves. Adding it later
              would remount the lines after it and replay their entrance. */}
          <Line dataKey="before" stroke="var(--s-faint)" strokeWidth={2} strokeDasharray="1 5" strokeLinecap="round" dot={false} activeDot={false} isAnimationActive={false} />
          <Line dataKey="past" stroke="var(--brand)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" dot={false} activeDot={{ r: 5, stroke: "var(--s-panel)", strokeWidth: 2, fill: "var(--brand)" }} isAnimationActive={false} />
          <Line className="ff-reveal" dataKey="forecast" stroke="var(--brand)" strokeWidth={3} strokeDasharray="3 7" strokeLinecap="round" strokeLinejoin="round" dot={false} activeDot={{ r: 5, stroke: "var(--s-panel)", strokeWidth: 2, fill: "var(--brand)" }} isAnimationActive={false} />

          <ReferenceDot
            x={peak.period}
            y={peak.forecast ?? 0}
            r={7}
            fill="var(--brand)"
            stroke="var(--s-panel)"
            strokeWidth={2.5}
            isFront
          />

          <Tooltip
            cursor={{ stroke: "var(--s-edge-2)", strokeWidth: 1.5 }}
            isAnimationActive={false}
            content={({ active, payload }) => {
              const row = active ? (payload?.[0]?.payload as Row | undefined) : undefined;
              if (!row) return null;
              const past = row.past !== null;
              return (
                <div className="ff-tip">
                  <b>{formatPeriod(row.period)}</b>
                  <span>{past ? "Past sales" : "Forecast"} <strong>{fullCurrency((past ? row.past : row.forecast) ?? 0)}</strong></span>
                  {!past && row.range && (
                    <span>Likely range <strong>{compactCurrency(row.range[0])} to {compactCurrency(row.range[1])}</strong></span>
                  )}
                  {!past && row.before !== null && (
                    <span>Before your changes <strong>{fullCurrency(row.before)}</strong></span>
                  )}
                </div>
              );
            }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </figure>
  );
}
