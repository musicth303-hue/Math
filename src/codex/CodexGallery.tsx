import { useMemo, useState } from 'react';
import { CodexBackdrop, type CodexBackdropZone } from './CodexBackdrop';
import { CodexCardView } from './CodexCardView';
import {
  CODEX_DOMAINS,
  type CodexCard,
  type CodexDomainId,
  type FoilTier,
} from './economyTypes';

export interface CodexGalleryProps {
  cards: readonly CodexCard[];
  ownedHistory: Readonly<Record<string, true>>;
  foilCards?: Readonly<Record<string, FoilTier>>;
  axiom?: number;
  initialDomain?: CodexDomainId;
  ecoMode?: boolean;
  /** Gọi khi đổi tab lĩnh vực để tầng tích hợp nối codexMusic */
  onZoneChange?: (zoneId: CodexBackdropZone) => void;
}

export function CodexGallery({
  cards,
  ownedHistory,
  foilCards = {},
  axiom = 0,
  initialDomain = 'arithmetic',
  ecoMode = false,
  onZoneChange,
}: CodexGalleryProps) {
  const [activeDomain, setActiveDomain] = useState<CodexDomainId>(initialDomain);
  const [heroCard, setHeroCard] = useState<CodexCard | null>(null);
  const [heroFlipped, setHeroFlipped] = useState(false);
  const [flipPulseKey, setFlipPulseKey] = useState(0);

  const domainCounts = useMemo(() => {
    const map = new Map<CodexDomainId, { owned: number; total: number }>();
    for (const d of CODEX_DOMAINS) {
      map.set(d.id, { owned: 0, total: 0 });
    }
    for (const card of cards) {
      const entry = map.get(card.domain);
      if (!entry) continue;
      entry.total += 1;
      if (ownedHistory[card.id]) entry.owned += 1;
    }
    return map;
  }, [cards, ownedHistory]);

  const visibleCards = useMemo(
    () => cards.filter((c) => c.domain === activeDomain),
    [cards, activeDomain]
  );

  const totalOwned = useMemo(
    () => cards.reduce((sum, c) => sum + (ownedHistory[c.id] ? 1 : 0), 0),
    [cards, ownedHistory]
  );

  const handleDomainSelect = (domainId: CodexDomainId) => {
    setActiveDomain(domainId);
    onZoneChange?.(domainId);
  };

  const handleInspect = (card: CodexCard) => {
    setHeroCard(card);
    setHeroFlipped(false);
  };

  const handleToggleHeroFlip = () => {
    setHeroFlipped((prev) => !prev);
    setFlipPulseKey((k) => k + 1);
  };

  const handleCloseHero = () => {
    setHeroCard(null);
    setHeroFlipped(false);
  };

  return (
    <section
      className="mr-codex-root"
      style={{ isolation: 'isolate' }}
      aria-label="The Codex"
    >
      <CodexBackdrop
        zoneId={activeDomain}
        ecoMode={ecoMode}
        flipPulseKey={flipPulseKey}
      />

      <header className="mr-codex-header">
        <div className="mr-codex-header-row">
          <h2 className="mr-codex-title">The Codex</h2>
          <span className="mr-codex-counter">
            {totalOwned} / {cards.length}
          </span>
        </div>

        <div className="mr-codex-tabs" role="tablist" aria-label="Lĩnh vực toán học">
          {CODEX_DOMAINS.map((domain) => {
            const count = domainCounts.get(domain.id) ?? { owned: 0, total: 0 };
            const selected = domain.id === activeDomain;
            return (
              <button
                key={domain.id}
                type="button"
                role="tab"
                className="mr-codex-tab"
                aria-selected={selected}
                onClick={() => handleDomainSelect(domain.id)}
              >
                <span>{domain.label}</span>
                <span className="mr-codex-tab-count">
                  {count.owned}/{count.total}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      <div className="mr-codex-grid" role="list">
        {visibleCards.map((card) => (
          <div key={card.id} className="mr-codex-grid-item" role="listitem">
            <CodexCardView
              card={card}
              owned={Boolean(ownedHistory[card.id])}
              foilTier={foilCards[card.id] ?? 0}
              axiomProgress={axiom}
              variant="grid"
              onInspect={handleInspect}
            />
          </div>
        ))}
      </div>

      {heroCard && (
        <div
          className="mr-codex-modal"
          role="dialog"
          aria-modal="true"
          aria-label={`Kiểm tra thẻ ${heroCard.title}`}
        >
          <CodexCardView
            card={heroCard}
            owned={Boolean(ownedHistory[heroCard.id])}
            foilTier={foilCards[heroCard.id] ?? 0}
            axiomProgress={axiom}
            variant="hero"
            flipped={heroFlipped}
            onToggleFlip={handleToggleHeroFlip}
          />

          <div className="mr-codex-modal-actions">
            <button
              type="button"
              className="mr-codex-flip-btn"
              style={{ minWidth: '48px', minHeight: '48px' }}
              aria-label={heroFlipped ? 'Lật về mặt trước' : 'Lật xem mặt sau'}
              aria-pressed={heroFlipped}
              onClick={handleToggleHeroFlip}
            >
              {heroFlipped ? 'Mặt trước' : 'Mặt sau'}
            </button>
            <button
              type="button"
              className="mr-codex-close-btn"
              aria-label="Đóng cửa sổ chi tiết"
              onClick={handleCloseHero}
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
