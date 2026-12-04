import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { ForecastProvider } from "@/lib/store";
import { AppHeader } from "@/components/app-header";

export const metadata: Metadata = {
  title: "ForecastFlow — revenue forecasting with honest error bars",
  description:
    "Holt-Winters revenue forecasting with rolling-origin backtesting, naive baselines and MASE, prediction intervals built from measured error, and scenario modeling that keeps assumptions separate from the model.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7f9" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0b0e" },
  ],
};

/**
 * Applied before first paint so a dark-mode reader never sees a white flash.
 * Inline because a deferred script would run after the first frame.
 */
const THEME_SCRIPT = `try{var t=localStorage.getItem("theme");var d=t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",d)}catch(e){}`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable}`}
    >
      <body className="min-h-dvh font-sans antialiased">
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface-1 focus:px-3 focus:py-2 focus:text-sm focus:shadow-e3"
        >
          Skip to content
        </a>
        <ForecastProvider>
          <AppHeader />
          <main id="main" className="mx-auto w-full max-w-[1180px] px-4 pb-20 pt-7 md:px-8">
            {children}
          </main>
          <SiteFooter />
        </ForecastProvider>
        <Analytics />
      </body>
    </html>
  );
}

function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-3 px-4 py-6 text-xs text-ink-2 sm:flex-row sm:items-center sm:justify-between md:px-8">
        <p>
          Every number on this site is computed in your browser from the loaded
          data. No forecast values are hardcoded.
        </p>
        <div className="flex items-center gap-3">
          <span>Derrick Nguyen</span>
          <span aria-hidden="true" className="text-ink-3">
            ·
          </span>
          <a
            href="https://github.com/nguyen-derrick/ForecastFlow"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent-ink hover:underline"
          >
            Source
          </a>
          <a
            href="https://www.linkedin.com/in/nguyen-derrick/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent-ink hover:underline"
          >
            LinkedIn
          </a>
        </div>
      </div>
    </footer>
  );
}
