'use client';

import { useEffect, useRef, useState } from 'react';
import type { PlaybackController } from '@/lib/replay/playback';
import { loadFixture } from '@/lib/replay/fixtures';
import { teamColors } from '@/design/tokens';
import * as echarts from 'echarts';

interface DriverComparisonProps {
  controller: PlaybackController;
}

/**
 * DriverComparison: pick two drivers and overlay their position/gap
 * traces across laps. Built on ECharts, synced to the playhead.
 */
export function DriverComparison({ controller }: DriverComparisonProps) {
  const chartRef = useRef<HTMLDivElement>(null);
  const [driverA, setDriverA] = useState<string>(dataDrivers()[0].id);
  const [driverB, setDriverB] = useState<string>(dataDrivers()[1].id);

  function dataDrivers() {
    return loadFixture().drivers;
  }

  useEffect(() => {
    const container = chartRef.current;
    if (!container) return;

    const chart = echarts.init(container);
    const data = loadFixture();
    const laps = data.laps.map((l) => l.lap);

    const update = () => {
      const series = [driverA, driverB]
        .filter(Boolean)
        .map((driverId) => {
          const driver = data.drivers.find((d) => d.id === driverId);
          const positions = data.laps.map((lapEntry) => {
            const pos = lapEntry.drivers[driverId as string];
            return pos ? pos.position : null;
          });
          return {
            name: driverId,
            type: 'line' as const,
            data: positions,
            itemStyle: { color: teamColors[driverId] },
          };
        });

      chart.setOption({
        title: { text: 'Driver Comparison', left: 'center', textStyle: { color: '#fff' } },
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
          inverse: true,
          axisLabel: { color: '#9ca3af' },
          axisLine: { lineStyle: { color: '#374151' } },
        },
        series,
        grid: { left: 60, right: 40, top: 60, bottom: 60 },
        backgroundColor: 'transparent',
        textStyle: { color: '#fff' },
      });
    };

    update();
    controller.on('lap', update);

    return () => {
      controller.off('lap', update);
      chart.dispose();
    };
  }, [controller, driverA, driverB]);

  return (
    <div style={{ width: '100%', height: 320, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <label style={{ color: '#9ca3af', fontSize: 12, fontWeight: 600 }}>Driver A</label>
        <select
          value={driverA}
          onChange={(e) => setDriverA(e.target.value)}
          style={{
            padding: '4px 8px',
            borderRadius: 4,
            border: '1px solid #374151',
            background: '#1f2937',
            color: '#fff',
            fontSize: 12,
          }}
        >
          {dataDrivers().map((d) => (
            <option key={d.id} value={d.id}>
              {d.id}
            </option>
          ))}
        </select>
        <label style={{ color: '#9ca3af', fontSize: 12, fontWeight: 600 }}>Driver B</label>
        <select
          value={driverB}
          onChange={(e) => setDriverB(e.target.value)}
          style={{
            padding: '4px 8px',
            borderRadius: 4,
            border: '1px solid #374151',
            background: '#1f2937',
            color: '#fff',
            fontSize: 12,
          }}
        >
          {dataDrivers().map((d) => (
            <option key={d.id} value={d.id}>
              {d.id}
            </option>
          ))}
        </select>
      </div>
      <div ref={chartRef} style={{ flex: 1, width: '100%' }} />
    </div>
  );
}
