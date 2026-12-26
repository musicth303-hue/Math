import { useEffect } from 'react';
import { getSessionGuide } from '../engine/modeGuides';
import {
  getEloRankInfo,
  ratingToElo,
  type SessionSummary,
} from '../engine/sessionEngine';
import { playSessionEnd } from '../utils/feedback';
import { ModeIcon, getModeAccent } from './ModeIcon';

interface SummaryScreenProps {
  summary: SessionSummary;
  isNewRecord: boolean;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  onReplay: () => void;
  onHome: () => void;
}

export function SummaryScreen({
  summary,
  isNewRecord,
  soundEnabled,
  hapticsEnabled,
  onReplay,
  onHome,
}: SummaryScreenProps) {
  const guide = getSessionGuide(summary.mode);
  const accent = getModeAccent(summary.mode);
  const avgSec = (summary.avgResponseMs / 1000).toFixed(1);
  const eloBefore = summary.eloBefore ?? ratingToElo(summary.ratingBefore);
  const eloAfter = summary.eloAfter ?? ratingToElo(summary.ratingAfter);
  const eloDelta = summary.eloDelta ?? eloAfter - eloBefore;
  const eloRank = getEloRankInfo(eloAfter);
  const deltaText =
    eloDelta > 0 ? `+${eloDelta}` : eloDelta < 0 ? `${eloDelta}` : '0';

  useEffect(() => {
    if (summary.totalCount > 0) {
      playSessionEnd(eloDelta > 0 || summary.ratingDelta > 0 || isNewRecord, soundEnabled, hapticsEnabled);
    }
    // Play once when arriving at summary screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-4 px-4 pt-6 pb-8">
      <header className="text-center">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#11192C]/80 px-3 py-1">
          <ModeIcon mode={summary.mode} className="h-4 w-4" />
          <span className="text-[11px] font-bold tracking-wide" style={{ color: accent.hex }}>
            Tổng kết phiên
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-extrabold text-[#F8FAFC]">{guide.title}</h1>
      </header>

      <section
        className="mr-glass relative overflow-hidden rounded-3xl p-5 text-center"
        style={{ borderColor: accent.border }}
      >
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{ backgroundColor: accent.hex }}
        />

        {isNewRecord && (
          <span className="mb-2 inline-flex items-center gap-1 rounded-full border border-[#FBBF24]/50 bg-[#FBBF24]/15 px-3 py-0.5 text-[11px] font-extrabold text-[#FBBF24]">
            ★ Kỷ lục mới!
          </span>
        )}

        <p className="text-xs font-medium text-[#94A3B8]">Tổng điểm</p>
        <p className="mt-1 text-5xl font-extrabold text-[#FBBF24] tabular-nums">
          {summary.totalScore}
        </p>
        <p className="mt-1 text-[11px] font-semibold text-[#94A3B8]">
          Hạng: <span className="text-[#E2E8F0]">{eloRank.title}</span> ·{' '}
          <span className="text-[#CBD5E1] tabular-nums">{eloAfter} ELO</span>
        </p>

        <div className="mt-5 grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-[#080E1A]/80 p-3">
            <p className="text-[10px] text-[#94A3B8]">Chính xác</p>
            <p className="mt-1 text-lg font-extrabold text-[#34D399] tabular-nums">
              {summary.accuracy}%
            </p>
            <p className="text-[10px] text-[#64748B] tabular-nums">
              {summary.correctCount}/{summary.totalCount}
            </p>
          </div>
          <div className="rounded-2xl bg-[#080E1A]/80 p-3">
            <p className="text-[10px] text-[#94A3B8]">TB/câu</p>
            <p className="mt-1 text-lg font-extrabold text-[#F1F5F9] tabular-nums">
              {summary.totalCount > 0 ? `${avgSec}s` : '—'}
            </p>
            <p className="text-[10px] text-[#64748B] tabular-nums">
              Combo max {summary.maxCombo}
            </p>
          </div>
          <div className="rounded-2xl bg-[#080E1A]/80 p-3">
            <p className="text-[10px] text-[#94A3B8]">ELO</p>
            <p className="mt-1 text-base font-extrabold text-[#F1F5F9] tabular-nums">
              {eloAfter}
            </p>
            <p
              className={`text-[11px] font-extrabold tabular-nums ${
                eloDelta > 0
                  ? 'text-[#34D399]'
                  : eloDelta < 0
                    ? 'text-[#FB7185]'
                    : 'text-[#64748B]'
              }`}
            >
              {deltaText} ELO
            </p>
          </div>
        </div>
      </section>

      {/* Wrong / Slow Review */}
      <section className="mr-glass flex-1 rounded-3xl p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#F1F5F9]">
            Câu cần xem lại ({summary.reviewItems.length})
          </h2>
        </div>

        {summary.reviewItems.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-[#080E1A]/80 p-3 text-xs font-medium text-[#34D399]">
            Rất gọn! Bạn không có câu sai hoặc quá chậm trong phiên này.
          </p>
        ) : (
          <ul className="mt-3 max-h-[260px] space-y-2 overflow-y-auto pr-1">
            {summary.reviewItems.map((item) => {
              const itemAccent = getModeAccent(item.question.mode);
              return (
                <li
                  key={item.question.id}
                  className="rounded-2xl border border-white/5 bg-[#080E1A]/80 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <ModeIcon mode={item.question.mode} className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate font-bold text-[#F1F5F9] tabular-nums">
                        {item.question.mode === 'compare' && item.question.subPrompt
                          ? item.question.subPrompt.replace('|', ' vs ')
                          : item.question.prompt}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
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
                  <p className="mt-1" style={{ color: itemAccent.hex }}>
                    Đáp án: <span className="font-bold">{item.question.answer}</span>
                  </p>
                  <p className="mt-0.5 text-[#94A3B8]">{item.question.explain}</p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <footer className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onHome}
          className="mr-glass-soft min-h-[52px] rounded-2xl text-sm font-bold text-[#CBD5E1] active:scale-[0.985]"
        >
          Về trang chủ
        </button>
        <button
          type="button"
          onClick={onReplay}
          style={{ backgroundColor: accent.hex }}
          className="min-h-[52px] rounded-2xl border-b-4 border-black/30 text-sm font-extrabold text-[#080E1A] active:translate-y-0.5 active:border-b-2"
        >
          Chơi lại
        </button>
      </footer>
    </div>
  );
}
