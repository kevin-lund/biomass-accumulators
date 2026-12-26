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
  disabledReason?: string;
  compact?: boolean;
  onClick?: () => void;
  onInspect?: () => void;
  actionSlot?: React.ReactNode;
}

export function CardFrame({
  defId,
  boardUnit,
  gameState,
  playable,
  selected,
  targetable,
  disabledReason,
  compact,
  onClick,
  onInspect,
  actionSlot,
}: CardFrameProps) {
  const def: CardDefinition = cardDef(defId);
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
      stateText = 'Exposed';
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

  // ===== COMPACT ART-FIRST BOARD SPECIMEN TILE =====
  if (compact) {
    const tileClasses = [
      'board-tile',
      silhouetteClass,
      `aspect-tint-${primaryAspect}`,
      selected ? 'selected' : '',
      targetable ? 'targetable' : '',
      stressed ? 'state-stressed' : exerted ? 'state-exerted' : '',
      isDrifting ? 'state-drifting' : '',
      isLurking ? 'state-lurking' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div
        className={tileClasses}
        onClick={onClick ?? onInspect}
        title={`${def.name} (${def.kind}) — ${def.reqLabel}. ${def.rulesText}`}
      >
        <div className="tile-art-wrap">
          <img src={artSrc} alt={def.name} className="tile-art-img" loading="lazy" />
          <div className="tile-art-vignette" />

          {/* Top-left: Aspect coins + State pill */}
          <div className="tile-top-left">
            <AspectCoinGroup aspects={def.aspects} size={17} />
            <span className={`tile-state-chip state-${stateCls}`}>{stateText}</span>
          </div>

          {/* Top-right: Hexagonal Biomass Seal (or Plant Mana) */}
          {!isForce && (def.biomass > 0 || liveBio > 0) && (
            <div className={`bio-hex-seal tile-bio-seal ${stressed ? 'is-stressed' : ''}`} title="Biomass">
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

          {/* Exerted tactile bronze stamp */}
          {exerted && !stressed && <div className="tile-exerted-stamp">EXERTED</div>}

          {/* Stressed wilt overlay banner */}
          {stressed && <div className="tile-stressed-stamp">STRESSED · 0 BIO</div>}

          {/* Bottom-over-art Nameplate + Stat badge */}
          <div className="tile-bottom-bar">
            <div className="tile-title-block">
              <div className="tile-name">{def.name}</div>
              {def.keywords.length > 0 && (
                <div className="tile-keywords">
                  {def.keywords.slice(0, 2).map(kw => (
                    <span key={kw} className="kw-pill">
                      {kw}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {isPrey && (
              <span className="stat-emblem stat-forage" title={`Forage ${liveForage}`}>
                <ForageIcon size={13} />
                <span>{liveForage}</span>
              </span>
            )}
            {isPredator && (
              <span className="stat-emblem stat-threat" title={`Threat ${liveThreat}`}>
                <ThreatIcon size={13} />
                <span>{liveThreat}</span>
              </span>
            )}
            {isPlant && (
              <span className="stat-emblem stat-plant" title={`+${def.manaOutput ?? 1} Mana · Feeds ${def.supportCapacity ?? 1}`}>
                <SproutIcon size={12} />
                <span>
                  +{def.manaOutput ?? 1}M/{def.supportCapacity ?? 1}
                </span>
              </span>
            )}
          </div>
        </div>

        {/* Bottom action / inspect footer strip */}
        <div className="tile-footer">
          <div className="tile-actions">
            {actionSlot ? (
              actionSlot
            ) : (
              <RequirementStrip def={def} />
            )}
          </div>
          {onInspect && (
            <button
              type="button"
              className="tile-inspect-btn"
              title="Inspect full specimen card"
              onClick={e => {
                e.stopPropagation();
                onInspect();
              }}
            >
              i
            </button>
          )}
        </div>
      </div>
    );
  }

  // ===== FULL FRAME 1 ANTIQUE BRASS & SPECIMEN PLAQUE CARD (HAND / FIELD GUIDE / INSPECT) =====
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
      {/* Gilded Canopy Crown ornament on Pack III Megaflora */}
      {isMegaflora && <div className="megaflora-crown" aria-hidden="true" />}

      {/* ZONE 1: Top Brass Header — Cost & Aspect Pips Left · Hex Biomass Seal / Force Ribbon Right */}
      <div className="f1-top-bar">
        <div className="f1-cost-cluster">
          {isPlant ? (
            <span className="f1-cost-coin f1-cost-plant" title="1 Plant play per Generation">
              <SproutIcon size={12} />
              <span>1/G</span>
            </span>
          ) : (
            <span className="f1-cost-coin" title={`${def.manaCost} total Plant Mana`}>
              {def.manaCost}
            </span>
          )}
          <AspectCoinGroup aspects={def.aspectPips} size={18} />
          {def.anyOfPip && def.anyOfPip.length > 0 && (
            <DualChoiceCoin aspects={def.anyOfPip} size={18} />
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
          <AspectCoinGroup aspects={def.aspects} size={17} />
        </div>
        <div className="f1-type-req-row">
          <span className="f1-kind-label">
            {isMegaflora ? 'Megaflora' : def.kind}
          </span>
          <RequirementStrip def={def} />
        </div>
      </div>

      {/* ZONE 4: Field-Journal Parchment Rules Box */}
      <div className="f1-rules-box">
        <p className="f1-rules-text">{def.rulesText}</p>
      </div>

      {/* ZONE 5: Footer — Status / Action Left · Forage / Threat / Plant Output Right */}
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
            <ForageIcon size={14} />
            <span className="stat-num">{liveForage}</span>
          </span>
        )}
        {isPredator && (
          <span className="stat-emblem stat-threat" title={`Threat ${liveThreat}`}>
            <ThreatIcon size={14} />
            <span className="stat-num">{liveThreat}</span>
          </span>
        )}
        {isPlant && (
          <span
            className="stat-emblem stat-plant"
            title={`Produces +${def.manaOutput ?? 1} Mana · Feeds ${def.supportCapacity ?? 1} Prey`}
          >
            <SproutIcon size={13} />
            <span className="stat-num">
              +{def.manaOutput ?? 1}M · Cap {def.supportCapacity ?? 1}
            </span>
          </span>
        )}
      </div>
    </div>
  );
}
