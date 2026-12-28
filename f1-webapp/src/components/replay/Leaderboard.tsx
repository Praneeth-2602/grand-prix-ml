'use client';

import { useEffect, useState } from 'react';
import type { CarPosition, PlaybackController } from '@/lib/replay/playback';
import { compoundColors, teamColors } from '@/design/tokens';

interface LeaderboardProps {
  controller: PlaybackController;
}

/**
 * Broadcast-style F1 Timing Tower: full-width responsive table synced to the
 * PlaybackController's lap event with proper listener cleanup.
 */
export function Leaderboard({ controller }: LeaderboardProps) {
  const [cars, setCars] = useState<CarPosition[]>(controller.cars);
  const [lap, setLap] = useState(controller.currentLap);

  useEffect(() => {
    setCars(controller.cars);
    setLap(controller.currentLap);

    const handleLap = () => {
      setCars(controller.cars);
      setLap(controller.currentLap);
    };
    controller.on('lap', handleLap);
    return () => controller.off('lap', handleLap);
  }, [controller]);

  return (
    <div className="w-full overflow-x-auto">
      <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-f1-border text-[11px] font-mono uppercase tracking-wider text-f1-muted">
        <span>Leaderboard — Lap {lap}</span>
        <span>Gap / Tyre</span>
      </div>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-[10px] font-mono uppercase text-f1-muted">
            <th className="py-1.5 px-1.5 text-left">Pos</th>
            <th className="py-1.5 px-1.5 text-left">Driver</th>
            <th className="py-1.5 px-1.5 text-right">Gap</th>
            <th className="py-1.5 px-1.5 text-left">Tyre</th>
            <th className="py-1.5 px-1.5 text-right">Age</th>
          </tr>
        </thead>
        <tbody>
          {cars.map((car) => {
            const tColor = teamColors[car.driverId] ?? '#8f90a2';
            const cColor = compoundColors[car.compound as keyof typeof compoundColors] ?? '#e8e8ec';
            return (
              <tr
                key={car.driverId}
                className="border-b border-f1-border/60 last:border-0 hover:bg-f1-surface/60 transition-colors"
              >
                <td className="py-2.5 px-1.5 font-mono font-bold text-white tabular-nums">
                  {car.position}
                </td>
                <td className="py-2.5 px-1.5">
                  <div className="flex items-center gap-2 font-mono font-semibold text-white">
                    <span
                      className="w-1 h-4 rounded-sm shrink-0"
                      style={{ backgroundColor: tColor }}
                      aria-hidden="true"
                    />
                    {car.driverId}
                  </div>
                </td>
                <td
                  className={`py-2.5 px-1.5 text-right font-mono tabular-nums ${
                    car.position === 1 ? 'text-emerald-400 font-semibold' : 'text-f1-muted'
                  }`}
                >
                  {car.position === 1 ? 'LDR' : `+${car.gap.toFixed(1)}s`}
                </td>
                <td className="py-2.5 px-1.5">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-f1-text">
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-black/40 shrink-0"
                      style={{ backgroundColor: cColor }}
                    />
                    {car.compound}
                  </span>
                </td>
                <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-f1-muted">
                  {car.tyreAge}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
