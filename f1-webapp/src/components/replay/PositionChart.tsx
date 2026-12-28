'use client';

import { useEffect, useRef } from 'react';
import type { PlaybackController } from '@/lib/replay/playback';
import { loadFixture } from '@/lib/replay/fixtures';
import { teamColors } from '@/design/tokens';
import * as echarts from 'echarts';

interface PositionChartProps {
  controller: PlaybackController;
}

/**
 * PositionChart: ECharts line chart showing each driver's race position
 * across all laps. Y axis inverted so position 1 is at the top.
 */
export function PositionChart({ controller }: PositionChartProps) {
  const chartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = chartRef.current;
    if (!container) return;

    const chart = echarts.init(container);
    const data = loadFixture();
    const laps = data.laps.map((l) => l.lap);
    const drivers = data.drivers;
    const totalDrivers = drivers.length;

    const series = drivers.map((driver) => {
      const driverId = driver.id;
      const positions = data.laps.map((lapEntry) => {
        const pos = lapEntry.drivers[driverId];
        return pos ? pos.position : null;
      });
      return {
        name: driverId,
        type: 'line' as const,
        data: positions,
        itemStyle: { color: teamColors[driverId] },
      };
    });

    const option = {
      title: { text: 'Position by Lap', left: 'center', textStyle: { color: '#fff' } },
      tooltip: { trigger: 'axis' },
      xAxis: {
        type: 'category',
        data: laps.map(String),
        name: 'Lap',
        axisLabel: { color: '#9ca3af' },
        axisLine: { lineStyle: { color: '#374151' } },
      },
      yAxis: {
        type: 'value',
        name: 'Position',
        min: 1,
        max: totalDrivers,
        inverse: true,
        axisLabel: { color: '#9ca3af' },
        axisLine: { lineStyle: { color: '#374151' } },
      },
      series,
      grid: { left: 60, right: 40, top: 60, bottom: 60 },
      backgroundColor: 'transparent',
      textStyle: { color: '#fff' },
    };

    chart.setOption(option);

    const onLap = () => {
      // no-op: full history shown, current lap synced elsewhere
    };

    controller.on('lap', onLap);

    return () => {
      controller.off('lap', onLap);
      chart.dispose();
    };
  }, [controller]);

  return <div ref={chartRef} style={{ width: '100%', height: 300 }} />;
}
