"use client";

import Link from "next/link";
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { axisText } from "./forecast-chart";
import { IconArrow } from "./icons";
import { axisScale } from "@/lib/axis";
import { compactCurrency, fullCurrency, percent, signedPercent } from "@/lib/format";
import { describeMethods, verdict, type Comparison } from "@/lib/forecast/compare";
import { formatPeriod } from "@/lib/forecast/periods";
import type { BacktestPoint, Observation } from "@/lib/forecast/types";
import { useForecast } from "@/lib/store";

/** Average miss per method, closest first. Bar length is the miss. */
export function MethodBars({ comparison, seasonal }: { comparison: Comparison; seasonal: boolean }) {
  const methods = describeMethods(seasonal);
  const worst = Math.max(...comparison.ranked.map((r) => r.errorPct), 1e-9);
  return (
    <ol className="ff-bars">
      {comparison.ranked.map((r, i) => (
        <li key={r.id} data-model={r.id === "model" || undefined}>
          <span className="ff-bar-name">
            {methods[r.id].name}
            {i === 0 && <span className="s-pill s-pill-good">Closest</span>}
          </span>
          <span className="ff-bar-track" aria-hidden="true">
            <span style={{ width: `${(r.errorPct / worst) * 100}%` }} />
          </span>
          <strong>{percent(r.errorPct)}</strong>
        </li>
      ))}
    </ol>
  );
}

/** What was forecast one month ahead, beside what happened. */
export function HindsightChart({ points, observations }: { points: BacktestPoint[]; observations: Observation[] }) {
  const rows = points
    .filter((p) => p.horizon === 1)
    .slice(-12)
    .map((p) => ({
      period: observations[p.index].period,
      actual: p.actual,
      forecast: p.model,
      miss: p.actual > 0 ? (p.model / p.actual - 1) * 100 : 0,
    }));
  const worst = Math.ceil(Math.max(...rows.map((r) => Math.abs(r.miss))));
  const { top, ticks } = axisScale(Math.max(...rows.map((r) => Math.max(r.actual, r.forecast))));
  const title =
    rows.length === 1
      ? `The Hidden Month Landed Within ${worst}%`
      : `Every Hidden Month Landed Within ${worst}%`;

  return (
    <>
      <h3 className="s-h2">{title}</h3>
      <p className="s-sub">Forecast one month ahead, from earlier sales only.</p>
      <ul className="ff-legend">
        <li><i data-shape="line" /> What Happened</li>
        <li><i data-shape="dot" /> Forecast</li>
      </ul>
      <figure
        className="ff-plot ff-plot-side"
        role="img"
        aria-label={`${title}. ${rows
          .map((r) => `${formatPeriod(r.period)}: forecast ${compactCurrency(r.forecast)}, actual ${compactCurrency(r.actual)}`)
          .join(". ")}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 10, right: 14, left: 0, bottom: 0 }} accessibilityLayer={false}>
            <CartesianGrid stroke="var(--s-edge)" vertical={false} />
            <XAxis
              dataKey="period"
              interval="equidistantPreserveStart"
              minTickGap={10}
              tickFormatter={(p: string) => formatPeriod(p).slice(0, 3)}
              tick={axisText}
              tickLine={false}
              axisLine={{ stroke: "var(--s-edge-2)" }}
              dy={7}
              height={32}
            />
            <YAxis domain={[0, top]} ticks={ticks} tickFormatter={(v: number) => compactCurrency(v)} tick={axisText} tickLine={false} axisLine={false} width={52} />
            <Line dataKey="actual" stroke="var(--s-faint)" strokeWidth={2.5} strokeLinejoin="round" dot={false} activeDot={false} isAnimationActive={false} />
            <Line
              dataKey="forecast"
              stroke="none"
              dot={{ r: 5.5, fill: "var(--brand)", stroke: "var(--s-panel)", strokeWidth: 2 }}
              activeDot={{ r: 7, fill: "var(--brand)", stroke: "var(--s-panel)", strokeWidth: 2 }}
              isAnimationActive={false}
            />
            <Tooltip
              cursor={{ stroke: "var(--s-edge-2)", strokeWidth: 1.5 }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const row = active ? (payload?.[0]?.payload as (typeof rows)[number] | undefined) : undefined;
                if (!row) return null;
                return (
                  <div className="ff-tip">
                    <b>{formatPeriod(row.period)}</b>
                    <span>Forecast <strong>{fullCurrency(row.forecast)}</strong></span>
                    <span>What happened <strong>{fullCurrency(row.actual)}</strong></span>
                    <span>Off by <strong>{signedPercent(row.miss)}</strong></span>
                  </div>
                );
              }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </figure>
    </>
  );
}

export function AccuracySection() {
  const { output, comparison, observations } = useForecast();
  if (!output) return null;
  const seasonal = output.fitResult.params.kind === "holt-winters-additive";

  return (
    <section className="ff-section" aria-labelledby="accuracy">
      <div className="ff-section-head">
        <h2 id="accuracy">How Accurate Is It?</h2>
        <Link href="/model" className="ff-link">See How It Is Tested <IconArrow /></Link>
      </div>
      {comparison ? (
        <div className="ff-pair">
          <div className="s-card">
            <div className="ff-score">
              <strong>{percent(comparison.model.errorPct)}</strong>
              <p>
                <b>average miss.</b> Each of the last {comparison.months} months was
                hidden, forecast from earlier sales only, then compared with what
                really happened.
              </p>
            </div>
            <h3 className="ff-minor">Average Miss by Method</h3>
            <MethodBars comparison={comparison} seasonal={seasonal} />
            <p className="ff-verdict">{verdict(comparison, seasonal)}</p>
          </div>
          <div className="s-card">
            <HindsightChart points={output.accuracy.points} observations={observations} />
          </div>
        </div>
      ) : (
        <p className="s-card ff-body">
          There is too little history to test this forecast. Add more months to
          see how accurate it is.
        </p>
      )}
    </section>
  );
}
