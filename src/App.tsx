import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { HomeScreen } from './components/HomeScreen';
import { MathBackdrop } from './components/MathBackdrop';
import { MODE_ACCENT_MAP } from './components/ModeIcon';
import { PlayScreen } from './components/PlayScreen';
import { SummaryScreen } from './components/SummaryScreen';
import type { CalcudokuSize } from './engine/calcudokuEngine';
import type { SchulteSize } from './engine/schulteEngine';
import {
  ratingToElo,
  type QuestionAttempt,
  type SessionSummary,
} from './engine/sessionEngine';
import {
  dismissGuide,
  getOverallRating,
  loadState,
  recordAdaptiveSession,
  recordCalcudokuBestTime,
  recordSchulteBestTime,
  recordSession,
  recordSumpleteBestTime,
  saveState,
  type PersistedState,
} from './engine/storage';
import type { SumpleteSize } from './engine/sumpleteEngine';
import type { AmbientMode, InputMode, LevelRange, ModeId, SessionModeId } from './engine/types';
import { useServiceWorkerUpdate } from './swUpdate';
import {
  DEFAULT_AMBIENT_VOLUME,
  ambientAudio,
  getAmbientCategoryForMode,
} from './utils/ambientAudio';

// Lazy-load heavy mini-game screens to keep initial Android bundle fast
const PrimePlayScreen = lazy(() =>
  import('./components/PrimePlayScreen').then((m) => ({ default: m.PrimePlayScreen }))
);
const SchultePlayScreen = lazy(() =>
  import('./components/SchultePlayScreen').then((m) => ({ default: m.SchultePlayScreen }))
);
const FlashPlayScreen = lazy(() =>
  import('./components/FlashPlayScreen').then((m) => ({ default: m.FlashPlayScreen }))
);
const Game24PlayScreen = lazy(() =>
  import('./components/Game24PlayScreen').then((m) => ({ default: m.Game24PlayScreen }))
);
const SumpletePlayScreen = lazy(() =>
  import('./components/SumpletePlayScreen').then((m) => ({ default: m.SumpletePlayScreen }))
);
const MathlerPlayScreen = lazy(() =>
  import('./components/MathlerPlayScreen').then((m) => ({ default: m.MathlerPlayScreen }))
);
const BalancePlayScreen = lazy(() =>
  import('./components/BalancePlayScreen').then((m) => ({ default: m.BalancePlayScreen }))
);
const AnglesPlayScreen = lazy(() =>
  import('./components/AnglesPlayScreen').then((m) => ({ default: m.AnglesPlayScreen }))
);
const NBackPlayScreen = lazy(() =>
  import('./components/NBackPlayScreen').then((m) => ({ default: m.NBackPlayScreen }))
);
const RaindropsPlayScreen = lazy(() =>
  import('./components/RaindropsPlayScreen').then((m) => ({ default: m.RaindropsPlayScreen }))
);
const CalcudokuPlayScreen = lazy(() =>
  import('./components/CalcudokuPlayScreen').then((m) => ({ default: m.CalcudokuPlayScreen }))
);
const ArenaHub = lazy(() =>
  import('./arena/ArenaHub').then((m) => ({ default: m.ArenaHub }))
);
const CodexHub = lazy(() =>
  import('./codex/CodexHub').then((m) => ({ default: m.CodexHub }))
);

function GameLoadingFallback() {
  return (
    <div
      role="status"
      aria-label="Đang tải chế độ"
      className="mx-auto flex min-h-dvh w-full max-w-lg flex-col items-center justify-center gap-3 px-4"
    >
      <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-[#2DD4BF]/25 border-t-[#2DD4BF]" />
      <p className="text-xs font-semibold text-[#94A3B8]">Đang tải màn chơi...</p>
    </div>
  );
}

type Screen =
  | { name: 'home' }
  | { name: 'arena' }
  | { name: 'codex' }
  | { name: 'play'; mode: SessionModeId; sessionKey: number }
  | { name: 'summary'; summary: SessionSummary; isNewRecord: boolean };

export function App() {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const stateRef = useRef(state);
  stateRef.current = state;

  const { hasUpdate, applyUpdate } = useServiceWorkerUpdate();

  const dismissedSet = useMemo(
    () => new Set<ModeId>(state.dismissedGuides),
    [state.dismissedGuides]
  );

  const commitState = useCallback((updater: (prev: PersistedState) => PersistedState) => {
    setState((prev) => {
      const next = updater(prev);
      stateRef.current = next;
      saveState(next);
      return next;
    });
  }, []);

  const handleApplyUpdate = useCallback(() => {
    applyUpdate(() => {
      saveState(stateRef.current);
    });
  }, [applyUpdate]);

  const handleSelectMode = useCallback((mode: SessionModeId) => {
    setScreen({ name: 'play', mode, sessionKey: Date.now() });
  }, []);

  const handleChangeDuration = useCallback(
    (durationSec: number | null) => {
      commitState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, durationSec },
      }));
    },
    [commitState]
  );

  const handleChangeRange = useCallback(
    (rangeId: LevelRange['id']) => {
      commitState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, rangeId },
      }));
    },
    [commitState]
  );

  const handleChangeInputMode = useCallback(
    (inputMode: InputMode) => {
      commitState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, inputMode },
      }));
    },
    [commitState]
  );

  const handleChangeAmbientMode = useCallback(
    (ambientMode: AmbientMode) => {
      if (ambientMode !== 'off') {
        ambientAudio.unlock();
      }
      commitState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, ambientMode },
      }));
    },
    [commitState]
  );

  const handleChangeAmbientVolume = useCallback(
    (ambientVolume: number) => {
      const clamped = Number.isFinite(ambientVolume)
        ? Math.max(0, Math.min(1, ambientVolume))
        : DEFAULT_AMBIENT_VOLUME;
      commitState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, ambientVolume: clamped },
      }));
    },
    [commitState]
  );

  const handleToggleSound = useCallback(() => {
    commitState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, soundEnabled: !prev.preferences.soundEnabled },
    }));
  }, [commitState]);

  const handleToggleHaptics = useCallback(() => {
    commitState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, hapticsEnabled: !prev.preferences.hapticsEnabled },
    }));
  }, [commitState]);

  // Respect Android/iOS autoplay policy: keep listening across gesture types until AudioContext runs
  useEffect(() => {
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'touchend', 'click', 'keydown'];
    let removed = false;
    const removeListeners = () => {
      if (removed) return;
      removed = true;
      for (const evt of events) {
        window.removeEventListener(evt, handleFirstGesture);
      }
    };
    const handleFirstGesture = () => {
      const running = ambientAudio.unlock();
      if (running || (stateRef.current.preferences.ambientMode ?? 'auto') === 'off') {
        removeListeners();
      }
    };
    const handlePageHide = (e: PageTransitionEvent) => {
      if (e.persisted) {
        ambientAudio.stop();
      } else {
        ambientAudio.dispose();
      }
    };
    for (const evt of events) {
      window.addEventListener(evt, handleFirstGesture, { passive: true });
    }
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      removeListeners();
      window.removeEventListener('pagehide', handlePageHide);
      ambientAudio.stop();
    };
  }, []);

  // Keep adaptive ambient engine synchronized with app screen, category, and user prefs
  const activePlayMode = screen.name === 'play' ? screen.mode : null;
  const ambientModePref: AmbientMode = state.preferences.ambientMode ?? 'auto';
  const ambientVolumePref = state.preferences.ambientVolume ?? DEFAULT_AMBIENT_VOLUME;
  const inputModePref: InputMode = state.preferences.inputMode ?? 'standard';
  const soundEnabledPref = state.preferences.soundEnabled;
  const durationSecPref = state.preferences.durationSec;

  useEffect(() => {
    const category =
      screen.name === 'play'
        ? getAmbientCategoryForMode(activePlayMode, inputModePref, durationSecPref)
        : 'all';
    const isZen =
      screen.name === 'play'
        ? activePlayMode === 'raindrops'
          ? false
          : durationSecPref === null
        : false;

    ambientAudio.updateContext({
      pref: ambientModePref,
      volume: ambientVolumePref,
      soundEnabled: soundEnabledPref,
      screen: screen.name === 'arena' || screen.name === 'codex' ? 'home' : screen.name,
      category,
      isZen,
      ...(screen.name !== 'play' ? { paused: false, combo: 0, remainingSec: null } : {}),
    });
  }, [
    screen.name,
    activePlayMode,
    ambientModePref,
    ambientVolumePref,
    inputModePref,
    soundEnabledPref,
    durationSecPref,
  ]);

  const handleDismissGuide = useCallback(
    (mode: ModeId) => {
      commitState((prev) => dismissGuide(prev, mode));
    },
    [commitState]
  );

  const handleFinishSession = useCallback(
    (summary: SessionSummary, attempts: QuestionAttempt[]) => {
      const prevBest =
        summary.mode === 'adaptive'
          ? (stateRef.current.adaptiveBestScore ?? 0)
          : (stateRef.current.bestScores[summary.mode] ?? 0);
      const isNewRecord = summary.totalCount > 0 && summary.totalScore > prevBest;

      if (summary.totalCount > 0) {
        if (summary.mode === 'adaptive') {
          const perMode: Partial<
            Record<ModeId, { totalCount: number; correctCount: number; totalResponseMs: number }>
          > = {};
          for (const a of attempts) {
            const m = a.question.mode;
            const entry = perMode[m] ?? { totalCount: 0, correctCount: 0, totalResponseMs: 0 };
            entry.totalCount += 1;
            if (a.correct) entry.correctCount += 1;
            entry.totalResponseMs += a.responseMs;
            perMode[m] = entry;
          }
          commitState((prev) =>
            recordAdaptiveSession(prev, {
              score: summary.totalScore,
              perMode,
              ratingDelta: summary.ratingDelta,
              eloAfter: summary.eloAfter,
            })
          );
        } else {
          const modeId = summary.mode;
          commitState((prev) =>
            recordSession(
              prev,
              {
                id: `${modeId}-${Date.now()}`,
                mode: modeId,
                playedAt: Date.now(),
                durationSec: summary.durationSec,
                score: summary.totalScore,
                accuracy: summary.accuracy,
                avgResponseMs: summary.avgResponseMs,
                totalCount: summary.totalCount,
                correctCount: summary.correctCount,
                ratingBefore: summary.ratingBefore,
                ratingAfter: summary.ratingAfter,
              },
              summary.eloAfter
            )
          );
        }
      }
      setScreen({ name: 'summary', summary, isNewRecord });
    },
    [commitState]
  );

  const handleRecordSchulteTime = useCallback(
    (size: SchulteSize, elapsedMs: number) => {
      commitState((prev) => recordSchulteBestTime(prev, size, elapsedMs));
    },
    [commitState]
  );

  const handleRecordSumpleteTime = useCallback(
    (size: SumpleteSize, elapsedMs: number) => {
      commitState((prev) => recordSumpleteBestTime(prev, size, elapsedMs));
    },
    [commitState]
  );

  const handleRecordCalcudokuTime = useCallback(
    (size: CalcudokuSize, elapsedMs: number) => {
      commitState((prev) => recordCalcudokuBestTime(prev, size, elapsedMs));
    },
    [commitState]
  );

  const handleCompleteOnboarding = useCallback(() => {
    commitState((prev) => ({
      ...prev,
      onboardingSeen: true,
    }));
  }, [commitState]);

  const handleImportState = useCallback((next: PersistedState) => {
    stateRef.current = next;
    saveState(next);
    setState(next);
  }, []);

  const updateBanner = hasUpdate ? (
    <div
      role="status"
      className="fixed inset-x-0 bottom-3 z-50 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-2xl border border-[#2DD4BF]/50 bg-[#11192C]/95 px-4 py-2.5 shadow-xl backdrop-blur"
    >
      <span className="text-xs font-medium text-[#E2E8F0]">Có bản mới</span>
      <button
        type="button"
        onClick={handleApplyUpdate}
        className="rounded-xl bg-[#2DD4BF] px-3 py-1.5 text-xs font-bold text-[#080E1A] active:scale-[0.97]"
      >
        Cập nhật
      </button>
    </div>
  ) : null;

  const backdropAccent =
    screen.name === 'play'
      ? MODE_ACCENT_MAP.get(screen.mode)?.hex
      : screen.name === 'summary'
        ? MODE_ACCENT_MAP.get(screen.summary.mode)?.hex
        : screen.name === 'arena'
          ? '#E69F00'
          : '#2DD4BF';

  const renderShell = (node: ReactNode) => (
    <>
      <MathBackdrop
        screen={screen.name === 'arena' || screen.name === 'codex' ? 'home' : screen.name}
        accentRgb={backdropAccent}
      />
      {node}
      {updateBanner}
    </>
  );

  if (screen.name === 'arena') {
    return renderShell(
      <Suspense fallback={<GameLoadingFallback />}>
        <ArenaHub onExit={() => setScreen({ name: 'home' })} />
      </Suspense>
    );
  }

  if (screen.name === 'codex') {
    return (
      <>
        <Suspense fallback={<GameLoadingFallback />}>
          <CodexHub onExit={() => setScreen({ name: 'home' })} />
        </Suspense>
        {updateBanner}
      </>
    );
  }

  if (screen.name === 'play') {
    const overallRating = getOverallRating(state.ratings);
    const ratingBefore =
      screen.mode === 'adaptive' ? overallRating : state.ratings[screen.mode];
    const eloBefore = state.elo ?? ratingToElo(overallRating);

    const wrapLazy = (node: ReactNode) =>
      renderShell(<Suspense fallback={<GameLoadingFallback />}>{node}</Suspense>);

    if (screen.mode === 'prime') {
      return wrapLazy(
        <PrimePlayScreen
          key={screen.sessionKey}
          ratingBefore={ratingBefore}
          eloBefore={eloBefore}
          durationSec={state.preferences.durationSec}
          rangeId={state.preferences.rangeId}
          soundEnabled={state.preferences.soundEnabled}
          hapticsEnabled={state.preferences.hapticsEnabled}
          showFirstTimeIntro={!dismissedSet.has('prime')}
          onDismissGuide={handleDismissGuide}
          onFinish={handleFinishSession}
          onExit={() => setScreen({ name: 'home' })}
        />
      );
    }
    if (screen.mode === 'schulte') {
      return wrapLazy(
        <SchultePlayScreen
          key={screen.sessionKey}
          ratingBefore={ratingBefore}
          eloBefore={eloBefore}
          rangeId={state.preferences.rangeId}
          schulteBestTimes={state.schulteBestTimes}
          soundEnabled={state.preferences.soundEnabled}
          hapticsEnabled={state.preferences.hapticsEnabled}
          showFirstTimeIntro={!dismissedSet.has('schulte')}
          onDismissGuide={handleDismissGuide}
          onRecordBestTime={handleRecordSchulteTime}
          onFinish={handleFinishSession}
          onExit={() => setScreen({ name: 'home' })}
        />
      );
    }
    if (screen.mode === 'flash') {
      return wrapLazy(
        <FlashPlayScreen
          key={screen.sessionKey}
          ratingBefore={ratingBefore}
          eloBefore={eloBefore}
          durationSec={state.preferences.durationSec}
          rangeId={state.preferences.rangeId}
          inputMode={state.preferences.inputMode ?? 'standard'}
          soundEnabled={state.preferences.soundEnabled}
          hapticsEnabled={state.preferences.hapticsEnabled}
          showFirstTimeIntro={!dismissedSet.has('flash')}
          onDismissGuide={handleDismissGuide}
          onFinish={handleFinishSession}
          onExit={() => setScreen({ name: 'home' })}
        />
      );
    }
    if (screen.mode === 'game24') {
      return wrapLazy(
        <Game24PlayScreen
          key={screen.sessionKey}
          ratingBefore={ratingBefore}
          eloBefore={eloBefore}
          rangeId={state.preferences.rangeId}
          soundEnabled={state.preferences.soundEnabled}
          hapticsEnabled={state.preferences.hapticsEnabled}
          showFirstTimeIntro={!dismissedSet.has('game24')}
          onDismissGuide={handleDismissGuide}
          onFinish={handleFinishSession}
          onExit={() => setScreen({ name: 'home' })}
        />
      );
    }
    if (screen.mode === 'sumplete') {
      return wrapLazy(
        <SumpletePlayScreen
          key={screen.sessionKey}
          ratingBefore={ratingBefore}
          eloBefore={eloBefore}
          rangeId={state.preferences.rangeId}
          sumpleteBestTimes={state.sumpleteBestTimes}
          soundEnabled={state.preferences.soundEnabled}
          hapticsEnabled={state.preferences.hapticsEnabled}
          showFirstTimeIntro={!dismissedSet.has('sumplete')}
          onDismissGuide={handleDismissGuide}
          onRecordBestTime={handleRecordSumpleteTime}
          onFinish={handleFinishSession}
          onExit={() => setScreen({ name: 'home' })}
        />
      );
    }
    if (screen.mode === 'mathler') {
      return wrapLazy(
        <MathlerPlayScreen
          key={screen.sessionKey}
          ratingBefore={ratingBefore}
          eloBefore={eloBefore}
          rangeId={state.preferences.rangeId}
          soundEnabled={state.preferences.soundEnabled}
          hapticsEnabled={state.preferences.hapticsEnabled}
          showFirstTimeIntro={!dismissedSet.has('mathler')}
          onDismissGuide={handleDismissGuide}
          onFinish={handleFinishSession}
          onExit={() => setScreen({ name: 'home' })}
        />
      );
    }
    if (screen.mode === 'balance') {
      return wrapLazy(
        <BalancePlayScreen
          key={screen.sessionKey}
          ratingBefore={ratingBefore}
          eloBefore={eloBefore}
          durationSec={state.preferences.durationSec}
          rangeId={state.preferences.rangeId}
          inputMode={state.preferences.inputMode ?? 'standard'}
          soundEnabled={state.preferences.soundEnabled}
          hapticsEnabled={state.preferences.hapticsEnabled}
          showFirstTimeIntro={!dismissedSet.has('balance')}
          onDismissGuide={handleDismissGuide}
          onFinish={handleFinishSession}
          onExit={() => setScreen({ name: 'home' })}
        />
      );
    }
    if (screen.mode === 'angles') {
      return wrapLazy(
        <AnglesPlayScreen
          key={screen.sessionKey}
          ratingBefore={ratingBefore}
          eloBefore={eloBefore}
          durationSec={state.preferences.durationSec}
          rangeId={state.preferences.rangeId}
          inputMode={state.preferences.inputMode ?? 'standard'}
          soundEnabled={state.preferences.soundEnabled}
          hapticsEnabled={state.preferences.hapticsEnabled}
          showFirstTimeIntro={!dismissedSet.has('angles')}
          onDismissGuide={handleDismissGuide}
          onFinish={handleFinishSession}
          onExit={() => setScreen({ name: 'home' })}
        />
      );
    }
    if (screen.mode === 'nback') {
      return wrapLazy(
        <NBackPlayScreen
          key={screen.sessionKey}
          ratingBefore={ratingBefore}
          eloBefore={eloBefore}
          rangeId={state.preferences.rangeId}
          soundEnabled={state.preferences.soundEnabled}
          hapticsEnabled={state.preferences.hapticsEnabled}
          showFirstTimeIntro={!dismissedSet.has('nback')}
          onDismissGuide={handleDismissGuide}
          onFinish={handleFinishSession}
          onExit={() => setScreen({ name: 'home' })}
        />
      );
    }
    if (screen.mode === 'raindrops') {
      return wrapLazy(
        <RaindropsPlayScreen
          key={screen.sessionKey}
          ratingBefore={ratingBefore}
          eloBefore={eloBefore}
          rangeId={state.preferences.rangeId}
          inputMode={state.preferences.inputMode ?? 'standard'}
          soundEnabled={state.preferences.soundEnabled}
          hapticsEnabled={state.preferences.hapticsEnabled}
          showFirstTimeIntro={!dismissedSet.has('raindrops')}
          onDismissGuide={handleDismissGuide}
          onFinish={handleFinishSession}
          onExit={() => setScreen({ name: 'home' })}
        />
      );
    }
    if (screen.mode === 'calcudoku') {
      return wrapLazy(
        <CalcudokuPlayScreen
          key={screen.sessionKey}
          ratingBefore={ratingBefore}
          eloBefore={eloBefore}
          rangeId={state.preferences.rangeId}
          calcudokuBestTimes={state.calcudokuBestTimes}
          soundEnabled={state.preferences.soundEnabled}
          hapticsEnabled={state.preferences.hapticsEnabled}
          showFirstTimeIntro={!dismissedSet.has('calcudoku')}
          onDismissGuide={handleDismissGuide}
          onRecordBestTime={handleRecordCalcudokuTime}
          onFinish={handleFinishSession}
          onExit={() => setScreen({ name: 'home' })}
        />
      );
    }

    return renderShell(
      <PlayScreen
        key={screen.sessionKey}
        mode={screen.mode}
        ratings={state.ratings}
        modeStats={state.modeStats}
        ratingBefore={ratingBefore}
        eloBefore={eloBefore}
        durationSec={state.preferences.durationSec}
        rangeId={state.preferences.rangeId}
        inputMode={state.preferences.inputMode ?? 'standard'}
        soundEnabled={state.preferences.soundEnabled}
        hapticsEnabled={state.preferences.hapticsEnabled}
        showFirstTimeIntro={screen.mode !== 'adaptive' && !dismissedSet.has(screen.mode)}
        onDismissGuide={handleDismissGuide}
        onFinish={handleFinishSession}
        onExit={() => setScreen({ name: 'home' })}
      />
    );
  }

  if (screen.name === 'summary') {
    return renderShell(
      <SummaryScreen
        summary={screen.summary}
        isNewRecord={screen.isNewRecord}
        soundEnabled={state.preferences.soundEnabled}
        hapticsEnabled={state.preferences.hapticsEnabled}
        onReplay={() => handleSelectMode(screen.summary.mode)}
        onHome={() => setScreen({ name: 'home' })}
      />
    );
  }

  return renderShell(
    <HomeScreen
      state={state}
      onSelectMode={handleSelectMode}
      onOpenArena={() => setScreen({ name: 'arena' })}
      onOpenCodex={() => setScreen({ name: 'codex' })}
      onChangeDuration={handleChangeDuration}
      onChangeRange={handleChangeRange}
      onChangeInputMode={handleChangeInputMode}
      onChangeAmbientMode={handleChangeAmbientMode}
      onChangeAmbientVolume={handleChangeAmbientVolume}
      onToggleSound={handleToggleSound}
      onToggleHaptics={handleToggleHaptics}
      onCompleteOnboarding={handleCompleteOnboarding}
      onImportState={handleImportState}
    />
  );
}
export default App;
