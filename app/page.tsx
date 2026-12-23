import Link from "next/link";
import { ForecastView } from "@/components/forecast-view";
import { IconUpload } from "@/components/icons";
import { AboutTool, Intro } from "@/components/shell";

export default function HomePage() {
  return (
    <>
      <Intro
        title="Forecast the Next Year of Revenue"
        actions={
          <Link href="/data" className="s-btn s-btn-main">
            <IconUpload /> Use Your Own Data
          </Link>
        }
      >
        A planning tool that predicts monthly revenue from past sales, then tests
        itself on months it hasn&rsquo;t seen. Sliders for growth and marketing
        spend update the total live.
      </Intro>
      <ForecastView />
      <AboutTool
        steps={[
          ["Learn From Past Sales", "It finds the long-term trend and, with two years of data, the months that run high or low each year."],
          ["Calculate the Year Ahead", "It carries both forward, month by month. No LLM is used. Every number is calculated, so the same sales always give the same answer."],
          ["Test on Hidden Months", "It hides recent months, forecasts them, and compares its misses with linear regression and two simple guesses."],
          ["Plan Scenarios", "The sliders adjust growth and marketing spend. Past misses set the likely range."],
        ]}
        skills={[
          ["Hard Skills", ["Revenue Forecasting", "FP&A", "Scenario Planning", "Marketing Budget", "Time Series", "Linear Regression", "Data Visualization", "UX Design"]],
          ["Soft Skills", ["Analytical Thinking", "Clear Communication", "Problem Solving", "Attention to Detail"]],
          ["Software and Libraries", ["Python", "pandas", "scikit-learn", "Next.js", "React", "TypeScript", "Tailwind CSS", "Recharts", "Vitest", "Claude Opus", "Claude Code", "Vercel"]],
        ]}
      />
    </>
  );
}
