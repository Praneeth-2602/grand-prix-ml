'use client';

import { useState } from 'react';
import * as echarts from 'echarts';
import { Card, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { EChart } from '@/components/ui/EChart';

const DRIFT_STUDY = {
  title: '2026 Drift Study — Tyre Degradation Model',
  summary:
    'Over the 2026 season to date, the production tyre degradation model has drifted from the shadow baseline on soft-compound stints after age 14. The drift alert fired at the 2026 Bahrain round (feature: tyre_degradation, drift: 0.19). Retraining run RT-2026-06 is in canary evaluation.',
  maeByRace: [
    { race: '2026 Bahrain', production: 0.51, shadow: 0.44, delta: 0.07 },
    { race: '2026 Jeddah', production: 0.49, shadow: 0.45, delta: 0.04 },
    { race: '2026 Melbourne', production: 0.46, shadow: 0.43, delta: 0.03 },
    { race: '2026 Suzuka', production: 0.50, shadow: 0.46, delta: 0.04 },
  ],
  driftByCompound: [
    { compound: 'SOFT', feature: 'degradation_curve', drift: 0.19, alert: true },
    { compound: 'MEDIUM', feature: 'degradation_curve', drift: 0.06, alert: false },
    { compound: 'HARD', feature: 'degradation_curve', drift: 0.03, alert: false },
  ],
};

export default function DriftStudy() {
  const [expanded, setExpanded] = useState<boolean>(false);

  const maeChartOption: echarts.EChartsOption = {
    backgroundColor: '#111827',
    textStyle: { color: '#9ca3af', fontSize: 11 },
    tooltip: { trigger: 'axis' },
    grid: { left: 70, right: 30, top: 40, bottom: 60 },
    xAxis: {
      type: 'category',
      data: DRIFT_STUDY.maeByRace.map((r) => r.race),
      axisLine: { lineStyle: { color: '#374151' } },
      axisLabel: { color: '#9ca3af', rotate: 20 },
    },
    yAxis: {
      type: 'value',
      name: 'MAE',
      axisLine: { lineStyle: { color: '#374151' } },
      axisLabel: { color: '#9ca3af' },
    },
    series: [
      {
        name: 'Production',
        type: 'bar',
        data: DRIFT_STUDY.maeByRace.map((r) => r.production),
        itemStyle: { color: '#ef4444' },
      },
      {
        name: 'Shadow',
        type: 'bar',
        data: DRIFT_STUDY.maeByRace.map((r) => r.shadow),
        itemStyle: { color: '#22c55e' },
      },
    ],
  };

  const driftChartOption: echarts.EChartsOption = {
    backgroundColor: '#111827',
    textStyle: { color: '#9ca3af', fontSize: 11 },
    tooltip: { trigger: 'axis' },
    grid: { left: 70, right: 30, top: 40, bottom: 50 },
    xAxis: {
      type: 'category',
      data: DRIFT_STUDY.driftByCompound.map((d) => d.compound),
      axisLine: { lineStyle: { color: '#374151' } },
      axisLabel: { color: '#9ca3af' },
    },
    yAxis: {
      type: 'value',
      name: 'Drift',
      axisLine: { lineStyle: { color: '#374151' } },
      axisLabel: { color: '#9ca3af' },
      min: 0,
    },
    series: [
      {
        name: 'Drift',
        type: 'bar',
        data: DRIFT_STUDY.driftByCompound.map((d) => d.drift),
        itemStyle: {
          color: (params: any) =>
            DRIFT_STUDY.driftByCompound[params.dataIndex].alert ? '#ef4444' : '#22c55e',
        },
        emphasis: { focus: 'series' },
        markLine: {
          silent: true,
          data: [{ yAxis: 0.15, label: { formatter: 'Alert threshold (0.15)', position: 'insideEndTop', color: '#ef4444' } }],
          lineStyle: { type: 'dashed', color: '#ef4444', width: 1 },
        },
      },
    ],
  };

  return (
    <main className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-f1-text">{DRIFT_STUDY.title}</h1>
          <p className="text-f1-muted text-sm">{DRIFT_STUDY.summary}</p>
        </div>
        <a href="/mlops" className="f1-nav-link text-sm px-3 py-2">
          ← Back to MLOps Console
        </a>
      </div>

      <Card>
        <CardHeader title={DRIFT_STUDY.title} subtitle="Expand for alert details and remediation" />
        <div className="flex items-center gap-2 mb-3">
          <button
            onClick={() => setExpanded(!expanded)}
            className="f1-nav-link text-xs px-3 py-2"
          >
            {expanded ? 'Hide details' : 'Show details'}
          </button>
          {expanded && (
            <div className="font-mono text-xs text-f1-muted space-y-1">
              <div>Alert fired: 2026 Bahrain — tyre_degradation drift 0.19 (threshold 0.15)</div>
              <div>Retraining: RT-2026-06 — canary evaluation, gate pending</div>
              <div>Recommendation: promote shadow to production after 2 more clean races</div>
            </div>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader title="Production vs Shadow MAE by race" subtitle="Lower is better" />
          <EChart option={maeChartOption} height={300} />
        </Card>
        <Card>
          <CardHeader title="Feature-level drift by compound" subtitle="Alert threshold: 0.15" />
          <EChart option={driftChartOption} height={300} />
        </Card>
      </div>

      <Card>
        <CardHeader title="Drift events" subtitle="Compound-level drift details" />
        <div className="f1-table overflow-x-auto">
          <table className="f1-table-wrap">
            <thead>
              <tr>
                <th>Compound</th>
                <th>Feature</th>
                <th>Drift</th>
                <th>Alert</th>
              </tr>
            </thead>
            <tbody>
              {DRIFT_STUDY.driftByCompound.map((d) => (
                <tr key={d.compound}>
                  <td className="font-mono text-xs">{d.compound}</td>
                  <td className="font-mono text-xs text-f1-muted">{d.feature}</td>
                  <td className="font-mono text-xs">{d.drift}</td>
                    <td>
                      <Badge
                        variant={d.alert ? 'danger' : 'success'}
                      >
                        {d.alert ? 'Fired' : '—'}
                      </Badge>
                    </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="f1-card">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs font-bold tracking-wider text-f1-accent">Fixture mode</span>
        </div>
        <p className="text-xs text-f1-muted">
          Drift study computed from fixture data. Connect live backends to see real-time drift telemetry.
        </p>
      </div>
    </main>
  );
}
