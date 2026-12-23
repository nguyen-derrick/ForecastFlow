import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { AppFooter } from "@/components/shell";
import { SiteHeader } from "@/components/site-header";
import { ForecastProvider } from "@/lib/store";

const TITLE = "ForecastFlow: Predicts the Year Ahead in Revenue | Derrick Nguyen";
const DESCRIPTION =
  "Revenue forecasting tool that predicts the year ahead and tests itself on months it hasn't seen, with sliders for growth and marketing spend.";

export const metadata: Metadata = {
  metadataBase: new URL("https://v0-forecastflow.vercel.app"),
  title: TITLE,
  description: DESCRIPTION,
  authors: [{ name: "Derrick Nguyen" }],
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    siteName: "ForecastFlow",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#faf9f7" };

/** Runs before first paint, so a saved dark theme never flashes light. */
const THEME_SCRIPT = `try{document.documentElement.classList.toggle("dark",localStorage.getItem("theme")==="dark")}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={GeistSans.variable}>
      <body>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <a href="#main" className="ff-skip">Skip to Content</a>
        <ForecastProvider>
          <SiteHeader />
          <main id="main" className="s-wrap">{children}</main>
          <AppFooter
            note="Runs in your browser. Files you load are never uploaded."
            code="https://github.com/nguyen-derrick/ForecastFlow"
          />
        </ForecastProvider>
        <Analytics />
      </body>
    </html>
  );
}
