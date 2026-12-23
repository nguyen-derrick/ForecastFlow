"use client";

import { useId, type CSSProperties } from "react";

/** Native range input, so arrow keys and screen readers work as expected.
    The filled part runs from zero to the value, which shows direction. */
export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  format: (value: number) => string;
  hint?: string;
}) {
  const id = useId();
  const at = (v: number) => ((v - min) / (max - min)) * 100;
  const zero = at(Math.min(max, Math.max(min, 0)));
  const here = at(value);

  return (
    <div className="ff-slider">
      <div className="ff-slider-top">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>{format(value)}</output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={format(value)}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ "--from": `${Math.min(zero, here)}%`, "--to": `${Math.max(zero, here)}%` } as CSSProperties}
      />
      {hint && <p id={`${id}-hint`} className="ff-note">{hint}</p>}
    </div>
  );
}

export function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="ff-choice">
      <legend>{label}</legend>
      <div>
        {options.map((option) => (
          <label key={option.value}>
            <input
              type="radio"
              name={name}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Up or down arrow with a percentage. The arrow and the sign both carry the
    direction, so it never rests on color. */
export function Change({ value, digits = 0 }: { value: number; digits?: number }) {
  const size = Math.abs(value).toFixed(digits);
  const flat = Number(size) === 0;
  const up = value > 0;
  return (
    <span className={`s-pill ff-change ${flat ? "" : up ? "s-pill-good" : "s-pill-bad"}`}>
      {!flat && (
        <svg width="11" height="10" viewBox="0 0 11 10" aria-hidden="true">
          <path d={up ? "M5.5 .5 10.8 9.5H.2Z" : "M5.5 9.5.2.5h10.6Z"} fill="currentColor" />
        </svg>
      )}
      {flat ? "" : up ? "+" : "−"}{size}%
    </span>
  );
}
