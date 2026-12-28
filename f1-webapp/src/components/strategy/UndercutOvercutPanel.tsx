'use client';

import type * as echarts from 'echarts';
import { EChart } from '@/components/ui/EChart';
import { computeUndercutOvercutWindows } from '@/lib/strategy/analytics';

export interface UndercutOvercutPanelProps {
  drivers: string[];
  chaserId: string;
  targetId: string;
  onChaserChange: (id: string) => void;
  onTargetChange: (id: string) => void;
  undercut: {
    chaserId: string;
    targetId: string;
    probability: number;
    lap: number;
  } | null | undefined;
  degMultiplier: number;
  onDegMultiplierChange: (val: number) => void;
  totalLaps: number;
}

export function UndercutOvercutPanel({
  drivers,
  chaserId,
  targetId,
  onChaserChange,
  onTargetChange,
  undercut,
  degMultiplier,
  onDegMultiplierChange,
  totalLaps,
}: UndercutOvercutPanelProps) {
  const baseProb = undercut?.probability ?? 0.5;
  const baseLap = undercut?.lap ?? 8;
  const windows = computeUndercutOvercutWindows(baseProb, baseLap, degMultiplier, totalLaps);

  const bestWindow = windows.reduce(
    (best, cur) => (cur.undercutProb > best.undercutProb ? cur : best),
    windows[0]
  );
  const currentPoint = windows.find((w) => w.lap === baseLap) ?? bestWindow;
  const ciHalfPct = Math.round(((currentPoint.undercutHigh - currentPoint.undercutLow) * 0.5) * 100);
  const displayPct = Math.round(baseProb * 100);
  const overcutPct = Math.round(currentPoint.overcutProb * 100);

  const option: echarts.EChartsOption = {
    backgroundColor: 'transparent',
    textStyle: { color: '#8f90a2', fontSize: 10, fontFamily: 'ui-monospace, SFMono-Regular, monospace' },
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#121218',
      borderColor: '#262632',
      textStyle: { color: '#f1f1f5', fontSize: 11 },
      formatter: (params: any) => {
        const list = Array.isArray(params) ? params : [params];
        const lap = list[0]?.axisValue ?? '';
        const lines = list
          .filter((p: any) => p.seriesName === 'Undercut' || p.seriesName === 'Overcut')
          .map((p: any) => `${p.marker} ${p.seriesName}: <strong>${Number(p.value).toFixed(0)}%</strong>`);
        return `Lap ${lap}<br/>${lines.join('<br/>')}`;
      },
    },
    legend: {
      top: 0,
      right: 4,
      textStyle: { color: '#a1a1aa', fontSize: 10 },
      data: ['Undercut', 'Overcut'],
    },
    grid: { left: 40, right: 16, top: 28, bottom: 28 },
    xAxis: {
      type: 'category',
      data: windows.map((w) => w.lap),
      axisLine: { lineStyle: { color: '#262632' } },
      axisLabel: { formatter: 'L{value}', color: '#8f90a2' },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 100,
      axisLabel: { formatter: '{value}%', color: '#8f90a2' },
      splitLine: { lineStyle: { color: '#1f1f29' } },
    },
    series: [
      {
        name: 'CI Low',
        type: 'line',
        data: windows.map((w) => Math.round(w.undercutLow * 100)),
        lineStyle: { opacity: 0 },
        stack: 'ci',
        symbol: 'none',
        silent: true,
      },
      {
        name: 'CI Band',
        type: 'line',
        data: windows.map((w) => Math.round((w.undercutHigh - w.undercutLow) * 100)),
        lineStyle: { opacity: 0 },
        areaStyle: { color: 'rgba(225, 6, 0, 0.16)' },
        stack: 'ci',
        symbol: 'none',
        silent: true,
      },
      {
        name: 'Undercut',
        type: 'line',
        smooth: true,
        data: windows.map((w) => Math.round(w.undercutProb * 100)),
        itemStyle: { color: '#e10600' },
        lineStyle: { color: '#e10600', width: 2.2 },
        markPoint: {
          symbolSize: 32,
          itemStyle: { color: '#e10600' },
          label: { fontSize: 9, color: '#fff', formatter: `L${bestWindow.lap}` },
          data: [
            {
              name: 'Optimal',
              coord: [String(bestWindow.lap), Math.round(bestWindow.undercutProb * 100)],
            },
          ],
        },
      },
      {
        name: 'Overcut',
        type: 'line',
        smooth: true,
        data: windows.map((w) => Math.round(w.overcutProb * 100)),
        itemStyle: { color: '#a1a1aa' },
        lineStyle: { color: '#a1a1aa', width: 1.8, type: 'dashed' },
      },
    ],
  };

  return (
    <div className="space-y-4">
      {/* Driver pair selectors */}
      <div className="flex items-center gap-2.5">
        <select
          aria-label="Chaser driver"
          value={chaserId}
          onChange={(e) => onChaserChange(e.target.value)}
          className="flex-1 px-3 py-1.5 text-sm font-mono"
        >
          {drivers.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
        <span className="text-f1-muted text-xs font-mono">vs</span>
        <select
          aria-label="Target driver"
          value={targetId}
          onChange={(e) => onTargetChange(e.target.value)}
          className="flex-1 px-3 py-1.5 text-sm font-mono"
        >
          {drivers.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
      </div>

      {undercut ? (
        <>
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-md bg-f1-dark/70 border border-f1-border p-3">
              <div className="text-[10px] font-mono text-f1-muted uppercase">Undercut</div>
              <div className="text-2xl font-bold font-mono text-white leading-tight mt-0.5 tabular-nums">
                {displayPct}%
              </div>
              <div className="text-[10px] font-mono text-f1-muted mt-0.5">± {ciHalfPct}% (90% CI)</div>
            </div>
            <div className="rounded-md bg-f1-dark/70 border border-f1-border p-3">
              <div className="text-[10px] font-mono text-f1-muted uppercase">Overcut</div>
              <div className="text-2xl font-bold font-mono text-zinc-300 leading-tight mt-0.5 tabular-nums">
                {overcutPct}%
              </div>
              <div className="text-[10px] font-mono text-f1-muted mt-0.5">Stay out +{Math.max(1, bestWindow.lap - baseLap + 2)}L</div>
            </div>
            <div className="rounded-md bg-f1-dark/70 border border-f1-border p-3">
              <div className="text-[10px] font-mono text-f1-muted uppercase">Optimal Lap</div>
              <div className="text-2xl font-bold font-mono text-f1-red leading-tight mt-0.5 tabular-nums">
                L{bestWindow.lap}
              </div>
              <div className="text-[10px] font-mono text-f1-muted mt-0.5">
                {undercut.chaserId} vs {undercut.targetId}
              </div>
            </div>
          </div>

          {/* Undercut vs Overcut Window Chart with Shaded CI */}
          <EChart option={option} height={205} />

          {/* Degradation sensitivity slider */}
          <div className="pt-2 border-t border-f1-border/70">
            <div className="flex items-center justify-between text-[11px] font-mono mb-1.5">
              <span className="text-f1-muted uppercase">Tyre degradation sensitivity</span>
              <span className="text-white font-semibold tabular-nums">
                {degMultiplier.toFixed(2)}× {degMultiplier > 1.1 ? '(High wear)' : degMultiplier < 0.9 ? '(Low wear)' : '(Nominal)'}
              </span>
            </div>
            <input
              type="range"
              min={0.7}
              max={1.4}
              step={0.05}
              value={degMultiplier}
              onChange={(e) => onDegMultiplierChange(parseFloat(e.target.value))}
              className="w-full accent-f1-red cursor-pointer"
            />
          </div>
        </>
      ) : (
        <div className="text-xs text-f1-muted italic text-center py-8 border border-dashed border-f1-border rounded-md">
          No undercut window data for {chaserId} vs {targetId}. Try VER vs NOR, NOR vs LEC, or PIA vs SAI.
        </div>
      )}
    </div>
  );
}
