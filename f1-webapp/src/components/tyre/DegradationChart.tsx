'use client';

import { useEffect, useRef } from 'react';
import type { TyrePrediction } from '@/lib/replay/playback';
import * as echarts from 'echarts';

interface DegradationChartProps {
  compound: string;
  tyrePredictions: TyrePrediction[];
}

/**
 * DegradationChart: ECharts line chart showing production vs shadow tyre
 * degradation over tyre age. Every model-derived number carries its version.
 */
export function DegradationChart({ compound, tyrePredictions }: DegradationChartProps) {
  const chartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = chartRef.current;
    if (!container) return;

    const chart = echarts.init(container);
    const prediction = tyrePredictions.find((p) => p.compound === compound);

    if (!prediction) {
      chart.setOption({ title: { text: `No data for ${compound}` } });
      return;
    }

    const option = {
      title: { text: `${compound} Tyre Degradation`, left: 'center', textStyle: { color: '#fff' } },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'value', name: 'Tyre Age (laps)', axisLabel: { color: '#9ca3af' } },
      yAxis: { type: 'value', name: 'Lap Time (s)', axisLabel: { color: '#9ca3af' } },
      series: [
        {
          name: 'Production v1.0',
          type: 'line',
          data: prediction.ages.map((age, i) => [age, prediction.production[i]]),
          itemStyle: { color: '#ef4444' },
        },
        {
          name: 'Shadow v1.0',
          type: 'line',
          data: prediction.ages.map((age, i) => [age, prediction.shadow[i]]),
          itemStyle: { color: '#3b82f6' },
        },
      ],
      grid: { left: 60, right: 40, top: 60, bottom: 60 },
      backgroundColor: 'transparent',
      textStyle: { color: '#fff' },
    };

    chart.setOption(option);

    return () => {
      chart.dispose();
    };
  }, [compound, tyrePredictions]);

  return <div ref={chartRef} style={{ width: '100%', height: 300 }} />;
}
