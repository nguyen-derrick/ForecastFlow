/**
 * Lens Design System — Panel
 *
 * The one card surface in the system. Every block of content sits in one of
 * these, so spacing and elevation never have to be re-decided per screen.
 */

import type React from "react";

type PanelProps = {
  children: React.ReactNode;
  className?: string;
  /** Removes inner padding, for panels that hold a full-bleed table. */
  flush?: boolean;
  as?: "section" | "div" | "article" | "aside";
};

export function Panel({
  children,
  className = "",
  flush = false,
  as: Tag = "section",
}: PanelProps) {
  return (
    <Tag
      className={`rounded-lg border border-line bg-surface-1 shadow-e1 ${
        flush ? "" : "p-5"
      } ${className}`}
    >
      {children}
    </Tag>
  );
}

type PanelHeaderProps = {
  title: React.ReactNode;
  /** One line. If it needs two, it belongs in the body. */
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  /** Heading level — pick the one that fits the page outline, not the size. */
  level?: 1 | 2 | 3 | 4;
  className?: string;
  id?: string;
};

export function PanelHeader({
  title,
  subtitle,
  actions,
  level = 3,
  className = "",
  id,
}: PanelHeaderProps) {
  const Heading = `h${level}` as "h1" | "h2" | "h3" | "h4";
  return (
    <div className={`flex items-start justify-between gap-4 ${className}`}>
      <div className="min-w-0">
        <Heading
          id={id}
          className="text-md font-semibold leading-snug tracking-[-0.01em] text-ink-1"
        >
          {title}
        </Heading>
        {subtitle ? (
          <p className="mt-1 text-xs leading-snug text-ink-2">{subtitle}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** A hairline divider that matches panel padding. */
export function PanelDivider({ className = "" }: { className?: string }) {
  return <div className={`h-px bg-line ${className}`} role="presentation" />;
}
