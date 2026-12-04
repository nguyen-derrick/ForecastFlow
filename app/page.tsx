"use client";

import Link from "next/link";
import { ForecastChart } from "@/components/forecast-chart";
import { ScenarioPanel } from "@/components/scenario-panel";
import { InsightList } from "@/components/insight-list";
import {
  HeroFigure,
  Panel,
  PanelHeader,
  StatTile,
  StatusBadge,
} from "@/components/ds";
import { compactCurrency, metric, percent, signedPercent } from "@/lib/design/viz";
import { formatPeriod } from "@/lib/forecast/periods";
import { FORECAST_RULES } from "@/lib/insights/rules";
import { useForecast } from "@/lib/store";

export default function ForecastPage() {
  const { output, error, insights, observations, horizon } = useForecast();

  if (error || !output) {
    return (
      <Panel>
        <PanelHeader
          level={1}
          title="Could not fit a model"
          subtitle={error ?? "Unknown error."}
        />
        <p className="mt-4 text-sm text-ink-2">
          Load a different dataset or a longer series on the{" "}
          <Link href="/data" className="text-accent-ink hover:underline">
            Data
          </Link>{" "}
          page.
        </p>
      </Panel>
    );
  }

  const forecasts = output.points.filter((p) => p.isForecast);
  const actuals = output.points.filter((p) => p.actual !== null);
  const lastActual = actuals[actuals.length - 1];

  // Trailing 12 vs the 12 before it: a year-over-year comparison, which is the
  // only month-count-stable way to compare a seasonal series to itself.
  const trailing12 = actuals.slice(-12).reduce((a, p) => a + (p.actual ?? 0), 0);
  const prior12 = actuals.slice(-24, -12).reduce((a, p) => a + (p.actual ?? 0), 0);
  const yoy = prior12 > 0 ? ((trailing12 - prior12) / prior12) * 100 : null;

  const { model, naive } = output.accuracy;
  const beatsNaive = Number.isFinite(model.mase) && model.mase < 1;

  const sparkValues = actuals.slice(-12).map((p) => p.actual as number);

  return (
    <div className="space-y-6">
      {/* Hero ------------------------------------------------------------- */}
      <section className="rounded-lg border border-line bg-surface-1 p-6 shadow-e1 md:p-7">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <HeroFigure
            label={`Next ${horizon} months, modeled`}
            value={compactCurrency(output.forecastTotal)}
            sub={
              <>
                Projected from {observations.length} periods of history ending{" "}
                {formatPeriod(lastActual.period)}, using{" "}
                {output.fitResult.params.kind === "holt-winters-additive"
                  ? "Holt-Winters with a 12-month season"
                  : "damped Holt"}
                . The 95% interval for{" "}
                {formatPeriod(forecasts[forecasts.length - 1].period)} alone runs{" "}
                {compactCurrency(forecasts[forecasts.length - 1].lower as number)} to{" "}
                {compactCurrency(forecasts[forecasts.length - 1].upper as number)}.
              </>
            }
          />
          <div className="shrink-0">
            <StatusBadge tone={beatsNaive ? "good" : "critical"}>
              {beatsNaive
                ? `Beats naive · MASE ${metric(model.mase)}`
                : `Loses to naive · MASE ${metric(model.mase)}`}
            </StatusBadge>
          </div>
        </div>
      </section>

      {/* Tiles ------------------------------------------------------------ */}
      <section
        aria-label="Headline measures"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <StatTile
          label="Trailing 12 months"
          value={compactCurrency(trailing12)}
          delta={
            yoy === null
              ? undefined
              : { value: yoy, format: (n) => signedPercent(n), goodDirection: "up" }
          }
          sub={
            yoy === null
              ? "Not enough history for a year-over-year comparison"
              : "Versus the 12 months before it"
          }
          spark={{
            values: sparkValues,
            label: `Monthly revenue over the last ${sparkValues.length} periods`,
          }}
        />
        <StatTile
          label={`${formatPeriod(forecasts[0].period)} forecast`}
          value={compactCurrency(forecasts[0].forecast as number)}
          sub={`95% interval ${compactCurrency(
            forecasts[0].lower as number,
          )} – ${compactCurrency(forecasts[0].upper as number)}`}
        />
        <StatTile
          label="Out-of-sample error"
          value={percent(model.mape)}
          sub={`MAPE across ${model.n} backtested points at ${output.accuracy.origins} origins`}
        />
        <StatTile
          label="Versus repeating last month"
          value={metric(model.mase)}
          tone={beatsNaive ? "good" : "critical"}
          sub={`MASE. Model misses by ${compactCurrency(
            model.mae,
          )} on average, naive by ${compactCurrency(naive.mae)}`}
        />
      </section>

      {/* Chart + scenario ------------------------------------------------- */}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <ForecastChart
          points={output.points}
          caveat={output.intervalCaveat}
          horizon={horizon}
        />
        <ScenarioPanel />
      </div>

      {/* Insights --------------------------------------------------------- */}
      <InsightList
        insights={insights}
        rules={FORECAST_RULES}
        title="What the data says"
        subtitle="Generated from the fitted model and the backtest, not written by hand"
      />
    </div>
  );
}
