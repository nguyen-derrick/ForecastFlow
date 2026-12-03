/**
 * CSV in and out.
 *
 * Parsing is forgiving about the things people's exports actually do wrong —
 * header aliases, currency symbols, thousands separators, blank rows, three
 * different date formats — and strict about the one thing that matters: a row
 * that cannot be read becomes a reported error, never a silent zero. A
 * forecast built on quietly-dropped rows is worse than one that refuses to
 * run.
 */

import { comparePeriods } from "./periods";
import type { Observation } from "./types";

const PERIOD_ALIASES = ["period", "month", "date", "ym", "year_month", "yearmonth"];
const REVENUE_ALIASES = ["revenue", "mrr", "amount", "sales", "value", "arr", "total"];
const SPEND_ALIASES = [
  "spend",
  "marketing_spend",
  "marketing",
  "cost",
  "ad_spend",
  "adspend",
  "budget",
];

const MONTH_NAMES: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
  apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

export interface ParseResult {
  observations: Observation[];
  errors: string[];
  /** Columns we recognized, so the UI can confirm what it read. */
  mapping: { period: string; revenue: string; spend: string | null };
}

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/[^a-z0-9_]/g, "");
}

function findColumn(headers: string[], aliases: string[]): number {
  for (const alias of aliases) {
    const i = headers.indexOf(alias);
    if (i !== -1) return i;
  }
  // Fall back to a containment match, so "monthly_revenue_usd" still lands.
  for (const alias of aliases) {
    const i = headers.findIndex((h) => h.includes(alias));
    if (i !== -1) return i;
  }
  return -1;
}

/** Strips currency symbols, thousands separators, percent signs and spaces. */
export function parseNumber(raw: string): number | null {
  const cleaned = raw.replace(/[$£€¥,\s%]/g, "").replace(/[()]/g, "");
  if (cleaned === "" || cleaned === "-") return null;
  const negative = /^\(.*\)$/.test(raw.trim());
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}

/** Accepts "2026-01", "2026-01-15", "Jan 2026", "January 2026", "1/2026". */
export function parsePeriodLoose(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;

  let m = /^(\d{4})[-/](\d{1,2})(?:[-/]\d{1,2})?$/.exec(s);
  if (m) {
    const month = Number(m[2]);
    if (month < 1 || month > 12) return null;
    return `${m[1]}-${String(month).padStart(2, "0")}`;
  }

  m = /^([A-Za-z]+)[\s-]+(\d{4})$/.exec(s);
  if (m) {
    const month = MONTH_NAMES[m[1].toLowerCase()];
    if (!month) return null;
    return `${m[2]}-${String(month).padStart(2, "0")}`;
  }

  m = /^(\d{1,2})[/-](\d{4})$/.exec(s);
  if (m) {
    const month = Number(m[1]);
    if (month < 1 || month > 12) return null;
    return `${m[2]}-${String(month).padStart(2, "0")}`;
  }

  return null;
}

/** Splits one CSV line, honoring double-quoted fields. */
function splitLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export function parseCsv(text: string): ParseResult {
  const errors: string[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      observations: [],
      errors: ["The file needs a header row and at least one data row."],
      mapping: { period: "", revenue: "", spend: null },
    };
  }

  const rawHeaders = splitLine(lines[0]);
  const headers = rawHeaders.map(normalizeHeader);

  const periodIdx = findColumn(headers, PERIOD_ALIASES);
  const revenueIdx = findColumn(headers, REVENUE_ALIASES);
  const spendIdx = findColumn(headers, SPEND_ALIASES);

  if (periodIdx === -1 || revenueIdx === -1) {
    const missing = [
      periodIdx === -1 && "a period column (period, month, date)",
      revenueIdx === -1 && "a revenue column (revenue, mrr, amount)",
    ].filter(Boolean);
    return {
      observations: [],
      errors: [
        `Could not find ${missing.join(" and ")}. Found: ${rawHeaders.join(", ")}.`,
      ],
      mapping: { period: "", revenue: "", spend: null },
    };
  }

  const byPeriod = new Map<string, Observation>();

  for (let i = 1; i < lines.length; i++) {
    const cells = splitLine(lines[i]);
    const rowNo = i + 1;

    const period = parsePeriodLoose(cells[periodIdx] ?? "");
    if (!period) {
      errors.push(
        `Row ${rowNo}: could not read "${cells[periodIdx] ?? ""}" as a month.`,
      );
      continue;
    }

    const revenue = parseNumber(cells[revenueIdx] ?? "");
    if (revenue === null) {
      errors.push(
        `Row ${rowNo}: could not read "${cells[revenueIdx] ?? ""}" as a number.`,
      );
      continue;
    }
    if (revenue < 0) {
      errors.push(`Row ${rowNo}: revenue is negative (${revenue}).`);
      continue;
    }

    const spend = spendIdx === -1 ? undefined : (parseNumber(cells[spendIdx] ?? "") ?? undefined);

    if (byPeriod.has(period)) {
      errors.push(`Row ${rowNo}: ${period} appears more than once; keeping the first.`);
      continue;
    }
    byPeriod.set(period, { period, revenue, ...(spend === undefined ? {} : { spend }) });
  }

  const observations = [...byPeriod.values()].sort((a, b) =>
    comparePeriods(a.period, b.period),
  );

  // A gap in the series breaks seasonality outright, so say so plainly.
  for (let i = 1; i < observations.length; i++) {
    const prev = observations[i - 1].period;
    const expectedNext = nextPeriod(prev);
    if (observations[i].period !== expectedNext) {
      errors.push(
        `Gap in the series: ${prev} is followed by ${observations[i].period}. ` +
          `Exponential smoothing assumes evenly spaced periods, so a seasonal ` +
          `fit on this series will be unreliable.`,
      );
      break;
    }
  }

  return {
    observations,
    errors,
    mapping: {
      period: rawHeaders[periodIdx],
      revenue: rawHeaders[revenueIdx],
      spend: spendIdx === -1 ? null : rawHeaders[spendIdx],
    },
  };
}

function nextPeriod(period: string): string {
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(5, 7));
  return month === 12
    ? `${year + 1}-01`
    : `${year}-${String(month + 1).padStart(2, "0")}`;
}

/* ---------------------------------------------------------------------------
   Export
   --------------------------------------------------------------------------- */

export function observationsToCsv(observations: Observation[]): string {
  const hasSpend = observations.some((o) => o.spend !== undefined);
  const header = hasSpend ? "period,revenue,spend" : "period,revenue";
  const rows = observations.map((o) =>
    hasSpend
      ? `${o.period},${Math.round(o.revenue)},${o.spend === undefined ? "" : Math.round(o.spend)}`
      : `${o.period},${Math.round(o.revenue)}`,
  );
  return [header, ...rows].join("\n");
}

/** Full forecast export: actuals, fitted, forecast and interval bounds. */
export function forecastToCsv(
  points: {
    period: string;
    actual: number | null;
    fitted: number | null;
    forecast: number | null;
    lower: number | null;
    upper: number | null;
    baseline: number | null;
  }[],
): string {
  const header =
    "period,actual,fitted,forecast,forecast_low_95,forecast_high_95,model_baseline";
  const num = (n: number | null) => (n === null ? "" : String(Math.round(n)));
  const rows = points.map((p) =>
    [
      p.period,
      num(p.actual),
      num(p.fitted),
      num(p.forecast),
      num(p.lower),
      num(p.upper),
      num(p.baseline),
    ].join(","),
  );
  return [header, ...rows].join("\n");
}

export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
