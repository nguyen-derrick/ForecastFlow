"use client";

/**
 * Actual vs forecast, with a measured prediction interval.
 *
 * COLOR DECISION, since it is the one most likely to be questioned: actual and
 * forecast are the SAME HUE, separated by a dash pattern, and the interval is
 * a wash of that hue. Two different colors would imply two different measures.
 * There is only one measure here — monthly revenue — split by how much is
 * known about it. The dash pattern carries that distinction into grayscale
 * printing and into the legend swatch, where a second hue would not.
 */

import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartFrame,
  TooltipCard,
  type SeriesDef,
  type TableView,
} from "@/components/ds";
import {
  BAR_RADIUS,
  LINE_WIDTH,
  compactCurrency,
  cursorStyle,
  fullCurrency,
  gridProps,
  xAxisProps,
  yAxisProps,
} from "@/lib/design/viz";
import { formatPeriod } from "@/lib/forecast/periods";
import type { ForecastPoint } from "@/lib/forecast/types";

const ACTUAL = "var(--viz-1)";
const INK_3 = "var(--ink-3)";

type Row = {
  period: string;
  label: string;
  actual: number | null;
  forecast: number | null;
  fitted: number | null;
  /** Lower bound, used as the invisible base of the stacked band. */
  bandBase: number | null;
  /** Band thickness, stacked on bandBase to draw the interval. */
  bandHeight: number | null;
};

export function ForecastChart({
  points,
  showFitted = false,
  caveat,
  horizon,
}: {
  points: ForecastPoint[];
  showFitted?: boolean;
  caveat: string;
  horizon: number;
}) {
  const lastActualIndex = points.reduce(
    (acc, p, i) => (p.actual !== null ? i : acc),
    -1,
  );
  const handoffPeriod =
    lastActualIndex >= 0 ? points[lastActualIndex].period : null;

  const rows: Row[] = points.map((p, i) => {
    // At the handoff period the forecast series is seeded with the last actual
    // so the solid and dashed lines meet instead of leaving a visual gap. This
    // is a rendering join, not a forecast — the table view and every exported
    // figure come from `points`, where this period has no forecast value.
    const isHandoff = i === lastActualIndex;

    const forecast = isHandoff ? p.actual : p.forecast;
    const lower = isHandoff ? p.actual : p.lower;
    const upper = isHandoff ? p.actual : p.upper;

    return {
      period: p.period,
      label: formatPeriod(p.period),
      actual: p.actual,
      forecast,
      fitted: showFitted ? p.fitted : null,
      bandBase: lower,
      bandHeight: lower !== null && upper !== null ? upper - lower : null,
    };
  });

  const series: SeriesDef[] = [
    { name: "Actual", color: ACTUAL, shape: "line" },
    { name: "Forecast", color: ACTUAL, shape: "dashed" },
    { name: "95% interval", color: ACTUAL, shape: "area" },
    ...(showFitted
      ? [{ name: "Model fit (in-sample)", color: INK_3, shape: "dotted" as const }]
      : []),
  ];

  const table: TableView = {
    caption: `Monthly revenue: actuals, model forecast and 95% prediction interval across ${points.length} periods.`,
    columns: ["Period", "Actual", "Forecast", "95% low", "95% high"],
    rows: points.map((p) => [
      formatPeriod(p.period),
      p.actual === null ? "—" : fullCurrency(p.actual),
      p.forecast === null ? "—" : fullCurrency(p.forecast),
      p.lower === null ? "—" : fullCurrency(p.lower),
      p.upper === null ? "—" : fullCurrency(p.upper),
    ]),
  };

  return (
    <ChartFrame
      level={2}
      title="Monthly revenue: actual and forecast"
      subtitle={`${points.filter((p) => p.actual !== null).length} periods of history, ${horizon} forecast`}
      series={series}
      table={table}
      height={360}
      footnote={caveat}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id="ffBand" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={ACTUAL} stopOpacity={0.22} />
              <stop offset="100%" stopColor={ACTUAL} stopOpacity={0.1} />
            </linearGradient>
          </defs>

          <CartesianGrid {...gridProps} />

          <XAxis
            dataKey="label"
            {...xAxisProps}
            minTickGap={28}
            tickFormatter={(v: string) => v.replace(" 20", " '")}
          />
          <YAxis
            {...yAxisProps}
            tickFormatter={(v: number) => compactCurrency(v)}
            domain={[0, "auto"]}
          />

          {/* Interval band: an invisible base plus a visible thickness, stacked.
              Drawn first so both lines sit on top of it. */}
          <Area
            dataKey="bandBase"
            stackId="ci"
            stroke="none"
            fill="none"
            isAnimationActive={false}
            legendType="none"
            activeDot={false}
          />
          <Area
            dataKey="bandHeight"
            stackId="ci"
            stroke="none"
            fill="url(#ffBand)"
            isAnimationActive={false}
            legendType="none"
            activeDot={false}
            className="viz-mark"
          />

          {handoffPeriod ? (
            <ReferenceLine
              x={formatPeriod(handoffPeriod)}
              stroke="var(--line-strong)"
              strokeDasharray="3 3"
              label={{
                value: "forecast →",
                position: "insideTopRight",
                fill: "var(--ink-3)",
                fontSize: 10,
              }}
            />
          ) : null}

          {showFitted ? (
            <Line
              dataKey="fitted"
              stroke={INK_3}
              strokeWidth={1.5}
              strokeDasharray="1.5 2.5"
              dot={false}
              isAnimationActive={false}
              connectNulls
              className="viz-mark"
            />
          ) : null}

          <Line
            dataKey="actual"
            stroke={ACTUAL}
            strokeWidth={LINE_WIDTH}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--surface-1)" }}
            isAnimationActive={false}
            className="viz-mark"
          />
          <Line
            dataKey="forecast"
            stroke={ACTUAL}
            strokeWidth={LINE_WIDTH}
            strokeDasharray="5 4"
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--surface-1)" }}
            isAnimationActive={false}
            connectNulls
            className="viz-mark"
          />

          <Tooltip
            cursor={cursorStyle}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0].payload as Row;

              const rowsOut: {
                label: string;
                value: string;
                color?: string;
                shape?: SeriesDef["shape"];
              }[] = [];

              if (row.actual !== null) {
                rowsOut.push({
                  label: "Actual",
                  value: fullCurrency(row.actual),
                  color: ACTUAL,
                  shape: "line",
                });
              }
              // Suppress the handoff join, which is the actual repeated.
              if (row.forecast !== null && row.actual === null) {
                rowsOut.push({
                  label: "Forecast",
                  value: fullCurrency(row.forecast),
                  color: ACTUAL,
                  shape: "dashed",
                });
                if (row.bandBase !== null && row.bandHeight !== null) {
                  rowsOut.push({
                    label: "95% interval",
                    value: `${compactCurrency(row.bandBase)} – ${compactCurrency(
                      row.bandBase + row.bandHeight,
                    )}`,
                    color: ACTUAL,
                    shape: "area",
                  });
                }
              }
              if (row.fitted !== null) {
                rowsOut.push({
                  label: "Model fit",
                  value: fullCurrency(row.fitted),
                  color: INK_3,
                  shape: "dotted",
                });
              }
              if (rowsOut.length === 0) return null;

              return <TooltipCard heading={String(label)} rows={rowsOut} />;
            }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

export { BAR_RADIUS };
