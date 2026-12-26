import { useEffect } from 'react';
import { getSessionGuide } from '../engine/modeGuides';
import {
  getEloRankInfo,
  ratingToElo,
  type SessionSummary,
} from '../engine/sessionEngine';
import { playSessionEnd } from '../utils/feedback';
import { emitBackdropReaction } from '../utils/mathBackdrop';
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
  const isPositive = eloDelta > 0 || summary.ratingDelta > 0 || isNewRecord;

  useEffect(() => {
    if (summary.totalCount > 0) {
      playSessionEnd(isPositive, soundEnabled, hapticsEnabled);
      emitBackdropReaction({
        kind: isPositive ? 'combo' : 'correct',
        combo: isPositive ? 6 : 1,
        accent: isNewRecord ? '#FBBF24' : accent.hex,
      });
    }
    // Play once when arriving at summary screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-4 px-4 pt-6 pb-24">
      <header className="text-center">
        <div className="mr-surface-badge inline-flex items-center gap-1.5 rounded-full px-3.5 py-1">
          <ModeIcon mode={summary.mode} className="h-4 w-4" />
          <span className="text-[11px] font-extrabold tracking-wide" style={{ color: accent.hex }}>
            Tổng kết phiên
          </span>
        </div>
        <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-[#F8FAFC]">
          {guide.title}
        </h1>
      </header>

      {/* Hero Achievement Card */}
      <section
        className="mr-surface-raised animate-mr-pop relative overflow-hidden rounded-[26px] p-5 text-center"
        style={{
          borderColor: isNewRecord ? 'rgba(251, 191, 36, 0.55)' : accent.border,
        }}
      >
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{ backgroundColor: isNewRecord ? '#FBBF24' : accent.hex }}
        />

        {isNewRecord && (
          <div className="mb-2.5 flex justify-center">
            <span
              className="mr-surface-badge inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-extrabold tracking-wide"
              style={{ borderColor: 'rgba(251, 191, 36, 0.55)', color: '#FDE68A' }}
            >
              ★ Kỷ lục mới!
            </span>
          </div>
        )}

        <p className="text-[11px] font-bold tracking-wider text-[#94A3B8] uppercase">
          Tổng điểm
        </p>
        <p className="mt-1 text-5xl font-extrabold tracking-tight text-[#FBBF24] tabular-nums">
          {summary.totalScore}
        </p>

        {/* Elevated ELO & Rank Showcase */}
        <div className="mr-surface-well mt-4 flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left">
          <div className="min-w-0">
            <p className="text-[10px] font-bold tracking-wider text-[#94A3B8] uppercase">
              Danh hiệu · ELO
            </p>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
              <span className="truncate text-base font-extrabold text-[#F8FAFC]">
                {eloRank.title}
              </span>
              <span
                className="text-sm font-extrabold tabular-nums"
                style={{ color: accent.hex }}
              >
                {eloAfter}
              </span>
            </div>
          </div>
          <span
            className="mr-surface-badge shrink-0 rounded-xl px-2.5 py-1.5 text-xs font-extrabold tabular-nums"
            style={{
              borderColor:
                eloDelta > 0
                  ? 'rgba(52, 211, 153, 0.5)'
                  : eloDelta < 0
                    ? 'rgba(251, 113, 133, 0.5)'
                    : 'rgba(255, 255, 255, 0.14)',
              color:
                eloDelta > 0 ? '#34D399' : eloDelta < 0 ? '#FB7185' : '#CBD5E1',
            }}
          >
            {deltaText} ELO
          </span>
        </div>

        {/* Recessed Stats Wells */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="mr-surface-recessed rounded-2xl p-3">
            <p className="text-[10px] font-medium text-[#94A3B8]">Chính xác</p>
            <p className="mt-1 text-lg font-extrabold text-[#34D399] tabular-nums">
              {summary.accuracy}%
            </p>
            <p className="text-[10px] text-[#94A3B8] tabular-nums">
              {summary.correctCount}/{summary.totalCount}
            </p>
          </div>
          <div className="mr-surface-recessed rounded-2xl p-3">
            <p className="text-[10px] font-medium text-[#94A3B8]">TB/câu</p>
            <p className="mt-1 text-lg font-extrabold text-[#F8FAFC] tabular-nums">
              {summary.totalCount > 0 ? `${avgSec}s` : '—'}
            </p>
            <p className="text-[10px] text-[#94A3B8] tabular-nums">
              Combo max {summary.maxCombo}
            </p>
          </div>
          <div className="mr-surface-recessed rounded-2xl p-3">
            <p className="text-[10px] font-medium text-[#94A3B8]">ELO</p>
            <p className="mt-1 text-sm font-extrabold text-[#F8FAFC] tabular-nums">
              {eloBefore} → {eloAfter}
            </p>
            <p
              className={`mt-0.5 text-[10px] font-extrabold tabular-nums ${
                summary.ratingDelta > 0
                  ? 'text-[#34D399]'
                  : summary.ratingDelta < 0
                    ? 'text-[#FB7185]'
                    : 'text-[#94A3B8]'
              }`}
            >
              Lv.{summary.ratingBefore} → {summary.ratingAfter}
            </p>
          </div>
        </div>
      </section>

      {/* Wrong / Slow Review */}
      <section className="mr-surface-raised flex-1 rounded-[26px] p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-[#F8FAFC]">
            Câu cần xem lại
          </h2>
          <span className="mr-surface-badge rounded-full px-2.5 py-0.5 text-[11px] font-bold text-[#CBD5E1] tabular-nums">
            {summary.reviewItems.length}
          </span>
        </div>

        {summary.reviewItems.length === 0 ? (
          <div className="mr-surface-recessed mt-3 rounded-2xl p-3 text-xs font-bold text-[#34D399]" style={{ borderColor: 'rgba(52, 211, 153, 0.35)' }}>
            Rất gọn! Bạn không có câu sai hoặc quá chậm trong phiên này.
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {summary.reviewItems.map((item) => {
              const itemAccent = getModeAccent(item.question.mode);
              return (
                <li
                  key={item.question.id}
                  className="mr-surface-recessed rounded-2xl p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <ModeIcon mode={item.question.mode} className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate font-bold text-[#F8FAFC] tabular-nums">
                        {item.question.subPrompt?.includes('|')
                          ? item.question.subPrompt.replace('|', ' vs ')
                          : item.question.prompt}
                      </span>
                    </div>
                    <span
                      className="mr-surface-badge shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums"
                      style={{
                        borderColor: item.correct
                          ? 'rgba(251, 191, 36, 0.4)'
                          : 'rgba(251, 113, 133, 0.4)',
                        color: item.correct ? '#FBBF24' : '#FB7185',
                      }}
                    >
                      {item.correct
                        ? `Chậm ${(item.responseMs / 1000).toFixed(1)}s`
                        : `Sai (${item.userAnswer})`}
                    </span>
                  </div>
                  <p className="mt-1.5" style={{ color: itemAccent.hex }}>
                    Đáp án: <span className="font-extrabold">{item.question.answer}</span>
                  </p>
                  <p className="mt-0.5 text-[#CBD5E1]">{item.question.explain}</p>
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
          className="mr-surface-key min-h-[52px] rounded-2xl text-sm font-bold text-[#E2E8F0]"
        >
          Về trang chủ
        </button>
        <button
          type="button"
          onClick={onReplay}
          style={{
            backgroundColor: accent.hex,
            boxShadow:
              'inset 0 1px 0 rgba(255, 255, 255, 0.48), inset 0 -2px 0 rgba(4, 8, 16, 0.24), 0 4px 0 rgba(4, 8, 16, 0.92), 0 10px 20px rgba(0, 0, 0, 0.42)',
          }}
          className="min-h-[52px] rounded-2xl border border-white/30 text-sm font-extrabold text-[#060B14] transition-transform duration-100 active:translate-y-[2px]"
        >
          Chơi lại
        </button>
      </footer>
    </div>
  );
}
