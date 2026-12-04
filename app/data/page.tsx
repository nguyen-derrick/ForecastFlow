"use client";

import { useRef, useState } from "react";
import {
  Button,
  Panel,
  PanelDivider,
  PanelHeader,
  Segmented,
  StatusBadge,
  Tag,
  textareaClass,
} from "@/components/ds";
import { IconDownload, IconUpload } from "@/components/ds/icons";
import { compactCurrency, fullCurrency } from "@/lib/design/viz";
import {
  downloadCsv,
  forecastToCsv,
  observationsToCsv,
  parseCsv,
} from "@/lib/forecast/csv";
import { DATASETS, type DatasetKey } from "@/lib/forecast/generate";
import { formatPeriod } from "@/lib/forecast/periods";
import { useForecast } from "@/lib/store";

const DATASET_OPTIONS = (Object.keys(DATASETS) as DatasetKey[]).map((key) => ({
  value: key,
  label: DATASETS[key].label,
}));

export default function DataPage() {
  const { observations, source, output, loadDataset, loadObservations } = useForecast();
  const [pasted, setPasted] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  function ingest(text: string, label: string) {
    const result = parseCsv(text);
    setErrors(result.errors);

    if (result.observations.length < 4) {
      setNotice(null);
      if (result.errors.length === 0) {
        setErrors([
          `Only ${result.observations.length} usable rows. At least 4 are needed to fit a trend.`,
        ]);
      }
      return;
    }

    loadObservations(result.observations, { kind: "csv", label });
    const mapped = [
      `period from "${result.mapping.period}"`,
      `revenue from "${result.mapping.revenue}"`,
      result.mapping.spend ? `spend from "${result.mapping.spend}"` : null,
    ]
      .filter(Boolean)
      .join(", ");
    setNotice(
      `Loaded ${result.observations.length} periods — ${mapped}. ` +
        `${formatPeriod(result.observations[0].period)} to ` +
        `${formatPeriod(result.observations[result.observations.length - 1].period)}.`,
    );
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    ingest(await file.text(), file.name);
    e.target.value = "";
  }

  const hasSpend = observations.filter((o) => typeof o.spend === "number").length;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink-1">Data</h1>
        <p className="mt-2 max-w-3xl text-sm leading-normal text-ink-2">
          Load your own revenue history or pick a generated dataset. Parsing,
          fitting and forecasting all happen in this browser tab — nothing is
          uploaded, and the only thing stored is a copy in this browser&rsquo;s
          local storage.
        </p>
      </header>

      {/* Generated datasets --------------------------------------------- */}
      <Panel>
        <PanelHeader
          level={2}
          title="Generated datasets"
          subtitle="Seeded and deterministic, so the same dataset always produces the same forecast"
          actions={
            <Segmented
              label="Generated dataset length"
              value={source.kind === "dataset" ? source.key : ("" as DatasetKey)}
              onChange={(key) => {
                loadDataset(key);
                setErrors([]);
                setNotice(`Loaded the ${DATASETS[key].label} generated dataset.`);
              }}
              options={DATASET_OPTIONS}
            />
          }
        />
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {(Object.keys(DATASETS) as DatasetKey[]).map((key) => {
            const active = source.kind === "dataset" && source.key === key;
            return (
              <div
                key={key}
                className={`rounded-md border p-4 ${
                  active ? "border-accent bg-accent-wash" : "border-line bg-surface-2"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink-1">
                    {DATASETS[key].label}
                  </h3>
                  {active ? <Tag>Loaded</Tag> : null}
                </div>
                <p className="mt-1.5 text-xs leading-snug text-ink-2">
                  {DATASETS[key].description}
                </p>
              </div>
            );
          })}
        </div>
        <p className="mt-4 border-t border-line pt-3 text-micro leading-snug text-ink-3">
          Generated from an exponential baseline, fixed monthly seasonal
          multipliers that sum to exactly 12, a one-month-lagged spend effect
          with diminishing returns, and AR(1) noise so shocks cluster the way
          real revenue misses do rather than alternating.
        </p>
      </Panel>

      {/* Upload ---------------------------------------------------------- */}
      <Panel>
        <PanelHeader
          level={2}
          title="Load your own CSV"
          subtitle="Two columns is enough"
        />

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <input
            ref={fileInput}
            type="file"
            accept=".csv,text/csv,text/plain"
            onChange={onFile}
            className="sr-only"
            id="csv-file"
          />
          <Button variant="primary" onClick={() => fileInput.current?.click()}>
            <IconUpload size={14} />
            Choose a CSV file
          </Button>
          <span className="text-xs text-ink-3">or paste the rows below</span>
        </div>

        <div className="mt-4">
          <label htmlFor="csv-paste" className="text-xs font-medium text-ink-1">
            Paste CSV
          </label>
          <textarea
            id="csv-paste"
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder={"period,revenue,spend\n2024-01,82000,15000\n2024-02,78500,14200"}
            className={`${textareaClass} mt-1.5`}
            spellCheck={false}
          />
          <div className="mt-2 flex items-center gap-2">
            <Button
              onClick={() => ingest(pasted, "pasted data")}
              disabled={pasted.trim().length === 0}
            >
              Load pasted rows
            </Button>
            {pasted.length > 0 ? (
              <Button variant="ghost" onClick={() => setPasted("")}>
                Clear
              </Button>
            ) : null}
          </div>
        </div>

        {notice ? (
          <div className="mt-4 flex items-start gap-2 rounded-md border border-good/35 bg-good/10 p-3">
            <StatusBadge tone="good" size="sm">
              Loaded
            </StatusBadge>
            <p className="text-xs leading-snug text-ink-2">{notice}</p>
          </div>
        ) : null}

        {errors.length > 0 ? (
          <div
            role="alert"
            className="mt-4 rounded-md border border-warning/45 bg-warning/10 p-3"
          >
            <div className="flex items-center gap-2">
              <StatusBadge tone="warning" size="sm">
                {errors.length} issue{errors.length === 1 ? "" : "s"}
              </StatusBadge>
              <span className="text-xs text-ink-2">
                Rows that could not be read were skipped, not zeroed.
              </span>
            </div>
            <ul className="mt-2 space-y-1">
              {errors.slice(0, 8).map((e) => (
                <li key={e} className="text-micro leading-snug text-ink-2">
                  {e}
                </li>
              ))}
              {errors.length > 8 ? (
                <li className="text-micro text-ink-3">
                  …and {errors.length - 8} more.
                </li>
              ) : null}
            </ul>
          </div>
        ) : null}

        <PanelDivider className="my-5" />

        <h3 className="text-sm font-semibold text-ink-1">Accepted format</h3>
        <pre className="mt-2 overflow-auto rounded-md border border-line bg-surface-2 p-3 font-mono text-micro leading-relaxed text-ink-2">
{`period,revenue,spend
2024-01,82000,15000
2024-02,78500,14200`}
        </pre>
        <ul className="mt-3 space-y-1.5 text-xs leading-snug text-ink-2">
          <li>
            <strong className="font-semibold text-ink-1">period</strong> accepts{" "}
            <code className="font-mono text-ink-1">2024-01</code>,{" "}
            <code className="font-mono text-ink-1">2024-01-15</code>,{" "}
            <code className="font-mono text-ink-1">Jan 2024</code>,{" "}
            <code className="font-mono text-ink-1">January 2024</code> or{" "}
            <code className="font-mono text-ink-1">1/2024</code>. Header aliases:
            month, date, ym.
          </li>
          <li>
            <strong className="font-semibold text-ink-1">revenue</strong> is
            required. Aliases: mrr, amount, sales, value. Currency symbols,
            thousands separators and parenthesized negatives are handled.
          </li>
          <li>
            <strong className="font-semibold text-ink-1">spend</strong> is
            optional. Aliases: marketing_spend, cost, ad_spend, budget.
          </li>
          <li>
            Months must be contiguous. A gap is reported, because exponential
            smoothing assumes evenly spaced periods.
          </li>
        </ul>
      </Panel>

      {/* Export ---------------------------------------------------------- */}
      <Panel>
        <PanelHeader
          level={2}
          title="Export"
          subtitle="Take the numbers somewhere else"
        />
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            onClick={() =>
              downloadCsv("forecastflow-history.csv", observationsToCsv(observations))
            }
          >
            <IconDownload size={14} />
            History ({observations.length} rows)
          </Button>
          <Button
            disabled={!output}
            onClick={() =>
              output &&
              downloadCsv("forecastflow-forecast.csv", forecastToCsv(output.points))
            }
          >
            <IconDownload size={14} />
            Forecast with intervals
          </Button>
        </div>
        <p className="mt-3 text-micro leading-snug text-ink-3">
          The forecast export carries actuals, the in-sample fit, the point
          forecast, both interval bounds and the unadjusted model baseline, so
          the scenario contribution stays separable outside the app.
        </p>
      </Panel>

      {/* Current data ---------------------------------------------------- */}
      <Panel flush>
        <div className="p-5">
          <PanelHeader
            level={2}
            title="Loaded data"
            subtitle={`${observations.length} periods · ${formatPeriod(
              observations[0].period,
            )} to ${formatPeriod(observations[observations.length - 1].period)} · ${
              hasSpend === observations.length
                ? "spend on every period"
                : hasSpend === 0
                  ? "no spend column"
                  : `spend on ${hasSpend} of ${observations.length} periods`
            }`}
          />
        </div>
        <div className="max-h-[420px] overflow-auto border-t border-line">
          <table className="w-full border-collapse text-left text-xs">
            <caption className="sr-only">
              Every loaded observation, with revenue and marketing spend.
            </caption>
            <thead className="sticky top-0 bg-surface-2">
              <tr>
                <th scope="col" className="border-b border-line px-4 py-2 font-semibold text-ink-1">
                  Period
                </th>
                <th scope="col" className="border-b border-line px-4 py-2 text-right font-semibold text-ink-1">
                  Revenue
                </th>
                <th scope="col" className="border-b border-line px-4 py-2 text-right font-semibold text-ink-1">
                  Spend
                </th>
              </tr>
            </thead>
            <tbody>
              {observations.map((o) => (
                <tr key={o.period} className="border-b border-line/60 last:border-0">
                  <td className="px-4 py-1.5 text-ink-1">{formatPeriod(o.period)}</td>
                  <td className="px-4 py-1.5 text-right tabular-nums text-ink-2">
                    {fullCurrency(o.revenue)}
                  </td>
                  <td className="px-4 py-1.5 text-right tabular-nums text-ink-3">
                    {o.spend === undefined ? "—" : compactCurrency(o.spend)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
