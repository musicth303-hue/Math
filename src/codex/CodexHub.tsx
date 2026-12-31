import './codexTheme.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ambientAudio, getSharedAudioContext } from '../utils/ambientAudio';
import { AxiomShopView } from './AxiomShopView';
import { CodexBackdrop, type CodexBackdropZone } from './CodexBackdrop';
import {
  CODEX_STARTER_CATALOG,
  SYNTHESIS_SETS,
  getCurrentWeekKey,
  isSynthesisSetReady,
  loadCodexState,
  saveCodexState,
  type CodexPersistedState,
  type SynthesisSet,
} from './codexCatalog';
import { CodexGallery } from './CodexGallery';
import { CodexMusicEngine, type MusicSceneId } from './codexMusic';
import { codexSfx } from './codexSfx';
import {
  buyShopOffer,
  buyStreakFreeze,
  claimQuest,
  mulberry32,
  openPack,
  rerollQuest,
} from './economyEngine';
import type {
  CodexDomainId,
  PackType,
  PulledCardResult,
  QuestPeriod,
} from './economyTypes';
import { GachaRevealModal } from './GachaRevealModal';
import { SYNTHESIS_SEAL_TEXT, SynthesisRitualModal } from './SynthesisRitualModal';

type HubTab = 'codex' | 'shop' | 'synthesis';

interface ActiveGachaState {
  cards: PulledCardResult[];
  packLabel: string;
  totalAxiomRefunded: number;
}

export type CodexAudioState = 'idle' | 'running' | 'suspended' | 'interrupted' | 'closed';

/** Trạng thái nút ♪ ON/OFF phản ánh trung thực cả công tắc người dùng lẫn AudioContext.state. */
export function isCodexAudioActuallyPlaying(
  musicEnabled: boolean,
  audioState: CodexAudioState
): boolean {
  return musicEnabled && audioState === 'running';
}

/**
 * Khi người dùng đã bật nhạc nhưng trình duyệt chặn autoplay (suspended/interrupted),
 * lần chạm nút ♪ sẽ ưu tiên resume/bật ngay thay vì tắt nhạc rồi bắt bấm lại.
 */
export function resolveCodexMusicToggleAction(
  musicEnabled: boolean,
  audioState: CodexAudioState
): 'turn_on' | 'resume' | 'turn_off' {
  if (!musicEnabled) return 'turn_on';
  if (audioState !== 'running') return 'resume';
  return 'turn_off';
}

/** Đồng bộ một lần mở/khởi động nhạc Codex khi vào màn hoặc sau cử chỉ đầu tiên. */
export function tryStartCodexAudioOnGesture(deps: {
  musicEnabled: boolean;
  isStillEnabled?: () => boolean;
  getContext: () => AudioContext | null;
  ensureEngine: () => CodexMusicEngine | null;
  onAudioState: (state: CodexAudioState) => void;
}): CodexAudioState {
  if (!deps.musicEnabled) {
    deps.onAudioState('idle');
    return 'idle';
  }
  const ctx = deps.getContext();
  if (!ctx) {
    deps.onAudioState('idle');
    return 'idle';
  }
  const before = ctx.state as CodexAudioState;
  deps.onAudioState(before);
  if (before === 'suspended' || before === 'interrupted') {
    try {
      const res = ctx.resume?.();
      if (res && typeof (res as Promise<void>).then === 'function') {
        void (res as Promise<void>)
          .then(() => {
            const resolvedState = ctx.state as CodexAudioState;
            deps.onAudioState(resolvedState);
            if (resolvedState === 'running' && (deps.isStillEnabled?.() ?? true)) {
              deps.ensureEngine()?.start();
            }
          })
          .catch(() => {
            deps.onAudioState(ctx.state as CodexAudioState);
          });
      }
    } catch {
      // Giữ trạng thái thật nếu trình duyệt từ chối resume
    }
  }
  const engine = deps.ensureEngine();
  engine?.start();
  const after = ctx.state as CodexAudioState;
  deps.onAudioState(after);
  return after;
}

export interface CodexHubProps {
  onExit: () => void;
}

export function CodexHub({ onExit }: CodexHubProps) {
  const [codexState, setCodexState] = useState<CodexPersistedState>(() => loadCodexState());
  const [tab, setTab] = useState<HubTab>('codex');
  const [activeDomain, setActiveDomain] = useState<CodexDomainId>('arithmetic');
  const [activeGacha, setActiveGacha] = useState<ActiveGachaState | null>(null);
  const [activeSynthesis, setActiveSynthesis] = useState<SynthesisSet | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [audioState, setAudioState] = useState<CodexAudioState>('idle');

  const musicRef = useRef<CodexMusicEngine | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const ctxStateHandlerRef = useRef<(() => void) | null>(null);
  const ctxPrevOnStateChangeRef = useRef<AudioContext['onstatechange']>(null);
  const ctxOnStateChangeWrapperRef = useRef<AudioContext['onstatechange']>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const musicEnabledRef = useRef(codexState.musicEnabled);
  musicEnabledRef.current = codexState.musicEnabled;
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const activeDomainRef = useRef(activeDomain);
  activeDomainRef.current = activeDomain;

  const isMusicActive = isCodexAudioActuallyPlaying(codexState.musicEnabled, audioState);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 3200);
  }, []);

  const commitState = useCallback(
    (updater: (prev: CodexPersistedState) => CodexPersistedState) => {
      setCodexState((prev) => {
        const next = updater(prev);
        saveCodexState(next);
        return next;
      });
    },
    []
  );

  const detachContextListener = useCallback(() => {
    const ctx = ctxRef.current;
    if (ctx && ctxStateHandlerRef.current) {
      ctx.removeEventListener?.('statechange', ctxStateHandlerRef.current);
    }
    if (ctx && ctxOnStateChangeWrapperRef.current && ctx.onstatechange === ctxOnStateChangeWrapperRef.current) {
      ctx.onstatechange = ctxPrevOnStateChangeRef.current;
    }
    ctxRef.current = null;
    ctxStateHandlerRef.current = null;
    ctxPrevOnStateChangeRef.current = null;
    ctxOnStateChangeWrapperRef.current = null;
  }, []);

  const bindContextListener = useCallback(
    (ctx: AudioContext) => {
      setAudioState(ctx.state as CodexAudioState);
      if (ctxRef.current === ctx) return;
      detachContextListener();
      const handleStateChange = () => {
        const nextState = ctx.state as CodexAudioState;
        setAudioState(nextState);
        if (nextState === 'running' && musicEnabledRef.current) {
          musicRef.current?.start();
        }
      };
      ctx.addEventListener?.('statechange', handleStateChange);
      const prevOnStateChange = ctx.onstatechange ?? null;
      const wrappedOnStateChange: NonNullable<AudioContext['onstatechange']> = function (ev) {
        handleStateChange();
        if (typeof prevOnStateChange === 'function') {
          prevOnStateChange.call(this, ev);
        }
      };
      try {
        ctx.onstatechange = wrappedOnStateChange;
        ctxPrevOnStateChangeRef.current = prevOnStateChange;
        ctxOnStateChangeWrapperRef.current = wrappedOnStateChange;
      } catch {
        // Fallback safely if host exposes read-only onstatechange
      }
      ctxRef.current = ctx;
      ctxStateHandlerRef.current = handleStateChange;
    },
    [detachContextListener]
  );

  // Borrow the app-wide singleton AudioContext cleanly — never instantiate a second AudioContext
  const ensureMusicEngine = useCallback((): CodexMusicEngine | null => {
    if (musicRef.current) return musicRef.current;
    const sharedCtx = getSharedAudioContext();
    if (!sharedCtx) return null;
    bindContextListener(sharedCtx);
    ambientAudio.setExternalMusicOwner(true);
    const engine = new CodexMusicEngine({
      audioContext: sharedCtx,
      ecoMode: codexState.ecoMode,
    });
    const curTab = tabRef.current;
    const initialZone: MusicSceneId =
      curTab === 'shop' ? 'axiom_shop' : curTab === 'synthesis' ? 'history' : activeDomainRef.current;
    engine.switchZone(initialZone);
    musicRef.current = engine;
    return engine;
  }, [bindContextListener, codexState.ecoMode]);

  // Pause MathReflex ambient loop while CodexHub is mounted; dispose CodexMusicEngine on exit
  useEffect(() => {
    ambientAudio.setExternalMusicOwner(true);
    return () => {
      if (noticeTimerRef.current !== null) {
        clearTimeout(noticeTimerRef.current);
      }
      if (musicRef.current) {
        musicRef.current.dispose();
        musicRef.current = null;
      }
      detachContextListener();
      ambientAudio.setExternalMusicOwner(false);
    };
  }, [detachContextListener]);

  // Boot & keep music playback and SFX synced with user toggles and ECO rebuilds
  useEffect(() => {
    codexSfx.setEnabled(codexState.musicEnabled);
    codexSfx.setEcoMode(codexState.ecoMode);
    if (!codexState.musicEnabled) {
      musicRef.current?.stop();
      return;
    }
    tryStartCodexAudioOnGesture({
      musicEnabled: true,
      isStillEnabled: () => musicEnabledRef.current,
      getContext: () => {
        const ctx = getSharedAudioContext();
        if (ctx) bindContextListener(ctx);
        return ctx;
      },
      ensureEngine: ensureMusicEngine,
      onAudioState: setAudioState,
    });
  }, [bindContextListener, codexState.musicEnabled, codexState.ecoMode, ensureMusicEngine]);

  // Recover audio synchronously on first pointer/touch/click/key gesture, pageshow, or tab visibility restore
  useEffect(() => {
    if (!codexState.musicEnabled) return;
    const handleUnlock = (event?: Event) => {
      if (!musicEnabledRef.current) return;
      const target = event?.target as { closest?: (sel: string) => Element | null } | null;
      if (target && typeof target.closest === 'function' && target.closest('[data-codex-music-toggle]')) {
        return;
      }
      tryStartCodexAudioOnGesture({
        musicEnabled: true,
        isStillEnabled: () => musicEnabledRef.current,
        getContext: () => {
          const ctx = getSharedAudioContext();
          if (ctx) bindContextListener(ctx);
          return ctx;
        },
        ensureEngine: ensureMusicEngine,
        onAudioState: setAudioState,
      });
    };
    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        handleUnlock();
      }
    };
    const handlePageShow = () => {
      handleUnlock();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', handleUnlock, { capture: true, passive: true });
      window.addEventListener('touchend', handleUnlock, { capture: true, passive: true });
      window.addEventListener('click', handleUnlock, { capture: true, passive: true });
      window.addEventListener('keydown', handleUnlock, { capture: true, passive: true });
      window.addEventListener('pageshow', handlePageShow, { passive: true });
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('pointerdown', handleUnlock, { capture: true });
        window.removeEventListener('touchend', handleUnlock, { capture: true });
        window.removeEventListener('click', handleUnlock, { capture: true });
        window.removeEventListener('keydown', handleUnlock, { capture: true });
        window.removeEventListener('pageshow', handlePageShow);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [bindContextListener, codexState.musicEnabled, ensureMusicEngine]);

  const handleToggleMusic = () => {
    const action = resolveCodexMusicToggleAction(codexState.musicEnabled, audioState);
    if (action === 'turn_on' || action === 'resume') {
      musicEnabledRef.current = true;
      codexSfx.setEnabled(true);
      codexSfx.setEcoMode(codexState.ecoMode);
      tryStartCodexAudioOnGesture({
        musicEnabled: true,
        isStillEnabled: () => musicEnabledRef.current,
        getContext: () => {
          const ctx = getSharedAudioContext();
          if (ctx) bindContextListener(ctx);
          return ctx;
        },
        ensureEngine: ensureMusicEngine,
        onAudioState: setAudioState,
      });
      codexSfx.playUiTick('select');
      if (action === 'turn_on') {
        commitState((prev) => ({ ...prev, musicEnabled: true }));
      }
      return;
    }
    musicEnabledRef.current = false;
    codexSfx.setEnabled(false);
    musicRef.current?.stop();
    commitState((prev) => ({ ...prev, musicEnabled: false }));
  };

  const handleToggleEco = () => {
    const nextEco = !codexState.ecoMode;
    codexSfx.setEcoMode(nextEco);
    if (musicRef.current) {
      musicRef.current.dispose();
      musicRef.current = null;
    }
    if (codexState.musicEnabled) {
      codexSfx.playUiTick('select');
    }
    commitState((prev) => ({ ...prev, ecoMode: nextEco }));
    showNotice(nextEco ? 'Đã bật chế độ ECO (DPR 1.0)' : 'Đã tắt chế độ ECO');
  };

  const syncZoneMusic = useCallback(
    (zone: MusicSceneId) => {
      if (!codexState.musicEnabled) return;
      const engine = ensureMusicEngine();
      engine?.start();
      engine?.switchZone(zone);
    },
    [codexState.musicEnabled, ensureMusicEngine]
  );

  const handleTabChange = (nextTab: HubTab) => {
    setTab(nextTab);
    if (codexState.musicEnabled) {
      codexSfx.playUiTick('tab');
    }
    const zone: MusicSceneId =
      nextTab === 'shop' ? 'axiom_shop' : nextTab === 'synthesis' ? 'history' : activeDomain;
    syncZoneMusic(zone);
  };

  const handleGalleryZoneChange = (zoneId: CodexBackdropZone) => {
    if (zoneId !== 'axiom_shop') {
      setActiveDomain(zoneId);
    }
    syncZoneMusic(zoneId);
  };

  const handleOpenPack = (packType: PackType, themeDomain?: CodexDomainId) => {
    const rng = mulberry32((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
    const res = openPack(codexState.economy, packType, CODEX_STARTER_CATALOG, rng, themeDomain);
    if (!res.ok) {
      if (codexState.musicEnabled) codexSfx.playUiTick('error');
      showNotice(res.reason === 'insufficient_lux' ? 'Không đủ Lux để mở gói.' : 'Không thể mở gói.');
      return;
    }
    commitState((prev) => ({ ...prev, economy: res.state }));
    const engine = codexState.musicEnabled ? ensureMusicEngine() : null;
    engine?.start();
    engine?.switchZone('gacha');
    if (codexState.musicEnabled) {
      codexSfx.playPackOpen(packType);
    }
    setActiveGacha({
      cards: res.cards,
      packLabel: packType === 'theme' ? 'Theme Specimen Folio' : 'Sealed Specimen Folio',
      totalAxiomRefunded: res.totalAxiomRefunded,
    });
  };

  const handleBuyOffer = (cardId: string) => {
    const res = buyShopOffer(codexState.economy, cardId);
    if (!res.ok) {
      if (codexState.musicEnabled) codexSfx.playUiTick('error');
      showNotice(
        res.reason === 'insufficient_lux'
          ? 'Không đủ Lux để đổi thẻ này.'
          : 'Không thể hoàn tất giao dịch.'
      );
      return;
    }
    commitState((prev) => ({ ...prev, economy: res.state }));
    if (codexState.musicEnabled) codexSfx.playPurchaseConfirm('offer');
    showNotice('Đã đổi thành công · Đóng dấu ĐÃ SỞ HỮU');
  };

  const handleClaimQuest = (period: QuestPeriod, questId: string) => {
    const res = claimQuest(codexState.economy, period, questId);
    if (!res.ok) return;
    commitState((prev) => ({ ...prev, economy: res.state }));
    if (codexState.musicEnabled) codexSfx.playQuestClaim();
    showNotice(`+${res.rewardLux} Lux từ nhiệm vụ!`);
  };

  const handleRerollQuest = (period: QuestPeriod, questId: string) => {
    const res = rerollQuest(
      codexState.economy,
      period,
      questId,
      mulberry32((Date.now() ^ 0x9e3779b9) >>> 0)
    );
    if (!res.ok) {
      if (codexState.musicEnabled) codexSfx.playUiTick('error');
      showNotice('Không thể đổi nhiệm vụ lúc này.');
      return;
    }
    commitState((prev) => ({ ...prev, economy: res.state }));
    if (codexState.musicEnabled) codexSfx.playUiTick('reroll');
    showNotice('Đã đổi sang nhiệm vụ mới.');
  };

  const handleBuyFreeze = () => {
    const res = buyStreakFreeze(codexState.economy, getCurrentWeekKey());
    if (!res.ok) {
      if (codexState.musicEnabled) codexSfx.playUiTick('error');
      showNotice(
        res.reason === 'insufficient_lux'
          ? 'Cần 150 Lux để mua Streak Freeze.'
          : 'Đã đạt giới hạn Streak Freeze.'
      );
      return;
    }
    commitState((prev) => ({ ...prev, economy: res.state }));
    if (codexState.musicEnabled) codexSfx.playPurchaseConfirm('freeze');
    showNotice('Đã thêm 1 Streak Freeze.');
  };

  const handleUnlockShard = (set: SynthesisSet, shardId: string) => {
    if (codexState.ownedShards.includes(shardId)) return;
    if (codexState.economy.axiom < set.shardUnlockCostAxiom) {
      if (codexState.musicEnabled) codexSfx.playUiTick('error');
      showNotice(`Cần ${set.shardUnlockCostAxiom} Axiom để khắc mảnh này.`);
      return;
    }
    commitState((prev) => ({
      ...prev,
      economy: {
        ...prev.economy,
        axiom: prev.economy.axiom - set.shardUnlockCostAxiom,
      },
      ownedShards: [...prev.ownedShards, shardId],
    }));
    if (codexState.musicEnabled) codexSfx.playPurchaseConfirm('shard');
    showNotice('Đã thu thập thêm 1 mảnh Synthesis.');
  };

  const handleSynthesisComplete = useCallback(
    (set: SynthesisSet) => {
      commitState((prev) => ({
        ...prev,
        economy: {
          ...prev.economy,
          ownedHistory: {
            ...prev.economy.ownedHistory,
            [set.resultCard.id]: true,
          },
          foilCards: {
            ...prev.economy.foilCards,
            [set.resultCard.id]: 1,
          },
        },
        synthesizedSetIds: prev.synthesizedSetIds.includes(set.id)
          ? prev.synthesizedSetIds
          : [...prev.synthesizedSetIds, set.id],
      }));
    },
    [commitState]
  );

  const handleCloseGacha = () => {
    setActiveGacha(null);
    if (codexState.musicEnabled) {
      musicRef.current?.switchZone('axiom_shop');
    }
  };

  const shardSet = new Set(codexState.ownedShards);

  return (
    <div
      className="mr-codex-root mr-codex-hub-shell"
      style={{ isolation: 'isolate' }}
      aria-label="The Codex và Axiom Shop"
    >
      {/* Only mount one canvas backdrop at a time (CodexGallery manages its own when active) */}
      {tab !== 'codex' && (
        <CodexBackdrop
          zoneId={tab === 'shop' ? 'axiom_shop' : 'history'}
          ecoMode={codexState.ecoMode}
        />
      )}

      <header className="mr-codex-hub-topbar">
        <div className="mr-codex-hub-left">
          <button
            type="button"
            className="mr-codex-icon-btn"
            aria-label="Quay lại trang chủ"
            onClick={onExit}
          >
            ←
          </button>
          <div className="mr-codex-hub-balances">
            <span className="mr-codex-currency-pill is-lux" aria-label="Số dư Lux">
              ✦ {codexState.economy.lux}
            </span>
            <span className="mr-codex-currency-pill is-axiom" aria-label="Số dư Axiom">
              ◈ {codexState.economy.axiom}
            </span>
          </div>
        </div>

        <div className="mr-codex-hub-toggles">
          <button
            type="button"
            className="mr-codex-icon-btn"
            aria-pressed={isMusicActive}
            data-audio-state={audioState}
            data-codex-music-toggle="true"
            aria-label={
              isMusicActive
                ? 'Tắt nhạc nền Codex'
                : codexState.musicEnabled
                  ? 'Chạm để phát nhạc nền Codex'
                  : 'Bật nhạc nền Codex'
            }
            onClick={handleToggleMusic}
          >
            {isMusicActive ? '♪ ON' : '♪ OFF'}
          </button>
          <button
            type="button"
            className="mr-codex-icon-btn"
            aria-pressed={codexState.ecoMode}
            aria-label="Bật hoặc tắt chế độ ECO"
            onClick={handleToggleEco}
          >
            ECO
          </button>
        </div>
      </header>

      <main className="mr-codex-hub-body">
        {tab === 'codex' && (
          <CodexGallery
            cards={CODEX_STARTER_CATALOG}
            ownedHistory={codexState.economy.ownedHistory}
            foilCards={codexState.economy.foilCards}
            axiom={codexState.economy.axiom}
            initialDomain={activeDomain}
            ecoMode={codexState.ecoMode}
            onZoneChange={handleGalleryZoneChange}
          />
        )}

        {tab === 'shop' && (
          <AxiomShopView
            economy={codexState.economy}
            catalog={CODEX_STARTER_CATALOG}
            notice={notice}
            onBuyOffer={handleBuyOffer}
            onOpenPack={handleOpenPack}
            onClaimQuest={handleClaimQuest}
            onRerollQuest={handleRerollQuest}
            onBuyStreakFreeze={handleBuyFreeze}
          />
        )}

        {tab === 'synthesis' && (
          <div className="mr-codex-synth-list" aria-label="Synthesis Codex">
            {notice && (
              <div className="mr-codex-notice" role="status">
                {notice}
              </div>
            )}

            {SYNTHESIS_SETS.map((set) => {
              const ownedCount = set.shards.filter((s) => shardSet.has(s.id)).length;
              const ready = isSynthesisSetReady(set, codexState.ownedShards);
              const synthesized = codexState.synthesizedSetIds.includes(set.id);

              return (
                <section key={set.id} className="mr-codex-panel">
                  <div className="mr-codex-panel-head">
                    <div>
                      <h3 className="mr-codex-panel-title">{set.title}</h3>
                      <p className="mr-codex-panel-sub">{set.subtitle}</p>
                    </div>
                    <span className="mr-codex-tabular-pill">{ownedCount}/4</span>
                  </div>

                  <div className="mr-codex-synth-card-grid">
                    {set.shards.map((shard) => {
                      const hasShard = shardSet.has(shard.id);
                      return (
                        <div
                          key={shard.id}
                          className={`mr-codex-shard-tile ${hasShard ? 'is-owned' : ''}`}
                        >
                          <span className="mr-codex-synth-shard-label">{shard.label}</span>
                          <span className="mr-codex-synth-shard-formula">{shard.formula}</span>
                          {!hasShard && (
                            <button
                              type="button"
                              className="mr-codex-small-btn"
                              disabled={codexState.economy.axiom < set.shardUnlockCostAxiom}
                              onClick={() => handleUnlockShard(set, shard.id)}
                            >
                              {set.shardUnlockCostAxiom} Axiom
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {synthesized ? (
                    <button
                      type="button"
                      className="mr-codex-small-btn"
                      onClick={() => {
                        if (codexState.musicEnabled) codexSfx.playUiTick('select');
                        setActiveSynthesis(set);
                      }}
                    >
                      {SYNTHESIS_SEAL_TEXT} · Xem lại
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="mr-codex-primary-btn"
                      disabled={!ready}
                      onClick={() => {
                        const engine = codexState.musicEnabled ? ensureMusicEngine() : null;
                        engine?.start();
                        engine?.switchZone('gacha');
                        if (codexState.musicEnabled) codexSfx.playUiTick('select');
                        setActiveSynthesis(set);
                      }}
                    >
                      {ready ? 'Kết tinh 4/4 mảnh (2,2 s)' : `Cần đủ 4 mảnh (${ownedCount}/4)`}
                    </button>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </main>

      <nav className="mr-codex-bottom-nav" role="tablist" aria-label="Điều hướng Codex">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'codex'}
          className="mr-codex-nav-btn"
          onClick={() => handleTabChange('codex')}
        >
          Codex
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'shop'}
          className="mr-codex-nav-btn"
          onClick={() => handleTabChange('shop')}
        >
          Shop
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'synthesis'}
          className="mr-codex-nav-btn"
          onClick={() => handleTabChange('synthesis')}
        >
          Ghép bộ
        </button>
      </nav>

      {activeGacha && (
        <GachaRevealModal
          cards={activeGacha.cards}
          packLabel={activeGacha.packLabel}
          totalAxiomRefunded={activeGacha.totalAxiomRefunded}
          codexMusic={codexState.musicEnabled ? musicRef.current : null}
          sfxEnabled={codexState.musicEnabled}
          ecoMode={codexState.ecoMode}
          onClose={handleCloseGacha}
        />
      )}

      {activeSynthesis && (
        <SynthesisRitualModal
          set={activeSynthesis}
          codexMusic={codexState.musicEnabled ? musicRef.current : null}
          sfxEnabled={codexState.musicEnabled}
          ecoMode={codexState.ecoMode}
          onComplete={handleSynthesisComplete}
          onClose={() => {
            setActiveSynthesis(null);
            if (codexState.musicEnabled) {
              musicRef.current?.switchZone('history');
            }
          }}
        />
      )}
    </div>
  );
}
export default CodexHub;
