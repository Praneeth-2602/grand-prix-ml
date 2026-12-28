'use client';

import type * as echarts from 'echarts';
import { EChart } from '@/components/ui/EChart';
import type { PositionDist } from '@/lib/strategy/analytics';

export interface PositionDistributionChartProps {
  distribution: PositionDist[];
  expectedPos: number;
  spread?: number;
}

export function PositionDistributionChart({
  distribution,
  expectedPos,
  spread = 0.85,
}: PositionDistributionChartProps) {
  const option: echarts.EChartsOption = {
    backgroundColor: 'transparent',
    textStyle: { color: '#8f90a2', fontSize: 11, fontFamily: 'ui-monospace, SFMono-Regular, monospace' },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: '#121218',
      borderColor: '#262632',
      textStyle: { color: '#f1f1f5', fontSize: 11 },
      formatter: (params: any) => {
        const p = Array.isArray(params) ? params[0] : params;
        return `${p.name}: <strong>${Number(p.value).toFixed(1)}%</strong> finishing probability`;
      },
    },
    grid: { left: 42, right: 16, top: 24, bottom: 30 },
    xAxis: {
      type: 'category',
      data: distribution.map((d) => d.label),
      axisLine: { lineStyle: { color: '#262632' } },
      axisLabel: { color: '#f1f1f5', fontWeight: 600 },
    },
    yAxis: {
      type: 'value',
      max: (v) => Math.min(100, Math.max(40, Math.ceil(v.max / 10) * 10 + 10)),
      axisLabel: { formatter: '{value}%', color: '#8f90a2' },
      splitLine: { lineStyle: { color: '#1f1f29' } },
    },
    series: [
      {
        name: 'Probability',
        type: 'bar',
        barWidth: '52%',
        data: distribution.map((d) => ({
          value: Number((d.probability * 100).toFixed(1)),
          itemStyle: {
            color:
              d.position === 1
                ? '#e10600'
                : d.position <= 3
                ? '#d4d4d8'
                : '#52525b',
            borderRadius: [3, 3, 0, 0],
          },
        })),
        label: {
          show: true,
          position: 'top',
          formatter: '{c}%',
          color: '#d4d4d8',
          fontSize: 10,
          fontFamily: 'ui-monospace, SFMono-Regular, monospace',
        },
      },
    ],
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-[11px] font-mono text-f1-muted">
        <span>Mean: <strong className="text-white">P{expectedPos.toFixed(2)}</strong></span>
        <span>σ spread: <strong className="text-white">±{spread.toFixed(2)}</strong> pos</span>
      </div>
      <EChart option={option} height={210} />
      <div className="flex items-center gap-4 text-[10px] font-mono text-f1-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-f1-red" />
          Win (P1)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-zinc-300" />
          Podium (P2–P3)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-zinc-600" />
          Points / Outside
        </span>
      </div>
    </div>
  );
}
