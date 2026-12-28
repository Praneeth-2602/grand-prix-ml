export interface Driver {
  id: string;
  name: string;
  team: string;
  color: string;
}

export interface CarPosition {
  driverId: string;
  position: number;
  gap: number;
  compound: string;
  tyreAge: number;
}

export interface RaceEvent {
  lap: number;
  type: 'pit' | 'safety-car' | 'virtual-safety-car' | 'undercut-opportunity' | 'incident';
  driverId?: string;
  message: string;
}

export interface TyrePrediction {
  compound: string;
  ages: number[];
  production: number[];
  shadow: number[];
}

export interface UndercutProbability {
  lap: number;
  chaserId: string;
  targetId: string;
  probability: number;
}

export interface LapEntry {
  lap: number;
  timestamp: number;
  drivers: Record<string, CarPosition>;
}

export interface RaceData {
  sessionKey: number;
  raceName: string;
  circuit: string;
  drivers: Driver[];
  laps: LapEntry[];
  events: RaceEvent[];
  tyrePredictions: TyrePrediction[];
  undercutProbabilities: UndercutProbability[];
}

export interface LapSnapshot {
  lap: number;
  timestamp: number;
  cars: CarPosition[];
}

/**
 * PlaybackController drives a single source of truth (fixture data by default,
 * backed by engine APIs when running). It is intentionally free of timers and
 * animation frames so it is deterministic and easy to test under jsdom.
 */
export class PlaybackController {
  private data: RaceData;
  private _currentLap: number;
  private _isPlaying: boolean;
  private _speed: number;
  private listeners: Set<(lap: number) => void> = new Set();

  constructor(data: RaceData) {
    this.data = data;
    this._currentLap = 1;
    this._isPlaying = false;
    this._speed = 1;
  }

  get currentLap(): number {
    return this._currentLap;
  }

  get isPlaying(): boolean {
    return this._isPlaying;
  }

  get speed(): number {
    return this._speed;
  }

  /** Car positions at the current lap, sorted by position. */
  get cars(): CarPosition[] {
    const snapshot = this.data.laps.find((l) => l.lap === this._currentLap);
    if (!snapshot) return [];
    return Object.entries(snapshot.drivers)
      .map(([driverId, d]) => ({
        driverId,
        position: d.position,
        gap: d.gap,
        compound: d.compound,
        tyreAge: d.tyreAge,
      }))
      .sort((a, b) => a.position - b.position);
  }

  /** Race events occurring exactly at the current lap. */
  get events(): RaceEvent[] {
    return this.data.events.filter((e) => e.lap === this._currentLap);
  }

  play(): void {
    this._isPlaying = true;
  }

  pause(): void {
    this._isPlaying = false;
  }

  /** Jump to a lap (clamped to valid range) and notify lap listeners. */
  seek(lap: number): void {
    const clamped = Math.max(1, Math.min(lap, this.data.laps.length));
    if (clamped !== this._currentLap) {
      this._currentLap = clamped;
      this.listeners.forEach((h) => h(clamped));
    }
  }

  setSpeed(speed: number): void {
    this._speed = speed;
  }

  on(event: 'lap', handler: (lap: number) => void): void {
    this.listeners.add(handler);
  }

  off(event: 'lap', handler: (lap: number) => void): void {
    this.listeners.delete(handler);
  }

  /** Advance by `steps` laps (default 1), clamping at the last lap. */
  advance(steps = 1): void {
    this.seek(this._currentLap + steps);
  }

  snapshot(): LapSnapshot {
    const lapData = this.data.laps.find((l) => l.lap === this._currentLap);
    if (!lapData) {
      return { lap: this._currentLap, timestamp: 0, cars: [] };
    }
    return {
      lap: lapData.lap,
      timestamp: lapData.timestamp,
      cars: this.cars,
    };
  }
}
