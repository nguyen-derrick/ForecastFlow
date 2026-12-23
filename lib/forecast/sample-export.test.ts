import { expect, it } from "vitest";
import { observationsToCsv } from "./csv";
import { DATASETS } from "./generate";

// The Python check in analysis/ reads these files, so they have to stay equal
// to the sample data the app opens on.
it("keeps the Python check's data equal to the app's samples", async () => {
  for (const key of Object.keys(DATASETS) as (keyof typeof DATASETS)[]) {
    await expect(observationsToCsv(DATASETS[key].build())).toMatchFileSnapshot(
      `../../analysis/sample-${key}.csv`,
    );
  }
});
