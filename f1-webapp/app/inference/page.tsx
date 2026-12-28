'use client';

import { useState } from 'react';
import { BoltIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { loadFixture, isFixtureMode } from '@/lib/replay/fixtures';
import { tyreApi, strategyApi, type LapContext } from '@/lib/api';
import { Tyre3D } from '@/components/three/Tyre3D';
import { StrategySurface3D } from '@/components/three/StrategySurface3D';
import { Card, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { compoundColors } from '@/design/tokens';

const fixture = loadFixture();
const drivers = fixture.drivers.map((d) => d.id);

export default function InferenceDemo() {
  const fixtureMode = isFixtureMode();
  const [compound, setCompound] = useState<'SOFT' | 'MEDIUM' | 'HARD'>('SOFT');
  const [tyreAge, setTyreAge] = useState(10);
  const [trackTemp, setTrackTemp] = useState(32);
  const [driver, setDriver] = useState(drivers[0]);

  const [lapResult, setLapResult] = useState<{
    mean: number;
    lower: number;
    upper: number;
    model_version: string;
    source: 'live' | 'fixture';
  } | null>(null);
  const [predictingLap, setPredictingLap] = useState(false);

  const [strategyStops, setStrategyStops] = useState<{ lap: number; compound: string }[]>([
    { lap: 11, compound: 'MEDIUM' },
  ]);
  const [newStopLap, setNewStopLap] = useState('');
  const [newStopCompound, setNewStopCompound] = useState<'SOFT' | 'MEDIUM' | 'HARD'>('MEDIUM');

  const [simResult, setSimResult] = useState<{
    expected_position: number;
    podium_probability: number;
    win_probability: number;
    mean_gap_to_leader: number;
    model_version: string;
    source: 'live' | 'fixture';
  } | null>(null);
  const [simulating, setSimulating] = useState(false);

  const predictLap = async () => {
    setPredictingLap(true);
    try {
      if (!fixtureMode) {
        const d = fixture.drivers.find((x) => x.id === driver);
        const result = await tyreApi.predictLap({
          context: {
            circuit: fixture.circuit,
            year: 2024,
            driver,
            team: d?.team,
            track_temp: trackTemp,
            air_temp: Math.max(15, trackTemp - 6),
            humidity: 60,
            laps_remaining: 20,
            gap_ahead: 1.5,
            in_traffic: false,
            track_status: 'Dry',
          } as LapContext,
          tyre_age: tyreAge,
          compound,
        });
        if (result) {
          setLapResult({
            mean: Number(result.mean),
            lower: Number(result.lower),
            upper: Number(result.upper),
            model_version: String(result.model_version),
            source: 'live',
          });
          return;
        }
      }
      const base = compound === 'SOFT' ? 94.8 : compound === 'MEDIUM' ? 95.9 : 97.1;
      const slope = compound === 'SOFT' ? 0.24 : compound === 'MEDIUM' ? 0.13 : 0.08;
      const mean = base + tyreAge * slope + (trackTemp - 28) * 0.04;
      setLapResult({
        mean,
        lower: mean - 0.35,
        upper: mean + 0.35,
        model_version: 'v1.0-demo',
        source: 'fixture',
      });
    } finally {
      setPredictingLap(false);
    }
  };

  const addStop = () => {
    const lap = parseInt(newStopLap, 10);
    if (!Number.isNaN(lap) && lap >= 1 && lap <= fixture.laps.length) {
      setStrategyStops(
        [...strategyStops, { lap, compound: newStopCompound }].sort((a, b) => a.lap - b.lap)
      );
      setNewStopLap('');
    }
  };

  const removeStop = (index: number) => {
    setStrategyStops(strategyStops.filter((_, i) => i !== index));
  };

  const runSimulation = async () => {
    if (strategyStops.length === 0) return;
    setSimulating(true);
    try {
      if (!fixtureMode) {
        const state = {
          session_key: fixture.sessionKey,
          lap: 1,
          total_laps: fixture.laps.length,
          drivers,
          positions: Object.fromEntries(drivers.map((d, i) => [d, i + 1])),
          gaps: Object.fromEntries(drivers.map((d, i) => [d, i * 5])),
          compounds: Object.fromEntries(drivers.map((d) => [d, 'SOFT'])),
          tyre_age: Object.fromEntries(drivers.map((d) => [d, 1])),
          stint_start_lap: Object.fromEntries(drivers.map((d) => [d, 1])),
        };
        const result = await strategyApi.simulate({
          state,
          strategy: {
            pit_laps: strategyStops.map((s) => s.lap),
            compounds: [state.compounds[driver], ...strategyStops.map((s) => s.compound)],
          },
          n: 1000,
          seed: 42,
          target_driver: driver,
        });
        if (result) {
          const r = result as Record<string, any>;
          setSimResult({
            expected_position: Number(r.expected_position?.[driver] ?? 0),
            podium_probability: Number(r.podium_probability?.[driver] ?? 0),
            win_probability: Number(r.finishing_distribution?.[driver]?.[1] ?? 0),
            mean_gap_to_leader: 0,
            model_version: String(result.tyre_model_version ?? 'v1.0'),
            source: 'live',
          });
          return;
        }
      }
      const firstStop = strategyStops[0];
      const expPos = Math.min(5, Math.max(1, 1.4 + Math.abs(firstStop.lap - 11) * 0.14));
      setSimResult({
        expected_position: expPos,
        podium_probability: Math.max(0.15, 0.9 - (expPos - 1) * 0.18),
        win_probability: Math.max(0.05, 0.66 - (expPos - 1) * 0.19),
        mean_gap_to_leader: Math.max(0, (expPos - 1) * 3.5),
        model_version: 'v1.0-demo',
        source: 'fixture',
      });
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="f1-page-header flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <BoltIcon className="w-7 h-7 text-cyan-400" aria-hidden="true" />
            <h1 className="f1-page-title text-gradient">Live Inference Demo</h1>
          </div>
          <p className="f1-page-subtitle">
            Side-by-side 3D workbench driving <code className="font-mono text-red-400">f1-tyre-engine</code> and{' '}
            <code className="font-mono text-amber-400">f1-strategy-engine</code> simultaneously.
          </p>
        </div>
        <Badge variant={fixtureMode ? 'fixtures' : 'live'}>
          {fixtureMode ? 'Fixture mode' : 'Live mode'}
        </Badge>
      </div>

      {/* Side-by-side 3D Inference Panels */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Tyre Engine */}
        <Card className="space-y-4">
          <CardHeader title="Tyre — live lap-time inference" subtitle="POST /v1/predict/lap (:8001)" />
          <Tyre3D compound={compound} tyreAge={tyreAge} trackTemp={trackTemp} height={270} />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="f1-input-group">
              <label className="f1-input-label">Driver</label>
              <select value={driver} onChange={(e) => setDriver(e.target.value)} className="px-3 py-2 text-sm font-mono">
                {drivers.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div className="f1-input-group">
              <label className="f1-input-label">Compound</label>
              <select
                value={compound}
                onChange={(e) => setCompound(e.target.value as 'SOFT' | 'MEDIUM' | 'HARD')}
                className="px-3 py-2 text-sm font-mono"
              >
                <option value="SOFT">SOFT</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HARD">HARD</option>
              </select>
            </div>
            <div className="f1-input-group">
              <label className="f1-input-label flex justify-between">
                <span>Age</span>
                <span className="font-mono text-cyan-300">{tyreAge}L</span>
              </label>
              <input
                type="range"
                min={1}
                max={30}
                value={tyreAge}
                onChange={(e) => setTyreAge(parseInt(e.target.value, 10))}
                className="w-full accent-sky-400 mt-1"
              />
            </div>
          </div>

          <div className="f1-input-group">
            <label className="f1-input-label flex justify-between">
              <span>Track Temp</span>
              <span className="font-mono text-amber-300">{trackTemp}°C</span>
            </label>
            <input
              type="range"
              min={18}
              max={48}
              value={trackTemp}
              onChange={(e) => setTrackTemp(parseInt(e.target.value, 10))}
              className="w-full accent-amber-400"
            />
          </div>

          <button type="button" onClick={predictLap} disabled={predictingLap} className="f1-btn-primary w-full">
            {predictingLap ? 'Predicting…' : 'Predict lap'}
          </button>

          {lapResult && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
              <div className="rounded-lg bg-f1-dark/70 border border-f1-border p-2.5 text-center">
                <div className="text-[10px] text-f1-muted uppercase">Mean</div>
                <div className="text-lg font-bold font-mono">{lapResult.mean.toFixed(2)}s</div>
              </div>
              <div className="rounded-lg bg-f1-dark/70 border border-f1-border p-2.5 text-center">
                <div className="text-[10px] text-f1-muted uppercase">Lower</div>
                <div className="text-lg font-bold font-mono text-emerald-400">{lapResult.lower.toFixed(2)}s</div>
              </div>
              <div className="rounded-lg bg-f1-dark/70 border border-f1-border p-2.5 text-center">
                <div className="text-[10px] text-f1-muted uppercase">Upper</div>
                <div className="text-lg font-bold font-mono text-red-400">{lapResult.upper.toFixed(2)}s</div>
              </div>
              <div className="rounded-lg bg-f1-dark/70 border border-f1-border p-2.5 text-center">
                <div className="text-[10px] text-f1-muted uppercase">Source</div>
                <div className="text-xs font-bold font-mono text-cyan-300 mt-1">{lapResult.source}</div>
              </div>
            </div>
          )}
        </Card>

        {/* Strategy Engine */}
        <Card className="space-y-4">
          <CardHeader title="Strategy — live Monte Carlo simulation" subtitle="POST /v1/simulate (:8002)" />
          <StrategySurface3D stops={strategyStops} totalLaps={fixture.laps.length} height={270} />

          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              max={fixture.laps.length}
              placeholder="Pit lap"
              value={newStopLap}
              onChange={(e) => setNewStopLap(e.target.value)}
              className="flex-1 px-3 py-2 text-sm font-mono"
            />
            <select
              value={newStopCompound}
              onChange={(e) => setNewStopCompound(e.target.value as 'SOFT' | 'MEDIUM' | 'HARD')}
              className="px-3 py-2 text-sm font-mono"
            >
              <option value="SOFT">SOFT</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HARD">HARD</option>
            </select>
            <button type="button" onClick={addStop} className="px-4 py-2 text-xs font-semibold bg-emerald-500/20 text-emerald-300 border-emerald-500/50 hover:bg-emerald-500/30">
              Add stop
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {strategyStops.map((s, i) => (
              <span
                key={`${s.lap}-${s.compound}-${i}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-f1-dark/70 border border-f1-border text-xs font-mono"
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: compoundColors[s.compound] }} />
                L{s.lap} {s.compound}
                <button
                  type="button"
                  onClick={() => removeStop(i)}
                  className="border-0 bg-transparent p-0 text-red-400 hover:text-red-300"
                  aria-label={`Remove stop L${s.lap}`}
                >
                  <XMarkIcon className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={runSimulation}
            disabled={simulating || strategyStops.length === 0}
            className="f1-btn-racing w-full"
          >
            {simulating ? 'Simulating…' : 'Run simulation'}
          </button>

          {simResult && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
              <div className="rounded-lg bg-f1-dark/70 border border-f1-border p-2.5 text-center">
                <div className="text-[10px] text-f1-muted uppercase">Exp. Pos</div>
                <div className="text-lg font-bold font-mono">{simResult.expected_position.toFixed(1)}</div>
              </div>
              <div className="rounded-lg bg-f1-dark/70 border border-f1-border p-2.5 text-center">
                <div className="text-[10px] text-f1-muted uppercase">Podium</div>
                <div className="text-lg font-bold font-mono text-emerald-400">{(simResult.podium_probability * 100).toFixed(0)}%</div>
              </div>
              <div className="rounded-lg bg-f1-dark/70 border border-f1-border p-2.5 text-center">
                <div className="text-[10px] text-f1-muted uppercase">Win</div>
                <div className="text-lg font-bold font-mono text-cyan-300">{(simResult.win_probability * 100).toFixed(0)}%</div>
              </div>
              <div className="rounded-lg bg-f1-dark/70 border border-f1-border p-2.5 text-center">
                <div className="text-[10px] text-f1-muted uppercase">Source</div>
                <div className="text-xs font-bold font-mono text-amber-300 mt-1">{simResult.source}</div>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
