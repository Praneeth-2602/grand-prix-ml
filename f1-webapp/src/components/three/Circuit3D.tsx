'use client';

import { useEffect, useRef, useState } from 'react';
import type { CarPosition } from '@/lib/replay/playback';
import { compoundColors, teamColors } from '@/design/tokens';
import {
  type OrbitCamera,
  type Vec3,
  clamp,
  lerp,
  prefersReducedMotion,
  projectPoint,
  safeGet2dContext,
  syncCanvasSize,
} from '@/lib/render3d';

/**
 * Circuit de Monaco 3D layout with realistic elevation profile:
 * Start/Finish -> Sainte-Dévote climb -> Beau Rivage -> Casino Square (+42m)
 * -> Mirabeau -> Fairmont Hairpin -> Portier -> Tunnel -> Nouvelle Chicane
 * -> Tabac -> Swimming Pool -> La Rascasse -> Anthony Noghes.
 */
const MONACO_3D: Vec3[] = [
  { x: -2.5, y: 0.02, z: 2.0 },   // 0 Start/Finish
  { x: -0.4, y: 0.04, z: 2.15 },  // 1 Main straight
  { x: 1.55, y: 0.14, z: 1.9 },   // 2 Sainte-Dévote
  { x: 2.55, y: 0.55, z: 1.15 },  // 3 Beau Rivage climb
  { x: 3.05, y: 0.92, z: 0.2 },   // 4 Massenet
  { x: 2.75, y: 1.04, z: -0.85 }, // 5 Casino Square
  { x: 1.95, y: 0.78, z: -1.35 }, // 6 Mirabeau
  { x: 1.15, y: 0.36, z: -1.05 }, // 7 Fairmont Hairpin
  { x: 0.85, y: 0.12, z: -1.85 }, // 8 Portier
  { x: -0.55, y: 0.06, z: -2.1 }, // 9 Tunnel
  { x: -1.95, y: 0.03, z: -1.65 },// 10 Nouvelle Chicane
  { x: -2.7, y: 0.03, z: -0.7 },  // 11 Tabac
  { x: -2.85, y: 0.04, z: 0.28 }, // 12 Swimming Pool
  { x: -3.15, y: 0.06, z: 1.08 }, // 13 La Rascasse
  { x: -2.9, y: 0.02, z: 1.72 },  // 14 Anthony Noghes
];

const HARBOR_POLYGON: Vec3[] = [
  { x: -2.3, y: -0.18, z: 1.55 },
  { x: -0.3, y: -0.18, z: 1.7 },
  { x: 0.65, y: -0.18, z: -1.45 },
  { x: -1.85, y: -0.18, z: -1.3 },
  { x: -2.4, y: -0.18, z: -0.4 },
  { x: -2.48, y: -0.18, z: 0.65 },
];

const YACHTS: { x: number; z: number; angle: number; len: number }[] = [
  { x: -1.45, z: -0.65, angle: 0.25, len: 0.38 },
  { x: -1.1, z: -0.1, angle: 0.15, len: 0.3 },
  { x: -1.35, z: 0.55, angle: -0.1, len: 0.42 },
  { x: -0.75, z: 0.85, angle: 0.05, len: 0.28 },
];

function sampleCircuit(u: number): Vec3 {
  const n = MONACO_3D.length;
  const wrapped = ((u % 1) + 1) % 1;
  const f = wrapped * n;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const t = f - Math.floor(f);
  // Smoothstep for natural corner flow
  const s = t * t * (3 - 2 * t);
  const a = MONACO_3D[i0];
  const b = MONACO_3D[i1];
  return {
    x: lerp(a.x, b.x, s),
    y: lerp(a.y, b.y, s),
    z: lerp(a.z, b.z, s),
  };
}

type CameraMode = 'orbit' | 'broadcast' | 'top';

export interface Circuit3DProps {
  cars: CarPosition[];
  currentLap: number;
  totalLaps: number;
  lapProgress?: number; // 0..1 continuous progress within the current lap
  isPlaying?: boolean;
  hasSafetyCar?: boolean;
  height?: number;
}

export function Circuit3D({
  cars,
  currentLap,
  totalLaps,
  lapProgress = 0,
  isPlaying = false,
  hasSafetyCar = false,
  height = 460,
}: Circuit3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraMode, setCameraMode] = useState<CameraMode>('orbit');
  const camRef = useRef<OrbitCamera>({ yaw: -0.45, pitch: 0.58, zoom: 1.0, fov: 13.5 });
  const dragRef = useRef<{ active: boolean; x: number; y: number; yaw: number; pitch: number }>({
    active: false,
    x: 0,
    y: 0,
    yaw: 0,
    pitch: 0,
  });

  useEffect(() => {
    if (cameraMode === 'broadcast') {
      camRef.current = { yaw: -0.82, pitch: 0.36, zoom: 1.15, fov: 11.5 };
    } else if (cameraMode === 'top') {
      camRef.current = { yaw: 0, pitch: 1.48, zoom: 1.1, fov: 17 };
    } else {
      camRef.current = { yaw: -0.45, pitch: 0.58, zoom: 1.0, fov: 13.5 };
    }
  }, [cameraMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = safeGet2dContext(canvas);
    if (!canvas || !ctx) return;

    const reduced = prefersReducedMotion();
    let rafId = 0;

    const draw = () => {
      const { width, height: h } = syncCanvasSize(canvas, ctx);
      const cx = width * 0.5;
      const cy = h * 0.56;
      const baseScale = Math.min(width, h) * 0.148;
      const cam = camRef.current;

      if (cameraMode === 'orbit' && !dragRef.current.active && !reduced) {
        cam.yaw -= 0.0012;
      }

      // Clean matte architectural backdrop (no glowing neon blobs)
      ctx.clearRect(0, 0, width, h);
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0c0c11');
      bg.addColorStop(1, '#121319');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, h);

      // Base diorama slab shadow
      const slab = [
        { x: -4.1, y: -0.35, z: -2.9 },
        { x: 4.1, y: -0.35, z: -2.9 },
        { x: 4.1, y: -0.35, z: 2.9 },
        { x: -4.1, y: -0.35, z: 2.9 },
      ].map((p) => projectPoint(p, cam, cx, cy, baseScale));

      ctx.save();
      ctx.fillStyle = '#181920';
      ctx.strokeStyle = '#2b2d38';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      slab.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Subtle architectural grid on slab
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.lineWidth = 1;
      for (let i = -3; i <= 3; i += 1) {
        const a = projectPoint({ x: i, y: -0.34, z: -2.9 }, cam, cx, cy, baseScale);
        const b = projectPoint({ x: i, y: -0.34, z: 2.9 }, cam, cx, cy, baseScale);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      for (let j = -2; j <= 2; j += 1) {
        const c = projectPoint({ x: -4.1, y: -0.34, z: j }, cam, cx, cy, baseScale);
        const d = projectPoint({ x: 4.1, y: -0.34, z: j }, cam, cx, cy, baseScale);
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.stroke();
      }
      ctx.restore();

      // Mediterranean Harbor water basin
      ctx.save();
      const harborPts = HARBOR_POLYGON.map((p) => projectPoint(p, cam, cx, cy, baseScale));
      ctx.fillStyle = '#12263a';
      ctx.strokeStyle = '#274463';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      harborPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Moored yacht silhouettes
      YACHTS.forEach((y) => {
        const dx = Math.cos(y.angle) * y.len * 0.5;
        const dz = Math.sin(y.angle) * y.len * 0.5;
        const stern = projectPoint({ x: y.x - dx, y: -0.15, z: y.z - dz }, cam, cx, cy, baseScale);
        const bow = projectPoint({ x: y.x + dx, y: -0.15, z: y.z + dz }, cam, cx, cy, baseScale);
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(stern.x, stern.y);
        ctx.lineTo(bow.x, bow.y);
        ctx.stroke();
      });
      ctx.restore();

      const samples = 180;
      const trackPts = Array.from({ length: samples + 1 }, (_, i) => {
        const u = i / samples;
        const p3 = sampleCircuit(u);
        return {
          u,
          p3,
          pr: projectPoint(p3, cam, cx, cy, baseScale),
          base: projectPoint({ x: p3.x, y: -0.34, z: p3.z }, cam, cx, cy, baseScale),
        };
      });

      // Retaining wall / elevation structure under track
      ctx.save();
      for (let i = 0; i < samples; i++) {
        const a = trackPts[i];
        const b = trackPts[i + 1];
        if (a.p3.y > 0.08 || b.p3.y > 0.08) {
          ctx.fillStyle = a.p3.y > 0.55 ? 'rgba(42, 43, 52, 0.9)' : 'rgba(30, 32, 40, 0.85)';
          ctx.beginPath();
          ctx.moveTo(a.pr.x, a.pr.y);
          ctx.lineTo(b.pr.x, b.pr.y);
          ctx.lineTo(b.base.x, b.base.y);
          ctx.lineTo(a.base.x, a.base.y);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();

      // Track shadow on slab
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 20;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      trackPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.base.x, p.base.y) : ctx.lineTo(p.base.x, p.base.y)));
      ctx.stroke();
      ctx.restore();

      // Outer alternating Red/White FIA Kerbs
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'butt';
      for (let i = 0; i < samples; i += 2) {
        const a = trackPts[i];
        const b = trackPts[Math.min(i + 2, samples)];
        ctx.strokeStyle = hasSafetyCar
          ? i % 4 === 0 ? '#f5b800' : '#262632'
          : i % 4 === 0 ? '#c8102e' : '#dcdce2';
        ctx.lineWidth = 21;
        ctx.beginPath();
        ctx.moveTo(a.pr.x, a.pr.y);
        ctx.lineTo(b.pr.x, b.pr.y);
        ctx.stroke();
      }

      // Asphalt surface
      ctx.strokeStyle = '#25262e';
      ctx.lineWidth = 15.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      trackPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.pr.x, p.pr.y) : ctx.lineTo(p.pr.x, p.pr.y)));
      ctx.stroke();

      // Subtle center racing line
      ctx.strokeStyle = hasSafetyCar ? 'rgba(245, 184, 0, 0.65)' : 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Pit lane parallel to main straight
      ctx.save();
      const pitA = projectPoint({ x: -2.25, y: 0.03, z: 1.78 }, cam, cx, cy, baseScale);
      const pitB = projectPoint({ x: -0.2, y: 0.04, z: 1.88 }, cam, cx, cy, baseScale);
      ctx.strokeStyle = '#333440';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(pitA.x, pitA.y);
      ctx.lineTo(pitB.x, pitB.y);
      ctx.stroke();
      ctx.restore();

      // Tunnel roof arch (Portier -> Nouvelle Chicane, u ~ 0.56..0.64)
      ctx.save();
      ctx.strokeStyle = 'rgba(200, 204, 214, 0.35)';
      ctx.lineWidth = 22;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      let started = false;
      for (const p of trackPts) {
        if (p.u >= 0.56 && p.u <= 0.64) {
          const roof = projectPoint({ x: p.p3.x, y: p.p3.y + 0.14, z: p.p3.z }, cam, cx, cy, baseScale);
          if (!started) {
            ctx.moveTo(roof.x, roof.y);
            started = true;
          } else {
            ctx.lineTo(roof.x, roof.y);
          }
        }
      }
      ctx.stroke();
      ctx.restore();

      // Start/Finish Gantry & Label
      const sf = trackPts[0].pr;
      ctx.save();
      ctx.fillStyle = '#f5f5f7';
      ctx.beginPath();
      ctx.arc(sf.x, sf.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 9px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = '#e5e5ea';
      ctx.textAlign = 'center';
      ctx.fillText('START / FINISH', sf.x, sf.y + 18);

      const casino = projectPoint({ x: 2.75, y: 1.25, z: -0.85 }, cam, cx, cy, baseScale);
      ctx.fillStyle = '#a1a1aa';
      ctx.fillText('CASINO SQ  +42m', casino.x, casino.y - 6);

      const tunnelLbl = projectPoint({ x: -0.55, y: 0.35, z: -2.1 }, cam, cx, cy, baseScale);
      ctx.fillText('TUNNEL', tunnelLbl.x, tunnelLbl.y - 6);

      const poolLbl = projectPoint({ x: -2.85, y: 0.25, z: 0.28 }, cam, cx, cy, baseScale);
      ctx.fillText('POOL', poolLbl.x - 18, poolLbl.y);
      ctx.restore();

      // Draw oriented F1 car silhouettes sorted by depth
      const racePhase = (currentLap - 1) + lapProgress;
      const carItems = cars
        .map((car) => {
          const u = racePhase - car.gap * 0.011;
          const p3 = sampleCircuit(u);
          const pAhead = sampleCircuit(u + 0.012);
          const pr = projectPoint({ x: p3.x, y: p3.y + 0.06, z: p3.z }, cam, cx, cy, baseScale);
          const prAhead = projectPoint({ x: pAhead.x, y: pAhead.y + 0.06, z: pAhead.z }, cam, cx, cy, baseScale);
          const heading = Math.atan2(prAhead.y - pr.y, prAhead.x - pr.x);
          return { car, pr, heading };
        })
        .sort((a, b) => b.pr.z - a.pr.z);

      carItems.forEach(({ car, pr, heading }) => {
        const tColor = teamColors[car.driverId] ?? '#e10600';
        const cColor = compoundColors[car.compound] ?? '#e8e8ec';

        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(heading);

        // Car drop shadow
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.roundRect(-10, -4, 20, 8, 2);
        ctx.fill();

        // Rear wing
        ctx.fillStyle = '#111115';
        ctx.fillRect(-10, -5, 3, 10);

        // Main chassis fuselage
        ctx.fillStyle = tColor;
        ctx.beginPath();
        ctx.moveTo(11, 0);     // nose tip
        ctx.lineTo(3, -3.5);
        ctx.lineTo(-8, -3.5);
        ctx.lineTo(-8, 3.5);
        ctx.lineTo(3, 3.5);
        ctx.closePath();
        ctx.fill();

        // Front wing
        ctx.fillStyle = '#e5e5ea';
        ctx.fillRect(8, -5.5, 2.2, 11);

        // Compound-colored tyre rectangles
        ctx.fillStyle = cColor;
        ctx.fillRect(4, -5.2, 3.6, 1.8);
        ctx.fillRect(4, 3.4, 3.6, 1.8);
        ctx.fillRect(-6.5, -5.2, 4, 1.8);
        ctx.fillRect(-6.5, 3.4, 4, 1.8);

        // Cockpit halo
        ctx.fillStyle = '#0b0b0f';
        ctx.beginPath();
        ctx.ellipse(-1, 0, 3, 1.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Clean driver timing tag above car
        const tagY = pr.y - 20;
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pr.x, pr.y - 6);
        ctx.lineTo(pr.x, tagY + 8);
        ctx.stroke();

        ctx.fillStyle = '#121218';
        ctx.strokeStyle = '#2d2d3a';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(pr.x - 24, tagY - 8, 48, 16, 3);
        ctx.fill();
        ctx.stroke();

        // Team accent pip
        ctx.fillStyle = tColor;
        ctx.fillRect(pr.x - 24, tagY - 8, 3, 16);

        ctx.fillStyle = '#f5f5f7';
        ctx.font = '700 9px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`P${car.position} ${car.driverId}`, pr.x + 1, tagY + 3);
        ctx.restore();
      });

      if (!reduced && cameraMode === 'orbit') {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => cancelAnimationFrame(rafId);
  }, [cars, currentLap, lapProgress, isPlaying, hasSafetyCar, cameraMode]);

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
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    // FIXED: dragging right rotates foreground right naturally
    camRef.current.yaw = dragRef.current.yaw - dx * 0.008;
    camRef.current.pitch = clamp(dragRef.current.pitch + dy * 0.006, 0.14, 1.5);
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    camRef.current.zoom = clamp(camRef.current.zoom - e.deltaY * 0.001, 0.72, 1.8);
  };

  return (
    <div className="f1-3d-frame">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className="w-full block cursor-grab active:cursor-grabbing touch-none"
        style={{ height }}
        aria-label="Interactive 3D Circuit de Monaco track diorama with live F1 car silhouettes and elevation"
      />

      {/* Minimal Broadcast HUD */}
      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="px-2.5 py-1 rounded bg-[#0b0b0f]/90 border border-f1-border text-[11px] font-mono text-f1-text">
            MONACO <span className="text-f1-muted">|</span> LAP{' '}
            <span className="font-bold text-white tabular-nums">{currentLap}</span>
            <span className="text-f1-muted">/{totalLaps}</span>
          </div>
          {hasSafetyCar && (
            <div className="px-2.5 py-1 rounded bg-amber-500 text-black text-[11px] font-mono font-bold tracking-wider">
              SAFETY CAR
            </div>
          )}
        </div>

        <div className="flex items-center gap-0.5 p-0.5 rounded bg-[#0b0b0f]/90 border border-f1-border">
          {(['orbit', 'broadcast', 'top'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setCameraMode(mode)}
              className={`px-2.5 py-1 rounded-sm text-[10px] font-mono uppercase border-0 ${
                cameraMode === mode
                  ? 'bg-f1-red text-white font-semibold'
                  : 'bg-transparent text-f1-muted hover:text-white'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between pointer-events-none text-[10px] font-mono text-f1-muted">
        <span>Drag to rotate • Scroll to zoom</span>
        <span>Tyre color = active compound</span>
      </div>
    </div>
  );
}
