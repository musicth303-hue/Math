import { useEffect, useRef } from 'react';
import type { CodexDomainId } from './economyTypes';

export type CodexBackdropZone = CodexDomainId | 'axiom_shop';

export const BACKDROP_ZONES: readonly CodexBackdropZone[] = [
  'arithmetic',
  'algebra',
  'geometry',
  'number_theory',
  'combinatorics',
  'analysis',
  'history',
  'axiom_shop',
] as const;

export const BACKDROP_CROSS_BLEND_MS = 480;
export const BACKDROP_FLIP_PULSE_MS = 280;

const VOID_BG = '#0B0D11';
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const GOLDEN_RATIO = (1 + Math.sqrt(5)) / 2;

/**
 * Giới hạn DPR tối đa 1.5 ở chế độ chuẩn và ép 1.0 ở chế độ ECO.
 */
export function computeBackdropDpr(devicePixelRatio: number, ecoMode: boolean): number {
  if (ecoMode) return 1.0;
  if (!Number.isFinite(devicePixelRatio) || devicePixelRatio <= 1) return 1.0;
  return Math.min(devicePixelRatio, 1.5);
}

/**
 * Nội suy mượt 0 → 1 theo đường cong cubic cho hiệu ứng chuyển vùng 480 ms.
 */
export function computeBackdropBlend(elapsedMs: number, durationMs = BACKDROP_CROSS_BLEND_MS): number {
  if (durationMs <= 0) return 1;
  const raw = Math.max(0, Math.min(1, elapsedMs / durationMs));
  return raw * raw * (3 - 2 * raw);
}

/**
 * Tạo sprite quầng sáng mềm 64×64 px ngoài màn bằng pixel falloff (không dùng gradient API).
 */
function createGlowSprite(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return null;

  const img = octx.createImageData(size, size);
  const data = img.data;
  const half = (size - 1) / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const falloff = Math.max(0, 1 - dist);
      const alpha = falloff * falloff * 0.14;
      const idx = (y * size + x) * 4;
      data[idx] = 232;
      data[idx + 1] = 188;
      data[idx + 2] = 122;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  octx.putImageData(img, 0, 0);
  return off;
}

function drawVogelVoronoi(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  alpha: number
): void {
  const cx = w * 0.5;
  const cy = h * 0.46;
  const maxR = Math.min(w, h) * 0.46;
  const count = 88;
  const pts: { x: number; y: number }[] = [];

  for (let i = 0; i < count; i++) {
    const r = maxR * Math.sqrt((i + 0.5) / count);
    const theta = i * GOLDEN_ANGLE + t * 0.08;
    pts.push({ x: cx + Math.cos(theta) * r, y: cy + Math.sin(theta) * r });
  }

  ctx.strokeStyle = `rgba(156, 194, 220, ${(alpha * 0.72).toFixed(4)})`;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const p = pts[i];
    if (i + 8 < count) {
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(pts[i + 8].x, pts[i + 8].y);
    }
    if (i + 13 < count) {
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(pts[i + 13].x, pts[i + 13].y);
    }
  }
  ctx.stroke();

  ctx.fillStyle = `rgba(236, 234, 228, ${(alpha * 0.92).toFixed(4)})`;
  for (let i = 0; i < count; i++) {
    ctx.beginPath();
    ctx.arc(pts[i].x, pts[i].y, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCrystalP6m(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  alpha: number
): void {
  const cx = w * 0.5;
  const cy = h * 0.48;
  const r = Math.min(w, h) * 0.14;
  ctx.strokeStyle = `rgba(216, 191, 142, ${(alpha * 0.78).toFixed(4)})`;
  ctx.lineWidth = 0.85;

  const rot = t * 0.04;
  for (let ring = 1; ring <= 3; ring++) {
    const rad = r * ring;
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) {
      const a = rot + (i * Math.PI) / 3;
      const x = cx + Math.cos(a) * rad;
      const y = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = rot + (i * Math.PI) / 3;
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * r * 3.4, cy + Math.sin(a) * r * 3.4);
  }
  ctx.stroke();
}

function drawPoincareDisk(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  alpha: number
): void {
  const cx = w * 0.5;
  const cy = h * 0.48;
  const R = Math.min(w, h) * 0.4;
  ctx.strokeStyle = `rgba(156, 194, 220, ${(alpha * 0.82).toFixed(4)})`;
  ctx.lineWidth = 0.9;

  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.stroke();

  const count = 10;
  for (let i = 0; i < count; i++) {
    const a = (i * Math.PI * 2) / count + t * 0.05;
    const d = R * 1.38;
    const arcR = Math.sqrt(d * d - R * R);
    const ox = cx + Math.cos(a) * d;
    const oy = cy + Math.sin(a) * d;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.beginPath();
    ctx.arc(ox, oy, arcR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawFourierEpicycles(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  alpha: number
): void {
  const cx = w * 0.5;
  const cy = h * 0.46;
  const baseR = Math.min(w, h) * 0.22;
  const radii = [baseR, baseR * 0.46, baseR * 0.24, baseR * 0.14];
  const speeds = [1, -2.5, 4.2, -6.1];

  ctx.strokeStyle = `rgba(168, 176, 188, ${(alpha * 0.72).toFixed(4)})`;
  ctx.lineWidth = 0.85;

  let x = cx;
  let y = cy;
  for (let i = 0; i < radii.length; i++) {
    ctx.beginPath();
    ctx.arc(x, y, radii[i], 0, Math.PI * 2);
    ctx.stroke();
    const ang = t * 0.45 * speeds[i];
    const nx = x + Math.cos(ang) * radii[i];
    const ny = y + Math.sin(ang) * radii[i];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(nx, ny);
    ctx.stroke();
    x = nx;
    y = ny;
  }

  ctx.strokeStyle = `rgba(232, 188, 122, ${(alpha * 0.88).toFixed(4)})`;
  ctx.beginPath();
  for (let s = 0; s <= 120; s++) {
    const phi = (s / 120) * Math.PI * 2;
    let tx = cx;
    let ty = cy;
    for (let i = 0; i < radii.length; i++) {
      tx += Math.cos(phi * speeds[i] + t * 0.2) * radii[i];
      ty += Math.sin(phi * speeds[i] + t * 0.2) * radii[i];
    }
    if (s === 0) ctx.moveTo(tx, ty);
    else ctx.lineTo(tx, ty);
  }
  ctx.stroke();
}

function drawLissajous(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  alpha: number
): void {
  const cx = w * 0.5;
  const cy = h * 0.48;
  const rx = Math.min(w, h) * 0.36;
  const ry = Math.min(w, h) * 0.32;
  const phase = t * 0.22;

  ctx.lineWidth = 0.9;
  const pairs: readonly [number, number, number, string][] = [
    [3, 4, phase, `rgba(216, 191, 142, ${(alpha * 0.85).toFixed(4)})`],
    [5, 4, phase * 0.6 + 0.9, `rgba(156, 194, 220, ${(alpha * 0.65).toFixed(4)})`],
  ];

  for (const [a, b, d, color] of pairs) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (let i = 0; i <= 180; i++) {
      const u = (i / 180) * Math.PI * 2;
      const x = cx + Math.sin(a * u + d) * rx;
      const y = cy + Math.sin(b * u) * ry;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function drawDivergenceFreeField(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  alpha: number
): void {
  const cols = 10;
  const rows = 14;
  const cellW = w / cols;
  const cellH = h / rows;
  const segLen = Math.min(cellW, cellH) * 0.44;
  const k = 0.011;

  ctx.strokeStyle = `rgba(143, 196, 168, ${(alpha * 0.78).toFixed(4)})`;
  ctx.lineWidth = 0.9;
  ctx.beginPath();

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = (c + 0.5) * cellW;
      const y = (r + 0.5) * cellH;
      // Streamfunction psi = sin(k*x + 0.3*t)*cos(k*y - 0.2*t) -> curl (vx, vy)
      const vx = Math.sin(k * x + t * 0.25) * Math.sin(k * y - t * 0.18);
      const vy = Math.cos(k * x + t * 0.25) * Math.cos(k * y - t * 0.18);
      const mag = Math.hypot(vx, vy) || 1;
      const dx = (vx / mag) * segLen;
      const dy = (vy / mag) * segLen;
      ctx.moveTo(x - dx * 0.5, y - dy * 0.5);
      ctx.lineTo(x + dx * 0.5, y + dy * 0.5);
    }
  }
  ctx.stroke();
}

function drawInterferenceWaves(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  alpha: number
): void {
  const f1x = w * 0.32;
  const f1y = h * 0.42;
  const f2x = w * 0.68;
  const f2y = h * 0.56;
  const maxR = Math.hypot(w, h) * 0.6;
  const spacing = 32;
  const offset = (t * 9) % spacing;

  ctx.strokeStyle = `rgba(232, 188, 122, ${(alpha * 0.72).toFixed(4)})`;
  ctx.lineWidth = 0.85;

  for (let r = offset; r < maxR; r += spacing) {
    ctx.beginPath();
    ctx.arc(f1x, f1y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(f2x, f2y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawAstrolabeVernier(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  alpha: number
): void {
  const cx = w * 0.5;
  const cy = h * 0.48;
  const outerR = Math.min(w, h) * 0.42;
  const innerR = outerR * 0.72;

  ctx.strokeStyle = `rgba(232, 188, 122, ${(alpha * 0.85).toFixed(4)})`;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.stroke();

  // Vernier degree ticks
  ctx.beginPath();
  const rot = t * 0.05;
  for (let i = 0; i < 72; i++) {
    const a = rot + (i * Math.PI * 2) / 72;
    const len = i % 6 === 0 ? 11 : 5;
    ctx.moveTo(cx + Math.cos(a) * (outerR - len), cy + Math.sin(a) * (outerR - len));
    ctx.lineTo(cx + Math.cos(a) * outerR, cy + Math.sin(a) * outerR);
  }
  ctx.stroke();

  // Golden logarithmic spiral
  const b = Math.log(GOLDEN_RATIO) / (Math.PI / 2);
  ctx.strokeStyle = `rgba(230, 232, 237, ${(alpha * 0.8).toFixed(4)})`;
  ctx.beginPath();
  for (let i = 0; i <= 140; i++) {
    const theta = (i / 140) * Math.PI * 4.2 + rot * 1.4;
    const r = Math.min(outerR, 6 * Math.exp(b * theta * 0.58));
    const x = cx + Math.cos(theta) * r;
    const y = cy + Math.sin(theta) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function drawZonePattern(
  ctx: CanvasRenderingContext2D,
  zone: CodexBackdropZone,
  w: number,
  h: number,
  t: number,
  alpha: number
): void {
  if (alpha <= 0.002) return;
  switch (zone) {
    case 'arithmetic':
      drawVogelVoronoi(ctx, w, h, t, alpha);
      break;
    case 'algebra':
      drawCrystalP6m(ctx, w, h, t, alpha);
      break;
    case 'geometry':
      drawPoincareDisk(ctx, w, h, t, alpha);
      break;
    case 'number_theory':
      drawFourierEpicycles(ctx, w, h, t, alpha);
      break;
    case 'combinatorics':
      drawLissajous(ctx, w, h, t, alpha);
      break;
    case 'analysis':
      drawDivergenceFreeField(ctx, w, h, t, alpha);
      break;
    case 'history':
      drawInterferenceWaves(ctx, w, h, t, alpha);
      break;
    case 'axiom_shop':
      drawAstrolabeVernier(ctx, w, h, t, alpha);
      break;
  }
}

export interface CodexBackdropProps {
  zoneId: CodexBackdropZone;
  ecoMode?: boolean;
  /** Tăng giá trị này để kích hoạt xung pha dịu 280 ms khi lật thẻ */
  flipPulseKey?: number;
}

export function CodexBackdrop({
  zoneId,
  ecoMode = false,
  flipPulseKey = 0,
}: CodexBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const currentZoneRef = useRef<CodexBackdropZone>(zoneId);
  const prevZoneRef = useRef<CodexBackdropZone>(zoneId);
  const blendStartRef = useRef<number>(0);
  const pulseStartRef = useRef<number>(-BACKDROP_FLIP_PULSE_MS);
  const spriteRef = useRef<HTMLCanvasElement | null>(null);
  const redrawNowRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (zoneId !== currentZoneRef.current) {
      prevZoneRef.current = currentZoneRef.current;
      currentZoneRef.current = zoneId;
      blendStartRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
      redrawNowRef.current?.();
    }
  }, [zoneId]);

  useEffect(() => {
    if (flipPulseKey > 0) {
      pulseStartRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
      redrawNowRef.current?.();
    }
  }, [flipPulseKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    if (!spriteRef.current) {
      spriteRef.current = createGlowSprite();
    }

    const mediaQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    let reducedMotion = mediaQuery?.matches ?? false;
    let rafId: number | null = null;
    let width = 0;
    let height = 0;

    const resize = () => {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 360;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
      const dpr = computeBackdropDpr(
        typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
        ecoMode
      );
      width = vw;
      height = vh;
      canvas.width = Math.max(1, Math.round(vw * dpr));
      canvas.height = Math.max(1, Math.round(vh * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const renderFrame = (nowMs: number) => {
      ctx.fillStyle = VOID_BG;
      ctx.fillRect(0, 0, width, height);

      const t = nowMs * 0.001;
      const pulseElapsed = nowMs - pulseStartRef.current;
      const pulseBoost =
        pulseElapsed >= 0 && pulseElapsed < BACKDROP_FLIP_PULSE_MS
          ? Math.sin((pulseElapsed / BACKDROP_FLIP_PULSE_MS) * Math.PI) * 0.024
          : 0;

      const sprite = spriteRef.current;
      if (sprite) {
        const glowSize = Math.min(width, height) * 0.92;
        ctx.globalAlpha = 0.68 + pulseBoost * 4;
        ctx.drawImage(sprite, width * 0.5 - glowSize * 0.5, height * 0.44 - glowSize * 0.5, glowSize, glowSize);
        ctx.globalAlpha = 1;
      }

      const baseAlpha = 0.106 + pulseBoost; // luôn trong vùng 0.09–0.13 rõ nét trên OLED
      const blendElapsed = nowMs - blendStartRef.current;
      const blend =
        prevZoneRef.current === currentZoneRef.current
          ? 1
          : computeBackdropBlend(blendElapsed, BACKDROP_CROSS_BLEND_MS);

      if (blend < 1) {
        drawZonePattern(ctx, prevZoneRef.current, width, height, t, baseAlpha * (1 - blend));
        drawZonePattern(ctx, currentZoneRef.current, width, height, t, baseAlpha * blend);
      } else {
        prevZoneRef.current = currentZoneRef.current;
        drawZonePattern(ctx, currentZoneRef.current, width, height, t, baseAlpha);
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = (nowMs: number) => {
      rafId = null;
      if (document.hidden || ecoMode || reducedMotion) return;
      renderFrame(nowMs);
      rafId = requestAnimationFrame(tick);
    };

    const startOrRenderOnce = () => {
      stopLoop();
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      renderFrame(now);
      if (!document.hidden && !ecoMode && !reducedMotion) {
        rafId = requestAnimationFrame(tick);
      }
    };

    redrawNowRef.current = startOrRenderOnce;

    const onResize = () => {
      resize();
      startOrRenderOnce();
    };
    const onVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startOrRenderOnce();
      }
    };
    const onMotionChange = (ev: MediaQueryListEvent) => {
      reducedMotion = ev.matches;
      startOrRenderOnce();
    };

    resize();
    startOrRenderOnce();

    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    mediaQuery?.addEventListener?.('change', onMotionChange);

    return () => {
      redrawNowRef.current = null;
      stopLoop();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      mediaQuery?.removeEventListener?.('change', onMotionChange);
    };
  }, [ecoMode]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: -10,
        pointerEvents: 'none',
        width: '100%',
        height: '100%',
      }}
    />
  );
}
