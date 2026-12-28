'use client';

import { useEffect, useRef, useState } from 'react';
import {
  type OrbitCamera,
  type Vec3,
  clamp,
  drawGroundGrid,
  prefersReducedMotion,
  projectPoint,
  safeGet2dContext,
  syncCanvasSize,
} from '@/lib/render3d';

interface TopoNode {
  id: string;
  label: string;
  sub: string;
  pos: Vec3;
  alert?: boolean;
}

export interface MlopsTopology3DProps {
  alertCount?: number;
  height?: number;
}

export function MlopsTopology3D({ alertCount = 0, height = 270 }: MlopsTopology3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const camRef = useRef<OrbitCamera>({ yaw: -0.2, pitch: 0.42, zoom: 1.0, fov: 12.5 });
  const dragRef = useRef<{ active: boolean; x: number; y: number; yaw: number; pitch: number }>({
    active: false,
    x: 0,
    y: 0,
    yaw: 0,
    pitch: 0,
  });
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = safeGet2dContext(canvas);
    if (!canvas || !ctx) return;

    const nodes: TopoNode[] = [
      { id: 'kafka', label: 'KAFKA', sub: 'telemetry stream', pos: { x: -3.6, y: 0.1, z: 0.5 } },
      { id: 'stream', label: 'PROCESSOR', sub: 'state builder', pos: { x: -1.8, y: 0.65, z: -0.7 } },
      { id: 'tyre', label: 'TYRE PROD', sub: 'shadow eval', pos: { x: 0.0, y: 0.85, z: 0.85 }, alert: alertCount > 0 },
      { id: 'mlflow', label: 'MLFLOW', sub: 'registry', pos: { x: 1.85, y: 0.4, z: -0.85 } },
      { id: 'api', label: 'PLATFORM API', sub: ':8000 /v1', pos: { x: 3.6, y: 0.6, z: 0.3 } },
    ];

    const edges: [number, number][] = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [1, 4],
    ];

    const reduced = prefersReducedMotion();
    let rafId = 0;
    let t = 0;

    const draw = () => {
      const { width, height: h } = syncCanvasSize(canvas, ctx);
      const cx = width * 0.5;
      const cy = h * 0.54;
      const baseScale = Math.min(width, h) * 0.15;

      if (!paused && !dragRef.current.active && !reduced) {
        camRef.current.yaw -= 0.0014;
      }
      const cam = camRef.current;

      ctx.fillStyle = '#0e0e13';
      ctx.fillRect(0, 0, width, h);
      drawGroundGrid(ctx, cam, cx, cy, baseScale, 4.5, 1.1, -0.8, 'rgba(255, 255, 255, 0.04)');

      edges.forEach(([ai, bi], idx) => {
        const a = nodes[ai];
        const b = nodes[bi];
        const pa = projectPoint(a.pos, cam, cx, cy, baseScale);
        const pb = projectPoint(b.pos, cam, cx, cy, baseScale);

        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();

        const u = ((t * 0.36 + idx * 0.23) % 1 + 1) % 1;
        const px = pa.x + (pb.x - pa.x) * u;
        const py = pa.y + (pb.y - pa.y) * u;
        ctx.fillStyle = b.alert ? '#e10600' : '#d4d4d8';
        ctx.beginPath();
        ctx.arc(px, py, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      const projected = nodes
        .map((n) => ({
          n,
          pr: projectPoint(n.pos, cam, cx, cy, baseScale),
          ground: projectPoint({ x: n.pos.x, y: -0.8, z: n.pos.z }, cam, cx, cy, baseScale),
        }))
        .sort((a, b) => b.pr.z - a.pr.z);

      projected.forEach(({ n, pr, ground }) => {
        ctx.save();
        ctx.strokeStyle = n.alert ? 'rgba(225, 6, 0, 0.5)' : 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pr.x, pr.y);
        ctx.lineTo(ground.x, ground.y);
        ctx.stroke();

        const bw = clamp(pr.scale * 1.28, 70, 98);
        const bh = 38;
        ctx.fillStyle = '#14141a';
        ctx.strokeStyle = n.alert ? '#e10600' : '#32323e';
        ctx.lineWidth = n.alert ? 1.8 : 1.1;
        ctx.beginPath();
        ctx.roundRect(pr.x - bw / 2, pr.y - bh / 2, bw, bh, 5);
        ctx.fill();
        ctx.stroke();

        if (n.alert) {
          ctx.fillStyle = '#e10600';
          ctx.fillRect(pr.x - bw / 2, pr.y - bh / 2, bw, 3);
        }

        ctx.fillStyle = '#f5f5f7';
        ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(n.label, pr.x, pr.y - 2);
        ctx.fillStyle = n.alert ? '#f87171' : '#8f90a2';
        ctx.font = '500 8.5px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(n.sub, pr.x, pr.y + 11);
        ctx.restore();
      });

      if (!reduced) {
        t += 0.016;
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => cancelAnimationFrame(rafId);
  }, [alertCount, paused]);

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
    camRef.current.pitch = clamp(dragRef.current.pitch + (e.clientY - dragRef.current.y) * 0.006, 0.12, 1.2);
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
        aria-label="Interactive 3D MLOps pipeline topology"
      />
      <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
        <div className="px-2.5 py-1 rounded bg-[#0b0b0f]/90 border border-f1-border text-[10px] font-mono text-f1-muted">
          MLOPS TOPOLOGY {alertCount > 0 ? `• ${alertCount} ALERT${alertCount > 1 ? 'S' : ''}` : '• NOMINAL'}
        </div>
        <button
          type="button"
          onClick={() => setPaused((v) => !v)}
          className="px-2.5 py-1 rounded bg-[#0b0b0f]/90 border border-f1-border text-[10px] font-mono text-f1-muted hover:text-white"
        >
          {paused ? 'Rotate' : 'Pause'}
        </button>
      </div>
    </div>
  );
}
