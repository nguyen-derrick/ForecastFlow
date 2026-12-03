/**
 * Lens Design System — StatTile and HeroFigure
 *
 * A stat tile is the right form when the data's job is a single headline
 * number, not a comparison. Reaching for a chart to show one value is the most
 * common way a dashboard wastes its best space.
 *
 * Large numbers keep PROPORTIONAL figures — tabular figures are for columns
 * that must align vertically, and a tile is not a column.
 */

import type React from "react";
import { DeltaChip, type Tone } from "./badge";

/** Inline sparkline. No chart library: it is one path, and this keeps the
 *  design system dependency-free so both apps can share it verbatim. */
export function Sparkline({
  values,
  width = 72,
  height = 24,
  color = "var(--accent)",
  label,
}: {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
  /** Required: a sparkline with no text equivalent is decoration. */
  label: string;
}) {
  if (values.length < 2) return null;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pad = 2;
  const stepX = (width - pad * 2) / (values.length - 1);

  const points = values.map((val, i) => {
    const x = pad + i * stepX;
    const y = pad + (height - pad * 2) * (1 - (val - min) / span);
    return [x, y] as const;
  });

  const d = points
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
  const [lastX, lastY] = points[points.length - 1];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      className="viz-mark overflow-visible"
    >
      <path d={d} fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" />
      {/* 2px surface ring keeps the end point legible where it crosses the line */}
      <circle cx={lastX} cy={lastY} r={2.5} fill={color} stroke="var(--surface-1)" strokeWidth={2} />
    </svg>
  );
}

export type StatTileProps = {
  label: string;
  value: string;
  /** One short line of context. The number alone rarely means anything. */
  sub?: React.ReactNode;
  delta?: { value: number; format: (n: number) => string; goodDirection?: "up" | "down" | "none" };
  /** Tints the VALUE only, and only when the number itself carries a state. */
  tone?: Tone;
  spark?: { values: number[]; label: string; color?: string };
  className?: string;
};

const VALUE_TONE: Record<Tone, string> = {
  good: "text-good-ink",
  warning: "text-warning-ink",
  serious: "text-serious-ink",
  critical: "text-critical-ink",
  neutral: "text-ink-1",
};

export function StatTile({
  label,
  value,
  sub,
  delta,
  tone = "neutral",
  spark,
  className = "",
}: StatTileProps) {
  return (
    <div
      className={`rounded-lg border border-line bg-surface-1 p-4 shadow-e1 ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-ink-2">{label}</span>
        {spark ? (
          <Sparkline values={spark.values} label={spark.label} color={spark.color} />
        ) : null}
      </div>

      <div className="mt-2 flex items-baseline gap-2">
        <span
          className={`text-2xl font-semibold leading-tight tracking-[-0.02em] ${VALUE_TONE[tone]}`}
        >
          {value}
        </span>
        {delta ? (
          <DeltaChip
            value={delta.value}
            format={delta.format}
            goodDirection={delta.goodDirection}
          />
        ) : null}
      </div>

      {sub ? <p className="mt-1.5 text-xs leading-snug text-ink-2">{sub}</p> : null}
    </div>
  );
}

/** The single most important number on a page, sized to say so. */
export function HeroFigure({
  label,
  value,
  sub,
  tone = "neutral",
  delta,
}: StatTileProps) {
  return (
    <div>
      <div className="text-xs font-medium uppercase tracking-[0.08em] text-ink-2">
        {label}
      </div>
      <div className="mt-2 flex items-baseline gap-3">
        <span
          className={`text-3xl font-semibold leading-none tracking-[-0.03em] ${VALUE_TONE[tone]}`}
        >
          {value}
        </span>
        {delta ? (
          <DeltaChip
            value={delta.value}
            format={delta.format}
            goodDirection={delta.goodDirection}
          />
        ) : null}
      </div>
      {sub ? <p className="mt-2 max-w-prose text-sm text-ink-2">{sub}</p> : null}
    </div>
  );
}
