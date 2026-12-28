/**
 * Thin fetch clients for the F1 backend engines (tyre, strategy, platform).
 *
 * Base URLs come from NEXT_PUBLIC_*_API_URL (baked into the browser bundle at
 * build time via the webapp Dockerfile ARG/ENV) with localhost defaults for
 * the published Docker ports. Every call is best-effort: on failure it
 * returns null so callers can fall back to fixture data.
 */

type Json = Record<string, unknown>;

async function fetchJson(url: string, init?: RequestInit): Promise<Json | null> {
  try {
    const res = await fetch(url, { cache: 'no-store', ...init });
    if (!res.ok) return null;
    return (await res.json()) as Json;
  } catch {
    return null;
  }
}

const TYRE_API_URL = process.env.NEXT_PUBLIC_TYRE_API_URL ?? 'http://localhost:8001';
const STRATEGY_API_URL = process.env.NEXT_PUBLIC_STRATEGY_API_URL ?? 'http://localhost:8002';
const PLATFORM_API_URL = process.env.NEXT_PUBLIC_PLATFORM_API_URL ?? 'http://localhost:8000';

export interface LapContext {
  circuit: string;
  year: number;
  driver: string;
  team?: string;
  track_temp?: number;
  air_temp?: number;
  humidity?: number;
  laps_remaining?: number;
  gap_ahead?: number;
  in_traffic?: boolean;
  track_status?: string;
}

export interface SimConfig {
  seed?: number;
  n_simulations?: number;
  noise_scale?: number;
  safety_car_hazard?: number;
  safety_car_model?: string;
  retirement_probability?: number;
}

export const tyreApi = {
  async health(): Promise<Json | null> {
    return fetchJson(`${TYRE_API_URL}/v1/health`);
  },

  async degradationCurve(body: {
    circuit: string;
    year: number;
    driver: string;
    team?: string;
    compound: string;
    ages: number[];
  }): Promise<Json | null> {
    return fetchJson(`${TYRE_API_URL}/v1/predict/curve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        context: { circuit: body.circuit, year: body.year, driver: body.driver, team: body.team },
        compound: body.compound,
        ages: body.ages,
      }),
    });
  },

  async predictLap(body: {
    context: LapContext;
    tyre_age: number;
    compound: string;
  }): Promise<Json | null> {
    return fetchJson(`${TYRE_API_URL}/v1/predict/lap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  },
};

export const strategyApi = {
  async health(): Promise<Json | null> {
    return fetchJson(`${STRATEGY_API_URL}/v1/health`);
  },

  async assumptions(): Promise<Json | null> {
    return fetchJson(`${STRATEGY_API_URL}/v1/assumptions`);
  },

  async undercut(body: {
    state: Json;
    chaser: string;
    target: string;
    waitLaps?: number[];
  }): Promise<Json | null> {
    return fetchJson(`${STRATEGY_API_URL}/v1/undercut`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        state: body.state,
        chaser: body.chaser,
        target: body.target,
        wait_laps: body.waitLaps ?? [18, 19, 20, 21],
        n: 1000,
        seed: 42,
        config: { seed: 42, n_simulations: 1000 },
      }),
    });
  },

  async simulate(body: {
    state: Json;
    strategy: { pit_laps: number[]; compounds: string[] };
    n?: number;
    seed?: number;
    config?: SimConfig;
    target_driver?: string | null;
  }): Promise<Json | null> {
    return fetchJson(`${STRATEGY_API_URL}/v1/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        state: body.state,
        strategy: body.strategy,
        n: body.n ?? 1000,
        seed: body.seed ?? 42,
        config: body.config ?? { seed: 42, n_simulations: 1000 },
        target_driver: body.target_driver ?? null,
      }),
    });
  },
};

export const platformApi = {
  async health(): Promise<Json | null> {
    return fetchJson(`${PLATFORM_API_URL}/v1/health`);
  },

  async models(): Promise<Json | null> {
    return fetchJson(`${PLATFORM_API_URL}/v1/models`);
  },

  async liveState(session: string): Promise<Json | null> {
    return fetchJson(`${PLATFORM_API_URL}/v1/live/${session}/state`);
  },
};
