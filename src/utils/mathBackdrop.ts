import { createSeededRng } from '../engine/rng';

export const PI_STREAM = '3,141592653589793238462643383279...';

export type BackdropLayer = 'far' | 'mid' | 'near';
export type CurveKind = 'parabola' | 'sine' | 'cubic' | 'arc';
export type BackdropBeatKind = 'kick' | 'downbeat' | 'sparkle';
export type BackdropReactionKind = 'correct' | 'combo' | 'wrong';

export interface BackdropAxis {
  x: number;
  y: number;
  angleRad: number;
  length: number;
  tickSpacing: number;
  layer: BackdropLayer;
  depth: number;
  alpha: number;
}

export interface BackdropCurve {
  kind: CurveKind;
  yCenterRatio: number;
  angleRad: number;
  spanRatio: number;
  amplitude: number;
  frequency: number;
  phase: number;
  driftSpeed: number;
  colorRgb: string;
  alpha: number;
  lineWidth: number;
  layer: BackdropLayer;
  depth: number;
}

export interface BackdropGeometry {
  kind: 'angle' | 'triangle' | 'compass';
  x: number;
  y: number;
  size: number;
  angleRad: number;
  driftX: number;
  driftY: number;
  alpha: number;
  layer: BackdropLayer;
  depth: number;
  colorRgb: string;
}

export interface BackdropStream {
  text: string;
  yRatio: number;
  angleRad: number;
  speed: number;
  offset: number;
  fontSize: number;
  alpha: number;
  layer: BackdropLayer;
  depth: number;
}

export interface BackdropGlyph {
  text: string;
  x: number;
  y: number;
  fontSize: number;
  angleRad: number;
  driftX: number;
  driftY: number;
  swayPhase: number;
  alpha: number;
  layer: BackdropLayer;
  depth: number;
  isAccent: boolean;
  colorRgb: string;
  fontFamily: 'serif' | 'mono';
}

export interface BackdropScene {
  width: number;
  height: number;
  axes: BackdropAxis[];
  curves: BackdropCurve[];
  geometry: BackdropGeometry[];
  streams: BackdropStream[];
  glyphs: BackdropGlyph[];
}

export interface BackdropPulseState {
  beat: number;
  beatKind: BackdropBeatKind;
  reaction: number;
  reactionCombo: number;
  reactionAccent: string | null;
  wrongFlash: number;
}

export type BackdropEvent =
  | {
      type: 'beat';
      kind: BackdropBeatKind;
      intensity: number;
    }
  | {
      type: 'reaction';
      kind: BackdropReactionKind;
      combo?: number;
      accent?: string;
    };

export type BackdropEventListener = (event: BackdropEvent) => void;

const LAYER_CONFIG: Record<BackdropLayer, { depth: number; alphaScale: number; speedScale: number }> = {
  far: { depth: 0.08, alphaScale: 0.72, speedScale: 0.55 },
  mid: { depth: 0.16, alphaScale: 0.96, speedScale: 1.0 },
  near: { depth: 0.28, alphaScale: 1.15, speedScale: 1.45 },
};

// Restrained accent RGB palette so color stays a subtle highlight on charcoal/navy
const ACCENT_PALETTE_RGB = [
  '45, 212, 191',  // teal
  '34, 211, 238',  // cyan
  '129, 140, 248', // indigo-soft
  '251, 191, 36',  // amber
] as const;

const REQUIRED_GLYPHS: ReadonlyArray<{ text: string; fontFamily: 'serif' | 'mono'; isAccent: boolean }> = [
  { text: 'π', fontFamily: 'serif', isAccent: true },
  { text: 'e', fontFamily: 'serif', isAccent: false },
  { text: 'φ', fontFamily: 'serif', isAccent: true },
  { text: '∑', fontFamily: 'serif', isAccent: false },
  { text: '∫', fontFamily: 'serif', isAccent: false },
  { text: '√x', fontFamily: 'serif', isAccent: false },
  { text: '∞', fontFamily: 'serif', isAccent: true },
  { text: 'Δ', fontFamily: 'serif', isAccent: false },
  { text: 'θ', fontFamily: 'serif', isAccent: false },
  { text: '∂', fontFamily: 'serif', isAccent: false },
  { text: 'λ', fontFamily: 'serif', isAccent: false },
  { text: '∠α', fontFamily: 'mono', isAccent: false },
  { text: 'a²+b²=c²', fontFamily: 'mono', isAccent: false },
  { text: 'f(x)', fontFamily: 'serif', isAccent: false },
  { text: '≈', fontFamily: 'serif', isAccent: false },
  { text: 'lim', fontFamily: 'mono', isAccent: false },
  { text: 'log', fontFamily: 'mono', isAccent: false },
  { text: 'sin θ', fontFamily: 'mono', isAccent: false },
  { text: 'cos θ', fontFamily: 'mono', isAccent: false },
  { text: '△', fontFamily: 'serif', isAccent: false },
  { text: '⊥', fontFamily: 'serif', isAccent: false },
  { text: '∥', fontFamily: 'serif', isAccent: false },
];

const EXTRA_GLYPHS: readonly string[] = ['π', 'e', '∑', '∫', '√2', 'φ', 'mod', 'x²', 'n!', '≥'];

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function clampDpr(rawDpr: number, maxDpr = 1.5): number {
  const safeMax = Number.isFinite(maxDpr) && maxDpr > 0 ? maxDpr : 1.5;
  if (!Number.isFinite(rawDpr) || rawDpr <= 0) return 1;
  return Math.max(1, Math.min(safeMax, rawDpr));
}

export function computeParallaxOffset(scrollY: number, depth: number, maxOffset = 88): number {
  if (!Number.isFinite(scrollY) || !Number.isFinite(depth)) return 0;
  const safeMax = Number.isFinite(maxOffset) && maxOffset > 0 ? maxOffset : 88;
  const raw = -scrollY * depth;
  if (raw === 0) return 0;
  return Math.max(-safeMax, Math.min(safeMax, raw));
}

export function computeCurveY(
  kind: CurveKind,
  normX: number,
  phase: number,
  amplitude: number
): number {
  const x = Number.isFinite(normX) ? normX : 0;
  const p = Number.isFinite(phase) ? phase : 0;
  const a = Number.isFinite(amplitude) ? amplitude : 1;

  switch (kind) {
    case 'parabola':
      return (x * x - 0.35) * a + Math.sin(p) * a * 0.08;
    case 'sine':
      return Math.sin(x * Math.PI * 1.45 + p) * a;
    case 'cubic':
      return (x * x * x * 1.25 - x * 0.55) * a + Math.cos(p) * a * 0.06;
    case 'arc':
      return -Math.sqrt(Math.max(0, 1.35 - x * x * 0.9)) * a * 0.72 + Math.sin(p * 0.8) * a * 0.05;
  }
}

export function createBackdropScene(width: number, height: number, seed = 20260801): BackdropScene {
  const safeW = Number.isFinite(width) && width > 0 ? Math.max(240, width) : 390;
  const safeH = Number.isFinite(height) && height > 0 ? Math.max(320, height) : 844;
  const rng = createSeededRng(seed);
  const diag = Math.hypot(safeW, safeH);

  // Subtle tilted coordinate axes across depth layers
  const axes: BackdropAxis[] = [
    {
      x: safeW * 0.18,
      y: safeH * 0.24,
      angleRad: -0.24,
      length: diag * 0.95,
      tickSpacing: 44,
      layer: 'far',
      depth: LAYER_CONFIG.far.depth,
      alpha: 0.075,
    },
    {
      x: safeW * 0.82,
      y: safeH * 0.68,
      angleRad: -0.18,
      length: diag * 0.9,
      tickSpacing: 52,
      layer: 'mid',
      depth: LAYER_CONFIG.mid.depth,
      alpha: 0.095,
    },
    {
      x: safeW * 0.5,
      y: safeH * 0.48,
      angleRad: 0.12,
      length: diag * 0.78,
      tickSpacing: 64,
      layer: 'far',
      depth: LAYER_CONFIG.far.depth,
      alpha: 0.05,
    },
  ];

  // Diagonal drifting graph curves & parabolas
  const curves: BackdropCurve[] = [
    {
      kind: 'parabola',
      yCenterRatio: 0.26,
      angleRad: -0.22,
      spanRatio: 1.45,
      amplitude: Math.min(180, safeH * 0.22),
      frequency: 1,
      phase: rng() * Math.PI * 2,
      driftSpeed: 0.18,
      colorRgb: ACCENT_PALETTE_RGB[1],
      alpha: 0.11,
      lineWidth: 1.25,
      layer: 'mid',
      depth: LAYER_CONFIG.mid.depth,
    },
    {
      kind: 'sine',
      yCenterRatio: 0.54,
      angleRad: -0.16,
      spanRatio: 1.5,
      amplitude: Math.min(72, safeH * 0.095),
      frequency: 1,
      phase: rng() * Math.PI * 2,
      driftSpeed: 0.26,
      colorRgb: ACCENT_PALETTE_RGB[0],
      alpha: 0.12,
      lineWidth: 1.4,
      layer: 'near',
      depth: LAYER_CONFIG.near.depth,
    },
    {
      kind: 'cubic',
      yCenterRatio: 0.76,
      angleRad: -0.2,
      spanRatio: 1.45,
      amplitude: Math.min(140, safeH * 0.17),
      frequency: 1,
      phase: rng() * Math.PI * 2,
      driftSpeed: 0.12,
      colorRgb: ACCENT_PALETTE_RGB[2],
      alpha: 0.085,
      lineWidth: 1.1,
      layer: 'far',
      depth: LAYER_CONFIG.far.depth,
    },
    {
      kind: 'arc',
      yCenterRatio: 0.92,
      angleRad: 0.11,
      spanRatio: 1.35,
      amplitude: Math.min(200, safeH * 0.24),
      frequency: 1,
      phase: rng() * Math.PI * 2,
      driftSpeed: 0.1,
      colorRgb: '226, 232, 240',
      alpha: 0.065,
      lineWidth: 1,
      layer: 'far',
      depth: LAYER_CONFIG.far.depth,
    },
  ];

  // Subtle geometric angles, right triangle & compass arc marks
  const geometry: BackdropGeometry[] = [
    {
      kind: 'angle',
      x: safeW * (0.14 + rng() * 0.12),
      y: safeH * (0.16 + rng() * 0.1),
      size: 62,
      angleRad: -0.28 + rng() * 0.2,
      driftX: 3.5,
      driftY: -2.2,
      alpha: 0.095,
      layer: 'mid',
      depth: LAYER_CONFIG.mid.depth,
      colorRgb: '226, 232, 240',
    },
    {
      kind: 'triangle',
      x: safeW * (0.78 + rng() * 0.1),
      y: safeH * (0.34 + rng() * 0.12),
      size: 74,
      angleRad: 0.14 + rng() * 0.22,
      driftX: -2.8,
      driftY: 3.1,
      alpha: 0.085,
      layer: 'near',
      depth: LAYER_CONFIG.near.depth,
      colorRgb: ACCENT_PALETTE_RGB[0],
    },
    {
      kind: 'compass',
      x: safeW * (0.24 + rng() * 0.16),
      y: safeH * (0.72 + rng() * 0.12),
      size: 92,
      angleRad: -0.1,
      driftX: 1.8,
      driftY: -1.6,
      alpha: 0.075,
      layer: 'far',
      depth: LAYER_CONFIG.far.depth,
      colorRgb: '226, 232, 240',
    },
    {
      kind: 'angle',
      x: safeW * (0.74 + rng() * 0.14),
      y: safeH * (0.82 + rng() * 0.08),
      size: 56,
      angleRad: 0.42,
      driftX: -2.2,
      driftY: -1.8,
      alpha: 0.08,
      layer: 'mid',
      depth: LAYER_CONFIG.mid.depth,
      colorRgb: ACCENT_PALETTE_RGB[3],
    },
  ];

  // Tilted π decimal streams drifting slowly across the canvas
  const streams: BackdropStream[] = [
    {
      text: `${PI_STREAM}   ${PI_STREAM}`,
      yRatio: 0.17,
      angleRad: -0.19,
      speed: 11,
      offset: rng() * 240,
      fontSize: safeW >= 640 ? 15 : 13,
      alpha: 0.085,
      layer: 'mid',
      depth: LAYER_CONFIG.mid.depth,
    },
    {
      text: `${PI_STREAM}   2,718281828459045...   1,618033988749894...   ${PI_STREAM}`,
      yRatio: 0.84,
      angleRad: -0.16,
      speed: 7.5,
      offset: rng() * 320,
      fontSize: safeW >= 640 ? 13 : 11.5,
      alpha: 0.06,
      layer: 'far',
      depth: LAYER_CONFIG.far.depth,
    },
  ];

  // Floating math symbols & constants distributed in stratified grid cells to avoid clumping
  const layerOrder: readonly BackdropLayer[] = ['far', 'mid', 'near'];
  const totalCount = safeW >= 768 ? 28 : 22;
  const cols = safeW >= 768 ? 7 : 5;
  const rows = Math.ceil(totalCount / cols);
  const glyphs: BackdropGlyph[] = [];

  for (let i = 0; i < totalCount; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const layer = layerOrder[i % 3];
    const cfg = LAYER_CONFIG[layer];

    const baseDef =
      i < REQUIRED_GLYPHS.length
        ? REQUIRED_GLYPHS[i]
        : {
            text: EXTRA_GLYPHS[i % EXTRA_GLYPHS.length],
            fontFamily: (rng() > 0.45 ? 'serif' : 'mono') as 'serif' | 'mono',
            isAccent: rng() > 0.72,
          };

    const cellW = safeW / cols;
    const cellH = safeH / rows;
    const x = (col + 0.16 + rng() * 0.68) * cellW;
    const y = (row + 0.16 + rng() * 0.68) * cellH;

    const baseSize =
      baseDef.text.length >= 6
        ? layer === 'near'
          ? 15
          : layer === 'mid'
            ? 13
            : 11.5
        : layer === 'near'
          ? 24 + rng() * 14
          : layer === 'mid'
            ? 18 + rng() * 10
            : 14 + rng() * 7;

    const baseAlpha = baseDef.isAccent ? 0.095 : 0.072;
    const alpha = Math.min(0.15, Math.max(0.04, baseAlpha * cfg.alphaScale + rng() * 0.022));
    const colorRgb = baseDef.isAccent
      ? ACCENT_PALETTE_RGB[i % ACCENT_PALETTE_RGB.length]
      : '226, 232, 240';

    glyphs.push({
      text: baseDef.text,
      x,
      y,
      fontSize: Number(baseSize.toFixed(1)),
      angleRad: (rng() - 0.5) * 0.36,
      driftX: (rng() - 0.5) * 5.2 * cfg.speedScale,
      driftY: -(2.8 + rng() * 4.4) * cfg.speedScale,
      swayPhase: rng() * Math.PI * 2,
      alpha: Number(alpha.toFixed(3)),
      layer,
      depth: cfg.depth,
      isAccent: baseDef.isAccent,
      colorRgb,
      fontFamily: baseDef.fontFamily,
    });
  }

  return { width: safeW, height: safeH, axes, curves, geometry, streams, glyphs };
}

export function createPulseState(): BackdropPulseState {
  return {
    beat: 0,
    beatKind: 'kick',
    reaction: 0,
    reactionCombo: 0,
    reactionAccent: null,
    wrongFlash: 0,
  };
}

export function applyBackdropEventToPulse(
  state: BackdropPulseState,
  event: BackdropEvent
): BackdropPulseState {
  if (event.type === 'beat') {
    const nextBeat = Math.max(state.beat, clampUnit(event.intensity));
    return {
      ...state,
      beat: nextBeat,
      beatKind: event.kind,
    };
  }

  if (event.kind === 'wrong') {
    return {
      ...state,
      wrongFlash: Math.max(state.wrongFlash, 0.72),
    };
  }

  const comboBoost = event.combo && event.combo >= 3 ? Math.min(1, 0.58 + event.combo * 0.05) : 0.55;
  return {
    ...state,
    reaction: Math.max(state.reaction, comboBoost),
    reactionCombo: event.combo ?? state.reactionCombo,
    reactionAccent: event.accent ?? state.reactionAccent,
  };
}

export function stepPulseState(state: BackdropPulseState, dtSec: number): BackdropPulseState {
  const dt = Number.isFinite(dtSec) && dtSec > 0 ? Math.min(0.25, dtSec) : 0;
  if (dt === 0) return state;

  const nextBeat = state.beat * Math.exp(-dt * 4.8);
  const nextReaction = state.reaction * Math.exp(-dt * 2.4);
  const nextWrong = state.wrongFlash * Math.exp(-dt * 3.8);

  return {
    beat: nextBeat < 0.008 || dtSec >= 2 ? 0 : nextBeat,
    beatKind: state.beatKind,
    reaction: nextReaction < 0.008 || dtSec >= 2 ? 0 : nextReaction,
    reactionCombo: nextReaction < 0.008 || dtSec >= 2 ? 0 : state.reactionCombo,
    reactionAccent: nextReaction < 0.008 || dtSec >= 2 ? null : state.reactionAccent,
    wrongFlash: nextWrong < 0.008 || dtSec >= 2 ? 0 : nextWrong,
  };
}

// Lightweight zero-React-rerender event bus for ambient beats & play reactions
const listeners = new Set<BackdropEventListener>();

export function subscribeBackdropEvents(listener: BackdropEventListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitBackdropBeat(input: { kind: BackdropBeatKind; intensity?: number }): void {
  if (listeners.size === 0) return;
  const event: BackdropEvent = {
    type: 'beat',
    kind: input.kind,
    intensity: clampUnit(input.intensity ?? 0.6),
  };
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // Never allow backdrop visual listeners to disrupt audio or gameplay
    }
  }
}

export function emitBackdropReaction(input: {
  kind: BackdropReactionKind;
  combo?: number;
  accent?: string;
}): void {
  if (listeners.size === 0) return;
  const event: BackdropEvent = {
    type: 'reaction',
    kind: input.kind,
    combo: input.combo,
    accent: input.accent,
  };
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // Never allow backdrop visual listeners to disrupt gameplay
    }
  }
}

export function resetBackdropSubscribersForTest(): void {
  listeners.clear();
}
