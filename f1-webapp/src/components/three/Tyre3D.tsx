'use client';

import { useEffect, useRef, useState } from 'react';
import { compoundColors } from '@/design/tokens';
import {
  type OrbitCamera,
  clamp,
  heatColor,
  prefersReducedMotion,
  projectPoint,
  safeGet2dContext,
  syncCanvasSize,
} from '@/lib/render3d';

export interface Tyre3DProps {
  compound: 'SOFT' | 'MEDIUM' | 'HARD';
  tyreAge: number;
  trackTemp?: number;
  height?: number;
}

const COMPOUND_DEG_RATE: Record<string, number> = {
  SOFT: 0.048,
  MEDIUM: 0.029,
  HARD: 0.017,
};

const COMPOUND_CLIFF: Record<string, number> = {
  SOFT: 15,
  MEDIUM: 24,
  HARD: 33,
};

export function Tyre3D({ compound, tyreAge, trackTemp = 32, height = 340 }: Tyre3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [view, setView] = useState<'tyre' | 'surface'>('tyre');
  const camRef = useRef<OrbitCamera>({ yaw: 0.56, pitch: 0.24, zoom: 1.0, fov: 11 });
  const dragRef = useRef<{ active: boolean; x: number; y: number; yaw: number; pitch: number }>({
    active: false,
    x: 0,
    y: 0,
    yaw: 0,
    pitch: 0,
  });

  const degRate = COMPOUND_DEG_RATE[compound] ?? 0.03;
  const cliff = COMPOUND_CLIFF[compound] ?? 22;
  const wear = clamp((tyreAge / cliff) * 0.85 + (trackTemp - 22) * 0.008, 0, 1);
  const gripPct = Math.round(clamp((1 - wear * 0.78) * 100, 12, 100));
  const coreTemp = Math.round(82 + wear * 34 + (trackTemp - 24) * 0.8);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = safeGet2dContext(canvas);
    if (!canvas || !ctx) return;

    const reduced = prefersReducedMotion();
    let rafId = 0;
    let spin = 0;

    const drawTyre = (width: number, h: number) => {
      const cx = width * 0.5;
      const cy = h * 0.48;
      const baseScale = Math.min(width, h) * 0.25;
      const cam = camRef.current;
      const cColor = compoundColors[compound] ?? '#e8002d';

      // Clean dark studio backdrop
      ctx.fillStyle = '#0e0e13';
      ctx.fillRect(0, 0, width, h);

      // Soft contact shadow underneath wheel
      const shadow = ctx.createRadialGradient(cx, cy + baseScale * 1.28, 6, cx, cy + baseScale * 1.28, baseScale * 1.25);
      shadow.addColorStop(0, 'rgba(0,0,0,0.65)');
      shadow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = shadow;
      ctx.beginPath();
      ctx.ellipse(cx, cy + baseScale * 1.28, baseScale * 1.25, baseScale * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();

      // Matte-black F1 slick tyre shell
      const majorR = 1.15;
      const halfW = 0.52;
      const segs = 44;
      const rings = 9;

      const quads: {
        pts: { x: number; y: number }[];
        z: number;
        fill: string;
        stroke: string;
      }[] = [];

      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2 + spin;
        const a1 = ((i + 1) / segs) * Math.PI * 2 + spin;

        for (let j = 0; j < rings; j++) {
          const v0 = (j / rings) * 2 - 1;
          const v1 = ((j + 1) / rings) * 2 - 1;
          const z0 = v0 * halfW;
          const z1 = v1 * halfW;
          const r0 = majorR - Math.pow(v0, 4) * 0.13;
          const r1 = majorR - Math.pow(v1, 4) * 0.13;

          const p00 = projectPoint({ x: Math.cos(a0) * r0, y: Math.sin(a0) * r0, z: z0 }, cam, cx, cy, baseScale);
          const p10 = projectPoint({ x: Math.cos(a1) * r0, y: Math.sin(a1) * r0, z: z0 }, cam, cx, cy, baseScale);
          const p11 = projectPoint({ x: Math.cos(a1) * r1, y: Math.sin(a1) * r1, z: z1 }, cam, cx, cy, baseScale);
          const p01 = projectPoint({ x: Math.cos(a0) * r1, y: Math.sin(a0) * r1, z: z1 }, cam, cx, cy, baseScale);

          const avgZ = (p00.z + p10.z + p11.z + p01.z) * 0.25;
          const midV = Math.abs((v0 + v1) * 0.5);
          const light = clamp(0.32 + Math.sin(a0 + 0.9) * 0.42 + (1 - midV) * 0.2, 0.12, 1);

          let fill: string;
          if (midV > 0.78) {
            // Compound sidewall edge accent
            const shade = Math.round(28 + light * 22);
            fill = `rgb(${shade}, ${shade}, ${shade + 4})`;
          } else {
            // Realistic matte carbon rubber with subtle thermal wear blush on center tread
            const rubber = Math.round(22 + light * 32);
            const wearBoost = Math.round(wear * (1 - midV) * 95 * light);
            const greenWear = Math.round(wear * (1 - midV) * 32 * light);
            fill = `rgb(${clamp(rubber + wearBoost, 18, 195)}, ${clamp(rubber + greenWear, 18, 110)}, ${clamp(rubber + 2, 20, 75)})`;
          }

          quads.push({
            pts: [p00, p10, p11, p01],
            z: avgZ,
            fill,
            stroke: 'rgba(10, 10, 14, 0.3)',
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
        ctx.fill();
        ctx.strokeStyle = q.stroke;
        ctx.lineWidth = 0.5;
        ctx.stroke();
      });

      // Sidewall compound arcs + OZ-style wheel barrel + brake disc/caliper
      [-halfW * 0.96, halfW * 0.96].forEach((sideZ) => {
        const center = projectPoint({ x: 0, y: 0, z: sideZ }, cam, cx, cy, baseScale);

        ctx.save();
        // Authentic broken Pirelli-style compound stripe
        ctx.strokeStyle = cColor;
        ctx.lineWidth = 3.2;
        [0.2, Math.PI + 0.2].forEach((startA) => {
          ctx.beginPath();
          for (let i = 0; i <= 18; i++) {
            const a = startA + (i / 18) * 1.9 + spin;
            const p = projectPoint({ x: Math.cos(a) * 0.9, y: Math.sin(a) * 0.9, z: sideZ }, cam, cx, cy, baseScale);
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          }
          ctx.stroke();
        });

        // Inner metallic wheel rim lip
        ctx.strokeStyle = '#52525b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= 32; i++) {
          const a = (i / 32) * Math.PI * 2;
          const p = projectPoint({ x: Math.cos(a) * 0.72, y: Math.sin(a) * 0.72, z: sideZ }, cam, cx, cy, baseScale);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();

        // Carbon-ceramic brake disc glowing gently with temperature
        const discGlow = clamp((coreTemp - 85) / 40, 0, 1);
        ctx.fillStyle = `rgba(${Math.round(90 + discGlow * 145)}, ${Math.round(45 + discGlow * 35)}, 35, 0.75)`;
        ctx.beginPath();
        for (let i = 0; i <= 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          const p = projectPoint({ x: Math.cos(a) * 0.44, y: Math.sin(a) * 0.44, z: sideZ * 0.78 }, cam, cx, cy, baseScale);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.fill();

        // 5 dark titanium spokes
        ctx.strokeStyle = '#27272a';
        ctx.lineWidth = 5;
        for (let s = 0; s < 5; s++) {
          const a = (s / 5) * Math.PI * 2 + spin * 1.05;
          const p = projectPoint({ x: Math.cos(a) * 0.68, y: Math.sin(a) * 0.68, z: sideZ }, cam, cx, cy, baseScale);
          ctx.beginPath();
          ctx.moveTo(center.x, center.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
        ctx.strokeStyle = '#71717a';
        ctx.lineWidth = 1.2;
        for (let s = 0; s < 5; s++) {
          const a = (s / 5) * Math.PI * 2 + spin * 1.05;
          const p = projectPoint({ x: Math.cos(a) * 0.68, y: Math.sin(a) * 0.68, z: sideZ }, cam, cx, cy, baseScale);
          ctx.beginPath();
          ctx.moveTo(center.x, center.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }

        // Anodized red center-lock wheel nut
        ctx.fillStyle = '#e10600';
        ctx.beginPath();
        ctx.arc(center.x, center.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f5f5f7';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      });
    };

    const drawSurface = (width: number, h: number) => {
      const cx = width * 0.5;
      const cy = h * 0.58;
      const baseScale = Math.min(width, h) * 0.145;
      const cam = camRef.current;

      ctx.fillStyle = '#0e0e13';
      ctx.fillRect(0, 0, width, h);

      const gridX = 14;
      const gridZ = 10;
      const quads: { pts: { x: number; y: number }[]; z: number; color: string }[] = [];

      const degHeight = (ageNorm: number, tempNorm: number) => {
        const age = ageNorm * 30;
        const tBoost = 0.75 + tempNorm * 0.55;
        const cliffFactor = age > cliff ? Math.pow((age - cliff) * 0.12, 1.8) : 0;
        return clamp((age * degRate * tBoost + cliffFactor * 0.35) * 1.35, 0, 2.4);
      };

      for (let i = 0; i < gridX; i++) {
        for (let j = 0; j < gridZ; j++) {
          const ax = i / gridX;
          const bx = (i + 1) / gridX;
          const az = j / gridZ;
          const bz = (j + 1) / gridZ;

          const p00 = projectPoint({ x: (ax - 0.5) * 4.8, y: degHeight(ax, az) - 0.9, z: (az - 0.5) * 3.6 }, cam, cx, cy, baseScale);
          const p10 = projectPoint({ x: (bx - 0.5) * 4.8, y: degHeight(bx, az) - 0.9, z: (az - 0.5) * 3.6 }, cam, cx, cy, baseScale);
          const p11 = projectPoint({ x: (bx - 0.5) * 4.8, y: degHeight(bx, bz) - 0.9, z: (bz - 0.5) * 3.6 }, cam, cx, cy, baseScale);
          const p01 = projectPoint({ x: (ax - 0.5) * 4.8, y: degHeight(ax, bz) - 0.9, z: (bz - 0.5) * 3.6 }, cam, cx, cy, baseScale);

          const hVal = degHeight((ax + bx) * 0.5, (az + bz) * 0.5);
          quads.push({
            pts: [p00, p10, p11, p01],
            z: (p00.z + p10.z + p11.z + p01.z) * 0.25,
            color: heatColor(hVal / 2.2),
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
        ctx.fillStyle = q.color;
        ctx.globalAlpha = 0.78;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(14, 14, 19, 0.55)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      });

      const ageN = clamp(tyreAge / 30, 0, 1);
      const tempN = clamp((trackTemp - 18) / 28, 0, 1);
      const marker = projectPoint(
        { x: (ageN - 0.5) * 4.8, y: degHeight(ageN, tempN) - 0.72, z: (tempN - 0.5) * 3.6 },
        cam,
        cx,
        cy,
        baseScale
      );
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#e10600';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(marker.x, marker.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    };

    const draw = () => {
      const { width, height: h } = syncCanvasSize(canvas, ctx);
      if (!reduced) {
        spin += view === 'tyre' ? 0.018 : 0;
      }
      if (view === 'tyre') drawTyre(width, h);
      else drawSurface(width, h);

      if (!reduced) rafId = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(rafId);
  }, [compound, tyreAge, trackTemp, wear, cliff, degRate, view, coreTemp]);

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
    camRef.current.yaw = dragRef.current.yaw - (e.clientX - dragRef.current.x) * 0.01;
    camRef.current.pitch = clamp(dragRef.current.pitch + (e.clientY - dragRef.current.y) * 0.008, -0.2, 1.35);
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
        aria-label={`Interactive 3D ${compound} tyre wear and degradation surface visualization`}
      />

      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
        <div className="px-2.5 py-1 rounded bg-[#0b0b0f]/90 border border-f1-border text-[10px] font-mono text-f1-text">
          <span
            className="inline-block w-2 h-2 rounded-full mr-1.5"
            style={{ backgroundColor: compoundColors[compound] }}
          />
          {compound} • AGE {tyreAge}L
        </div>
        <div className="flex items-center gap-0.5 p-0.5 rounded bg-[#0b0b0f]/90 border border-f1-border">
          <button
            type="button"
            onClick={() => setView('tyre')}
            className={`px-2.5 py-1 rounded-sm text-[10px] font-mono uppercase border-0 ${
              view === 'tyre' ? 'bg-f1-red text-white font-semibold' : 'bg-transparent text-f1-muted'
            }`}
          >
            3D Tyre
          </button>
          <button
            type="button"
            onClick={() => setView('surface')}
            className={`px-2.5 py-1 rounded-sm text-[10px] font-mono uppercase border-0 ${
              view === 'surface' ? 'bg-f1-red text-white font-semibold' : 'bg-transparent text-f1-muted'
            }`}
          >
            Deg Surface
          </button>
        </div>
      </div>

      <div className="absolute bottom-3 left-3 right-3 grid grid-cols-3 gap-2 pointer-events-none">
        <div className="px-2.5 py-1.5 rounded bg-[#0b0b0f]/90 border border-f1-border text-center">
          <div className="text-[9px] font-mono text-f1-muted uppercase">Grip</div>
          <div className={`text-sm font-mono font-bold ${gripPct < 45 ? 'text-red-400' : gripPct < 70 ? 'text-amber-400' : 'text-emerald-400'}`}>
            {gripPct}%
          </div>
        </div>
        <div className="px-2.5 py-1.5 rounded bg-[#0b0b0f]/90 border border-f1-border text-center">
          <div className="text-[9px] font-mono text-f1-muted uppercase">Core Temp</div>
          <div className="text-sm font-mono font-bold text-f1-text">{coreTemp}°C</div>
        </div>
        <div className="px-2.5 py-1.5 rounded bg-[#0b0b0f]/90 border border-f1-border text-center">
          <div className="text-[9px] font-mono text-f1-muted uppercase">Cliff Est.</div>
          <div className="text-sm font-mono font-bold text-white">L{cliff}</div>
        </div>
      </div>
    </div>
  );
}
