'use client';

import { useEffect, useRef } from 'react';
import type { PlaybackController } from '@/lib/replay/playback';
import { loadFixture } from '@/lib/replay/fixtures';
import { teamColors } from '@/design/tokens';
import * as echarts from 'echarts';

interface GapChartProps {
  controller: PlaybackController;
}

/**
 * GapChart: ECharts line chart showing each driver's gap to the leader
 * across all laps. Subscribes to the playhead so the current lap stays
 * in sync with the rest of Replay Studio.
 */
export function GapChart({ controller }: GapChartProps) {
  const chartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = chartRef.current;
    if (!container) return;

    const chart = echarts.init(container);
    const data = loadFixture();
    const laps = data.laps.map((l) => l.lap);
    const drivers = data.drivers;

    const series = drivers.map((driver) => {
      const driverId = driver.id;
      const driverGap = data.laps.map((lapEntry) => {
        const pos = lapEntry.drivers[driverId];
        return pos ? pos.gap : null;
      });
      return {
        name: driverId,
        type: 'line' as const,
        data: driverGap,
        itemStyle: { color: teamColors[driverId] },
      };
    });

    const option = {
      title: { text: 'Gap to Leader', left: 'center', textStyle: { color: '#fff' } },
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
        name: 'Gap (s)',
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
      // Chart already shows full history; current lap sync handled by cursor elsewhere
    };

    controller.on('lap', onLap);

    return () => {
      controller.off('lap', onLap);
      chart.dispose();
    };
  }, [controller]);

  return <div ref={chartRef} style={{ width: '100%', height: 300 }} />;
}
