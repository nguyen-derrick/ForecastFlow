"use client";

/**
 * Model diagnostics.
 *
 * These are the charts that would normally live in a notebook and never be
 * shown. They are the point of the page: a forecast you cannot interrogate is
 * a decoration.
 */

import {
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartFrame, TooltipCard, type TableView } from "@/components/ds";
import {
  BAR_RADIUS,
  barCursorStyle,
  compactCurrency,
  fullCurrency,
  gridProps,
  metric,
  percent,
  xAxisProps,
  yAxisProps,
} from "@/lib/design/viz";
import { formatPeriod } from "@/lib/forecast/periods";
import { liveSeasonalIndices } from "@/lib/forecast/seasonality";
import type { ForecastOutput } from "@/lib/forecast/forecast";
import type { Observation } from "@/lib/forecast/types";

const ACCENT = "var(--viz-1)";
const POSITIVE = "var(--viz-1)";
const NEGATIVE = "var(--viz-8)";
const MUTED = "var(--ink-3)";

/* -------------------------------------------------------------------------- */
/* Model vs baselines                                                         */
/* -------------------------------------------------------------------------- */

export function BaselineComparison({ output }: { output: ForecastOutput }) {
  const { model, naive, seasonalNaive } = output.accuracy;

  const rows = [
    { name: "This model", mae: model.mae, mase: model.mase, isModel: true },
    { name: "Repeat last month", mae: naive.mae, mase: naive.mase, isModel: false },
    ...(seasonalNaive
      ? [
          {
            name: "Repeat same month last year",
            mae: seasonalNaive.mae,
            mase: seasonalNaive.mase,
            isModel: false,
          },
        ]
      : []),
  ];

  const table: TableView = {
    caption:
      "Mean absolute error and MASE for the fitted model against two naive baselines, measured out of sample.",
    columns: ["Method", "MAE", "MASE"],
    rows: rows.map((r) => [r.name, fullCurrency(r.mae), metric(r.mase)]),
  };

  return (
    <ChartFrame
      title="Does the model beat doing nothing?"
      subtitle="Mean absolute error, out of sample. Lower is better."
      table={table}
      height={210}
      footnote="A forecast only earns its complexity by beating the naive alternatives. If the first bar is not the shortest, the honest move is to ship a naive forecast instead."
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ top: 4, right: 64, left: 4, bottom: 0 }}
        >
          <CartesianGrid {...gridProps} vertical horizontal={false} />
          <XAxis
            type="number"
            {...xAxisProps}
            tickFormatter={(v: number) => compactCurrency(v)}
          />
          <YAxis
            type="category"
            dataKey="name"
            {...yAxisProps}
            width={168}
            tick={{ fill: "var(--ink-2)", fontSize: 11 }}
          />
          <Tooltip
            cursor={barCursorStyle}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const r = payload[0].payload as (typeof rows)[number];
              return (
                <TooltipCard
                  heading={r.name}
                  rows={[
                    { label: "MAE", value: fullCurrency(r.mae) },
                    { label: "MASE", value: metric(r.mase) },
                  ]}
                  note={r.isModel ? "The fitted model" : "Naive baseline"}
                />
              );
            }}
          />
          <Bar
            dataKey="mae"
            radius={[0, 4, 4, 0]}
            barSize={22}
            isAnimationActive={false}
            className="viz-mark"
            label={{
              position: "right",
              formatter: (v: number) => compactCurrency(v),
              fill: "var(--ink-2)",
              fontSize: 11,
            }}
          >
            {/* The model is emphasized; the baselines recede. Color is not
                encoding a category here, only which bar is the subject. */}
            {rows.map((r) => (
              <Cell key={r.name} fill={r.isModel ? ACCENT : MUTED} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

/* -------------------------------------------------------------------------- */
/* Error by horizon                                                          */
/* -------------------------------------------------------------------------- */

export function ErrorByHorizon({ output }: { output: ForecastOutput }) {
  const rows = output.accuracy.byHorizon.map((h) => ({
    name: `${h.horizon} mo`,
    mae: h.mae,
    sd: h.sd,
    n: h.n,
  }));

  if (rows.length === 0) return null;

  const table: TableView = {
    caption: "Out-of-sample mean absolute error and error standard deviation at each forecast horizon.",
    columns: ["Horizon", "MAE", "Error SD", "Points scored"],
    rows: output.accuracy.byHorizon.map((h) => [
      `${h.horizon} month${h.horizon === 1 ? "" : "s"}`,
      fullCurrency(h.mae),
      fullCurrency(h.sd),
      String(h.n),
    ]),
  };

  return (
    <ChartFrame
      title="Error by how far ahead you look"
      subtitle="Each horizon scored separately across the rolling origins"
      table={table}
      height={210}
      footnote="These standard deviations are what set the width of the prediction bands on the forecast chart. Horizons with fewer scored points carry a less reliable estimate — the table shows the counts."
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 4, right: 8, left: 4, bottom: 0 }}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="name" {...xAxisProps} />
          <YAxis {...yAxisProps} tickFormatter={(v: number) => compactCurrency(v)} />
          <Tooltip
            cursor={barCursorStyle}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const r = payload[0].payload as (typeof rows)[number];
              return (
                <TooltipCard
                  heading={`${label} ahead`}
                  rows={[
                    { label: "MAE", value: fullCurrency(r.mae) },
                    { label: "Error SD", value: fullCurrency(r.sd) },
                  ]}
                  note={`${r.n} point${r.n === 1 ? "" : "s"} scored`}
                />
              );
            }}
          />
          <Bar
            dataKey="mae"
            fill={ACCENT}
            radius={BAR_RADIUS}
            maxBarSize={56}
            isAnimationActive={false}
            className="viz-mark"
          />
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

/* -------------------------------------------------------------------------- */
/* Seasonal indices                                                          */
/* -------------------------------------------------------------------------- */

export function SeasonalIndices({
  output,
  observations,
}: {
  output: ForecastOutput;
  observations: Observation[];
}) {
  const indices = liveSeasonalIndices(output.fitResult, observations);
  if (indices.length === 0) return null;

  const rows = indices.map((i) => ({ name: i.monthShort, value: i.value }));

  const table: TableView = {
    caption: "Fitted additive seasonal index for each calendar month, as a currency offset from the underlying level.",
    columns: ["Month", "Offset from trend"],
    rows: indices.map((i) => [
      i.monthName,
      `${i.value > 0 ? "+" : ""}${fullCurrency(i.value)}`,
    ]),
  };

  return (
    <ChartFrame
      title="What the model learned about the calendar"
      subtitle="Additive seasonal index per month, relative to the underlying level"
      table={table}
      height={230}
      footnote="A diverging scale: blue above trend, red below, with a neutral zero line. Direction above or below the axis carries the sign on its own, so the color is reinforcement rather than the only cue."
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 4, right: 8, left: 4, bottom: 0 }}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="name" {...xAxisProps} />
          <YAxis {...yAxisProps} tickFormatter={(v: number) => compactCurrency(v)} />
          <ReferenceLine y={0} stroke="var(--axis)" />
          <Tooltip
            cursor={barCursorStyle}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const r = payload[0].payload as (typeof rows)[number];
              return (
                <TooltipCard
                  heading={String(label)}
                  rows={[
                    {
                      label: r.value >= 0 ? "Above trend" : "Below trend",
                      value: fullCurrency(Math.abs(r.value)),
                    },
                  ]}
                />
              );
            }}
          />
          <Bar
            dataKey="value"
            radius={BAR_RADIUS}
            maxBarSize={34}
            isAnimationActive={false}
            className="viz-mark"
          >
            {rows.map((r) => (
              <Cell key={r.name} fill={r.value >= 0 ? POSITIVE : NEGATIVE} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

/* -------------------------------------------------------------------------- */
/* Residuals                                                                 */
/* -------------------------------------------------------------------------- */

export function ResidualChart({
  output,
  observations,
}: {
  output: ForecastOutput;
  observations: Observation[];
}) {
  const rows: { name: string; residual: number }[] = [];
  output.fitResult.residuals.forEach((r, i) => {
    if (r === null) return;
    rows.push({ name: formatPeriod(observations[i].period), residual: r });
  });

  if (rows.length < 3) return null;

  const mean = rows.reduce((a, r) => a + r.residual, 0) / rows.length;

  const table: TableView = {
    caption: "One-step-ahead in-sample residuals, actual minus fitted, by period.",
    columns: ["Period", "Residual"],
    rows: rows.map((r) => [
      r.name,
      `${r.residual > 0 ? "+" : ""}${fullCurrency(r.residual)}`,
    ]),
  };

  return (
    <ChartFrame
      title="Residuals over time"
      subtitle="Actual minus one-step-ahead fit. Should look like noise around zero."
      table={table}
      height={210}
      footnote={`Mean residual is ${
        mean >= 0 ? "+" : ""
      }${compactCurrency(mean)}. A mean far from zero means the model is biased rather than merely imprecise, and a visible run of same-signed bars means it is lagging a change in the series instead of tracking it.`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 4, right: 8, left: 4, bottom: 0 }}>
          <CartesianGrid {...gridProps} />
          <XAxis
            dataKey="name"
            {...xAxisProps}
            minTickGap={26}
            tickFormatter={(v: string) => v.replace(" 20", " '")}
          />
          <YAxis {...yAxisProps} tickFormatter={(v: number) => compactCurrency(v)} />
          <ReferenceLine y={0} stroke="var(--axis)" />
          <Tooltip
            cursor={barCursorStyle}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const r = payload[0].payload as (typeof rows)[number];
              return (
                <TooltipCard
                  heading={String(label)}
                  rows={[
                    {
                      label: r.residual >= 0 ? "Under-predicted by" : "Over-predicted by",
                      value: fullCurrency(Math.abs(r.residual)),
                    },
                  ]}
                />
              );
            }}
          />
          <Bar
            dataKey="residual"
            radius={[2, 2, 0, 0]}
            maxBarSize={14}
            isAnimationActive={false}
            className="viz-mark"
          >
            {rows.map((r) => (
              <Cell
                key={r.name}
                fill={r.residual >= 0 ? POSITIVE : NEGATIVE}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

export { percent };
