import { useEffect, useRef } from 'react';
import type { CarPosition } from '@/lib/replay/playback';

interface TrackMapProps {
  cars: CarPosition[];
  highlightDriver?: string;
}

/**
 * Canvas track map: draws an oval track with one dot per car, positioned by
 * race order (position 1 ahead, last behind). Colours come from teamColors
 * when populated, falling back to a per-driver map.
 */
export function TrackMap({ cars, highlightDriver }: TrackMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const centerX = width / 2;
    const centerY = height / 2;
    const radiusX = Math.min(width, height) / 2 - 16;
    const radiusY = radiusX * 0.45;

    ctx.clearRect(0, 0, width, height);

    // Track oval
    ctx.strokeStyle = '#444';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Pit lane marker at top
    ctx.fillStyle = '#888';
    ctx.fillRect(centerX - 10, 6, 20, 10);

    // Cars: map position (1..n) to angle around the oval
    cars.forEach((car) => {
      const n = cars.length;
      const angle = ((car.position - 1) / Math.max(n - 1, 1)) * Math.PI * 2 - Math.PI / 2;
      const x = centerX + Math.cos(angle) * radiusX;
      const y = centerY + Math.sin(angle) * radiusY;

      const isHighlighted = car.driverId === highlightDriver;
      ctx.fillStyle = driverColor(car.driverId);
      ctx.beginPath();
      ctx.arc(x, y, isHighlighted ? 8 : 6, 0, Math.PI * 2);
      ctx.fill();
      if (isHighlighted) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(car.driverId, x, y);
    });
  }, [cars, highlightDriver]);

  return (
    <div style={{ position: 'relative', width: 320, height: 200, background: '#0b0f19', borderRadius: 8, overflow: 'hidden' }}>
      <canvas ref={canvasRef} width={320} height={200} style={{ display: 'block', width: '100%', height: '100%' }} />
    </div>
  );
}

function driverColor(driverId: string): string {
  const map: Record<string, string> = {
    VER: '#0600EF',
    NOR: '#FF8700',
    LEC: '#DC0000',
    PIA: '#FF8700',
    SAI: '#DC0000',
  };
  return map[driverId] || '#94a3b8';
}
