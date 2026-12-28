/**
 * Deterministic Team Principal strategy analytics helpers.
 * Used as instant, physically grounded client-side calculations alongside
 * live responses from f1-strategy-engine (:8002).
 */

import type { Strategy } from '@/lib/replay/strategy-url';
import type { RaceData } from '@/lib/replay/playback';

export interface PositionDist {
  position: number;
  label: string;
  probability: number; // 0..1
}

export interface WindowPoint {
  lap: number;
  undercutProb: number;
  undercutLow: number;
  undercutHigh: number;
  overcutProb: number;
}

export interface BattleMetrics {
  chaserId: string;
  targetId: string;
  gap: number;
  chaserCompound: string;
  targetCompound: string;
  chaserAge: number;
  targetAge: number;
  paceDeltaPerLap: number; // positive = chaser faster
  overtakeProb: number;
  lapsToClose: number | null;
  verdict: 'UNDERCUT' | 'OVERCUT' | 'ATTACK' | 'HOLD';
}

export interface OptimalStopRec {
  lap: number;
  compound: 'SOFT' | 'MEDIUM' | 'HARD';
  expectedGainSec: number;
  rejoinGap: number;
  cliffLap: number;
  rationale: string;
}

export interface ScScenario {
  label: 'Green Flag' | 'VSC' | 'Safety Car';
  pitLossSec: number;
  expectedPos: number;
  winProb: number;
  timeSavedVsGreen: number;
  call: 'STAY OUT' | 'BOX NOW' | 'FLEXIBLE';
}

export interface StrategyProfile {
  name: string;
  tag: 'Aggressive' | 'Conservative';
  stops: { lap: number; compound: 'SOFT' | 'MEDIUM' | 'HARD' }[];
  expectedPos: number;
  p10: number;
  p90: number;
  winProb: number;
  podiumProb: number;
  distribution: PositionDist[];
  summary: string;
}

const COMPOUND_DEG: Record<string, number> = {
  SOFT: 0.24,
  MEDIUM: 0.13,
  HARD: 0.08,
};

const COMPOUND_BASE: Record<string, number> = {
  SOFT: 0.0,
  MEDIUM: 0.65,
  HARD: 1.2,
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeDist(raw: number[]): PositionDist[] {
  const sum = raw.reduce((a, b) => a + b, 0) || 1;
  return raw.map((v, i) => ({
    position: i + 1,
    label: `P${i + 1}`,
    probability: v / sum,
  }));
}

/** Build a P1–P5 finishing position probability distribution from expected position + spread. */
export function computePositionDistribution(
  expectedPos: number,
  spread = 0.85,
  positions = 5
): PositionDist[] {
  const raw = Array.from({ length: positions }, (_, i) => {
    const p = i + 1;
    return Math.exp(-0.5 * Math.pow((p - expectedPos) / Math.max(spread, 0.35), 2));
  });
  return normalizeDist(raw);
}

/** Compute strategy expected position from pit stops (fallback when backend is offline). */
export function evaluateStrategyLocal(strategy: Strategy, totalLaps = 25): {
  expectedPos: number;
  podiumProb: number;
  winProb: number;
  spread: number;
  distribution: PositionDist[];
} {
  if (strategy.stops.length === 0) {
    const expectedPos = 2.6;
    const dist = computePositionDistribution(expectedPos, 1.05);
    return {
      expectedPos,
      podiumProb: dist[0].probability + dist[1].probability + dist[2].probability,
      winProb: dist[0].probability,
      spread: 1.05,
      distribution: dist,
    };
  }

  const first = strategy.stops[0];
  const idealLap = first.compound === 'SOFT' ? totalLaps * 0.64 : first.compound === 'MEDIUM' ? totalLaps * 0.44 : totalLaps * 0.32;
  const windowPenalty = Math.abs(first.lap - idealLap) * 0.11;
  const stopPenalty = Math.max(0, strategy.stops.length - 1) * 0.95;
  const expectedPos = clamp(1.3 + windowPenalty + stopPenalty, 1.05, 4.9);
  const spread = clamp(0.68 + Math.max(0, strategy.stops.length - 1) * 0.22 + Math.abs(first.lap - idealLap) * 0.03, 0.55, 1.35);
  const distribution = computePositionDistribution(expectedPos, spread);

  return {
    expectedPos,
    podiumProb: distribution[0].probability + distribution[1].probability + distribution[2].probability,
    winProb: distribution[0].probability,
    spread,
    distribution,
  };
}

/**
 * Compute undercut & overcut probability curves with confidence intervals
 * across candidate pit laps.
 */
export function computeUndercutOvercutWindows(
  baseProb: number,
  baseLap: number,
  degMultiplier: number,
  totalLaps = 25
): WindowPoint[] {
  const start = Math.max(2, baseLap - 5);
  const end = Math.min(totalLaps - 2, baseLap + 6);
  const points: WindowPoint[] = [];

  for (let lap = start; lap <= end; lap++) {
    const delta = lap - baseLap;
    const peakShift = (degMultiplier - 1) * -2.2;
    const effectiveDelta = delta - peakShift;

    const undercutCurve = Math.exp(-Math.pow(effectiveDelta / 4.2, 2));
    const undercutProb = clamp(baseProb * (0.55 + 0.45 * undercutCurve) * (0.9 + 0.1 * degMultiplier), 0.12, 0.94);

    // Uncertainty widens further away from the calibrated lap
    const ciHalf = clamp(0.06 + Math.abs(delta) * 0.012, 0.06, 0.14);

    // Overcut improves slightly when degradation is low or going slightly longer
    const overcutPeak = baseLap + 2;
    const overcutCurve = Math.exp(-Math.pow((lap - overcutPeak) / 4.8, 2));
    const overcutProb = clamp((1 - baseProb * 0.68) * (0.62 + 0.48 * overcutCurve) * (1.15 - 0.15 * degMultiplier), 0.12, 0.85);

    points.push({
      lap,
      undercutProb,
      undercutLow: clamp(undercutProb - ciHalf, 0.02, 0.98),
      undercutHigh: clamp(undercutProb + ciHalf, 0.02, 0.99),
      overcutProb,
    });
  }

  return points;
}

/** Build head-to-head battle telemetry from the fixture race snapshot at a given lap. */
export function computeBattleMetrics(
  fixture: RaceData,
  chaserId: string,
  targetId: string,
  atLap = 10
): BattleMetrics {
  const snap = fixture.laps.find((l) => l.lap === atLap) ?? fixture.laps[Math.floor(fixture.laps.length / 2)];
  const c = snap.drivers[chaserId];
  const t = snap.drivers[targetId];

  if (!c || !t || chaserId === targetId) {
    return {
      chaserId,
      targetId,
      gap: 0,
      chaserCompound: c?.compound ?? 'MEDIUM',
      targetCompound: t?.compound ?? 'MEDIUM',
      chaserAge: c?.tyreAge ?? 1,
      targetAge: t?.tyreAge ?? 1,
      paceDeltaPerLap: 0,
      overtakeProb: 0.5,
      lapsToClose: null,
      verdict: 'HOLD',
    };
  }

  const gap = Math.abs(c.gap - t.gap);
  const cPace = (COMPOUND_BASE[c.compound] ?? 0.6) + c.tyreAge * (COMPOUND_DEG[c.compound] ?? 0.13);
  const tPace = (COMPOUND_BASE[t.compound] ?? 0.6) + t.tyreAge * (COMPOUND_DEG[t.compound] ?? 0.13);
  // Positive = chaser is faster (lower lap time)
  const paceDeltaPerLap = tPace - cPace;

  // Monaco overtaking is notoriously difficult on track
  const basePass = clamp(0.18 + paceDeltaPerLap * 0.24 - gap * 0.035, 0.05, 0.72);
  const lapsToClose = paceDeltaPerLap > 0.08 ? Math.ceil(gap / paceDeltaPerLap) : null;

  let verdict: BattleMetrics['verdict'] = 'HOLD';
  if (paceDeltaPerLap > 0.5 && gap < 2.5) verdict = 'ATTACK';
  else if (t.tyreAge >= 10 && gap < 4.5) verdict = 'UNDERCUT';
  else if (c.tyreAge < t.tyreAge && gap >= 2.5) verdict = 'OVERCUT';

  return {
    chaserId,
    targetId,
    gap,
    chaserCompound: c.compound,
    targetCompound: t.compound,
    chaserAge: c.tyreAge,
    targetAge: t.tyreAge,
    paceDeltaPerLap,
    overtakeProb: basePass,
    lapsToClose,
    verdict,
  };
}

/** Recommend optimal pit stop based on degradation multiplier and race length. */
export function recommendOptimalStop(degMultiplier: number, totalLaps = 25): OptimalStopRec {
  if (degMultiplier >= 1.2) {
    return {
      lap: Math.round(totalLaps * 0.36),
      compound: 'HARD',
      expectedGainSec: 4.8,
      rejoinGap: 2.1,
      cliffLap: Math.round(totalLaps * 0.44),
      rationale: 'High thermal degradation pulls the undercut window forward; Hard protects the final stint.',
    };
  }
  if (degMultiplier <= 0.85) {
    return {
      lap: Math.round(totalLaps * 0.56),
      compound: 'MEDIUM',
      expectedGainSec: 3.1,
      rejoinGap: 0.9,
      cliffLap: Math.round(totalLaps * 0.68),
      rationale: 'Low wear favors extending stint 1 for an overcut and cleaner rejoin window.',
    };
  }
  return {
    lap: Math.round(totalLaps * 0.44),
    compound: 'MEDIUM',
    expectedGainSec: 3.9,
    rejoinGap: 1.4,
    cliffLap: Math.round(totalLaps * 0.56),
    rationale: 'Balanced wear peaks near Lap 11 — pit before traffic builds to secure net track position.',
  };
}

/** Compute Green Flag vs VSC vs Safety Car impact scenarios. */
export function computeSafetyCarScenarios(
  strategy: Strategy,
  totalLaps = 25
): ScScenario[] {
  const base = evaluateStrategyLocal(strategy, totalLaps);
  return [
    {
      label: 'Green Flag',
      pitLossSec: 20.0,
      expectedPos: base.expectedPos,
      winProb: base.winProb,
      timeSavedVsGreen: 0,
      call: 'FLEXIBLE',
    },
    {
      label: 'VSC',
      pitLossSec: 12.2,
      expectedPos: clamp(base.expectedPos - 0.32, 1.0, 5.0),
      winProb: clamp(base.winProb + 0.09, 0.05, 0.92),
      timeSavedVsGreen: 7.8,
      call: 'BOX NOW',
    },
    {
      label: 'Safety Car',
      pitLossSec: 9.4,
      expectedPos: clamp(base.expectedPos - 0.58, 1.0, 5.0),
      winProb: clamp(base.winProb + 0.16, 0.05, 0.95),
      timeSavedVsGreen: 10.6,
      call: 'BOX NOW',
    },
  ];
}

/** Compare Aggressive (early pit, softer) vs Conservative (late pit, harder) profiles. */
export function buildRiskRewardProfiles(totalLaps = 25): StrategyProfile[] {
  const aggStops: StrategyProfile['stops'] = [{ lap: Math.round(totalLaps * 0.34), compound: 'SOFT' }];
  const conStops: StrategyProfile['stops'] = [{ lap: Math.round(totalLaps * 0.56), compound: 'HARD' }];

  const aggDist = computePositionDistribution(2.05, 1.28);
  const conDist = computePositionDistribution(2.35, 0.72);

  return [
    {
      name: 'Early Undercut',
      tag: 'Aggressive',
      stops: aggStops,
      expectedPos: 2.05,
      p10: 1,
      p90: 4,
      winProb: aggDist[0].probability,
      podiumProb: aggDist[0].probability + aggDist[1].probability + aggDist[2].probability,
      distribution: aggDist,
      summary: 'Higher upside for P1 via fresh-tyre out-lap, exposed to late cliff & traffic.',
    },
    {
      name: 'Long Stint Protect',
      tag: 'Conservative',
      stops: conStops,
      expectedPos: 2.35,
      p10: 2,
      p90: 3,
      winProb: conDist[0].probability,
      podiumProb: conDist[0].probability + conDist[1].probability + conDist[2].probability,
      distribution: conDist,
      summary: 'Lower variance finish with clean late-race grip and Safety Car optionality.',
    },
  ];
}
