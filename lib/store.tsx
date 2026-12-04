"use client";

/**
 * ForecastFlow state.
 *
 * Everything lives in the browser: the dataset, the scenario and the horizon
 * persist to localStorage and nothing is sent anywhere. The forecast itself is
 * recomputed with useMemo rather than stored, so there is exactly one source
 * of truth — the observations — and no way for a cached forecast to disagree
 * with the data on screen.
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
import { runForecast, type ForecastOutput } from "@/lib/forecast/forecast";
import { DATASETS, type DatasetKey } from "@/lib/forecast/generate";
import { NEUTRAL_SCENARIO, type Observation, type Scenario } from "@/lib/forecast/types";
import { FORECAST_RULES, type ForecastInsightInput } from "@/lib/insights/rules";
import { runRules } from "@/lib/insights/engine";
import type { Insight } from "@/lib/insights/engine";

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
  /** Set when the engine refused the current data. */
  error: string | null;
  insights: Insight[];
  setScenario: (patch: Partial<Scenario>) => void;
  setHorizon: (h: number) => void;
  loadDataset: (key: DatasetKey) => void;
  loadObservations: (observations: Observation[], source: DataSource) => void;
  resetScenario: () => void;
}

const StoreContext = createContext<StoreValue | null>(null);

const DEFAULT_SOURCE: DataSource = { kind: "dataset", key: "36-month" };
const DEFAULT_HORIZON = 12;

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
      scenario: { ...NEUTRAL_SCENARIO, ...(parsed.scenario ?? {}) },
      horizon:
        typeof parsed.horizon === "number" && parsed.horizon >= 1 && parsed.horizon <= 24
          ? parsed.horizon
          : DEFAULT_HORIZON,
      source: parsed.source ?? DEFAULT_SOURCE,
    };
  } catch {
    return null;
  }
}

export function ForecastProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Persisted>(initialState);

  // Hydrate after mount so the server and first client render agree.
  useEffect(() => {
    const stored = readStored();
    if (stored) setState(stored);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // A full or disabled localStorage is not worth failing a render over.
    }
  }, [state]);

  const { output, error } = useMemo(() => {
    try {
      return {
        output: runForecast(state.observations, {
          horizon: state.horizon,
          scenario: state.scenario,
        }),
        error: null,
      };
    } catch (e) {
      return {
        output: null,
        error: e instanceof Error ? e.message : "Could not fit a model to this data.",
      };
    }
  }, [state.observations, state.horizon, state.scenario]);

  const insights = useMemo(() => {
    if (!output) return [];
    const input: ForecastInsightInput = {
      observations: state.observations,
      output,
      scenario: state.scenario,
      horizon: state.horizon,
    };
    return runRules(FORECAST_RULES, input);
  }, [output, state.observations, state.scenario, state.horizon]);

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
      error,
      insights,
      setScenario,
      setHorizon,
      loadDataset,
      loadObservations,
      resetScenario,
    }),
    [
      state,
      output,
      error,
      insights,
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
