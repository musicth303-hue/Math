import { useState } from 'react';
import { MODE_GUIDE_MAP, MODE_IDS } from '../engine/modeGuides';
import { TARGET_SPEED_MS_MAP } from '../engine/sessionEngine';
import {
  exportStateJson,
  getModeSummaryStats,
  getOverallRating,
  importStateJson,
  type PersistedState,
} from '../engine/storage';
import {
  DURATION_OPTIONS,
  LEVEL_RANGES,
  type LevelRange,
  type ModeId,
} from '../engine/types';
import { GuideModal } from './GuideModal';

interface HomeScreenProps {
  state: PersistedState;
  onSelectMode: (mode: ModeId) => void;
  onChangeDuration: (durationSec: number | null) => void;
  onChangeRange: (rangeId: LevelRange['id']) => void;
  onImportState: (next: PersistedState) => void;
}

function bandLabel(rating: number): string {
  if (rating <= 10) return 'Khởi động';
  if (rating <= 20) return 'Vững nền';
  if (rating <= 30) return 'Phản xạ';
  return 'Chuyên sâu';
}

export function HomeScreen({
  state,
  onSelectMode,
  onChangeDuration,
  onChangeRange,
  onImportState,
}: HomeScreenProps) {
  const [guideMode, setGuideMode] = useState<ModeId | null>(null);
  const [showStats, setShowStats] = useState(false);
  const [showBackup, setShowBackup] = useState(false);
  const [backupText, setBackupText] = useState('');
  const [backupMsg, setBackupMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const overall = getOverallRating(state.ratings);
  const activeGuide = guideMode ? MODE_GUIDE_MAP.get(guideMode) : undefined;

  const handleExport = () => {
    const json = exportStateJson(state);
    setBackupText(json);
    setBackupMsg({ ok: true, text: 'Đã tạo bản sao lưu JSON. Hãy sao chép và cất giữ.' });
    try {
      void navigator.clipboard?.writeText(json);
    } catch {
      // Clipboard optional
    }
  };

  const handleImport = () => {
    const res = importStateJson(backupText, state);
    if (!res.ok) {
      setBackupMsg({ ok: false, text: res.error });
      return;
    }
    onImportState(res.state);
    setBackupMsg({ ok: true, text: 'Đã khôi phục dữ liệu thành công.' });
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-4 px-4 pt-5 pb-8">
      {/* Header & Overall Rating */}
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#E2E8F0]">
            MathReflex <span className="text-[#2DD4BF] tabular-nums">40</span>
          </h1>
          <p className="text-xs text-[#94A3B8]">
            Phòng tập phản xạ tính nhẩm & tư duy nhanh
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setShowStats((v) => !v);
              setShowBackup(false);
            }}
            className={`rounded-xl border px-3 py-2 text-xs font-medium active:bg-[#1A2642] ${
              showStats
                ? 'border-[#2DD4BF]/50 bg-[#2DD4BF]/15 text-[#2DD4BF]'
                : 'border-white/10 bg-[#131C31] text-[#CBD5E1]'
            }`}
          >
            Thống kê
          </button>
          <button
            type="button"
            onClick={() => {
              setShowBackup((v) => !v);
              setShowStats(false);
              setBackupMsg(null);
            }}
            className="rounded-xl border border-white/10 bg-[#131C31] px-3 py-2 text-xs font-medium text-[#CBD5E1] active:bg-[#1A2642]"
          >
            Sao lưu
          </button>
        </div>
      </header>

      <section className="rounded-2xl border border-white/5 bg-[#131C31] p-4 shadow-sm">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#94A3B8]">Rating tổng hợp</p>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span className="text-3xl font-bold text-[#E2E8F0] tabular-nums">
                {overall}
              </span>
              <span className="text-sm font-medium text-[#64748B] tabular-nums">
                / 40
              </span>
            </div>
          </div>
          <span className="rounded-lg bg-[#2DD4BF]/15 px-2.5 py-1 text-xs font-semibold text-[#2DD4BF]">
            {bandLabel(overall)}
          </span>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#0B1120]">
          <div
            className="h-full rounded-full bg-[#2DD4BF] transition-[width] duration-300"
            style={{ width: `${Math.min(100, (overall / 40) * 100)}%` }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] text-[#64748B] tabular-nums">
          <span>0</span>
          <span>10</span>
          <span>20</span>
          <span>30</span>
          <span>40</span>
        </div>
      </section>

      {/* Duration & Level Range Controls */}
      <section className="space-y-3 rounded-2xl border border-white/5 bg-[#131C31] p-3.5">
        <div>
          <p className="mb-2 text-xs font-medium text-[#94A3B8]">Thời lượng phiên</p>
          <div className="grid grid-cols-3 gap-2">
            {DURATION_OPTIONS.map((opt) => {
              const active = state.preferences.durationSec === opt.value;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => onChangeDuration(opt.value)}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold transition active:scale-[0.98] ${
                    active
                      ? 'bg-[#2DD4BF] text-[#0B1120]'
                      : 'bg-[#0B1120] text-[#CBD5E1]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-[#94A3B8]">Vùng độ khó</p>
          <div className="flex flex-wrap gap-1.5">
            {LEVEL_RANGES.map((range) => {
              const active = state.preferences.rangeId === range.id;
              return (
                <button
                  key={range.id}
                  type="button"
                  onClick={() => onChangeRange(range.id)}
                  className={`min-h-[38px] flex-1 rounded-xl px-2 text-xs font-semibold whitespace-nowrap tabular-nums transition active:scale-[0.98] ${
                    active
                      ? 'bg-[#FBBF24] text-[#0B1120]'
                      : 'bg-[#0B1120] text-[#CBD5E1]'
                  }`}
                >
                  {range.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Optional Compact Stats Panel */}
      {showStats && (
        <section className="animate-mr-pop rounded-2xl border border-white/10 bg-[#131C31] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#E2E8F0]">
              Tốc độ &amp; Độ chính xác theo mode
            </h2>
            <button
              type="button"
              onClick={() => setShowStats(false)}
              className="text-xs text-[#94A3B8]"
            >
              Đóng
            </button>
          </div>
          <p className="mt-1 text-[11px] text-[#94A3B8]">
            So với tốc độ mục tiêu để nhận biết dạng toán còn chậm hoặc dễ sai.
          </p>
          <div className="mt-3 space-y-2">
            {MODE_IDS.map((mode) => {
              const guide = MODE_GUIDE_MAP.get(mode)!;
              const stat = getModeSummaryStats(state, mode);
              const targetMs = TARGET_SPEED_MS_MAP.get(mode) ?? 4500;
              const isSlow = stat.avgResponseMs !== null && stat.avgResponseMs > targetMs * 1.15;
              const isWeakAcc = stat.accuracy !== null && stat.accuracy < 75;
              return (
                <div
                  key={mode}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#0B1120] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#E2E8F0]">{guide.title}</p>
                    <p className="text-[11px] text-[#64748B] tabular-nums">
                      {stat.sessions > 0
                        ? `${stat.sessions} phiên · ${stat.totalCount} câu`
                        : 'Chưa có dữ liệu'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 tabular-nums">
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                        stat.accuracy === null
                          ? 'text-[#64748B]'
                          : isWeakAcc
                            ? 'bg-[#FB7185]/15 text-[#FB7185]'
                            : 'bg-[#2DD4BF]/15 text-[#2DD4BF]'
                      }`}
                    >
                      {stat.accuracy === null ? '—' : `${stat.accuracy}%`}
                    </span>
                    <span
                      className={`min-w-[54px] text-right text-[11px] font-medium ${
                        stat.avgResponseMs === null
                          ? 'text-[#64748B]'
                          : isSlow
                            ? 'text-[#FBBF24]'
                            : 'text-[#CBD5E1]'
                      }`}
                    >
                      {stat.avgResponseMs === null
                        ? '—'
                        : `${(stat.avgResponseMs / 1000).toFixed(1)}s/c`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 6 Mode Cards */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {MODE_IDS.map((mode) => {
          const guide = MODE_GUIDE_MAP.get(mode)!;
          const level = state.ratings[mode];
          const best = state.bestScores[mode];
          const stat = getModeSummaryStats(state, mode);
          return (
            <article
              key={mode}
              className="flex flex-col justify-between rounded-2xl border border-white/5 bg-[#131C31] p-4 transition active:scale-[0.99]"
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectMode(mode)}
                  className="flex-1 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#0B1120] px-2 py-0.5 text-[11px] font-semibold text-[#2DD4BF] tabular-nums">
                      Lv.{level}/40
                    </span>
                    {best > 0 && (
                      <span className="text-[11px] text-[#FBBF24] tabular-nums">
                        Kỷ lục {best}
                      </span>
                    )}
                  </div>
                  <h2 className="mt-2 text-base font-bold text-[#E2E8F0]">
                    {guide.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                    {guide.shortDesc}
                  </p>
                  {stat.accuracy !== null && stat.avgResponseMs !== null && (
                    <p className="mt-1.5 text-[11px] font-medium text-[#CBD5E1] tabular-nums">
                      Đúng <span className="text-[#2DD4BF]">{stat.accuracy}%</span> ·{' '}
                      <span className="text-[#94A3B8]">
                        {stat.avgResponseMs}ms/câu
                      </span>
                    </p>
                  )}
                </button>

                <button
                  type="button"
                  aria-label={`Cách rèn đúng cho ${guide.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setGuideMode(mode);
                  }}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0B1120] text-sm font-bold text-[#94A3B8] active:bg-[#1A2642] active:text-[#2DD4BF]"
                >
                  ?
                </button>
              </div>

              <button
                type="button"
                onClick={() => onSelectMode(mode)}
                className="mt-3 min-h-[42px] w-full rounded-xl bg-[#0B1120] text-sm font-semibold text-[#2DD4BF] transition active:bg-[#2DD4BF] active:text-[#0B1120]"
              >
                Bắt đầu luyện
              </button>
            </article>
          );
        })}
      </section>

      {/* Optional JSON Backup / Restore Drawer */}
      {showBackup && (
        <section className="animate-mr-pop rounded-2xl border border-white/10 bg-[#131C31] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#E2E8F0]">
              Sao lưu / Khôi phục JSON
            </h2>
            <button
              type="button"
              onClick={() => setShowBackup(false)}
              className="text-xs text-[#94A3B8]"
            >
              Đóng
            </button>
          </div>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Lưu cục bộ <span className="font-mono text-[#CBD5E1]">schemaVersion: 1</span>. Hiện có {state.history.length}/20 phiên gần nhất.
          </p>
          <textarea
            value={backupText}
            onChange={(e) => setBackupText(e.target.value)}
            rows={4}
            placeholder="Dán JSON sao lưu tại đây hoặc bấm Xuất JSON..."
            className="mt-2.5 w-full rounded-xl border border-white/10 bg-[#0B1120] p-2.5 font-mono text-xs text-[#E2E8F0] focus:border-[#2DD4BF] focus:outline-none"
          />
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="min-h-[40px] rounded-xl bg-[#0B1120] text-xs font-semibold text-[#2DD4BF]"
            >
              Xuất JSON
            </button>
            <button
              type="button"
              onClick={handleImport}
              className="min-h-[40px] rounded-xl bg-[#2DD4BF] text-xs font-bold text-[#0B1120]"
            >
              Nhập JSON
            </button>
          </div>
          {backupMsg && (
            <p
              className={`mt-2 text-xs ${
                backupMsg.ok ? 'text-[#2DD4BF]' : 'text-[#FB7185]'
              }`}
            >
              {backupMsg.text}
            </p>
          )}
        </section>
      )}

      {activeGuide && (
        <GuideModal
          guide={activeGuide}
          variant="info"
          onClose={() => setGuideMode(null)}
        />
      )}
    </div>
  );
}
