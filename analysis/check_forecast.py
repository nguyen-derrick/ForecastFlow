"""Rebuild ForecastFlow's accuracy test in Python, without the app's code.

Hides recent months, forecasts them from earlier sales only, and measures the
average miss. The app does the same in TypeScript. This script checks three of
its four methods, using scikit-learn for the linear regression.

    pip install -r analysis/requirements.txt
    python analysis/check_forecast.py
"""

import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression

HERE = Path(__file__).parent
MONTHS_AHEAD = 3
YEAR = 12

# Average miss shown in the app, in percent.
APP = {
    "sample-36-month.csv": {"Linear regression": 4.9, "Same as last month": 8.4, "Same month last year": 22.3},
    "sample-12-month.csv": {"Linear regression": 13.6, "Same as last month": 10.1},
}


def average_miss(sales: np.ndarray) -> tuple[pd.Series, int]:
    """Average miss per method, over every hidden month up to three ahead."""
    first = 2 * YEAR if len(sales) >= 2 * YEAR else 4
    rows = []
    for known in range(first, len(sales)):
        months = np.arange(known).reshape(-1, 1)
        line = LinearRegression().fit(months, sales[:known])
        for month in range(known, min(known + MONTHS_AHEAD, len(sales))):
            guess = {
                "Linear regression": max(0, line.predict([[month]])[0]),
                "Same as last month": sales[known - 1],
            }
            if first >= YEAR:
                guess["Same month last year"] = sales[month - YEAR]
            rows.append({name: abs(g / sales[month] - 1) * 100 for name, g in guess.items()})
    return pd.DataFrame(rows).mean(), len(rows)


def main() -> int:
    matches = True
    for file, shown in APP.items():
        sales = pd.read_csv(HERE / file)["revenue"].to_numpy(dtype=float)
        miss, forecasts = average_miss(sales)
        table = pd.DataFrame({"Python": miss.round(1), "App": pd.Series(shown)})
        table["Match"] = (table["Python"] - table["App"]).abs() < 0.05
        matches &= bool(table["Match"].all())
        print(f"\n{file}: {len(sales)} months, {forecasts} forecasts\n{table.to_string()}")
    print("\nEvery number matches." if matches else "\nSome numbers differ.")
    return 0 if matches else 1


if __name__ == "__main__":
    sys.exit(main())
