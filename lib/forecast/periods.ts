/** ISO year-month ("2026-03") arithmetic and formatting. */

const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export function parsePeriod(period: string): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(period.trim());
  if (!match) {
    throw new Error(`Period must be YYYY-MM; got "${period}".`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new Error(`Month out of range in "${period}".`);
  }
  return { year, month };
}

export function addMonths(period: string, delta: number): string {
  const { year, month } = parsePeriod(period);
  // Work in months-since-year-0 so negative deltas wrap correctly; a naive
  // `month + delta` with a modulo gives the wrong year for negatives.
  const total = year * 12 + (month - 1) + delta;
  const y = Math.floor(total / 12);
  const m = total - y * 12 + 1;
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`;
}

/** "Mar 2026" */
export function formatPeriod(period: string): string {
  const { year, month } = parsePeriod(period);
  return `${MONTH_SHORT[month - 1]} ${year}`;
}

/** "Mar" — for dense axes where the year is in the title. */
export function formatMonthShort(period: string): string {
  return MONTH_SHORT[parsePeriod(period).month - 1];
}

/** 1-4 */
export function quarterOf(period: string): number {
  return Math.floor((parsePeriod(period).month - 1) / 3) + 1;
}

/** "Q1 2026" */
export function formatQuarter(period: string): string {
  return `Q${quarterOf(period)} ${parsePeriod(period).year}`;
}

export function yearOf(period: string): number {
  return parsePeriod(period).year;
}

/** Chronological comparator for sorting observations. */
export function comparePeriods(a: string, b: string): number {
  return a.localeCompare(b);
}
