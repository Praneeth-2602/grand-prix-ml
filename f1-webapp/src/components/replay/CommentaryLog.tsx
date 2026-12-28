import { useEffect, useState } from 'react';
import type { PlaybackController } from '@/lib/replay/playback';
import type { RaceEvent } from '@/lib/replay/playback';

interface CommentaryLogProps {
  controller: PlaybackController;
}

/**
 * CommentaryLog: event-driven race engineer commentary. When the playhead
 * reaches a lap with a pit / safety-car / undercut / incident event, a
 * commentary line is appended to the scrolling log.
 */
export function CommentaryLog({ controller }: CommentaryLogProps) {
  const [lines, setLines] = useState<string[]>([]);

  const eventLine = (e: RaceEvent): string => {
    const driver = e.driverId ? `${e.driverId} — ` : '';
    switch (e.type) {
      case 'pit':
        return `Pit stop: ${driver}${e.message}`;
      case 'safety-car':
        return `Safety car: ${e.message}`;
      case 'virtual-safety-car':
        return `VSC: ${e.message}`;
      case 'undercut-opportunity':
        return `Undercut: ${driver}${e.message}`;
      case 'incident':
        return `Incident: ${e.message}`;
      default:
        return e.message;
    }
  };

  useEffect(() => {
    const pending = controller.events.map(eventLine);
    if (pending.length) {
      setLines((prev) => [...prev, ...pending]);
    }
    controller.on('lap', () => {
      const next = controller.events.map(eventLine);
      if (next.length) {
        setLines((prev) => [...prev, ...next]);
      }
    });
    return () => controller.off('lap', () => {});
  }, [controller]);

  return (
    <div style={{ width: 340, height: 220, background: '#0b0f19', borderRadius: 8, overflow: 'auto', color: '#e5e7eb', fontFamily: 'system-ui, sans-serif', fontSize: 12 }}>
      <div style={{ padding: 8, borderBottom: '1px solid #1f2937', fontWeight: 700, fontSize: 12, color: '#93c5fd' }}>
        Race Engineer
      </div>
      <div style={{ padding: 6 }}>
        {lines.length === 0 ? (
          <div style={{ color: '#6b7280', fontStyle: 'italic' }}>Waiting for race events…</div>
        ) : (
          lines.slice(-12).map((line, i) => (
            <div key={i} style={{ padding: '4px 0', borderBottom: '1px solid #111827', whiteSpace: 'pre-wrap' }}>
              {line}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
