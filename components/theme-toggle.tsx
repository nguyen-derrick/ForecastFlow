"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ds";
import { IconMoon, IconSun } from "@/components/ds/icons";

/**
 * Dark mode was unreachable before this: the dark tokens existed in the
 * stylesheet but nothing ever added the class, and there was no control.
 */
export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
    setMounted(true);
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      /* ignore */
    }
  }

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={toggle}
      aria-label={`Switch to ${dark ? "light" : "dark"} mode`}
      title={`Switch to ${dark ? "light" : "dark"} mode`}
    >
      {/* Render a stable icon until mounted so SSR and client markup match. */}
      {mounted && dark ? <IconMoon size={15} /> : <IconSun size={15} />}
    </Button>
  );
}
