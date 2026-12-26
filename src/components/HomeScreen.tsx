import { useMemo, useState } from 'react';
import { formatCalcudokuTime } from '../engine/calcudokuEngine';
import {
  ADAPTIVE_GUIDE,
  ALL_HUB_MODE_IDS,
  MODE_GUIDE_MAP,
  MODE_IDS,
  getSessionGuide,
} from '../engine/modeGuides';
import { formatSchulteTime } from '../engine/schulteEngine';
import {
  TARGET_SPEED_MS_MAP,
  getEloRankInfo,
  pickWeakestModes,
  ratingToElo,
} from '../engine/sessionEngine';
import {
  exportStateJson,
  getModeSummaryStats,
  getOverallRating,
  getOverallStats,
  importStateJson,
  type PersistedState,
} from '../engine/storage';
import { formatSumpleteTime } from '../engine/sumpleteEngine';
import {
  DURATION_OPTIONS,
  LEVEL_RANGES,
  type AmbientMode,
  type HubCategoryId,
  type InputMode,
  type LevelRange,
  type ModeId,
  type SessionModeId,
} from '../engine/types';
import { DEFAULT_AMBIENT_VOLUME } from '../utils/ambientAudio';
import { AmbientControl } from './AmbientControl';
import { GuideModal } from './GuideModal';
import { ModeIcon, getModeAccent } from './ModeIcon';
import { OnboardingModal } from './OnboardingModal';

const RANGE_DISPLAY_LABEL_MAP: ReadonlyMap<LevelRange['id'], string> = new Map([
  ['auto', 'Theo ELO'],
  ['0-10', 'Cơ bản'],
  ['11-20', 'Trung cấp'],
  ['21-30', 'Nâng cao'],
  ['31-40', 'HSG'],
]);

interface HubTab {
  id: HubCategoryId;
  label: string;
  modes: readonly ModeId[];
}

const HUB_TABS: readonly HubTab[] = [
  { id: 'all', label: 'Tất cả', modes: ALL_HUB_MODE_IDS },
  { id: 'reflex', label: 'Phản xạ', modes: ['arithmetic', 'fractions', 'raindrops'] },
  { id: 'visual', label: 'Giải mắt', modes: ['compare', 'estimation', 'balance', 'angles'] },
  {
    id: 'logic',
    label: 'Logic',
    modes: ['sequence', 'operators', 'game24', 'sumplete', 'mathler', 'calcudoku'],
  },
  { id: 'hsg', label: 'HSG & Tin', modes: ['algebra', 'numtheory', 'prime'] },
  { id: 'memory', label: 'Trí nhớ', modes: ['schulte', 'flash', 'nback'] },
];

const MINI_GAME_SET: ReadonlySet<ModeId> = new Set<ModeId>([
  'prime',
  'schulte',
  'flash',
  'game24',
  'sumplete',
  'mathler',
  'balance',
  'angles',
  'nback',
  'raindrops',
  'calcudoku',
]);

interface HomeScreenProps {
  state: PersistedState;
  onSelectMode: (mode: SessionModeId) => void;
  onChangeDuration: (durationSec: number | null) => void;
  onChangeRange: (rangeId: LevelRange['id']) => void;
  onChangeInputMode: (inputMode: InputMode) => void;
  onChangeAmbientMode: (mode: AmbientMode) => void;
  onChangeAmbientVolume: (volume: number) => void;
  onToggleSound: () => void;
  onToggleHaptics: () => void;
  onCompleteOnboarding: () => void;
  onImportState: (next: PersistedState) => void;
}

export function HomeScreen({
  state,
  onSelectMode,
  onChangeDuration,
  onChangeRange,
  onChangeInputMode,
  onChangeAmbientMode,
  onChangeAmbientVolume,
  onToggleSound,
  onToggleHaptics,
  onCompleteOnboarding,
  onImportState,
}: HomeScreenProps) {
  const [activeTab, setActiveTab] = useState<HubCategoryId>('all');
  const [guideMode, setGuideMode] = useState<SessionModeId | null>(null);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(
    () => state.onboardingSeen !== true
  );
  const [showStats, setShowStats] = useState(false);
  const [showBackup, setShowBackup] = useState(false);
  const [backupText, setBackupText] = useState('');
  const [backupMsg, setBackupMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const overall = getOverallRating(state.ratings);
  const currentElo = state.elo ?? ratingToElo(overall);
  const rankInfo = getEloRankInfo(currentElo);
  const inputMode: InputMode = state.preferences.inputMode ?? 'standard';
  const overallStats = useMemo(() => getOverallStats(state), [state]);
  const weakestModes = useMemo(
    () => pickWeakestModes(state.modeStats, state.ratings),
    [state.modeStats, state.ratings]
  );

  const visibleModes = useMemo(() => {
    const tab = HUB_TABS.find((t) => t.id === activeTab) ?? HUB_TABS[0];
    return tab.modes;
  }, [activeTab]);

  const activeGuide = guideMode ? getSessionGuide(guideMode) : undefined;

  // SVG circular progress ring math (tracks progress toward next rank tier)
  const ringSize = 84;
  const strokeW = 7;
  const radius = (ringSize - strokeW) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.max(0, Math.min(1, rankInfo.progress));
  const dashOffset = circumference * (1 - progress);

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

  const adaptiveSubtitle =
    weakestModes.length > 0
      ? `Ưu tiên: ${weakestModes.map((m) => getModeAccent(m).shortTitle).join(' · ')}`
      : `Trộn đều ${MODE_IDS.length} dạng toán theo ELO`;

  const bestSchulteTime = useMemo(() => {
    const times = state.schulteBestTimes;
    if (!times) return null;
    const entries: { size: string; ms: number }[] = [];
    for (const k of ['3', '4', '5'] as const) {
      const val = times[k];
      if (typeof val === 'number' && val > 0) entries.push({ size: k, ms: val });
    }
    if (entries.length === 0) return null;
    return entries[0];
  }, [state.schulteBestTimes]);

  const bestSumpleteTime = useMemo(() => {
    const times = state.sumpleteBestTimes;
    if (!times) return null;
    const entries: { size: string; ms: number }[] = [];
    for (const k of ['3', '4', '5'] as const) {
      const val = times[k];
      if (typeof val === 'number' && val > 0) entries.push({ size: k, ms: val });
    }
    if (entries.length === 0) return null;
    return entries[0];
  }, [state.sumpleteBestTimes]);

  const bestCalcudokuTime = useMemo(() => {
    const times = state.calcudokuBestTimes;
    if (!times) return null;
    for (const k of ['3', '4'] as const) {
      const val = times[k];
      if (typeof val === 'number' && val > 0) return { size: k, ms: val };
    }
    return null;
  }, [state.calcudokuBestTimes]);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-3.5 px-3 pt-4 pb-24 min-[400px]:px-4">
      {/* Header */}
      <header className="flex items-center justify-between gap-1.5 min-[400px]:gap-2">
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold tracking-tight text-[#F1F5F9] min-[400px]:text-xl">
            <span className="bg-gradient-to-r from-[#22D3EE] to-[#2DD4BF] bg-clip-text text-transparent">
              MathReflex
            </span>
          </h1>
          <p className="truncate text-[10px] text-[#94A3B8] min-[400px]:text-[11px]">
            Phản xạ toán nhanh · {ALL_HUB_MODE_IDS.length} chế độ
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1 min-[400px]:gap-1.5">
          <button
            type="button"
            onClick={() => setShowOnboarding(true)}
            aria-label="Hướng dẫn nhanh"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-[#11192C]/80 text-sm font-bold text-[#94A3B8] transition active:scale-95 active:text-[#2DD4BF] min-[400px]:h-9 min-[400px]:w-9"
          >
            ?
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={state.preferences.soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
            aria-pressed={state.preferences.soundEnabled}
            className={`flex h-8 w-8 items-center justify-center rounded-xl border text-sm transition active:scale-95 min-[400px]:h-9 min-[400px]:w-9 ${
              state.preferences.soundEnabled
                ? 'border-[#22D3EE]/40 bg-[#22D3EE]/12 text-[#22D3EE]'
                : 'border-white/10 bg-[#11192C]/80 text-[#64748B]'
            }`}
          >
            {state.preferences.soundEnabled ? (
              <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden="true">
                <path
                  d="M11 5L6 9H3V15H6L11 19V5Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path
                  d="M15.5 8.5C16.8 9.8 16.8 14.2 15.5 15.5M18.5 6C21.2 8.7 21.2 15.3 18.5 18"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden="true">
                <path
                  d="M11 5L6 9H3V15H6L11 19V5Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path d="M16 9L21 15M21 9L16 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            )}
          </button>

          <AmbientControl
            ambientMode={state.preferences.ambientMode ?? 'auto'}
            ambientVolume={state.preferences.ambientVolume ?? DEFAULT_AMBIENT_VOLUME}
            soundEnabled={state.preferences.soundEnabled}
            onChangeMode={onChangeAmbientMode}
            onChangeVolume={onChangeAmbientVolume}
          />

          <button
            type="button"
            onClick={onToggleHaptics}
            aria-label={state.preferences.hapticsEnabled ? 'Tắt rung' : 'Bật rung'}
            aria-pressed={state.preferences.hapticsEnabled}
            className={`flex h-8 w-8 items-center justify-center rounded-xl border text-sm transition active:scale-95 min-[400px]:h-9 min-[400px]:w-9 ${
              state.preferences.hapticsEnabled
                ? 'border-[#A78BFA]/40 bg-[#A78BFA]/12 text-[#A78BFA]'
                : 'border-white/10 bg-[#11192C]/80 text-[#64748B]'
            }`}
          >
            <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden="true">
              <rect x="8" y="4" width="8" height="16" rx="2" stroke="currentColor" strokeWidth="2" />
              {state.preferences.hapticsEnabled && (
                <>
                  <path d="M4.5 8.5L3 12L4.5 15.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  <path d="M19.5 8.5L21 12L19.5 15.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </>
              )}
            </svg>
          </button>

          <button
            type="button"
            aria-label="Thống kê"
            onClick={() => {
              setShowStats((v) => !v);
              setShowBackup(false);
            }}
            className={`flex h-8 items-center justify-center rounded-xl border px-2 text-[11px] font-semibold transition active:scale-95 min-[400px]:h-9 min-[400px]:px-2.5 min-[400px]:text-xs ${
              showStats
                ? 'border-[#2DD4BF]/50 bg-[#2DD4BF]/15 text-[#2DD4BF]'
                : 'border-white/10 bg-[#11192C]/80 text-[#CBD5E1]'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-4 w-4 min-[400px]:hidden"
              aria-hidden="true"
            >
              <path
                d="M5 19V11M12 19V5M19 19V14"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            </svg>
            <span className="hidden min-[400px]:inline">Thống kê</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowBackup((v) => !v);
              setShowStats(false);
              setBackupMsg(null);
            }}
            className={`h-8 rounded-xl border px-2 text-[11px] font-semibold transition active:scale-95 min-[400px]:h-9 min-[400px]:px-2.5 min-[400px]:text-xs ${
              showBackup
                ? 'border-[#FBBF24]/50 bg-[#FBBF24]/15 text-[#FBBF24]'
                : 'border-white/10 bg-[#11192C]/80 text-[#CBD5E1]'
            }`}
          >
            Lưu
          </button>
        </div>
      </header>

      {/* Hero Progress Ring Card */}
      <section data-tour="hero-elo" className="mr-glass relative overflow-hidden rounded-3xl p-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-10 h-32 w-32 rounded-full bg-[#22D3EE]/12 blur-2xl"
        />
        <div className="relative flex items-center gap-4">
          <div className="relative shrink-0" style={{ width: ringSize, height: ringSize }}>
            <svg width={ringSize} height={ringSize} className="-rotate-90">
              <defs>
                <linearGradient id="mr-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#22D3EE" />
                  <stop offset="55%" stopColor="#2DD4BF" />
                  <stop offset="100%" stopColor="#A78BFA" />
                </linearGradient>
              </defs>
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                stroke="rgba(148,163,184,0.16)"
                strokeWidth={strokeW}
              />
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                stroke="url(#mr-ring-grad)"
                strokeWidth={strokeW}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-500 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg leading-none font-extrabold text-[#F8FAFC] tabular-nums">
                {currentElo}
              </span>
              <span className="mt-0.5 text-[9px] font-bold tracking-wider text-[#2DD4BF]">
                ELO
              </span>
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-lg border border-[#2DD4BF]/30 bg-[#2DD4BF]/12 px-2 py-0.5 text-[11px] font-bold text-[#2DD4BF]">
                {rankInfo.title}
              </span>
              <span className="rounded-md bg-white/8 px-1.5 py-0.5 text-[10px] font-semibold text-[#CBD5E1]">
                {rankInfo.zone}
              </span>
            </div>

            {/* Progress bar to next rank tier */}
            <div className="mt-2">
              <div className="flex items-center justify-between text-[10px] text-[#94A3B8] tabular-nums">
                <span>
                  {rankInfo.nextElo !== null && rankInfo.nextTitle
                    ? `Tiếp: ${rankInfo.nextTitle}`
                    : 'Đỉnh cao phản xạ'}
                </span>
                <span>
                  {rankInfo.nextElo !== null
                    ? `${currentElo} / ${rankInfo.nextElo}`
                    : `${currentElo}+ ELO`}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] via-[#2DD4BF] to-[#A78BFA] transition-[width] duration-500 ease-out"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-[#080E1A]/70 px-3 py-1.5">
                <p className="text-[10px] text-[#94A3B8]">Chính xác TB</p>
                <p className="mt-0.5 text-sm font-bold text-[#E2E8F0] tabular-nums">
                  {overallStats.accuracy !== null ? `${overallStats.accuracy}%` : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-[#080E1A]/70 px-3 py-1.5">
                <p className="text-[10px] text-[#94A3B8]">Số phiên đã lưu</p>
                <p className="mt-0.5 text-sm font-bold text-[#E2E8F0] tabular-nums">
                  {overallStats.totalSessions}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Primary CTA: Adaptive Workout */}
      <div className="relative flex items-stretch gap-2">
        <button
          type="button"
          data-tour="adaptive-cta"
          onClick={() => onSelectMode('adaptive')}
          className="flex min-h-[60px] flex-1 items-center justify-between rounded-2xl border-b-4 border-[#0E7490] bg-gradient-to-r from-[#2DD4BF] via-[#22D3EE] to-[#38BDF8] px-4 py-3 text-left text-[#06202B] shadow-lg transition active:translate-y-0.5 active:border-b-2"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#06202B]/15">
              <ModeIcon mode="adaptive" className="h-5 w-5 [&_path]:stroke-[#06202B]" />
            </span>
            <div className="min-w-0">
              <p className="text-base leading-tight font-extrabold">
                Luyện Thích Ứng
              </p>
              <p className="mt-0.5 truncate text-[11px] font-semibold text-[#06202B]/80">
                {adaptiveSubtitle}
              </p>
            </div>
          </div>
          <span className="ml-2 shrink-0 text-xl font-black">→</span>
        </button>

        <button
          type="button"
          onClick={() => setGuideMode('adaptive')}
          aria-label={`Cách rèn đúng cho ${ADAPTIVE_GUIDE.title}`}
          className="mr-glass-soft flex w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-bold text-[#94A3B8] transition active:scale-95 active:text-[#2DD4BF]"
        >
          ?
        </button>
      </div>

      {/* Segmented Controls: Duration, Input Mode & Difficulty */}
      <section className="mr-glass-soft space-y-2.5 rounded-2xl p-3">
        <div className="flex items-center gap-2">
          <div
            data-tour="duration-picker"
            className="grid flex-1 grid-cols-3 gap-1 rounded-xl bg-[#080E1A]/80 p-1"
          >
            {DURATION_OPTIONS.map((opt) => {
              const active = state.preferences.durationSec === opt.value;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => onChangeDuration(opt.value)}
                  className={`min-h-[36px] rounded-lg text-xs font-bold transition ${
                    active
                      ? 'bg-[#2DD4BF] text-[#080E1A] shadow-sm'
                      : 'text-[#94A3B8] active:text-[#E2E8F0]'
                  }`}
                >
                  {opt.value === null ? 'Zen · ∞' : opt.label}
                </button>
              );
            })}
          </div>

          <div
            data-tour="input-mode"
            role="group"
            aria-label="Cách bấm"
            className="grid shrink-0 grid-cols-2 gap-1 rounded-xl bg-[#080E1A]/80 p-1"
          >
            {(
              [
                { id: 'standard', label: 'Thường' },
                { id: 'instant', label: 'Tức thì' },
              ] as const
            ).map((opt) => {
              const active = inputMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeInputMode(opt.id)}
                  className={`min-h-[36px] rounded-lg px-2.5 text-[11px] font-bold whitespace-nowrap transition ${
                    active
                      ? 'bg-[#A78BFA] text-[#080E1A] shadow-sm'
                      : 'text-[#94A3B8] active:text-[#E2E8F0]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-[#080E1A]/80 p-1">
          {LEVEL_RANGES.map((range) => {
            const active = state.preferences.rangeId === range.id;
            const label = RANGE_DISPLAY_LABEL_MAP.get(range.id) ?? range.label;
            return (
              <button
                key={range.id}
                type="button"
                onClick={() => onChangeRange(range.id)}
                className={`min-h-[34px] flex-1 rounded-lg px-2 text-[11px] font-bold whitespace-nowrap transition ${
                  active
                    ? 'bg-[#FBBF24] text-[#080E1A] shadow-sm'
                    : 'text-[#94A3B8] active:text-[#E2E8F0]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Collapsible Stats Panel */}
      {showStats && (
        <section className="mr-glass animate-mr-pop rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#E2E8F0]">
              Tốc độ &amp; Độ chính xác
            </h2>
            <button
              type="button"
              onClick={() => setShowStats(false)}
              className="text-xs font-medium text-[#94A3B8]"
            >
              Đóng
            </button>
          </div>
          <p className="mt-1 text-[11px] text-[#94A3B8]">
            Màu vàng: chậm hơn mục tiêu · màu đỏ: chính xác dưới 75%.
          </p>
          <div className="mt-3 space-y-2">
            {ALL_HUB_MODE_IDS.map((mode) => {
              const accent = getModeAccent(mode);
              const stat = getModeSummaryStats(state, mode);
              const targetMs = TARGET_SPEED_MS_MAP.get(mode) ?? 4500;
              const isSlow = stat.avgResponseMs !== null && stat.avgResponseMs > targetMs * 1.15;
              const isWeakAcc = stat.accuracy !== null && stat.accuracy < 75;
              return (
                <div
                  key={mode}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#080E1A]/75 px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: accent.softBg }}
                    >
                      <ModeIcon mode={mode} className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#E2E8F0]">
                        {accent.shortTitle}
                      </p>
                      <p className="text-[10px] text-[#64748B] tabular-nums">
                        {stat.sessions > 0
                          ? `${stat.sessions} phiên · ${stat.totalCount} câu`
                          : 'Chưa có dữ liệu'}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 tabular-nums">
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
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
                      className={`min-w-[52px] text-right text-[11px] font-semibold ${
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

      {/* Collapsible Backup Drawer */}
      {showBackup && (
        <section className="mr-glass animate-mr-pop rounded-2xl p-4">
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
            className="mt-2.5 w-full rounded-xl border border-white/10 bg-[#080E1A]/85 p-2.5 font-mono text-xs text-[#E2E8F0] focus:border-[#2DD4BF] focus:outline-none"
          />
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="min-h-[40px] rounded-xl bg-[#080E1A] text-xs font-semibold text-[#2DD4BF]"
            >
              Xuất JSON
            </button>
            <button
              type="button"
              onClick={handleImport}
              className="min-h-[40px] rounded-xl bg-[#2DD4BF] text-xs font-bold text-[#080E1A]"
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

      {/* Horizontal Hub Filter Tabs */}
      <nav
        data-tour="category-tabs"
        aria-label="Nhóm bài luyện"
        className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5"
      >
        {HUB_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-pressed={active}
              className={`min-h-[36px] shrink-0 rounded-full border px-3.5 text-xs font-bold whitespace-nowrap transition active:scale-95 ${
                active
                  ? 'border-[#2DD4BF]/60 bg-[#2DD4BF] text-[#06202B] shadow-sm'
                  : 'border-white/10 bg-[#11192C]/80 text-[#94A3B8] active:text-[#E2E8F0]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Mode Cards — 2-column mobile-first grid */}
      <section className="grid grid-cols-2 gap-2.5">
        {visibleModes.map((mode, modeIdx) => {
          const guide = MODE_GUIDE_MAP.get(mode)!;
          const accent = getModeAccent(mode);
          const level = state.ratings[mode];
          const best = state.bestScores[mode];
          const stat = getModeSummaryStats(state, mode);
          const isMiniGame = MINI_GAME_SET.has(mode);
          return (
            <article
              key={mode}
              className="mr-glass relative flex flex-col justify-between overflow-hidden rounded-2xl p-3 transition active:scale-[0.98]"
              style={{ borderColor: accent.border }}
            >
              {/* Top accent bar */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[3px]"
                style={{ backgroundColor: accent.hex }}
              />

              <div className="flex items-start justify-between gap-1.5 pt-0.5">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: accent.softBg }}
                >
                  <ModeIcon mode={mode} className="h-5 w-5" />
                </span>

                <div className="flex items-center gap-1">
                  {isMiniGame && (
                    <span
                      className="rounded-md px-1.5 py-0.5 text-[9px] font-extrabold uppercase"
                      style={{ backgroundColor: accent.softBg, color: accent.hex }}
                    >
                      Game
                    </span>
                  )}
                  <button
                    type="button"
                    data-tour={modeIdx === 0 ? 'mode-guide-btn' : undefined}
                    aria-label={`Cách rèn đúng cho ${guide.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setGuideMode(mode);
                    }}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#080E1A]/75 text-xs font-bold text-[#94A3B8] active:text-[#E2E8F0]"
                  >
                    ?
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectMode(mode)}
                className="mt-2.5 text-left"
              >
                <h2 className="text-sm leading-tight font-bold text-[#F1F5F9]">
                  {accent.shortTitle}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 tabular-nums">
                  <span
                    className="rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                    style={{ backgroundColor: accent.softBg, color: accent.hex }}
                  >
                    {ratingToElo(level)} ELO
                  </span>
                  {mode === 'schulte' && bestSchulteTime ? (
                    <span className="truncate text-[10px] font-semibold text-[#4ADE80]">
                      ⏱ {formatSchulteTime(bestSchulteTime.ms)}
                    </span>
                  ) : mode === 'sumplete' && bestSumpleteTime ? (
                    <span className="truncate text-[10px] font-semibold text-[#14B8A6]">
                      ⏱ {formatSumpleteTime(bestSumpleteTime.ms)}
                    </span>
                  ) : mode === 'calcudoku' && bestCalcudokuTime ? (
                    <span className="truncate text-[10px] font-semibold text-[#10B981]">
                      ⏱ {formatCalcudokuTime(bestCalcudokuTime.ms)}
                    </span>
                  ) : best > 0 ? (
                    <span className="truncate text-[10px] font-semibold text-[#FBBF24]">
                      ★ {best}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1.5 text-[10px] font-medium text-[#94A3B8] tabular-nums">
                  {stat.accuracy !== null && stat.avgResponseMs !== null
                    ? `${stat.accuracy}% · ${stat.avgResponseMs}ms`
                    : 'Chưa luyện'}
                </p>
              </button>
            </article>
          );
        })}
      </section>

      {activeGuide && (
        <GuideModal
          guide={activeGuide}
          variant="info"
          onClose={() => setGuideMode(null)}
        />
      )}

      {showOnboarding && (
        <OnboardingModal
          onComplete={() => {
            setShowOnboarding(false);
            if (state.onboardingSeen !== true) {
              onCompleteOnboarding();
            }
          }}
        />
      )}
    </div>
  );
}
