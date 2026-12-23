"use client";

import Link from "next/link";
import { AccuracySection } from "./accuracy";
import { Change } from "./controls";
import { ForecastChart } from "./forecast-chart";
import { IconDownload } from "./icons";
import { WhatIfPanel } from "./what-if-panel";
import { compactCurrency, fullCurrency } from "@/lib/format";
import { downloadCsv, forecastToCsv } from "@/lib/forecast/csv";
import { formatPeriod, parsePeriod } from "@/lib/forecast/periods";
import { MONTH_NAMES } from "@/lib/forecast/seasonality";
import { useForecast } from "@/lib/store";

const longPeriod = (period: string) => {
  const { year, month } = parsePeriod(period);
  return `${MONTH_NAMES[month - 1]}\u00a0${year}`;
};

export function ForecastView() {
  const { output, summary, error, horizon, source, observations } = useForecast();

  if (!output || !summary) {
    return (
      <div className="s-card ff-body">
        <h2>This Data Could Not Be Forecast</h2>
        <p>{error} <Link href="/data">Load different data</Link> to try again.</p>
      </div>
    );
  }

  const { total, changePct, range, peak, liftPct } = summary;
  const changed = Math.abs(liftPct) > 1e-9;
  const versus =
    horizon === 12 ? "vs the last 12 months"
    : horizon === 24 ? "vs the last 24 months"
    : `vs the same ${horizon} months last year`;
  // With a slider moved, a second decimal lets small changes show.
  const headline = compactCurrency(total, changed ? 2 : 1);
  const peakLine = `Best Month Ahead: ${longPeriod(peak.period)}, About ${compactCurrency(peak.forecast ?? 0)}`;
  const spoken =
    `Line chart of monthly revenue from ${formatPeriod(output.points[0].period)} to ` +
    `${formatPeriod(output.points[output.points.length - 1].period)}. The next ${horizon} months total ` +
    `${headline}${range ? `, with a likely range of ${compactCurrency(range.low)} to ${compactCurrency(range.high)}` : ""}. ` +
    `${peakLine}. The same figures are in the table below.`;

  return (
    <>
      <div className="ff-stage">
        <section className="s-card ff-answer" aria-label="Forecast">
          <div className="ff-answer-top">
            <div>
              <h2 className="ff-answer-label">Next {horizon} Months</h2>
              <p className="ff-total">{headline}</p>
            </div>
            <div className="ff-answer-side">
              {changePct !== null ? (
                <p><Change value={changePct} /> <span>{versus}</span></p>
              ) : (
                <p><span>Add more history to compare with last year.</span></p>
              )}
              {range ? (
                <p>
                  <span>Likely range</span>{" "}
                  <b>{compactCurrency(range.low)} to {compactCurrency(range.high)}</b>
                </p>
              ) : (
                <p><span>Too little history for a likely range.</span></p>
              )}
            </div>
            <span className="s-pill ff-source" title={source.kind === "dataset" ? undefined : source.label}>
              {source.kind === "dataset" ? "Sample Data" : "Your Data"}
            </span>
          </div>

          <div className="ff-chart-head">
            <h3>{peakLine}</h3>
            <ul className="ff-legend">
              {range && <li><i data-shape="band" /> Likely Range</li>}
              {changed && <li><i data-shape="dots" /> Before Your Changes</li>}
            </ul>
          </div>
          <ForecastChart
            points={output.points}
            peak={peak}
            changed={changed}
            hasRange={range !== null}
            summary={spoken}
          />

          <div className="ff-foot">
            <details className="ff-more">
              <summary>See the Numbers</summary>
              <div className="ff-table-wrap" tabIndex={0} role="region" aria-label="Forecast by month">
                <table className="ff-table">
                  <thead>
                    <tr><th scope="col">Month</th><th scope="col">Forecast</th><th scope="col">Low</th><th scope="col">High</th></tr>
                  </thead>
                  <tbody>
                    {output.points.filter((p) => p.isForecast).map((p) => (
                      <tr key={p.period}>
                        <th scope="row">{formatPeriod(p.period)}</th>
                        <td>{fullCurrency(p.forecast ?? 0)}</td>
                        <td>{range ? fullCurrency(p.lower ?? 0) : "n/a"}</td>
                        <td>{range ? fullCurrency(p.upper ?? 0) : "n/a"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
            <button
              type="button"
              className="ff-link"
              onClick={() => downloadCsv("forecastflow-forecast.csv", forecastToCsv(output.points))}
            >
              <IconDownload /> Download Forecast
            </button>
          </div>
          <p className="ff-sr">Based on {observations.length} months of past sales.</p>
        </section>
        <WhatIfPanel />
      </div>
      <AccuracySection />
    </>
  );
}
