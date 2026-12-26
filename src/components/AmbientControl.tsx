import { useEffect, useRef, useState } from 'react';
import type { AmbientMode, AmbientTrack } from '../engine/types';
import {
  AMBIENT_MODE_OPTIONS,
  AMBIENT_TRACK_LABEL_MAP,
  DEFAULT_AMBIENT_VOLUME,
  ambientAudio,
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
  const [activeTrack, setActiveTrack] = useState<AmbientTrack>(() =>
    ambientAudio.getCurrentTrack()
  );
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return ambientAudio.subscribe((track) => {
      setActiveTrack(track);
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
  const activeLabel = AMBIENT_TRACK_LABEL_MAP.get(activeTrack) ?? 'Đang tắt';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Điều khiển nhạc nền thích ứng"
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`flex h-8 w-8 items-center justify-center rounded-xl border transition active:scale-95 min-[400px]:h-9 min-[400px]:w-9 ${
          isActive
            ? 'border-[#2DD4BF]/45 bg-[#2DD4BF]/14 text-[#2DD4BF]'
            : open
              ? 'border-white/25 bg-[#18233C] text-[#E2E8F0]'
              : 'border-white/10 bg-[#11192C]/80 text-[#64748B]'
        }`}
      >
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
        </svg>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Âm thanh thích ứng"
          className="mr-glass animate-mr-pop absolute top-11 right-0 z-40 w-[264px] max-w-[calc(100vw-24px)] rounded-2xl p-3 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#F1F5F9]">Nhạc nền thích ứng</p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng bảng nhạc nền"
              className="rounded-lg px-1.5 py-0.5 text-[11px] font-medium text-[#94A3B8] active:text-[#E2E8F0]"
            >
              Đóng
            </button>
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-1.5">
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
                  className={`min-h-[34px] rounded-xl border text-[11px] font-bold transition active:scale-95 ${
                    selected
                      ? opt.id === 'off'
                        ? 'border-white/25 bg-[#334155] text-[#F1F5F9]'
                        : 'border-[#2DD4BF]/60 bg-[#2DD4BF] text-[#06202B]'
                      : 'border-white/10 bg-[#080E1A]/80 text-[#94A3B8] active:text-[#E2E8F0]'
                  }`}
                >
                  {opt.label}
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

          <p className="mt-2.5 text-[10px] leading-snug text-[#94A3B8]">
            {!soundEnabled
              ? 'Âm thanh tổng đang tắt — bật lại biểu tượng loa để nghe.'
              : ambientMode === 'auto'
                ? `Tự động · đang phát: ${activeLabel}`
                : ambientMode === 'off'
                  ? '100% Web Audio offline, không dùng MP3.'
                  : `Đang khóa: ${AMBIENT_TRACK_LABEL_MAP.get(ambientMode) ?? ambientMode}`}
          </p>
        </div>
      )}
    </div>
  );
}
