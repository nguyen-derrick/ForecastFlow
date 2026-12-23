"use client";

import { IconMoon, IconSun } from "./icons";

/**
 * The current theme lives in the class on <html>, set before first paint.
 * Both icons are rendered and CSS shows the right one, so there is nothing to
 * wait for and nothing to flicker.
 */
export function ThemeToggle() {
  function toggle() {
    const dark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("theme", dark ? "dark" : "light");
    } catch {
      /* Private browsing: the choice lasts for this page only. */
    }
  }

  return (
    <button type="button" className="s-theme" onClick={toggle} aria-label="Switch Between Light and Dark" title="Switch Between Light and Dark">
      <span className="ff-when-light"><IconMoon /></span>
      <span className="ff-when-dark"><IconSun /></span>
    </button>
  );
}
