import { useEffect } from 'react';

interface OnboardingModalProps {
  onComplete: () => void;
}

export function OnboardingModal({ onComplete }: OnboardingModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onComplete();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onComplete]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div className="mr-glass animate-mr-pop w-full max-w-sm rounded-3xl border border-[#2DD4BF]/35 p-5 shadow-2xl">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2DD4BF]/15 text-lg font-extrabold text-[#2DD4BF]">
            ?
          </span>
          <div>
            <h2
              id="onboarding-title"
              className="text-base font-extrabold tracking-tight text-[#F8FAFC]"
            >
              Hướng dẫn nhanh
            </h2>
            <p className="text-[11px] text-[#94A3B8]">
              3 điểm để luyện MathReflex hiệu quả
            </p>
          </div>
        </div>

        <ol className="mt-4 space-y-2.5 text-[13px] leading-relaxed text-[#E2E8F0]">
          <li className="flex gap-2.5 rounded-2xl bg-[#080E1A]/75 px-3 py-2.5">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2DD4BF]/20 text-[11px] font-extrabold text-[#2DD4BF]">
              1
            </span>
            <span>
              <strong className="text-[#F8FAFC]">Luyện Thích Ứng:</strong> bấm nút lớn ở đầu trang để app tự ghép các dạng bạn cần tăng tốc nhất.
            </span>
          </li>
          <li className="flex gap-2.5 rounded-2xl bg-[#080E1A]/75 px-3 py-2.5">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#A78BFA]/20 text-[11px] font-extrabold text-[#A78BFA]">
              2
            </span>
            <span>
              <strong className="text-[#F8FAFC]">Cách bấm <code className="rounded bg-white/10 px-1 py-0.5 text-xs text-[#C4B5FD]">Tức thì</code>:</strong> đủ số chữ số là tự chốt, không cần bấm <code className="rounded bg-white/10 px-1 py-0.5 text-xs text-[#CBD5E1]">OK</code> (đổi được sang <code className="rounded bg-white/10 px-1 py-0.5 text-xs text-[#CBD5E1]">Thường</code> bất cứ lúc nào).
            </span>
          </li>
          <li className="flex gap-2.5 rounded-2xl bg-[#080E1A]/75 px-3 py-2.5">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FBBF24]/20 text-[11px] font-extrabold text-[#FBBF24]">
              3
            </span>
            <span>
              <strong className="text-[#F8FAFC]">Mẹo &amp; Cài offline:</strong> chạm nút <strong className="text-[#2DD4BF]">?</strong> trên mỗi trò để xem cách rèn đúng, dùng <strong className="text-[#FBBF24]">Nháp</strong> khi gặp bài khó, và bấm <em>Thêm vào màn hình chính</em> để chơi offline.
            </span>
          </li>
        </ol>

        <button
          type="button"
          onClick={onComplete}
          className="mt-5 min-h-[48px] w-full rounded-2xl border-b-4 border-[#0E7490] bg-gradient-to-r from-[#2DD4BF] to-[#22D3EE] text-sm font-extrabold text-[#06202B] shadow-lg transition active:translate-y-0.5 active:border-b-2"
        >
          Bắt đầu ngay
        </button>
      </div>
    </div>
  );
}
