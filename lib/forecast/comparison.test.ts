import { describe, expect, it } from "vitest";
import { backtest } from "./backtest";
import { compareMethods, verdict, type Comparison, type MethodId } from "./compare";
import { analyze, buildForecast, runForecast } from "./forecast";
import { DATASETS, generateHistory } from "./generate";
import { fitLine, projectLine } from "./linear-regression";
import { addMonths } from "./periods";
import { summarize } from "./summary";
import { NEUTRAL_SCENARIO, type Observation } from "./types";

const obs = (revenues: number[]): Observation[] =>
  revenues.map((revenue, i) => ({ period: addMonths("2024-01", i), revenue }));

const sample = DATASETS["36-month"].build();
const sampleRevenue = sample.map((o) => o.revenue);

describe("linear regression", () => {
  it("recovers an exact straight line and extends it", () => {
    const line = fitLine([10, 13, 16, 19]);
    expect(line.slope).toBeCloseTo(3, 10);
    expect(line.intercept).toBeCloseTo(10, 10);
    expect(projectLine(line, 4, 3)).toEqual([22, 25, 28]);
  });

  it("matches a least squares fit worked out by hand", () => {
    // t = 0,1,2,3 and y = 1,3,2,5: covariance 5.5, variance 5.
    const line = fitLine([1, 3, 2, 5]);
    expect(line.slope).toBeCloseTo(1.1, 10);
    expect(line.intercept).toBeCloseTo(1.1, 10);
    expect(projectLine(line, 4, 1)[0]).toBeCloseTo(5.5, 10);
  });

  it("leaves residuals that sum to zero and do not trend", () => {
    const line = fitLine(sampleRevenue);
    const residuals = sampleRevenue.map((v, t) => v - line.intercept - line.slope * t);
    expect(residuals.reduce((a, r) => a + r, 0)).toBeCloseTo(0, 4);
    expect(residuals.reduce((a, r, t) => a + r * t, 0)).toBeCloseTo(0, 3);
  });

  it("gives a flat line for a flat series", () => {
    expect(fitLine([7, 7, 7])).toEqual({ intercept: 7, slope: 0 });
  });

  it("needs two points", () => {
    expect(() => fitLine([5])).toThrow(/at least 2/);
  });
});

describe("backtest comparison", () => {
  const result = backtest(sampleRevenue);

  it("scores every method on the same months", () => {
    expect(result.model.n).toBe(33);
    expect(result.linear.n).toBe(33);
    expect(result.naive.n).toBe(33);
    expect(result.seasonalNaive?.n).toBe(33);
    expect(result.points).toHaveLength(33);
  });

  it("only shows the line the months before each origin", () => {
    // Recompute each prediction from the truncated series.
    for (const p of result.points) {
      const seen = sampleRevenue.slice(0, p.index - p.horizon + 1);
      const expected = projectLine(fitLine(seen), seen.length, p.horizon)[p.horizon - 1];
      expect(p.linear).toBeCloseTo(expected, 6);
      expect(p.naive).toBe(seen[seen.length - 1]);
      expect(p.actual).toBe(sampleRevenue[p.index]);
    }
  });

  it("cannot be influenced by later months", () => {
    const changed = [...sampleRevenue];
    changed[changed.length - 1] *= 3;
    const before = result.points.filter((p) => p.index < 35);
    const after = backtest(changed).points.filter((p) => p.index < 35);
    expect(after.map((p) => p.linear)).toEqual(before.map((p) => p.linear));
    expect(after.map((p) => p.model)).toEqual(before.map((p) => p.model));
  });

  it("scores the line perfectly on a straight series", () => {
    const straight = backtest(Array.from({ length: 30 }, (_, t) => 1000 + 50 * t));
    expect(straight.linear.mae).toBeCloseTo(0, 6);
  });

  it("leaves out same month last year when it cannot be scored on every month", () => {
    // 20 months: the test starts at month 5, before any month has a year behind it.
    const short = backtest(sampleRevenue.slice(0, 20));
    expect(short.seasonalNaive).toBeNull();
    expect(short.model.n).toBe(short.linear.n);
  });

  it("reports the measured result on the three-year sample", () => {
    const c = compareMethods(result);
    expect(c?.ranked.map((r) => [r.id, r.errorPct.toFixed(1)])).toEqual([
      ["model", "4.8"],
      ["linear", "4.9"],
      ["naive", "8.4"],
      ["seasonalNaive", "22.3"],
    ]);
    expect(c?.months).toBe(12);
    expect(c?.forecasts).toBe(33);
  });

  it("reports the model losing on the one-year sample", () => {
    const c = compareMethods(
      backtest(DATASETS["12-month"].build().map((o) => o.revenue)),
    );
    expect(c?.ranked.map((r) => [r.id, r.errorPct.toFixed(1)])).toEqual([
      ["naive", "10.1"],
      ["model", "12.6"],
      ["linear", "13.6"],
    ]);
    expect(c?.best.id).toBe("naive");
    expect(c?.model.id).toBe("model");
  });

  it("returns null when nothing could be tested", () => {
    expect(compareMethods(backtest([100, 110, 120, 130]))).toBeNull();
  });
});

describe("verdict", () => {
  const comparison = (...rows: [MethodId, number][]): Comparison => {
    const ranked = rows.map(([id, errorPct]) => ({
      id,
      errorPct,
      metrics: { mae: 0, rmse: 0, mape: errorPct, mase: 0, n: 1 },
    }));
    return {
      ranked,
      best: ranked[0],
      model: ranked.find((r) => r.id === "model") as Comparison["model"],
      forecasts: 1,
      months: 1,
    };
  };

  it("says when the win is nearly a tie", () => {
    expect(verdict(comparison(["model", 4.8], ["linear", 4.9]), true)).toBe(
      "The seasonal model was closest, almost level with linear regression.",
    );
  });

  it("states a clear win in points", () => {
    expect(verdict(comparison(["model", 4], ["naive", 6.5]), true)).toBe(
      "The seasonal model was closest, 2.5 points better than repeating last month.",
    );
  });

  it("says plainly when a simpler method won", () => {
    expect(verdict(comparison(["linear", 4], ["model", 9]), false)).toBe(
      "Linear regression was closest here, ahead of the trend model. Treat this forecast with care.",
    );
  });
});

describe("summarize", () => {
  it("opens on $2.1M, up 16%, on the sample data", () => {
    // The portfolio card shows these two figures.
    const s = summarize(runForecast(sample));
    expect((s.total / 1e6).toFixed(1)).toBe("2.1");
    expect(Math.round(s.changePct as number)).toBe(16);
    expect(s.previous).toBe(1_811_700);
    expect(s.liftPct).toBeCloseTo(0, 9);
    expect(s.range?.low).toBeLessThan(s.total);
    expect(s.range?.high).toBeGreaterThan(s.total);
    expect(s.peak.period).toBe("2027-12");
  });

  it("compares a short forecast with the same months a year earlier", () => {
    const s = summarize(runForecast(sample, { horizon: 3 }));
    expect(s.previous).toBe(125_300 + 130_900 + 137_800);
  });

  it("compares a two-year forecast with the last two years", () => {
    const s = summarize(runForecast(sample, { horizon: 24 }));
    expect(s.previous).toBe(sampleRevenue.slice(-24).reduce((a, b) => a + b, 0));
  });

  it("gives no comparison when the history is too short", () => {
    const s = summarize(runForecast(sample.slice(-10), { horizon: 12 }));
    expect(s.previous).toBeNull();
    expect(s.changePct).toBeNull();
  });

  it("gives no range when the model could not be tested", () => {
    // Four months leave nothing to test on. A zero-width range would read as
    // certainty.
    expect(summarize(runForecast(obs([100, 110, 120, 130]))).range).toBeNull();
  });
});

describe("forecast range", () => {
  it("counts a model that is always off in the same direction", () => {
    const out = runForecast(sample);
    const first = out.points.find((p) => p.isForecast);
    const h1 = out.accuracy.byHorizon[0];
    const half = ((first?.upper as number) - (first?.lower as number)) / 2;
    expect(half).toBeCloseTo(1.96 * h1.rmse, 6);
    // RMSE includes the average error, which the standard deviation removes.
    expect(h1.rmse).toBeGreaterThan(h1.sd);
  });

  it("never narrows further ahead", () => {
    for (const data of [sample, DATASETS["12-month"].build()]) {
      const widths = runForecast(data, { horizon: 24 })
        .points.filter((p) => p.isForecast)
        .map((p) => (p.upper as number) - (p.forecast as number));
      for (let i = 1; i < widths.length; i++) {
        expect(widths[i]).toBeGreaterThanOrEqual(widths[i - 1] - 1e-6);
      }
      expect(widths[23]).toBeGreaterThan(widths[0]);
    }
  });

  it("never forecasts negative revenue", () => {
    const falling = obs(Array.from({ length: 12 }, (_, t) => 12_000 - 1_000 * t));
    for (const p of runForecast(falling, { horizon: 12 }).points.filter((x) => x.isForecast)) {
      expect(p.forecast).toBeGreaterThanOrEqual(0);
      expect(p.lower as number).toBeLessThanOrEqual(p.forecast as number);
    }
  });

  it("contains the real 12-month total on nearly all unseen futures", () => {
    // Train on three years, then check the year the generator made next.
    let inside = 0;
    const runs = 60;
    for (let seed = 1; seed <= runs; seed++) {
      const four = generateHistory({ seed, months: 48 });
      const s = summarize(runForecast(four.slice(0, 36)));
      const real = four.slice(36).reduce((a, o) => a + o.revenue, 0);
      if (s.range && real >= s.range.low && real <= s.range.high) inside++;
    }
    expect(inside / runs).toBeGreaterThanOrEqual(0.9);
  });
});

describe("analyze and buildForecast", () => {
  it("give the same answer as runForecast in one step", () => {
    const scenario = { ...NEUTRAL_SCENARIO, growthPerPeriodPct: 1, spendChangePct: 20 };
    expect(buildForecast(analyze(sample), { horizon: 6, scenario })).toEqual(
      runForecast(sample, { horizon: 6, scenario }),
    );
  });
});
