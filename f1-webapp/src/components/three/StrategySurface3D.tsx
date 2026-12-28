'use client';

import { useEffect, useRef } from 'react';
import {
  type OrbitCamera,
  clamp,
  heatColor,
  prefersReducedMotion,
  projectPoint,
  safeGet2dContext,
  syncCanvasSize,
} from '@/lib/render3d';

export interface StrategyStopInput {
  lap: number;
  compound: string;
}

export interface StrategySurface3DProps {
  stops: StrategyStopInput[];
  totalLaps?: number;
  height?: number;
}

const COMPOUND_INDEX: Record<string, number> = {
  SOFT: 0,
  MEDIUM: 1,
  HARD: 2,
};

const COMPOUND_LIST = ['SOFT', 'MEDIUM', 'HARD'] as const;

function scorePitWindow(pitLap: number, compoundIdx: number, totalLaps: number): number {
  const idealLap = compoundIdx === 0 ? totalLaps * 0.66 : compoundIdx === 1 ? totalLaps * 0.44 : totalLaps * 0.3;
  const spread = compoundIdx === 0 ? 5.5 : compoundIdx === 1 ? 7.2 : 8.5;
  const gaussian = Math.exp(-Math.pow((pitLap - idealLap) / spread, 2));
  const compoundBonus = compoundIdx === 1 ? 0.95 : compoundIdx === 2 ? 0.88 : 0.72;
  return clamp(gaussian * compoundBonus + 0.12, 0.08, 1.0);
}

export function StrategySurface3D({
  stops,
  totalLaps = 25,
  height = 330,
}: StrategySurface3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const camRef = useRef<OrbitCamera>({ yaw: -0.58, pitch: 0.56, zoom: 1.0, fov: 13 });
  const dragRef = useRef<{ active: boolean; x: number; y: number; yaw: number; pitch: number }>({
    active: false,
    x: 0,
    y: 0,
    yaw: 0,
    pitch: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = safeGet2dContext(canvas);
    if (!canvas || !ctx) return;

    const reduced = prefersReducedMotion();
    let rafId = 0;

    const draw = () => {
      const { width, height: h } = syncCanvasSize(canvas, ctx);
      const cx = width * 0.5;
      const cy = h * 0.6;
      const baseScale = Math.min(width, h) * 0.15;

      if (!dragRef.current.active && !reduced) {
        camRef.current.yaw -= 0.0014;
      }
      const cam = camRef.current;

      ctx.fillStyle = '#0e0e13';
      ctx.fillRect(0, 0, width, h);

      const lapSteps = 16;
      const compSteps = 9;
      const quads: { pts: { x: number; y: number }[]; z: number; fill: string }[] = [];

      let bestVal = 0;
      let bestLap = 1;
      let bestComp = 1;

      for (let i = 0; i < lapSteps; i++) {
        for (let j = 0; j < compSteps; j++) {
          const u0 = i / lapSteps;
          const u1 = (i + 1) / lapSteps;
          const v0 = j / compSteps;
          const v1 = (j + 1) / compSteps;

          const l0 = 2 + u0 * (totalLaps - 3);
          const l1 = 2 + u1 * (totalLaps - 3);
          const c0 = v0 * 2;
          const c1 = v1 * 2;

          const h00 = scorePitWindow(l0, c0, totalLaps) * 2.0;
          const h10 = scorePitWindow(l1, c0, totalLaps) * 2.0;
          const h11 = scorePitWindow(l1, c1, totalLaps) * 2.0;
          const h01 = scorePitWindow(l0, c1, totalLaps) * 2.0;

          const avgH = (h00 + h10 + h11 + h01) * 0.25;
          if (avgH > bestVal) {
            bestVal = avgH;
            bestLap = (l0 + l1) * 0.5;
            bestComp = (c0 + c1) * 0.5;
          }

          const p00 = projectPoint({ x: (u0 - 0.5) * 4.8, y: h00 - 0.85, z: (v0 - 0.5) * 3.0 }, cam, cx, cy, baseScale);
          const p10 = projectPoint({ x: (u1 - 0.5) * 4.8, y: h10 - 0.85, z: (v0 - 0.5) * 3.0 }, cam, cx, cy, baseScale);
          const p11 = projectPoint({ x: (u1 - 0.5) * 4.8, y: h11 - 0.85, z: (v1 - 0.5) * 3.0 }, cam, cx, cy, baseScale);
          const p01 = projectPoint({ x: (u0 - 0.5) * 4.8, y: h01 - 0.85, z: (v1 - 0.5) * 3.0 }, cam, cx, cy, baseScale);

          quads.push({
            pts: [p00, p10, p11, p01],
            z: (p00.z + p10.z + p11.z + p01.z) * 0.25,
            fill: heatColor(1 - avgH / 2.05),
          });
        }
      }

      quads.sort((a, b) => b.z - a.z);
      quads.forEach((q) => {
        ctx.beginPath();
        ctx.moveTo(q.pts[0].x, q.pts[0].y);
        ctx.lineTo(q.pts[1].x, q.pts[1].y);
        ctx.lineTo(q.pts[2].x, q.pts[2].y);
        ctx.lineTo(q.pts[3].x, q.pts[3].y);
        ctx.closePath();
        ctx.fillStyle = q.fill;
        ctx.globalAlpha = 0.78;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(14, 14, 19, 0.55)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      });

      const optU = clamp((bestLap - 2) / (totalLaps - 3), 0, 1);
      const optV = clamp(bestComp / 2, 0, 1);
      const optP = projectPoint({ x: (optU - 0.5) * 4.8, y: bestVal - 0.45, z: (optV - 0.5) * 3.0 }, cam, cx, cy, baseScale);
      const optBase = projectPoint({ x: (optU - 0.5) * 4.8, y: bestVal - 0.85, z: (optV - 0.5) * 3.0 }, cam, cx, cy, baseScale);
      ctx.save();
      ctx.strokeStyle = '#f5f5f7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(optBase.x, optBase.y);
      ctx.lineTo(optP.x, optP.y);
      ctx.stroke();
      ctx.fillStyle = '#e10600';
      ctx.beginPath();
      ctx.arc(optP.x, optP.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0b0b0f';
      ctx.strokeStyle = '#32323e';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(optP.x - 42, optP.y - 24, 84, 16, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f5f5f7';
      ctx.font = '700 9px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`OPT L${Math.round(bestLap)} ${COMPOUND_LIST[Math.round(bestComp)] ?? 'MED'}`, optP.x, optP.y - 13);
      ctx.restore();

      stops.forEach((s) => {
        const u = clamp((s.lap - 2) / (totalLaps - 3), 0, 1);
        const ci = COMPOUND_INDEX[s.compound] ?? 1;
        const v = ci / 2;
        const hVal = scorePitWindow(s.lap, ci, totalLaps) * 2.0;
        const p = projectPoint({ x: (u - 0.5) * 4.8, y: hVal - 0.72, z: (v - 0.5) * 3.0 }, cam, cx, cy, baseScale);
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#e10600';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f5f5f7';
        ctx.font = '700 9px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`L${s.lap}`, p.x, p.y - 10);
        ctx.restore();
      });

      if (!reduced) rafId = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(rafId);
  }, [stops, totalLaps]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      x: e.clientX,
      y: e.clientY,
      yaw: camRef.current.yaw,
      pitch: camRef.current.pitch,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    // FIXED: drag right rotates foreground right naturally
    camRef.current.yaw = dragRef.current.yaw - (e.clientX - dragRef.current.x) * 0.008;
    camRef.current.pitch = clamp(dragRef.current.pitch + (e.clientY - dragRef.current.y) * 0.006, 0.14, 1.35);
  };

  return (
    <div className="f1-3d-frame">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => { dragRef.current.active = false; }}
        onPointerCancel={() => { dragRef.current.active = false; }}
        className="w-full block cursor-grab active:cursor-grabbing touch-none"
        style={{ height }}
        aria-label="Interactive 3D strategy pit window surface"
      />
      <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
        <div className="px-2.5 py-1 rounded bg-[#0b0b0f]/90 border border-f1-border text-[10px] font-mono text-f1-text">
          PIT WINDOW SURFACE
        </div>
        <div className="px-2.5 py-1 rounded bg-[#0b0b0f]/90 border border-f1-border text-[10px] font-mono text-f1-muted">
          Peak = Optimal Window
        </div>
      </div>
      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between pointer-events-none text-[10px] font-mono text-f1-muted">
        <span>Drag to rotate • White pins = your stops</span>
        <span>Lap × Compound</span>
      </div>
    </div>
  );
}
