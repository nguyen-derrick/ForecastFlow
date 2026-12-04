"use client";

/**
 * Scenario controls.
 *
 * The labels here do real work. The old version called a flat multiplier a
 * "growth rate" and passed it into the component as `smoothingFactor`, so the
 * control, the variable and the maths disagreed with each other. Each slider
 * now says exactly what it does to the forecast, and the panel shows the
 * model's own baseline next to the scenario total so the assumed part is never
 * mistaken for the forecast.
 */

import {
  Button,
  LabeledSlider,
  Panel,
  PanelHeader,
  PanelDivider,
} from "@/components/ds";
import { IconReset } from "@/components/ds/icons";
import { compactCurrency, percent, signedPercent } from "@/lib/design/viz";
import { useForecast } from "@/lib/store";

export function ScenarioPanel() {
  const { scenario, horizon, setScenario, setHorizon, resetScenario, output } =
    useForecast();

  const lift =
    output && output.baselineTotal
      ? ((output.forecastTotal - output.baselineTotal) / output.baselineTotal) * 100
      : 0;

  const dirty =
    scenario.growthPerPeriodPct !== 0 || scenario.spendChangePct !== 0;

  return (
    <Panel>
      <PanelHeader
        title="Scenario"
        subtitle="Assumptions layered on top of the fitted model"
        actions={
          <Button
            size="sm"
            variant="ghost"
            onClick={resetScenario}
            disabled={!dirty}
            title="Return to the model's own forecast"
          >
            <IconReset size={13} />
            Reset
          </Button>
        }
      />

      <div className="mt-5 space-y-5">
        <LabeledSlider
          label="Forecast horizon"
          value={horizon}
          min={3}
          max={24}
          step={1}
          onChange={setHorizon}
          format={(n) => `${n} mo`}
          hint="How far past the last actual to project. Intervals past the backtested range are extrapolated, so the long end is less trustworthy than the short end."
        />

        <PanelDivider />

        <LabeledSlider
          label="Extra growth per month"
          value={scenario.growthPerPeriodPct}
          min={-5}
          max={5}
          step={0.25}
          onChange={(growthPerPeriodPct) => setScenario({ growthPerPeriodPct })}
          format={(n) => signedPercent(n, 2)}
          hint="Compounds month over month on top of the model's own trend, so month 12 is multiplied by (1 + rate)^12 — not by the same factor as month 1."
        />

        <LabeledSlider
          label="Sustained marketing spend change"
          value={scenario.spendChangePct}
          min={-50}
          max={100}
          step={5}
          onChange={(spendChangePct) => setScenario({ spendChangePct })}
          format={(n) => signedPercent(n, 0)}
          hint="A permanent change in monthly spend. It shifts the revenue level by a constant factor rather than compounding — a bigger budget every month does not make growth accelerate every month."
        />

        <LabeledSlider
          label="Spend elasticity of revenue"
          value={scenario.spendElasticity}
          min={0}
          max={0.6}
          step={0.01}
          onChange={(spendElasticity) => setScenario({ spendElasticity })}
          format={(n) => n.toFixed(2)}
          hint="Percent revenue change per percent spend change. Published paid-acquisition estimates cluster between 0.10 and 0.30. This is an assumption you are typing in, not something fitted from the data."
        />
      </div>

      {output ? (
        <div className="mt-5 rounded-md border border-line bg-surface-2 p-4">
          <dl className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-xs text-ink-2">Model baseline</dt>
              <dd className="text-sm font-semibold tabular-nums text-ink-1">
                {compactCurrency(output.baselineTotal)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-xs text-ink-2">With this scenario</dt>
              <dd className="text-sm font-semibold tabular-nums text-ink-1">
                {compactCurrency(output.forecastTotal)}
              </dd>
            </div>
            <PanelDivider />
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-xs font-medium text-ink-1">Assumed, not modeled</dt>
              <dd
                className={`text-sm font-semibold tabular-nums ${
                  Math.abs(lift) < 0.05
                    ? "text-ink-2"
                    : lift > 0
                      ? "text-warning-ink"
                      : "text-critical-ink"
                }`}
              >
                {Math.abs(lift) < 0.05 ? "none" : percent(lift)}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-micro leading-snug text-ink-3">
            {Math.abs(lift) < 0.05
              ? "The chart is showing the model's unmodified forecast."
              : `${compactCurrency(
                  Math.abs(output.forecastTotal - output.baselineTotal),
                )} of the ${horizon}-month total comes from the sliders above. The accuracy metrics on the Model page describe the baseline, not this scenario.`}
          </p>
        </div>
      ) : null}
    </Panel>
  );
}
