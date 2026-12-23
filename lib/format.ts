/** $2.1M, $185k, $9.4k or $920, where space is tight. `digits` applies to millions. */
export function compactCurrency(n: number, digits = 1): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  // Each cut-off sits where rounding would tip into the next unit, so
  // $999,600 reads $1.0M rather than $1000k.
  if (abs >= 999_950_000) return `${sign}$${(abs / 1e9).toFixed(digits)}B`;
  if (abs >= 999_500) return `${sign}$${(abs / 1e6).toFixed(digits)}M`;
  if (abs >= 9_950) return `${sign}$${Math.round(abs / 1000)}k`;
  if (abs >= 999.5) return `${sign}$${(abs / 1000).toFixed(1)}k`;
  return `${sign}$${Math.round(abs)}`;
}

/** $184,600, where the exact figure matters. */
export function fullCurrency(n: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

export function percent(n: number, digits = 1): string {
  return `${n < 0 ? "-" : ""}${Math.abs(n).toFixed(digits)}%`;
}

/** Always carries its sign, for changes. Rounds to zero without one. */
export function signedPercent(n: number, digits = 1): string {
  const size = Math.abs(n).toFixed(digits);
  if (Number(size) === 0) return `${size}%`;
  return `${n > 0 ? "+" : "−"}${size}%`;
}
