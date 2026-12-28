'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  PlayCircleIcon,
  CircleStackIcon,
  CpuChipIcon,
  BoltIcon,
  ChartBarIcon,
  MapIcon,
  ArrowRightIcon,
} from '@heroicons/react/24/outline';
import { EnginePipeline3D } from '@/components/three/EnginePipeline3D';
import { Badge } from '@/components/ui/Badge';
import { isFixtureMode } from '@/lib/replay/fixtures';

const ENGINES = [
  {
    id: '01',
    repo: 'f1-data-engine',
    title: 'Replay Studio',
    href: '/replay',
    port: 'DuckDB • Parquet',
    icon: PlayCircleIcon,
    description:
      '3D Monaco diorama with elevation, kerbs, tunnel, harbor, and a full 25-lap auto-looping race replay.',
    tag: 'Replay',
  },
  {
    id: '02',
    repo: 'f1-tyre-engine',
    title: 'Tyre Lab',
    href: '/tyre',
    port: 'API :8001',
    icon: CircleStackIcon,
    description:
      'Matte Pirelli-style 3D wheel assembly, glowing brake disc, wear/temp degradation surface, and lap-time inference.',
    tag: 'Modeling',
  },
  {
    id: '03',
    repo: 'f1-strategy-engine',
    title: 'Strategy Lab',
    href: '/strategy',
    port: 'API :8002',
    icon: CpuChipIcon,
    description:
      '3D pit-window landscape, Monte Carlo race simulation, undercut probability, and shareable strategy URLs.',
    tag: 'Simulation',
  },
  {
    id: '04',
    repo: 'f1-platform',
    title: 'MLOps Console',
    href: '/mlops',
    port: 'API :8000',
    icon: ChartBarIcon,
    description:
      'Live pipeline topology from Kafka to MLflow, model registry, drift alerts, shadow MAE, and retraining gates.',
    tag: 'Platform',
  },
] as const;

const QUICK_FLOWS = [
  {
    href: '/inference',
    title: 'Inference Workbench',
    desc: 'Drive Tyre (:8001) and Strategy (:8002) side by side with live 3D feedback.',
    icon: BoltIcon,
  },
  {
    href: '/tour',
    title: 'Guided 4-Engine Tour',
    desc: 'Walk step by step from raw OpenF1 telemetry to deployed, monitored models.',
    icon: MapIcon,
  },
] as const;

export default function Home() {
  const router = useRouter();
  const fixtureMode = isFixtureMode();

  return (
    <div className="space-y-8">
      {/* Editorial Pit Wall Hero */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-5 flex flex-col justify-between gap-6 p-6 md:p-8 rounded-lg border border-f1-border bg-f1-panel">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 flex-wrap">
              <Badge variant={fixtureMode ? 'fixtures' : 'live'}>
                {fixtureMode ? 'Simulation mode' : 'Live cluster'}
              </Badge>
              <span className="f1-chip">2024 Monaco GP</span>
            </div>

            <h1 className="text-3xl md:text-4xl font-bold tracking-tight leading-tight text-white">
              F1 Pit Wall
            </h1>

            <p className="text-sm text-f1-muted leading-relaxed">
              Interactive engineering workbench uniting all four repositories: race telemetry replay,
              tyre degradation modeling, Monte Carlo strategy simulation, and production MLOps monitoring.
            </p>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 border-t border-f1-border pt-4">
              <div>
                <div className="text-[10px] font-mono text-f1-muted uppercase">Engines</div>
                <div className="text-xl font-bold font-mono text-white mt-0.5">4</div>
              </div>
              <div>
                <div className="text-[10px] font-mono text-f1-muted uppercase">Laps</div>
                <div className="text-xl font-bold font-mono text-white mt-0.5">25</div>
              </div>
              <div>
                <div className="text-[10px] font-mono text-f1-muted uppercase">Drivers</div>
                <div className="text-xl font-bold font-mono text-white mt-0.5">5</div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link href="/replay" className="f1-btn-primary no-underline hover:no-underline">
                Open Replay Studio
                <ArrowRightIcon className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link href="/inference" className="f1-btn-racing no-underline hover:no-underline">
                Inference Lab
              </Link>
            </div>
          </div>
        </div>

        <div className="xl:col-span-7">
          <EnginePipeline3D
            height={390}
            onSelectEngine={(href) => router.push(href)}
          />
        </div>
      </section>

      {/* Four Engine Cards */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-2 border-b border-f1-border">
          <div>
            <h2 className="text-lg font-bold text-white">Engines</h2>
            <p className="text-xs text-f1-muted mt-0.5">
              Standalone demo mode works immediately; connect backends to switch to live API telemetry.
            </p>
          </div>
          <span className="text-[11px] font-mono text-f1-muted">Select a module</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {ENGINES.map((engine) => {
            const Icon = engine.icon;
            return (
              <Link
                key={engine.id}
                href={engine.href}
                className="group f1-card flex flex-col justify-between no-underline hover:no-underline hover:border-[#3e3e4f]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="w-9 h-9 rounded-md bg-f1-surface border border-f1-border text-f1-text group-hover:text-f1-red group-hover:border-f1-red/40 flex items-center justify-center transition-colors">
                      <Icon className="w-4.5 h-4.5" aria-hidden="true" />
                    </div>
                    <span className="f1-chip">{engine.tag}</span>
                  </div>

                  <div className="text-[10px] font-mono uppercase tracking-widest text-f1-muted">
                    {engine.id} • {engine.repo}
                  </div>
                  <h3 className="text-base font-bold text-white mt-1">
                    {engine.title}
                  </h3>
                  <p className="text-xs text-f1-muted leading-relaxed mt-2">
                    {engine.description}
                  </p>
                </div>

                <div className="flex items-center justify-between mt-5 pt-3 border-t border-f1-border text-xs">
                  <span className="font-mono text-[11px] text-f1-muted">{engine.port}</span>
                  <span className="inline-flex items-center gap-1 font-medium text-white group-hover:text-f1-red transition-colors">
                    Open
                    <ArrowRightIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Secondary quick flows */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {QUICK_FLOWS.map((flow) => {
          const Icon = flow.icon;
          return (
            <Link
              key={flow.href}
              href={flow.href}
              className="group f1-card flex items-center justify-between gap-4 no-underline hover:no-underline hover:border-[#3e3e4f]"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-md bg-f1-surface border border-f1-border text-f1-text group-hover:text-f1-red flex items-center justify-center shrink-0 transition-colors">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-white">{flow.title}</div>
                  <div className="text-xs text-f1-muted mt-0.5 truncate">{flow.desc}</div>
                </div>
              </div>
              <ArrowRightIcon className="w-4 h-4 text-f1-muted group-hover:text-f1-red shrink-0 transition-colors" aria-hidden="true" />
            </Link>
          );
        })}
      </section>
    </div>
  );
}
