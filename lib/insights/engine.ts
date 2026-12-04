/**
 * Insight engine — deterministic narrative generation
 * =============================================================================
 * WHAT THIS IS, PLAINLY
 *
 * A rule engine that reads the data and writes sentences about it. Given the
 * same input it produces byte-identical output, every time. There is no model,
 * no API call, no sampling, no temperature, and no network.
 *
 * It is NOT labeled "AI" anywhere in the UI, and it should not be described
 * that way. Calling a rule engine "AI-powered" is the kind of claim that
 * collapses the moment somebody opens the source, and the claim is not needed:
 * deterministic generation has real advantages worth stating out loud.
 *
 * WHY THIS INSTEAD OF AN LLM
 *
 *  1. It cannot hallucinate a number. Every figure in every sentence is
 *     computed from the input and carried in `evidence`, so the prose and the
 *     dashboard can never disagree.
 *  2. It is testable. A rule is a pure function, so "does this fire on this
 *     book, and does it say the right thing" is an ordinary unit test. You
 *     cannot unit-test a paragraph from a language model.
 *  3. It is free and instant. No key, no rate limit, no cold start, no bill
 *     that grows with traffic, and it still works in five years with the demo
 *     link in a resume.
 *  4. It respects the privacy architecture. Both apps score data entirely in
 *     the browser; sending that data to an inference endpoint to get a
 *     sentence back would throw that property away for a cosmetic gain.
 *
 * The honest trade-off, stated as plainly as the advantages: an LLM would
 * generalize to findings nobody wrote a rule for, and would phrase things more
 * naturally. This engine only ever finds what it was taught to look for, and
 * its register is fixed. For a bounded domain with a known set of questions,
 * that ceiling is acceptable; for open-ended summarization it would not be.
 * =============================================================================
 */

/** Ordered worst-to-best. The order is the display order. */
export type Severity = "critical" | "serious" | "warning" | "info" | "good";

const SEVERITY_RANK: Record<Severity, number> = {
  critical: 0,
  serious: 1,
  warning: 2,
  info: 3,
  good: 4,
};

/** Maps a finding's severity to the design system's status tones. */
export const SEVERITY_TONE = {
  critical: "critical",
  serious: "serious",
  warning: "warning",
  info: "neutral",
  good: "good",
} as const;

/**
 * A number that appears in the prose, carried separately so the UI can show
 * the receipts next to the sentence. If a figure is in `body`, it belongs here
 * too — that invariant is what makes the narrative auditable.
 */
export interface Evidence {
  label: string;
  value: string;
}

export interface Insight {
  /** Stable across runs. Used for React keys and for the ordering tie-break. */
  id: string;
  severity: Severity;
  /** One declarative line: the finding, not a heading. */
  title: string;
  /** Two or three sentences, composed from the data. */
  body: string;
  evidence: Evidence[];
  /** What to actually do. Omitted when the honest answer is "nothing yet". */
  recommendation?: string;
  /**
   * How much of the subject this finding covers — share of MRR, share of
   * accounts, size of the error. Breaks ties within a severity so the biggest
   * finding leads. Not a confidence score.
   */
  weight: number;
}

export interface Rule<TInput> {
  id: string;
  /** Short note on what this rule looks for. Shown in the method disclosure. */
  describes: string;
  /** Returns null when the rule does not fire — the common case. */
  evaluate: (input: TInput) => Omit<Insight, "id"> | null;
}

/**
 * Runs every rule and returns the findings worst-first.
 *
 * Ordering is fully deterministic: severity, then weight descending, then rule
 * id alphabetically. The final tie-break on id matters — without it, two
 * equally-weighted findings could swap places between renders and the page
 * would appear to shuffle on its own.
 */
export function runRules<TInput>(
  rules: Rule<TInput>[],
  input: TInput,
  options: { limit?: number } = {},
): Insight[] {
  const found: Insight[] = [];

  for (const rule of rules) {
    let result: Omit<Insight, "id"> | null;
    try {
      result = rule.evaluate(input);
    } catch {
      // A rule that throws on unusual data must not take the page down with
      // it. Skipping one finding is a far better failure than an error screen.
      continue;
    }
    if (result) found.push({ ...result, id: rule.id });
  }

  found.sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      b.weight - a.weight ||
      a.id.localeCompare(b.id),
  );

  return options.limit ? found.slice(0, options.limit) : found;
}

/* ===========================================================================
   Sentence composition
   ---------------------------------------------------------------------------
   Small helpers so rules read like prose and the output does not develop the
   telltale seams of string concatenation — "1 accounts", "a increase",
   double spaces, a stray comma before a period.
   =========================================================================== */

/** "1 account" / "4 accounts" */
export function plural(n: number, singular: string, pluralForm?: string): string {
  const word = Math.abs(n) === 1 ? singular : (pluralForm ?? `${singular}s`);
  return `${n.toLocaleString("en-US")} ${word}`;
}

/** "is" / "are", agreeing with a count. */
export function verb(n: number, singular = "is", pluralForm = "are"): string {
  return Math.abs(n) === 1 ? singular : pluralForm;
}

/** Joins a list the way a person writes one: "a, b and c". */
export function list(items: string[], conjunction = "and"): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} ${conjunction} ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} ${conjunction} ${items[items.length - 1]}`;
}

/**
 * Turns a ratio into the hedge an analyst would actually use, so the prose
 * does not claim more precision than a share of a small book supports.
 */
export function qualifier(share: number): string {
  if (share >= 0.995) return "all";
  if (share >= 0.85) return "almost all";
  if (share >= 0.66) return "most";
  if (share >= 0.45) return "nearly half";
  if (share >= 0.25) return "a quarter";
  if (share >= 0.1) return "a tenth";
  return "a small share";
}

/** Collapses the whitespace and punctuation seams left by template assembly. */
export function sentence(...parts: (string | false | null | undefined)[]): string {
  return parts
    .filter((p): p is string => typeof p === "string" && p.length > 0)
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/([.,;:!?]){2,}/g, "$1")
    .trim();
}

/* ===========================================================================
   Method disclosure
   =========================================================================== */

/**
 * Produces the text behind the "How these are generated" disclosure. Built
 * from the rule registry itself, so it cannot drift out of date when a rule is
 * added or removed.
 */
export function describeMethod<TInput>(rules: Rule<TInput>[]): {
  summary: string;
  checks: { id: string; describes: string }[];
} {
  return {
    summary: sentence(
      `These findings come from ${plural(rules.length, "deterministic check")}`,
      "run against the current data — not from a language model.",
      "Each one is a pure function, so the same data always produces the same",
      "sentences, and every figure quoted below is computed from the data",
      "rather than written by hand.",
    ),
    checks: [...rules]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((r) => ({ id: r.id, describes: r.describes })),
  };
}
