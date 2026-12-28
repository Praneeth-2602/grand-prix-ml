'use client';

import type { BattleMetrics } from '@/lib/strategy/analytics';
import { compoundColors, teamColors } from '@/design/tokens';

export interface HeadToHeadBattleProps {
  metrics: BattleMetrics;
}

const VERDICT_STYLE: Record<BattleMetrics['verdict'], string> = {
  UNDERCUT: 'bg-f1-red text-white',
  ATTACK: 'bg-emerald-600 text-white',
  OVERCUT: 'bg-zinc-200 text-[#0b0b0f]',
  HOLD: 'bg-f1-surface text-f1-muted border border-f1-border',
};

export function HeadToHeadBattle({ metrics }: HeadToHeadBattleProps) {
  const chaserColor = teamColors[metrics.chaserId] ?? '#e10600';
  const targetColor = teamColors[metrics.targetId] ?? '#8f90a2';
  const overtakePct = Math.round(metrics.overtakeProb * 100);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-mono text-sm font-bold text-white">
          <span className="w-2 h-5 rounded-sm" style={{ backgroundColor: chaserColor }} />
          {metrics.chaserId}
          <span className="text-f1-muted text-xs font-normal">vs</span>
          <span className="w-2 h-5 rounded-sm" style={{ backgroundColor: targetColor }} />
          {metrics.targetId}
        </div>
        <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold tracking-wider ${VERDICT_STYLE[metrics.verdict]}`}>
          {metrics.verdict}
        </span>
      </div>

      {/* Gap & Overtake bar */}
      <div className="rounded-md bg-f1-dark/70 border border-f1-border p-3.5 space-y-2">
        <div className="flex items-baseline justify-between font-mono">
          <span className="text-[10px] uppercase text-f1-muted">On-track overtake probability</span>
          <span className="text-xl font-bold text-white tabular-nums">{overtakePct}%</span>
        </div>
        <div className="w-full h-2 rounded-sm bg-f1-surface overflow-hidden">
          <div
            className="h-full bg-f1-red transition-all duration-300"
            style={{ width: `${overtakePct}%` }}
          />
        </div>
        <div className="flex justify-between text-[11px] font-mono text-f1-muted">
          <span>Gap: <strong className="text-white">{metrics.gap.toFixed(1)}s</strong></span>
          <span>
            {metrics.lapsToClose !== null
              ? `Closes in ~${metrics.lapsToClose}L`
              : 'Not closing on pace'}
          </span>
        </div>
      </div>

      {/* Tyre context grid */}
      <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
        <div className="rounded-md bg-f1-dark/60 border border-f1-border p-2.5">
          <div className="text-[10px] text-f1-muted uppercase mb-1">{metrics.chaserId} Tyre</div>
          <div className="flex items-center gap-1.5 text-white font-semibold">
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: compoundColors[metrics.chaserCompound] ?? '#e8e8ec' }}
            />
            {metrics.chaserCompound} • {metrics.chaserAge}L
          </div>
        </div>
        <div className="rounded-md bg-f1-dark/60 border border-f1-border p-2.5">
          <div className="text-[10px] text-f1-muted uppercase mb-1">{metrics.targetId} Tyre</div>
          <div className="flex items-center gap-1.5 text-white font-semibold">
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: compoundColors[metrics.targetCompound] ?? '#e8e8ec' }}
            />
            {metrics.targetCompound} • {metrics.targetAge}L
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs font-mono pt-1 border-t border-f1-border/70">
        <span className="text-f1-muted">Net pace delta</span>
        <span className={metrics.paceDeltaPerLap >= 0 ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
          {metrics.paceDeltaPerLap >= 0 ? '+' : ''}
          {metrics.paceDeltaPerLap.toFixed(2)}s / lap
        </span>
      </div>
    </div>
  );
}
