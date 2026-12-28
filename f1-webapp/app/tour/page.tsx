import Link from 'next/link';
import {
  MapIcon,
  PlayCircleIcon,
  CircleStackIcon,
  CpuChipIcon,
  ChartBarIcon,
  ArrowRightIcon,
} from '@heroicons/react/24/outline';
import { Card } from '@/components/ui/Card';

const steps = [
  {
    area: 'Replay Studio',
    path: '/replay',
    color: '#38bdf8',
    icon: PlayCircleIcon,
    description:
      'Watch the race replay with an interactive 3D circuit, leaderboard, and commentary synced to the playhead.',
    feature: 'Fixture mode — full race history without a backend.',
  },
  {
    area: 'Tyre Lab',
    path: '/tyre',
    color: '#ef4444',
    icon: CircleStackIcon,
    description:
      'Inspect the 3D wear heatmap, compare production vs shadow degradation curves, and read the model card.',
    feature: 'Compound selector, degradation chart, model comparison.',
  },
  {
    area: 'Strategy Lab',
    path: '/strategy',
    color: '#f59e0b',
    icon: CpuChipIcon,
    description:
      'Build pit strategies on the 3D optimization surface, check undercut probabilities, and compare side by side.',
    feature: 'Shareable ?strategy= URLs and backtest calibration.',
  },
  {
    area: 'MLOps Console',
    path: '/mlops',
    color: '#10b981',
    icon: ChartBarIcon,
    description:
      'Monitor the 3D topology, model versions, drift alerts, performance, pipeline gates, and system health.',
    feature: 'Live mode, registry, drift timeline, 2026 drift study.',
  },
];

export default function Tour() {
  return (
    <div className="space-y-6">
      <div className="f1-page-header">
        <div className="flex items-center gap-2.5">
          <MapIcon className="w-7 h-7 text-cyan-400" aria-hidden="true" />
          <h1 className="f1-page-title text-gradient">Guided Tour</h1>
        </div>
        <p className="f1-page-subtitle">
          A scripted path from data to model to decision to monitored service — works in fixture mode without any backend.
        </p>
      </div>

      <Card>
        <div className="f1-card-title text-base font-semibold mb-6">Tour path</div>
        <div className="space-y-6">
          {steps.map((step, i) => {
            const Icon = step.icon;
            return (
              <div
                key={step.area}
                className="flex gap-4 items-start pb-6 border-b border-f1-border/70 last:pb-0 last:border-0"
              >
                <div
                  className="flex items-center justify-center w-10 h-10 rounded-xl shrink-0 border"
                  style={{
                    backgroundColor: `${step.color}18`,
                    borderColor: `${step.color}50`,
                    color: step.color,
                  }}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap justify-between items-center gap-2 mb-1.5">
                    <Link
                      href={step.path}
                      className="text-base font-bold text-f1-text hover:text-cyan-300 inline-flex items-center gap-1.5 no-underline hover:no-underline"
                    >
                      <span className="font-mono text-xs text-f1-muted">0{i + 1}</span>
                      {step.area}
                      <ArrowRightIcon className="w-4 h-4 text-f1-accent" aria-hidden="true" />
                    </Link>
                    <span className="text-[11px] font-mono text-f1-muted bg-f1-dark/70 px-2.5 py-0.5 rounded-full border border-f1-border">
                      {step.path}
                    </span>
                  </div>
                  <p className="text-sm text-f1-text/90 mb-1">{step.description}</p>
                  <div className="text-xs text-f1-muted">{step.feature}</div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <div className="text-xs font-mono font-bold tracking-wider text-amber-300 mb-1.5">
          Fixture mode
        </div>
        <p className="text-xs text-f1-muted">
          All tour areas run on the 2024 Monaco fixture dataset. No backend connection required — open any link above to explore.
        </p>
      </Card>
    </div>
  );
}
