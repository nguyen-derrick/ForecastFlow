/**
 * ForecastFlow insight rules.
 *
 * Each rule is a pure function of the forecast output. Every number that
 * appears in a sentence is also carried in `evidence`, so the prose can never
 * drift from the dashboard.
 *
 * Several of these rules are willing to tell the user their forecast is not
 * worth trusting — `baseline-comparison` recommends throwing the model away
 * when MASE says a naive forecast is better. A dashboard that can only report
 * good news is a dashboard nobody should rely on.
 */

import {
  type Rule,
  list,
  plural,
  sentence,
  verb,
} from "./engine";
import { compactCurrency, metric, percent } from "@/lib/design/viz";
import { formatPeriod } from "@/lib/forecast/periods";
import type { ForecastOutput } from "@/lib/forecast/forecast";
import type { Observation, Scenario } from "@/lib/forecast/types";

export interface ForecastInsightInput {
  observations: Observation[];
  output: ForecastOutput;
  scenario: Scenario;
  horizon: number;
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const FORECAST_RULES: Rule<ForecastInsightInput>[] = [
  /* ---------------------------------------------------------------------- */
  {
    id: "baseline-comparison",
    describes:
      "Compares model error against a naive and a seasonal-naive forecast via MASE, and recommends the naive forecast when it wins.",
    evaluate: ({ output }) => {
      const { model, naive, seasonalNaive } = output.accuracy;
      if (!Number.isFinite(model.mase) || model.n === 0) return null;

      const evidence = [
        { label: "Model MASE", value: metric(model.mase) },
        { label: "Model MAE", value: compactCurrency(model.mae) },
        { label: "Naive MAE", value: compactCurrency(naive.mae) },
        ...(seasonalNaive
          ? [{ label: "Seasonal naive MAE", value: compactCurrency(seasonalNaive.mae) }]
          : []),
        { label: "Out-of-sample points", value: String(model.n) },
      ];

      if (model.mase >= 1) {
        return {
          severity: "critical" as const,
          title: "A naive forecast would be more accurate than this model",
          body: sentence(
            `The model's mean absolute scaled error is ${metric(model.mase)}.`,
            "Anything at or above 1 means it loses to simply repeating the last",
            `observed value, which was wrong by ${compactCurrency(naive.mae)} on`,
            `average against the model's ${compactCurrency(model.mae)}.`,
            "Extra machinery that performs worse than no machinery is not a",
            "forecasting win, however good the chart looks.",
          ),
          evidence,
          recommendation:
            "Ship the naive forecast for now. Exponential smoothing needs a trend or a seasonal pattern to exploit, and on this series it is mostly fitting noise. Revisit once there is more history or a visible seasonal cycle.",
          weight: model.mase,
        };
      }

      const improvement = (1 - model.mase) * 100;
      const beatsSeasonal =
        seasonalNaive !== null && model.mae < seasonalNaive.mae;

      return {
        severity: "good" as const,
        title: `The model beats a naive forecast by ${Math.round(improvement)}%`,
        body: sentence(
          `Mean absolute scaled error is ${metric(model.mase)}, so the model's`,
          "average miss is a fraction of what repeating the last value would",
          `cost — ${compactCurrency(model.mae)} against`,
          `${compactCurrency(naive.mae)}.`,
          beatsSeasonal && seasonalNaive
            ? `It also beats the seasonal-naive benchmark of ${compactCurrency(seasonalNaive.mae)}, which means it is capturing more than just the shape of the calendar.`
            : seasonalNaive
              ? `It does not, however, beat the seasonal-naive benchmark of ${compactCurrency(seasonalNaive.mae)} — most of its skill is coming from the calendar rather than the trend.`
              : "",
          `Measured on ${plural(model.n, "out-of-sample point")} across`,
          `${plural(output.accuracy.origins, "rolling origin")}.`,
        ),
        evidence,
        weight: improvement,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "model-selection",
    describes:
      "Reports which model was fitted and why, including the downgrade to a non-seasonal model on short series.",
    evaluate: ({ output, observations }) => {
      const { params, selectionReason } = output.fitResult;
      const seasonal = params.kind === "holt-winters-additive";

      const evidence = [
        { label: "Model", value: seasonal ? "Holt-Winters additive" : "Holt, damped" },
        { label: "Observations", value: String(observations.length) },
        { label: "Alpha (level)", value: params.alpha.toFixed(2) },
        { label: "Beta (trend)", value: params.beta.toFixed(2) },
        ...(params.gamma !== undefined
          ? [{ label: "Gamma (seasonal)", value: params.gamma.toFixed(2) }]
          : []),
        { label: "Phi (damping)", value: params.phi.toFixed(2) },
      ];

      if (!seasonal) {
        return {
          severity: "warning" as const,
          title: "Too little history for a seasonal model",
          body: sentence(
            selectionReason,
            "The forecast therefore carries trend but no monthly pattern, so a",
            "December spike or a summer trough will not appear in it.",
          ),
          evidence,
          recommendation:
            "Load at least 24 months so the seasonal indices become estimable. Until then, read the forecast as a trend line rather than a monthly plan.",
          weight: 60,
        };
      }

      return {
        severity: "info" as const,
        title: `Fitted Holt-Winters with a ${params.seasonLength}-period season`,
        body: sentence(
          selectionReason,
          `Smoothing parameters were chosen by grid search on one-step-ahead`,
          `error: alpha ${params.alpha.toFixed(2)} on the level,`,
          `beta ${params.beta.toFixed(2)} on the trend and`,
          `gamma ${(params.gamma as number).toFixed(2)} on the seasonals.`,
          params.phi < 1
            ? `Trend damping came out at ${params.phi.toFixed(2)}, which bleeds the trend toward flat as the horizon grows instead of extrapolating the last slope forever.`
            : "Trend damping landed at 1.00, so the fitted trend is carried forward undamped — watch the long end of the forecast for over-extrapolation.",
        ),
        evidence,
        weight: 10,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "interval-width",
    describes:
      "Measures how wide the prediction interval is at the final horizon relative to the point forecast.",
    evaluate: ({ output, horizon }) => {
      const forecasts = output.points.filter((p) => p.isForecast);
      if (forecasts.length === 0) return null;
      const last = forecasts[forecasts.length - 1];
      if (last.forecast === null || last.lower === null || last.upper === null) {
        return null;
      }

      const halfWidth = (last.upper - last.lower) / 2;
      const relative = (halfWidth / last.forecast) * 100;

      const evidence = [
        { label: `Horizon ${horizon} forecast`, value: compactCurrency(last.forecast) },
        { label: "95% low", value: compactCurrency(last.lower) },
        { label: "95% high", value: compactCurrency(last.upper) },
        { label: "Half-width", value: percent(relative) },
      ];

      const severity =
        relative >= 30 ? ("serious" as const)
        : relative >= 18 ? ("warning" as const)
        : ("info" as const);

      return {
        severity,
        title:
          relative >= 18
            ? `The ${formatPeriod(last.period)} forecast is only accurate to about ${percent(relative, 0)}`
            : `The ${formatPeriod(last.period)} forecast carries a ${percent(relative, 0)} band`,
        body: sentence(
          `At ${horizon} ${horizon === 1 ? "period" : "periods"} out the 95%`,
          `interval spans ${compactCurrency(last.lower)} to`,
          `${compactCurrency(last.upper)} around a point forecast of`,
          `${compactCurrency(last.forecast)}.`,
          relative >= 18
            ? "A band that wide means the point estimate should not be committed to in a plan — the range is the forecast, and the single number in the middle is the least interesting part of it."
            : "That is tight enough to plan against, provided nothing structural changes.",
        ),
        evidence,
        recommendation:
          relative >= 18
            ? "Plan against the lower bound and treat the midpoint as upside. If a commitment has to be made on a single number, shorten the horizon."
            : undefined,
        weight: relative,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "seasonality-shape",
    describes:
      "Extracts the strongest and weakest periods from the fitted seasonal indices.",
    evaluate: ({ output, observations }) => {
      const { params, state } = output.fitResult;
      if (params.kind !== "holt-winters-additive") return null;

      const m = params.seasonLength as number;
      if (m !== 12) return null;

      // The live seasonal estimates are the last m entries written.
      const n = observations.length;
      const live: { monthIndex: number; value: number }[] = [];
      for (let h = 0; h < m; h++) {
        const value = state.seasonals[n + h];
        if (typeof value !== "number" || !Number.isFinite(value)) continue;
        // seasonals[n + h] applies to the period at horizon h+1.
        const lastMonth = Number(observations[n - 1].period.slice(5, 7)) - 1;
        live.push({ monthIndex: (lastMonth + 1 + h) % 12, value });
      }
      if (live.length < m) return null;

      const sorted = [...live].sort((a, b) => b.value - a.value);
      const peak = sorted[0];
      const trough = sorted[sorted.length - 1];
      const swing = peak.value - trough.value;

      const meanRevenue =
        observations.reduce((a, o) => a + o.revenue, 0) / observations.length;
      const swingPct = (swing / meanRevenue) * 100;

      const strong = sorted
        .filter((s) => s.value > 0)
        .slice(0, 3)
        .map((s) => MONTH_NAMES[s.monthIndex]);

      return {
        severity: "info" as const,
        title: `${MONTH_NAMES[peak.monthIndex]} runs ${compactCurrency(Math.abs(peak.value))} above trend, ${MONTH_NAMES[trough.monthIndex]} runs below it`,
        body: sentence(
          `The fitted seasonal indices put ${MONTH_NAMES[peak.monthIndex]} at`,
          `${compactCurrency(peak.value)} relative to the underlying level and`,
          `${MONTH_NAMES[trough.monthIndex]} at`,
          `${compactCurrency(trough.value)} — a peak-to-trough swing of`,
          `${compactCurrency(swing)}, or ${percent(swingPct, 0)} of average`,
          "monthly revenue.",
          strong.length > 1
            ? `${list(strong)} all sit above trend, so a quarter-on-quarter comparison that crosses them will flatter itself.`
            : "",
        ),
        evidence: [
          { label: `Peak (${MONTH_NAMES[peak.monthIndex]})`, value: compactCurrency(peak.value) },
          { label: `Trough (${MONTH_NAMES[trough.monthIndex]})`, value: compactCurrency(trough.value) },
          { label: "Swing", value: compactCurrency(swing) },
          { label: "As share of average month", value: percent(swingPct) },
        ],
        recommendation:
          "Compare year over year, not month over month: a month-over-month move of this size is mostly calendar, not performance.",
        weight: swingPct,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "recent-fit",
    describes:
      "Checks the most recent one-step-ahead residuals for a model that has drifted off the current data.",
    evaluate: ({ output, observations }) => {
      const residuals = output.fitResult.residuals;
      const recent: { period: string; residual: number; actual: number }[] = [];

      for (let i = residuals.length - 1; i >= 0 && recent.length < 3; i--) {
        const r = residuals[i];
        if (r === null) continue;
        recent.push({
          period: observations[i].period,
          residual: r,
          actual: observations[i].revenue,
        });
      }
      if (recent.length < 3) return null;

      // All three recent misses in the same direction is a drift signal, not
      // noise — independent errors would alternate sign about half the time.
      const allOver = recent.every((r) => r.residual < 0);
      const allUnder = recent.every((r) => r.residual > 0);
      if (!allOver && !allUnder) return null;

      const meanPct =
        (recent.reduce((a, r) => a + Math.abs(r.residual / r.actual), 0) /
          recent.length) *
        100;

      const direction = allUnder ? "under" : "over";

      return {
        severity: meanPct >= 6 ? ("warning" as const) : ("info" as const),
        title: `The model has ${direction}-predicted each of the last 3 periods`,
        body: sentence(
          `One-step-ahead errors for`,
          list(recent.map((r) => formatPeriod(r.period)).reverse()),
          `all fell the same way, averaging ${percent(meanPct)} ${direction} the`,
          "actual.",
          "A run of three same-signed misses is the signature of a level shift",
          "the smoother has not caught up with yet, rather than ordinary noise,",
          `so the near-term forecast is probably biased ${direction === "under" ? "low" : "high"}.`,
        ),
        evidence: recent
          .slice()
          .reverse()
          .map((r) => ({
            label: formatPeriod(r.period),
            value: `${r.residual > 0 ? "+" : ""}${compactCurrency(r.residual)}`,
          })),
        recommendation: `Check whether something changed in the last quarter — pricing, a large new account, a channel switched off. If the shift is real and permanent, a higher alpha will let the model track it faster.`,
        weight: meanPct * 5,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "scenario-lift",
    describes:
      "Separates modeled forecast from user-assumed scenario lift, and flags when assumptions dominate the number.",
    evaluate: ({ output, scenario, horizon }) => {
      const lift = output.baselineTotal
        ? ((output.forecastTotal - output.baselineTotal) / output.baselineTotal) * 100
        : 0;
      if (Math.abs(lift) < 0.05) return null;

      const assumptions: string[] = [];
      if (scenario.growthPerPeriodPct !== 0) {
        assumptions.push(
          `${percent(scenario.growthPerPeriodPct)} of extra compounding growth per period`,
        );
      }
      if (scenario.spendChangePct !== 0) {
        assumptions.push(
          `a sustained ${percent(scenario.spendChangePct, 0)} change in marketing spend at an assumed elasticity of ${scenario.spendElasticity.toFixed(2)}`,
        );
      }

      const severity =
        Math.abs(lift) >= 25 ? ("serious" as const)
        : Math.abs(lift) >= 10 ? ("warning" as const)
        : ("info" as const);

      return {
        severity,
        title: `${percent(Math.abs(lift))} of the ${horizon}-period total is your assumption, not the model's`,
        body: sentence(
          `The fitted model projects ${compactCurrency(output.baselineTotal)}`,
          `over the next ${plural(horizon, "period")}.`,
          `The scenario on screen shows ${compactCurrency(output.forecastTotal)},`,
          `a difference of ${compactCurrency(output.forecastTotal - output.baselineTotal)},`,
          `and that difference comes entirely from ${list(assumptions)} —`,
          "none of it is evidence from the history.",
          Math.abs(lift) >= 10
            ? "The accuracy metrics on this page describe the model's forecast, and they do not transfer to the scenario."
            : "",
        ),
        evidence: [
          { label: "Model baseline", value: compactCurrency(output.baselineTotal) },
          { label: "With scenario", value: compactCurrency(output.forecastTotal) },
          { label: "Assumed lift", value: percent(lift) },
          { label: "Spend multiplier", value: output.spendMultiplier.toFixed(3) },
        ],
        recommendation:
          Math.abs(lift) >= 10
            ? "Present the baseline and the scenario side by side, and label which is which. A scenario shown on its own reads as a forecast."
            : undefined,
        weight: Math.abs(lift),
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "spend-data",
    describes:
      "Checks whether the loaded data has marketing spend, since the elasticity control is hypothetical without it.",
    evaluate: ({ observations, scenario }) => {
      const withSpend = observations.filter(
        (o) => typeof o.spend === "number" && o.spend > 0,
      ).length;
      if (withSpend === observations.length) return null;
      // Only worth saying when the user is actually leaning on the control.
      if (scenario.spendChangePct === 0) return null;

      return {
        severity: "warning" as const,
        title: "Spend elasticity is an assumption — this data has no spend column",
        body: sentence(
          `${withSpend === 0 ? "None" : `Only ${withSpend}`} of`,
          `${plural(observations.length, "period")} ${verb(withSpend)} marketing`,
          "spend attached, so the elasticity cannot be estimated from this",
          `series. The ${scenario.spendElasticity.toFixed(2)} in use is a typed-in`,
          "figure, and the revenue lift it produces is only as good as that",
          "number.",
        ),
        evidence: [
          { label: "Periods with spend", value: `${withSpend} of ${observations.length}` },
          { label: "Assumed elasticity", value: scenario.spendElasticity.toFixed(2) },
        ],
        recommendation:
          "Upload a CSV with a spend column to ground this, or reset the spend control to zero and forecast on trend and seasonality alone.",
        weight: 40,
      };
    },
  },

  /* ---------------------------------------------------------------------- */
  {
    id: "trend-direction",
    describes:
      "Reads the fitted level and trend to state the underlying direction with seasonality stripped out.",
    evaluate: ({ output, observations }) => {
      const { state, params } = output.fitResult;
      const monthlyPct = state.level ? (state.trend / state.level) * 100 : 0;
      if (!Number.isFinite(monthlyPct)) return null;

      const annualized = (Math.pow(1 + monthlyPct / 100, 12) - 1) * 100;
      const falling = state.trend < 0;

      return {
        severity: falling ? ("serious" as const) : ("info" as const),
        title: falling
          ? `Underlying trend is negative at ${percent(monthlyPct)} per period`
          : `Underlying trend is ${percent(monthlyPct)} per period, ${percent(annualized, 0)} annualized`,
        body: sentence(
          `With seasonality stripped out, the fitted level sits at`,
          `${compactCurrency(state.level)} and is moving`,
          `${compactCurrency(Math.abs(state.trend))} per period`,
          falling ? "downward." : "upward.",
          `Compounded over a year that is ${percent(annualized, 0)}.`,
          params.phi < 1
            ? `Damping at ${params.phi.toFixed(2)} means the forecast does not carry this rate all the way out — the trend contribution converges rather than compounding indefinitely.`
            : "",
          falling
            ? "The last observed months may still look healthy if they fall in strong seasonal periods; the trend is the part that persists."
            : "",
        ),
        evidence: [
          { label: "Fitted level", value: compactCurrency(state.level) },
          { label: "Trend per period", value: compactCurrency(state.trend) },
          { label: "Annualized", value: percent(annualized) },
          { label: "History", value: `${observations.length} periods` },
        ],
        weight: Math.abs(monthlyPct) * 3,
      };
    },
  },
];
