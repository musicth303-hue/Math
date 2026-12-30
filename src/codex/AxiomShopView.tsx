import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  formatCountdownMs,
  getMsUntilNextMondayUtc,
  type CodexCatalogCard,
} from './codexCatalog';
import { RARITY_GLYPHS, RARITY_LABELS } from './CodexCardView';
import { codexSfx } from './codexSfx';
import { getPityRates } from './economyEngine';
import {
  BASE_PACK_RATES,
  CODEX_DOMAINS,
  PACK_CONFIG,
  PITY_CONFIG,
  STREAK_FREEZE_CONFIG,
  type CodexDomainId,
  type EconomyState,
  type PackType,
  type QuestItem,
  type QuestPeriod,
} from './economyTypes';

const RARITY_COLOR_MAP: Record<string, string> = {
  common: '#A8B0BC',
  rare: '#9CC2DC',
  epic: '#D8BF8E',
  mythic: '#E8BC7A',
};

const TEAR_THRESHOLD_PX = 140;

export interface AxiomShopViewProps {
  economy: EconomyState;
  catalog: readonly CodexCatalogCard[];
  onBuyOffer: (cardId: string) => void;
  onOpenPack: (packType: PackType, themeDomain?: CodexDomainId) => void;
  onClaimQuest: (period: QuestPeriod, questId: string) => void;
  onRerollQuest: (period: QuestPeriod, questId: string) => void;
  onBuyStreakFreeze: () => void;
  notice?: string | null;
  sfxEnabled?: boolean;
  ecoMode?: boolean;
}

export function AxiomShopView({
  economy,
  catalog,
  onBuyOffer,
  onOpenPack,
  onClaimQuest,
  onRerollQuest,
  onBuyStreakFreeze,
  notice,
  sfxEnabled = true,
  ecoMode = false,
}: AxiomShopViewProps) {
  const [selectedDomain, setSelectedDomain] = useState<CodexDomainId>('arithmetic');
  const [countdownMs, setCountdownMs] = useState(() => getMsUntilNextMondayUtc());
  const [tearProgressPx, setTearProgressPx] = useState(0);
  const [tearPackType, setTearPackType] = useState<PackType>('standard');

  const tearRef = useRef<{ active: boolean; pointerId: number | null; startX: number }>({
    active: false,
    pointerId: null,
    startX: 0,
  });

  useEffect(() => {
    const id = setInterval(() => {
      setCountdownMs(getMsUntilNextMondayUtc());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const catalogMap = useMemo(
    () => new Map(catalog.map((c) => [c.id, c])),
    [catalog]
  );

  const pitySnapshot = useMemo(() => getPityRates(economy.pity), [economy.pity]);

  const activePackCost = PACK_CONFIG[tearPackType].costLux;
  const canAffordActivePack = economy.lux >= activePackCost;

  const syncSfxPrefs = () => {
    codexSfx.setEnabled(sfxEnabled);
    codexSfx.setEcoMode(ecoMode);
  };

  const handleTearPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!canAffordActivePack) {
      if (sfxEnabled) {
        syncSfxPrefs();
        codexSfx.playUiTick('error');
      }
      return;
    }
    tearRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
    };
    setTearProgressPx(0);
    codexSfx.resetTearState();
    if (sfxEnabled) {
      syncSfxPrefs();
      codexSfx.playTearProgress(0.02);
    }
  };

  const handleTearPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = tearRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    const dx = Math.max(0, e.clientX - st.startX);
    setTearProgressPx(Math.min(dx, TEAR_THRESHOLD_PX));
    if (dx > 0 && dx < TEAR_THRESHOLD_PX && sfxEnabled) {
      syncSfxPrefs();
      codexSfx.playTearProgress(dx / TEAR_THRESHOLD_PX);
    }
    if (dx >= TEAR_THRESHOLD_PX) {
      tearRef.current = { active: false, pointerId: null, startX: 0 };
      setTearProgressPx(0);
      codexSfx.resetTearState();
      onOpenPack(tearPackType, tearPackType === 'theme' ? selectedDomain : undefined);
    }
  };

  const resetTear = () => {
    tearRef.current = { active: false, pointerId: null, startX: 0 };
    setTearProgressPx(0);
    codexSfx.resetTearState();
  };

  const renderQuestRow = (period: QuestPeriod, quest: QuestItem, rerollsRemaining: number) => {
    const ratio = Math.min(1, quest.progress / Math.max(1, quest.target));
    const canClaim = !quest.claimed && quest.progress >= quest.target;
    return (
      <div key={quest.id} className="mr-codex-quest-row">
        <div className="mr-codex-quest-main">
          <div className="mr-codex-quest-title-row">
            <span className="mr-codex-card-title">{quest.title}</span>
            <span className="mr-codex-quest-reward">+{quest.rewardLux} Lux</span>
          </div>
          <p className="mr-codex-card-hook">{quest.description}</p>
          <div className="mr-codex-shard-track">
            <div
              className="mr-codex-shard-fill"
              style={{
                width: `${Math.round(ratio * 100)}%`,
                background: quest.claimed ? 'var(--state-success)' : 'var(--rarity-mythic)',
              }}
            />
          </div>
          <span className="mr-codex-shard-label">
            {quest.progress}/{quest.target} {quest.claimed ? '· Đã nhận' : ''}
          </span>
        </div>

        <div className="mr-codex-quest-actions">
          {canClaim ? (
            <button
              type="button"
              className="mr-codex-small-btn is-primary"
              onClick={() => onClaimQuest(period, quest.id)}
            >
              Nhận
            </button>
          ) : !quest.claimed && rerollsRemaining > 0 ? (
            <button
              type="button"
              className="mr-codex-small-btn"
              onClick={() => onRerollQuest(period, quest.id)}
            >
              Đổi
            </button>
          ) : (
            <span className="mr-codex-quest-done">{quest.claimed ? '✓' : '…'}</span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mr-codex-shop" aria-label="Axiom Shop trên nền Astrolabe Vernier">
      {notice && (
        <div className="mr-codex-notice" role="status">
          {notice}
        </div>
      )}

      {/* 1. Sealed Specimen Folio — Gacha Pack Drawer */}
      <section className="mr-codex-panel" aria-label="Sealed Specimen Folio">
        <div className="mr-codex-panel-head">
          <div style={{ minWidth: 0 }}>
            <h3 className="mr-codex-panel-title">Sealed Specimen Folio</h3>
            <p className="mr-codex-panel-sub mr-codex-pack-sub">
              <span>5 thẻ / gói</span>
              <span aria-hidden="true"> · </span>
              <span className="mr-codex-nowrap">ô thứ 5 đảm bảo Hiếm+</span>
            </p>
          </div>
          <span className="mr-codex-tabular-pill">
            Bảo hiểm M: {economy.pity.mythicCounter}/{PITY_CONFIG.mythicHard}
          </span>
        </div>

        <div className="mr-codex-pack-selector" role="tablist" aria-label="Chọn loại gói">
          <button
            type="button"
            role="tab"
            aria-selected={tearPackType === 'standard'}
            className="mr-codex-pack-tab"
            onClick={() => {
              setTearPackType('standard');
              if (sfxEnabled) {
                syncSfxPrefs();
                codexSfx.playUiTick('select');
              }
            }}
          >
            <span>Standard Folio</span>
            <strong className="mr-codex-tabular">{PACK_CONFIG.standard.costLux} Lux</strong>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tearPackType === 'theme'}
            className="mr-codex-pack-tab"
            onClick={() => {
              setTearPackType('theme');
              if (sfxEnabled) {
                syncSfxPrefs();
                codexSfx.playUiTick('select');
              }
            }}
          >
            <span>Theme Folio (7×)</span>
            <strong className="mr-codex-tabular">{PACK_CONFIG.theme.costLux} Lux</strong>
          </button>
        </div>

        {tearPackType === 'theme' && (
          <div className="mr-codex-domain-chips" aria-label="Chọn lĩnh vực gói Theme">
            {CODEX_DOMAINS.map((d) => (
              <button
                key={d.id}
                type="button"
                className="mr-codex-domain-chip"
                aria-pressed={selectedDomain === d.id}
                onClick={() => {
                  setSelectedDomain(d.id);
                  if (sfxEnabled) {
                    syncSfxPrefs();
                    codexSfx.playUiTick('select');
                  }
                }}
              >
                {d.label}
              </button>
            ))}
          </div>
        )}

        {/* Horizontal 48px tear strip: touch-action: pan-x ONLY on this strip */}
        {(() => {
          const tearRatio = Math.max(0, Math.min(1, tearProgressPx / TEAR_THRESHOLD_PX));
          const thumbShiftPx = Math.round(tearRatio * 140);
          return (
            <div
              className={`mr-codex-tear-strip${!canAffordActivePack ? ' is-disabled' : ''}${tearProgressPx > 4 ? ' is-dragging' : ''}`}
              style={{
                minHeight: '48px',
                height: '48px',
                touchAction: 'pan-x',
              }}
              role="slider"
              aria-label="Kéo ngang để xé niêm phong gói thẻ"
              aria-valuemin={0}
              aria-valuemax={TEAR_THRESHOLD_PX}
              aria-valuenow={Math.round(tearProgressPx)}
              aria-disabled={!canAffordActivePack}
              tabIndex={0}
              onPointerDown={handleTearPointerDown}
              onPointerMove={handleTearPointerMove}
              onPointerUp={resetTear}
              onPointerCancel={resetTear}
              onPointerLeave={resetTear}
            >
              <div
                className="mr-codex-tear-fill"
                style={{
                  transform: `scaleX(${tearRatio})`,
                }}
              />
              <span
                className="mr-codex-tear-thumb"
                aria-hidden="true"
                style={{
                  transform: `translate3d(${thumbShiftPx}px, 0, 0)`,
                }}
              >
                ▸▸
              </span>
              <span className="mr-codex-tear-label">
                {canAffordActivePack
                  ? tearProgressPx > 12
                    ? 'Đang xé niêm phong…'
                    : `Kéo để xé · ${activePackCost} Lux`
                  : `Cần thêm ${activePackCost - economy.lux} Lux`}
              </span>
            </div>
          );
        })()}

        {/* Accessible 1-tap alternative */}
        <div className="mr-codex-pack-actions">
          <button
            type="button"
            className="mr-codex-primary-btn"
            disabled={!canAffordActivePack}
            onClick={() =>
              onOpenPack(tearPackType, tearPackType === 'theme' ? selectedDomain : undefined)
            }
          >
            Mở 1 chạm · {activePackCost} Lux
          </button>
        </div>
      </section>

      {/* 2. Weekly Exchange Desk */}
      <section className="mr-codex-panel" aria-label="Quầy đổi hàng tuần">
        <div className="mr-codex-panel-head">
          <div>
            <h3 className="mr-codex-panel-title">Quầy đổi hàng tuần</h3>
            <p className="mr-codex-panel-sub">Đổi thẳng thẻ chọn lọc, không phụ thuộc may rủi</p>
          </div>
          <span
            className="mr-codex-tabular-pill"
            style={{ fontVariantNumeric: 'tabular-nums' }}
            aria-label="Thời gian làm mới cửa hàng"
          >
            {formatCountdownMs(countdownMs)}
          </span>
        </div>

        <div className="mr-codex-offers-list">
          {economy.shop.offers.map((offer) => {
            const card = catalogMap.get(offer.cardId);
            const ownedOrBought = offer.purchased || Boolean(economy.ownedHistory[offer.cardId]);
            const canBuy = !offer.purchased && economy.lux >= offer.priceLux;
            const rarityColor = RARITY_COLOR_MAP[offer.rarity] ?? '#ECEAE4';

            return (
              <div key={offer.cardId} className="mr-codex-offer-card">
                <div className="mr-codex-offer-meta">
                  <span style={{ color: rarityColor, fontSize: '0.7rem', fontWeight: 700 }}>
                    {RARITY_GLYPHS[offer.rarity]} {RARITY_LABELS[offer.rarity]}
                  </span>
                  <h4 className="mr-codex-card-title">{card?.title ?? offer.cardId}</h4>
                  <p className="mr-codex-card-hook">{card?.frontHook ?? ''}</p>
                </div>

                <div className="mr-codex-offer-action">
                  {ownedOrBought ? (
                    <span className="mr-codex-owned-stamp">ĐÃ SỞ HỮU</span>
                  ) : (
                    <button
                      type="button"
                      className="mr-codex-small-btn is-primary"
                      disabled={!canBuy}
                      onClick={() => onBuyOffer(offer.cardId)}
                    >
                      {offer.priceLux} Lux
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Drop-rate Transparency Table */}
      <section className="mr-codex-panel" aria-label="Bảng minh bạch tỷ lệ rơi">
        <div className="mr-codex-panel-head">
          <h3 className="mr-codex-panel-title">Tỷ lệ rơi (p)</h3>
          <span className="mr-codex-tabular-pill">
            Gói đã mở: {economy.pity.packsOpened}
          </span>
        </div>

        <table className="mr-codex-rate-table">
          <thead>
            <tr>
              <th>Bậc</th>
              <th>Cơ bản</th>
              <th>Hiện tại (ô 5)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ color: '#A8B0BC' }}>● Thường</td>
              <td>{(BASE_PACK_RATES.common * 100).toFixed(1)}%</td>
              <td>0.0%</td>
            </tr>
            <tr>
              <td style={{ color: '#9CC2DC' }}>◆ Hiếm</td>
              <td>{(BASE_PACK_RATES.rare * 100).toFixed(1)}%</td>
              <td>
                {Math.max(
                  0,
                  (1 - pitySnapshot.epicRate - pitySnapshot.mythicRate) * 100
                ).toFixed(1)}
                %
              </td>
            </tr>
            <tr>
              <td style={{ color: '#D8BF8E' }}>◈ Sử thi</td>
              <td>{(BASE_PACK_RATES.epic * 100).toFixed(1)}%</td>
              <td>{(pitySnapshot.epicRate * 100).toFixed(1)}%</td>
            </tr>
            <tr>
              <td style={{ color: '#E8BC7A' }}>✦ Thần thoại</td>
              <td>{(BASE_PACK_RATES.mythic * 100).toFixed(1)}%</td>
              <td>{(pitySnapshot.mythicRate * 100).toFixed(1)}%</td>
            </tr>
          </tbody>
        </table>
        <p className="mr-codex-panel-sub">
          Bảo hiểm tân thủ: chắc chắn 1 Thần thoại trong {PITY_CONFIG.novicePacks} gói đầu ·
          Sử thi mềm từ gói {PITY_CONFIG.epicSoftStart} (cứng {PITY_CONFIG.epicHard}) ·
          Thần thoại mềm từ gói {PITY_CONFIG.mythicSoftStart} (cứng {PITY_CONFIG.mythicHard}).
        </p>
      </section>

      {/* 4. Quests & Streak Freeze */}
      <section className="mr-codex-panel" aria-label="Nhiệm vụ và Streak Freeze">
        <div className="mr-codex-panel-head">
          <div>
            <h3 className="mr-codex-panel-title">Nhiệm vụ &amp; Streak Freeze</h3>
            <p className="mr-codex-panel-sub">
              Chuỗi hiện tại: {economy.streak.currentStreak} ngày · Kỷ lục: {economy.streak.longestStreak}
            </p>
          </div>
          <span className="mr-codex-tabular-pill">
            ❄ {economy.streak.freezes}/{STREAK_FREEZE_CONFIG.maxFreezes}
          </span>
        </div>

        <div className="mr-codex-freeze-bar">
          <div>
            <strong className="mr-codex-card-title">Đóng băng chuỗi (Streak Freeze)</strong>
            <p className="mr-codex-card-hook">
              Tự bảo vệ chuỗi khi lỡ 1 ngày · tối đa 1 lần/tuần
            </p>
          </div>
          <button
            type="button"
            className="mr-codex-small-btn is-primary"
            disabled={
              economy.streak.freezes >= STREAK_FREEZE_CONFIG.maxFreezes ||
              economy.streak.weeklyFreezePurchased ||
              economy.lux < STREAK_FREEZE_CONFIG.buyCostLux
            }
            onClick={onBuyStreakFreeze}
          >
            {economy.streak.freezes >= STREAK_FREEZE_CONFIG.maxFreezes
              ? 'Đã đầy'
              : economy.streak.weeklyFreezePurchased
                ? 'Đã mua tuần này'
                : `${STREAK_FREEZE_CONFIG.buyCostLux} Lux`}
          </button>
        </div>

        <div className="mr-codex-quest-group">
          <h4 className="mr-codex-quest-heading">Nhiệm vụ ngày</h4>
          {economy.quests.daily.map((q) =>
            renderQuestRow('daily', q, economy.quests.dailyRerollsRemaining)
          )}
        </div>

        <div className="mr-codex-quest-group">
          <h4 className="mr-codex-quest-heading">Nhiệm vụ tuần</h4>
          {economy.quests.weekly.map((q) =>
            renderQuestRow('weekly', q, economy.quests.weeklyRerollsRemaining)
          )}
        </div>
      </section>
    </div>
  );
}
