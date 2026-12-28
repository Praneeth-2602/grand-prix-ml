'use client';

import { useSearchParams, useRouter } from 'next/navigation';
import { Suspense, useState, useEffect, useMemo } from 'react';
import { CpuChipIcon, XMarkIcon, ClipboardDocumentIcon } from '@heroicons/react/24/outline';
import { encodeStrategy, decodeStrategy, type Strategy } from '@/lib/replay/strategy-url';
import { loadFixture, isFixtureMode } from '@/lib/replay/fixtures';
import { strategyApi } from '@/lib/api';
import { StrategySurface3D } from '@/components/three/StrategySurface3D';
import { PositionDistributionChart } from '@/components/strategy/PositionDistributionChart';
import { UndercutOvercutPanel } from '@/components/strategy/UndercutOvercutPanel';
import { HeadToHeadBattle } from '@/components/strategy/HeadToHeadBattle';
import { PitWindowOptimizer } from '@/components/strategy/PitWindowOptimizer';
import { SafetyCarImpact } from '@/components/strategy/SafetyCarImpact';
import { RiskRewardMatrix } from '@/components/strategy/RiskRewardMatrix';
import {
  buildRiskRewardProfiles,
  computeBattleMetrics,
  computeSafetyCarScenarios,
  evaluateStrategyLocal,
  recommendOptimalStop,
} from '@/lib/strategy/analytics';
import { compoundColors } from '@/design/tokens';
import { Card, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';

const fixture = loadFixture();
const drivers = fixture.drivers.map((d) => d.id);
const undercutProbabilities = fixture.undercutProbabilities;

interface SimResult {
  expected_position: number;
  podium_probability: number;
  win_probability: number;
  mean_gap_to_leader: number;
  model_version: string;
  source: 'live' | 'fixture';
  finishing_distribution: Record<number, number> | null;
}

function StrategyLab() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const fixtureMode = isFixtureMode();
  const totalLaps = fixture.laps.length;

  const [strategy, setStrategy] = useState<Strategy>(decodeStrategy(searchParams.get('strategy') || ''));
  const [newLap, setNewLap] = useState('');
  const [newCompound, setNewCompound] = useState<'SOFT' | 'MEDIUM' | 'HARD'>('MEDIUM');
  const [comparisonStrategy, setComparisonStrategy] = useState<Strategy>({ stops: [] });
  const [comparisonInput, setComparisonInput] = useState('');
  const [chaserId, setChaserId] = useState<string>(drivers[0]);
  const [targetId, setTargetId] = useState<string>(drivers[1]);
  const [degMultiplier, setDegMultiplier] = useState(1.0);
  const [liveAssumptions, setLiveAssumptions] = useState<Record<string, unknown> | null>(null);
  const [liveUndercut, setLiveUndercut] = useState<Record<string, unknown> | null>(null);
  const [simResult, setSimResult] = useState<SimResult | null>(null);
  const [simulating, setSimulating] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (fixtureMode) return;
    const state = {
      session_key: fixture.sessionKey,
      lap: 1,
      total_laps: totalLaps,
      drivers,
      positions: Object.fromEntries(drivers.map((d, i) => [d, i + 1])),
      gaps: Object.fromEntries(drivers.map((d, i) => [d, i * 5])),
      compounds: Object.fromEntries(drivers.map((d) => [d, 'SOFT'])),
      tyre_age: Object.fromEntries(drivers.map((d) => [d, 1])),
      stint_start_lap: Object.fromEntries(drivers.map((d) => [d, 1])),
    };
    strategyApi.assumptions().then((a) => {
      if (a) setLiveAssumptions(a);
    });
    strategyApi
      .undercut({ state, chaser: chaserId, target: targetId })
      .then((u) => {
        if (u) setLiveUndercut(u);
      });
  }, [chaserId, targetId, fixtureMode, totalLaps]);

  const runSimulation = async (targetStrategy: Strategy = strategy) => {
    if (targetStrategy.stops.length === 0) {
      setSimResult(null);
      return;
    }
    setSimulating(true);
    try {
      if (!fixtureMode) {
        const state = {
          session_key: fixture.sessionKey,
          lap: 1,
          total_laps: totalLaps,
          drivers,
          positions: Object.fromEntries(drivers.map((d, i) => [d, i + 1])),
          gaps: Object.fromEntries(drivers.map((d, i) => [d, i * 5])),
          compounds: Object.fromEntries(drivers.map((d) => [d, 'SOFT'])),
          tyre_age: Object.fromEntries(drivers.map((d) => [d, 1])),
          stint_start_lap: Object.fromEntries(drivers.map((d) => [d, 1])),
        };
        const selectedDriver = drivers[0];
        const startingCompound = state.compounds[selectedDriver];
        const result = await strategyApi.simulate({
          state,
          strategy: {
            pit_laps: targetStrategy.stops.map((s) => s.lap),
            compounds: [startingCompound, ...targetStrategy.stops.map((s) => s.compound)],
          },
          n: 1000,
          seed: 42,
          target_driver: selectedDriver,
        });
        if (result) {
          const r = result as Record<string, any>;
          const finishingDist = r.finishing_distribution?.[selectedDriver] ?? null;
          setSimResult({
            expected_position: Number(r.expected_position?.[selectedDriver] ?? 0),
            podium_probability: Number(r.podium_probability?.[selectedDriver] ?? 0),
            win_probability: Number(finishingDist?.[1] ?? 0),
            finishing_distribution: finishingDist,
            mean_gap_to_leader: 0,
            model_version: String(result.tyre_model_version ?? 'v1.0'),
            source: 'live',
          });
          return;
        }
      }

      const local = evaluateStrategyLocal(targetStrategy, totalLaps);
      setSimResult({
        expected_position: local.expectedPos,
        podium_probability: local.podiumProb,
        win_probability: local.winProb,
        finishing_distribution: null,
        mean_gap_to_leader: Math.max(0, (local.expectedPos - 1) * 3.8),
        model_version: 'v1.0-demo',
        source: 'fixture',
      });
    } finally {
      setSimulating(false);
    }
  };

  const applyStrategy = (stops: { lap: number; compound: string }[]) => {
    const next: Strategy = { stops: [...stops].sort((a, b) => a.lap - b.lap) };
    setStrategy(next);
    router.replace(`?strategy=${encodeStrategy(next)}`);
    runSimulation(next);
  };

  const addStop = () => {
    const lap = parseInt(newLap, 10);
    if (!Number.isNaN(lap) && lap >= 1 && lap <= totalLaps && newCompound) {
      applyStrategy([...strategy.stops, { lap, compound: newCompound }]);
      setNewLap('');
    }
  };

  const removeStop = (index: number) => {
    applyStrategy(strategy.stops.filter((_, i) => i !== index));
  };

  const undercut = liveUndercut
    ? {
        chaserId: String(liveUndercut['chaser']),
        targetId: String(liveUndercut['target']),
        probability: Number(liveUndercut['probability_chaser_ahead']),
        lap: (liveUndercut['wait_laps'] as number[] | undefined)?.[0] ?? 0,
      }
    : undercutProbabilities.find(
        (u) => u.chaserId === chaserId && u.targetId === targetId
      );

  const localEval = useMemo(() => evaluateStrategyLocal(strategy, totalLaps), [strategy, totalLaps]);
  const distExpected = simResult ? simResult.expected_position : localEval.expectedPos;
  const distSpread = useMemo(() => {
    if (simResult?.finishing_distribution) {
      const mean = simResult.expected_position;
      let variance = 0;
      let totalProb = 0;
      for (const [pos, prob] of Object.entries(simResult.finishing_distribution)) {
        const p = Number(pos);
        variance += prob * Math.pow(p - mean, 2);
        totalProb += prob;
      }
      return Math.sqrt(variance / totalProb) || localEval.spread;
    }
    return localEval.spread;
  }, [simResult, localEval]);
  const distribution = useMemo(() => {
    if (simResult?.finishing_distribution) {
      return Object.entries(simResult.finishing_distribution)
        .map(([pos, prob]) => ({
          position: Number(pos),
          label: `P${pos}`,
          probability: prob,
        }))
        .sort((a, b) => a.position - b.position);
    }
    return localEval.distribution;
  }, [simResult, localEval]);

  const battleMetrics = useMemo(
    () => computeBattleMetrics(fixture, chaserId, targetId, undercut?.lap ?? 10),
    [chaserId, targetId, undercut?.lap]
  );

  const optimalStop = useMemo(
    () => recommendOptimalStop(degMultiplier, totalLaps),
    [degMultiplier, totalLaps]
  );

  const scScenarios = useMemo(
    () => computeSafetyCarScenarios(strategy, totalLaps),
    [strategy, totalLaps]
  );

  const riskRewardProfiles = useMemo(
    () => buildRiskRewardProfiles(totalLaps),
    [totalLaps]
  );

  const encoded = encodeStrategy(strategy);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="f1-page-header flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <CpuChipIcon className="w-6 h-6 text-f1-red" aria-hidden="true" />
            <h1 className="f1-page-title">Strategy Lab</h1>
          </div>
          <p className="f1-page-subtitle">
            Team Principal decision dashboard: finishing distributions, undercut/overcut windows, head-to-head battles, Safety Car calls, and risk-vs-reward profiles.
          </p>
        </div>
        <Badge variant={fixtureMode ? 'fixtures' : 'live'}>
          {fixtureMode ? 'Fixture mode' : 'Live mode'}
        </Badge>
      </div>

      {/* Row 1: 3D Pit Window Surface + Pit Stop Builder */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-7">
          <StrategySurface3D stops={strategy.stops} totalLaps={totalLaps} height={360} />
        </div>

        <Card className="xl:col-span-5 flex flex-col justify-between">
          <div>
            <CardHeader title="Pit stops" subtitle="Add stops to plot them onto the 3D landscape" />
            <div className="flex gap-2 mb-4">
              <input
                type="number"
                min={1}
                max={totalLaps}
                placeholder={`Lap (1–${totalLaps})`}
                value={newLap}
                onChange={(e) => setNewLap(e.target.value)}
                className="w-28 px-3 py-2 text-sm font-mono"
              />
              <select
                value={newCompound}
                onChange={(e) => setNewCompound(e.target.value as 'SOFT' | 'MEDIUM' | 'HARD')}
                className="flex-1 px-3 py-2 text-sm font-mono"
              >
                <option value="SOFT">SOFT</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HARD">HARD</option>
              </select>
              <button
                type="button"
                onClick={addStop}
                className="f1-btn-primary text-xs px-4"
              >
                Add stop
              </button>
            </div>

            <div className="text-[11px] font-mono uppercase tracking-wider text-f1-muted mb-2">
              Current stops
            </div>
            {strategy.stops.length === 0 ? (
              <div className="text-xs text-f1-muted italic py-3 px-3 rounded-md bg-f1-dark/50 border border-dashed border-f1-border">
                No pit stops yet. Add a stop or apply the optimizer recommendation below.
              </div>
            ) : (
              <ul className="space-y-2 max-h-36 overflow-y-auto">
                {strategy.stops.map((stop, i) => (
                  <li
                    key={`${stop.lap}-${stop.compound}-${i}`}
                    className="flex items-center justify-between px-3 py-2 rounded-md border border-f1-border bg-f1-dark/60"
                  >
                    <div className="flex items-center gap-2.5 text-sm font-mono">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: compoundColors[stop.compound] ?? '#fff' }}
                      />
                      <span>Lap {stop.lap} — {stop.compound}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeStop(i)}
                      aria-label={`Remove stop on lap ${stop.lap}`}
                      className="p-1 border-0 bg-transparent text-red-400 hover:text-red-300"
                    >
                      <XMarkIcon className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-4 pt-4 border-t border-f1-border space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-f1-muted">
              Shareable strategy URL
            </div>
            <div className="flex gap-2">
              <input
                readOnly
                value={`?strategy=${encoded}`}
                className="flex-1 px-3 py-1.5 font-mono text-xs bg-f1-dark/70"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(`?strategy=${encoded}`);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
              >
                <ClipboardDocumentIcon className="w-3.5 h-3.5" aria-hidden="true" />
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </Card>
      </div>

      {/* Row 2: Approach A Core — Undercut & Overcut Windows (7 cols) | Position Distribution (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <Card className="xl:col-span-7">
          <CardHeader
            title="Undercut Widget"
            subtitle="Undercut & overcut windows with 90% confidence intervals and tyre degradation sensitivity"
          />
          <UndercutOvercutPanel
            drivers={drivers}
            chaserId={chaserId}
            targetId={targetId}
            onChaserChange={setChaserId}
            onTargetChange={setTargetId}
            undercut={undercut}
            degMultiplier={degMultiplier}
            onDegMultiplierChange={setDegMultiplier}
            totalLaps={totalLaps}
          />
        </Card>

        <Card className="xl:col-span-5 flex flex-col justify-between">
          <div>
            <CardHeader
              title="Position Distribution"
              subtitle="Full finishing probability spread from Monte Carlo rollouts"
              action={
                <button
                  type="button"
                  onClick={() => runSimulation()}
                  disabled={simulating || strategy.stops.length === 0}
                  className="f1-btn-primary text-xs px-3 py-1"
                >
                  {simulating ? 'Running…' : 'Simulate'}
                </button>
              }
            />
            <PositionDistributionChart
              distribution={distribution}
              expectedPos={distExpected}
              spread={distSpread}
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-4 mt-4 border-t border-f1-border text-center font-mono">
            <div>
              <div className="text-[10px] text-f1-muted uppercase">Win (P1)</div>
              <div className="text-base font-bold text-white">
                {((simResult ? simResult.win_probability : localEval.winProb) * 100).toFixed(0)}%
              </div>
            </div>
            <div>
              <div className="text-[10px] text-f1-muted uppercase">Podium</div>
              <div className="text-base font-bold text-emerald-400">
                {((simResult ? simResult.podium_probability : localEval.podiumProb) * 100).toFixed(0)}%
              </div>
            </div>
            <div>
              <div className="text-[10px] text-f1-muted uppercase">Source</div>
              <div className="text-xs font-semibold text-amber-300 mt-1 uppercase">
                {simResult ? simResult.source : 'fixture'}
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Row 3: Head-to-Head Battle | Pit Window Optimizer | Safety Car Impact */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card>
          <CardHeader title="Head-to-Head Battle" subtitle="Overtake probability & tyre offset" />
          <HeadToHeadBattle metrics={battleMetrics} />
        </Card>

        <Card>
          <CardHeader title="Pit Window Optimizer" subtitle="Recommended stop from current wear" />
          <PitWindowOptimizer
            recommendation={optimalStop}
            onApply={(lap, compound) => applyStrategy([{ lap, compound }])}
          />
        </Card>

        <Card>
          <CardHeader title="Safety Car Impact" subtitle="Green flag vs VSC vs Full SC call" />
          <SafetyCarImpact scenarios={scScenarios} />
        </Card>
      </div>

      {/* Row 4: Risk vs Reward Side-by-Side */}
      <Card>
        <CardHeader
          title="Risk vs Reward"
          subtitle="Compare aggressive (early pit, softer compound) against conservative (late pit, harder compound) position distributions"
        />
        <RiskRewardMatrix profiles={riskRewardProfiles} onApplyProfile={applyStrategy} />
      </Card>

      {/* Row 5: Assumptions & Strategy Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader
            title={`Assumptions${fixtureMode ? ' (fixture mode)' : ''}`}
            subtitle={fixtureMode ? 'Fixture values' : 'Live from strategy engine'}
          />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { label: 'Safety car rate', value: '15%', key: 'safety_car_rate' },
              {
                label: 'Pit loss',
                value: liveAssumptions ? `${String(liveAssumptions['pit_loss_seconds'])}s` : '20s',
                key: 'pit_loss',
              },
              { label: 'Overtaking model', value: 'Difficulty v1.0', key: 'overtaking' },
              { label: 'Seed', value: '42', key: 'seed' },
              {
                label: 'Data engine',
                value: liveAssumptions ? String(liveAssumptions['simulator_version']) : 'v1.0',
                key: 'data_engine',
              },
              {
                label: 'Strategy engine',
                value: liveAssumptions ? String(liveAssumptions['tyre_model_version']) : 'v1.0',
                key: 'strategy_engine',
              },
            ].map((item) => (
              <div key={item.key} className="bg-f1-dark/60 rounded-md border border-f1-border p-3">
                <div className="text-[10px] text-f1-muted uppercase tracking-wider mb-1">{item.label}</div>
                <div className="text-sm font-mono text-white">{item.value}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Strategy Comparison" subtitle="Compare against another strategy URL" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-md bg-f1-dark/60 border border-f1-border p-3">
              <div className="text-[10px] font-mono text-f1-muted uppercase tracking-wider mb-2">
                Current strategy
              </div>
              {strategy.stops.length === 0 ? (
                <div className="text-xs text-f1-muted italic">No stops</div>
              ) : (
                <ul className="space-y-1 text-xs font-mono">
                  {strategy.stops.map((s, i) => (
                    <li key={i} className="text-white">Lap {s.lap} — {s.compound}</li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-md bg-f1-dark/60 border border-f1-border p-3">
              <div className="text-[10px] font-mono text-f1-muted uppercase tracking-wider mb-2">
                Comparison strategy
              </div>
              <div className="flex gap-2 mb-2">
                <input
                  type="text"
                  placeholder="?strategy=..."
                  value={comparisonInput}
                  onChange={(e) => {
                    setComparisonInput(e.target.value);
                    try {
                      setComparisonStrategy(decodeStrategy(e.target.value.replace('?strategy=', '')));
                    } catch {
                      /* ignore partial input */
                    }
                  }}
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    setComparisonInput('');
                    setComparisonStrategy({ stops: [] });
                  }}
                  className="px-2.5 py-1.5 text-xs"
                >
                  Clear
                </button>
              </div>
              {comparisonStrategy.stops.length === 0 ? (
                <div className="text-xs text-f1-muted italic">Enter a strategy URL to compare</div>
              ) : (
                <ul className="space-y-1 text-xs font-mono">
                  {comparisonStrategy.stops.map((s, i) => (
                    <li key={i} className="text-zinc-200">Lap {s.lap} — {s.compound}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Card>
      </div>

      <div>
        <a href="/strategy/backtest" className="text-sm text-f1-muted hover:text-white inline-flex items-center gap-1 font-mono">
          → Backtest page: calibration plots and per-race error
        </a>
      </div>
    </div>
  );
}

export default function StrategyPage() {
  return (
    <Suspense fallback={<div className="min-h-screen p-20 text-f1-muted font-mono">Loading strategy…</div>}>
      <StrategyLab />
    </Suspense>
  );
}
