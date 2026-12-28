'use client';

import { useState, useEffect } from 'react';
import { CircleStackIcon } from '@heroicons/react/24/outline';
import { loadFixture, isFixtureMode } from '@/lib/replay/fixtures';
import { tyreApi } from '@/lib/api';
import { Tyre3D } from '@/components/three/Tyre3D';
import { DegradationChart } from '@/components/tyre/DegradationChart';
import { ModelCard } from '@/components/tyre/ModelCard';
import { ModelComparison } from '@/components/tyre/ModelComparison';
import { compoundColors } from '@/design/tokens';
import { Card, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';

const BASE_PACE: Record<'SOFT' | 'MEDIUM' | 'HARD', number> = {
  SOFT: 94.8,
  MEDIUM: 95.9,
  HARD: 97.1,
};

const DEG_SLOPE: Record<'SOFT' | 'MEDIUM' | 'HARD', number> = {
  SOFT: 0.24,
  MEDIUM: 0.13,
  HARD: 0.08,
};

export default function TyreLab() {
  const fixture = loadFixture();
  const [compound, setCompound] = useState<'SOFT' | 'MEDIUM' | 'HARD'>('SOFT');
  const [tyreAge, setTyreAge] = useState(10);
  const [trackTemp, setTrackTemp] = useState(32);
  const [driver, setDriver] = useState(fixture.drivers[0]?.id ?? 'VER');
  const [liveTyre, setLiveTyre] = useState<{
    compound: string;
    ages: number[];
    production: number[];
    model_version: string;
  } | null>(null);
  const [lapPrediction, setLapPrediction] = useState<{
    mean: number;
    lower: number;
    upper: number;
    model_version: string;
    source: 'live' | 'fixture';
  } | null>(null);
  const [predicting, setPredicting] = useState(false);

  const fixtureMode = isFixtureMode();

  useEffect(() => {
    if (fixtureMode) return;
    const d = fixture.drivers[0];
    tyreApi
      .degradationCurve({
        circuit: fixture.circuit,
        year: 2024,
        driver: d.id,
        team: d.team,
        compound,
        ages: Array.from({ length: 30 }, (_, i) => i + 1),
      })
      .then((curve) => {
        if (curve) {
          setLiveTyre({
            compound: String(curve.compound),
            ages: curve.ages as number[],
            production: curve.mean as number[],
            model_version: String(curve.model_version),
          });
        }
      });
  }, [compound, fixture.circuit, fixture.drivers, fixtureMode]);

  const predictLap = async () => {
    setPredicting(true);
    try {
      if (!fixtureMode) {
        const result = await tyreApi.predictLap({
          context: {
            circuit: fixture.circuit,
            year: 2024,
            driver,
            team: fixture.drivers.find((d) => d.id === driver)?.team,
            track_temp: trackTemp,
            air_temp: Math.max(15, trackTemp - 6),
            humidity: 60,
            laps_remaining: 20,
            gap_ahead: 1.5,
            in_traffic: false,
            track_status: 'Dry',
          },
          tyre_age: tyreAge,
          compound,
        });
        if (result) {
          setLapPrediction({
            mean: Number(result.mean),
            lower: Number(result.lower),
            upper: Number(result.upper),
            model_version: String(result.model_version),
            source: 'live',
          });
          return;
        }
      }

      // Deterministic fixture estimate so demo mode feels immediately interactive
      const cliffPenalty = tyreAge > (compound === 'SOFT' ? 15 : 22) ? (tyreAge - 15) * 0.22 : 0;
      const tempDelta = (trackTemp - 28) * 0.04;
      const mean = BASE_PACE[compound] + tyreAge * DEG_SLOPE[compound] + cliffPenalty + tempDelta;
      const spread = 0.25 + tyreAge * 0.015;
      setLapPrediction({
        mean,
        lower: mean - spread,
        upper: mean + spread,
        model_version: 'v1.0-demo',
        source: 'fixture',
      });
    } finally {
      setPredicting(false);
    }
  };

  const tyrePredictions = liveTyre
    ? [
        {
          compound: liveTyre.compound,
          ages: liveTyre.ages,
          production: liveTyre.production,
          shadow: liveTyre.production,
        },
      ]
    : fixture.tyrePredictions;
  const modelVersion = liveTyre ? liveTyre.model_version : 'v1.0';

  return (
    <div className="space-y-6">
      <div className="f1-page-header flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <CircleStackIcon className="w-7 h-7 text-red-400" aria-hidden="true" />
            <h1 className="f1-page-title text-gradient">Tyre Lab</h1>
          </div>
          <p className="f1-page-subtitle">
            Interactive 3D slick tyre wear heatmap, degradation surface, uncertainty bands, and lap-time inference.
          </p>
        </div>
        <Badge variant={fixtureMode ? 'fixtures' : 'live'}>
          {fixtureMode ? 'Fixture mode' : 'Live mode'}
        </Badge>
      </div>

      {/* 3D Tyre + Live Inference Control Deck */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-5">
          <Tyre3D compound={compound} tyreAge={tyreAge} trackTemp={trackTemp} height={360} />
        </div>

        <Card className="xl:col-span-7 flex flex-col justify-between">
          <div>
            <CardHeader
              title="Live lap-time inference"
              subtitle="Adjust compound, tyre age, and track temperature to inspect thermal wear and predicted pace"
            />

            <div className="flex flex-wrap gap-2 mb-5">
              {(['SOFT', 'MEDIUM', 'HARD'] as const).map((c) => {
                const active = compound === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCompound(c)}
                    className={`px-4 py-1.5 rounded-full text-xs font-mono font-bold transition-all ${
                      active
                        ? 'text-slate-950 border-transparent shadow-md'
                        : 'bg-f1-surface text-f1-text border border-f1-border hover:border-slate-500'
                    }`}
                    style={active ? { backgroundColor: compoundColors[c] } : undefined}
                  >
                    {c}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-5">
              <div className="f1-input-group">
                <label className="f1-input-label flex justify-between">
                  <span>Tyre age</span>
                  <span className="font-mono text-cyan-300">{tyreAge} laps</span>
                </label>
                <input
                  type="range"
                  min={1}
                  max={30}
                  value={tyreAge}
                  onChange={(e) => setTyreAge(parseInt(e.target.value, 10))}
                  className="w-full accent-sky-400"
                />
              </div>

              <div className="f1-input-group">
                <label className="f1-input-label flex justify-between">
                  <span>Track temp</span>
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

              <div className="f1-input-group">
                <label className="f1-input-label">Driver</label>
                <select
                  value={driver}
                  onChange={(e) => setDriver(e.target.value)}
                  className="px-3 py-2 text-sm"
                >
                  {fixture.drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.id} — {d.team}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={predictLap}
              disabled={predicting}
              className="f1-btn-primary w-full sm:w-auto px-6"
            >
              {predicting ? 'Predicting…' : 'Predict lap'}
            </button>
          </div>

          {lapPrediction && (
            <div className="mt-6 pt-5 border-t border-f1-border/70">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-mono uppercase text-f1-muted">Prediction output</span>
                <Badge variant={lapPrediction.source === 'live' ? 'live' : 'fixtures'}>
                  {lapPrediction.source === 'live' ? 'Tyre API' : 'Demo estimate'}
                </Badge>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg bg-f1-dark/70 border border-f1-border p-3 text-center">
                  <div className="text-[10px] text-f1-muted uppercase">Mean lap</div>
                  <div className="text-xl font-bold font-mono text-f1-text">{lapPrediction.mean.toFixed(2)}s</div>
                </div>
                <div className="rounded-lg bg-f1-dark/70 border border-f1-border p-3 text-center">
                  <div className="text-[10px] text-f1-muted uppercase">Lower bound</div>
                  <div className="text-xl font-bold font-mono text-emerald-400">{lapPrediction.lower.toFixed(2)}s</div>
                </div>
                <div className="rounded-lg bg-f1-dark/70 border border-f1-border p-3 text-center">
                  <div className="text-[10px] text-f1-muted uppercase">Upper bound</div>
                  <div className="text-xl font-bold font-mono text-red-400">{lapPrediction.upper.toFixed(2)}s</div>
                </div>
                <div className="rounded-lg bg-f1-dark/70 border border-f1-border p-3 text-center">
                  <div className="text-[10px] text-f1-muted uppercase">Model</div>
                  <div className="text-sm font-bold font-mono text-cyan-300 mt-1">{lapPrediction.model_version}</div>
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader title="Degradation curve" subtitle={`Compound: ${compound}`} />
          <DegradationChart compound={compound} tyrePredictions={tyrePredictions} />
        </Card>
        <Card>
          <CardHeader title="Model card" subtitle={`Version: ${modelVersion}`} />
          <ModelCard
            modelVersion={modelVersion}
            metrics={{ mae: 0.45, rmse: 0.62, r2: 0.94 }}
            sliceWeaknesses={['Underestimates cliff on HARD after age 18']}
            limitations={['Trained on 2024 Monaco data only']}
          />
        </Card>
      </div>

      <Card>
        <CardHeader title="Model comparison" subtitle="Production vs shadow degradation" />
        <ModelComparison tyrePredictions={tyrePredictions} />
      </Card>
    </div>
  );
}
