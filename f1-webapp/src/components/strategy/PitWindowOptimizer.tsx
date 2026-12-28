'use client';

import type { OptimalStopRec } from '@/lib/strategy/analytics';
import { compoundColors } from '@/design/tokens';

export interface PitWindowOptimizerProps {
  recommendation: OptimalStopRec;
  onApply: (lap: number, compound: 'SOFT' | 'MEDIUM' | 'HARD') => void;
}

export function PitWindowOptimizer({ recommendation, onApply }: PitWindowOptimizerProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-md bg-f1-dark/70 border border-f1-border p-3.5">
        <div>
          <div className="text-[10px] font-mono uppercase text-f1-muted">Recommended pit stop</div>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-2xl font-bold font-mono text-white">Lap {recommendation.lap}</span>
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-f1-surface border border-f1-border font-mono text-xs font-semibold text-white">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: compoundColors[recommendation.compound] }}
              />
              {recommendation.compound}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onApply(recommendation.lap, recommendation.compound)}
          className="f1-btn-primary text-xs px-3 py-1.5 shrink-0"
        >
          Apply stop
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2.5 font-mono">
        <div className="rounded-md bg-f1-dark/60 border border-f1-border p-2.5 text-center">
          <div className="text-[10px] text-f1-muted uppercase">Est. Gain</div>
          <div className="text-base font-bold text-emerald-400 mt-0.5">
            -{recommendation.expectedGainSec.toFixed(1)}s
          </div>
        </div>
        <div className="rounded-md bg-f1-dark/60 border border-f1-border p-2.5 text-center">
          <div className="text-[10px] text-f1-muted uppercase">Rejoin Gap</div>
          <div className="text-base font-bold text-white mt-0.5">
            +{recommendation.rejoinGap.toFixed(1)}s
          </div>
        </div>
        <div className="rounded-md bg-f1-dark/60 border border-f1-border p-2.5 text-center">
          <div className="text-[10px] text-f1-muted uppercase">Tyre Cliff</div>
          <div className="text-base font-bold text-amber-300 mt-0.5">
            L{recommendation.cliffLap}
          </div>
        </div>
      </div>

      <p className="text-xs text-f1-muted leading-relaxed">
        {recommendation.rationale}
      </p>
    </div>
  );
}
