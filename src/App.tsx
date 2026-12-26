import { useCallback, useMemo, useState } from 'react';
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

type Screen =
  | { name: 'home' }
  | { name: 'play'; mode: ModeId; sessionKey: number }
  | { name: 'summary'; summary: SessionSummary };

export function App() {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [screen, setScreen] = useState<Screen>({ name: 'home' });

  const dismissedSet = useMemo(
    () => new Set<ModeId>(state.dismissedGuides),
    [state.dismissedGuides]
  );

  const commitState = useCallback((updater: (prev: PersistedState) => PersistedState) => {
    setState((prev) => {
      const next = updater(prev);
      saveState(next);
      return next;
    });
  }, []);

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
      saveState(next);
      setState(next);
    },
    []
  );

  if (screen.name === 'play') {
    return (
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
    );
  }

  if (screen.name === 'summary') {
    return (
      <SummaryScreen
        summary={screen.summary}
        onReplay={() => handleSelectMode(screen.summary.mode)}
        onHome={() => setScreen({ name: 'home' })}
      />
    );
  }

  return (
    <HomeScreen
      state={state}
      onSelectMode={handleSelectMode}
      onChangeDuration={handleChangeDuration}
      onChangeRange={handleChangeRange}
      onImportState={handleImportState}
    />
  );
}
export default App;
