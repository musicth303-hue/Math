import { useCallback, useMemo, useRef, useState } from 'react';
import { HomeScreen } from './components/HomeScreen';
import { PlayScreen } from './components/PlayScreen';
import { SummaryScreen } from './components/SummaryScreen';
import type { SessionSummary } from './engine/sessionEngine';
import {
  dismissGuide,
  loadState,
  recordSession,
  saveState,
  type PersistedState,
} from './engine/storage';
import type { LevelRange, ModeId } from './engine/types';
import { useServiceWorkerUpdate } from './swUpdate';

type Screen =
  | { name: 'home' }
  | { name: 'play'; mode: ModeId; sessionKey: number }
  | { name: 'summary'; summary: SessionSummary };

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

  const handleSelectMode = useCallback((mode: ModeId) => {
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

  const handleDismissGuide = useCallback(
    (mode: ModeId) => {
      commitState((prev) => dismissGuide(prev, mode));
    },
    [commitState]
  );

  const handleFinishSession = useCallback(
    (summary: SessionSummary) => {
      if (summary.totalCount > 0) {
        commitState((prev) =>
          recordSession(prev, {
            id: `${summary.mode}-${Date.now()}`,
            mode: summary.mode,
            playedAt: Date.now(),
            durationSec: summary.durationSec,
            score: summary.totalScore,
            accuracy: summary.accuracy,
            avgResponseMs: summary.avgResponseMs,
            totalCount: summary.totalCount,
            correctCount: summary.correctCount,
            ratingBefore: summary.ratingBefore,
            ratingAfter: summary.ratingAfter,
          })
        );
      }
      setScreen({ name: 'summary', summary });
    },
    [commitState]
  );

  const handleImportState = useCallback(
    (next: PersistedState) => {
      stateRef.current = next;
      saveState(next);
      setState(next);
    },
    []
  );

  const updateBanner = hasUpdate ? (
    <div
      role="status"
      className="fixed inset-x-0 bottom-3 z-50 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-2xl border border-[#2DD4BF]/50 bg-[#131C31]/95 px-4 py-2.5 shadow-xl backdrop-blur"
    >
      <span className="text-xs font-medium text-[#E2E8F0]">Có bản mới</span>
      <button
        type="button"
        onClick={handleApplyUpdate}
        className="rounded-xl bg-[#2DD4BF] px-3 py-1.5 text-xs font-bold text-[#0B1120] active:scale-[0.97]"
      >
        Cập nhật
      </button>
    </div>
  ) : null;

  if (screen.name === 'play') {
    return (
      <>
        <PlayScreen
          key={screen.sessionKey}
          mode={screen.mode}
          rating={state.ratings[screen.mode]}
          durationSec={state.preferences.durationSec}
          rangeId={state.preferences.rangeId}
          showFirstTimeIntro={!dismissedSet.has(screen.mode)}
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
        onImportState={handleImportState}
      />
      {updateBanner}
    </>
  );
}
export default App;
