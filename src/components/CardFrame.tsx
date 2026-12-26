import React from 'react';
import { cardDef, getOrganismBiomass } from '../engine/engine';
import type { Aspect, BoardOrganism, CardDefinition, GameState } from '../engine/types';

const TIER_ROMAN: Record<number, string> = { 1: 'I', 2: 'II', 3: 'III' };

export function AspectBadges({ aspects }: { aspects: Aspect[] }) {
  if (aspects.length === 0) return null;
  return (
    <span style={{ display: 'inline-flex', gap: 3 }}>
      {aspects.map((a, i) => (
        <span key={`${a}-${i}`} className={`aspect-badge aspect-${a}`}>
          {a}
        </span>
      ))}
    </span>
  );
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
  actionSlot,
}: CardFrameProps) {
  const def: CardDefinition = cardDef(defId);
  const stressed = boardUnit?.stressed ?? false;
  const exerted = boardUnit?.exerted ?? false;
  const liveBio = boardUnit && gameState ? getOrganismBiomass(gameState, boardUnit) : def.biomass;

  const classes = [
    'card-frame',
    playable ? 'playable' : '',
    selected ? 'selected' : '',
    targetable ? 'targetable' : '',
    stressed ? 'stressed' : exerted ? 'exerted' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const isPlant = def.kind === 'Plant';
  const isForce = def.kind === 'Event' || def.kind === 'Weather' || def.kind === 'Adaptation';

  let stateText = 'Ready';
  let stateCls = '';
  if (boardUnit) {
    if (stressed) {
      stateText = 'Stressed';
      stateCls = 'stressed';
    } else if (boardUnit.location.zone === 'drift') {
      stateText = 'Drifting';
      stateCls = 'exposed';
    } else if (boardUnit.location.zone === 'niche') {
      stateText = boardUnit.faceDown ? 'Lurking' : 'Exposed';
      stateCls = 'exposed';
    } else if (exerted) {
      stateText = 'Exerted';
      stateCls = 'exerted';
    } else {
      stateText = isPlant ? 'Ready Mana' : 'Sheltered';
    }
  } else if (disabledReason) {
    stateText = disabledReason;
  }

  return (
    <div
      className={classes}
      onClick={onClick}
      title={disabledReason || def.rulesText}
      style={compact ? { minHeight: 136 } : undefined}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {/* Top-Left: Cost | Aspect Pips + Tier · Top-Right: Biomass or Subtype */}
        <div className="card-top">
          <div className="card-cost-group">
            <span className="cost-pill">{isPlant ? '1/Gen' : def.manaCost}</span>
            <AspectBadges aspects={def.aspectPips} />
            {def.anyOfPip && def.anyOfPip.length > 0 && (
              <span className="tier-pill">{def.anyOfPip.join('/')}</span>
            )}
            <span className="tier-pill">{TIER_ROMAN[def.tier]}</span>
          </div>

          {!isForce ? (
            <span className={`biomass-pill ${stressed ? 'zero-stressed' : ''}`}>
              {stressed ? (
                <>
                  <span style={{ textDecoration: 'line-through', opacity: 0.7 }}>{def.biomass}</span> 0 Bio
                </>
              ) : (
                `${liveBio} Bio`
              )}
            </span>
          ) : (
            <span className="stage-tag">{def.kind}</span>
          )}
        </div>

        {/* Mid-Banner: Name · Type & Aspects · Unified Requirement Strip */}
        <div className="card-mid">
          <div className="card-title-row">
            <span className="card-name">{def.name}</span>
            <AspectBadges aspects={def.aspects} />
          </div>
          <div className="card-meta">
            {def.kind}
            {def.supportCapacity && def.supportCapacity > 1 ? ` · Abundant ${def.supportCapacity}` : ''}
            {isPlant && (def.manaOutput ?? 1) > 1 ? ` · +${def.manaOutput} Mana` : ''}
          </div>
          <div className="card-req">{def.reqLabel}</div>
        </div>

        {/* Bottom Text Box */}
        <div className="card-text">{def.rulesText}</div>
      </div>

      {/* Bottom Footer: State/Actions Left · Forage/Threat Bottom-Right */}
      <div className="card-footer">
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', minWidth: 0 }}>
          {actionSlot ? actionSlot : <span className={`state-label ${stateCls}`}>{stateText}</span>}
        </div>
        {def.kind === 'Prey' && (
          <span className="contest-stat">Forage {(def.forage ?? 0) + (boardUnit?.tempForage ?? 0)}</span>
        )}
        {def.kind === 'Predator' && (
          <span className="contest-stat">
            Threat {((def.threat ?? 0) + (boardUnit?.tempThreat ?? 0)) * (boardUnit?.doubleThreatThisDusk ? 2 : 1)}
          </span>
        )}
        {isPlant && (
          <span className="contest-stat">
            +{def.manaOutput ?? 1}M · Cap {def.supportCapacity ?? 1}
          </span>
        )}
      </div>
    </div>
  );
}
