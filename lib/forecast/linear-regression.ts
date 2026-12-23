/**
 * Straight-line trend, fitted by ordinary least squares.
 *
 * The line is y = intercept + slope * t, with t = 0 at the first month. It is
 * the simplest reasonable forecast of a growing business, which makes it the
 * comparison the seasonal model has to justify itself against.
 */

export interface TrendLine {
  /** Fitted value at the first observation. */
  intercept: number;
  /** Change per month. */
  slope: number;
}

export function fitLine(y: number[]): TrendLine {
  const n = y.length;
  if (n < 2) {
    throw new Error(`Need at least 2 observations to fit a line; got ${n}.`);
  }

  const meanT = (n - 1) / 2;
  const meanY = y.reduce((a, b) => a + b, 0) / n;

  let covariance = 0;
  let variance = 0;
  for (let t = 0; t < n; t++) {
    covariance += (t - meanT) * (y[t] - meanY);
    variance += (t - meanT) ** 2;
  }

  const slope = covariance / variance;
  return { intercept: meanY - slope * meanT, slope };
}

/** Extends the line `h` months past a series of length `n`. */
export function projectLine(line: TrendLine, n: number, h: number): number[] {
  return Array.from(
    { length: h },
    (_, step) => line.intercept + line.slope * (n + step),
  );
}
