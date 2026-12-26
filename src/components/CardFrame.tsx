import React from 'react';
import { cardDef, getOrganismBiomass } from '../engine/engine';
import type { Aspect, BoardOrganism, CardDefinition, GameState } from '../engine/types';
import {
  AspectCoinGroup,
  DualChoiceCoin,
  ForageIcon,
  RequirementStrip,
  SproutIcon,
  ThreatIcon,
} from './Icons';

const TIER_ROMAN: Record<number, string> = { 1: 'I', 2: 'II', 3: 'III' };

export function AspectBadges({ aspects, size = 19 }: { aspects: Aspect[]; size?: number }) {
  return <AspectCoinGroup aspects={aspects} size={size} />;
}

interface CardFrameProps {
  defId: string;
  boardUnit?: BoardOrganism;
  gameState?: GameState;
  playable?: boolean;
  selected?: boolean;
  targetable?: boolean;
  unfedWarning?: boolean;
  animClass?: string;
  disabledReason?: string;
  compact?: boolean;
  variant?: 'full' | 'fauna' | 'flora';
  onClick?: () => void;
  onInspect?: () => void;
  onHoverUnit?: (payload: { defId: string; boardUnit?: BoardOrganism } | null) => void;
  actionSlot?: React.ReactNode;
}

export function CardFrame({
  defId,
  boardUnit,
  gameState,
  playable,
  selected,
  targetable,
  unfedWarning,
  animClass,
  disabledReason,
  compact,
  variant,
  onClick,
  onInspect,
  onHoverUnit,
  actionSlot,
}: CardFrameProps) {
  const def: CardDefinition = cardDef(defId);
  const resolvedVariant: 'full' | 'fauna' | 'flora' =
    variant ?? (compact ? (def.kind === 'Plant' ? 'flora' : 'fauna') : 'full');

  const stressed = boardUnit?.stressed ?? false;
  const exerted = boardUnit?.exerted ?? false;
  const isDrifting = boardUnit?.location.zone === 'drift' && !stressed;
  const isLurking = Boolean(boardUnit?.faceDown) && !stressed;
  const isExposed = boardUnit?.location.zone === 'niche' && !stressed && !isLurking;
  const liveBio = boardUnit && gameState ? getOrganismBiomass(gameState, boardUnit) : def.biomass;

  const isPlant = def.kind === 'Plant';
  const isMegaflora = isPlant && def.tier === 3;
  const isPrey = def.kind === 'Prey';
  const isPredator = def.kind === 'Predator';
  const isForce = def.kind === 'Event' || def.kind === 'Weather' || def.kind === 'Adaptation';

  const silhouetteClass = isPlant
    ? isMegaflora
      ? 'frame-plant frame-megaflora'
      : 'frame-plant'
    : isPrey
      ? 'frame-prey'
      : isPredator
        ? 'frame-predator'
        : 'frame-force';

  const primaryAspect = def.aspects[0] ?? 'N';
  const artSrc = `/art/cards/${def.id}.webp`;

  const liveForage = (def.forage ?? 0) + (boardUnit?.tempForage ?? 0);
  const liveThreat =
    ((def.threat ?? 0) + (boardUnit?.tempThreat ?? 0)) * (boardUnit?.doubleThreatThisDusk ? 2 : 1);

  let stateText = 'Ready';
  let stateCls = 'ready';
  if (boardUnit) {
    if (stressed) {
      stateText = 'Stressed';
      stateCls = 'stressed';
    } else if (isDrifting) {
      stateText = 'Drifting';
      stateCls = 'drifting';
    } else if (isLurking) {
      stateText = 'Lurking';
      stateCls = 'lurking';
    } else if (isExposed) {
      stateText = 'In Niche';
      stateCls = 'exposed';
    } else if (exerted) {
      stateText = 'Exerted';
      stateCls = 'exerted';
    } else {
      stateText = isPlant ? 'Ready' : 'Sheltered';
      stateCls = 'ready';
    }
  } else if (disabledReason) {
    stateText = disabledReason;
    stateCls = 'muted';
  }

  const hoverHandlers = onHoverUnit
    ? {
        onMouseEnter: () => onHoverUnit({ defId, boardUnit }),
        onMouseLeave: () => onHoverUnit(null),
      }
    : {};

  // ===== VARIANT 1: COMPACT FLORA BED BOTANICAL PLATE =====
  if (resolvedVariant === 'flora') {
    const cap = def.supportCapacity ?? 1;
    const manaOut = def.manaOutput ?? 1;
    const plateClasses = [
      'flora-plate',
      isMegaflora ? 'is-megaflora' : '',
      `aspect-tint-${primaryAspect}`,
      targetable ? 'targetable' : '',
      selected ? 'selected' : '',
      stressed ? 'state-stressed' : exerted ? 'state-exerted' : 'state-ready',
      animClass ?? '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div
        className={plateClasses}
        onClick={onClick ?? onInspect}
        onContextMenu={e => {
          if (onInspect) {
            e.preventDefault();
            onInspect();
          }
        }}
        {...hoverHandlers}
        title={`${def.name} · +${manaOut} Mana · Feeds ${cap} Prey · ${def.rulesText}`}
      >
        {isMegaflora && <div className="flora-crown-pip" aria-hidden="true" />}
        <img src={artSrc} alt={def.name} className="flora-plate-img" loading="lazy" />
        <div className="flora-plate-scrim" />

        <div className="flora-plate-top">
          <AspectCoinGroup aspects={def.aspects} size={15} />
          <div className="flora-badges-right">
            {liveBio > 0 && !stressed && (
              <span className="flora-bio-chip" title={`${liveBio} Healthy Biomass`}>
                {liveBio}B
              </span>
            )}
            <span
              className={`flora-mana-crystal ${stressed ? 'is-stressed' : exerted ? 'is-exerted' : 'is-ready'}`}
              title={stressed ? 'Stressed (0 Mana, 0 Food)' : exerted ? 'Exerted this Gen' : `Ready (+${manaOut} Mana)`}
            >
              {stressed ? '✕' : exerted ? 'EX' : `+${manaOut}M`}
            </span>
          </div>
        </div>

        <div className="flora-plate-bottom">
          <span className="flora-plate-name">{def.name}</span>
          <span className="flora-cap-pips" title={`Food Supply Capacity: ${cap}`}>
            {Array.from({ length: cap }).map((_, i) => (
              <span key={i} className={`cap-dot ${stressed ? 'is-dead' : ''}`} />
            ))}
          </span>
        </div>
      </div>
    );
  }

  // ===== VARIANT 2: COMPACT ART-FIRST FAUNA SPECIMEN TILE =====
  if (resolvedVariant === 'fauna') {
    const tileClasses = [
      'fauna-tile',
      silhouetteClass,
      `aspect-tint-${primaryAspect}`,
      selected ? 'selected' : '',
      targetable ? 'targetable' : '',
      unfedWarning && !stressed ? 'is-unfed' : '',
      stressed ? 'state-stressed' : exerted ? 'state-exerted' : '',
      isDrifting ? 'state-drifting' : '',
      isLurking ? 'state-lurking' : '',
      isExposed ? 'state-exposed' : '',
      animClass ?? '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div
        className={tileClasses}
        onClick={onClick ?? onInspect}
        onContextMenu={e => {
          if (onInspect) {
            e.preventDefault();
            onInspect();
          }
        }}
        {...hoverHandlers}
        title={`${def.name} (${def.kind}) — ${def.reqLabel}. ${def.rulesText}`}
      >
        <div className="fauna-art-wrap">
          <img src={artSrc} alt={def.name} className="fauna-art-img" loading="lazy" />
          <div className="fauna-art-scrim" />

          {/* Top-Left: Aspect Coins + State / Unfed Warning */}
          <div className="fauna-top-left">
            <AspectCoinGroup aspects={def.aspects} size={15} />
            {stateCls !== 'ready' && (
              <span className={`tile-state-chip state-${stateCls}`}>{stateText}</span>
            )}
            {unfedWarning && !stressed && (
              <span
                className="unfed-warning-pip"
                title={`Food Chain Warning: currently lacks Dawn food support (${def.reqLabel})!`}
              >
                !
              </span>
            )}
          </div>

          {/* Top-Right: Hexagonal Biomass Seal */}
          {!isForce && (def.biomass > 0 || liveBio > 0) && (
            <div className={`bio-hex-seal fauna-bio-seal ${stressed ? 'is-stressed' : ''}`} title="Biomass">
              {stressed ? (
                <span className="bio-hex-val">
                  <s>{def.biomass}</s> 0
                </span>
              ) : (
                <span className="bio-hex-val">{liveBio}</span>
              )}
              <span className="bio-hex-lbl">BIO</span>
            </div>
          )}

          {exerted && !stressed && <div className="tile-exerted-stamp">EXERTED</div>}
          {stressed && <div className="tile-stressed-stamp">STRESSED</div>}

          {/* Floating quick action buttons directly over card when playable */}
          {actionSlot && <div className="fauna-action-overlay">{actionSlot}</div>}

          {/* Bottom Nameplate + Forage / Threat Emblem */}
          <div className="fauna-bottom-bar">
            <div className="fauna-title-col">
              <div className="fauna-name">{def.name}</div>
              {def.keywords.length > 0 && (
                <div className="fauna-kws">
                  {def.keywords.slice(0, 2).map(kw => (
                    <span key={kw} className="kw-pill">
                      {kw}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {isPrey && (
              <span className="stat-emblem stat-forage stat-mini" title={`Forage ${liveForage}`}>
                <ForageIcon size={11} />
                <span>{liveForage}</span>
              </span>
            )}
            {isPredator && (
              <span className="stat-emblem stat-threat stat-mini" title={`Threat ${liveThreat}`}>
                <ThreatIcon size={11} />
                <span>{liveThreat}</span>
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ===== VARIANT 3: FULL FRAME 1 ANTIQUE BRASS & SPECIMEN PLAQUE CARD =====
  const classes = [
    'f1-card',
    silhouetteClass,
    `aspect-tint-${primaryAspect}`,
    playable ? 'playable' : '',
    selected ? 'selected' : '',
    targetable ? 'targetable' : '',
    stressed ? 'state-stressed' : exerted ? 'state-exerted' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} onClick={onClick} title={disabledReason || def.rulesText}>
      {isMegaflora && <div className="megaflora-crown" aria-hidden="true" />}

      {/* ZONE 1: Top Brass Header */}
      <div className="f1-top-bar">
        <div className="f1-cost-cluster">
          {isPlant ? (
            <span className="f1-cost-coin f1-cost-plant" title="1 Plant play per Generation">
              <SproutIcon size={11} />
              <span>1/G</span>
            </span>
          ) : (
            <span className="f1-cost-coin" title={`${def.manaCost} total Plant Mana`}>
              {def.manaCost}
            </span>
          )}
          <AspectCoinGroup aspects={def.aspectPips} size={17} />
          {def.anyOfPip && def.anyOfPip.length > 0 && (
            <DualChoiceCoin aspects={def.anyOfPip} size={17} />
          )}
          <span className="f1-tier-numeral" title={`Succession Pack ${TIER_ROMAN[def.tier]}`}>
            {TIER_ROMAN[def.tier]}
          </span>
        </div>

        {!isForce ? (
          <div className={`bio-hex-seal ${stressed ? 'is-stressed' : ''}`} title="Biomass Value">
            {stressed ? (
              <span className="bio-hex-val">
                <s>{def.biomass}</s> 0
              </span>
            ) : (
              <span className="bio-hex-val">{liveBio}</span>
            )}
            <span className="bio-hex-lbl">BIO</span>
          </div>
        ) : (
          <span className={`f1-force-ribbon ribbon-${def.kind.toLowerCase()}`}>{def.kind}</span>
        )}
      </div>

      {/* ZONE 2: Silhouette-Shaped Artwork Window */}
      <div className="f1-art-stage">
        <div className="f1-art-window">
          <img src={artSrc} alt={def.name} className="f1-art-img" loading="lazy" />
          {isForce && (
            <>
              <span className="porthole-rivet r-tl" aria-hidden="true" />
              <span className="porthole-rivet r-tr" aria-hidden="true" />
              <span className="porthole-rivet r-bl" aria-hidden="true" />
              <span className="porthole-rivet r-br" aria-hidden="true" />
            </>
          )}
        </div>
      </div>

      {/* ZONE 3: Engraved Specimen Nameplate + Icon-Only Requirement Strip */}
      <div className="f1-plaque-mid">
        <div className="f1-name-row">
          <span className="f1-card-name">{def.name}</span>
          <AspectCoinGroup aspects={def.aspects} size={16} />
        </div>
        <div className="f1-type-req-row">
          <span className="f1-kind-label">{isMegaflora ? 'Megaflora' : def.kind}</span>
          <RequirementStrip def={def} />
        </div>
      </div>

      {/* ZONE 4: Field-Journal Parchment Rules Box */}
      <div className="f1-rules-box">
        <p className="f1-rules-text">{def.rulesText}</p>
      </div>

      {/* ZONE 5: Footer */}
      <div className="f1-footer">
        <div className="f1-footer-left">
          {actionSlot ? (
            actionSlot
          ) : (
            <span className={`f1-status-text state-${stateCls}`}>{stateText}</span>
          )}
        </div>

        {isPrey && (
          <span className="stat-emblem stat-forage" title={`Forage ${liveForage}`}>
            <ForageIcon size={13} />
            <span className="stat-num">{liveForage}</span>
          </span>
        )}
        {isPredator && (
          <span className="stat-emblem stat-threat" title={`Threat ${liveThreat}`}>
            <ThreatIcon size={13} />
            <span className="stat-num">{liveThreat}</span>
          </span>
        )}
        {isPlant && (
          <span
            className="stat-emblem stat-plant"
            title={`Produces +${def.manaOutput ?? 1} Mana · Feeds ${def.supportCapacity ?? 1} Prey`}
          >
            <SproutIcon size={12} />
            <span className="stat-num">
              +{def.manaOutput ?? 1}M · Cap {def.supportCapacity ?? 1}
            </span>
          </span>
        )}
      </div>
    </div>
  );
}
