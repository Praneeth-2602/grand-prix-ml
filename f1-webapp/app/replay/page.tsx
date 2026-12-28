'use client';

import { useEffect, useRef, useState } from 'react';
import { PlayCircleIcon, CubeTransparentIcon } from '@heroicons/react/24/outline';
import { PlaybackController } from '@/lib/replay/playback';
import { Card, CardHeader } from '@/components/ui/Card';
import { loadFixture } from '@/lib/replay/fixtures';
import { FixtureBanner } from '@/components/replay/FixtureBanner';
import { Circuit3D } from '@/components/three/Circuit3D';
import { TrackMap } from '@/components/replay/TrackMap';
import { Playhead } from '@/components/replay/Playhead';
import { Leaderboard } from '@/components/replay/Leaderboard';
import { CommentaryLog } from '@/components/replay/CommentaryLog';
import { UndercutTheater } from '@/components/replay/UndercutTheater';
import { DriftTheater } from '@/components/replay/DriftTheater';
import { GapChart } from '@/components/replay/GapChart';
import { PositionChart } from '@/components/replay/PositionChart';
import { StintStrip } from '@/components/replay/StintStrip';
import { DriverComparison } from '@/components/replay/DriverComparison';
import { prefersReducedMotion } from '@/lib/render3d';

export default function ReplayStudio() {
  const fixture = loadFixture();
  const totalLaps = fixture.laps.length;
  const [controller] = useState(() => {
    const c = new PlaybackController(fixture);
    c.play(); // Auto-start full race loop
    return c;
  });

  const [currentLap, setCurrentLap] = useState(controller.currentLap);
  const [lapProgress, setLapProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(controller.isPlaying);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const progressRef = useRef(0);

  // Subscribe to controller lap seeks (scrubber / external)
  useEffect(() => {
    const onLap = (lap: number) => {
      setCurrentLap(lap);
    };
    controller.on('lap', onLap);
    return () => controller.off('lap', onLap);
  }, [controller]);

  // Continuous full-race playback loop: Lap 1 -> Lap 2 -> ... -> totalLaps -> loop back to Lap 1
  useEffect(() => {
    if (!isPlaying || prefersReducedMotion()) return;

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.1);
      lastTs = now;

      // Base duration: ~4.5 seconds per lap at 1x speed, scaled gently by speed chip
      const speedFactor = Math.min(8, Math.max(1, Math.sqrt(controller.speed)));
      const deltaProgress = (dt / 4.5) * speedFactor;

      let next = progressRef.current + deltaProgress;
      if (next >= 1) {
        next -= 1;
        const nextLap = controller.currentLap >= totalLaps ? 1 : controller.currentLap + 1;
        controller.seek(nextLap);
      }

      progressRef.current = next;
      setLapProgress(next);

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, controller, totalLaps]);

  const hasSafetyCar = controller.events.some((e) => e.type === 'safety-car');
  const activeEvents = controller.events;

  return (
    <div className="space-y-6">
      <FixtureBanner />

      {/* Compact Broadcast Header */}
      <div className="f1-page-header flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <PlayCircleIcon className="w-6 h-6 text-f1-red" aria-hidden="true" />
            <h1 className="f1-page-title">Replay Studio</h1>
            <span className="f1-chip text-emerald-400 border-emerald-800/70 bg-emerald-950/40">
              {isPlaying ? 'LOOPING FULL RACE' : 'PAUSED'}
            </span>
          </div>
          <p className="f1-page-subtitle">
            {fixture.raceName} • Full {totalLaps}-lap race replay with synced timing tower, telemetry, and 3D circuit elevation.
          </p>
        </div>

        <div className="flex items-center gap-1 p-0.5 rounded bg-f1-panel border border-f1-border self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('3d')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-mono border-0 ${
              viewMode === '3d' ? 'bg-f1-red text-white font-semibold' : 'bg-transparent text-f1-muted'
            }`}
          >
            <CubeTransparentIcon className="w-3.5 h-3.5" aria-hidden="true" />
            3D Circuit
          </button>
          <button
            type="button"
            onClick={() => setViewMode('2d')}
            className={`px-3 py-1.5 rounded-sm text-xs font-mono border-0 ${
              viewMode === '2d' ? 'bg-f1-red text-white font-semibold' : 'bg-transparent text-f1-muted'
            }`}
          >
            2D Map
          </button>
        </div>
      </div>

      {/* Main Broadcast Stage: Track + Slim Transport Bar (8 cols) | Timing Tower (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-8 flex flex-col gap-3">
          {viewMode === '3d' ? (
            <Circuit3D
              cars={controller.cars}
              currentLap={currentLap}
              totalLaps={totalLaps}
              lapProgress={lapProgress}
              isPlaying={isPlaying}
              hasSafetyCar={hasSafetyCar}
              height={440}
            />
          ) : (
            <Card className="flex items-center justify-center min-h-[440px]">
              <TrackMap cars={controller.cars} />
            </Card>
          )}

          {/* Integrated slim playhead bar directly beneath the track */}
          <div className="f1-card py-3 px-4">
            <Playhead
              controller={controller}
              totalLaps={totalLaps}
              onPlayToggle={(playing) => setIsPlaying(playing)}
            />
          </div>
        </div>

        {/* Full-height Timing Tower */}
        <Card className="xl:col-span-4 flex flex-col justify-between">
          <div>
            <Leaderboard controller={controller} />
          </div>

          <div className="mt-4 pt-3 border-t border-f1-border">
            <div className="text-[10px] font-mono uppercase tracking-wider text-f1-muted mb-1.5">
              Race Control — Lap {currentLap}
            </div>
            {activeEvents.length > 0 ? (
              <div className="space-y-1.5">
                {activeEvents.map((ev, i) => (
                  <div
                    key={`${ev.lap}-${i}`}
                    className={`px-2.5 py-2 rounded border text-xs font-mono ${
                      ev.type === 'safety-car'
                        ? 'bg-amber-950/50 border-amber-700/60 text-amber-300'
                        : 'bg-f1-surface border-f1-border text-f1-text'
                    }`}
                  >
                    {ev.message}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs font-mono text-f1-muted">
                Green flag • All sectors clear
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Balanced 3-Column Event & Model Insights Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <Card>
          <CardHeader title="Commentary" subtitle="Race events" />
          <CommentaryLog controller={controller} />
        </Card>
        <Card>
          <CardHeader title="Undercut theater" subtitle="Live probability" />
          <UndercutTheater controller={controller} />
        </Card>
        <Card>
          <CardHeader title="Drift theater" subtitle="Production vs shadow" />
          <DriftTheater controller={controller} />
        </Card>
      </div>

      {/* Deep Telemetry 2×2 Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader title="Gap chart" subtitle="Time gap to leader" />
          <GapChart controller={controller} />
        </Card>
        <Card>
          <CardHeader title="Position chart" subtitle="Position over laps" />
          <PositionChart controller={controller} />
        </Card>
        <Card>
          <CardHeader title="Stint strip" subtitle="Tyre stints by driver" />
          <StintStrip controller={controller} />
        </Card>
        <Card>
          <CardHeader title="Driver comparison" subtitle="Side-by-side telemetry" />
          <DriverComparison controller={controller} />
        </Card>
      </div>
    </div>
  );
}
