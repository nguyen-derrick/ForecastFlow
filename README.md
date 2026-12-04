# ForecastFlow

Revenue forecasting with Holt-Winters, rolling-origin backtesting, and prediction
intervals built from measured error rather than assumed variance.

**[Live demo](https://v0-forecastflow.vercel.app/)**

Pick a dataset or upload your own monthly revenue, and the app fits a model,
backtests it against naive baselines, projects forward with honest error bars,
and writes up what it found.

---

## What this was, and what changed

The first version of this app claimed, on its own landing page, that it worked
by "combining exponential smoothing algorithms with intuitive scenario
modeling," backed by "statistical accuracy metrics (MAE, RMSE, MAPE) so you can
trust your forecasts."

None of that was true. In the source:

- `generateFullYearData()` **hardcoded all 24 months.** The entire 2026
  "forecast" was a literal array of numbers typed by hand.
- `generateForecast()`, the only real exponential smoothing in the repository,
  was **dead code.** Nothing ever called it.
- `calculateErrorMetrics()` compared each actual against `base`, and `base` was
  defined two lines earlier as `actual * 0.95`. It measured a 5% offset the
  code had invented, so MAPE came out near 5% whatever the data did. Below
  three points it returned a hardcoded `{mae: 45.2, rmse: 52.8, mape: 3.2}`.
- The "growth rate" slider applied **one flat multiplier to every future
  month**, which is not a growth rate, and reached the control as a prop named
  `smoothingFactor`.
- `next.config.mjs` set `typescript: { ignoreBuildErrors: true }`, so
  `next build` skipped type validation and type errors shipped silently.

This rewrite replaces all of it. Nothing in this repository hardcodes a
forecast value, and the accuracy metrics are measured on data the model never
saw during fitting.

---

## How the forecast works

### Model

Additive **Holt-Winters** with a damped trend:

```
level_t  = α(y_t − s_{t−m}) + (1−α)(level_{t−1} + φ·trend_{t−1})
trend_t  = β(level_t − level_{t−1}) + (1−β)·φ·trend_{t−1}
s_t      = γ(y_t − level_{t−1} − φ·trend_{t−1}) + (1−γ)s_{t−m}
ŷ_{t+h}  = level_t + (Σ_{i=1..h} φ^i)·trend_t + s_{t+h−m·⌈h/m⌉}
```

Damping matters here specifically. Undamped Holt extrapolates the last observed
slope forever, so one strong quarter compounds into an absurd number eighteen
months out. With `φ < 1` the trend contribution converges, which is both more
accurate at long horizons and more defensible in a planning meeting.

### Model selection is a data constraint, not a setting

Estimating `m` seasonal indices needs at least two full cycles. With twelve
monthly observations you cannot estimate twelve monthly effects — there is
exactly one January, and no way to separate "January is weak" from "the series
started low."

So the engine checks, and if the series cannot support seasonality it fits
damped Holt instead and returns the sentence explaining the downgrade, which
the UI shows rather than hides. The **12-month preset exists specifically to
demonstrate this**; load it and the Model page explains why it refused.

### Parameter fitting

Deterministic coarse-to-fine grid search minimizing one-step-ahead SSE, with
ties on the damping factor broken toward the *least* damped model, so damping
has to earn its place. Grid search rather than Nelder-Mead or L-BFGS because
the space is three or four bounded dimensions, the result is reproducible to
the last digit on every machine, and nobody reviewing it has to take an
optimizer's convergence on faith.

### Accuracy, measured properly

[`backtest.ts`](lib/forecast/backtest.ts) walks the origin forward through the
series. At each origin it refits **from scratch** on data up to that point only,
forecasts forward, and scores against the actuals that follow. Refitting at
every origin is the expensive but correct choice — fit once on everything and
the parameters have already seen the test set.

Reported alongside the model, never without it:

| | What it is |
|---|---|
| **Naive** | Repeat the last observed value |
| **Seasonal naive** | Repeat the value one season ago |
| **MASE** | Model MAE ÷ in-sample one-step naive MAE |

**MASE is the honest headline.** Below 1 the model beats the naive benchmark;
at or above 1 it does not, and the right engineering answer is to ship the
naive forecast. A forecast with a flattering MAPE that loses to "same as last
month" is not a good forecast — and one of the insight rules will say so on
screen, in red, recommending you throw the model away.

On the default dataset: **MASE 0.235**, against naive 0.409 and seasonal-naive
1.096, measured over 33 out-of-sample points at 12 rolling origins.

### Prediction intervals

Interval widths come from the **spread of actual backtest errors at each
horizon**, not from a closed-form variance that assumes the model is correctly
specified. If the model is systematically wrong three months out, the band
three months out is wide.

Past the backtested range the last measured standard deviation is extended at
the √h random-walk rate. That is an assumption rather than a measurement, and
the chart footnote says so.

### Scenarios keep assumptions separate from the model

Two controls that the old flat multiplier conflated:

- **Extra growth per month** *compounds*: month 12 is multiplied by
  `(1 + g)^12`, not by the same factor as month 1.
- **Sustained spend change** is a *level shift*: a permanently larger budget
  multiplies revenue by `(1 + Δspend)^elasticity` in every period. A bigger
  budget every month does not make growth accelerate every month.

The scenario panel always shows the model's own baseline beside the scenario
total, and labels the difference **"assumed, not modeled."** Elasticity is a
number you type in, not something fitted — estimating it properly needs spend
variation that was not itself caused by revenue, which this data cannot supply.
The app says that too.

---

## The insight engine is not AI, and does not claim to be

The write-ups under "What the data says" come from a
[deterministic rule engine](lib/insights/engine.ts): pure functions over the
fitted model and the backtest. No model, no API call, no network.

It is not labeled "AI" anywhere in the UI, because it isn't, and the claim is
not needed. What determinism actually buys:

1. **It cannot hallucinate a number.** Every figure in every sentence is
   computed from the input and carried in the finding's `evidence`, shown
   underneath the prose. The narrative and the dashboard cannot disagree.
2. **It is testable.** A rule is a pure function, so "does this fire, and does
   it say the right thing" is an ordinary unit test. You cannot unit-test a
   paragraph from a language model.
3. **It stays free and instant**, with no key to rotate and no bill that grows
   with traffic — which matters for a demo link that needs to still work in
   five years.

The honest trade-off, stated as plainly: an LLM would generalize to findings
nobody wrote a rule for, and would phrase things more naturally. This engine
only finds what it was taught to look for, and its register is fixed. For a
bounded domain with a known set of questions that ceiling is acceptable; for
open-ended summarization it would not be.

---

## Data

### Generated datasets

Seeded and deterministic. Built from an exponential baseline, fixed monthly
seasonal multipliers that **sum to exactly 12** (an uncentered shape would
smuggle a second growth term into the series), a one-month-lagged spend effect
with diminishing returns, and **AR(1) noise** so shocks carry part of last
month's — real revenue misses cluster, they do not alternate. Independent noise
would make every forecasting model look better than it deserves.

### Your own CSV

```
period,revenue,spend
2024-01,82000,15000
2024-02,78500,14200
```

Only `period` and `revenue` are required. The parser accepts `2024-01`,
`2024-01-15`, `Jan 2024`, `January 2024` and `1/2024`; recognizes header
aliases from common exports (`month`, `mrr`, `amount`, `marketing_spend`, …);
strips currency symbols, thousands separators and parenthesized negatives; and
**reports every unreadable row instead of silently zeroing it.** Gaps in the
series are flagged, because exponential smoothing assumes evenly spaced
periods.

Export carries actuals, the in-sample fit, the point forecast, both interval
bounds and the unadjusted model baseline, so the scenario contribution stays
separable outside the app.

---

## Design

The visual system is shared with [ChurnLens](https://github.com/nguyen-derrick/ChurnLen) —
same tokens, type scale, chart language and primitives, with a different accent
hue per app. Tokens live in [`app/tokens.css`](app/tokens.css).

The chart palette was **validated, not eyeballed**: categorical hues were run
against this system's own surfaces for CVD separation, normal-vision
separation, lightness band, chroma floor and contrast. Consequences that are
load-bearing rather than stylistic are documented in that file — including why
scatter-type forms cap at three series, and why every chart carries a table
view.

Actual and forecast are deliberately the **same hue**, separated by a dash
pattern, with the interval as a wash of it. Two colors would imply two
measures; there is one measure here, split by how much is known about it. The
dash pattern survives grayscale printing, where a second hue would not.

---

## Run it

```bash
npm install
```

```bash
npm run dev
```

```bash
npm test
```

```bash
npm run typecheck
```

106 tests cover the smoothing recurrences (including exact recovery of a
noiseless linear series and of a known additive seasonal pattern), model
selection, backtest correctness, interval behavior, scenario maths, seasonal
index alignment, CSV parsing and the insight rules — plus a 10-seed robustness
suite asserting the model beats naive on every one.

Deploy: push to GitHub, import in Vercel. No environment variables.

## Stack

Next.js (App Router) · TypeScript · Tailwind v4 · Recharts · Vitest

The forecasting engine, insight rules and CSV handling are dependency-free
TypeScript. Runtime dependencies went from 48 packages to 6 in this rewrite —
the v0 scaffold had installed 28 Radix packages, of which 2 were ever imported.
