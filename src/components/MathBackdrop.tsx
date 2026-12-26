import { useEffect, useRef } from 'react';
import { ambientAudio } from '../utils/ambientAudio';
import {
  applyBackdropEventToPulse,
  clampDpr,
  computeCurveY,
  computeParallaxOffset,
  createBackdropScene,
  createPulseState,
  stepPulseState,
  subscribeBackdropEvents,
  type BackdropAxis,
  type BackdropCurve,
  type BackdropGeometry,
  type BackdropGlyph,
  type BackdropLayer,
  type BackdropPulseState,
  type BackdropScene,
  type BackdropStream,
} from '../utils/mathBackdrop';

export interface MathBackdropProps {
  screen?: 'home' | 'play' | 'summary';
  accentRgb?: string;
}

const DEFAULT_ACCENT_RGB = '45, 212, 191';

function hexToRgbTriplet(input: string | undefined): string {
  if (!input) return DEFAULT_ACCENT_RGB;
  const trimmed = input.trim();
  if (/^\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}$/.test(trimmed)) return trimmed;
  const match = /^#?([0-9a-fA-F]{6})$/.exec(trimmed);
  if (!match) return DEFAULT_ACCENT_RGB;
  const hex = match[1];
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

function drawAxis(
  ctx: CanvasRenderingContext2D,
  axis: BackdropAxis,
  scrollY: number,
  alphaScale: number,
  pulseBoost: number
) {
  const half = axis.length * 0.5;
  const offsetY = computeParallaxOffset(scrollY, axis.depth, 72);
  const alpha = Math.min(0.16, (axis.alpha + pulseBoost * 0.025) * alphaScale);

  ctx.save();
  ctx.translate(axis.x, axis.y + offsetY);
  ctx.rotate(axis.angleRad);
  ctx.strokeStyle = `rgba(226, 232, 240, ${alpha.toFixed(3)})`;
  ctx.lineWidth = 1;

  // Primary axes
  ctx.beginPath();
  ctx.moveTo(-half, 0);
  ctx.lineTo(half, 0);
  ctx.moveTo(0, -half * 0.65);
  ctx.lineTo(0, half * 0.65);
  ctx.stroke();

  // Subtle tick marks along the main axis
  ctx.beginPath();
  const maxTick = Math.min(half - axis.tickSpacing, 320);
  for (let d = axis.tickSpacing; d <= maxTick; d += axis.tickSpacing) {
    ctx.moveTo(d, -4);
    ctx.lineTo(d, 4);
    ctx.moveTo(-d, -4);
    ctx.lineTo(-d, 4);
  }
  const maxYTick = Math.min(half * 0.55, 220);
  for (let d = axis.tickSpacing; d <= maxYTick; d += axis.tickSpacing) {
    ctx.moveTo(-3.5, d);
    ctx.lineTo(3.5, d);
    ctx.moveTo(-3.5, -d);
    ctx.lineTo(3.5, -d);
  }
  ctx.stroke();

  // Crisp small origin ring
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function drawCurve(
  ctx: CanvasRenderingContext2D,
  curve: BackdropCurve,
  sceneW: number,
  sceneH: number,
  elapsed: number,
  scrollY: number,
  alphaScale: number,
  pulseBoost: number
) {
  const span = Math.max(sceneW, sceneH) * curve.spanRatio;
  const half = span * 0.5;
  const offsetY = computeParallaxOffset(scrollY, curve.depth, 84);
  const alpha = Math.min(0.22, (curve.alpha + pulseBoost * 0.06) * alphaScale);
  const phase = curve.phase + elapsed * curve.driftSpeed;
  const steps = sceneW >= 640 ? 60 : 42;

  ctx.save();
  ctx.translate(sceneW * 0.5, sceneH * curve.yCenterRatio + offsetY);
  ctx.rotate(curve.angleRad);
  ctx.beginPath();

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const normX = t * 2 - 1;
    const x = normX * half;
    const y = computeCurveY(curve.kind, normX, phase, curve.amplitude * (1 + pulseBoost * 0.07));
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }

  ctx.strokeStyle = `rgba(${curve.colorRgb}, ${alpha.toFixed(3)})`;
  ctx.lineWidth = curve.lineWidth + pulseBoost * 0.35;
  ctx.stroke();
  ctx.restore();
}

function drawGeometry(
  ctx: CanvasRenderingContext2D,
  geo: BackdropGeometry,
  elapsed: number,
  scrollY: number,
  alphaScale: number,
  pulseBoost: number
) {
  const offsetY = computeParallaxOffset(scrollY, geo.depth, 82);
  const driftX = Math.sin(elapsed * 0.22 + geo.angleRad * 4) * geo.driftX * 3.2;
  const driftY = Math.cos(elapsed * 0.18 + geo.x * 0.01) * geo.driftY * 3.2;
  const alpha = Math.min(0.18, (geo.alpha + pulseBoost * 0.04) * alphaScale);

  ctx.save();
  ctx.translate(geo.x + driftX, geo.y + driftY + offsetY);
  ctx.rotate(geo.angleRad + Math.sin(elapsed * 0.14 + geo.depth * 10) * 0.035);
  ctx.strokeStyle = `rgba(${geo.colorRgb}, ${alpha.toFixed(3)})`;
  ctx.lineWidth = 1.05;

  const s = geo.size;
  if (geo.kind === 'angle') {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(s, 0);
    ctx.moveTo(0, 0);
    ctx.lineTo(s * 0.68, -s * 0.72);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, s * 0.34, -0.82, 0);
    ctx.stroke();
  } else if (geo.kind === 'triangle') {
    ctx.beginPath();
    ctx.moveTo(-s * 0.45, s * 0.36);
    ctx.lineTo(s * 0.55, s * 0.36);
    ctx.lineTo(-s * 0.45, -s * 0.46);
    ctx.closePath();
    ctx.stroke();

    // Right angle square marker
    ctx.beginPath();
    ctx.moveTo(-s * 0.45 + 10, s * 0.36);
    ctx.lineTo(-s * 0.45 + 10, s * 0.36 - 10);
    ctx.lineTo(-s * 0.45, s * 0.36 - 10);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.34, -Math.PI * 0.35, Math.PI * 0.75);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.58, 0);
    ctx.lineTo(s * 0.58, 0);
    ctx.stroke();
  }

  ctx.restore();
}

function drawStream(
  ctx: CanvasRenderingContext2D,
  stream: BackdropStream,
  sceneW: number,
  sceneH: number,
  elapsed: number,
  scrollY: number,
  alphaScale: number,
  pulseBoost: number
) {
  const offsetY = computeParallaxOffset(scrollY, stream.depth, 76);
  const alpha = Math.min(0.14, (stream.alpha + pulseBoost * 0.03) * alphaScale);

  ctx.save();
  ctx.translate(sceneW * 0.5, sceneH * stream.yRatio + offsetY);
  ctx.rotate(stream.angleRad);
  ctx.font = `500 ${stream.fontSize}px "JetBrains Mono", "Roboto Mono", ui-monospace, monospace`;
  ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(3)})`;
  ctx.textBaseline = 'middle';

  const unitWidth = ctx.measureText(stream.text).width || sceneW * 1.4;
  const shift = -((elapsed * stream.speed + stream.offset) % unitWidth);
  const startX = shift - unitWidth * 0.5;
  ctx.fillText(stream.text, startX, 0);
  if (startX + unitWidth < sceneW) {
    ctx.fillText(stream.text, startX + unitWidth, 0);
  }
  ctx.restore();
}

function drawGlyph(
  ctx: CanvasRenderingContext2D,
  glyph: BackdropGlyph,
  sceneW: number,
  sceneH: number,
  elapsed: number,
  scrollY: number,
  alphaScale: number,
  pulseBoost: number
) {
  const pad = 48;
  const wrapW = sceneW + pad * 2;
  const wrapH = sceneH + pad * 2;
  const rawX = glyph.x + elapsed * glyph.driftX + Math.sin(elapsed * 0.35 + glyph.swayPhase) * 6;
  const rawY = glyph.y + elapsed * glyph.driftY + computeParallaxOffset(scrollY, glyph.depth, 90);
  const x = (((rawX + pad) % wrapW) + wrapW) % wrapW - pad;
  const y = (((rawY + pad) % wrapH) + wrapH) % wrapH - pad;

  const alpha = Math.min(
    0.18,
    (glyph.alpha + (glyph.isAccent ? pulseBoost * 0.055 : pulseBoost * 0.02)) * alphaScale
  );

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(glyph.angleRad + Math.sin(elapsed * 0.24 + glyph.swayPhase) * 0.045);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font =
    glyph.fontFamily === 'mono'
      ? `500 ${glyph.fontSize}px "JetBrains Mono", "Roboto Mono", ui-monospace, monospace`
      : `italic 400 ${glyph.fontSize}px Georgia, "Times New Roman", serif`;
  ctx.fillStyle = `rgba(${glyph.colorRgb}, ${alpha.toFixed(3)})`;
  ctx.fillText(glyph.text, 0, 0);
  ctx.restore();
}

function renderSceneLayer(
  ctx: CanvasRenderingContext2D,
  scene: BackdropScene,
  layer: BackdropLayer,
  elapsed: number,
  scrollY: number,
  alphaScale: number,
  pulseBoost: number
) {
  for (const axis of scene.axes) {
    if (axis.layer === layer) drawAxis(ctx, axis, scrollY, alphaScale, pulseBoost);
  }
  for (const curve of scene.curves) {
    if (curve.layer === layer) {
      drawCurve(ctx, curve, scene.width, scene.height, elapsed, scrollY, alphaScale, pulseBoost);
    }
  }
  for (const geo of scene.geometry) {
    if (geo.layer === layer) drawGeometry(ctx, geo, elapsed, scrollY, alphaScale, pulseBoost);
  }
  for (const stream of scene.streams) {
    if (stream.layer === layer) {
      drawStream(ctx, stream, scene.width, scene.height, elapsed, scrollY, alphaScale, pulseBoost);
    }
  }
  for (const glyph of scene.glyphs) {
    if (glyph.layer === layer) {
      drawGlyph(ctx, glyph, scene.width, scene.height, elapsed, scrollY, alphaScale, pulseBoost);
    }
  }
}

export function MathBackdrop({ screen = 'home', accentRgb }: MathBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenRef = useRef(screen);
  const accentRgbRef = useRef(hexToRgbTriplet(accentRgb));

  screenRef.current = screen;
  accentRgbRef.current = hexToRgbTriplet(accentRgb);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth || 390;
    let height = window.innerHeight || 844;
    let dpr = clampDpr(window.devicePixelRatio || 1, 1.5);
    let scene = createBackdropScene(width, height);

    let rafId: number | null = null;
    let disposed = false;
    let pageHidden = typeof document !== 'undefined' ? document.hidden : false;
    let lastTimestamp = 0;
    let elapsed = 0;
    let targetScrollY = window.scrollY || 0;
    let smoothScrollY = targetScrollY;
    let pulse: BackdropPulseState = createPulseState();
    const pendingBeatTimers = new Set<number>();

    const motionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let reducedMotion = motionQuery?.matches ?? false;

    const clearBeatTimers = () => {
      for (const id of pendingBeatTimers) {
        window.clearTimeout(id);
      }
      pendingBeatTimers.clear();
    };

    const resizeCanvas = () => {
      width = Math.max(240, window.innerWidth || 390);
      height = Math.max(320, window.innerHeight || 844);
      dpr = clampDpr(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      scene = createBackdropScene(width, height);
    };

    const drawFrame = () => {
      const isPlaying = screenRef.current === 'play';
      const alphaScale = isPlaying ? 0.72 : 1.0;
      const beatEnergy = pulse.beat * (isPlaying ? 0.5 : 0.75);
      const comboEnergy = pulse.reaction * (isPlaying ? 0.85 : 0.6);
      const pulseBoost = Math.min(1, beatEnergy * 0.65 + comboEnergy * 0.85);
      const activeAccentRgb = pulse.reactionAccent
        ? hexToRgbTriplet(pulse.reactionAccent)
        : accentRgbRef.current;

      ctx.clearRect(0, 0, width, height);

      // Subtle atmospheric light wash responding softly to music beat & combo
      const accentGlowAlpha = (0.045 + beatEnergy * 0.025 + comboEnergy * 0.05) * alphaScale;
      const glow = ctx.createRadialGradient(
        width * 0.78,
        height * 0.16,
        12,
        width * 0.78,
        height * 0.16,
        Math.max(width, height) * 0.62
      );
      glow.addColorStop(0, `rgba(${activeAccentRgb}, ${accentGlowAlpha.toFixed(3)})`);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      if (pulse.wrongFlash > 0.01) {
        const wrongAlpha = pulse.wrongFlash * 0.06;
        const warnGrad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.5,
          Math.min(width, height) * 0.25,
          width * 0.5,
          height * 0.5,
          Math.max(width, height) * 0.78
        );
        warnGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        warnGrad.addColorStop(1, `rgba(251, 113, 133, ${wrongAlpha.toFixed(3)})`);
        ctx.fillStyle = warnGrad;
        ctx.fillRect(0, 0, width, height);
      }

      // Render three depth layers back-to-front
      renderSceneLayer(ctx, scene, 'far', elapsed, smoothScrollY, alphaScale, pulseBoost * 0.55);
      renderSceneLayer(ctx, scene, 'mid', elapsed, smoothScrollY, alphaScale, pulseBoost * 0.85);
      renderSceneLayer(ctx, scene, 'near', elapsed, smoothScrollY, alphaScale, pulseBoost);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTimestamp = 0;
    };

    const tick = (timestamp: number) => {
      if (disposed || pageHidden || reducedMotion) {
        stopLoop();
        return;
      }

      if (lastTimestamp === 0) {
        lastTimestamp = timestamp;
      }
      const dtSec = Math.min(0.1, Math.max(0, (timestamp - lastTimestamp) / 1000));
      lastTimestamp = timestamp;

      const motionScale = screenRef.current === 'play' ? 0.65 : 1.0;
      elapsed += dtSec * motionScale;

      // Smooth damped parallax tracking
      const scrollLerp = 1 - Math.exp(-dtSec * 8);
      smoothScrollY += (targetScrollY - smoothScrollY) * scrollLerp;

      pulse = stepPulseState(pulse, dtSec);
      drawFrame();

      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (disposed || pageHidden) return;
      if (reducedMotion) {
        stopLoop();
        drawFrame();
        return;
      }
      if (rafId === null) {
        lastTimestamp = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handleScroll = () => {
      targetScrollY = window.scrollY || 0;
      if (reducedMotion && !pageHidden) {
        smoothScrollY = targetScrollY;
        drawFrame();
      }
    };

    const handleResize = () => {
      resizeCanvas();
      drawFrame();
    };

    const handleVisibilityChange = () => {
      pageHidden = document.hidden;
      if (pageHidden) {
        clearBeatTimers();
        stopLoop();
      } else {
        startLoop();
      }
    };

    const handlePageHide = () => {
      pageHidden = true;
      clearBeatTimers();
      stopLoop();
    };

    const handlePageShow = () => {
      pageHidden = typeof document !== 'undefined' ? document.hidden : false;
      if (!pageHidden) {
        startLoop();
      }
    };

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      if (reducedMotion) {
        clearBeatTimers();
        stopLoop();
        drawFrame();
      } else {
        startLoop();
      }
    };

    const unsubscribeBackdrop = subscribeBackdropEvents((event) => {
      if (disposed || pageHidden || reducedMotion) return;
      pulse = applyBackdropEventToPulse(pulse, event);
    });

    const unsubscribeBeat = ambientAudio.subscribeBeat((beat) => {
      if (disposed || pageHidden || reducedMotion) return;
      const fire = () => {
        if (disposed || pageHidden || reducedMotion) return;
        pulse = applyBackdropEventToPulse(pulse, {
          type: 'beat',
          kind: beat.kind,
          intensity: beat.intensity,
        });
      };
      if (beat.delayMs <= 8) {
        fire();
      } else {
        const timerId = window.setTimeout(() => {
          pendingBeatTimers.delete(timerId);
          fire();
        }, Math.min(240, beat.delayMs));
        pendingBeatTimers.add(timerId);
      }
    });

    resizeCanvas();
    drawFrame();
    startLoop();

    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    motionQuery?.addEventListener?.('change', handleMotionChange);

    return () => {
      disposed = true;
      clearBeatTimers();
      stopLoop();
      unsubscribeBackdrop();
      unsubscribeBeat();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      motionQuery?.removeEventListener?.('change', handleMotionChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-backdrop="math-cinematic"
      className="pointer-events-none fixed inset-0 -z-10 h-full w-full"
    />
  );
}
