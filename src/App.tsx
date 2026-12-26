import { useCallback, useMemo, useRef, useState } from 'react';
import { BalancePlayScreen } from './components/BalancePlayScreen';
import { FlashPlayScreen } from './components/FlashPlayScreen';
import { Game24PlayScreen } from './components/Game24PlayScreen';
import { HomeScreen } from './components/HomeScreen';
import { MathlerPlayScreen } from './components/MathlerPlayScreen';
import { PlayScreen } from './components/PlayScreen';
import { PrimePlayScreen } from './components/PrimePlayScreen';
import { SchultePlayScreen } from './components/SchultePlayScreen';
import { SumpletePlayScreen } from './components/SumpletePlayScreen';
import { SummaryScreen } from './components/SummaryScreen';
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
  recordSchulteBestTime,
  recordSession,
  recordSumpleteBestTime,
  saveState,
  type PersistedState,
} from './engine/storage';
import type { SumpleteSize } from './engine/sumpleteEngine';
import type { InputMode, LevelRange, ModeId, SessionModeId } from './engine/types';
import { useServiceWorkerUpdate } from './swUpdate';

type Screen =
  | { name: 'home' }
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

  if (screen.name === 'play') {
    const overallRating = getOverallRating(state.ratings);
    const ratingBefore =
      screen.mode === 'adaptive' ? overallRating : state.ratings[screen.mode];
    const eloBefore = state.elo ?? ratingToElo(overallRating);

    if (screen.mode === 'prime') {
      return (
        <>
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
          {updateBanner}
        </>
      );
    }

    if (screen.mode === 'schulte') {
      return (
        <>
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
          {updateBanner}
        </>
      );
    }

    if (screen.mode === 'flash') {
      return (
        <>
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
          {updateBanner}
        </>
      );
    }

    if (screen.mode === 'game24') {
      return (
        <>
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
          {updateBanner}
        </>
      );
    }

    if (screen.mode === 'sumplete') {
      return (
        <>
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
          {updateBanner}
        </>
      );
    }

    if (screen.mode === 'mathler') {
      return (
        <>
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
          {updateBanner}
        </>
      );
    }

    if (screen.mode === 'balance') {
      return (
        <>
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
          {updateBanner}
        </>
      );
    }

    return (
      <>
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
        {updateBanner}
      </>
    );
  }

  if (screen.name === 'summary') {
    return (
      <>
        <SummaryScreen
          summary={screen.summary}
          isNewRecord={screen.isNewRecord}
          soundEnabled={state.preferences.soundEnabled}
          hapticsEnabled={state.preferences.hapticsEnabled}
          onReplay={() => handleSelectMode(screen.summary.mode)}
          onHome={() => setScreen({ name: 'home' })}
        />
        {updateBanner}
      </>
    );
  }

  return (
    <>
      <HomeScreen
        state={state}
        onSelectMode={handleSelectMode}
        onChangeDuration={handleChangeDuration}
        onChangeRange={handleChangeRange}
        onChangeInputMode={handleChangeInputMode}
        onToggleSound={handleToggleSound}
        onToggleHaptics={handleToggleHaptics}
        onImportState={handleImportState}
      />
      {updateBanner}
    </>
  );
}
export default App;
