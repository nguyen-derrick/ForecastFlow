"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { IconAlert, IconArrow, IconCheck, IconDownload, IconUpload } from "./icons";
import { fullCurrency } from "@/lib/format";
import { downloadCsv, forecastToCsv, observationsToCsv, parseCsv } from "@/lib/forecast/csv";
import { DATASETS, type DatasetKey } from "@/lib/forecast/generate";
import { formatPeriod } from "@/lib/forecast/periods";
import { useForecast } from "@/lib/store";

const EXAMPLE = "period,revenue,spend\n2024-01,82000,15000\n2024-02,78500,14200";

export function DataView() {
  const { observations, source, output, loadDataset, loadObservations } = useForecast();
  const [pasted, setPasted] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  function ingest(text: string, label: string) {
    const result = parseCsv(text);
    if (result.observations.length < 4) {
      setNotice(null);
      setErrors([
        ...result.errors,
        ...(result.observations.length > 0 || result.errors.length === 0
          ? [`Found ${result.observations.length} usable ${result.observations.length === 1 ? "month" : "months"}. At least 4 are needed.`]
          : []),
      ]);
      return;
    }
    setErrors(result.errors);
    loadObservations(result.observations, { kind: "csv", label });
    const first = result.observations[0].period;
    const last = result.observations[result.observations.length - 1].period;
    setNotice(
      `Loaded ${result.observations.length} months, ${formatPeriod(first)} to ${formatPeriod(last)}, ` +
        `using "${result.mapping.revenue}" for revenue.`,
    );
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    ingest(await file.text(), file.name);
    // Lets the same file be chosen again after it is corrected.
    input.value = "";
  }

  const first = observations[0].period;
  const last = observations[observations.length - 1].period;

  return (
    <div className="ff-stack">
      <div className="ff-pair">
        <section className="s-card ff-body" aria-labelledby="upload">
          <h2 id="upload">Load a CSV File</h2>
          <p>One row per month, with a month column and a revenue column. Marketing spend is optional.</p>
          <pre>{EXAMPLE}</pre>
          <input ref={fileInput} type="file" accept=".csv,text/csv,text/plain" onChange={onFile} hidden aria-label="CSV file" />
          <button type="button" className="s-btn s-btn-main" onClick={() => fileInput.current?.click()}>
            <IconUpload /> Choose a File
          </button>
          <details className="ff-more">
            <summary>Paste Rows Instead</summary>
            <label htmlFor="paste">Rows, With the Header Line First</label>
            <textarea id="paste" value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={EXAMPLE} spellCheck={false} rows={5} />
            <button type="button" className="s-btn" disabled={!pasted.trim()} onClick={() => ingest(pasted, "Pasted rows")}>
              Load Pasted Rows
            </button>
          </details>
          <details className="ff-more">
            <summary>Accepted Formats</summary>
            <p>
              Months can be written as 2024-01, 2024-01-15, Jan 2024, January 2024
              or 1/2024. Common column names such as date, sales, amount, MRR and
              ad spend are recognized. Currency signs and commas are fine.
            </p>
          </details>
          <div aria-live="polite">
            {notice && (
              <p className="ff-notice">
                <IconCheck /> <span>{notice} <Link href="/">See the Forecast</Link></span>
              </p>
            )}
          </div>
          {errors.length > 0 && (
            <div className="ff-notice" data-alert role="alert">
              <IconAlert />
              <div>
                <b>{notice ? "Some Rows Need a Look" : "That Data Could Not Be Loaded"}</b>
                <ul>
                  {errors.slice(0, 6).map((e) => <li key={e}>{e}</li>)}
                  {errors.length > 6 && <li>And {errors.length - 6} more.</li>}
                </ul>
              </div>
            </div>
          )}
        </section>

        <section className="s-card ff-body" aria-labelledby="samples">
          <h2 id="samples">Try a Sample</h2>
          <div className="ff-samples">
            {(Object.keys(DATASETS) as DatasetKey[]).map((key) => {
              const active = source.kind === "dataset" && source.key === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    loadDataset(key);
                    setErrors([]);
                    setNotice(null);
                  }}
                >
                  <b>{DATASETS[key].label} {active && <span className="s-pill">Loaded</span>}</b>
                  <span>{DATASETS[key].description}</span>
                </button>
              );
            })}
          </div>
          <Link href="/" className="ff-link">See the Forecast <IconArrow /></Link>
        </section>
      </div>

      <section className="s-card ff-loaded" aria-labelledby="loaded">
        <div className="ff-section-head">
          <div>
            <h2 id="loaded">Loaded Now: {source.kind === "dataset" ? `${DATASETS[source.key].label} (Sample)` : source.label}</h2>
            <p className="s-sub">{observations.length} months, {formatPeriod(first)} to {formatPeriod(last)}</p>
          </div>
          <div className="s-actions">
            <button type="button" className="s-btn" onClick={() => downloadCsv("forecastflow-history.csv", observationsToCsv(observations))}>
              <IconDownload /> Download Past Sales
            </button>
            <button type="button" className="s-btn" disabled={!output} onClick={() => output && downloadCsv("forecastflow-forecast.csv", forecastToCsv(output.points))}>
              <IconDownload /> Download Forecast
            </button>
          </div>
        </div>
        <div className="ff-table-wrap" tabIndex={0} role="region" aria-label="Loaded months">
          <table className="ff-table">
            <thead>
              <tr><th scope="col">Month</th><th scope="col">Revenue</th><th scope="col">Marketing Spend</th></tr>
            </thead>
            <tbody>
              {observations.map((o) => (
                <tr key={o.period}>
                  <th scope="row">{formatPeriod(o.period)}</th>
                  <td>{fullCurrency(o.revenue)}</td>
                  <td>{o.spend === undefined ? "None" : fullCurrency(o.spend)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
