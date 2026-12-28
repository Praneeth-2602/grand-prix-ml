/**
 * Lightweight, zero-dependency 3D projection and color utilities for interactive
 * Canvas 2D Web-style 3D viewports. Works seamlessly with React 19, Next.js 15
 * SSR, offline builds, and jsdom tests.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ProjectedPoint {
  x: number;
  y: number;
  z: number; // depth in camera space (larger = further away)
  scale: number;
}

export interface OrbitCamera {
  yaw: number;   // radians, rotation around Y axis
  pitch: number; // radians, tilt up/down
  zoom: number;  // scale multiplier (default 1)
  fov: number;   // perspective distance (larger = flatter/more isometric)
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpColor(hexA: string, hexB: string, t: number): string {
  const c = clamp(t, 0, 1);
  const a = parseInt(hexA.replace('#', ''), 16);
  const b = parseInt(hexB.replace('#', ''), 16);
  const rA = (a >> 16) & 255;
  const gA = (a >> 8) & 255;
  const bA = a & 255;
  const rB = (b >> 16) & 255;
  const gB = (b >> 8) & 255;
  const bB = b & 255;
  const r = Math.round(lerp(rA, rB, c));
  const g = Math.round(lerp(gA, gB, c));
  const bl = Math.round(lerp(bA, bB, c));
  return `rgb(${r}, ${g}, ${bl})`;
}

export function heatColor(t: number): string {
  const c = clamp(t, 0, 1);
  if (c < 0.33) return lerpColor('#10b981', '#eab308', c / 0.33);
  if (c < 0.66) return lerpColor('#eab308', '#f97316', (c - 0.33) / 0.33);
  return lerpColor('#f97316', '#ef4444', (c - 0.66) / 0.34);
}

export function projectPoint(
  p: Vec3,
  cam: OrbitCamera,
  cx: number,
  cy: number,
  baseScale: number
): ProjectedPoint {
  const cosY = Math.cos(cam.yaw);
  const sinY = Math.sin(cam.yaw);
  const cosP = Math.cos(cam.pitch);
  const sinP = Math.sin(cam.pitch);

  // Rotate around Y axis (yaw)
  const rx = p.x * cosY - p.z * sinY;
  const rz1 = p.x * sinY + p.z * cosY;

  // Rotate around X axis (pitch)
  const ry = p.y * cosP - rz1 * sinP;
  const rz = p.y * sinP + rz1 * cosP;

  const persp = cam.fov / Math.max(cam.fov + rz, 1.2);
  const scale = persp * baseScale * cam.zoom;

  return {
    x: cx + rx * scale,
    y: cy - ry * scale,
    z: rz,
    scale,
  };
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function safeGet2dContext(canvas: HTMLCanvasElement | null): CanvasRenderingContext2D | null {
  if (!canvas) return null;
  try {
    return canvas.getContext('2d');
  } catch {
    return null;
  }
}

export function syncCanvasSize(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D
): { width: number; height: number; dpr: number } {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect.width || canvas.clientWidth || 640));
  const height = Math.max(1, Math.round(rect.height || canvas.clientHeight || 360));
  const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
  const targetW = Math.round(width * dpr);
  const targetH = Math.round(height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { width, height, dpr };
}

/** Draw a subtle perspective ground grid in 3D space. */
export function drawGroundGrid(
  ctx: CanvasRenderingContext2D,
  cam: OrbitCamera,
  cx: number,
  cy: number,
  baseScale: number,
  halfExtent = 5,
  step = 1,
  y = -1.2,
  color = 'rgba(56, 189, 248, 0.08)'
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -halfExtent; i <= halfExtent; i += step) {
    const a = projectPoint({ x: i, y, z: -halfExtent }, cam, cx, cy, baseScale);
    const b = projectPoint({ x: i, y, z: halfExtent }, cam, cx, cy, baseScale);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);

    const c = projectPoint({ x: -halfExtent, y, z: i }, cam, cx, cy, baseScale);
    const d = projectPoint({ x: halfExtent, y, z: i }, cam, cx, cy, baseScale);
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
  }
  ctx.stroke();
  ctx.restore();
}

/** Draw a cubic Bezier 3D curve sampled into 2D segments. */
export function sampleCubicBezier3D(
  p0: Vec3,
  p1: Vec3,
  p2: Vec3,
  p3: Vec3,
  t: number
): Vec3 {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const mt3 = mt2 * mt;
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: mt3 * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t3 * p3.x,
    y: mt3 * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t3 * p3.y,
    z: mt3 * p0.z + 3 * mt2 * t * p1.z + 3 * mt * t2 * p2.z + t3 * p3.z,
  };
}
