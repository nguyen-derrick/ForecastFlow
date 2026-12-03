/**
 * Lens Design System — icons
 *
 * Inline SVG on purpose. ChurnLens ships Phosphor and ForecastFlow ships
 * Lucide, so a shared component that imported either would stop being shared.
 * These are the only icons the design system itself needs; app code is free to
 * use its own library elsewhere.
 *
 * Every icon is aria-hidden: an icon in this system always sits beside a text
 * label, and never carries meaning on its own. That is what makes the status
 * colors legal for red/green color blindness.
 */

type IconProps = {
  size?: number;
  className?: string;
  strokeWidth?: number;
};

function svg(
  path: React.ReactNode,
  { size = 16, className, strokeWidth = 1.75 }: IconProps,
) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {path}
    </svg>
  );
}

export const IconGood = (p: IconProps) =>
  svg(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.5 2.5 2.5 4.5-5" />
    </>,
    p,
  );

export const IconWarning = (p: IconProps) =>
  svg(
    <>
      <path d="M12 4.5 2.8 20h18.4L12 4.5Z" />
      <path d="M12 10v4" />
      <path d="M12 17.2h.01" />
    </>,
    p,
  );

export const IconSerious = (p: IconProps) =>
  svg(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4.5" />
      <path d="M12 16h.01" />
    </>,
    p,
  );

export const IconCritical = (p: IconProps) =>
  svg(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m9 9 6 6" />
      <path d="m15 9-6 6" />
    </>,
    p,
  );

export const IconNeutral = (p: IconProps) =>
  svg(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 12h7" />
    </>,
    p,
  );

export const IconUp = (p: IconProps) =>
  svg(
    <>
      <path d="M12 19V5" />
      <path d="m5.5 11.5 6.5-6.5 6.5 6.5" />
    </>,
    p,
  );

export const IconDown = (p: IconProps) =>
  svg(
    <>
      <path d="M12 5v14" />
      <path d="m5.5 12.5 6.5 6.5 6.5-6.5" />
    </>,
    p,
  );

export const IconFlat = (p: IconProps) =>
  svg(<path d="M5 12h14" />, p);

export const IconChart = (p: IconProps) =>
  svg(
    <>
      <path d="M4 20V10" />
      <path d="M10 20V4" />
      <path d="M16 20v-7" />
      <path d="M22 20H2" />
    </>,
    p,
  );

export const IconTable = (p: IconProps) =>
  svg(
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 10h18" />
      <path d="M9 10v10" />
    </>,
    p,
  );

export const IconDownload = (p: IconProps) =>
  svg(
    <>
      <path d="M12 3v12" />
      <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
      <path d="M4 21h16" />
    </>,
    p,
  );

export const IconUpload = (p: IconProps) =>
  svg(
    <>
      <path d="M12 16V4" />
      <path d="m7.5 8.5 4.5-4.5 4.5 4.5" />
      <path d="M4 21h16" />
    </>,
    p,
  );

export const IconInfo = (p: IconProps) =>
  svg(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <path d="M12 8h.01" />
    </>,
    p,
  );

export const IconSun = (p: IconProps) =>
  svg(
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19" />
    </>,
    p,
  );

export const IconMoon = (p: IconProps) =>
  svg(<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" />, p);

export const IconReset = (p: IconProps) =>
  svg(
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </>,
    p,
  );

export const IconSpark = (p: IconProps) =>
  svg(
    <>
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
      <circle cx="12" cy="12" r="3.5" />
    </>,
    p,
  );

export const STATUS_ICON = {
  good: IconGood,
  warning: IconWarning,
  serious: IconSerious,
  critical: IconCritical,
  neutral: IconNeutral,
} as const;
