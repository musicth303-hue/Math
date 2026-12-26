import { useEffect, useRef, useState } from 'react';

interface SessionTimerProps {
  durationSec: number | null;
  paused: boolean;
  resetToken: number;
  onExpire: () => void;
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
}: SessionTimerProps) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const expiredRef = useRef(false);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    setElapsedMs(0);
    expiredRef.current = false;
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
          if (!expiredRef.current) {
            expiredRef.current = true;
            window.setTimeout(() => onExpireRef.current(), 0);
          }
          return durationSec * 1000;
        }
        return next;
      });
    }, 100);

    return () => window.clearInterval(id);
  }, [durationSec, paused, resetToken]);

  const elapsedSec = Math.floor(elapsedMs / 1000);
  const remainingSec =
    durationSec !== null ? Math.max(0, Math.ceil((durationSec * 1000 - elapsedMs) / 1000)) : null;

  const progressPct =
    durationSec !== null
      ? Math.max(0, Math.min(100, ((durationSec * 1000 - elapsedMs) / (durationSec * 1000)) * 100))
      : 100;

  const isLow = remainingSec !== null && remainingSec <= 10;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-xs font-medium">
        <span className="text-[#94A3B8]">
          {paused ? 'Đang tạm dừng' : durationSec === null ? 'Luyện sâu' : 'Thời gian'}
        </span>
        <span
          className={`tabular-nums text-sm font-semibold ${
            isLow ? 'text-[#FB7185]' : durationSec === null ? 'text-[#2DD4BF]' : 'text-[#E2E8F0]'
          }`}
        >
          {remainingSec !== null ? `${remainingSec}s` : `${elapsedSec}s`}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#131C31]">
        <div
          className={`h-full rounded-full transition-[width] duration-100 ease-linear ${
            isLow ? 'bg-[#FB7185]' : 'bg-[#2DD4BF]'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </div>
  );
}
