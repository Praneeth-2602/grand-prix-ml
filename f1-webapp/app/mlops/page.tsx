'use client';

import { useState, useEffect, useCallback } from 'react';
import { ChartBarIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import type * as echarts from 'echarts';
import { Card, CardHeader } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Badge } from '@/components/ui/Badge';
import { EChart } from '@/components/ui/EChart';
import { MlopsTopology3D } from '@/components/three/MlopsTopology3D';
import { platformApi } from '@/lib/api';

const PLATFORM_API_URL = process.env.NEXT_PUBLIC_PLATFORM_API_URL ?? 'http://localhost:8000';

async function fetchJson(path: string): Promise<any> {
  try {
    const res = await fetch(`${PLATFORM_API_URL}${path}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

const FIXTURE_MODELS = [
  { version: 'v1.0', stage: 'Production', metrics: { mae: 0.45 }, dataset_version: 'ds-2024-monaco', promoted: '2026-01-15' },
  { version: 'v1.1', stage: 'Staging', metrics: { mae: 0.38 }, dataset_version: 'ds-2024-monaco+2025-bahrain', promoted: '—' },
  { version: 'v1.2', stage: 'Canary', metrics: { mae: 0.35 }, dataset_version: 'ds-2025-season', promoted: '—' },
];

const FIXTURE_DRIFT = [
  { race: '2024 Monaco', feature: 'tyre_degradation', drift: 0.12, alert: true, date: '2024-05-26' },
  { race: '2024 Silverstone', feature: 'pit_loss', drift: 0.04, alert: false, date: '2024-07-07' },
  { race: '2025 Bahrain', feature: 'overtaking_model', drift: 0.19, alert: true, date: '2025-03-02' },
  { race: '2025 Monaco', feature: 'tyre_degradation', drift: 0.08, alert: false, date: '2025-05-25' },
];

const FIXTURE_PERFORMANCE = [
  { run: 1, production: 0.52, shadow: 0.48 },
  { run: 2, production: 0.49, shadow: 0.45 },
  { run: 3, production: 0.45, shadow: 0.41 },
  { run: 4, production: 0.42, shadow: 0.39 },
  { run: 5, production: 0.38, shadow: 0.36 },
];

const FIXTURE_PIPELINE = [
  { run: 'RT-2026-04', status: 'Passed', gate: 'Promoted to Production', date: '2026-01-15' },
  { run: 'RT-2026-05', status: 'Passed', gate: 'Promoted to Staging', date: '2026-02-10' },
  { run: 'RT-2026-06', status: 'Running', gate: 'Canary evaluation', date: '2026-03-01' },
];

const FIXTURE_HEALTH = [
  { component: 'Data consumer', lag: '12s', latency: '45ms', errors: 0 },
  { component: 'Tyre model', lag: '—', latency: '12ms', errors: 0 },
  { component: 'Strategy model', lag: '—', latency: '8ms', errors: 2 },
  { component: 'Platform API', lag: '3s', latency: '67ms', errors: 0 },
];

type Tab = 'live' | 'registry' | 'drift' | 'performance' | 'pipeline' | 'health';

const TABS: { key: Tab; label: string }[] = [
  { key: 'live', label: 'Live mode' },
  { key: 'registry', label: 'Registry' },
  { key: 'drift', label: 'Drift timeline' },
  { key: 'performance', label: 'Performance' },
  { key: 'pipeline', label: 'Pipeline' },
  { key: 'health', label: 'System health' },
];

export default function MLOpsConsole() {
  const [activeTab, setActiveTab] = useState<Tab>('live');
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [models, setModels] = useState<any[]>(FIXTURE_MODELS);
  const [driftEvents, setDriftEvents] = useState<any[]>(FIXTURE_DRIFT);
  const [performance, setPerformance] = useState<any[]>(FIXTURE_PERFORMANCE);
  const [pipelineRuns, setPipelineRuns] = useState<any[]>(FIXTURE_PIPELINE);
  const [systemHealth, setSystemHealth] = useState<any[]>(FIXTURE_HEALTH);
  const [liveState, setLiveState] = useState<any>(null);

  const refresh = useCallback(async () => {
    const health = await fetchJson('/v1/health');
    setBackendOnline(health?.status === 'ok');

    const m = await platformApi.models();
    if (m?.models && Array.isArray(m.models)) setModels(m.models);

    const d = await fetchJson('/v1/monitoring/drift');
    if (d?.drift) setDriftEvents(d.drift);

    const p = await fetchJson('/v1/monitoring/performance');
    if (p?.performance) setPerformance(p.performance);

    const r = await fetchJson('/v1/pipeline/runs');
    if (r?.runs) setPipelineRuns(r.runs);

    const h = await fetchJson('/v1/monitoring/health');
    if (h) {
      const healthData = Array.isArray(h) ? h : h.components ? h.components : null;
      if (healthData) setSystemHealth(healthData);
    }

    const ls = await platformApi.liveState('current');
    if (ls) setLiveState(ls);
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 10000);
    return () => clearInterval(id);
  }, [refresh]);

  const driftChartOption: echarts.EChartsOption = {
    backgroundColor: 'transparent',
    textStyle: { color: '#94a3b8', fontSize: 11 },
    tooltip: { trigger: 'axis' },
    grid: { left: 55, right: 25, top: 35, bottom: 40 },
    xAxis: {
      type: 'category',
      data: driftEvents.map((d) => d.race),
      axisLine: { lineStyle: { color: '#1f2a42' } },
      axisLabel: { color: '#94a3b8' },
    },
    yAxis: {
      type: 'value',
      name: 'Drift',
      axisLine: { lineStyle: { color: '#1f2a42' } },
      axisLabel: { color: '#94a3b8' },
      splitLine: { lineStyle: { color: '#1f2a4255' } },
      min: 0,
    },
    series: [
      {
        name: 'Drift',
        type: 'line',
        smooth: true,
        data: driftEvents.map((d) => d.drift),
        itemStyle: { color: '#38bdf8' },
        lineStyle: { color: '#38bdf8', width: 2.5 },
        areaStyle: { color: 'rgba(56,189,248,0.12)' },
        markLine: {
          silent: true,
          data: [{ yAxis: 0.15, label: { formatter: 'Alert (0.15)', position: 'insideEndTop', color: '#ef4444' } }],
          lineStyle: { type: 'dashed', color: '#ef4444', width: 1.5 },
        },
      },
    ],
  };

  const performanceChartOption: echarts.EChartsOption = {
    backgroundColor: 'transparent',
    textStyle: { color: '#94a3b8', fontSize: 11 },
    tooltip: { trigger: 'axis' },
    legend: { top: 4, textStyle: { color: '#cbd5e1' } },
    grid: { left: 60, right: 25, top: 40, bottom: 40 },
    xAxis: {
      type: 'category',
      data: performance.map((p) => `Run ${p.run}`),
      axisLine: { lineStyle: { color: '#1f2a42' } },
      axisLabel: { color: '#94a3b8' },
    },
    yAxis: {
      type: 'value',
      name: 'MAE',
      axisLine: { lineStyle: { color: '#1f2a42' } },
      axisLabel: { color: '#94a3b8' },
      splitLine: { lineStyle: { color: '#1f2a4255' } },
    },
    series: [
      {
        name: 'Production',
        type: 'line',
        smooth: true,
        data: performance.map((p) => p.production),
        itemStyle: { color: '#ef4444' },
        lineStyle: { color: '#ef4444', width: 2.5 },
      },
      {
        name: 'Shadow',
        type: 'line',
        smooth: true,
        data: performance.map((p) => p.shadow),
        itemStyle: { color: '#10b981' },
        lineStyle: { color: '#10b981', width: 2.5 },
      },
    ],
  };

  const alertCount = driftEvents.filter((d) => d.alert).length;
  const productionModel = models.find((m) => m.stage === 'Production');
  const latestPipeline = pipelineRuns[0] ?? { status: '—', gate: '—' };

  return (
    <div className="space-y-6">
      <div className="f1-page-header flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <ChartBarIcon className="w-7 h-7 text-emerald-400" aria-hidden="true" />
            <h1 className="f1-page-title text-gradient">MLOps Console</h1>
          </div>
          <p className="f1-page-subtitle">
            Monitor model versions, drift alerts, shadow performance, retraining pipelines, and system health.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant={backendOnline === true ? 'live' : 'fixtures'}>
            {backendOnline === true ? 'Live mode' : 'Fixture mode'}
          </Badge>
          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 font-mono"
          >
            <ArrowPathIcon className="w-3.5 h-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {/* 3D MLOps Topology */}
      <MlopsTopology3D alertCount={alertCount} height={290} />

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard value={models.length} label="Models" delta="Production live" trend="neutral" />
        <StatCard
          value={productionModel ? productionModel.metrics.mae : '—'}
          label="Production MAE"
          delta={`v${productionModel?.version ?? '—'}`}
          trend="neutral"
        />
        <StatCard
          value={alertCount}
          label="Drift alerts"
          delta={alertCount > 0 ? 'Review needed' : 'All clear'}
          trend={alertCount > 0 ? 'down' : 'up'}
        />
        <StatCard value={latestPipeline.status} label="Last pipeline run" delta={latestPipeline.gate} trend="neutral" />
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto scrollbar-hide border-b border-f1-border pb-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === t.key
                ? 'border-sky-400/50 text-cyan-300 bg-sky-400/15'
                : 'border-transparent bg-transparent text-f1-muted hover:text-f1-text hover:bg-f1-surface'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'live' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card>
            <CardHeader title="Replay speed" subtitle="Control playback" />
            <div className="flex gap-2">
              {[1, 5, 10, 20, 60].map((s) => (
                <button key={s} type="button" className="flex-1 py-2 text-xs font-mono">
                  {s}x
                </button>
              ))}
            </div>
          </Card>
          <Card>
            <CardHeader title="Strategy recommendation" subtitle="Current race state" />
            <div className="bg-f1-dark/60 rounded-lg border border-f1-border p-3.5">
              <div className="text-xs text-f1-muted mb-1 font-mono">Pit on lap 18 → HARD (undercut 68%)</div>
              <div className="text-base font-bold text-cyan-300">Undercut opportunity</div>
            </div>
          </Card>
          <Card>
            <CardHeader title="Event log" subtitle="Tagged with model version" />
            <div className="font-mono text-[11px] text-f1-muted space-y-1.5 max-h-48 overflow-y-auto">
              <div>Lap 5 — Pit: VER → MEDIUM [tyre-model v1.0]</div>
              <div>Lap 9 — Undercut: VER vs NOR [strategy v1.0]</div>
              <div>Lap 12 — Safety car deployed [platform v1.0]</div>
              <div>Lap 18 — Undercut: NOR vs LEC [strategy v1.1]</div>
              <div>Lap 22 — Pit: LEC → HARD [tyre-model v1.0]</div>
            </div>
          </Card>
          {liveState && (
            <Card className="lg:col-span-3">
              <CardHeader title="Live session state" subtitle={liveState.session ?? 'current'} />
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs font-mono">
                <div className="bg-f1-dark/60 border border-f1-border rounded-lg p-3">
                  <div className="text-f1-muted uppercase text-[10px]">Session</div>
                  <div className="mt-1">{liveState.session ?? '—'}</div>
                </div>
                <div className="bg-f1-dark/60 border border-f1-border rounded-lg p-3">
                  <div className="text-f1-muted uppercase text-[10px]">Lap</div>
                  <div className="mt-1">{liveState.lap ?? '—'}</div>
                </div>
                <div className="bg-f1-dark/60 border border-f1-border rounded-lg p-3">
                  <div className="text-f1-muted uppercase text-[10px]">Status</div>
                  <div className="mt-1">{liveState.status ?? '—'}</div>
                </div>
                <div className="bg-f1-dark/60 border border-f1-border rounded-lg p-3">
                  <div className="text-f1-muted uppercase text-[10px]">Updated</div>
                  <div className="mt-1">{liveState.updated_at ?? '—'}</div>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      {activeTab === 'registry' && (
        <Card>
          <CardHeader title="Model registry" subtitle="Registered model versions and stages" />
          <div className="f1-table">
            <table className="f1-table-wrap">
              <thead>
                <tr>
                  <th>Version</th>
                  <th>Stage</th>
                  <th>MAE</th>
                  <th>Dataset</th>
                  <th>Promoted</th>
                </tr>
              </thead>
              <tbody>
                {models.map((m) => (
                  <tr key={m.version}>
                    <td className="font-mono text-xs">{m.version}</td>
                    <td>
                      <Badge
                        variant={m.stage === 'Production' ? 'success' : m.stage === 'Staging' ? 'neutral' : 'fixtures'}
                      >
                        {m.stage}
                      </Badge>
                    </td>
                    <td className="font-mono text-xs">{m.metrics?.mae ?? '—'}</td>
                    <td className="text-xs">{m.dataset_version ?? '—'}</td>
                    <td className="font-mono text-xs">{m.promoted ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {activeTab === 'drift' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card className="lg:col-span-2">
            <CardHeader title="Drift timeline" subtitle="Feature drift over time (alert threshold: 0.15)" />
            <EChart option={driftChartOption} height={280} />
          </Card>
          <Card>
            <CardHeader title="Alert summary" subtitle="Recent drift events" />
            <div className="space-y-2.5">
              {driftEvents.map((d) => (
                <div
                  key={d.race + d.date}
                  className="flex items-center justify-between p-3 rounded-lg border border-f1-border bg-f1-dark/60"
                >
                  <div>
                    <div className="text-sm font-semibold text-f1-text">{d.race}</div>
                    <div className="text-[11px] text-f1-muted font-mono">{d.feature}</div>
                  </div>
                  <div className="text-right font-mono">
                    <div className={`text-xs font-bold ${d.alert ? 'text-red-400' : 'text-emerald-400'}`}>
                      {d.alert ? 'Fired' : 'OK'}
                    </div>
                    <div className="text-xs text-f1-muted">{d.drift}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'performance' && (
        <Card>
          <CardHeader title="Performance — Production vs Shadow" subtitle="MAE over retraining runs" />
          <EChart option={performanceChartOption} height={320} />
        </Card>
      )}

      {activeTab === 'pipeline' && (
        <Card>
          <CardHeader title="Retraining pipeline" subtitle="Gated retraining runs" />
          <div className="f1-table">
            <table className="f1-table-wrap">
              <thead>
                <tr>
                  <th>Run</th>
                  <th>Status</th>
                  <th>Gate</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {pipelineRuns.map((r) => (
                  <tr key={r.run}>
                    <td className="font-mono text-xs">{r.run}</td>
                    <td>
                      <Badge
                        variant={r.status === 'Passed' ? 'success' : r.status === 'Running' ? 'fixtures' : 'danger'}
                      >
                        {r.status}
                      </Badge>
                    </td>
                    <td className="text-xs font-mono">{r.gate}</td>
                    <td className="font-mono text-xs">{r.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 text-xs text-f1-muted">
            Guarded promote/rollback disabled in demo mode.
          </div>
        </Card>
      )}

      {activeTab === 'health' && (
        <Card>
          <CardHeader title="System health" subtitle="Component lag, latency and error counts" />
          <div className="f1-table">
            <table className="f1-table-wrap">
              <thead>
                <tr>
                  <th>Component</th>
                  <th>Lag</th>
                  <th>Latency</th>
                  <th>Errors</th>
                </tr>
              </thead>
              <tbody>
                {systemHealth.map((h) => (
                  <tr key={h.component}>
                    <td className="text-sm">{h.component}</td>
                    <td className="font-mono text-xs">{h.lag}</td>
                    <td className="font-mono text-xs">{h.latency}</td>
                    <td className={`font-mono text-xs ${h.errors > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                      {h.errors}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card>
        <div className="text-xs font-mono font-bold tracking-wider text-cyan-300 mb-2">
          2026 Drift Study
        </div>
        <a
          href="/mlops/drift-study"
          className="text-sm text-f1-accent hover:underline inline-flex items-center gap-1 font-mono"
        >
          → View 2026 drift study report with interactive charts
        </a>
      </Card>
    </div>
  );
}
