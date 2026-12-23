"use client";

import { Change, Choice, Slider } from "./controls";
import { IconReset } from "./icons";
import { compactCurrency, percent, signedPercent } from "@/lib/format";
import { HORIZONS, useForecast } from "@/lib/store";

const HORIZON_OPTIONS = HORIZONS.map((h) => ({ value: h as number, label: String(h) }));

const PRESETS = [
  { label: "Spend 50% More", growthPerPeriodPct: 0, spendChangePct: 50 },
  { label: "Growth Slows", growthPerPeriodPct: -1, spendChangePct: 0 },
];

export function WhatIfPanel() {
  const { scenario, horizon, output, summary, setScenario, setHorizon, resetScenario } =
    useForecast();
  if (!output || !summary) return null;

  const moved = scenario.growthPerPeriodPct !== 0 || scenario.spendChangePct !== 0;
  const tenPercentMore = (1.1 ** scenario.spendElasticity - 1) * 100;
  const difference = output.forecastTotal - output.baselineTotal;

  return (
    <section className="s-card ff-whatif" aria-label="Try a What-If">
      <div className="ff-whatif-top">
        <h2 className="s-h2">Try a What-If</h2>
        {moved && (
          <button type="button" className="ff-link" onClick={resetScenario}>
            <IconReset /> Reset
          </button>
        )}
        <p className="s-sub">Move a slider and watch the total change.</p>
      </div>

      <Slider
        label="Extra Growth"
        value={scenario.growthPerPeriodPct}
        min={-5}
        max={5}
        step={0.25}
        onChange={(growthPerPeriodPct) => setScenario({ growthPerPeriodPct })}
        format={(v) => (v === 0 ? "No change" : `${v > 0 ? "+" : "−"}${Math.abs(v)}% a month`)}
      />
      <Slider
        label="Marketing Spend"
        value={scenario.spendChangePct}
        min={-50}
        max={100}
        step={5}
        onChange={(spendChangePct) => setScenario({ spendChangePct })}
        format={(v) => (v === 0 ? "No change" : signedPercent(v, 0))}
      />
      <details className="ff-more">
        <summary>Assumes +10% spend adds {percent(tenPercentMore)}</summary>
        <Slider
          label="Marketing Effect"
          value={scenario.spendElasticity}
          min={0}
          max={0.6}
          step={0.01}
          onChange={(spendElasticity) => setScenario({ spendElasticity })}
          format={(v) => v.toFixed(2)}
          hint="The share of a spending change that reaches revenue. This is your assumption, not learned from the data."
        />
      </details>

      <div className="ff-presets" role="group" aria-label="Quick Scenarios">
        {PRESETS.map(({ label, growthPerPeriodPct, spendChangePct }) => {
          const active =
            scenario.growthPerPeriodPct === growthPerPeriodPct &&
            scenario.spendChangePct === spendChangePct;
          return (
            <button
              key={label}
              type="button"
              aria-pressed={active}
              onClick={() => setScenario({ growthPerPeriodPct, spendChangePct })}
            >
              {label}
            </button>
          );
        })}
      </div>

      <Choice label="Months Ahead" value={horizon} options={HORIZON_OPTIONS} onChange={setHorizon} />

      <div className="ff-result" aria-live="polite">
        {moved ? (
          <p>
            <span>Changes {difference < 0 ? "remove" : "add"}</span>
            <strong>{compactCurrency(Math.abs(difference))}</strong>
            <Change value={summary.liftPct} />
            {/* On narrow screens the big total has scrolled out of view. */}
            <span className="ff-narrow">New total <b>{compactCurrency(summary.total, 2)}</b></span>
          </p>
        ) : (
          <p><span>No changes yet. The forecast is based on past sales alone.</span></p>
        )}
      </div>
    </section>
  );
}
