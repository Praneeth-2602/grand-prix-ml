'use client';

import React, { useEffect, useRef, useCallback } from 'react';
import * as echarts from 'echarts';

interface EChartProps {
  option: echarts.EChartsOption;
  className?: string;
  style?: React.CSSProperties;
  height?: number | string;
}

export function EChart({ option, className = '', style = {}, height = 300 }: EChartProps) {
  const chartRef = useRef<HTMLDivElement>(null);

  const updateChart = useCallback(() => {
    const node = chartRef.current;
    if (!node) return;
    try {
      const instance = echarts.getInstanceByDom(node) || echarts.init(node);
      instance.setOption(option, true);
      instance.resize();
    } catch {
      // Gracefully skip canvas rendering in environments without 2D context (e.g. jsdom)
    }
  }, [option]);

  useEffect(() => {
    const node = chartRef.current;
    if (!node) return;
    let instance: echarts.ECharts | null = null;
    try {
      instance = echarts.init(node);
      instance.setOption(option);
      window.addEventListener('resize', updateChart);
    } catch {
      // Gracefully skip canvas rendering in environments without 2D context (e.g. jsdom)
    }
    return () => {
      window.removeEventListener('resize', updateChart);
      try {
        instance?.dispose();
      } catch {
        // Ignore dispose errors in headless environments without 2D canvas
      }
    };
  }, []);

  useEffect(() => {
    updateChart();
  }, [updateChart]);

  return (
    <div
      ref={chartRef}
      className={className}
      style={{ height, width: '100%', ...style }}
    />
  );
}
