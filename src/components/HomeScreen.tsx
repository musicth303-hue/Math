import { useEffect, useMemo, useRef, useState } from 'react';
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
import { buildHybridRows, getModeArtworkMeta } from '../utils/homeLayout';
import { computeArtworkScrollOffset } from '../utils/tactileTouch';
import { AmbientControl } from './AmbientControl';
import { GuideModal } from './GuideModal';
import { ModeCardArtwork } from './ModeCardArtwork';
import { ModeIcon, ModeIconBadge, getModeAccent } from './ModeIcon';
import { OnboardingModal } from './OnboardingModal';
import { TactileCard } from './TactileCard';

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
  onOpenArena?: () => void;
  onOpenCodex?: () => void;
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
  onOpenArena,
  onOpenCodex,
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
  const homeRootRef = useRef<HTMLDivElement | null>(null);
  const [activeTab, setActiveTab] = useState<HubCategoryId>('all');
  const [guideMode, setGuideMode] = useState<SessionModeId | null>(null);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(
    () => state.onboardingSeen !== true
  );
  const [showStats, setShowStats] = useState(false);
  const [showBackup, setShowBackup] = useState(false);
  const [backupText, setBackupText] = useState('');
  const [backupMsg, setBackupMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const root = homeRootRef.current;
    if (!root || typeof window === 'undefined') return;

    const motionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let reducedMotion = motionQuery?.matches ?? false;
    let rafId: number | null = null;
    let disposed = false;

    const clearTransforms = () => {
      const nodes = root.querySelectorAll<HTMLElement>('[data-mr-card-art]');
      for (const el of nodes) {
        el.style.transform = '';
      }
    };

    const updateParallax = () => {
      rafId = null;
      if (disposed || document.hidden) return;
      if (reducedMotion) {
        clearTransforms();
        return;
      }
      const vh = window.innerHeight || 844;
      const nodes = root.querySelectorAll<HTMLElement>('[data-mr-card-art]');
      for (const el of nodes) {
        const rect = el.getBoundingClientRect();
        if (rect.bottom < -120 || rect.top > vh + 120) continue;
        const maxShift = el.dataset.mrCardArt === 'banner' ? 14 : 11;
        const offset = computeArtworkScrollOffset(rect.top + rect.height * 0.5, vh, maxShift);
        el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
      }
    };

    const schedule = () => {
      if (disposed || document.hidden || rafId !== null) return;
      rafId = window.requestAnimationFrame(updateParallax);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        schedule();
      }
    };

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      if (reducedMotion) {
        clearTransforms();
      } else {
        schedule();
      }
    };

    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('pagehide', handleVisibility);
    document.addEventListener('visibilitychange', handleVisibility);
    motionQuery?.addEventListener?.('change', handleMotionChange);

    return () => {
      disposed = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('pagehide', handleVisibility);
      document.removeEventListener('visibilitychange', handleVisibility);
      motionQuery?.removeEventListener?.('change', handleMotionChange);
    };
  }, [activeTab]);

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

  const hybridRows = useMemo(
    () => buildHybridRows(visibleModes, activeTab),
    [visibleModes, activeTab]
  );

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
    <div
      ref={homeRootRef}
      className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-3.5 px-3 pt-4 pb-24 min-[400px]:px-4"
    >
      {/* Header */}
      <header className="flex items-center justify-between gap-1.5 min-[400px]:gap-2">
        <div className="min-w-0">
          <h1 className="text-lg font-black tracking-tight italic uppercase text-[#F8FAFC] min-[400px]:text-xl">
            Math<span className="text-[#2DD4BF]">Reflex</span>
          </h1>
          <p className="truncate text-[10px] font-medium text-[#94A3B8] min-[400px]:text-[11px]">
            Phản xạ toán nhanh · {ALL_HUB_MODE_IDS.length} chế độ
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1 min-[400px]:gap-1.5">
          <button
            type="button"
            onClick={() => setShowOnboarding(true)}
            aria-label="Hướng dẫn nhanh"
            className="mr-surface-badge flex h-8 w-8 items-center justify-center rounded-xl text-sm font-bold text-[#CBD5E1] transition active:scale-95 active:text-[#2DD4BF] min-[400px]:h-9 min-[400px]:w-9"
          >
            ?
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={state.preferences.soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
            aria-pressed={state.preferences.soundEnabled}
            className={`mr-surface-badge flex h-8 w-8 items-center justify-center rounded-xl text-sm transition active:scale-95 min-[400px]:h-9 min-[400px]:w-9 ${
              state.preferences.soundEnabled
                ? '!border-[#22D3EE]/45 text-[#22D3EE]'
                : 'text-[#64748B]'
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
            className={`mr-surface-badge flex h-8 w-8 items-center justify-center rounded-xl text-sm transition active:scale-95 min-[400px]:h-9 min-[400px]:w-9 ${
              state.preferences.hapticsEnabled
                ? '!border-[#A78BFA]/45 text-[#A78BFA]'
                : 'text-[#64748B]'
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
            className={`mr-surface-badge flex h-8 items-center justify-center rounded-xl px-2 text-[11px] font-semibold transition active:scale-95 min-[400px]:h-9 min-[400px]:px-2.5 min-[400px]:text-xs ${
              showStats
                ? '!border-[#2DD4BF]/50 text-[#2DD4BF]'
                : 'text-[#CBD5E1]'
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
            className={`mr-surface-badge h-8 rounded-xl px-2 text-[11px] font-semibold transition active:scale-95 min-[400px]:h-9 min-[400px]:px-2.5 min-[400px]:text-xs ${
              showBackup
                ? '!border-[#FBBF24]/50 text-[#FBBF24]'
                : 'text-[#CBD5E1]'
            }`}
          >
            Lưu
          </button>
        </div>
      </header>

      {/* Hero Progress Ring Card — Raised 2.5D charcoal/navy slab */}
      <section
        data-tour="hero-elo"
        className="mr-surface-raised mr-bevel-highlight relative overflow-hidden rounded-[24px] p-4"
        style={{
          backgroundImage:
            'linear-gradient(128deg, rgba(22, 31, 48, 0.96) 0%, rgba(11, 17, 30, 0.96) 56%, rgba(45, 212, 191, 0.14) 100%)',
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-8 h-28 w-28 rounded-full bg-white/[0.06]"
        />
        <div className="relative flex items-center gap-4">
          <div className="mr-surface-well relative shrink-0 rounded-full p-1" style={{ width: ringSize + 8, height: ringSize + 8 }}>
            <svg width={ringSize} height={ringSize} className="-rotate-90">
              <defs>
                <linearGradient id="mr-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#F8FAFC" />
                  <stop offset="48%" stopColor="#2DD4BF" />
                  <stop offset="100%" stopColor="#22D3EE" />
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
              <span className="text-lg leading-none font-black text-[#F8FAFC] tabular-nums">
                {currentElo}
              </span>
              <span className="mt-0.5 text-[9px] font-bold tracking-widest text-[#2DD4BF]">
                ELO
              </span>
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-surface-badge rounded-lg !border-[#2DD4BF]/35 px-2 py-0.5 text-[11px] font-extrabold text-[#F8FAFC]">
                {rankInfo.title}
              </span>
              <span className="rounded-md bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-semibold text-[#CBD5E1]">
                {rankInfo.zone}
              </span>
            </div>

            {/* Progress bar to next rank tier */}
            <div className="mt-2">
              <div className="flex items-center justify-between text-[10px] text-[#94A3B8] tabular-nums">
                <span className="truncate">
                  {rankInfo.nextElo !== null && rankInfo.nextTitle
                    ? `Tiếp: ${rankInfo.nextTitle}`
                    : 'Đỉnh cao phản xạ'}
                </span>
                <span className="shrink-0 pl-2 font-semibold text-[#CBD5E1]">
                  {rankInfo.nextElo !== null
                    ? `${currentElo} / ${rankInfo.nextElo}`
                    : `${currentElo}+ ELO`}
                </span>
              </div>
              <div className="mr-surface-recessed mt-1 h-2 w-full overflow-hidden rounded-full p-[1px]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2DD4BF] via-[#22D3EE] to-[#F8FAFC] transition-[width] duration-500 ease-out"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <div className="mr-surface-well rounded-xl px-3 py-1.5">
                <p className="text-[10px] text-[#94A3B8]">Chính xác TB</p>
                <p className="mt-0.5 text-sm font-extrabold text-[#F8FAFC] tabular-nums">
                  {overallStats.accuracy !== null ? `${overallStats.accuracy}%` : '—'}
                </p>
              </div>
              <div className="mr-surface-well rounded-xl px-3 py-1.5">
                <p className="text-[10px] text-[#94A3B8]">Số phiên đã lưu</p>
                <p className="mt-0.5 text-sm font-extrabold text-[#F8FAFC] tabular-nums">
                  {overallStats.totalSessions}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Hero Banner CTA: Adaptive Workout (1-column wide, reference aesthetic + safe text zone) */}
      <div className="relative flex items-stretch gap-2">
        <TactileCard
          as="button"
          type="button"
          data-tour="adaptive-cta"
          spotColor="rgba(45, 212, 191, 0.30)"
          onClick={() => onSelectMode('adaptive')}
          className="mr-surface-raised mr-bevel-highlight relative min-h-[108px] flex-1 overflow-hidden rounded-[22px] p-4 text-left"
          style={{
            backgroundImage:
              'linear-gradient(124deg, rgba(15, 22, 37, 0.90) 0%, rgba(11, 18, 32, 0.84) 50%, rgba(45, 212, 191, 0.32) 100%)',
            borderColor: 'rgba(45, 212, 191, 0.48)',
          }}
        >
          {/* Left accent bar */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-[3.5px] bg-[#2DD4BF]"
          />

          {/* Safe text & badge zone — leaves clear gap before tilted 2.5D artwork */}
          <div className="relative z-10 flex h-full flex-col justify-between pr-[108px] min-[400px]:pr-[124px]">
            <div className="flex items-center gap-2">
              <ModeIconBadge mode="adaptive" size="md" />
              <span className="mr-surface-badge rounded-full !border-[#2DD4BF]/40 px-2 py-0.5 text-[9px] font-black tracking-wider uppercase text-[#2DD4BF]">
                Đề xuất
              </span>
            </div>

            <div className="mt-3">
              <p className="text-[19px] leading-none font-black tracking-tight italic uppercase text-[#F8FAFC] min-[400px]:text-[21px]">
                LUYỆN THÍCH ỨNG
              </p>
              <p className="mt-1.5 truncate text-[11px] font-medium text-[#CBD5E1]">
                {adaptiveSubtitle}
              </p>
              <span className="mr-surface-cta mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-black tracking-wide uppercase">
                Bắt đầu <span>→</span>
              </span>
            </div>
          </div>

          <span
            data-mr-card-art="banner"
            aria-hidden="true"
            className="mr-card-art-parallax pointer-events-none absolute -right-4 -bottom-4 h-[112px] w-[112px] min-[400px]:h-[128px] min-[400px]:w-[128px]"
          >
            <ModeCardArtwork mode="adaptive" variant="banner" className="h-full w-full" />
          </span>
        </TactileCard>

        <button
          type="button"
          onClick={() => setGuideMode('adaptive')}
          aria-label={`Cách rèn đúng cho ${ADAPTIVE_GUIDE.title}`}
          className="mr-surface-badge flex w-11 shrink-0 items-center justify-center rounded-[18px] text-sm font-bold text-[#CBD5E1] transition active:scale-95 active:text-[#2DD4BF]"
        >
          ?
        </button>
      </div>

      {/* Local Party Arena Entry (kept separate from 19 solo modes) */}
      {onOpenArena && (
        <button
          type="button"
          onClick={onOpenArena}
          className="mr-surface-raised-sm flex w-full items-center justify-between gap-3 rounded-[18px] !border-[#E69F00]/40 px-3.5 py-2.5 text-left transition active:scale-[0.99]"
          style={{
            backgroundImage:
              'linear-gradient(115deg, rgba(15, 22, 37, 0.94) 0%, rgba(230, 159, 0, 0.14) 100%)',
          }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-black text-[#000000]"
              style={{
                background: 'linear-gradient(135deg, #E69F00 0%, #D55E00 100%)',
              }}
            >
              VS
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-sm font-black tracking-tight text-[#F8FAFC]">
                  Đấu Trường 1 Máy
                </p>
                <span className="rounded-md bg-[#E69F00]/20 px-1.5 py-0.5 text-[9px] font-black uppercase text-[#E69F00]">
                  2–4P
                </span>
              </div>
              <p className="truncate text-[10px] font-medium text-[#CBD5E1]">
                Chơi chung offline · 2P-A · 3P-B · 4P · 2 Đội
              </p>
            </div>
          </div>
          <span className="shrink-0 text-sm font-black text-[#E69F00]" aria-hidden="true">
            →
          </span>
        </button>
      )}

      {/* The Codex & Axiom Shop Entry (kept separate from 19 solo modes) */}
      {onOpenCodex && (
        <button
          type="button"
          onClick={onOpenCodex}
          className="mr-surface-raised-sm flex w-full items-center justify-between gap-3 rounded-[18px] !border-[#E8BC7A]/40 px-3.5 py-2.5 text-left transition active:scale-[0.99]"
          style={{
            backgroundImage:
              'linear-gradient(115deg, rgba(14, 17, 23, 0.96) 0%, rgba(232, 188, 122, 0.14) 100%)',
          }}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-black text-[#0B0D11]"
              style={{
                background: 'linear-gradient(135deg, #E8BC7A 0%, #D8BF8E 100%)',
              }}
            >
              ✦
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-sm font-black tracking-tight text-[#ECEAE4]">
                  The Codex &amp; Shop
                </p>
                <span className="rounded-md bg-[#E8BC7A]/20 px-1.5 py-0.5 text-[9px] font-black uppercase text-[#E8BC7A]">
                  v10
                </span>
              </div>
              <p className="truncate text-[10px] font-medium text-[#B5B9C4]">
                56 thẻ 7 lĩnh vực · Axiom Shop · Ghép bộ 4 mảnh
              </p>
            </div>
          </div>
          <span className="shrink-0 text-sm font-black text-[#E8BC7A]" aria-hidden="true">
            →
          </span>
        </button>
      )}

      {/* Segmented Controls: Recessed tracks inside raised tray */}
      <section className="mr-surface-raised-sm space-y-2.5 rounded-[20px] p-3">
        <div className="flex items-center gap-2">
          <div
            data-tour="duration-picker"
            className="mr-surface-recessed grid flex-1 grid-cols-3 gap-1 rounded-xl p-1"
          >
            {DURATION_OPTIONS.map((opt) => {
              const active = state.preferences.durationSec === opt.value;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => onChangeDuration(opt.value)}
                  className={`min-h-[36px] rounded-lg text-xs font-extrabold transition ${
                    active
                      ? 'bg-[#F8FAFC] text-[#060B14] shadow-[0_2px_6px_rgba(0,0,0,0.45)]'
                      : 'text-[#94A3B8] active:text-[#F8FAFC]'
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
            className="mr-surface-recessed grid shrink-0 grid-cols-2 gap-1 rounded-xl p-1"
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
                  className={`min-h-[36px] rounded-lg px-2.5 text-[11px] font-extrabold whitespace-nowrap transition ${
                    active
                      ? 'bg-[#2DD4BF] text-[#060B14] shadow-[0_2px_6px_rgba(0,0,0,0.45)]'
                      : 'text-[#94A3B8] active:text-[#F8FAFC]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="no-scrollbar mr-surface-recessed flex gap-1 overflow-x-auto rounded-xl p-1">
          {LEVEL_RANGES.map((range) => {
            const active = state.preferences.rangeId === range.id;
            const label = RANGE_DISPLAY_LABEL_MAP.get(range.id) ?? range.label;
            return (
              <button
                key={range.id}
                type="button"
                onClick={() => onChangeRange(range.id)}
                className={`min-h-[34px] flex-1 rounded-lg px-2 text-[11px] font-extrabold whitespace-nowrap transition ${
                  active
                    ? 'bg-[#FBBF24] text-[#060B14] shadow-[0_2px_6px_rgba(0,0,0,0.45)]'
                    : 'text-[#94A3B8] active:text-[#F8FAFC]'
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

      {/* Horizontal Hub Filter Tabs — sunken recessed track */}
      <nav
        data-tour="category-tabs"
        aria-label="Nhóm bài luyện"
        className="no-scrollbar mr-surface-recessed flex gap-1 overflow-x-auto rounded-full p-1"
      >
        {HUB_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-pressed={active}
              className={`min-h-[34px] shrink-0 rounded-full px-3.5 text-xs font-extrabold whitespace-nowrap transition active:scale-95 ${
                active
                  ? 'bg-[#F8FAFC] text-[#060B14] shadow-[0_2px_6px_rgba(0,0,0,0.45)]'
                  : 'text-[#94A3B8] active:text-[#F8FAFC]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Hybrid Mode Cards — balanced 1-column banners + 2-column raised tiles */}
      <section className="flex flex-col gap-2.5">
        {hybridRows.map((row, rowIdx) => {
          const renderBestChip = (mode: ModeId, best: number) => {
            if (mode === 'schulte' && bestSchulteTime) {
              return (
                <span className="truncate text-[10px] font-bold text-[#4ADE80]">
                  ⏱ {formatSchulteTime(bestSchulteTime.ms)}
                </span>
              );
            }
            if (mode === 'sumplete' && bestSumpleteTime) {
              return (
                <span className="truncate text-[10px] font-bold text-[#14B8A6]">
                  ⏱ {formatSumpleteTime(bestSumpleteTime.ms)}
                </span>
              );
            }
            if (mode === 'calcudoku' && bestCalcudokuTime) {
              return (
                <span className="truncate text-[10px] font-bold text-[#10B981]">
                  ⏱ {formatCalcudokuTime(bestCalcudokuTime.ms)}
                </span>
              );
            }
            if (best > 0) {
              return (
                <span className="truncate text-[10px] font-bold text-[#FBBF24]">
                  ★ {best}
                </span>
              );
            }
            return null;
          };

          if (row.kind === 'banner') {
            const mode = row.mode;
            const guide = MODE_GUIDE_MAP.get(mode)!;
            const accent = getModeAccent(mode);
            const art = getModeArtworkMeta(mode);
            const level = state.ratings[mode];
            const best = state.bestScores[mode];
            const stat = getModeSummaryStats(state, mode);
            const isMiniGame = MINI_GAME_SET.has(mode);
            const isFirstCard = rowIdx === 0;

            return (
              <TactileCard
                key={`banner-${mode}`}
                spotColor={art.edgeGlowRgba}
                className="mr-surface-raised mr-bevel-highlight relative min-h-[120px] overflow-hidden rounded-[22px] p-4"
                style={{
                  borderColor: accent.border,
                  backgroundImage: `linear-gradient(124deg, rgba(14, 21, 35, 0.90) 0%, rgba(10, 16, 28, 0.82) 50%, ${art.tintRgba} 100%)`,
                }}
              >
                {/* Left accent edge stripe */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-[3.5px]"
                  style={{ backgroundColor: accent.hex }}
                />

                {/* Guide button anchored cleanly in top-right corner */}
                <button
                  type="button"
                  data-tour={isFirstCard ? 'mode-guide-btn' : undefined}
                  aria-label={`Cách rèn đúng cho ${guide.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setGuideMode(mode);
                  }}
                  className="mr-surface-badge absolute top-3 right-3 z-20 flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold text-[#CBD5E1] transition active:scale-95 active:text-[#F8FAFC]"
                >
                  ?
                </button>

                {/* Safe text & badge zone — clears the right-edge 2.5D artwork by >= 16px */}
                <button
                  type="button"
                  onClick={() => onSelectMode(mode)}
                  className="relative z-10 flex w-full flex-col justify-between pr-[106px] text-left min-[400px]:pr-[122px]"
                >
                  <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                    <ModeIconBadge mode={mode} size="md" className="mr-0.5" />
                    <span
                      className="mr-surface-badge rounded-md px-1.5 py-0.5 text-[10px] font-extrabold"
                      style={{ borderColor: accent.border, color: accent.hex }}
                    >
                      {ratingToElo(level)} ELO
                    </span>
                    {isMiniGame && (
                      <span
                        className="rounded-md px-1.5 py-0.5 text-[9px] font-black tracking-wider uppercase"
                        style={{ backgroundColor: accent.softBg, color: accent.hex }}
                      >
                        Game
                      </span>
                    )}
                    {renderBestChip(mode, best)}
                  </div>

                  <div className="mt-3">
                    <h2
                      className="text-[19px] leading-none font-black tracking-tight italic uppercase text-[#F8FAFC] min-[400px]:text-[21px]"
                      style={{ textShadow: '0 1px 8px rgba(4, 8, 16, 0.85)' }}
                    >
                      {art.displayTitle}
                    </h2>
                    <p className="mt-1.5 truncate text-[11px] font-medium text-[#CBD5E1] tabular-nums">
                      {stat.accuracy !== null && stat.avgResponseMs !== null
                        ? `${stat.accuracy}% · ${stat.avgResponseMs}ms · ${stat.sessions} phiên`
                        : guide.shortDesc}
                    </p>
                  </div>
                </button>

                <span
                  data-mr-card-art="banner"
                  aria-hidden="true"
                  className="mr-card-art-parallax pointer-events-none absolute -right-4 -bottom-4 h-[112px] w-[112px] min-[400px]:h-[128px] min-[400px]:w-[128px]"
                >
                  <ModeCardArtwork mode={mode} variant="banner" className="h-full w-full" />
                </span>
              </TactileCard>
            );
          }

          return (
            <div key={`pair-${row.modes[0]}-${row.modes[1]}`} className="grid grid-cols-2 gap-2.5">
              {row.modes.map((mode, pairIdx) => {
                const guide = MODE_GUIDE_MAP.get(mode)!;
                const accent = getModeAccent(mode);
                const art = getModeArtworkMeta(mode);
                const level = state.ratings[mode];
                const best = state.bestScores[mode];
                const stat = getModeSummaryStats(state, mode);
                const isMiniGame = MINI_GAME_SET.has(mode);
                const isFirstCard = rowIdx === 0 && pairIdx === 0;

                return (
                  <TactileCard
                    key={mode}
                    spotColor={art.edgeGlowRgba}
                    className="mr-surface-raised mr-bevel-highlight relative flex min-h-[150px] flex-col justify-between overflow-hidden rounded-[20px] p-3 min-[400px]:min-h-[158px]"
                    style={{
                      borderColor: accent.border,
                      backgroundImage: `linear-gradient(132deg, rgba(15, 22, 37, 0.90) 0%, rgba(11, 17, 29, 0.80) 46%, ${art.tintRgba} 100%)`,
                    }}
                  >
                    {/* Top accent bar */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[3px]"
                      style={{ backgroundColor: accent.hex }}
                    />

                    {/* Bold tilted 2.5D artwork spanning lower-right half with gentle scroll parallax */}
                    <span
                      data-mr-card-art="tile"
                      aria-hidden="true"
                      className="mr-card-art-parallax pointer-events-none absolute -right-3 -bottom-3 z-[1] h-[106px] w-[106px] min-[400px]:-right-4 min-[400px]:-bottom-4 min-[400px]:h-[118px] min-[400px]:w-[118px]"
                    >
                      <ModeCardArtwork mode={mode} variant="tile" className="h-full w-full" />
                    </span>

                    {/* Soft left-anchored directional scrim preserves crisp text & badge contrast */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-[5]"
                      style={{
                        background:
                          'linear-gradient(108deg, rgba(8, 13, 24, 0.86) 0%, rgba(8, 13, 24, 0.64) 44%, rgba(8, 13, 24, 0.14) 74%, rgba(8, 13, 24, 0) 100%)',
                      }}
                    />

                    <div className="relative z-20 flex items-start justify-between gap-1.5 pt-0.5">
                      <ModeIconBadge mode={mode} size="md" />

                      <div className="flex items-center gap-1">
                        {isMiniGame && (
                          <span
                            className="rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase"
                            style={{ backgroundColor: accent.softBg, color: accent.hex }}
                          >
                            Game
                          </span>
                        )}
                        <button
                          type="button"
                          data-tour={isFirstCard ? 'mode-guide-btn' : undefined}
                          aria-label={`Cách rèn đúng cho ${guide.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setGuideMode(mode);
                          }}
                          className="mr-surface-badge flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-[#CBD5E1] active:text-[#F8FAFC]"
                        >
                          ?
                        </button>
                      </div>
                    </div>

                    {/* Text & ELO zone layered above directional scrim for razor-sharp readability */}
                    <button
                      type="button"
                      onClick={() => onSelectMode(mode)}
                      className="relative z-10 mt-3 flex w-full flex-1 flex-col justify-end pr-3 text-left min-[400px]:pr-4"
                    >
                      <h2
                        className="text-[13.5px] leading-[1.12] font-black tracking-tight italic uppercase text-[#F8FAFC] min-[400px]:text-[14.5px]"
                        style={{ textShadow: '0 1px 8px rgba(4, 8, 16, 0.94)' }}
                      >
                        {art.displayTitle}
                      </h2>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1 tabular-nums">
                        <span
                          className="rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold"
                          style={{
                            borderColor: accent.border,
                            color: accent.hex,
                            backgroundColor: 'rgba(9, 14, 26, 0.84)',
                          }}
                        >
                          {ratingToElo(level)} ELO
                        </span>
                        {renderBestChip(mode, best)}
                      </div>
                      <p
                        className="mt-1.5 truncate text-[10px] font-semibold text-[#CBD5E1] tabular-nums"
                        style={{ textShadow: '0 1px 6px rgba(4, 8, 16, 0.9)' }}
                      >
                        {stat.accuracy !== null && stat.avgResponseMs !== null
                          ? `${stat.accuracy}% · ${stat.avgResponseMs}ms`
                          : 'Chưa luyện'}
                      </p>
                    </button>
                  </TactileCard>
                );
              })}
            </div>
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
