"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconLogo } from "./icons";
import { AppHeader } from "./shell";
import { ThemeToggle } from "./theme-toggle";

const LINKS = [
  { href: "/", label: "Forecast" },
  { href: "/model", label: "How It Is Tested" },
  { href: "/data", label: "Your Data" },
];

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <AppHeader
      name="ForecastFlow"
      home={<Link href="/">ForecastFlow</Link>}
      icon={<IconLogo />}
      theme={<ThemeToggle />}
    >
      <nav className="s-nav" aria-label="Pages">
        {LINKS.map(({ href, label }) => (
          <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
    </AppHeader>
  );
}
