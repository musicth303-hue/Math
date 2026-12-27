export const MAX_CARD_TILT_DEG = 7.5;

export interface CardTiltInput {
  clientX: number;
  clientY: number;
  rectLeft: number;
  rectTop: number;
  rectWidth: number;
  rectHeight: number;
  maxDeg?: number;
}

export interface CardTiltResult {
  normX: number;
  normY: number;
  rotateX: number;
  rotateY: number;
  spotXPx: number;
  spotYPx: number;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(min, Math.min(max, value));
}

/**
 * Pure 2.5D tilt and spotlight coordinate mapping for tactile HomeScreen cards.
 * Pressing top-right pushes that corner away (+rotateX, +rotateY) matching CSS 3D rules.
 */
export function computeCardTilt(input: CardTiltInput): CardTiltResult {
  const { clientX, clientY, rectLeft, rectTop, rectWidth, rectHeight } = input;
  const maxDeg =
    typeof input.maxDeg === 'number' && Number.isFinite(input.maxDeg) && input.maxDeg >= 0
      ? input.maxDeg
      : MAX_CARD_TILT_DEG;

  if (
    !Number.isFinite(rectWidth) ||
    !Number.isFinite(rectHeight) ||
    rectWidth <= 0 ||
    rectHeight <= 0
  ) {
    return { normX: 0, normY: 0, rotateX: 0, rotateY: 0, spotXPx: 0, spotYPx: 0 };
  }

  const localX = Number.isFinite(clientX) && Number.isFinite(rectLeft) ? clientX - rectLeft : rectWidth * 0.5;
  const localY = Number.isFinite(clientY) && Number.isFinite(rectTop) ? clientY - rectTop : rectHeight * 0.5;

  const spotXPx = clamp(localX, 0, rectWidth);
  const spotYPx = clamp(localY, 0, rectHeight);

  const normX = clamp((spotXPx / rectWidth) * 2 - 1, -1, 1);
  const normY = clamp((spotYPx / rectHeight) * 2 - 1, -1, 1);

  return {
    normX,
    normY,
    rotateX: -normY * maxDeg,
    rotateY: normX * maxDeg,
    spotXPx,
    spotYPx,
  };
}

/**
 * Computes a gentle vertical parallax offset for artwork nested inside a scrollable card.
 */
export function computeArtworkScrollOffset(
  cardCenterY: number,
  viewportHeight: number,
  maxShiftPx = 14
): number {
  if (
    !Number.isFinite(cardCenterY) ||
    !Number.isFinite(viewportHeight) ||
    viewportHeight <= 0
  ) {
    return 0;
  }
  const safeMax = Number.isFinite(maxShiftPx) && maxShiftPx > 0 ? maxShiftPx : 14;
  const norm = clamp((cardCenterY - viewportHeight * 0.5) / (viewportHeight * 0.5), -1, 1);
  const offset = -norm * safeMax;
  return Object.is(offset, -0) ? 0 : offset;
}
