'use client';

import type { ScScenario } from '@/lib/strategy/analytics';

export interface SafetyCarImpactProps {
  scenarios: ScScenario[];
}

export function SafetyCarImpact({ scenarios }: SafetyCarImpactProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs font-mono">
        <thead>
          <tr className="text-[10px] uppercase text-f1-muted">
            <th className="py-2 px-1.5 text-left">Condition</th>
            <th className="py-2 px-1.5 text-right">Pit Loss</th>
            <th className="py-2 px-1.5 text-right">Saved</th>
            <th className="py-2 px-1.5 text-right">Exp. Pos</th>
            <th className="py-2 px-1.5 text-right">Call</th>
          </tr>
        </thead>
        <tbody>
          {scenarios.map((s) => (
            <tr key={s.label} className="border-b border-f1-border/60 last:border-0">
              <td className="py-3 px-1.5 font-sans font-medium text-white">
                {s.label}
              </td>
              <td className="py-3 px-1.5 text-right tabular-nums text-f1-text">
                {s.pitLossSec.toFixed(1)}s
              </td>
              <td className="py-3 px-1.5 text-right tabular-nums text-emerald-400">
                {s.timeSavedVsGreen > 0 ? `-${s.timeSavedVsGreen.toFixed(1)}s` : '—'}
              </td>
              <td className="py-3 px-1.5 text-right tabular-nums text-white font-semibold">
                P{s.expectedPos.toFixed(2)}
              </td>
              <td className="py-3 px-1.5 text-right">
                <span
                  className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                    s.call === 'BOX NOW'
                      ? s.label === 'Safety Car'
                        ? 'bg-amber-500 text-black'
                        : 'bg-f1-red text-white'
                      : 'bg-f1-surface text-f1-muted border border-f1-border'
                  }`}
                >
                  {s.call}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-[11px] text-f1-muted mt-3">
        Safety car neutralizes delta speed around Monaco, cutting effective pit loss nearly in half.
      </p>
    </div>
  );
}
