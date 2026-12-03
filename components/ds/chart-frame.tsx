"use client";

/**
 * Lens Design System — ChartFrame
 *
 * Every chart in both apps is wrapped in this. It is what makes the
 * accessibility rules structural instead of a thing you remember to do:
 *
 *  - A legend is ALWAYS rendered for two or more series, so identity never
 *    rests on color alone. One series gets no legend box — the title names it.
 *  - A TABLE VIEW is always one click away, and the table is the same numbers.
 *    This is also the relief mechanism for the four light-mode hues that sit
 *    below 3:1 on white: the chart is allowed to use them because the exact
 *    values are always reachable.
 *  - Dashed and dotted series carry their stroke pattern into the legend
 *    swatch, so "forecast vs actual" survives being printed in grayscale.
 */

import { useId, useState } from "react";
import type React from "react";
import { IconChart, IconTable } from "./icons";
import { Segmented } from "./controls";

export type SeriesDef = {
  name: string;
  color: string;
  /** Matches the mark: solid line, dashed forecast, a filled band. */
  shape?: "line" | "dashed" | "dotted" | "area" | "bar";
};

export type TableView = {
  columns: string[];
  rows: (string | number)[][];
  /** Describes the table for screen readers. Defaults to the chart title. */
  caption?: string;
};

export function ChartFrame({
  title,
  subtitle,
  series = [],
  table,
  height = 280,
  actions,
  footnote,
  children,
  level = 3,
  className = "",
}: {
  title: string;
  subtitle?: string;
  series?: SeriesDef[];
  table?: TableView;
  height?: number;
  actions?: React.ReactNode;
  /** Method notes, units, caveats — the honest small print. */
  footnote?: React.ReactNode;
  children: React.ReactNode;
  level?: 2 | 3 | 4;
  className?: string;
}) {
  const [mode, setMode] = useState<"chart" | "table">("chart");
  const titleId = useId();
  const Heading = `h${level}` as "h2" | "h3" | "h4";

  return (
    <section
      className={`rounded-lg border border-line bg-surface-1 p-5 shadow-e1 ${className}`}
      aria-labelledby={titleId}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <Heading
            id={titleId}
            className="text-md font-semibold leading-snug tracking-[-0.01em] text-ink-1"
          >
            {title}
          </Heading>
          {subtitle ? (
            <p className="mt-1 text-xs leading-snug text-ink-2">{subtitle}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {actions}
          {table ? (
            <Segmented
              label={`${title}: chart or table view`}
              size="sm"
              value={mode}
              onChange={setMode}
              options={[
                { value: "chart" as const, label: "Chart" },
                { value: "table" as const, label: "Table" },
              ]}
            />
          ) : null}
        </div>
      </div>

      {/* Legend: mandatory for 2+ series, omitted for one. */}
      {series.length >= 2 ? (
        <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {series.map((s) => (
            <li key={s.name} className="flex items-center gap-1.5 text-xs text-ink-2">
              <LegendSwatch def={s} />
              {s.name}
            </li>
          ))}
        </ul>
      ) : null}

      {mode === "chart" ? (
        <div className="mt-4" style={{ height }}>
          {children}
        </div>
      ) : table ? (
        <div className="mt-4 overflow-auto" style={{ maxHeight: height }}>
          <table className="w-full border-collapse text-left text-xs">
            <caption className="sr-only">{table.caption ?? title}</caption>
            <thead className="sticky top-0 bg-surface-2">
              <tr>
                {table.columns.map((col, i) => (
                  <th
                    key={col}
                    scope="col"
                    className={`border-b border-line px-2.5 py-2 font-semibold text-ink-1 ${
                      i === 0 ? "text-left" : "text-right"
                    }`}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, r) => (
                <tr key={r} className="border-b border-line/60 last:border-0">
                  {row.map((cell, c) => (
                    <td
                      key={c}
                      className={`px-2.5 py-1.5 ${
                        c === 0
                          ? "text-left text-ink-1"
                          : "text-right tabular-nums text-ink-2"
                      }`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {footnote ? (
        <p className="mt-3 border-t border-line pt-3 text-micro leading-snug text-ink-3">
          {footnote}
        </p>
      ) : null}
    </section>
  );
}

/** The swatch carries the mark's shape, not just its hue. */
function LegendSwatch({ def }: { def: SeriesDef }) {
  const { color, shape = "line" } = def;

  if (shape === "area") {
    return (
      <span
        aria-hidden="true"
        className="inline-block h-3 w-3 rounded-[3px]"
        style={{ background: color, opacity: 0.35, border: `1px solid ${color}` }}
      />
    );
  }
  if (shape === "bar") {
    return (
      <span
        aria-hidden="true"
        className="inline-block h-3 w-3 rounded-[3px]"
        style={{ background: color }}
      />
    );
  }
  return (
    <svg width={14} height={10} aria-hidden="true" className="shrink-0">
      <line
        x1={0}
        y1={5}
        x2={14}
        y2={5}
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeDasharray={shape === "dashed" ? "4 3" : shape === "dotted" ? "1.5 2.5" : undefined}
      />
    </svg>
  );
}

/**
 * Shared tooltip body. Recharts hands over wildly different payload shapes
 * between versions, so each app maps its payload to these rows and the
 * presentation stays identical across both apps.
 */
export function TooltipCard({
  heading,
  rows,
  note,
}: {
  heading: string;
  rows: { label: string; value: string; color?: string; shape?: SeriesDef["shape"] }[];
  note?: string;
}) {
  return (
    <div className="rounded-md border border-line-strong bg-surface-1 px-3 py-2 shadow-e3">
      <div className="text-xs font-semibold text-ink-1">{heading}</div>
      <div className="mt-1.5 space-y-1">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-ink-2">
              {r.color ? (
                <LegendSwatch def={{ name: r.label, color: r.color, shape: r.shape }} />
              ) : null}
              {r.label}
            </span>
            {/* Values stay in text ink, never the series color. */}
            <span className="font-semibold tabular-nums text-ink-1">{r.value}</span>
          </div>
        ))}
      </div>
      {note ? <div className="mt-1.5 text-micro text-ink-3">{note}</div> : null}
    </div>
  );
}

/** Empty and loading states, so no chart ever renders a bare white box. */
export function ChartEmpty({ message }: { message: string }) {
  return (
    <div className="flex h-full items-center justify-center rounded-md border border-dashed border-line bg-surface-2/60 p-6 text-center">
      <p className="max-w-xs text-xs text-ink-2">{message}</p>
    </div>
  );
}

export function ChartSkeleton() {
  return (
    <div
      className="h-full w-full animate-pulse rounded-md bg-surface-2"
      role="status"
      aria-label="Loading chart"
    />
  );
}

export { IconChart, IconTable };
