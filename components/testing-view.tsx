"use client";

import { useMemo } from "react";
import { Bar, BarChart, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { axisText } from "./forecast-chart";
import { IconAlert } from "./icons";
import { compactCurrency, fullCurrency, percent, signedPercent } from "@/lib/format";
import { describeMethods, verdict } from "@/lib/forecast/compare";
import { formatPeriod } from "@/lib/forecast/periods";
import { liveSeasonalIndices, seasonalSwing } from "@/lib/forecast/seasonality";
import { list, runRules } from "@/lib/insights/engine";
import { FORECAST_RULES } from "@/lib/insights/rules";
import { useForecast } from "@/lib/store";
import type { ForecastOutput } from "@/lib/forecast/forecast";
import type { Observation } from "@/lib/forecast/types";

/** Already shown on this page as a chart or a table. */
const SHOWN_ELSEWHERE = new Set(["baseline-comparison", "seasonality-shape"]);

export function TestingView() {
  const { output, comparison, observations, scenario, horizon, error } = useForecast();

  const findings = useMemo(
    () =>
      output
        ? runRules(FORECAST_RULES, { observations, output, scenario, horizon })
            .filter((f) => !SHOWN_ELSEWHERE.has(f.id))
            .slice(0, 4)
        : [],
    [output, observations, scenario, horizon],
  );

  if (!output) return <p className="s-card ff-body">{error}</p>;

  const { params } = output.fitResult;
  const seasonal = params.kind === "holt-winters-additive";
  const methods = describeMethods(seasonal);
  const { accuracy } = output;

  return (
    <div className="ff-stack">
      {comparison ? (
        <>
          <TestRounds output={output} observations={observations} />

          <section className="s-card" aria-labelledby="scores">
            <h2 id="scores">Which Method Was Closest?</h2>
            <p className="s-sub">
              {verdict(comparison, seasonal)} All {comparison.ranked.length} were
              scored on the same {comparison.forecasts} forecasts across{" "}
              {comparison.months} months.
            </p>
            <table className="ff-table ff-scores">
              <thead>
                <tr><th scope="col">Method</th><th scope="col">Average Miss</th><th scope="col">In Dollars</th></tr>
              </thead>
              <tbody>
                {comparison.ranked.map((r, i) => (
                  <tr key={r.id} data-model={r.id === "model" || undefined}>
                    <th scope="row">
                      <span>{methods[r.id].name} {i === 0 && <span className="s-pill s-pill-good">Closest</span>}</span>
                      <small>{methods[r.id].what}</small>
                    </th>
                    <td><b>{percent(r.errorPct)}</b></td>
                    <td>{compactCurrency(r.metrics.mae)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      ) : (
        <p className="s-card ff-body">There is too little history to test this forecast. Load more months to see how accurate it is.</p>
      )}

      <div className="ff-pair">
        <SeasonalPattern output={output} observations={observations} />
        <section className="s-card" aria-labelledby="findings">
          <h2 id="findings">What Stands Out</h2>
          <ul className="ff-findings">
            {findings.map((f) => {
              const alert = f.severity !== "info" && f.severity !== "good";
              return (
                <li key={f.id} data-alert={alert || undefined}>
                  {alert ? <IconAlert /> : <i aria-hidden="true" />}
                  <div><h3>{f.title}</h3><p>{f.body}</p></div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <section className="s-card ff-body" aria-labelledby="range">
        <h2 id="range">Where the Likely Range Comes From</h2>
        {accuracy.byHorizon.length > 0 ? (
          <p>
            The range is set by the size of past misses. Forecasts{" "}
            {list(accuracy.byHorizon.map((h) => String(h.horizon)))}{" "}
            {accuracy.byHorizon.length === 1 ? "month" : "months"} ahead missed by{" "}
            {list(accuracy.byHorizon.map((h) => compactCurrency(h.mae)))} on average.
            The range is sized to hold about 95% of outcomes. Further ahead than
            the test reaches, it widens by a standard rule. The range on the total
            adds up every low month and every high month, so it leans wide.
          </p>
        ) : (
          <p>There is too little history to measure past misses, so no range is shown.</p>
        )}
        <p>
          The forecast only knows past sales. It cannot see a price change, a new
          competitor or a lost customer coming, and the sliders are your
          assumptions, not something learned from the data.
        </p>
        <details className="ff-more">
          <summary>Model Settings</summary>
          <p>
            {seasonal
              ? "The model is Holt-Winters exponential smoothing with a 12-month season."
              : "The model is Holt exponential smoothing with a damped trend and no season."}{" "}
            Each setting is the value that would have predicted past months best.
          </p>
          <dl className="ff-settings">
            <div><dt>Level (Alpha)</dt><dd>{params.alpha.toFixed(2)}</dd></div>
            <div><dt>Trend (Beta)</dt><dd>{params.beta.toFixed(2)}</dd></div>
            {params.gamma !== undefined && <div><dt>Season (Gamma)</dt><dd>{params.gamma.toFixed(2)}</dd></div>}
            <div><dt>Trend Carried Forward (Phi)</dt><dd>{params.phi.toFixed(2)}</dd></div>
          </dl>
        </details>
      </section>
    </div>
  );
}

/** The first three rounds of the test and the last, drawn to scale. */
function TestRounds({ output, observations }: { output: ForecastOutput; observations: Observation[] }) {
  const { points, origins } = output.accuracy;
  const total = observations.length;
  // Each round opens with its one-month-ahead forecast.
  const rounds = points
    .filter((p) => p.horizon === 1)
    .map((p, i) => ({
      number: i + 1,
      learned: p.index,
      forecast: Math.min(output.accuracy.horizon, total - p.index),
    }));
  const shown = rounds.length > 4 ? [...rounds.slice(0, 3), rounds[rounds.length - 1]] : rounds;

  return (
    <section className="s-card" aria-labelledby="rounds">
      <h2 id="rounds">{origins} {origins === 1 ? "Round" : "Rounds"} of Hide and Forecast</h2>
      <p className="s-sub">
        Each round learns from a little more history, then forecasts up to{" "}
        {output.accuracy.horizon} {output.accuracy.horizon === 1 ? "month" : "months"}{" "}
        it has not seen.
      </p>
      <ul className="ff-legend">
        <li><i data-shape="learned" /> Learns From</li>
        <li><i data-shape="hidden" /> Forecasts</li>
        <li><i data-shape="later" /> Not Used Yet</li>
      </ul>
      <ol className="ff-rounds">
        {shown.map((r) => (
          <li key={r.number}>
            <span>Round {r.number}</span>
            <span
              className="ff-round"
              role="img"
              aria-label={`Learns from ${r.learned} months, forecasts the next ${r.forecast}`}
            >
              <i data-shape="learned" style={{ flexGrow: r.learned }} />
              <i data-shape="hidden" style={{ flexGrow: r.forecast }} />
              {total > r.learned + r.forecast && (
                <i data-shape="later" style={{ flexGrow: total - r.learned - r.forecast }} />
              )}
            </span>
          </li>
        ))}
      </ol>
      <p className="ff-round-axis">
        <span>{formatPeriod(observations[0].period)}</span>
        <span>{formatPeriod(observations[total - 1].period)}</span>
      </p>
    </section>
  );
}

function SeasonalPattern({ output, observations }: { output: ForecastOutput; observations: Observation[] }) {
  const indices = liveSeasonalIndices(output.fitResult, observations);
  const swing = seasonalSwing(indices);
  const typical = observations.slice(-12).reduce((a, o) => a + o.revenue, 0) / 12;

  if (!swing || typical <= 0) {
    return (
      <section className="s-card ff-body" aria-labelledby="season">
        <h2 id="season">No Yearly Pattern Yet</h2>
        <p>
          Learning which months run high or low takes 24 months of sales. This
          data has {observations.length}, so the forecast follows the trend only.
        </p>
      </section>
    );
  }

  const rows = indices.map((i) => {
    const pct = (i.value / typical) * 100;
    const marked = i === swing.peak || i === swing.trough;
    return { ...i, pct, mark: marked ? `${pct > 0 ? "▲" : "▼"} ${signedPercent(pct, 0)}` : "" };
  });

  return (
    <section className="s-card" aria-labelledby="season">
      <h2 id="season">{swing.peak.monthName} Runs High, {swing.trough.monthName} Runs Low</h2>
      <p className="s-sub">Each month against a typical month, with growth removed.</p>
      <figure
        className="ff-plot ff-plot-side"
        role="img"
        aria-label={rows.map((r) => `${r.monthName} ${signedPercent(r.pct, 0)}`).join(", ")}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 24, right: 18, left: 18, bottom: 22 }} accessibilityLayer={false}>
            <XAxis dataKey="monthShort" interval="equidistantPreserveStart" minTickGap={6} tick={axisText} tickLine={false} axisLine={false} dy={26} />
            <YAxis hide />
            <ReferenceLine y={0} stroke="var(--s-edge-2)" strokeWidth={1.5} />
            <Tooltip
              cursor={{ fill: "var(--s-well)" }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const row = active ? (payload?.[0]?.payload as (typeof rows)[number] | undefined) : undefined;
                return row ? (
                  <div className="ff-tip">
                    <b>{row.monthName}</b>
                    <span>{row.pct >= 0 ? "Above" : "Below"} a typical month <strong>{signedPercent(row.pct, 0)}</strong></span>
                    <span>In dollars <strong>{fullCurrency(row.value)}</strong></span>
                  </div>
                ) : null;
              }}
            />
            <Bar dataKey="pct" radius={4} maxBarSize={30} isAnimationActive={false}>
              {rows.map((r) => <Cell key={r.monthShort} fill={r.pct >= 0 ? "var(--brand)" : "var(--s-faint)"} />)}
              <LabelList dataKey="mark" position="top" style={{ fill: "var(--s-ink)", fontSize: 14, fontWeight: 600 }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </figure>
    </section>
  );
}
