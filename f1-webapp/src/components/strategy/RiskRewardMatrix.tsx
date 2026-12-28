'use client';

import type { StrategyProfile } from '@/lib/strategy/analytics';
import { compoundColors } from '@/design/tokens';

export interface RiskRewardMatrixProps {
  profiles: StrategyProfile[];
  onApplyProfile: (stops: { lap: number; compound: 'SOFT' | 'MEDIUM' | 'HARD' }[]) => void;
}

export function RiskRewardMatrix({ profiles, onApplyProfile }: RiskRewardMatrixProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {profiles.map((p) => {
        const isAgg = p.tag === 'Aggressive';
        return (
          <div
            key={p.tag}
            className="rounded-md bg-f1-dark/70 border border-f1-border p-4 flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <div>
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase mb-1 ${
                      isAgg
                        ? 'bg-f1-red text-white'
                        : 'bg-zinc-200 text-[#0b0b0f]'
                    }`}
                  >
                    {p.tag}
                  </span>
                  <div className="text-sm font-bold text-white">{p.name}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onApplyProfile(p.stops)}
                  className="px-2.5 py-1 text-[11px] font-mono"
                >
                  Load
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs font-mono text-f1-muted mb-3">
                {p.stops.map((s, i) => (
                  <span key={i} className="inline-flex items-center gap-1.5 text-white">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: compoundColors[s.compound] }}
                    />
                    Lap {s.lap} → {s.compound}
                  </span>
                ))}
              </div>

              {/* Mini finishing distribution bars */}
              <div className="space-y-1.5 mb-3">
                {p.distribution.map((d) => {
                  const pct = Math.round(d.probability * 100);
                  return (
                    <div key={d.label} className="flex items-center gap-2 text-[10px] font-mono">
                      <span className="w-5 text-f1-muted">{d.label}</span>
                      <div className="flex-1 h-2 bg-f1-surface rounded-sm overflow-hidden">
                        <div
                          className={d.position === 1 ? 'h-full bg-f1-red' : 'h-full bg-zinc-400'}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-8 text-right text-f1-text tabular-nums">{pct}%</span>
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-f1-muted leading-relaxed">{p.summary}</p>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-f1-border text-center font-mono">
              <div>
                <div className="text-[10px] text-f1-muted uppercase">Mean</div>
                <div className="text-sm font-bold text-white">P{p.expectedPos.toFixed(2)}</div>
              </div>
              <div>
                <div className="text-[10px] text-f1-muted uppercase">P10–P90</div>
                <div className="text-sm font-bold text-white">P{p.p10}–P{p.p90}</div>
              </div>
              <div>
                <div className="text-[10px] text-f1-muted uppercase">Win</div>
                <div className="text-sm font-bold text-emerald-400">{Math.round(p.winProb * 100)}%</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
