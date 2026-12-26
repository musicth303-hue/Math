import { useState } from 'react';
import type { ModeGuide } from '../engine/types';

interface GuideModalProps {
  guide: ModeGuide;
  variant: 'info' | 'intro';
  onClose: (dontShowAgain?: boolean) => void;
}

export function GuideModal({ guide, variant, onClose }: GuideModalProps) {
  const [dontShowAgain, setDontShowAgain] = useState(false);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-[2px] sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
    >
      <div className="animate-mr-pop max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#131C31] p-5 shadow-2xl">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#2DD4BF] uppercase">
              {variant === 'intro' ? 'Hướng dẫn nhanh' : 'Cách rèn đúng'}
            </p>
            <h2
              id="guide-modal-title"
              className="mt-0.5 text-lg font-bold text-[#E2E8F0]"
            >
              {guide.title}
            </h2>
          </div>
          {variant === 'info' && (
            <button
              type="button"
              onClick={() => onClose()}
              aria-label="Đóng hướng dẫn"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0B1120] text-sm font-semibold text-[#94A3B8] active:bg-white/10"
            >
              ✕
            </button>
          )}
        </div>

        <div className="space-y-3 text-sm leading-relaxed text-[#CBD5E1]">
          <div className="rounded-xl bg-[#0B1120]/70 p-3">
            <span className="font-semibold text-[#2DD4BF]">Mục tiêu: </span>
            {guide.goal}
          </div>

          {variant === 'intro' ? (
            <>
              <div className="rounded-xl bg-[#0B1120]/50 p-3">
                <span className="font-semibold text-[#2DD4BF]">Nên: </span>
                {guide.doList[0]}
              </div>
              <div className="rounded-xl bg-[#0B1120]/50 p-3">
                <span className="font-semibold text-[#FB7185]">Tránh: </span>
                {guide.avoidList[0]}
              </div>
            </>
          ) : (
            <>
              <div>
                <p className="mb-1 font-semibold text-[#2DD4BF]">Nên làm</p>
                <ul className="list-disc space-y-1 pl-5 text-[#CBD5E1]">
                  {guide.doList.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="mb-1 font-semibold text-[#FB7185]">Tránh</p>
                <ul className="list-disc space-y-1 pl-5 text-[#CBD5E1]">
                  {guide.avoidList.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl bg-[#FBBF24]/10 p-3 text-[#FDE68A]">
                <span className="font-semibold text-[#FBBF24]">Mẹo nhanh: </span>
                {guide.quickTip}
              </div>
            </>
          )}
        </div>

        {variant === 'intro' && (
          <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm text-[#94A3B8]">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="h-4 w-4 rounded accent-[#2DD4BF]"
            />
            <span>Không hiện lại cho chế độ này</span>
          </label>
        )}

        <button
          type="button"
          onClick={() => onClose(variant === 'intro' ? dontShowAgain : undefined)}
          className="mt-4 min-h-[48px] w-full rounded-xl bg-[#2DD4BF] text-base font-bold text-[#0B1120] transition active:scale-[0.985]"
        >
          {variant === 'intro' ? 'Bắt đầu ngay' : 'Đã hiểu, tiếp tục'}
        </button>
      </div>
    </div>
  );
}
