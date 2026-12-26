import { MODE_GUIDE_MAP } from '../engine/modeGuides';
import type { SessionSummary } from '../engine/sessionEngine';

interface SummaryScreenProps {
  summary: SessionSummary;
  onReplay: () => void;
  onHome: () => void;
}

export function SummaryScreen({ summary, onReplay, onHome }: SummaryScreenProps) {
  const guide = MODE_GUIDE_MAP.get(summary.mode)!;
  const avgSec = (summary.avgResponseMs / 1000).toFixed(1);
  const deltaText =
    summary.ratingDelta > 0
      ? `+${summary.ratingDelta}`
      : summary.ratingDelta < 0
        ? `${summary.ratingDelta}`
        : '0';

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-4 px-4 pt-6 pb-8">
      <header className="text-center">
        <p className="text-xs font-semibold tracking-wider text-[#2DD4BF] uppercase">
          Tổng kết phiên
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#E2E8F0]">{guide.title}</h1>
      </header>

      <section className="rounded-2xl border border-white/5 bg-[#131C31] p-5 text-center">
        <p className="text-xs text-[#94A3B8]">Tổng điểm</p>
        <p className="mt-1 text-4xl font-bold text-[#FBBF24] tabular-nums">
          {summary.totalScore}
        </p>

        <div className="mt-5 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-[#0B1120] p-3">
            <p className="text-[11px] text-[#94A3B8]">Chính xác</p>
            <p className="mt-1 text-lg font-bold text-[#2DD4BF] tabular-nums">
              {summary.accuracy}%
            </p>
            <p className="text-[10px] text-[#64748B] tabular-nums">
              {summary.correctCount}/{summary.totalCount}
            </p>
          </div>
          <div className="rounded-xl bg-[#0B1120] p-3">
            <p className="text-[11px] text-[#94A3B8]">TB/câu</p>
            <p className="mt-1 text-lg font-bold text-[#E2E8F0] tabular-nums">
              {summary.totalCount > 0 ? `${avgSec}s` : '—'}
            </p>
            <p className="text-[10px] text-[#64748B] tabular-nums">
              Combo max {summary.maxCombo}
            </p>
          </div>
          <div className="rounded-xl bg-[#0B1120] p-3">
            <p className="text-[11px] text-[#94A3B8]">Rating</p>
            <p className="mt-1 text-lg font-bold text-[#E2E8F0] tabular-nums">
              {summary.ratingBefore}→{summary.ratingAfter}
            </p>
            <p
              className={`text-[10px] font-bold tabular-nums ${
                summary.ratingDelta > 0
                  ? 'text-[#2DD4BF]'
                  : summary.ratingDelta < 0
                    ? 'text-[#FB7185]'
                    : 'text-[#64748B]'
              }`}
            >
              {deltaText}
            </p>
          </div>
        </div>
      </section>

      {/* Wrong / Slow Review */}
      <section className="flex-1 rounded-2xl border border-white/5 bg-[#131C31] p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#E2E8F0]">
            Câu cần xem lại ({summary.reviewItems.length})
          </h2>
        </div>

        {summary.reviewItems.length === 0 ? (
          <p className="mt-3 rounded-xl bg-[#0B1120] p-3 text-xs text-[#2DD4BF]">
            Rất gọn! Bạn không có câu sai hoặc quá chậm trong phiên này.
          </p>
        ) : (
          <ul className="mt-3 max-h-[260px] space-y-2 overflow-y-auto pr-1">
            {summary.reviewItems.map((item) => (
              <li
                key={item.question.id}
                className="rounded-xl bg-[#0B1120] p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#E2E8F0] tabular-nums">
                    {item.question.mode === 'compare' && item.question.subPrompt
                      ? item.question.subPrompt.replace('|', ' vs ')
                      : item.question.prompt}
                  </span>
                  <span
                    className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                      item.correct
                        ? 'bg-[#FBBF24]/15 text-[#FBBF24]'
                        : 'bg-[#FB7185]/15 text-[#FB7185]'
                    }`}
                  >
                    {item.correct
                      ? `Chậm ${(item.responseMs / 1000).toFixed(1)}s`
                      : `Sai (${item.userAnswer})`}
                  </span>
                </div>
                <p className="mt-1 text-[#2DD4BF]">
                  Đáp án: <span className="font-semibold">{item.question.answer}</span>
                </p>
                <p className="mt-0.5 text-[#94A3B8]">{item.question.explain}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onHome}
          className="min-h-[52px] rounded-xl bg-[#131C31] text-sm font-semibold text-[#CBD5E1] active:bg-[#1A2642]"
        >
          Về trang chủ
        </button>
        <button
          type="button"
          onClick={onReplay}
          className="min-h-[52px] rounded-xl bg-[#2DD4BF] text-sm font-bold text-[#0B1120] active:scale-[0.985]"
        >
          Chơi lại
        </button>
      </footer>
    </div>
  );
}
