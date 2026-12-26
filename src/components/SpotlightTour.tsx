import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  TOUR_STEPS,
  computeTooltipPlacement,
  type TourRect,
  type TourStep,
} from '../engine/tour';

export { TOUR_STEPS, computeTooltipPlacement };

interface SpotlightTourProps {
  onComplete: () => void;
  steps?: readonly TourStep[];
}

const SPOTLIGHT_PAD = 6;
const DEFAULT_TOOLTIP_HEIGHT = 196;

function measureElementRect(selector: string): { el: HTMLElement; rect: TourRect } | null {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return {
    el,
    rect: {
      top: r.top,
      left: r.left,
      width: r.width,
      height: r.height,
    },
  };
}

export function SpotlightTour({ onComplete, steps = TOUR_STEPS }: SpotlightTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [targetRect, setTargetRect] = useState<TourRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window === 'undefined' ? 390 : window.innerWidth,
    h: typeof window === 'undefined' ? 844 : window.innerHeight,
  }));
  const [tooltipHeight, setTooltipHeight] = useState(DEFAULT_TOOLTIP_HEIGHT);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const lastScrolledStepRef = useRef<string | null>(null);

  const totalSteps = steps.length;
  const activeStep = steps[stepIndex];

  const handleClose = useCallback(() => {
    onComplete();
  }, [onComplete]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleClose]);

  useLayoutEffect(() => {
    const el = tooltipRef.current;
    if (!el) return;
    const h = el.offsetHeight;
    if (h > 0 && Math.abs(h - tooltipHeight) > 2) {
      setTooltipHeight(h);
    }
  });

  useEffect(() => {
    if (!activeStep) {
      handleClose();
      return;
    }

    const found = measureElementRect(activeStep.selector);
    if (!found) {
      const nextIdx = stepIndex + direction;
      if (nextIdx >= 0 && nextIdx < totalSteps) {
        setStepIndex(nextIdx);
      } else {
        handleClose();
      }
      return;
    }

    const syncRect = () => {
      const latest = measureElementRect(activeStep.selector);
      if (latest) {
        setTargetRect(latest.rect);
      }
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };

    if (lastScrolledStepRef.current !== activeStep.id) {
      lastScrolledStepRef.current = activeStep.id;
      try {
        found.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch {
        found.el.scrollIntoView();
      }
    }

    syncRect();
    const rafId = window.requestAnimationFrame(syncRect);
    const t1 = window.setTimeout(syncRect, 160);
    const t2 = window.setTimeout(syncRect, 380);

    window.addEventListener('resize', syncRect, { passive: true });
    window.addEventListener('scroll', syncRect, { passive: true, capture: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', syncRect);
      window.removeEventListener('scroll', syncRect, true);
    };
  }, [activeStep, direction, handleClose, stepIndex, totalSteps]);

  if (!activeStep || !targetRect) {
    return null;
  }

  const paddedRect: TourRect = {
    top: Math.max(4, targetRect.top - SPOTLIGHT_PAD),
    left: Math.max(4, targetRect.left - SPOTLIGHT_PAD),
    width: Math.min(viewport.w - 8, targetRect.width + SPOTLIGHT_PAD * 2),
    height: targetRect.height + SPOTLIGHT_PAD * 2,
  };

  const placement = computeTooltipPlacement(paddedRect, viewport.w, viewport.h, {
    tooltipWidth: 344,
    tooltipHeight,
    margin: 12,
    gap: 14,
  });

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;

  const handleBack = () => {
    if (isFirst) return;
    setDirection(-1);
    setStepIndex((i) => Math.max(0, i - 1));
  };

  const handleNext = () => {
    if (isLast) {
      handleClose();
      return;
    }
    setDirection(1);
    setStepIndex((i) => Math.min(totalSteps - 1, i + 1));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="spotlight-tour-title"
      className="fixed inset-0 z-50"
    >
      {/* Spotlight cutout overlay: blocks accidental taps behind while highlighting target */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed rounded-2xl border-2 border-[#22D3EE]"
        style={{
          top: `${paddedRect.top}px`,
          left: `${paddedRect.left}px`,
          width: `${paddedRect.width}px`,
          height: `${paddedRect.height}px`,
          boxShadow: '0 0 0 9999px rgba(4, 8, 16, 0.78)',
          transition:
            'top 260ms cubic-bezier(0.22, 1, 0.36, 1), left 260ms cubic-bezier(0.22, 1, 0.36, 1), width 260ms cubic-bezier(0.22, 1, 0.36, 1), height 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />

      {/* Instruction tooltip bubble */}
      <div
        ref={tooltipRef}
        className="fixed z-10 rounded-2xl border border-[#22D3EE]/40 bg-[#0F172A]/95 p-4 text-[#F1F5F9] shadow-2xl backdrop-blur-md"
        style={{
          top: `${placement.top}px`,
          left: `${placement.left}px`,
          width: `${placement.width}px`,
          maxWidth: `${placement.maxWidth}px`,
          transition:
            'top 260ms cubic-bezier(0.22, 1, 0.36, 1), left 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease-out',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-[#22D3EE]/15 px-2 py-0.5 text-[11px] font-bold text-[#22D3EE] tabular-nums">
              Bước {stepIndex + 1}/{totalSteps}
            </span>
            <div className="flex items-center gap-1" aria-hidden="true">
              {steps.map((s, idx) => (
                <span
                  key={s.id}
                  className={`h-1.5 rounded-full transition-all duration-200 ${
                    idx === stepIndex
                      ? 'w-4 bg-[#22D3EE]'
                      : idx < stepIndex
                        ? 'w-1.5 bg-[#22D3EE]/45'
                        : 'w-1.5 bg-white/20'
                  }`}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg px-2 py-1 text-xs font-semibold text-[#94A3B8] transition active:bg-white/10 active:text-[#F8FAFC]"
          >
            Bỏ qua
          </button>
        </div>

        <h2
          id="spotlight-tour-title"
          className="mt-2.5 text-[15px] leading-snug font-extrabold tracking-tight text-[#F8FAFC]"
        >
          {activeStep.title}
        </h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[#CBD5E1]">
          {activeStep.description}
        </p>

        <div className="mt-4 flex items-center justify-end gap-2">
          {!isFirst && (
            <button
              type="button"
              onClick={handleBack}
              className="min-h-[40px] rounded-xl border border-white/12 bg-white/5 px-3.5 text-xs font-bold text-[#E2E8F0] transition active:scale-95 active:bg-white/10"
            >
              Quay lại
            </button>
          )}
          <button
            type="button"
            onClick={handleNext}
            className="min-h-[40px] rounded-xl border-b-2 border-[#0E7490] bg-gradient-to-r from-[#2DD4BF] to-[#22D3EE] px-4 text-xs font-extrabold text-[#06202B] shadow-md transition active:translate-y-px"
          >
            {isLast ? 'Bắt đầu ngay!' : 'Tiếp'}
          </button>
        </div>
      </div>
    </div>
  );
}
