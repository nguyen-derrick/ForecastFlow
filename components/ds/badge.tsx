/**
 * Lens Design System — StatusBadge and DeltaChip
 *
 * The rule these enforce: a status is NEVER communicated by color alone. Each
 * badge renders an icon and a text label alongside the color, because raw
 * status green and red sit at deutan deltaE 4.0 — indistinguishable for
 * red/green color blindness. The text is the accessible channel; the color is
 * the fast one.
 */

import type React from "react";
import { STATUS_ICON, IconUp, IconDown, IconFlat } from "./icons";

export type Tone = "good" | "warning" | "serious" | "critical" | "neutral";

const TONE_CLASS: Record<Tone, string> = {
  good: "border-good/35 bg-good/10 text-good-ink",
  warning: "border-warning/45 bg-warning/12 text-warning-ink",
  serious: "border-serious/45 bg-serious/12 text-serious-ink",
  critical: "border-critical/35 bg-critical/10 text-critical-ink",
  neutral: "border-line-strong bg-surface-2 text-ink-2",
};

export function StatusBadge({
  tone,
  children,
  size = "md",
  className = "",
}: {
  tone: Tone;
  children: React.ReactNode;
  size?: "sm" | "md";
  className?: string;
}) {
  const Icon = STATUS_ICON[tone];
  const dims =
    size === "sm"
      ? "gap-1 px-1.5 py-0.5 text-micro"
      : "gap-1.5 px-2 py-0.5 text-xs";
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border font-medium ${dims} ${TONE_CLASS[tone]} ${className}`}
    >
      <Icon size={size === "sm" ? 11 : 13} />
      {children}
    </span>
  );
}

/**
 * A signed change. `goodDirection` says which way is good, because "up" is not
 * universally good — MRR up is good, churn up is not, forecast error up is not.
 */
export function DeltaChip({
  value,
  format,
  goodDirection = "up",
  className = "",
}: {
  value: number;
  format: (n: number) => string;
  goodDirection?: "up" | "down" | "none";
  className?: string;
}) {
  const flat = Math.abs(value) < 1e-9;
  const Icon = flat ? IconFlat : value > 0 ? IconUp : IconDown;

  let tone: "good" | "critical" | "neutral" = "neutral";
  if (!flat && goodDirection !== "none") {
    const isGood = goodDirection === "up" ? value > 0 : value < 0;
    tone = isGood ? "good" : "critical";
  }
  const color =
    tone === "good"
      ? "text-good-ink"
      : tone === "critical"
        ? "text-critical-ink"
        : "text-ink-2";

  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-medium tabular-nums ${color} ${className}`}
    >
      <Icon size={12} />
      {format(value)}
    </span>
  );
}

/**
 * A neutral, non-status label. Separate component so nobody reaches for a
 * status tone just to label something.
 */
export function Tag({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border border-line bg-surface-2 px-2 py-0.5 text-micro font-medium text-ink-2 ${className}`}
    >
      {children}
    </span>
  );
}
