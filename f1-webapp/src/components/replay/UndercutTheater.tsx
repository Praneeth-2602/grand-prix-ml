import { useEffect, useState } from 'react';
import type { PlaybackController } from '@/lib/replay/playback';
import type { UndercutProbability } from '@/lib/replay/playback';
import { loadFixture } from '@/lib/replay/fixtures';

interface UndercutTheaterProps {
  controller: PlaybackController;
}

/**
 * UndercutTheater: shows live undercut probability for the playhead's current
 * lap window. Lists fixture undercut probabilities and highlights the active
 * one as the playhead moves.
 */
export function UndercutTheater({ controller }: UndercutTheaterProps) {
  const fixture = loadFixture();
  const [active, setActive] = useState<UndercutProbability | null>(null);

  useEffect(() => {
    const prob = fixture.undercutProbabilities.find((p) => p.lap === controller.currentLap);
    setActive(prob ?? null);
    controller.on('lap', () => {
      const next = fixture.undercutProbabilities.find((p) => p.lap === controller.currentLap);
      setActive(next ?? null);
    });
    return () => controller.off('lap', () => setActive(null));
  }, [controller, fixture]);

  return (
    <div style={{ background: '#111827', borderRadius: 8, color: '#fff', fontFamily: 'system-ui, sans-serif', fontSize: 13, padding: 12 }}>
      <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10, color: '#f59e0b' }}>
        Undercut Theater
      </div>
      <div style={{ fontSize: 12, color: '#9ca3af', marginBottom: 8 }}>
        Lap {controller.currentLap} of {fixture.laps.length}
      </div>
      {active ? (
        <div style={{ background: '#1f2937', borderRadius: 6, padding: 10, border: '1px solid #f59e0b' }}>
          <div style={{ fontWeight: 600, fontSize: 12, color: '#fbbf24', marginBottom: 4 }}>
            {active.chaserId} vs {active.targetId} — Lap {active.lap}
          </div>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#fff' }}>
            Undercut probability: {(active.probability * 100).toFixed(0)}%
          </div>
        </div>
      ) : (
        <div style={{ color: '#6b7280', fontSize: 12 }}>
          No undercut window at this lap.
        </div>
      )}
      <div style={{ marginTop: 10, fontSize: 11, color: '#6b7280' }}>
        All windows:{' '}
        {fixture.undercutProbabilities.map((p) => `${p.chaserId}→${p.targetId} L${p.lap} (${(p.probability * 100).toFixed(0)}%)`).join('  ')}
      </div>
    </div>
  );
}
