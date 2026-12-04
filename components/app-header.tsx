"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "./theme-toggle";
import { useForecast } from "@/lib/store";
import { DATASETS } from "@/lib/forecast/generate";
import { Tag } from "@/components/ds";

const LINKS = [
  { href: "/", label: "Forecast" },
  { href: "/model", label: "Model" },
  { href: "/data", label: "Data" },
];

export function AppHeader() {
  const pathname = usePathname();
  const { source, observations } = useForecast();

  const sourceLabel =
    source.kind === "dataset"
      ? `${DATASETS[source.key].label} · synthetic`
      : source.label;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-plane/85 backdrop-blur">
      <div className="mx-auto flex w-full max-w-[1180px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 md:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" className="group flex items-baseline gap-1.5">
            <span className="text-md font-semibold tracking-[-0.02em] text-ink-1">
              Forecast<span className="text-accent-ink">Flow</span>
            </span>
          </Link>
          <Tag>
            {sourceLabel} · {observations.length} periods
          </Tag>
        </div>

        <div className="flex items-center gap-1.5">
          <nav aria-label="Sections" className="flex items-center gap-0.5">
            {LINKS.map((link) => {
              const active = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-surface-1 text-ink-1 shadow-e1"
                      : "text-ink-2 hover:bg-surface-1 hover:text-ink-1"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
