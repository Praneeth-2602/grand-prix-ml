'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  HomeIcon,
  PlayCircleIcon,
  CircleStackIcon,
  CpuChipIcon,
  BoltIcon,
  ChartBarIcon,
  MapIcon,
} from '@heroicons/react/24/outline';
import { tyreApi, strategyApi, platformApi } from '@/lib/api';
import { isFixtureMode } from '@/lib/replay/fixtures';

const NAV_ITEMS = [
  { href: '/', label: 'Overview', icon: HomeIcon },
  { href: '/replay', label: 'Replay', icon: PlayCircleIcon },
  { href: '/tyre', label: 'Tyres', icon: CircleStackIcon },
  { href: '/strategy', label: 'Strategy', icon: CpuChipIcon },
  { href: '/inference', label: 'Inference', icon: BoltIcon },
  { href: '/mlops', label: 'MLOps', icon: ChartBarIcon },
  { href: '/tour', label: 'Tour', icon: MapIcon },
] as const;

type EngineHealth = {
  tyre: boolean;
  strategy: boolean;
  platform: boolean;
};

export function Nav() {
  const pathname = usePathname();
  const fixtureMode = isFixtureMode();
  const [health, setHealth] = useState<EngineHealth>({
    tyre: false,
    strategy: false,
    platform: false,
  });

  useEffect(() => {
    if (fixtureMode) return;
    let active = true;
    const probe = async () => {
      const [t, s, p] = await Promise.all([
        tyreApi.health(),
        strategyApi.health(),
        platformApi.health(),
      ]);
      if (!active) return;
      setHealth({
        tyre: t?.status === 'ok',
        strategy: s?.status === 'ok',
        platform: p?.status === 'ok',
      });
    };
    probe();
    const id = setInterval(probe, 15000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [fixtureMode]);

  const onlineCount = Object.values(health).filter(Boolean).length;

  return (
    <header className="sticky top-0 z-30 border-b border-f1-border bg-f1-dark/95 backdrop-blur-sm">
      <div className="max-w-[1440px] mx-auto px-4 md:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 shrink-0 no-underline hover:no-underline">
          <span className="inline-flex items-center justify-center px-2 py-1 rounded-sm bg-f1-red font-mono font-black text-white text-xs tracking-tighter">
            F1
          </span>
          <span className="hidden sm:inline text-sm font-semibold text-f1-text tracking-tight">
            Pit Wall
          </span>
        </Link>

        {/* Primary nav */}
        <nav aria-label="Primary" className="flex items-center gap-0.5 overflow-x-auto scrollbar-hide">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`${isActive ? 'f1-nav-link-active' : 'f1-nav-link'} no-underline hover:no-underline`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Compact engine status indicator */}
        <div className="hidden xl:flex items-center gap-2 shrink-0 pl-3 border-l border-f1-border text-[10px] font-mono">
          {[
            { key: 'DATA', ok: true, title: 'f1-data-engine' },
            { key: 'TYRE', ok: health.tyre, title: 'f1-tyre-engine (:8001)' },
            { key: 'STRAT', ok: health.strategy, title: 'f1-strategy-engine (:8002)' },
            { key: 'MLOPS', ok: health.platform, title: 'f1-platform (:8000)' },
          ].map((e) => (
            <span
              key={e.key}
              title={e.title}
              className="inline-flex items-center gap-1 text-f1-muted"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  e.key === 'DATA'
                    ? 'bg-emerald-500'
                    : e.ok
                    ? 'bg-emerald-500'
                    : 'bg-zinc-600'
                }`}
              />
              {e.key}
            </span>
          ))}
          <span className="ml-1 px-1.5 py-0.5 rounded bg-f1-surface border border-f1-border text-f1-muted">
            {fixtureMode ? 'SIM' : `${onlineCount}/3`}
          </span>
        </div>
      </div>
    </header>
  );
}
