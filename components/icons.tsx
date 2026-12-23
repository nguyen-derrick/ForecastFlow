/** Inline icons. Each one sits beside a text label, so all are hidden from
    screen readers. */

import type { ReactNode } from "react";

function Icon({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Past sales solid, forecast dashed: the whole app in one glyph. */
export const IconLogo = () => (
  <Icon size={20}>
    <path d="M3 18 8.5 12l3.5 2.5L15.5 9" strokeWidth={2.4} />
    <path d="M15.5 9 19 6.5" strokeWidth={2.4} strokeDasharray="1.5 3.6" />
    <circle cx="20.6" cy="5.4" r="1.6" fill="currentColor" stroke="none" />
  </Icon>
);
export const IconUpload = () => (
  <Icon><path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></Icon>
);
export const IconDownload = () => (
  <Icon><path d="M12 4v12m0 0 4.5-4.5M12 16l-4.5-4.5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></Icon>
);
export const IconArrow = () => (
  <Icon><path d="M5 12h14m0 0-5.5-5.5M19 12l-5.5 5.5" /></Icon>
);
export const IconReset = () => (
  <Icon size={16}><path d="M4 9.5A8.5 8.5 0 1 1 3.5 14M4 4v5.5h5.5" /></Icon>
);
export const IconCheck = () => (
  <Icon><path d="m5 12.5 4.5 4.5L19 7.5" /></Icon>
);
export const IconAlert = () => (
  <Icon><path d="M12 4.5 2.8 20h18.4L12 4.5ZM12 10v4.5M12 17.4v.1" /></Icon>
);
export const IconSun = () => (
  <Icon><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></Icon>
);
export const IconMoon = () => (
  <Icon><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" /></Icon>
);
