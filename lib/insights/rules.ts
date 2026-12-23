/**
 * ForecastFlow insight rules.
 *
 * Each rule is a pure function of the forecast output. Every number that
 * appears in a sentence is also carried in `evidence`, so the prose can never
 * drift from the charts. The rules report bad news as readily as good:
 * `baseline-comparison` says so when a simpler method was closer.
 */

import { type Rule, list, sentence, verb } from "./engine";
import { compactCurrency, percent, signedPercent } from "@/lib/format";
import { compareMethods, describeMethods } from "@/lib/forecast/compare";
import { formatPeriod } from "@/lib/forecast/periods";
import { liveSeasonalIndices, seasonalSwing } from "@/lib/forecast/seasonality";
import type { ForecastOutput } from "@/lib/forecast/forecast";
import type { Observation, Scenario } from "@/lib/forecast/types";

export interface ForecastInsightInput {
  observations: Observation[];
  output: ForecastOutput;
  scenario: Scenario;
  horizon: number;
}

const isSeasonal = (output: ForecastOutput) =>
  output.fitResult.params.kind === "holt-winters-additive";

export const FORECAST_RULES: Rule<ForecastInsightInput>[] = [
  {
    id: "baseline-comparison",
    describes:
      "Compares the forecast's average miss with linear regression and two repeat-the-past guesses.",
    evaluate: ({ output }) => {
      const c = compareMethods(output.accuracy);
      if (!c) return null;
      const methods = describeMethods(isSeasonal(output));
      const evidence = c.ranked.map((r) => ({
        label: methods[r.id].name,
        value: percent(r.errorPct),
      }));

      if (c.best.id !== "model") {
        return {
          severity: "critical" as const,
          title: "A Simpler Method Was Closer",
          body: sentence(
            `On the hidden months this forecast was off by ${percent(c.model.errorPct)}`,
            `on average, against ${percent(c.best.errorPct)} for`,
            `${methods[c.best.id].short}.`,
          ),
          evidence,
          recommendation: `Plan with ${methods[c.best.id].short} until there is more history.`,
          weight: c.model.errorPct - c.best.errorPct,
        };
      }

      const second = c.ranked[1];
      return {
        severity: "good" as const,
        title: "The Forecast Beat Every Simpler Method",
        body: sentence(
          `It was off by ${percent(c.model.errorPct)} on average on the hidden months.`,
          second &&
            `The next closest was ${methods[second.id].short} at ${percent(second.errorPct)}.`,
        ),
        evidence,
        weight: second ? second.errorPct - c.model.errorPct : 0,
      };
    },
  },

  {
    id: "model-selection",
    describes:
      "Reports whether there was enough history to learn a yearly pattern.",
    evaluate: ({ output, observations }) => {
      const evidence = [{ label: "Months of history", value: String(observations.length) }];
      if (!isSeasonal(output)) {
        return {
          severity: "warning" as const,
          title: "Too Little History for a Yearly Pattern",
          body: sentence(
            `There are ${observations.length} months of sales, and learning which`,
            "months run high or low takes 24. This forecast follows the trend only,",
            "so a busy December or a quiet August will not show in it.",
          ),
          evidence,
          recommendation: "Load at least 24 months of sales to add the yearly pattern.",
          weight: 60,
        };
      }
      return {
        severity: "info" as const,
        title: "Enough History for a Yearly Pattern",
        body: `With ${observations.length} months of sales, the forecast can learn which months run high and which run low.`,
        evidence,
        weight: 1,
      };
    },
  },

  {
    id: "interval-width",
    describes: "Measures how wide the likely range is in the last forecast month.",
    evaluate: ({ output }) => {
      const ahead = output.points.filter((p) => p.isForecast);
      const last = ahead[ahead.length - 1];
      if (!last?.forecast || last.lower === null || last.upper === null) return null;
      if (output.accuracy.points.length === 0) return null;

      const relative = ((last.upper - last.forecast) / last.forecast) * 100;
      const wide = relative >= 18;
      return {
        severity:
          relative >= 30 ? ("serious" as const)
          : wide ? ("warning" as const)
          : ("info" as const),
        title: `${formatPeriod(last.period)} Could Land ${percent(relative, 0)} Either Side`,
        body: sentence(
          `The forecast for that month is ${compactCurrency(last.forecast)}, with a`,
          `likely range of ${compactCurrency(last.lower)} to ${compactCurrency(last.upper)}.`,
          wide && "Plan with the range rather than the single number.",
        ),
        evidence: [
          { label: "Forecast", value: compactCurrency(last.forecast) },
          { label: "Low", value: compactCurrency(last.lower) },
          { label: "High", value: compactCurrency(last.upper) },
          { label: "Either side", value: percent(relative) },
        ],
        weight: relative,
      };
    },
  },

  {
    id: "seasonality-shape",
    describes: "Finds the strongest and weakest months in the learned yearly pattern.",
    evaluate: ({ output, observations }) => {
      const swing = seasonalSwing(liveSeasonalIndices(output.fitResult, observations));
      if (!swing) return null;
      const typical =
        observations.slice(-12).reduce((a, o) => a + o.revenue, 0) / 12;
      if (typical <= 0) return null;

      const { peak, trough } = swing;
      const peakPct = (peak.value / typical) * 100;
      const troughPct = (trough.value / typical) * 100;
      return {
        severity: "info" as const,
        title: `${peak.monthName} Runs High, ${trough.monthName} Runs Low`,
        body: sentence(
          `${peak.monthName} is usually ${percent(Math.abs(peakPct), 0)} above a`,
          `typical month and ${trough.monthName} ${percent(Math.abs(troughPct), 0)} below.`,
          "Compare a month with the same month last year, not with the month before.",
        ),
        evidence: [
          { label: peak.monthName, value: signedPercent(peakPct, 0) },
          { label: trough.monthName, value: signedPercent(troughPct, 0) },
          { label: "Swing", value: compactCurrency(swing.swing) },
        ],
        weight: peakPct - troughPct,
      };
    },
  },

  {
    id: "recent-fit",
    describes: "Checks whether the last three months all missed in the same direction.",
    evaluate: ({ output, observations }) => {
      const recent = output.fitResult.residuals
        .map((residual, i) => ({ residual, ...observations[i] }))
        .filter((r): r is typeof r & { residual: number } => r.residual !== null)
        .slice(-3);
      if (recent.length < 3) return null;

      const above = recent.every((r) => r.residual > 0);
      const below = recent.every((r) => r.residual < 0);
      if (!above && !below) return null;

      const meanPct =
        (recent.reduce((a, r) => a + (r.revenue ? Math.abs(r.residual / r.revenue) : 0), 0) /
          recent.length) *
        100;

      return {
        severity: meanPct >= 6 ? ("warning" as const) : ("info" as const),
        title: `Sales Have Run ${above ? "Ahead of" : "Behind"} the Pattern Lately`,
        body: sentence(
          `${list(recent.map((r) => formatPeriod(r.period)))} all came in`,
          `${above ? "above" : "below"} what the model expected, by`,
          `${percent(meanPct)} on average. The next few months may do the same.`,
        ),
        evidence: [
          ...recent.map((r) => ({
            label: formatPeriod(r.period),
            value: signedPercent(r.revenue ? (r.residual / r.revenue) * 100 : 0),
          })),
          { label: "Average", value: percent(meanPct) },
        ],
        weight: meanPct * 5,
      };
    },
  },

  {
    id: "scenario-lift",
    describes: "Separates the model's own forecast from the changes made with the sliders.",
    evaluate: ({ output, scenario, horizon }) => {
      const difference = output.forecastTotal - output.baselineTotal;
      const lift = output.baselineTotal ? (difference / output.baselineTotal) * 100 : 0;
      if (Math.abs(lift) < 0.05) return null;

      const changes = [
        scenario.growthPerPeriodPct !== 0 &&
          `${signedPercent(scenario.growthPerPeriodPct, 2)} growth a month`,
        scenario.spendChangePct !== 0 &&
          `${signedPercent(scenario.spendChangePct, 0)} marketing spend`,
      ].filter((c): c is string => typeof c === "string");

      return {
        severity:
          Math.abs(lift) >= 25 ? ("serious" as const)
          : Math.abs(lift) >= 10 ? ("warning" as const)
          : ("info" as const),
        title: `Your Sliders ${difference > 0 ? "Add" : "Remove"} ${compactCurrency(Math.abs(difference))}`,
        body: sentence(
          `The ${horizon}-month forecast is ${compactCurrency(output.baselineTotal)} on past`,
          `sales alone and ${compactCurrency(output.forecastTotal)} with ${list(changes)}.`,
          "That change is your assumption, not something the data shows.",
        ),
        evidence: [
          { label: "Past sales alone", value: compactCurrency(output.baselineTotal) },
          { label: "With your changes", value: compactCurrency(output.forecastTotal) },
          { label: "Difference", value: compactCurrency(Math.abs(difference)) },
        ],
        weight: Math.abs(lift),
      };
    },
  },

  {
    id: "spend-data",
    describes: "Checks whether the data includes marketing spend when that slider is in use.",
    evaluate: ({ observations, scenario }) => {
      const withSpend = observations.filter(
        (o) => typeof o.spend === "number" && o.spend > 0,
      ).length;
      if (withSpend === observations.length || scenario.spendChangePct === 0) return null;

      return {
        severity: "warning" as const,
        title: "This Data Has No Marketing Spend for Some Months",
        body: sentence(
          `${withSpend === 0 ? "None" : `Only ${withSpend}`} of the ${observations.length}`,
          `months ${verb(withSpend, "includes", "include")} marketing spend, so the effect of the`,
          "marketing slider rests on the assumption beside it.",
        ),
        evidence: [
          { label: "Months with spend", value: `${withSpend} of ${observations.length}` },
        ],
        weight: 40,
      };
    },
  },

  {
    id: "trend-direction",
    describes: "States which way sales are heading once the yearly pattern is removed.",
    evaluate: ({ output }) => {
      const { level, trend } = output.fitResult.state;
      const monthlyPct = level ? (trend / level) * 100 : 0;
      if (!Number.isFinite(monthlyPct)) return null;
      const falling = trend < 0;

      return {
        severity: falling ? ("serious" as const) : ("info" as const),
        title: `The Trend Is ${falling ? "Down" : "Up"} ${compactCurrency(Math.abs(trend))} a Month`,
        body: sentence(
          `With busy and quiet months evened out, sales are ${falling ? "falling" : "growing"} by about`,
          `${percent(Math.abs(monthlyPct))} a month, from a level of ${compactCurrency(level)}.`,
        ),
        evidence: [
          { label: "Level", value: compactCurrency(level) },
          { label: "Change a month", value: compactCurrency(Math.abs(trend)) },
          { label: "As a percentage", value: percent(Math.abs(monthlyPct)) },
        ],
        weight: Math.abs(monthlyPct) * 3,
      };
    },
  },
];
