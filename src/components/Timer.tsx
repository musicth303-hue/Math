import { useEffect, useRef, useState } from 'react';
import { shouldTriggerTimerExpire } from '../utils/timerGuard';

interface SessionTimerProps {
  durationSec: number | null;
  paused: boolean;
  resetToken: number;
  onExpire: () => void;
  onTickRemaining?: (remainingSec: number) => void;
}

/**
 * Isolated countdown/elapsed timer component so second ticks
 * do not trigger re-renders across the question prompt or keypad.
 */
export function SessionTimer({
  durationSec,
  paused,
  resetToken,
  onExpire,
  onTickRemaining,
}: SessionTimerProps) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const hasExpiredRef = useRef(false);
  const expireTimeoutRef = useRef<number | null>(null);
  const lastReportedSecRef = useRef<number | null>(null);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;
  const onTickRemainingRef = useRef(onTickRemaining);
  onTickRemainingRef.current = onTickRemaining;

  useEffect(() => {
    setElapsedMs(0);
    hasExpiredRef.current = false;
    lastReportedSecRef.current = null;
    if (expireTimeoutRef.current !== null) {
      window.clearTimeout(expireTimeoutRef.current);
      expireTimeoutRef.current = null;
    }
  }, [resetToken, durationSec]);

  useEffect(() => {
    if (paused) return;

    let lastTick = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const delta = now - lastTick;
      lastTick = now;

      setElapsedMs((prev) => {
        const next = prev + delta;
        if (durationSec !== null && next >= durationSec * 1000) {
          return durationSec * 1000;
        }
        return next;
      });
    }, 100);

    return () => {
      window.clearInterval(id);
    };
  }, [durationSec, paused, resetToken]);

  const elapsedSec = Math.floor(elapsedMs / 1000);
  const remainingSec =
    durationSec !== null ? Math.max(0, Math.ceil((durationSec * 1000 - elapsedMs) / 1000)) : null;

  useEffect(() => {
    if (durationSec === null || remainingSec === null || paused) return;
    if (lastReportedSecRef.current !== remainingSec) {
      lastReportedSecRef.current = remainingSec;
      onTickRemainingRef.current?.(remainingSec);
    }
  }, [durationSec, remainingSec, paused]);

  // Dedicated expire effect so interval cleanups or pause toggles cannot swallow onExpire
  useEffect(() => {
    if (
      !shouldTriggerTimerExpire({
        durationSec,
        remainingSec,
        paused,
        hasExpired: hasExpiredRef.current,
      })
    ) {
      return;
    }
    expireTimeoutRef.current = window.setTimeout(() => {
      expireTimeoutRef.current = null;
      if (!hasExpiredRef.current) {
        hasExpiredRef.current = true;
        onExpireRef.current();
      }
    }, 0);
    return () => {
      if (expireTimeoutRef.current !== null) {
        window.clearTimeout(expireTimeoutRef.current);
        expireTimeoutRef.current = null;
      }
    };
  }, [durationSec, remainingSec, paused]);

  const progressPct =
    durationSec !== null
      ? Math.max(0, Math.min(100, ((durationSec * 1000 - elapsedMs) / (durationSec * 1000)) * 100))
      : 100;

  const isWarning = durationSec !== null && progressPct <= 45 && progressPct > 20;
  const isDanger = durationSec !== null && progressPct <= 20;

  const barGradient =
    durationSec === null
      ? 'linear-gradient(90deg, #2DD4BF, #60A5FA)'
      : isDanger
        ? 'linear-gradient(90deg, #FB7185, #F43F5E)'
        : isWarning
          ? 'linear-gradient(90deg, #FBBF24, #F59E0B)'
          : 'linear-gradient(90deg, #34D399, #22D3EE)';

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-xs font-medium">
        <span className="text-[#94A3B8]">
          {paused ? 'Đang tạm dừng' : durationSec === null ? 'Chế độ Zen · ∞' : 'Thời gian'}
        </span>
        <span
          className={`tabular-nums text-sm font-bold ${
            isDanger
              ? 'text-[#FB7185]'
              : isWarning
                ? 'text-[#FBBF24]'
                : durationSec === null
                  ? 'text-[#2DD4BF]'
                  : 'text-[#E2E8F0]'
          }`}
        >
          {remainingSec !== null ? `${remainingSec}s` : `${elapsedSec}s`}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#11192C]/90">
        <div
          className="h-full rounded-full transition-[width] duration-100 ease-linear"
          style={{ width: `${progressPct}%`, background: barGradient }}
        />
      </div>
    </div>
  );
}
