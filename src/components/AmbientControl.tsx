import { useEffect, useRef, useState } from 'react';
import type { AmbientMode } from '../engine/types';
import {
  AMBIENT_MODE_OPTIONS,
  AMBIENT_TRACK_ACCENT_MAP,
  AMBIENT_TRACK_LABEL_MAP,
  DEFAULT_AMBIENT_VOLUME,
  ambientAudio,
  type AmbientSnapshot,
} from '../utils/ambientAudio';

interface AmbientControlProps {
  ambientMode: AmbientMode;
  ambientVolume: number;
  soundEnabled: boolean;
  onChangeMode: (mode: AmbientMode) => void;
  onChangeVolume: (volume: number) => void;
}

export function AmbientControl({
  ambientMode,
  ambientVolume,
  soundEnabled,
  onChangeMode,
  onChangeVolume,
}: AmbientControlProps) {
  const [open, setOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<AmbientSnapshot>(() =>
    ambientAudio.getSnapshot()
  );
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return ambientAudio.subscribeState((next) => {
      setSnapshot(next);
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const isActive = soundEnabled && ambientMode !== 'off';
  const safeVolume = Number.isFinite(ambientVolume)
    ? Math.max(0, Math.min(1, ambientVolume))
    : DEFAULT_AMBIENT_VOLUME;
  const activeTrack = snapshot.track;
  const activeLabel = AMBIENT_TRACK_LABEL_MAP.get(activeTrack) ?? 'Đang tắt';
  const activeAccent =
    ambientMode === 'auto'
      ? '#2DD4BF'
      : (AMBIENT_TRACK_ACCENT_MAP.get(ambientMode) ?? '#2DD4BF');
  const isPlayingLive = isActive && snapshot.playing && !snapshot.paused;
  const isPausedSoft = isActive && snapshot.playing && snapshot.paused;
  const waitingForTap = isActive && !snapshot.unlocked && safeVolume > 0.001;

  const buttonAriaLabel = !soundEnabled
    ? 'Nhạc nền (âm thanh tổng đang tắt)'
    : ambientMode === 'off'
      ? 'Điều khiển nhạc nền (đang tắt)'
      : ambientMode === 'auto'
        ? waitingForTap
          ? `Nhạc nền tự động · sẵn sàng ${activeLabel}, chạm để bật`
          : `Nhạc nền tự động · đang phát ${activeLabel}`
        : `Nhạc nền · ${activeLabel}`;

  const statusText = !soundEnabled
    ? 'Âm thanh tổng đang tắt — bật biểu tượng loa để nghe.'
    : ambientMode === 'off'
      ? 'Đã tắt nhạc nền.'
      : safeVolume <= 0.001
        ? 'Âm lượng nền đang ở 0%.'
        : ambientMode === 'auto'
          ? waitingForTap
            ? `Tự động · sẵn sàng: ${activeLabel} (chạm để phát)`
            : isPausedSoft
              ? `Tự động · tạm dịu: ${activeLabel}`
              : `Tự động · đang phát: ${activeLabel}${snapshot.bpm > 0 ? ` · ${snapshot.bpm} BPM` : ''}`
          : waitingForTap
            ? `Đã chọn: ${activeLabel} (chạm để phát)`
            : isPausedSoft
              ? `Tạm dịu: ${activeLabel}`
              : `Đang phát: ${activeLabel}${snapshot.bpm > 0 ? ` · ${snapshot.bpm} BPM` : ''}`;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          if (isActive) {
            ambientAudio.unlock();
          }
          setOpen((v) => !v);
        }}
        aria-label={buttonAriaLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        style={
          isActive
            ? {
                borderColor: `${activeAccent}70`,
                backgroundColor: `${activeAccent}22`,
                color: activeAccent,
              }
            : undefined
        }
        className={`relative flex h-8 w-8 items-center justify-center rounded-xl border transition active:scale-95 min-[400px]:h-9 min-[400px]:w-9 ${
          isActive
            ? ''
            : open
              ? 'border-white/25 bg-[#18233C] text-[#E2E8F0]'
              : 'border-white/10 bg-[#11192C]/80 text-[#64748B]'
        }`}
      >
        {isPlayingLive ? (
          <span className="flex h-3.5 items-end justify-center gap-[2px]" aria-hidden="true">
            <span className="mr-eq-bar mr-eq-1 h-3 w-[2.5px] rounded-full bg-current" />
            <span className="mr-eq-bar mr-eq-2 h-3.5 w-[2.5px] rounded-full bg-current" />
            <span className="mr-eq-bar mr-eq-3 h-2.5 w-[2.5px] rounded-full bg-current" />
          </span>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden="true">
            <path
              d="M9 18V6L19 4V16"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="6.5" cy="18" r="2.5" stroke="currentColor" strokeWidth="2" />
            <circle cx="16.5" cy="16" r="2.5" stroke="currentColor" strokeWidth="2" />
            {!isActive && (
              <path
                d="M4 4L20 20"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
            )}
          </svg>
        )}
        {isActive && ambientMode === 'auto' && (
          <span
            aria-hidden="true"
            className={`absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-[#080E1A] ${
              isPlayingLive ? 'bg-[#2DD4BF]' : 'bg-[#FBBF24]'
            }`}
          />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Âm thanh thích ứng"
          className="mr-glass animate-mr-pop absolute top-11 right-0 z-40 w-[278px] max-w-[calc(100vw-24px)] rounded-2xl p-3 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#F1F5F9]">Nhạc nền nhịp điệu</p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng bảng nhạc nền"
              className="rounded-lg px-1.5 py-0.5 text-[11px] font-medium text-[#94A3B8] active:text-[#E2E8F0]"
            >
              Đóng
            </button>
          </div>

          <div
            role="status"
            className="mt-2 flex items-center gap-2 rounded-xl border border-white/10 bg-[#080E1A]/80 px-2.5 py-1.5"
          >
            <span
              aria-hidden="true"
              style={{ backgroundColor: isActive ? activeAccent : '#475569' }}
              className={`h-2 w-2 shrink-0 rounded-full ${isPlayingLive ? 'animate-pulse' : ''}`}
            />
            <span className="min-w-0 truncate text-[10.5px] font-semibold text-[#E2E8F0]">
              {statusText}
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            {AMBIENT_MODE_OPTIONS.map((opt) => {
              const selected = ambientMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    if (opt.id !== 'off') {
                      ambientAudio.unlock();
                    }
                    onChangeMode(opt.id);
                  }}
                  style={
                    selected && opt.id !== 'off'
                      ? {
                          borderColor: `${opt.accent}99`,
                          backgroundColor: `${opt.accent}24`,
                          color: '#F8FAFC',
                        }
                      : undefined
                  }
                  className={`flex min-h-[44px] flex-col items-start justify-center rounded-xl border px-2.5 py-1.5 text-left transition active:scale-[0.97] ${
                    selected
                      ? opt.id === 'off'
                        ? 'border-white/25 bg-[#334155] text-[#F1F5F9]'
                        : ''
                      : 'border-white/10 bg-[#080E1A]/80 text-[#CBD5E1] active:text-[#F8FAFC]'
                  }`}
                >
                  <span className="flex w-full items-center justify-between gap-1 text-[11px] font-bold">
                    <span className="flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: opt.accent }}
                        className="h-1.5 w-1.5 rounded-full"
                      />
                      {opt.label}
                    </span>
                    {selected && opt.id === 'auto' && isPlayingLive && (
                      <span className="text-[9px] font-extrabold text-[#2DD4BF]">LIVE</span>
                    )}
                  </span>
                  <span className="mt-0.5 text-[9.5px] font-medium text-[#94A3B8]">
                    {opt.subtitle}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-[#94A3B8]">Âm lượng nền</span>
              <span className="font-bold text-[#E2E8F0] tabular-nums">
                {Math.round(safeVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={safeVolume}
              aria-label="Âm lượng nhạc nền"
              onChange={(e) => {
                const next = Number.parseFloat(e.target.value);
                if (ambientMode !== 'off') {
                  ambientAudio.unlock();
                }
                onChangeVolume(next);
              }}
              className="mt-1.5 h-2 w-full cursor-pointer appearance-none rounded-full bg-[#080E1A] accent-[#2DD4BF]"
            />
          </div>

          <p className="mt-2 text-[10px] leading-snug text-[#94A3B8]">
            100% Web Audio sạch tiếng rè · Offline · Tự tăng nhiệt theo combo &amp; dịu lại khi tạm dừng.
          </p>
        </div>
      )}
    </div>
  );
}
