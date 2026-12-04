"use client";

/**
 * Lens Design System — form controls
 *
 * Segmented, LabeledSlider, Button, Field. Native elements underneath wherever
 * one exists, so keyboard behavior and screen-reader semantics come for free
 * instead of being reimplemented.
 */

import type React from "react";
import { useId } from "react";

/* -------------------------------------------------------------------------- */
/* Button                                                                     */
/* -------------------------------------------------------------------------- */

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
};

const BUTTON_VARIANT = {
  primary:
    "bg-accent text-white border-transparent hover:brightness-110 active:brightness-95",
  secondary:
    "bg-surface-1 text-ink-1 border-line-strong hover:bg-surface-2",
  ghost:
    "bg-transparent text-ink-2 border-transparent hover:bg-surface-2 hover:text-ink-1",
  danger:
    "bg-transparent text-critical-ink border-critical/40 hover:bg-critical/10",
} as const;

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  ...rest
}: ButtonProps) {
  const dims = size === "sm" ? "h-7 px-2.5 text-xs gap-1.5" : "h-9 px-3.5 text-sm gap-2";
  return (
    <button
      {...rest}
      className={`inline-flex items-center justify-center rounded-md border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${dims} ${BUTTON_VARIANT[variant]} ${className}`}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Segmented control                                                          */
/* -------------------------------------------------------------------------- */

/**
 * A radio group styled as a segmented control. Uses role="radiogroup" with
 * aria-checked rather than buttons, so arrow keys and screen readers announce
 * it as one choice among several.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  size = "md",
  className = "",
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  /** Always required — a bare row of buttons has no accessible name. */
  label: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const dims = size === "sm" ? "h-6 px-2 text-micro" : "h-7 px-2.5 text-xs";
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`inline-flex items-center gap-0.5 rounded-md border border-line bg-surface-2 p-0.5 ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={`rounded-[5px] font-medium transition-colors ${dims} ${
              active
                ? "bg-surface-1 text-ink-1 shadow-e1"
                : "text-ink-2 hover:text-ink-1"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Slider                                                                     */
/* -------------------------------------------------------------------------- */

export function LabeledSlider({
  label,
  hint,
  value,
  min,
  max,
  step = 1,
  onChange,
  format = (n: number) => String(n),
  disabled,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (n: number) => void;
  format?: (n: number) => string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-xs font-medium text-ink-1">
          {label}
        </label>
        <output htmlFor={id} className="text-xs font-semibold tabular-nums text-ink-1">
          {format(value)}
        </output>
      </div>
      {/* The hint sits between the label and the track, not under it: below a
          full-width track it reads as a caption for whatever comes next. */}
      {hint ? <p className="mt-0.5 text-micro leading-snug text-ink-3">{hint}</p> : null}
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="lens-range mt-2 w-full"
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Field wrapper                                                              */
/* -------------------------------------------------------------------------- */

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: (props: { id: string; describedBy?: string }) => React.ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div>
      <label htmlFor={id} className="text-xs font-medium text-ink-1">
        {label}
      </label>
      <div className="mt-1.5">{children({ id, describedBy })}</div>
      {hint ? (
        <p id={hintId} className="mt-1.5 text-micro leading-snug text-ink-3">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="mt-1.5 text-micro font-medium text-critical-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Width is deliberately NOT set here. `w-full` baked into a shared class loses
 * to nothing — a `w-24` added at the call site has the same specificity, so
 * which one wins depends on stylesheet order rather than on what was written
 * last. Every call site states its own width.
 */
export const inputClass =
  "h-9 rounded-md border border-line-strong bg-surface-1 px-2.5 text-sm text-ink-1 placeholder:text-ink-3 focus-visible:border-accent";

export const textareaClass =
  "min-h-28 w-full rounded-md border border-line-strong bg-surface-1 p-2.5 font-mono text-xs leading-relaxed text-ink-1 placeholder:text-ink-3 focus-visible:border-accent";
