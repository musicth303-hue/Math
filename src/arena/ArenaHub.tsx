import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ARENA_DEVICE_TIP,
  ARENA_LAYOUT_SPECS,
  ARENA_SCORING_RULES,
  DEFAULT_ARENA_HANDICAPS,
  HANDICAP_DEFINITIONS,
  OKABE_ITO_PLAYERS,
  getActiveHandicapLabels,
  getActivePlayersForLayout,
  getDefaultLayoutForCount,
  getLayoutsForCount,
  type ArenaHandicapId,
  type ArenaHandicaps,
  type ArenaLayoutId,
  type ArenaScoringProfile,
  type PlayerCountMode,
  type PlayerId,
} from './arenaTypes';
import {
  armBuzzerRound,
  createBuzzerState,
  createDefaultBuzzerConfig,
  expireBuzzerAnswer,
  getBuzzWindowDeadlineMs,
  getEffectiveAnswerWindowMs,
  getEffectiveScoring,
  handlePointerCancel,
  handlePointerCancelAll,
  handlePointerDown,
  handlePointerUp,
  isPlayerHandicapped,
  isPlayerLockedOut,
  openBuzzerRound,
  resolveTie,
  submitBuzzerAnswer,
  tickBuzzer,
  type BuzzerState,
} from './buzzerEngine';
import { getArenaGameById, getGamesForLayout } from './gameRegistry';
import { ArenaLayout, DisambiguatedText, PlayerTokenBadge } from './ArenaLayout';

interface ArenaHubProps {
  readonly onExit: () => void;
}

const SAMPLE_PROMPTS: readonly { readonly prompt: string; readonly answer: string }[] = [
  { prompt: '68 + 9 = ?', answer: '77' },
  { prompt: '96 − 19 = ?', answer: '77' },
  { prompt: '6 × 9 = ?', answer: '54' },
  { prompt: '69 mod 7 = ?', answer: '6' },
  { prompt: '9 × 8 − 6 = ?', answer: '66' },
];

const COUNT_OPTIONS: readonly { readonly id: PlayerCountMode; readonly label: string }[] = [
  { id: 2, label: '2P' },
  { id: 3, label: '3P' },
  { id: 4, label: '4P' },
  { id: 'pass-and-play', label: '2 Đội' },
];

const SCORING_OPTIONS: readonly {
  readonly id: Exclude<ArenaScoringProfile, 'custom'>;
  readonly label: string;
  readonly ruleText: string;
}[] = [
  { id: 'mcq', label: 'MCQ', ruleText: '+10 / −5' },
  { id: 'compare3', label: 'So sánh 3', ruleText: '+10 / −6' },
  { id: 'mod', label: 'Mod', ruleText: '+10 / −5' },
];

export function ArenaHub({ onExit }: ArenaHubProps) {
  const [countMode, setCountMode] = useState<PlayerCountMode>(2);
  const [layoutId, setLayoutId] = useState<ArenaLayoutId>('2p-a');
  const [scoringProfile, setScoringProfile] =
    useState<Exclude<ArenaScoringProfile, 'custom'>>('mcq');
  const [handicaps, setHandicaps] = useState<ArenaHandicaps>({ ...DEFAULT_ARENA_HANDICAPS });
  const [handicappedPlayers, setHandicappedPlayers] = useState<readonly PlayerId[]>([]);
  const [inSandbox, setInSandbox] = useState(false);
  const [activeGameId, setActiveGameId] = useState<string | null>(null);

  const activePlayers = useMemo(() => getActivePlayersForLayout(layoutId), [layoutId]);
  const layoutSpec = ARENA_LAYOUT_SPECS[layoutId];
  const layoutOptions = useMemo(() => getLayoutsForCount(countMode), [countMode]);
  const catalogGames = useMemo(() => getGamesForLayout(layoutId), [layoutId]);
  const activeHandicapLabels = useMemo(() => getActiveHandicapLabels(handicaps), [handicaps]);
  const activeGame = useMemo(
    () => (activeGameId ? getArenaGameById(activeGameId) : undefined),
    [activeGameId]
  );

  const handleSelectCount = (next: PlayerCountMode) => {
    setCountMode(next);
    const nextLayout = getDefaultLayoutForCount(next);
    setLayoutId(nextLayout);
    const allowed = new Set(getActivePlayersForLayout(nextLayout));
    setHandicappedPlayers((prev) => prev.filter((id) => allowed.has(id)));
  };

  const handleToggleHandicap = (id: ArenaHandicapId) => {
    setHandicaps((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleToggleHandicappedPlayer = (id: PlayerId) => {
    setHandicappedPlayers((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  if (activeGame?.renderComponent) {
    const GameComponent = activeGame.renderComponent;
    return (
      <GameComponent
        layoutId={layoutId}
        players={activePlayers}
        handicaps={handicaps}
        handicappedPlayers={handicappedPlayers}
        scoring={activeGame.scoringRule}
        onExit={() => setActiveGameId(null)}
      />
    );
  }

  if (inSandbox) {
    return (
      <ArenaSandboxStage
        layoutId={layoutId}
        scoringProfile={scoringProfile}
        handicaps={handicaps}
        handicappedPlayers={handicappedPlayers}
        onBack={() => setInSandbox(false)}
      />
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-3.5 px-3 pt-4 pb-24 min-[400px]:px-4">
      {/* Header */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onExit}
            aria-label="Quay lại Trang chủ"
            className="mr-surface-badge flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-black text-[#E2E8F0] transition active:scale-95"
          >
            ←
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-black tracking-tight italic uppercase text-[#F8FAFC]">
              Đấu Trường <span className="text-[#E69F00]">1 Máy</span>
            </h1>
            <p className="truncate text-[10px] font-medium text-[#94A3B8]">
              Local Party Arena · offline v9a
            </p>
          </div>
        </div>
        <span className="mr-surface-badge shrink-0 rounded-full !border-[#E69F00]/45 px-2.5 py-1 text-[10px] font-black tracking-wider uppercase text-[#E69F00]">
          Beta
        </span>
      </header>

      {/* 1-line device tip */}
      <p className="mr-surface-recessed rounded-xl px-3 py-2 text-center text-[11px] font-semibold text-[#CBD5E1]">
        {ARENA_DEVICE_TIP}
      </p>

      {/* Player count & geometric layout selector */}
      <section className="mr-surface-raised space-y-3 rounded-[22px] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-extrabold tracking-wider uppercase text-[#CBD5E1]">
            Sĩ số &amp; Khung bàn đấu
          </h2>
          <span className="text-[11px] font-black text-[#2DD4BF]">{layoutSpec.shortLabel}</span>
        </div>

        <div className="mr-surface-recessed grid grid-cols-4 gap-1 rounded-xl p-1">
          {COUNT_OPTIONS.map((opt) => {
            const active = countMode === opt.id;
            return (
              <button
                key={String(opt.id)}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectCount(opt.id)}
                className={`min-h-[38px] rounded-lg text-xs font-black transition ${
                  active
                    ? 'bg-[#F8FAFC] text-[#060B14] shadow-[0_2px_6px_rgba(0,0,0,0.45)]'
                    : 'text-[#94A3B8] active:text-[#F8FAFC]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {layoutOptions.length > 1 && (
          <div className="grid grid-cols-2 gap-2">
            {layoutOptions.map((optId) => {
              const spec = ARENA_LAYOUT_SPECS[optId];
              const active = layoutId === optId;
              return (
                <button
                  key={optId}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLayoutId(optId)}
                  className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                    active
                      ? 'border-[#2DD4BF]/60 bg-[#2DD4BF]/15 text-[#F8FAFC]'
                      : 'border-white/10 bg-[#080E1A]/60 text-[#94A3B8]'
                  }`}
                >
                  <p className="font-black">{spec.shortLabel}</p>
                  <p className="mt-0.5 text-[10px] font-medium opacity-85">
                    {optId === '4p-b' ? '4 góc buzzer' : '2×2 chọn đáp án'}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        <p className="text-[11px] leading-snug text-[#94A3B8]">{layoutSpec.description}</p>

        {/* Okabe-Ito dual-encoded token bar */}
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {activePlayers.map((pid) => (
            <PlayerTokenBadge
              key={pid}
              playerId={pid}
              handicapped={
                activeHandicapLabels.length > 0 && handicappedPlayers.includes(pid)
              }
            />
          ))}
        </div>
      </section>

      {/* Primary Sandbox CTA */}
      <button
        type="button"
        onClick={() => setInSandbox(true)}
        className="mr-surface-cta flex min-h-[54px] w-full items-center justify-between rounded-[20px] px-4 py-3 text-left"
      >
        <div>
          <p className="text-sm font-black tracking-tight uppercase">
            Thử sàn đấu &amp; Buzzer {layoutSpec.shortLabel}
          </p>
          <p className="text-[11px] font-semibold opacity-75">
            Chạm đồng thời ≤ 5 ms · Lockout · Rebound · gạch chân 6̲/9̲
          </p>
        </div>
        <span className="text-lg font-black" aria-hidden="true">
          →
        </span>
      </button>

      {/* Negative EV Scoring Selector */}
      <section className="mr-surface-raised-sm space-y-2.5 rounded-[20px] p-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-extrabold tracking-wider uppercase text-[#CBD5E1]">
            Luật điểm Negative EV
          </h2>
          <span className="text-[11px] font-bold text-[#FB7185]">Chống bấm bừa</span>
        </div>
        <div className="mr-surface-recessed grid grid-cols-3 gap-1 rounded-xl p-1">
          {SCORING_OPTIONS.map((opt) => {
            const active = scoringProfile === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => setScoringProfile(opt.id)}
                className={`flex min-h-[44px] flex-col items-center justify-center rounded-lg px-2 py-1 text-center transition ${
                  active
                    ? 'bg-[#E69F00] text-[#000000] shadow-[0_2px_6px_rgba(0,0,0,0.45)]'
                    : 'text-[#94A3B8]'
                }`}
              >
                <span className="text-[11px] font-black">{opt.label}</span>
                <span className="text-[10px] font-bold tabular-nums opacity-85">
                  {opt.ruleText}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Game placeholder catalog (driven by gameRegistry.ts) */}
      <section className="mr-surface-raised-sm space-y-2.5 rounded-[20px] p-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-extrabold tracking-wider uppercase text-[#CBD5E1]">
            Chế độ tương thích ({catalogGames.length})
          </h2>
          <span className="text-[10px] font-semibold text-[#2DD4BF]">Registry v9b-1</span>
        </div>
        <div className="grid grid-cols-1 gap-2">
          {catalogGames.map((game) => {
            const playable = game.status === 'ready' && Boolean(game.renderComponent);
            if (playable) {
              return (
                <button
                  key={game.id}
                  type="button"
                  onClick={() => setActiveGameId(game.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#2DD4BF]/35 bg-[#0C1829] px-3 py-2.5 text-left transition active:scale-[0.98]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: game.accentHex }}
                        aria-hidden="true"
                      />
                      <p className="truncate text-sm font-extrabold text-[#F8FAFC]">{game.title}</p>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-[#94A3B8]">{game.tagline}</p>
                  </div>
                  <span
                    className="shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-black text-[#060B14]"
                    style={{ backgroundColor: '#2DD4BF' }}
                  >
                    Chơi →
                  </span>
                </button>
              );
            }
            return (
              <div
                key={game.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#080E1A]/75 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: game.accentHex }}
                      aria-hidden="true"
                    />
                    <p className="truncate text-sm font-extrabold text-[#F8FAFC]">{game.title}</p>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[#94A3B8]">{game.tagline}</p>
                </div>
                <span className="shrink-0 rounded-lg border border-white/10 bg-white/[0.05] px-2 py-1 text-[10px] font-bold text-[#CBD5E1]">
                  Sắp có
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5 Transparent Handicap Switches */}
      <section className="mr-surface-raised-sm space-y-3 rounded-[20px] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-extrabold tracking-wider uppercase text-[#CBD5E1]">
            5 Công tắc Handicap minh bạch
          </h2>
          <span className="text-[10px] font-semibold text-[#2DD4BF]">
            Không cân bằng ngầm
          </span>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-[#94A3B8]">
            Áp dụng chấp cho phe:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {activePlayers.map((pid) => {
              const token = OKABE_ITO_PLAYERS[pid];
              const selected = handicappedPlayers.includes(pid);
              return (
                <button
                  key={pid}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleToggleHandicappedPlayer(pid)}
                  className="min-h-[34px] rounded-full px-3 text-xs font-black transition active:scale-95"
                  style={
                    selected
                      ? { backgroundColor: token.bgHex, color: token.textHex }
                      : {
                          backgroundColor: 'rgba(15, 23, 42, 0.8)',
                          color: '#94A3B8',
                          border: '1px solid rgba(255,255,255,0.12)',
                        }
                  }
                >
                  {token.symbol} {token.label} {selected ? '✓' : ''}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          {HANDICAP_DEFINITIONS.map((def) => {
            const on = handicaps[def.id];
            return (
              <button
                key={def.id}
                type="button"
                role="switch"
                aria-checked={on}
                onClick={() => handleToggleHandicap(def.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition ${
                  on
                    ? 'border-[#2DD4BF]/50 bg-[#2DD4BF]/12 text-[#F8FAFC]'
                    : 'border-white/10 bg-[#080E1A]/60 text-[#CBD5E1]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold">{def.label}</p>
                  <p className="text-[10px] text-[#94A3B8]">{def.description}</p>
                </div>
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition ${
                    on ? 'justify-end bg-[#2DD4BF]' : 'justify-start bg-white/15'
                  }`}
                >
                  <span className="h-5 w-5 rounded-full bg-[#F8FAFC] shadow" />
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

interface ArenaSandboxStageProps {
  readonly layoutId: ArenaLayoutId;
  readonly scoringProfile: Exclude<ArenaScoringProfile, 'custom'>;
  readonly handicaps: ArenaHandicaps;
  readonly handicappedPlayers: readonly PlayerId[];
  readonly onBack: () => void;
}

function ArenaSandboxStage({
  layoutId,
  scoringProfile,
  handicaps,
  handicappedPlayers,
  onBack,
}: ArenaSandboxStageProps) {
  const players = useMemo(() => getActivePlayersForLayout(layoutId), [layoutId]);
  const layoutSpec = ARENA_LAYOUT_SPECS[layoutId];
  const config = useMemo(
    () =>
      createDefaultBuzzerConfig(players, {
        scoringRule: ARENA_SCORING_RULES[scoringProfile],
        handicaps,
        handicappedPlayers,
      }),
    [players, scoringProfile, handicaps, handicappedPlayers]
  );

  const [roundIdx, setRoundIdx] = useState(0);
  const [buzzer, setBuzzer] = useState<BuzzerState>(() =>
    openBuzzerRound(createBuzzerState(config), performance.now(), config)
  );
  const [clockNow, setClockNow] = useState(() => performance.now());
  const [handoffActive, setHandoffActive] = useState(layoutId === 'pass-and-play');
  const [handoffTeam, setHandoffTeam] = useState<PlayerId>('p1');

  const buzzerRef = useRef(buzzer);
  buzzerRef.current = buzzer;
  const configRef = useRef(config);
  configRef.current = config;

  const sample = SAMPLE_PROMPTS[roundIdx % SAMPLE_PROMPTS.length];

  // Clear all active pointers cleanly on visibility loss or page hide
  useEffect(() => {
    const cancelAll = () => {
      setBuzzer((prev) => handlePointerCancelAll(prev));
    };
    const onVis = () => {
      if (document.hidden) cancelAll();
    };
    window.addEventListener('pagehide', cancelAll);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', cancelAll);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Deterministic timers for armed→open, <=5ms tie resolution, and 3.5–5s answer expiration
  useEffect(() => {
    if (layoutId === 'pass-and-play') return;

    const now = performance.now();
    if (buzzer.phase === 'armed') {
      const wait = Math.max(0, buzzer.openAtMs - now);
      const t = window.setTimeout(() => {
        const ts = performance.now();
        setClockNow(ts);
        setBuzzer((prev) => tickBuzzer(prev, ts, configRef.current));
      }, wait);
      return () => window.clearTimeout(t);
    }

    if (buzzer.phase === 'open' && buzzer.pendingBuzzes.length > 0) {
      const deadline = getBuzzWindowDeadlineMs(buzzer, config);
      if (deadline !== null) {
        const wait = Math.max(0, deadline - now);
        const t = window.setTimeout(() => {
          const ts = performance.now();
          setClockNow(ts);
          setBuzzer((prev) => tickBuzzer(prev, ts, configRef.current));
        }, wait);
        return () => window.clearTimeout(t);
      }
    }

    if (buzzer.phase === 'answering' && buzzer.answerDeadlineMs !== null) {
      const wait = Math.max(0, buzzer.answerDeadlineMs - now);
      const timeoutId = window.setTimeout(() => {
        const ts = performance.now();
        setClockNow(ts);
        setBuzzer((prev) => expireBuzzerAnswer(prev, ts, configRef.current));
      }, wait);
      const uiTick = window.setInterval(() => {
        setClockNow(performance.now());
      }, 100);
      return () => {
        window.clearTimeout(timeoutId);
        window.clearInterval(uiTick);
      };
    }

    return undefined;
  }, [buzzer, config, layoutId]);

  const startArmedRound = useCallback(() => {
    const now = performance.now();
    setClockNow(now);
    setRoundIdx((i) => i + 1);
    setBuzzer((prev) => armBuzzerRound(prev, now + 1100, players));
  }, [players]);

  const handleZonePointerDown = useCallback(
    (playerId: PlayerId, e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      const ts = Number.isFinite(e.timeStamp) && e.timeStamp > 0 ? e.timeStamp : performance.now();
      setClockNow(ts);
      setBuzzer((prev) =>
        handlePointerDown(
          prev,
          {
            playerId,
            pointerId: e.pointerId,
            timeStamp: ts,
            insideButton: true,
          },
          configRef.current
        ).state
      );
    },
    []
  );

  const handleZonePointerRelease = useCallback((pointerId: number, cancelled: boolean) => {
    setBuzzer((prev) =>
      cancelled ? handlePointerCancel(prev, pointerId) : handlePointerUp(prev, pointerId)
    );
  }, []);

  const handlePassTurnComplete = (isCorrect: boolean) => {
    const delta = isCorrect
      ? getEffectiveScoring(config, handoffTeam).correct
      : getEffectiveScoring(config, handoffTeam).wrong;
    setBuzzer((prev) => ({
      ...prev,
      scores: {
        ...prev.scores,
        [handoffTeam]: prev.scores[handoffTeam] + delta,
      },
      lastEventLabel: `${handoffTeam.toUpperCase()} ${isCorrect ? `+${delta}` : delta}`,
    }));
    setRoundIdx((i) => i + 1);
    setHandoffTeam((prev) => (prev === 'p1' ? 'p2' : 'p1'));
    setHandoffActive(true);
  };

  const renderPrompt = ({ compact }: { rotated: boolean; compact: boolean }) => (
    <div className="flex flex-col items-center justify-center">
      <p
        className={`font-black tracking-tight text-[#F8FAFC] ${
          compact ? 'text-lg leading-tight' : 'text-2xl leading-tight'
        }`}
      >
        <DisambiguatedText text={sample.prompt} enabled={layoutSpec.underline69} />
      </p>
      <p className="mt-0.5 text-[10px] font-semibold text-[#94A3B8]">
        {buzzer.phase === 'resolved'
          ? `Đáp án: ${sample.answer}`
          : buzzer.lastEventLabel ?? 'Chạm buzzer để giành quyền'}
      </p>
    </div>
  );

  const renderCenterControls = () => (
    <div className="flex flex-wrap items-center justify-center gap-1.5">
      <button
        type="button"
        onClick={onBack}
        className="mr-surface-badge rounded-lg px-2.5 py-1 text-[11px] font-extrabold text-[#E2E8F0] active:scale-95"
      >
        ← Sảnh
      </button>
      {layoutId !== 'pass-and-play' && buzzer.phase === 'tie' ? (
        <>
          <button
            type="button"
            onClick={() =>
              setBuzzer((prev) => resolveTie(prev, 'reopen_tied', performance.now(), config))
            }
            className="rounded-lg bg-[#E69F00] px-2.5 py-1 text-[11px] font-black text-[#000000]"
          >
            Bấm lại nhóm hòa
          </button>
          <button
            type="button"
            onClick={() =>
              setBuzzer((prev) => resolveTie(prev, 'reopen_all', performance.now(), config))
            }
            className="mr-surface-badge rounded-lg px-2.5 py-1 text-[11px] font-bold text-[#E2E8F0]"
          >
            Mở lại tất cả
          </button>
        </>
      ) : layoutId !== 'pass-and-play' ? (
        <button
          type="button"
          onClick={startArmedRound}
          className="rounded-lg bg-[#2DD4BF] px-2.5 py-1 text-[11px] font-black text-[#060B14] active:scale-95"
        >
          Câu mới (chờ 1.1s)
        </button>
      ) : (
        <div className="flex items-center gap-1.5">
          <PlayerTokenBadge playerId="p1" score={buzzer.scores.p1} compact />
          <PlayerTokenBadge playerId="p2" score={buzzer.scores.p2} compact />
        </div>
      )}
    </div>
  );

  const renderPlayerZone = (
    playerId: PlayerId,
    { compact }: { rotated: boolean; compact: boolean }
  ) => {
    const token = OKABE_ITO_PLAYERS[playerId];
    const score = buzzer.scores[playerId];
    const scoring = getEffectiveScoring(config, playerId);
    const isHandicapped =
      activeHandicapCount(handicaps) > 0 && isPlayerHandicapped(config, playerId);
    const lockedOut = isPlayerLockedOut(buzzer, playerId, clockNow);
    const reboundBlocked = buzzer.reboundBlocked.includes(playerId);
    const isHolder = buzzer.phase === 'answering' && buzzer.holder === playerId;
    const isTied = buzzer.phase === 'tie' && buzzer.tiedPlayers.includes(playerId);
    const answerLeftSec =
      isHolder && buzzer.answerDeadlineMs !== null
        ? Math.max(0, (buzzer.answerDeadlineMs - clockNow) / 1000).toFixed(1)
        : null;

    if (layoutId === 'pass-and-play') {
      return (
        <div className="flex flex-1 flex-col justify-between gap-3 rounded-[24px] border border-white/10 bg-[#0C1424]/85 p-4">
          <div className="flex items-center justify-between">
            <PlayerTokenBadge playerId={playerId} score={score} handicapped={isHandicapped} />
            <span className="text-[11px] font-bold text-[#94A3B8]">
              Đáp án: <DisambiguatedText text={sample.answer} enabled />
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handlePassTurnComplete(true)}
              className="min-h-[64px] rounded-2xl bg-[#009E73] text-base font-black text-[#000000] active:scale-[0.98]"
            >
              Đúng (+{scoring.correct})
            </button>
            <button
              type="button"
              onClick={() => handlePassTurnComplete(false)}
              className="min-h-[64px] rounded-2xl bg-[#D55E00] text-base font-black text-[#000000] active:scale-[0.98]"
            >
              Sai ({scoring.wrong})
            </button>
          </div>
        </div>
      );
    }

    if (isHolder) {
      return (
        <div
          className="flex h-full min-h-[112px] w-full flex-col justify-between rounded-[22px] p-3"
          style={{ backgroundColor: token.bgHex, color: token.textHex }}
        >
          <div className="flex items-center justify-between gap-2 text-xs font-black">
            <span>
              {token.symbol} {token.label} GIÀNH QUYỀN
            </span>
            <span className="tabular-nums">
              {answerLeftSec}s / {(getEffectiveAnswerWindowMs(config, playerId) / 1000).toFixed(1)}s
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                setBuzzer((prev) =>
                  submitBuzzerAnswer(prev, playerId, true, performance.now(), config)
                )
              }
              className="min-h-[50px] rounded-xl bg-[#080E1A]/90 text-xs font-black text-[#4ADE80] active:scale-[0.98]"
            >
              Đúng +{scoring.correct}
            </button>
            <button
              type="button"
              onClick={() =>
                setBuzzer((prev) =>
                  submitBuzzerAnswer(prev, playerId, false, performance.now(), config)
                )
              }
              className="min-h-[50px] rounded-xl bg-[#080E1A]/90 text-xs font-black text-[#FB7185] active:scale-[0.98]"
            >
              Sai {scoring.wrong}
            </button>
          </div>
        </div>
      );
    }

    const statusText = lockedOut
      ? 'BỊ KHÓA (chạm sớm)'
      : reboundBlocked
        ? 'KHÓA CÂU NÀY'
        : isTied
          ? 'CHẠM ĐỒNG THỜI!'
          : buzzer.phase === 'armed'
            ? 'CHỜ MỞ ĐỀ…'
            : buzzer.phase === 'resolved'
              ? buzzer.winner === playerId
                ? `THẮNG +${scoring.correct}`
                : 'XONG CÂU'
              : 'CHẠM BUZZER';

    return (
      <button
        type="button"
        data-arena-player-btn={playerId}
        onPointerDown={(e) => handleZonePointerDown(playerId, e)}
        onPointerUp={(e) => handleZonePointerRelease(e.pointerId, false)}
        onPointerCancel={(e) => handleZonePointerRelease(e.pointerId, true)}
        onPointerLeave={(e) => handleZonePointerRelease(e.pointerId, true)}
        className={`flex h-full min-h-[108px] w-full select-none flex-col items-center justify-center gap-1 rounded-[22px] border-2 px-3 py-2 text-center transition active:scale-[0.98] ${
          lockedOut || reboundBlocked ? 'opacity-55' : 'opacity-100'
        }`}
        style={{
          backgroundColor: token.bgHex,
          color: token.textHex,
          borderColor:
            isTied
              ? '#F8FAFC'
              : token.textHex === '#FFFFFF'
                ? 'rgba(255,255,255,0.28)'
                : 'rgba(0,0,0,0.2)',
          touchAction: 'manipulation',
        }}
      >
        <div className="flex items-center gap-1.5 font-black tabular-nums">
          <span className={compact ? 'text-base' : 'text-xl'} aria-hidden="true">
            {token.symbol}
          </span>
          <span className={compact ? 'text-sm' : 'text-lg'}>{token.label}</span>
          <span
            className="rounded-md px-1.5 py-0.5 text-xs font-black"
            style={{
              backgroundColor:
                token.textHex === '#FFFFFF' ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.14)',
            }}
          >
            {score > 0 ? `+${score}` : score}
          </span>
        </div>
        <span className={`font-black tracking-wide uppercase ${compact ? 'text-[11px]' : 'text-sm'}`}>
          {statusText}
        </span>
        <span className="text-[10px] font-bold opacity-80 tabular-nums">
          +{scoring.correct} / {scoring.wrong}
          {isHandicapped ? ' · chấp' : ''}
        </span>
      </button>
    );
  };

  return (
    <ArenaLayout
      layoutId={layoutId}
      renderPlayerZone={renderPlayerZone}
      renderPrompt={renderPrompt}
      renderCenterControls={renderCenterControls}
      handoffActive={handoffActive}
      handoffTeam={handoffTeam}
      onRevealHandoff={() => setHandoffActive(false)}
    />
  );
}

function activeHandicapCount(handicaps: ArenaHandicaps): number {
  let n = 0;
  for (const def of HANDICAP_DEFINITIONS) {
    if (handicaps[def.id]) n += 1;
  }
  return n;
}
