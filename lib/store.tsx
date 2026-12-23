"use client";

/**
 * ForecastFlow state.
 *
 * Everything lives in the browser: the dataset, the scenario and the horizon
 * persist to localStorage and nothing is sent anywhere. The forecast itself is
 * recomputed rather than stored, so it can never disagree with the data on
 * screen. Fitting and backtesting depend only on the data, so moving a slider
 * reuses them and only the projection is worked out again.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type React from "react";
import { compareMethods, type Comparison } from "@/lib/forecast/compare";
import { analyze, buildForecast, type ForecastOutput } from "@/lib/forecast/forecast";
import { DATASETS, type DatasetKey } from "@/lib/forecast/generate";
import { NEUTRAL_SCENARIO, type Observation, type Scenario } from "@/lib/forecast/types";
import { summarize, type ForecastSummary } from "@/lib/forecast/summary";

const STORAGE_KEY = "forecastflow.state.v1";

export type DataSource =
  | { kind: "dataset"; key: DatasetKey }
  | { kind: "csv"; label: string }
  | { kind: "manual"; label: string };

interface Persisted {
  observations: Observation[];
  scenario: Scenario;
  horizon: number;
  source: DataSource;
}

interface StoreValue extends Persisted {
  output: ForecastOutput | null;
  summary: ForecastSummary | null;
  /** How each method did on the hidden months. Null when untestable. */
  comparison: Comparison | null;
  /** Set when the engine refused the current data. */
  error: string | null;
  setScenario: (patch: Partial<Scenario>) => void;
  setHorizon: (h: number) => void;
  loadDataset: (key: DatasetKey) => void;
  loadObservations: (observations: Observation[], source: DataSource) => void;
  resetScenario: () => void;
}

const StoreContext = createContext<StoreValue | null>(null);

const DEFAULT_SOURCE: DataSource = { kind: "dataset", key: "36-month" };
const DEFAULT_HORIZON = 12;

/** Forecast lengths on offer, in months. */
export const HORIZONS = [3, 6, 12, 24] as const;

const nearestHorizon = (months: number) =>
  HORIZONS.reduce((best, h) =>
    Math.abs(h - months) < Math.abs(best - months) ? h : best,
  );

function readSource(source: Persisted["source"] | undefined): DataSource {
  if (source?.kind === "dataset") {
    return source.key in DATASETS ? source : DEFAULT_SOURCE;
  }
  return source && typeof source.label === "string" ? source : DEFAULT_SOURCE;
}

function readScenario(stored: Partial<Scenario> | undefined): Scenario {
  const scenario = { ...NEUTRAL_SCENARIO };
  for (const key of Object.keys(scenario) as (keyof Scenario)[]) {
    const value = stored?.[key];
    if (typeof value === "number" && Number.isFinite(value)) scenario[key] = value;
  }
  return scenario;
}

function initialState(): Persisted {
  return {
    observations: DATASETS["36-month"].build(),
    scenario: NEUTRAL_SCENARIO,
    horizon: DEFAULT_HORIZON,
    source: DEFAULT_SOURCE,
  };
}

/** Narrow, defensive read — a stale or hand-edited key must not break boot. */
function readStored(): Persisted | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Persisted>;

    if (
      !Array.isArray(parsed.observations) ||
      parsed.observations.length < 4 ||
      !parsed.observations.every(
        (o) =>
          o &&
          typeof o.period === "string" &&
          /^\d{4}-\d{2}$/.test(o.period) &&
          typeof o.revenue === "number" &&
          Number.isFinite(o.revenue),
      )
    ) {
      return null;
    }

    return {
      observations: parsed.observations,
      scenario: readScenario(parsed.scenario),
      horizon:
        typeof parsed.horizon === "number" && Number.isFinite(parsed.horizon)
          ? nearestHorizon(parsed.horizon)
          : DEFAULT_HORIZON,
      source: readSource(parsed.source),
    };
  } catch {
    return null;
  }
}

export function ForecastProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Persisted>(initialState);
  const [loaded, setLoaded] = useState(false);

  // Hydrate after mount so the server and first client render agree.
  useEffect(() => {
    const stored = readStored();
    if (stored) setState(stored);
    setLoaded(true);
  }, []);

  useEffect(() => {
    // Saving before the read above would replace saved work with the sample.
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // A full or disabled localStorage is not worth failing a render over.
    }
  }, [state, loaded]);

  const { analysis, error } = useMemo(() => {
    try {
      return { analysis: analyze(state.observations), error: null };
    } catch (e) {
      return {
        analysis: null,
        error: e instanceof Error ? e.message : "This data could not be forecast.",
      };
    }
  }, [state.observations]);

  const comparison = useMemo(
    () => (analysis ? compareMethods(analysis.accuracy) : null),
    [analysis],
  );

  const output = useMemo(
    () =>
      analysis &&
      buildForecast(analysis, { horizon: state.horizon, scenario: state.scenario }),
    [analysis, state.horizon, state.scenario],
  );

  const summary = useMemo(() => output && summarize(output), [output]);

  const setScenario = useCallback((patch: Partial<Scenario>) => {
    setState((s) => ({ ...s, scenario: { ...s.scenario, ...patch } }));
  }, []);

  const setHorizon = useCallback((horizon: number) => {
    setState((s) => ({ ...s, horizon }));
  }, []);

  const loadDataset = useCallback((key: DatasetKey) => {
    setState((s) => ({
      ...s,
      observations: DATASETS[key].build(),
      source: { kind: "dataset", key },
    }));
  }, []);

  const loadObservations = useCallback(
    (observations: Observation[], source: DataSource) => {
      setState((s) => ({ ...s, observations, source }));
    },
    [],
  );

  const resetScenario = useCallback(() => {
    setState((s) => ({ ...s, scenario: NEUTRAL_SCENARIO }));
  }, []);

  const value = useMemo<StoreValue>(
    () => ({
      ...state,
      output,
      summary,
      comparison,
      error,
      setScenario,
      setHorizon,
      loadDataset,
      loadObservations,
      resetScenario,
    }),
    [
      state,
      output,
      summary,
      comparison,
      error,
      setScenario,
      setHorizon,
      loadDataset,
      loadObservations,
      resetScenario,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useForecast(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error("useForecast must be used inside <ForecastProvider>.");
  }
  return ctx;
}
