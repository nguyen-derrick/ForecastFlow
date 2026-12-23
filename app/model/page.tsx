import type { Metadata } from "next";
import { Intro } from "@/components/shell";
import { TestingView } from "@/components/testing-view";

const title = "ForecastFlow: How the Forecast Is Tested | Derrick Nguyen";
const description =
  "How ForecastFlow hides past months, forecasts them, and compares its misses with linear regression and two simple guesses.";

export const metadata: Metadata = { title, description, openGraph: { title, description } };

export default function TestingPage() {
  return (
    <>
      <Intro title="How the Forecast Is Tested">
        Months are hidden, forecast from earlier sales only, then compared with
        what really happened. Linear regression and two simple guesses take the
        same test.
      </Intro>
      <TestingView />
    </>
  );
}
