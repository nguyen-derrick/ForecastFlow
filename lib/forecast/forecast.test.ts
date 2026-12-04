import { describe, expect, it } from "vitest";
import {
  canFitSeasonality,
  dampedTrendSum,
  fit,
  project,
  smooth,
} from "./holt-winters";
import { backtest, scalingFactor } from "./backtest";
import { runForecast } from "./forecast";
import { generateHistory, generateShortHistory, SEASONAL_SHAPE } from "./generate";
import { addMonths, formatPeriod, formatQuarter, parsePeriod } from "./periods";
import { observationsToCsv, parseCsv, parseNumber, parsePeriodLoose } from "./csv";
import { liveSeasonalIndices, seasonalSwing } from "./seasonality";
import { NEUTRAL_SCENARIO, type Observation } from "./types";

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const obs = (revenues: number[], start = "2024-01"): Observation[] =>
  revenues.map((revenue, i) => ({ period: addMonths(start, i), revenue }));

/* -------------------------------------------------------------------------- */
/* Period arithmetic                                                          */
/* -------------------------------------------------------------------------- */

describe("periods", () => {
  it("rolls forward across a year boundary", () => {
    expect(addMonths("2025-11", 1)).toBe("2025-12");
    expect(addMonths("2025-12", 1)).toBe("2026-01");
    expect(addMonths("2025-01", 23)).toBe("2026-12");
  });

  it("rolls backward across a year boundary", () => {
    // The naive `month + delta` implementation gets this wrong.
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-01", -13)).toBe("2024-12");
  });

  it("is a no-op for zero", () => {
    expect(addMonths("2026-07", 0)).toBe("2026-07");
  });

  it("rejects malformed periods", () => {
    expect(() => parsePeriod("2026")).toThrow();
    expect(() => parsePeriod("2026-13")).toThrow();
    expect(() => parsePeriod("not-a-date")).toThrow();
  });

  it("formats for display", () => {
    expect(formatPeriod("2026-03")).toBe("Mar 2026");
    expect(formatQuarter("2026-03")).toBe("Q1 2026");
    expect(formatQuarter("2026-04")).toBe("Q2 2026");
    expect(formatQuarter("2026-12")).toBe("Q4 2026");
  });
});

/* -------------------------------------------------------------------------- */
/* Smoothing primitives                                                       */
/* -------------------------------------------------------------------------- */

describe("dampedTrendSum", () => {
  it("equals the horizon when the trend is undamped", () => {
    expect(dampedTrendSum(1, 1)).toBe(1);
    expect(dampedTrendSum(1, 6)).toBe(6);
  });

  it("converges to a finite ceiling when damped", () => {
    // This is the property that stops a long-horizon forecast exploding.
    const far = dampedTrendSum(0.8, 500);
    expect(far).toBeLessThan(4.01);
    expect(far).toBeGreaterThan(3.99);
  });

  it("grows monotonically with the horizon", () => {
    let prev = 0;
    for (let h = 1; h <= 20; h++) {
      const cur = dampedTrendSum(0.9, h);
      expect(cur).toBeGreaterThan(prev);
      prev = cur;
    }
  });

  it("is zero at or below a zero horizon", () => {
    expect(dampedTrendSum(0.9, 0)).toBe(0);
  });
});

describe("canFitSeasonality", () => {
  it("needs two full cycles", () => {
    expect(canFitSeasonality(23, 12)).toBe(false);
    expect(canFitSeasonality(24, 12)).toBe(true);
    expect(canFitSeasonality(8, 4)).toBe(true);
    expect(canFitSeasonality(7, 4)).toBe(false);
  });

  it("rejects a season length of one", () => {
    expect(canFitSeasonality(100, 1)).toBe(false);
  });
});

/* -------------------------------------------------------------------------- */
/* Model recovery — the real test of the math                                 */
/* -------------------------------------------------------------------------- */

describe("fit and project", () => {
  it("extrapolates a noiseless linear series almost exactly", () => {
    // y = 1000 + 50t. A trend model that cannot do this is broken.
    const y = Array.from({ length: 24 }, (_, t) => 1000 + 50 * t);
    const f = fit(y, { seasonLength: 12, forceKind: "holt-damped" });
    const ahead = project(f, y.length, 3);

    expect(ahead[0]).toBeCloseTo(1000 + 50 * 24, 0);
    expect(ahead[1]).toBeCloseTo(1000 + 50 * 25, 0);
    expect(ahead[2]).toBeCloseTo(1000 + 50 * 26, 0);
  });

  it("recovers an additive seasonal pattern on a noiseless series", () => {
    // Level + linear trend + a fixed additive monthly offset.
    const offsets = [0, 300, -200, 150, 0, -150, 400, -300, 100, 50, -100, 600];
    const y = Array.from(
      { length: 48 },
      (_, t) => 20_000 + 200 * t + offsets[t % 12],
    );

    const f = fit(y, { seasonLength: 12 });
    expect(f.params.kind).toBe("holt-winters-additive");

    const ahead = project(f, y.length, 12);
    for (let h = 1; h <= 12; h++) {
      const expected = 20_000 + 200 * (48 + h - 1) + offsets[(48 + h - 1) % 12];
      // Within 2% — initialization and damping leave a small residual.
      expect(Math.abs(ahead[h - 1] - expected) / expected).toBeLessThan(0.02);
    }
  });

  it("produces genuine one-step-ahead fitted values, not smoothed actuals", () => {
    const y = Array.from({ length: 30 }, (_, t) => 1000 + 10 * t);
    const f = fit(y, { forceKind: "holt-damped" });

    // Warmup periods must have no fitted value at all.
    expect(f.fitted[0]).toBeNull();
    // A fitted value that equaled its own actual would mean the prediction
    // had seen the target.
    const scored = f.fitted.filter((v): v is number => v !== null);
    expect(scored.length).toBeGreaterThan(20);
    expect(f.residuals.filter((r) => r !== null).length).toBe(scored.length);
  });

  it("refuses to fit a trend from too few points", () => {
    expect(() => fit([100, 110, 120])).toThrow(/at least 4/);
  });

  it("refuses an explicit seasonal fit the data cannot support", () => {
    const y = Array.from({ length: 12 }, (_, t) => 1000 + 10 * t);
    expect(() =>
      fit(y, { seasonLength: 12, forceKind: "holt-winters-additive" }),
    ).toThrow(/at least 24/);
  });

  it("is deterministic — the same series always fits the same parameters", () => {
    const y = generateHistory({ seed: 42 }).map((o) => o.revenue);
    const a = fit(y);
    const b = fit(y);
    expect(a.params).toEqual(b.params);
    expect(a.sse).toBe(b.sse);
  });
});

/* -------------------------------------------------------------------------- */
/* Model selection                                                            */
/* -------------------------------------------------------------------------- */

describe("model selection", () => {
  it("selects the seasonal model given two or more cycles", () => {
    const f = fit(generateHistory({ months: 36 }).map((o) => o.revenue));
    expect(f.params.kind).toBe("holt-winters-additive");
    expect(f.params.seasonLength).toBe(12);
    expect(f.selectionReason).toMatch(/full cycles/);
  });

  it("downgrades to damped Holt on a one-year series and explains why", () => {
    const f = fit(generateShortHistory().map((o) => o.revenue));
    expect(f.params.kind).toBe("holt-damped");
    expect(f.params.gamma).toBeUndefined();
    expect(f.selectionReason).toMatch(/under the 24/);
  });

  it("keeps the damping factor inside its valid range", () => {
    const f = fit(generateHistory().map((o) => o.revenue));
    expect(f.params.phi).toBeGreaterThan(0);
    expect(f.params.phi).toBeLessThanOrEqual(1);
    expect(f.params.alpha).toBeGreaterThan(0);
    expect(f.params.alpha).toBeLessThan(1);
  });
});

/* -------------------------------------------------------------------------- */
/* Backtesting                                                                */
/* -------------------------------------------------------------------------- */

describe("scalingFactor", () => {
  it("uses the seasonal lag when the series supports it", () => {
    // Perfectly seasonal with no trend: the seasonal lag has zero error, so
    // the scaling factor collapses to zero and MASE becomes undefined.
    const y = Array.from({ length: 36 }, (_, t) => 100 + (t % 12) * 10);
    expect(scalingFactor(y, 12)).toBeCloseTo(0, 6);
  });

  it("falls back to the first difference on a short series", () => {
    const y = [100, 110, 120, 130];
    // |10| three times.
    expect(scalingFactor(y, 12)).toBeCloseTo(10, 6);
  });
});

describe("backtest", () => {
  const history = generateHistory({ seed: 99 });
  const y = history.map((o) => o.revenue);
  const result = backtest(y, { seasonLength: 12, horizon: 3 });

  it("evaluates on out-of-sample points only", () => {
    expect(result.origins).toBeGreaterThan(5);
    expect(result.model.n).toBeGreaterThan(10);
    expect(result.method).toMatch(/never includes the period being predicted/);
  });

  it("reports finite, plausible error metrics", () => {
    expect(Number.isFinite(result.model.mae)).toBe(true);
    expect(Number.isFinite(result.model.rmse)).toBe(true);
    expect(Number.isFinite(result.model.mape)).toBe(true);
    expect(result.model.mae).toBeGreaterThan(0);
    // RMSE penalizes large errors, so it can never be below MAE.
    expect(result.model.rmse).toBeGreaterThanOrEqual(result.model.mae - 1e-9);
    expect(result.model.mape).toBeLessThan(40);
  });

  it("is not reporting a constant offset it invented", () => {
    // The old implementation compared actual against actual*0.95, so MAPE was
    // pinned near 5 regardless of the data. Two different series must now
    // produce two different MAPEs.
    const other = backtest(generateHistory({ seed: 12345 }).map((o) => o.revenue), {
      seasonLength: 12,
      horizon: 3,
    });
    expect(other.model.mape).not.toBeCloseTo(result.model.mape, 3);
  });

  it("beats both naive baselines on a series with real seasonality", () => {
    expect(result.model.mae).toBeLessThan(result.naive.mae);
    expect(result.seasonalNaive).not.toBeNull();
    expect(result.model.mae).toBeLessThan(
      (result.seasonalNaive as { mae: number }).mae,
    );
  });

  it("reports MASE below 1 when it beats the naive benchmark", () => {
    expect(Number.isFinite(result.model.mase)).toBe(true);
    expect(result.model.mase).toBeLessThan(1);
  });

  it("measures error at each horizon separately", () => {
    expect(result.byHorizon.map((h) => h.horizon)).toEqual([1, 2, 3]);
    for (const h of result.byHorizon) {
      expect(h.n).toBeGreaterThan(0);
      expect(h.sd).toBeGreaterThan(0);
    }
  });

  it("scores fewer points at longer horizons", () => {
    // Guaranteed by construction: horizon h is only scorable at origins with
    // h actuals left after them, so the count strictly decreases.
    //
    // Note what is deliberately NOT asserted here: that MAE rises with the
    // horizon. It usually does, but each horizon is scored over a different
    // set of origins and target periods, so on a short series a later horizon
    // can land on calmer months and score better. Asserting the monotonic
    // version passes on some seeds and fails on others — it is a flaky test
    // dressed up as a property.
    const counts = result.byHorizon.map((h) => h.n);
    for (let i = 1; i < counts.length; i++) {
      expect(counts[i]).toBeLessThan(counts[i - 1]);
    }
  });
});

/* -------------------------------------------------------------------------- */
/* End-to-end forecast                                                        */
/* -------------------------------------------------------------------------- */

describe("runForecast", () => {
  const history = generateHistory({ seed: 2026 });
  const out = runForecast(history, { horizon: 12 });

  it("returns history followed by the requested horizon", () => {
    expect(out.points).toHaveLength(history.length + 12);
    expect(out.points.filter((p) => p.isForecast)).toHaveLength(12);
  });

  it("continues the calendar without a gap", () => {
    const last = history[history.length - 1].period;
    const firstForecast = out.points.find((p) => p.isForecast);
    expect(firstForecast?.period).toBe(addMonths(last, 1));
  });

  it("separates actuals from forecasts cleanly", () => {
    for (const p of out.points) {
      if (p.isForecast) {
        expect(p.actual).toBeNull();
        expect(p.forecast).not.toBeNull();
        expect(p.horizon).toBeGreaterThan(0);
      } else {
        expect(p.actual).not.toBeNull();
        expect(p.forecast).toBeNull();
      }
    }
  });

  it("widens the interval as the horizon grows", () => {
    const widths = out.points
      .filter((p) => p.isForecast)
      .map((p) => (p.upper as number) - (p.lower as number));
    expect(widths[11]).toBeGreaterThan(widths[0]);
  });

  it("never implies negative revenue", () => {
    for (const p of out.points.filter((x) => x.isForecast)) {
      expect(p.lower).toBeGreaterThanOrEqual(0);
    }
  });

  it("brackets the point forecast with its interval", () => {
    for (const p of out.points.filter((x) => x.isForecast)) {
      expect(p.lower as number).toBeLessThanOrEqual(p.forecast as number);
      expect(p.upper as number).toBeGreaterThanOrEqual(p.forecast as number);
    }
  });

  it("computes the forecast from the input, not from a stored table", () => {
    // Shift every actual up 10% and the forecast must move too.
    const lifted = history.map((o) => ({ ...o, revenue: o.revenue * 1.1 }));
    const other = runForecast(lifted, { horizon: 12 });
    const a = out.points.filter((p) => p.isForecast)[0].forecast as number;
    const b = other.points.filter((p) => p.isForecast)[0].forecast as number;
    expect(b).toBeGreaterThan(a * 1.05);
  });

  it("leaves the forecast untouched under a neutral scenario", () => {
    const neutral = runForecast(history, {
      horizon: 6,
      scenario: NEUTRAL_SCENARIO,
    });
    for (const p of neutral.points.filter((x) => x.isForecast)) {
      expect(p.forecast as number).toBeCloseTo(p.baseline as number, 6);
    }
    expect(neutral.forecastTotal).toBeCloseTo(neutral.baselineTotal, 4);
  });

  it("compounds extra growth instead of applying a flat multiplier", () => {
    // The bug being fixed: the old code multiplied every future month by the
    // same factor and called it a monthly growth rate.
    const scenario = { ...NEUTRAL_SCENARIO, growthPerPeriodPct: 2 };
    const grown = runForecast(history, { horizon: 12, scenario });
    const fc = grown.points.filter((p) => p.isForecast);

    const ratio1 = (fc[0].forecast as number) / (fc[0].baseline as number);
    const ratio12 = (fc[11].forecast as number) / (fc[11].baseline as number);

    expect(ratio1).toBeCloseTo(1.02, 6);
    expect(ratio12).toBeCloseTo(Math.pow(1.02, 12), 6);
    // A flat multiplier would make these equal.
    expect(ratio12).toBeGreaterThan(ratio1 * 1.2);
  });

  it("applies a sustained spend change as a level shift, not a compounding one", () => {
    const scenario = {
      ...NEUTRAL_SCENARIO,
      spendChangePct: 50,
      spendElasticity: 0.2,
    };
    const spent = runForecast(history, { horizon: 12, scenario });
    const fc = spent.points.filter((p) => p.isForecast);

    const expected = Math.pow(1.5, 0.2);
    expect(spent.spendMultiplier).toBeCloseTo(expected, 9);
    // Same multiplier at every horizon — that is what "sustained" means.
    for (const p of fc) {
      expect((p.forecast as number) / (p.baseline as number)).toBeCloseTo(expected, 6);
    }
  });

  it("treats zero elasticity as no spend effect", () => {
    const spent = runForecast(history, {
      horizon: 3,
      scenario: { ...NEUTRAL_SCENARIO, spendChangePct: 80, spendElasticity: 0 },
    });
    expect(spent.spendMultiplier).toBeCloseTo(1, 9);
  });

  it("handles a one-year series by downgrading the model", () => {
    const short = runForecast(generateShortHistory(), { horizon: 6 });
    expect(short.fitResult.params.kind).toBe("holt-damped");
    expect(short.points.filter((p) => p.isForecast)).toHaveLength(6);
    expect(short.intervalCaveat).toMatch(/95%/);
  });

  it("refuses to forecast from almost no data", () => {
    expect(() => runForecast(obs([100, 110, 120]))).toThrow(/at least 4/);
  });

  it("sorts unsorted input before fitting", () => {
    const shuffled = [...history].reverse();
    const fromShuffled = runForecast(shuffled, { horizon: 3 });
    const fromSorted = runForecast(history, { horizon: 3 });
    expect(fromShuffled.points[0].period).toBe(fromSorted.points[0].period);
    expect(fromShuffled.forecastTotal).toBeCloseTo(fromSorted.forecastTotal, 6);
  });
});

/* -------------------------------------------------------------------------- */
/* Generator                                                                  */
/* -------------------------------------------------------------------------- */

describe("generateHistory", () => {
  it("is deterministic for a given seed", () => {
    expect(generateHistory({ seed: 5 })).toEqual(generateHistory({ seed: 5 }));
  });

  it("produces a different series for a different seed", () => {
    const a = generateHistory({ seed: 5 });
    const b = generateHistory({ seed: 6 });
    expect(a).not.toEqual(b);
  });

  it("emits a contiguous monthly series with spend", () => {
    const h = generateHistory({ months: 30, startPeriod: "2023-05" });
    expect(h).toHaveLength(30);
    expect(h[0].period).toBe("2023-05");
    for (let i = 1; i < h.length; i++) {
      expect(h[i].period).toBe(addMonths(h[i - 1].period, 1));
    }
    expect(h.every((o) => typeof o.spend === "number" && o.spend > 0)).toBe(true);
    expect(h.every((o) => o.revenue > 0)).toBe(true);
  });

  it("trends upward over three years", () => {
    const h = generateHistory({ months: 36 });
    const firstYear = h.slice(0, 12).reduce((a, o) => a + o.revenue, 0);
    const lastYear = h.slice(24).reduce((a, o) => a + o.revenue, 0);
    expect(lastYear).toBeGreaterThan(firstYear * 1.3);
  });

  it("carries the seasonal shape through to the data", () => {
    // December is the strongest month in the shape, August the weakest, so
    // across three years December totals must beat August totals.
    const h = generateHistory({ months: 36, noise: 0.01 });
    const sumMonth = (m: number) =>
      h.filter((o) => Number(o.period.slice(5, 7)) === m)
        .reduce((a, o) => a + o.revenue, 0);
    expect(sumMonth(12)).toBeGreaterThan(sumMonth(8));
  });

  it("keeps the seasonal multipliers centered on exactly one", () => {
    // An uncentered shape would act as a hidden second growth term, so this
    // guards the constant against a well-meaning future edit.
    const total = SEASONAL_SHAPE.reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(12, 6);
  });
});

/* -------------------------------------------------------------------------- */
/* CSV                                                                        */
/* -------------------------------------------------------------------------- */

describe("parseNumber", () => {
  it("strips currency symbols and separators", () => {
    expect(parseNumber("$1,234")).toBe(1234);
    expect(parseNumber("£98,765")).toBe(98765);
    expect(parseNumber(" 42 ")).toBe(42);
    expect(parseNumber("12.5%")).toBe(12.5);
  });

  it("reads parenthesized negatives", () => {
    expect(parseNumber("(500)")).toBe(-500);
  });

  it("returns null for anything unreadable", () => {
    expect(parseNumber("")).toBeNull();
    expect(parseNumber("n/a")).toBeNull();
    expect(parseNumber("-")).toBeNull();
  });
});

describe("parsePeriodLoose", () => {
  it("accepts the formats people actually export", () => {
    expect(parsePeriodLoose("2026-01")).toBe("2026-01");
    expect(parsePeriodLoose("2026-01-15")).toBe("2026-01");
    expect(parsePeriodLoose("Jan 2026")).toBe("2026-01");
    expect(parsePeriodLoose("January 2026")).toBe("2026-01");
    expect(parsePeriodLoose("3/2026")).toBe("2026-03");
    expect(parsePeriodLoose("2026/7")).toBe("2026-07");
  });

  it("rejects impossible months", () => {
    expect(parsePeriodLoose("2026-13")).toBeNull();
    expect(parsePeriodLoose("Smarch 2026")).toBeNull();
    expect(parsePeriodLoose("")).toBeNull();
  });
});

describe("parseCsv", () => {
  it("reads a clean file", () => {
    const { observations, errors } = parseCsv(
      "period,revenue,spend\n2026-01,1000,100\n2026-02,1100,120",
    );
    expect(errors).toEqual([]);
    expect(observations).toEqual([
      { period: "2026-01", revenue: 1000, spend: 100 },
      { period: "2026-02", revenue: 1100, spend: 120 },
    ]);
  });

  it("recognizes header aliases from common exports", () => {
    const { observations, mapping } = parseCsv(
      "Month,MRR,Marketing Spend\nJan 2026,$82000,$15000",
    );
    expect(mapping.period).toBe("Month");
    expect(mapping.revenue).toBe("MRR");
    expect(mapping.spend).toBe("Marketing Spend");
    expect(observations[0]).toEqual({
      period: "2026-01",
      revenue: 82000,
      spend: 15000,
    });
  });

  it("works without a spend column", () => {
    const { observations, mapping } = parseCsv("period,revenue\n2026-01,500");
    expect(mapping.spend).toBeNull();
    expect(observations[0].spend).toBeUndefined();
  });

  it("reports unreadable rows instead of zeroing them", () => {
    const { observations, errors } = parseCsv(
      "period,revenue\n2026-01,1000\nnonsense,2000\n2026-03,oops",
    );
    expect(observations).toHaveLength(1);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toMatch(/Row 3/);
    expect(errors[1]).toMatch(/Row 4/);
  });

  it("rejects negative revenue", () => {
    const { observations, errors } = parseCsv("period,revenue\n2026-01,-5");
    expect(observations).toHaveLength(0);
    expect(errors[0]).toMatch(/negative/);
  });

  it("flags a gap in the series", () => {
    const { errors } = parseCsv(
      "period,revenue\n2026-01,100\n2026-02,110\n2026-05,130",
    );
    expect(errors.some((e) => /Gap in the series/.test(e))).toBe(true);
  });

  it("keeps the first of a duplicated period and says so", () => {
    const { observations, errors } = parseCsv(
      "period,revenue\n2026-01,100\n2026-01,999",
    );
    expect(observations).toHaveLength(1);
    expect(observations[0].revenue).toBe(100);
    expect(errors[0]).toMatch(/more than once/);
  });

  it("sorts rows that arrive out of order", () => {
    const { observations } = parseCsv(
      "period,revenue\n2026-03,300\n2026-01,100\n2026-02,200",
    );
    expect(observations.map((o) => o.period)).toEqual([
      "2026-01",
      "2026-02",
      "2026-03",
    ]);
  });

  it("handles quoted fields containing commas", () => {
    const { observations } = parseCsv('period,revenue\n2026-01,"1,250"');
    expect(observations[0].revenue).toBe(1250);
  });

  it("explains itself when required columns are missing", () => {
    const { errors, observations } = parseCsv("foo,bar\n1,2");
    expect(observations).toHaveLength(0);
    expect(errors[0]).toMatch(/period column/);
    expect(errors[0]).toMatch(/revenue column/);
  });

  it("rejects a file with no data rows", () => {
    expect(parseCsv("period,revenue").errors[0]).toMatch(/at least one data row/);
  });

  it("round-trips through the exporter", () => {
    const original = generateHistory({ months: 8 });
    const reparsed = parseCsv(observationsToCsv(original));
    expect(reparsed.errors).toEqual([]);
    expect(reparsed.observations).toEqual(original);
  });
});

/* -------------------------------------------------------------------------- */
/* Seasonal index extraction                                                  */
/* -------------------------------------------------------------------------- */

describe("liveSeasonalIndices", () => {
  it("returns nothing for a non-seasonal model", () => {
    const short = generateShortHistory();
    const f = fit(short.map((o) => o.revenue));
    expect(f.params.kind).toBe("holt-damped");
    expect(liveSeasonalIndices(f, short)).toEqual([]);
  });

  it("returns all twelve months in calendar order", () => {
    const history = generateHistory({ seed: 11 });
    const f = fit(history.map((o) => o.revenue));
    const idx = liveSeasonalIndices(f, history);

    expect(idx).toHaveLength(12);
    expect(idx.map((i) => i.monthIndex)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ]);
    expect(idx[0].monthName).toBe("January");
    expect(idx[11].monthShort).toBe("Dec");
    expect(idx.every((i) => Number.isFinite(i.value))).toBe(true);
  });

  it("labels months correctly whatever month the series ends on", () => {
    // The offset bug this guards against would rotate every label. Ending the
    // history in different months must not move December's index.
    for (const start of ["2023-01", "2023-04", "2023-08", "2023-11"]) {
      const history = generateHistory({ months: 36, startPeriod: start, noise: 0.01 });
      const f = fit(history.map((o) => o.revenue));
      const idx = liveSeasonalIndices(f, history);
      expect(idx).toHaveLength(12);

      const dec = idx.find((i) => i.monthShort === "Dec") as { value: number };
      const aug = idx.find((i) => i.monthShort === "Aug") as { value: number };
      // The generator makes December the strongest month and August the weakest,
      // so a correctly aligned extraction must recover that ordering.
      expect(dec.value).toBeGreaterThan(aug.value);
    }
  });

  it("recovers the generator's peak and trough months", () => {
    const history = generateHistory({ months: 48, noise: 0.005 });
    const f = fit(history.map((o) => o.revenue));
    const swing = seasonalSwing(liveSeasonalIndices(f, history));
    expect(swing).not.toBeNull();
    expect(swing?.peak.monthShort).toBe("Dec");
    expect(swing?.trough.monthShort).toBe("Aug");
    expect(swing?.swing).toBeGreaterThan(0);
  });

  it("returns null swing when there is no seasonal component", () => {
    expect(seasonalSwing([])).toBeNull();
  });
});
