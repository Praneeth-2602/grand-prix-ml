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
  sampleCubicBezier3D,
  syncCanvasSize,
} from '@/lib/render3d';

interface EngineNode {
  id: string;
  label: string;
  repo: string;
  role: string;
  href: string;
  port: string;
  pos: Vec3;
  metrics: string[];
}

const NODES: EngineNode[] = [
  {
    id: 'data',
    label: '01 DATA',
    repo: 'f1-data-engine',
    role: 'OpenF1 ingest • DuckDB + Parquet • Replay producer',
    href: '/replay',
    port: 'batch / replay',
    pos: { x: -3.2, y: 0.3, z: 0.85 },
    metrics: ['Silver/Gold Parquet', '25 Laps • 5 Drivers'],
  },
  {
    id: 'tyre',
    label: '02 TYRE',
    repo: 'f1-tyre-engine',
    role: 'Degradation modeling • LightGBM + Mixed Effects',
    href: '/tyre',
    port: ':8001',
    pos: { x: -1.05, y: 0.95, z: -1.25 },
    metrics: ['POST /v1/predict/lap', 'Prod vs Shadow'],
  },
  {
    id: 'strategy',
    label: '03 STRATEGY',
    repo: 'f1-strategy-engine',
    role: 'Monte Carlo race sim • Undercut & pit search',
    href: '/strategy',
    port: ':8002',
    pos: { x: 1.25, y: 0.55, z: 1.15 },
    metrics: ['POST /v1/simulate', 'POST /v1/undercut'],
  },
  {
    id: 'platform',
    label: '04 MLOPS',
    repo: 'f1-platform',
    role: 'Kafka • MLflow • Drift monitoring • Retraining DAG',
    href: '/mlops',
    port: ':8000',
    pos: { x: 3.25, y: 0.9, z: -0.85 },
    metrics: ['GET /v1/models', 'Canary / Drift Gates'],
  },
];

const EDGES: { from: number; to: number }[] = [
  { from: 0, to: 1 },
  { from: 0, to: 2 },
  { from: 1, to: 2 },
  { from: 2, to: 3 },
  { from: 1, to: 3 },
  { from: 3, to: 0 },
];

export interface EnginePipeline3DProps {
  height?: number;
  onSelectEngine?: (href: string, id: string) => void;
}

export function EnginePipeline3D({ height = 390, onSelectEngine }: EnginePipeline3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const camRef = useRef<OrbitCamera>({ yaw: -0.28, pitch: 0.42, zoom: 1.0, fov: 12.5 });
  const dragRef = useRef<{ active: boolean; x: number; y: number; yaw: number; pitch: number }>({
    active: false,
    x: 0,
    y: 0,
    yaw: 0,
    pitch: 0,
  });
  const screenNodesRef = useRef<{ node: EngineNode; x: number; y: number; r: number }[]>([]);
  const [selectedId, setSelectedId] = useState<string>('strategy');
  const [autoOrbit, setAutoOrbit] = useState(true);

  const selectedNode = NODES.find((n) => n.id === selectedId) ?? NODES[0];

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = safeGet2dContext(canvas);
    if (!canvas || !ctx) return;

    const reduced = prefersReducedMotion();
    let rafId = 0;
    let t = 0;

    const draw = () => {
      const { width, height: h } = syncCanvasSize(canvas, ctx);
      const cx = width * 0.5;
      const cy = h * 0.52;
      const baseScale = Math.min(width, h) * 0.145;

      if (autoOrbit && !dragRef.current.active && !reduced) {
        camRef.current.yaw -= 0.0018;
      }
      const cam = camRef.current;

      // Clean matte architectural background
      ctx.fillStyle = '#0e0e13';
      ctx.fillRect(0, 0, width, h);

      drawGroundGrid(ctx, cam, cx, cy, baseScale, 4.8, 1.2, -0.95, 'rgba(255, 255, 255, 0.045)');

      // Data conduits + subtle white/red telemetry pulses
      EDGES.forEach((edge, idx) => {
        const a = NODES[edge.from].pos;
        const b = NODES[edge.to].pos;
        const lift = idx === 5 ? -1.1 : 0.7;
        const mid1: Vec3 = {
          x: a.x + (b.x - a.x) * 0.35,
          y: Math.max(a.y, b.y) * 0.6 + lift * 0.35,
          z: a.z + (b.z - a.z) * 0.35 + (idx % 2 === 0 ? -0.4 : 0.4),
        };
        const mid2: Vec3 = {
          x: a.x + (b.x - a.x) * 0.65,
          y: Math.max(a.y, b.y) * 0.6 + lift * 0.35,
          z: a.z + (b.z - a.z) * 0.65 + (idx % 2 === 0 ? -0.4 : 0.4),
        };

        const isActiveEdge =
          NODES[edge.from].id === selectedId || NODES[edge.to].id === selectedId;

        ctx.save();
        ctx.strokeStyle = isActiveEdge ? 'rgba(225, 6, 0, 0.65)' : 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = isActiveEdge ? 1.8 : 1.1;
        ctx.beginPath();
        for (let s = 0; s <= 28; s++) {
          const pt = sampleCubicBezier3D(a, mid1, mid2, b, s / 28);
          const pr = projectPoint(pt, cam, cx, cy, baseScale);
          if (s === 0) ctx.moveTo(pr.x, pr.y);
          else ctx.lineTo(pr.x, pr.y);
        }
        ctx.stroke();

        const u = ((t * 0.28 + idx * 0.19) % 1 + 1) % 1;
        const pt = sampleCubicBezier3D(a, mid1, mid2, b, u);
        const pr = projectPoint(pt, cam, cx, cy, baseScale);
        ctx.fillStyle = isActiveEdge ? '#e10600' : '#d4d4d8';
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, isActiveEdge ? 3.5 : 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      const projected = NODES.map((node) => {
        const pr = projectPoint(node.pos, cam, cx, cy, baseScale);
        const ground = projectPoint({ x: node.pos.x, y: -0.95, z: node.pos.z }, cam, cx, cy, baseScale);
        return { node, pr, ground };
      }).sort((a, b) => b.pr.z - a.pr.z);

      screenNodesRef.current = [];

      projected.forEach(({ node, pr, ground }) => {
        const isSelected = node.id === selectedId;
        const boxW = clamp(pr.scale * 1.48, 66, 98);
        const boxH = boxW * 0.56;

        ctx.save();
        // Support pillar to floor grid
        ctx.strokeStyle = isSelected ? 'rgba(225, 6, 0, 0.55)' : 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(pr.x, pr.y + boxH * 0.5);
        ctx.lineTo(ground.x, ground.y);
        ctx.stroke();

        // Ground anchor dot
        ctx.fillStyle = isSelected ? '#e10600' : '#52525b';
        ctx.beginPath();
        ctx.arc(ground.x, ground.y, 3, 0, Math.PI * 2);
        ctx.fill();

        // Node plate
        const x0 = pr.x - boxW / 2;
        const y0 = pr.y - boxH / 2;
        ctx.fillStyle = isSelected ? '#1a1a22' : '#14141a';
        ctx.strokeStyle = isSelected ? '#e10600' : '#32323e';
        ctx.lineWidth = isSelected ? 2 : 1.1;
        ctx.beginPath();
        ctx.roundRect(x0, y0, boxW, boxH, 6);
        ctx.fill();
        ctx.stroke();

        // Top stripe on active node
        if (isSelected) {
          ctx.fillStyle = '#e10600';
          ctx.fillRect(x0, y0, boxW, 3);
        }

        ctx.fillStyle = '#f5f5f7';
        ctx.font = `700 ${clamp(Math.round(boxW * 0.13), 9, 12)}px ui-monospace, SFMono-Regular, monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(node.label, pr.x, pr.y + 1);

        ctx.fillStyle = isSelected ? '#f87171' : '#8f90a2';
        ctx.font = `500 ${clamp(Math.round(boxW * 0.11), 8, 10)}px ui-monospace, SFMono-Regular, monospace`;
        ctx.fillText(node.port, pr.x, pr.y + 15);
        ctx.restore();

        screenNodesRef.current.push({ node, x: pr.x, y: pr.y, r: boxW * 0.56 });
      });

      if (!reduced) {
        t += 0.016;
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => cancelAnimationFrame(rafId);
  }, [selectedId, autoOrbit]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    for (let i = screenNodesRef.current.length - 1; i >= 0; i--) {
      const s = screenNodesRef.current[i];
      if (Math.hypot(px - s.x, py - s.y) <= s.r) {
        setSelectedId(s.node.id);
        return;
      }
    }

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
    camRef.current.yaw = dragRef.current.yaw - (e.clientX - dragRef.current.x) * 0.007;
    camRef.current.pitch = clamp(dragRef.current.pitch + (e.clientY - dragRef.current.y) * 0.006, 0.08, 1.2);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    camRef.current.zoom = clamp(camRef.current.zoom - e.deltaY * 0.001, 0.65, 1.65);
  };

  return (
    <div className="f1-3d-frame">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => { dragRef.current.active = false; }}
        onPointerCancel={() => { dragRef.current.active = false; }}
        onWheel={handleWheel}
        className="w-full block cursor-grab active:cursor-grabbing touch-none"
        style={{ height }}
        aria-label="Interactive 3D F1 four-engine architecture diagram"
      />

      <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
        <div className="px-2.5 py-1 rounded bg-[#0b0b0f]/90 border border-f1-border text-[10px] font-mono text-f1-muted">
          SYSTEM TOPOLOGY • CLICK NODE TO INSPECT
        </div>
        <button
          type="button"
          onClick={() => setAutoOrbit((v) => !v)}
          className="pointer-events-auto px-2.5 py-1 rounded bg-[#0b0b0f]/90 border border-f1-border text-[10px] font-mono text-f1-muted hover:text-white"
        >
          {autoOrbit ? 'Pause' : 'Rotate'}
        </button>
      </div>

      <div className="absolute bottom-3 left-3 right-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-2.5 rounded bg-[#0b0b0f]/95 border border-f1-border">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="w-2 h-2 rounded-full bg-f1-red shrink-0" />
            <span className="font-mono text-xs font-bold text-white">{selectedNode.repo}</span>
            <span className="text-[10px] font-mono text-f1-muted px-1.5 py-0.5 rounded bg-f1-surface border border-f1-border">
              {selectedNode.port}
            </span>
          </div>
          <p className="text-xs text-f1-muted mt-0.5 truncate">{selectedNode.role}</p>
        </div>

        <a
          href={selectedNode.href}
          onClick={(e) => {
            if (onSelectEngine) {
              e.preventDefault();
              onSelectEngine(selectedNode.href, selectedNode.id);
            }
          }}
          className="f1-btn-primary text-xs px-3 py-1.5 shrink-0 no-underline hover:no-underline"
        >
          Open →
        </a>
      </div>
    </div>
  );
}
