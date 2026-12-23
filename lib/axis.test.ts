import { describe, expect, it } from "vitest";
import { axisScale } from "./axis";

describe("axisScale", () => {
  it("covers the largest value with round steps from zero", () => {
    expect(axisScale(250_161)).toEqual({ top: 300_000, ticks: [0, 100_000, 200_000, 300_000] });
    expect(axisScale(184_600).ticks).toEqual([0, 50_000, 100_000, 150_000, 200_000]);
    expect(axisScale(1_000).top).toBe(1_000);
  });

  it("holds still for a small change", () => {
    expect(axisScale(210_000)).toEqual(axisScale(290_000));
  });

  it("copes with no revenue", () => {
    expect(axisScale(0).top).toBeGreaterThan(0);
  });
});
