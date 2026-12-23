import type { Metadata } from "next";
import { DataView } from "@/components/data-view";
import { Intro } from "@/components/shell";

const title = "ForecastFlow: Forecast Your Own Sales Data | Derrick Nguyen";
const description =
  "Load a spreadsheet of monthly revenue into ForecastFlow, or switch between two sample datasets. Files stay in the browser.";

export const metadata: Metadata = { title, description, openGraph: { title, description } };

export default function DataPage() {
  return (
    <>
      <Intro title="Use Your Own Data">
        Load a CSV of monthly revenue, or pick a sample. Files are read in your
        browser and never uploaded.
      </Intro>
      <DataView />
    </>
  );
}
