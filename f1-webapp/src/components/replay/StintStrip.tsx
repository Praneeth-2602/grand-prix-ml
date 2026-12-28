'use client';

import { useEffect, useRef } from 'react';
import type { PlaybackController } from '@/lib/replay/playback';
import { loadFixture } from '@/lib/replay/fixtures';
import { compoundColors } from '@/design/tokens';
import * as echarts from 'echarts';

interface StintStripProps {
  controller: PlaybackController;
}

/**
 * StintStrip: ECharts grid showing each driver's compound per lap.
 * Coloured blocks form stint strips across the race.
 */
export function StintStrip({ controller }: StintStripProps) {
  const chartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = chartRef.current;
    if (!container) return;

    const chart = echarts.init(container);
    const data = loadFixture();
    const laps = data.laps.map((l) => l.lap);
    const drivers = data.drivers;

    const scatterData = data.laps.flatMap((lapEntry, li) =>
      drivers.map((driver, di) => {
        const pos = lapEntry.drivers[driver.id];
        return pos ? [li, di, pos.compound] : null;
      })
    ).filter(Boolean) as [number, number, string][];

    const option = {
      title: { text: 'Stint Strip', left: 'center', textStyle: { color: '#fff' } },
      tooltip: {
        trigger: 'item',
        formatter: (params: any) => {
          const [li, di, compound] = params.data;
          return `${drivers[di].id} — Lap ${laps[li]} — ${compound}`;
        },
      },
      xAxis: {
        type: 'category',
        data: laps.map(String),
        name: 'Lap',
        axisLabel: { color: '#9ca3af', fontSize: 10 },
        axisLine: { lineStyle: { color: '#374151' } },
        splitLine: { show: false },
      },
      yAxis: {
        type: 'category',
        data: drivers.map((d) => d.id),
        name: 'Driver',
        axisLabel: { color: '#9ca3af' },
        axisLine: { lineStyle: { color: '#374151' } },
        splitLine: { show: false },
      },
      series: [
        {
          type: 'scatter' as const,
          symbol: 'rect',
          symbolSize: [18, 20],
          data: scatterData,
          itemStyle: {
            color: (params: any) => {
              const [, , compound] = params.data;
              return compoundColors[compound as keyof typeof compoundColors] || '#94a3b8';
            },
          },
        },
      ],
      grid: { left: 40, right: 40, top: 50, bottom: 60 },
      backgroundColor: 'transparent',
      textStyle: { color: '#fff' },
    };

    chart.setOption(option);

    const onLap = () => {
      // no-op
    };

    controller.on('lap', onLap);

    return () => {
      controller.off('lap', onLap);
      chart.dispose();
    };
  }, [controller]);

  return <div ref={chartRef} style={{ width: '100%', height: 200 }} />;
}
