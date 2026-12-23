# ForecastFlow

Revenue forecasting tool that predicts the year ahead and tests itself on months it hasn't seen. By [Derrick Nguyen](https://derricknguyen.vercel.app/).

**[Open the live tool](https://v0-forecastflow.vercel.app/)**

![ForecastFlow showing $2.1M for the next 12 months, up 16%, with a chart of past sales and the forecast](app/opengraph-image.png)

## What It Does

- Predicts the next 3, 6, 12 or 24 months of revenue from past monthly sales, with a likely range.
- Plans scenarios: sliders for growth and marketing spend update the total and the chart live.
- Tests itself on hidden months and compares its average miss with linear regression and two simple guesses.
- Reads your own CSV and exports the forecast. Everything runs in the browser, and files are never uploaded.

It opens on sample data made for this project: three years of monthly sales, with a one-year set to compare.

## How the Numbers Are Made

No LLM is used. Every number is calculated, so the same sales always give the same forecast.

| Step | Method | Code |
|---|---|---|
| Forecast | Holt-Winters exponential smoothing, which learns the trend and the yearly pattern. With under 24 months of data it follows the trend only. | [`holt-winters.ts`](lib/forecast/holt-winters.ts) |
| Comparison | Linear regression by least squares | [`linear-regression.ts`](lib/forecast/linear-regression.ts) |
| Test | Each round fits every method on earlier months only, then scores it up to three months ahead | [`backtest.ts`](lib/forecast/backtest.ts) |
| Likely range | A 95% interval from the size of the misses in that test | [`forecast.ts`](lib/forecast/forecast.ts) |

### Test Results

Average miss, as a share of each month's real revenue. All methods are scored on the same months.

| Method | Three-year sample (33 forecasts) | One-year sample (21 forecasts) |
|---|---|---|
| ForecastFlow's model | **4.8%** | 12.6% |
| Linear regression | 4.9% | 13.6% |
| Same as last month | 8.4% | **10.1%** |
| Same month last year | 22.3% | Not enough history |

On three years of data the model is closest, almost level with linear regression. On one year, repeating last month is closer, and the app says so.

### Checked in Python

[`check_forecast.py`](analysis/check_forecast.py) repeats the test with pandas and scikit-learn, without the app's code. It gets the same average miss for linear regression and both simple guesses. It does not cover the main model.

```bash
pip install -r analysis/requirements.txt
python analysis/check_forecast.py
```

### Limits

- The forecast only knows past sales. It cannot see a price change or a lost customer coming.
- The test reaches three months ahead. Beyond that the range widens by a standard rule, not a measurement.
- The effect of marketing spend is an assumption you set, not something learned from the data.

## Run It

```bash
npm install
npm run dev
```

```bash
npm test
npm run typecheck
npm run build
```

Your CSV needs a month column and a revenue column. Marketing spend is optional.

```
period,revenue,spend
2024-01,82000,15000
2024-02,78500,14200
```

Built with Next.js, TypeScript and Recharts, and checked in Python. The forecasting code has no other dependencies.
