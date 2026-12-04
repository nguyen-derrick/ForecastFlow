import { describe, expect, it } from "vitest";
import { backtest } from "./backtest";
import { generateHistory } from "./generate";

describe("robustness across seeds", () => {
  const seeds = [1, 7, 42, 99, 256, 1000, 2026, 31337, 65535, 123456];
  for (const seed of seeds) {
    it(`beats naive and stays finite for seed ${seed}`, () => {
      const y = generateHistory({ seed }).map((o) => o.revenue);
      const r = backtest(y, { seasonLength: 12, horizon: 3 });
      expect(Number.isFinite(r.model.mae)).toBe(true);
      expect(Number.isFinite(r.model.mape)).toBe(true);
      expect(Number.isFinite(r.model.mase)).toBe(true);
      expect(r.model.mae).toBeLessThan(r.naive.mae);
      expect(r.model.mase).toBeLessThan(1);
      expect(r.model.mape).toBeLessThan(25);
    });
  }
});
