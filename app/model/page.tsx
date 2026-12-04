"use client";

import {
  BaselineComparison,
  ErrorByHorizon,
  ResidualChart,
  SeasonalIndices,
} from "@/components/model-diagnostics";
import { ForecastChart } from "@/components/forecast-chart";
import { Panel, PanelHeader, StatTile, Tag } from "@/components/ds";
import { compactCurrency, metric, percent } from "@/lib/design/viz";
import { useForecast } from "@/lib/store";

export default function ModelPage() {
  const { output, error, observations, horizon } = useForecast();

  if (error || !output) {
    return (
      <Panel>
        <PanelHeader level={1} title="No model to inspect" subtitle={error ?? undefined} />
      </Panel>
    );
  }

  const { params, selectionReason } = output.fitResult;
  const { model, naive, seasonalNaive, origins, method } = output.accuracy;
  const beatsNaive = Number.isFinite(model.mase) && model.mase < 1;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink-1">
          Model and accuracy
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-normal text-ink-2">
          Every figure on this page is measured out of sample. {method}
        </p>
      </header>

      {/* Specification -------------------------------------------------- */}
      <Panel>
        <PanelHeader
          level={2}
          title="Specification"
          subtitle="Chosen by the data, not configured"
          actions={
            <Tag>
              {params.kind === "holt-winters-additive"
                ? "Holt-Winters additive"
                : "Holt, damped"}
            </Tag>
          }
        />
        <p className="mt-4 max-w-3xl text-sm leading-normal text-ink-2">
          {selectionReason}
        </p>

        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          <Param
            name="Alpha"
            value={params.alpha.toFixed(2)}
            note="Level smoothing. Higher tracks recent changes faster and is noisier."
          />
          <Param
            name="Beta"
            value={params.beta.toFixed(2)}
            note="Trend smoothing. Higher lets the slope turn more readily."
          />
          <Param
            name="Gamma"
            value={params.gamma === undefined ? "—" : params.gamma.toFixed(2)}
            note={
              params.gamma === undefined
                ? "No seasonal component was fitted."
                : "Seasonal smoothing. Higher updates the calendar pattern faster."
            }
          />
          <Param
            name="Phi"
            value={params.phi.toFixed(2)}
            note={
              params.phi < 1
                ? "Trend damping. Below 1, the trend converges instead of extrapolating forever."
                : "Undamped: the fitted slope is carried forward in full."
            }
          />
        </dl>

        <p className="mt-5 border-t border-line pt-4 text-micro leading-snug text-ink-3">
          Parameters come from a deterministic coarse-to-fine grid search
          minimizing one-step-ahead squared error, with ties on the damping
          factor broken toward the least-damped model. Grid search rather than a
          numerical optimizer so the result is reproducible to the last digit
          and nobody has to take convergence on faith.
        </p>
      </Panel>

      {/* Headline metrics ----------------------------------------------- */}
      <section
        aria-label="Out-of-sample accuracy"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <StatTile
          label="MASE"
          value={metric(model.mase)}
          tone={beatsNaive ? "good" : "critical"}
          sub={
            beatsNaive
              ? "Below 1, so the model beats the naive benchmark"
              : "At or above 1 — a naive forecast would do better"
          }
        />
        <StatTile
          label="MAPE"
          value={percent(model.mape)}
          sub={`Mean absolute percentage error over ${model.n} scored points`}
        />
        <StatTile
          label="MAE"
          value={compactCurrency(model.mae)}
          sub={`Average miss in dollars. Naive misses by ${compactCurrency(naive.mae)}`}
        />
        <StatTile
          label="RMSE"
          value={compactCurrency(model.rmse)}
          sub="Penalizes large misses, so it sits above MAE when errors are uneven"
        />
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <BaselineComparison output={output} />
        <ErrorByHorizon output={output} />
      </div>

      <SeasonalIndices output={output} observations={observations} />

      <ResidualChart output={output} observations={observations} />

      {/* In-sample fit --------------------------------------------------- */}
      <ForecastChart
        points={output.points}
        showFitted
        caveat={output.intervalCaveat}
        horizon={horizon}
      />

      {/* Honest limits --------------------------------------------------- */}
      <Panel>
        <PanelHeader
          level={2}
          title="What this model cannot do"
          subtitle="The limits are part of the specification"
        />
        <ul className="mt-4 space-y-3 text-sm leading-normal text-ink-2">
          <li className="flex gap-2.5">
            <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink-3" />
            <span>
              <strong className="font-semibold text-ink-1">
                It only extrapolates the past.
              </strong>{" "}
              Exponential smoothing has no concept of a price change, a
              competitor, a churned anchor customer or a new market. Anything
              the history has not already contained is outside the interval, not
              at the edge of it.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink-3" />
            <span>
              <strong className="font-semibold text-ink-1">
                The intervals assume the error distribution holds.
              </strong>{" "}
              They are built from {origins} rolling origins of measured error.
              If the process changes, past error stops describing future error
              and the bands are too narrow.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink-3" />
            <span>
              <strong className="font-semibold text-ink-1">
                Spend elasticity is not fitted.
              </strong>{" "}
              The scenario multiplier uses an elasticity you type in. Estimating
              it properly needs spend variation that was not itself caused by
              revenue, which this data cannot supply.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink-3" />
            <span>
              <strong className="font-semibold text-ink-1">
                {seasonalNaive
                  ? "Seasonality is additive, not multiplicative."
                  : "No seasonality was fitted at all."}
              </strong>{" "}
              {seasonalNaive
                ? "December is modeled as a fixed dollar amount above trend rather than a fixed percentage, so the seasonal swing does not grow with the business. On a fast-growing series a multiplicative model would fit better."
                : "The series is too short to estimate monthly effects, so the forecast is a trend line and will miss any calendar pattern entirely."}
            </span>
          </li>
        </ul>
      </Panel>
    </div>
  );
}

function Param({
  name,
  value,
  note,
}: {
  name: string;
  value: string;
  note: string;
}) {
  return (
    <div>
      <dt className="text-xs font-medium text-ink-2">{name}</dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums tracking-[-0.02em] text-ink-1">
        {value}
      </dd>
      <p className="mt-1 text-micro leading-snug text-ink-3">{note}</p>
    </div>
  );
}
