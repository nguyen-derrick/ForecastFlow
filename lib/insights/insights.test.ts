import { describe, expect, it } from "vitest";
import { FORECAST_RULES, type ForecastInsightInput } from "./rules";
import {
  describeMethod,
  list,
  plural,
  qualifier,
  runRules,
  sentence,
  verb,
  type Rule,
} from "./engine";
import { runForecast } from "@/lib/forecast/forecast";
import { generateHistory, generateShortHistory } from "@/lib/forecast/generate";
import { NEUTRAL_SCENARIO, type Scenario } from "@/lib/forecast/types";

function buildInput(
  overrides: { scenario?: Partial<Scenario>; short?: boolean; horizon?: number } = {},
): ForecastInsightInput {
  const scenario = { ...NEUTRAL_SCENARIO, ...overrides.scenario };
  const horizon = overrides.horizon ?? 12;
  const observations = overrides.short
    ? generateShortHistory()
    : generateHistory({ seed: 2026 });
  const output = runForecast(observations, { horizon, scenario });
  return { observations, output, scenario, horizon };
}

/* -------------------------------------------------------------------------- */
/* Composition helpers                                                        */
/* -------------------------------------------------------------------------- */

describe("sentence composition", () => {
  it("agrees number with noun", () => {
    expect(plural(1, "account")).toBe("1 account");
    expect(plural(4, "account")).toBe("4 accounts");
    expect(plural(2, "analysis", "analyses")).toBe("2 analyses");
  });

  it("agrees the verb with the count", () => {
    expect(verb(1)).toBe("is");
    expect(verb(3)).toBe("are");
  });

  it("writes lists the way a person does", () => {
    expect(list([])).toBe("");
    expect(list(["a"])).toBe("a");
    expect(list(["a", "b"])).toBe("a and b");
    expect(list(["a", "b", "c"])).toBe("a, b and c");
    expect(list(["a", "b"], "or")).toBe("a or b");
  });

  it("hedges a share at the right strength", () => {
    expect(qualifier(0.8)).toBe("most");
    expect(qualifier(0.5)).toBe("nearly half");
    expect(qualifier(0.3)).toBe("a quarter");
    expect(qualifier(0.02)).toBe("a small share");
  });

  it("repairs the seams left by template assembly", () => {
    expect(sentence("The total is", "", "42", ".")).toBe("The total is 42.");
    expect(sentence("Hello  world", false, null, undefined, "!")).toBe("Hello world!");
    expect(sentence("One ,", "two")).toBe("One, two");
    expect(sentence("Ends..")).toBe("Ends.");
  });
});

/* -------------------------------------------------------------------------- */
/* Engine                                                                     */
/* -------------------------------------------------------------------------- */

describe("runRules", () => {
  const rule = (id: string, severity: "critical" | "info", weight: number): Rule<null> => ({
    id,
    describes: id,
    evaluate: () => ({ severity, title: id, body: "", evidence: [], weight }),
  });

  it("orders by severity, then weight, then id", () => {
    const out = runRules(
      [
        rule("b-info", "info", 10),
        rule("a-crit", "critical", 1),
        rule("c-crit", "critical", 50),
      ],
      null,
    );
    expect(out.map((i) => i.id)).toEqual(["c-crit", "a-crit", "b-info"]);
  });

  it("breaks weight ties on id, so output never shuffles between renders", () => {
    const out = runRules([rule("zebra", "info", 5), rule("alpha", "info", 5)], null);
    expect(out.map((i) => i.id)).toEqual(["alpha", "zebra"]);
  });

  it("drops rules that return null", () => {
    const silent: Rule<null> = { id: "silent", describes: "", evaluate: () => null };
    expect(runRules([silent], null)).toEqual([]);
  });

  it("survives a rule that throws instead of taking the page down", () => {
    const boom: Rule<null> = {
      id: "boom",
      describes: "",
      evaluate: () => {
        throw new Error("bad data");
      },
    };
    const out = runRules([boom, rule("ok", "info", 1)], null);
    expect(out.map((i) => i.id)).toEqual(["ok"]);
  });

  it("honors the limit", () => {
    const out = runRules(
      [rule("a", "critical", 3), rule("b", "critical", 2), rule("c", "critical", 1)],
      null,
      { limit: 2 },
    );
    expect(out).toHaveLength(2);
  });

  it("is deterministic", () => {
    const input = buildInput();
    expect(runRules(FORECAST_RULES, input)).toEqual(runRules(FORECAST_RULES, input));
  });
});

describe("describeMethod", () => {
  it("is generated from the live registry and never says AI", () => {
    const method = describeMethod(FORECAST_RULES);
    expect(method.checks).toHaveLength(FORECAST_RULES.length);
    expect(method.summary).toMatch(/not from a language model/);
    expect(method.summary.toLowerCase()).not.toMatch(/\bai\b/);
    expect(method.checks.map((c) => c.id)).toEqual(
      [...FORECAST_RULES.map((r) => r.id)].sort(),
    );
  });

  it("describes every rule", () => {
    for (const c of describeMethod(FORECAST_RULES).checks) {
      expect(c.describes.length).toBeGreaterThan(20);
    }
  });
});

/* -------------------------------------------------------------------------- */
/* Rules                                                                      */
/* -------------------------------------------------------------------------- */

describe("FORECAST_RULES", () => {
  it("has unique ids", () => {
    const ids = FORECAST_RULES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("quotes every figure it uses in evidence", () => {
    // The invariant that keeps the prose auditable: a rule that fires must
    // carry receipts.
    for (const insight of runRules(FORECAST_RULES, buildInput())) {
      expect(insight.evidence.length).toBeGreaterThan(0);
      expect(insight.title.length).toBeGreaterThan(10);
      expect(insight.body.length).toBeGreaterThan(40);
    }
  });

  it("produces clean prose with no template seams", () => {
    for (const insight of runRules(FORECAST_RULES, buildInput({ scenario: { growthPerPeriodPct: 3, spendChangePct: 20 } }))) {
      const text = `${insight.title} ${insight.body} ${insight.recommendation ?? ""}`;
      expect(text).not.toMatch(/\s{2,}/);
      expect(text).not.toMatch(/\s[.,]/);
      expect(text).not.toMatch(/undefined|NaN|Infinity|\[object/);
      expect(text).not.toMatch(/\b1 (accounts|periods|points|origins)\b/);
    }
  });

  it("reports the model beating the baseline on the default dataset", () => {
    const found = runRules(FORECAST_RULES, buildInput());
    const baseline = found.find((i) => i.id === "baseline-comparison");
    expect(baseline?.severity).toBe("good");
    expect(baseline?.title).toMatch(/beats a naive forecast/);
  });

  it("recommends the naive forecast when the model loses to it", () => {
    // White noise: there is no trend or season to exploit, so smoothing
    // should not beat "repeat the last value".
    const observations = Array.from({ length: 36 }, (_, i) => ({
      period: `20${24 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`,
      revenue: 100_000 + ((i * 7919) % 1000) * 37 - 18_500,
    }));
    const output = runForecast(observations, { horizon: 6 });
    const found = runRules(FORECAST_RULES, {
      observations,
      output,
      scenario: NEUTRAL_SCENARIO,
      horizon: 6,
    });
    const baseline = found.find((i) => i.id === "baseline-comparison");
    expect(baseline).toBeDefined();
    if ((output.accuracy.model.mase ?? 0) >= 1) {
      expect(baseline?.severity).toBe("critical");
      expect(baseline?.recommendation).toMatch(/Ship the naive forecast/);
    }
  });

  it("warns about the seasonal downgrade on a one-year series", () => {
    const found = runRules(FORECAST_RULES, buildInput({ short: true, horizon: 6 }));
    const selection = found.find((i) => i.id === "model-selection");
    expect(selection?.severity).toBe("warning");
    expect(selection?.title).toMatch(/Too little history/);
    expect(selection?.recommendation).toMatch(/24 months/);
    // Seasonality cannot be described when it was not fitted.
    expect(found.find((i) => i.id === "seasonality-shape")).toBeUndefined();
  });

  it("stays silent on scenario lift under a neutral scenario", () => {
    const found = runRules(FORECAST_RULES, buildInput());
    expect(found.find((i) => i.id === "scenario-lift")).toBeUndefined();
  });

  it("attributes scenario lift to the user, not the model", () => {
    const found = runRules(
      FORECAST_RULES,
      buildInput({ scenario: { growthPerPeriodPct: 4 } }),
    );
    const lift = found.find((i) => i.id === "scenario-lift");
    expect(lift).toBeDefined();
    expect(lift?.title).toMatch(/your assumption, not the model's/);
    expect(lift?.body).toMatch(/none of it is evidence from the history/);
    expect(["warning", "serious"]).toContain(lift?.severity);
  });

  it("flags a missing spend column only when the spend control is in use", () => {
    const observations = generateHistory({ seed: 3 }).map(({ period, revenue }) => ({
      period,
      revenue,
    }));

    const idle = runForecast(observations, { horizon: 6 });
    expect(
      runRules(FORECAST_RULES, {
        observations,
        output: idle,
        scenario: NEUTRAL_SCENARIO,
        horizon: 6,
      }).find((i) => i.id === "spend-data"),
    ).toBeUndefined();

    const scenario = { ...NEUTRAL_SCENARIO, spendChangePct: 30 };
    const used = runForecast(observations, { horizon: 6, scenario });
    const found = runRules(FORECAST_RULES, {
      observations,
      output: used,
      scenario,
      horizon: 6,
    }).find((i) => i.id === "spend-data");
    expect(found?.severity).toBe("warning");
    expect(found?.title).toMatch(/no spend column/);
  });

  it("describes the seasonal shape it actually fitted", () => {
    const found = runRules(FORECAST_RULES, buildInput());
    const shape = found.find((i) => i.id === "seasonality-shape");
    expect(shape).toBeDefined();
    // The generator makes December strongest and August weakest.
    expect(shape?.title).toMatch(/December|January/);
    expect(shape?.evidence.some((e) => /Swing/.test(e.label))).toBe(true);
  });

  it("states the underlying trend direction", () => {
    const found = runRules(FORECAST_RULES, buildInput());
    const trend = found.find((i) => i.id === "trend-direction");
    expect(trend).toBeDefined();
    expect(trend?.title).toMatch(/Underlying trend/);
  });

  it("calls a declining trend serious", () => {
    const observations = Array.from({ length: 30 }, (_, i) => ({
      period: `20${24 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`,
      revenue: Math.round(200_000 * Math.pow(0.97, i)),
    }));
    const output = runForecast(observations, { horizon: 6 });
    const trend = runRules(FORECAST_RULES, {
      observations,
      output,
      scenario: NEUTRAL_SCENARIO,
      horizon: 6,
    }).find((i) => i.id === "trend-direction");
    expect(trend?.severity).toBe("serious");
    expect(trend?.title).toMatch(/negative/);
  });
});
