import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BIOLOGISTS, biologistPortraitFocus, biologistPortraitSrc, CARDS } from '../engine/cards';
import type { BiologistDef, PlayerDawnSummary } from '../engine/types';
import { sfx } from '../services/sfx';
import { CardFrame } from './CardFrame';

interface EvolutionCeremonyProps {
  biologistId: BiologistDef['id'];
  epoch: 2 | 3;
  dawn: PlayerDawnSummary;
  animSpeed: number;
  onTriggerDeckRiffle: () => void;
  onComplete: () => void;
}

type CeremonyBeat = 'ability_swap' | 'pack_fan' | 'merge_riffle';

const EPOCH_TITLES: Record<2 | 3, { roman: string; name: string; subtitle: string }> = {
  2: {
    roman: 'II',
    name: 'THRIVING EPOCH',
    subtitle: 'Draw +2/Gen Unlocked · Pack II Injected into Draw Pile · Free Rummage',
  },
  3: {
    roman: 'III',
    name: 'APEX EPOCH',
    subtitle: 'Evolution Pack III Injected into Draw Pile · Climax Titans Enter the Field',
  },
};

export function EvolutionCeremony({
  biologistId,
  epoch,
  dawn,
  animSpeed,
  onTriggerDeckRiffle,
  onComplete,
}: EvolutionCeremonyProps) {
  const [beat, setBeat] = useState<CeremonyBeat>('ability_swap');
  const [portraitFlipped, setPortraitFlipped] = useState(false);
  const [closing, setClosing] = useState(false);
  const completedRef = useRef(false);
  const riffleFiredRef = useRef(false);

  const bio = BIOLOGISTS[biologistId];
  const meta = EPOCH_TITLES[epoch];
  const prevEpoch = (epoch - 1) as 1 | 2;
  const sigCard = CARDS[bio.signatureCardId];
  const isSigEpoch = Boolean(dawn.isSignatureDraw && sigCard);
  const prevLabel = epoch === 2 ? 'Pioneer Epoch (Draw +1/Gen)' : 'Thriving Epoch (Pack II Live)';
  const prevDesc = epoch === 2 ? bio.basePassive.text : 'Pack II ecosystem stabilized — advancing to Climax tier.';
  const nextLabel =
    dawn.newAbilityName ??
    (isSigEpoch ? `★ Signature: ${sigCard.name}` : `Pack ${meta.roman} Unsealed`);
  const nextDesc =
    dawn.newAbilityText ??
    (isSigEpoch ? sigCard.rulesText : `12 Pack ${meta.roman} specimens shuffled into Library · Free Evolution Rummage!`);

  // Pick up to 5 showcase cards from the newly unlocked pack, ensuring the guaranteed card is front & center!
  const showcaseCards = useMemo(() => {
    const added = dawn.packCardIdsAdded.length > 0 ? dawn.packCardIdsAdded : [];
    const seen = new Set<string>();
    const uniques: string[] = [];
    if (dawn.guaranteedPackCardId && CARDS[dawn.guaranteedPackCardId]) {
      seen.add(dawn.guaranteedPackCardId);
      uniques.push(dawn.guaranteedPackCardId);
    }
    for (const id of added) {
      if (CARDS[id] && !seen.has(id)) {
        seen.add(id);
        uniques.push(id);
      }
      if (uniques.length >= 5) break;
    }
    if (uniques.length >= 3 && dawn.guaranteedPackCardId) {
      const rest = uniques.slice(1);
      const mid = Math.floor(rest.length / 2);
      return [...rest.slice(0, mid), uniques[0], ...rest.slice(mid)];
    }
    return uniques;
  }, [dawn.packCardIdsAdded, dawn.guaranteedPackCardId]);

  const finish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setClosing(true);
    window.setTimeout(() => onComplete(), 160);
  };

  useEffect(() => {
    const scale = 1.45 / Math.max(0.4, animSpeed);
    sfx.evolutionFanfare(epoch);

    const tFlip = window.setTimeout(() => {
      setPortraitFlipped(true);
      sfx.cardFlip();
    }, Math.round(420 * scale));

    const t1 = window.setTimeout(() => {
      setBeat('pack_fan');
      sfx.cardFlip();
      window.setTimeout(() => sfx.cardSlide(), Math.round(160 * scale));
    }, Math.round(1350 * scale));

    const t2 = window.setTimeout(() => {
      setBeat('merge_riffle');
      sfx.cardDeal(0);
      if (!riffleFiredRef.current) {
        riffleFiredRef.current = true;
        onTriggerDeckRiffle();
      }
      window.setTimeout(() => sfx.deckRiffle(12), Math.round(160 * scale));
    }, Math.round(2650 * scale));

    const t3 = window.setTimeout(() => {
      finish();
    }, Math.round(3750 * scale));

    return () => {
      window.clearTimeout(tFlip);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [epoch, animSpeed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shuffledCount = isSigEpoch
    ? dawn.packCardIdsAdded.length
    : Math.max(0, dawn.packCardIdsAdded.length - (dawn.guaranteedPackCardId ? 1 : 0));

  return (
    <div
      className={`evolution-ceremony-backdrop beat-${beat} ${closing ? 'is-closing' : ''} ${animSpeed >= 2.5 ? 'is-fast' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={`Epoch ${meta.roman} Evolution Ceremony`}
      id="evolution-ceremony"
    >
      <div className="evo-stage">
        {/* Header Crest */}
        <header className="evo-header">
          <div className="evo-epoch-pill">
            <span className="evo-star">✦</span>
            <span>EPOCH {meta.roman} EVOLUTION</span>
            <span className="evo-star">✦</span>
          </div>
          <h2 className="evo-title">{meta.name}</h2>
          <p className="evo-subtitle">{meta.subtitle}</p>
        </header>

        {/* Beat 1: Biologist Portrait + Epoch Surge / Signature Card Announcement */}
        <section className={`evo-biologist-row ${beat === 'ability_swap' ? 'is-focus' : 'is-docked'}`}>
          <div className={`evo-portrait-frame evo-portrait-flip-stage ${portraitFlipped ? 'is-flipped' : ''}`}>
            <div className="evo-portrait-flipper">
              <div className="evo-portrait-face face-old">
                <img
                  src={biologistPortraitSrc(biologistId, prevEpoch)}
                  alt={`${bio.name} (Epoch ${prevEpoch})`}
                  className="evo-portrait-img"
                  style={{ objectPosition: biologistPortraitFocus(biologistId, prevEpoch) }}
                />
              </div>
              <div className="evo-portrait-face face-new">
                <img
                  src={biologistPortraitSrc(biologistId, epoch)}
                  alt={`${bio.name} (Epoch ${epoch})`}
                  className="evo-portrait-img"
                  style={{ objectPosition: biologistPortraitFocus(biologistId, epoch) }}
                />
              </div>
            </div>
            <div className="evo-portrait-ring" />
            <span className="evo-portrait-badge">
              E·{portraitFlipped ? meta.roman : prevEpoch === 1 ? 'I' : 'II'}
            </span>
          </div>

          <div className="evo-ability-transition">
            <div className="evo-bio-name-row">
              <strong>{bio.name}</strong>
              <span className="evo-refill-upgrade">
                Evolution Surge:{' '}
                <strong>{isSigEpoch ? '★ Guaranteed Signature' : `+1 Pack ${meta.roman} Card`}</strong> ·{' '}
                <strong>Free Rummage</strong>
              </span>
            </div>

            <div className="evo-plaques-row">
              <div className="evo-ability-plaque is-outgoing">
                <span className="evo-plaque-tag">EPOCH {epoch - 1 === 1 ? 'I' : 'II'}</span>
                <strong>{dawn.previousAbilityName ?? prevLabel}</strong>
                <p>{prevDesc}</p>
              </div>
              <div className="evo-swap-arrow" aria-hidden="true">→</div>
              <div className="evo-ability-plaque is-incoming">
                <span className="evo-plaque-tag">
                  {isSigEpoch ? `★ GUARANTEED SIGNATURE · EPOCH ${meta.roman}` : `NEW EPOCH · ${meta.roman}`}
                </span>
                <strong>{nextLabel}</strong>
                <p>{nextDesc}</p>
              </div>
            </div>
          </div>
        </section>

        {/* Beat 2 & 3: Sealed Pack -> Fanned Reveal -> Guaranteed to Hand + Riffle into Deck */}
        <section className={`evo-pack-stage ${beat !== 'ability_swap' ? 'is-revealed' : ''}`}>
          <div className="evo-pack-caption">
            {beat === 'ability_swap' && (
              <span>Unsealing Evolution Pack {meta.roman} ({dawn.packCardIdsAdded.length} new cards)…</span>
            )}
            {beat === 'pack_fan' && (
              <span>
                <strong>Pack {meta.roman} Unsealed!</strong>{' '}
                {isSigEpoch ? `★ ${sigCard.name} joins your Hand` : '1 Guaranteed specimen joins your Hand'} · {shuffledCount} shuffle into Library
              </span>
            )}
            {beat === 'merge_riffle' && (
              <span>
                <strong>+{shuffledCount} Pack {meta.roman} cards riffling into Draw Deck!</strong> · Guaranteed card dealt to Hand
              </span>
            )}
          </div>

          <div className="evo-pack-fan">
            {showcaseCards.map((defId, idx) => {
              const mid = (showcaseCards.length - 1) / 2;
              const offset = idx - mid;
              const isGuaranteed = defId === dawn.guaranteedPackCardId;
              return (
                <div
                  key={`${defId}-${idx}`}
                  className={`evo-fan-card ${isGuaranteed ? 'is-guaranteed' : 'is-shuffle-bound'} ${beat === 'merge_riffle' ? 'is-launching' : ''}`}
                  style={
                    {
                      '--evo-offset': offset,
                      '--evo-delay': `${idx * 55}ms`,
                      zIndex: isGuaranteed ? 15 : 5 + idx,
                    } as React.CSSProperties
                  }
                >
                  {isGuaranteed && (
                    <div className="evo-guaranteed-ribbon">
                      {isSigEpoch ? '★ SIGNATURE TO HAND' : '★ GUARANTEED TO HAND'}
                    </div>
                  )}
                  <div className="evo-card-scale">
                    <CardFrame defId={defId} variant="full" />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <footer className="evo-footer">
          <div className="evo-step-dots" aria-hidden="true">
            <span className={`evo-dot ${beat === 'ability_swap' ? 'is-active' : 'is-done'}`} />
            <span className={`evo-dot ${beat === 'pack_fan' ? 'is-active' : beat === 'merge_riffle' ? 'is-done' : ''}`} />
            <span className={`evo-dot ${beat === 'merge_riffle' ? 'is-active' : ''}`} />
          </div>
          <button
            type="button"
            id="btn-skip-evolution"
            className="evo-skip-btn"
            onClick={() => {
              sfx.brassClick();
              finish();
            }}
          >
            Skip Ceremony →
          </button>
        </footer>
      </div>
    </div>
  );
}
