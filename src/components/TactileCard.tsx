import { useEffect, useRef, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { MAX_CARD_TILT_DEG, computeCardTilt } from '../utils/tactileTouch';

interface BaseTactileCardProps {
  className?: string;
  style?: CSSProperties;
  spotColor?: string;
  maxTiltDeg?: number;
  children: ReactNode;
}

type ArticleTactileCardProps = BaseTactileCardProps & {
  as?: 'article';
  onClick?: undefined;
  type?: undefined;
  'data-tour'?: string;
};

type ButtonTactileCardProps = BaseTactileCardProps & {
  as: 'button';
  type?: 'button' | 'submit' | 'reset';
  onClick?: () => void;
  'data-tour'?: string;
};

export type TactileCardProps = ArticleTactileCardProps | ButtonTactileCardProps;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Tactile 2.5D card shell using zero-re-render CSS custom properties driven by GPU transform/opacity.
 * Non-blocking pointer handlers preserve smooth native Android vertical scrolling.
 */
export function TactileCard({
  as = 'article',
  className = '',
  style,
  spotColor = 'rgba(45, 212, 191, 0.2)',
  maxTiltDeg = MAX_CARD_TILT_DEG,
  children,
  ...rest
}: TactileCardProps) {
  const elRef = useRef<HTMLElement | null>(null);
  const rectRef = useRef<DOMRect | null>(null);
  const rafRef = useRef<number | null>(null);
  const pressedRef = useRef(false);
  const pendingRef = useRef<{ rx: number; ry: number; sx: number; sy: number; spotA: number; scale: number; pressY: number } | null>(null);

  const flushStyles = () => {
    rafRef.current = null;
    const node = elRef.current;
    const next = pendingRef.current;
    if (!node || !next) return;
    pendingRef.current = null;
    node.style.setProperty('--mr-rx', `${next.rx.toFixed(2)}deg`);
    node.style.setProperty('--mr-ry', `${next.ry.toFixed(2)}deg`);
    node.style.setProperty('--mr-sx-px', `${next.sx.toFixed(1)}px`);
    node.style.setProperty('--mr-sy-px', `${next.sy.toFixed(1)}px`);
    node.style.setProperty('--mr-spot-a', next.spotA.toFixed(2));
    node.style.setProperty('--mr-scale', next.scale.toFixed(3));
    node.style.setProperty('--mr-press-y', `${next.pressY.toFixed(1)}px`);
  };

  const scheduleUpdate = (next: { rx: number; ry: number; sx: number; sy: number; spotA: number; scale: number; pressY: number }) => {
    pendingRef.current = next;
    if (rafRef.current === null && typeof window !== 'undefined') {
      rafRef.current = window.requestAnimationFrame(flushStyles);
    }
  };

  const applyFromPointer = (event: PointerEvent<HTMLElement>, isPressed: boolean) => {
    const node = elRef.current;
    if (!node || prefersReducedMotion()) return;
    const rect = rectRef.current ?? node.getBoundingClientRect();
    rectRef.current = rect;
    const tilt = computeCardTilt({
      clientX: event.clientX,
      clientY: event.clientY,
      rectLeft: rect.left,
      rectTop: rect.top,
      rectWidth: rect.width,
      rectHeight: rect.height,
      maxDeg: maxTiltDeg,
    });
    node.dataset.tilting = 'true';
    scheduleUpdate({
      rx: tilt.rotateX,
      ry: tilt.rotateY,
      sx: tilt.spotXPx,
      sy: tilt.spotYPx,
      spotA: isPressed ? 0.92 : 0.65,
      scale: isPressed ? 0.972 : 1.004,
      pressY: isPressed ? 2 : 0,
    });
  };

  const resetCard = () => {
    pressedRef.current = false;
    rectRef.current = null;
    const node = elRef.current;
    if (!node) return;
    node.dataset.tilting = 'false';
    scheduleUpdate({
      rx: 0,
      ry: 0,
      sx: (node.offsetWidth || 160) * 0.5,
      sy: (node.offsetHeight || 120) * 0.5,
      spotA: 0,
      scale: 1,
      pressY: 0,
    });
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const mergedStyle: CSSProperties = {
    ...style,
    ['--mr-spot-color' as string]: spotColor,
    transform:
      'perspective(680px) rotateX(var(--mr-rx, 0deg)) rotateY(var(--mr-ry, 0deg)) translate3d(0, var(--mr-press-y, 0px), 0) scale(var(--mr-scale, 1))',
  };

  const handlers = {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      pressedRef.current = true;
      rectRef.current = elRef.current?.getBoundingClientRect() ?? null;
      applyFromPointer(event, true);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (!pressedRef.current && event.pointerType === 'touch') return;
      if (!pressedRef.current && event.buttons === 0 && event.pointerType !== 'mouse') return;
      applyFromPointer(event, pressedRef.current);
    },
    onPointerUp: () => {
      resetCard();
    },
    onPointerCancel: () => {
      resetCard();
    },
    onPointerLeave: () => {
      resetCard();
    },
  };

  if (as === 'button') {
    const btnRest = rest as Omit<ButtonTactileCardProps, keyof BaseTactileCardProps | 'as'>;
    return (
      <button
        ref={(node) => {
          elRef.current = node;
        }}
        type={btnRest.type ?? 'button'}
        data-tour={btnRest['data-tour']}
        onClick={btnRest.onClick}
        className={`mr-tactile-card ${className}`}
        style={mergedStyle}
        {...handlers}
      >
        <span aria-hidden="true" className="mr-tactile-spot" />
        {children}
      </button>
    );
  }

  const artRest = rest as Omit<ArticleTactileCardProps, keyof BaseTactileCardProps | 'as'>;
  return (
    <article
      ref={(node) => {
        elRef.current = node;
      }}
      data-tour={artRest['data-tour']}
      className={`mr-tactile-card ${className}`}
      style={mergedStyle}
      {...handlers}
    >
      <span aria-hidden="true" className="mr-tactile-spot" />
      {children}
    </article>
  );
}
