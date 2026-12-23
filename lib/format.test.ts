import { describe, expect, it } from "vitest";
import { compactCurrency, signedPercent } from "./format";

describe("compactCurrency", () => {
  it("picks a unit that suits the size", () => {
    expect(compactCurrency(2_097_625)).toBe("$2.1M");
    expect(compactCurrency(2_097_625, 2)).toBe("$2.10M");
    expect(compactCurrency(184_600)).toBe("$185k");
    expect(compactCurrency(9_400)).toBe("$9.4k");
    expect(compactCurrency(920)).toBe("$920");
    expect(compactCurrency(-12_300)).toBe("-$12k");
  });

  it("moves up a unit instead of rounding to a thousand of the last one", () => {
    expect(compactCurrency(999_600)).toBe("$1.0M");
    expect(compactCurrency(9_960)).toBe("$10k");
    expect(compactCurrency(999.7)).toBe("$1.0k");
  });
});

describe("signedPercent", () => {
  it("carries the sign, except when it rounds to zero", () => {
    expect(signedPercent(15.8, 0)).toBe("+16%");
    expect(signedPercent(-4.2, 0)).toBe("−4%");
    expect(signedPercent(0.2, 0)).toBe("0%");
    expect(signedPercent(-0.01, 1)).toBe("0.0%");
  });
});
