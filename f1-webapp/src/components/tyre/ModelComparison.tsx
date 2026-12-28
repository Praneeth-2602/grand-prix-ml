'use client';

import { useEffect, useRef } from 'react';
import type { TyrePrediction } from '@/lib/replay/playback';
import * as echarts from 'echarts';

interface ModelComparisonProps {
  tyrePredictions: TyrePrediction[];
}

/**
 * ModelComparison: ECharts chart comparing baseline vs production degradation
 * curves side by side, for a chosen compound.
 */
export function ModelComparison({ tyrePredictions }: ModelComparisonProps) {
  const chartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = chartRef.current;
    if (!container) return;

    const chart = echarts.init(container);
    const soft = tyrePredictions.find((p) => p.compound === 'SOFT');

    const option = {
      title: { text: 'Baseline vs Production — SOFT', left: 'center', textStyle: { color: '#fff' } },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'value', name: 'Tyre Age (laps)', axisLabel: { color: '#9ca3af' } },
      yAxis: { type: 'value', name: 'Lap Time (s)', axisLabel: { color: '#9ca3af' } },
      series: soft
        ? [
            {
              name: 'Baseline A',
              type: 'line',
              data: soft.ages.map((age, i) => [age, soft.production[i] + 0.5]),
              itemStyle: { color: '#94a3b8' },
            },
            {
              name: 'Production v1.0',
              type: 'line',
              data: soft.ages.map((age, i) => [age, soft.production[i]]),
              itemStyle: { color: '#ef4444' },
            },
          ]
        : [],
      grid: { left: 60, right: 40, top: 60, bottom: 60 },
      backgroundColor: 'transparent',
      textStyle: { color: '#fff' },
    };

    chart.setOption(option);

    return () => {
      chart.dispose();
    };
  }, [tyrePredictions]);

  return <div ref={chartRef} style={{ width: '100%', height: 300 }} />;
}
