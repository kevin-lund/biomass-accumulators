import React, { useState } from 'react';
import { BIOLOGISTS } from '../engine/cards';
import { cardDef, getHandRefillTarget } from '../engine/engine';
import type { ActiveAdaptation, BiologistId, GameState } from '../engine/types';
import { AspectCoinGroup } from './Icons';

const EPOCH_ROMAN = ['I', 'II', 'III'] as const;

const BIO_SIGIL: Record<BiologistId, string> = {
  aris: '🔥',
  mara: '🌊',
  bramble: '🌱',
  linnea: '❄️',
};

interface BiologistMedallionProps {
  playerName: string;
  isLocal: boolean;
  biologistId: BiologistId;
  epoch: 1 | 2 | 3;
  biomass: number;
  biomassGoal: number;
  isActiveTurn: boolean;
  isThinking?: boolean;
  hasInitiative: boolean;
  passed: boolean;
  manaTotal: number;
  manaBreakdown: string;
  handCount?: number;
  adaptations?: ActiveAdaptation[];
  canUseActiveAbility?: boolean;
  onUseActiveAbility?: () => void;
  onHoverAdaptation?: (defId: string | null) => void;
}

export function BiologistMedallion({
  playerName,
  isLocal,
  biologistId,
  epoch,
  biomass,
  biomassGoal,
  isActiveTurn,
  isThinking,
  hasInitiative,
  passed,
  manaTotal,
  manaBreakdown,
  handCount,
  adaptations,
  canUseActiveAbility,
  onUseActiveAbility,
  onHoverAdaptation,
}: BiologistMedallionProps) {
  const [showEpochs, setShowEpochs] = useState(false);
  const bio = BIOLOGISTS[biologistId];
  const activeAbility = bio.epochAbilities[epoch - 1];
  const refillCap = getHandRefillTarget(epoch);
  const pct = Math.min(1, biomass / Math.max(1, biomassGoal));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - pct);

  return (
    <div
      className={`bio-medallion ${isActiveTurn ? 'is-active-turn' : ''} ${isLocal ? 'is-local' : 'is-opp'}`}
      onMouseEnter={() => setShowEpochs(true)}
      onMouseLeave={() => setShowEpochs(false)}
    >
      {/* Portrait inside SVG Radial 0->20 Permanent Biomass Ring */}
      <div className="bio-ring-wrap">
        <svg className="bio-ring-svg" viewBox="0 0 88 88" aria-hidden="true">
          <circle cx="44" cy="44" r={radius} className="bio-ring-track" />
          <circle
            cx="44"
            cy="44"
            r={radius}
            className={`bio-ring-progress ${biomass >= biomassGoal ? 'is-climax' : ''}`}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
          />
        </svg>
        <img
          src={`/art/biologists/${biologistId}.webp`}
          alt={bio.name}
          className="bio-medallion-img"
        />
        {hasInitiative && (
          <span className="initiative-pip" title="Holds Initiative (Acts First & Wins Exact Ties)">
            ★
          </span>
        )}
        <div className="bio-score-plaque" title={`Accumulated Biomass: ${biomass} / ${biomassGoal}`}>
          <span className="bio-score-cur">{biomass}</span>
          <span className="bio-score-sep">/</span>
          <span className="bio-score-goal">{biomassGoal}</span>
        </div>
      </div>

      {/* Nameplate + Aspect Coins + Active Epoch Indicator */}
      <div className="bio-medallion-meta">
        <div className="bio-medallion-name" title={`${playerName} — ${bio.name}`}>
          {isLocal ? 'You' : playerName}
        </div>
        <div className="bio-medallion-sub">{bio.name}</div>

        <div className="bio-medallion-row">
          <AspectCoinGroup aspects={bio.aspects} size={15} />
          <div className="stage-gems" title={`Epoch ${EPOCH_ROMAN[epoch - 1]} (Dawn Refill ${refillCap}) — hover for all 3 Epoch abilities`}>
            {[1, 2, 3].map(ep => (
              <span
                key={ep}
                className={`stage-gem ${epoch === ep ? 'unlocked' : ''}`}
              >
                {EPOCH_ROMAN[ep - 1]}
              </span>
            ))}
          </div>
        </div>

        {/* Energy, Refill Cap, & Status Strip */}
        <div className="bio-mana-line" title={`Ready Plant Energy: ${manaTotal} ${manaBreakdown}`}>
          <span className="mana-gem-pill">
            ◆ {manaTotal}E{manaBreakdown ? ` ${manaBreakdown}` : ''}
          </span>
          {!isLocal && typeof handCount === 'number' && (
            <span className="opp-hand-pill" title={`Opponent holds ${handCount} cards (Refill ${refillCap})`}>
              ✋ {handCount}
            </span>
          )}
          {isLocal && (
            <span className="opp-hand-pill" title={`Dawn Hand Refill Cap: ${refillCap} cards`}>
              Refill {refillCap}
            </span>
          )}
          {passed && <span className="passed-pill">PASSED</span>}
          {!passed && isThinking && <span className="thinking-pill">ACTING…</span>}
        </div>
      </div>

      {/* SINGLE ACTIVE EPOCH ABILITY (replaces old ability when evolving — zero mental stacking!) */}
      {isLocal && activeAbility.isActiveButton && onUseActiveAbility ? (
        <button
          type="button"
          id={`btn-bio-epoch-${epoch}`}
          className={`bio-ability-coin ${canUseActiveAbility ? 'is-ready' : ''}`}
          disabled={!canUseActiveAbility}
          onClick={onUseActiveAbility}
          title={`${activeAbility.name}: ${activeAbility.text}`}
        >
          <span className="coin-sigil">{BIO_SIGIL[biologistId]}</span>
          <span className="coin-label">{activeAbility.buttonLabel}</span>
        </button>
      ) : (
        <div className="bio-active-passive-chip" title={`${activeAbility.name}: ${activeAbility.text}`}>
          <span className="passive-ep-name">{activeAbility.name.replace(/\s*\(Epoch [IVX]+\)$/i, '')}</span>
        </div>
      )}

      {/* Permanent Active Adaptations Strip */}
      {adaptations && adaptations.length > 0 && (
        <div className="bio-adaptations-strip">
          {adaptations.map(ad => {
            const adDef = cardDef(ad.defId);
            return (
              <div
                key={ad.uid}
                className="adaptation-chip"
                title={`${adDef.name}: ${adDef.rulesText}`}
                onMouseEnter={() => onHoverAdaptation?.(ad.defId)}
                onMouseLeave={() => onHoverAdaptation?.(null)}
              >
                <img src={`/art/cards/${ad.defId}.webp`} alt={ad.name} className="adaptation-chip-art" />
                <span className="adaptation-chip-name">{ad.name}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Hover Popover for All 3 Epoch Abilities (clearly marking ONLY the current one as LIVE) */}
      {showEpochs && (
        <div className={`bio-stages-popover ${isLocal ? 'pop-up' : 'pop-down'}`}>
          <div className="pop-header">
            <strong>{bio.name}</strong>
            <span>1 Active Ability Per Epoch (Swaps on Gen 3 &amp; Gen 6)</span>
          </div>
          {bio.epochAbilities.map((ab, idx) => {
            const isCurrent = epoch === idx + 1;
            return (
              <div
                key={ab.name}
                className={`pop-stage ${isCurrent ? 'unlocked is-live-epoch' : ''}`}
              >
                <span className="pop-stage-dot">{isCurrent ? '★' : '○'}</span>
                <span>
                  <strong>{ab.name}:</strong> {ab.text}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface PhaseDialProps {
  generation: number;
  epoch: 1 | 2 | 3;
  phase: GameState['phase'];
  activePlayerName: string;
  isMyTurn: boolean;
}

export function PhaseDial({ generation, epoch, phase, activePlayerName, isMyTurn }: PhaseDialProps) {
  const phaseGlyph = phase === 'dusk_drift' ? '☾' : phase === 'game_over' ? '★' : '☀';
  const phaseName = phase === 'dusk_drift' ? 'Dusk Currents' : phase === 'game_over' ? 'Final Census' : 'Daylight';

  return (
    <div className={`phase-dial phase-compass ${isMyTurn ? 'is-my-turn' : ''}`} title={`Generation ${generation} · Epoch ${EPOCH_ROMAN[epoch - 1]} · ${phaseName}`}>
      <div className="phase-compass-ring">
        <span className="phase-compass-glyph" aria-hidden="true">{phaseGlyph}</span>
        <div className="phase-compass-core">
          <span className="gen-crest" id="gen-indicator">
            GEN {generation}
          </span>
          <span className="epoch-crest">EPOCH {EPOCH_ROMAN[epoch - 1]}</span>
        </div>
      </div>
      <div className={`turn-indicator ${isMyTurn ? 'my-turn' : ''}`}>
        {phase === 'game_over' ? 'CENSUS' : isMyTurn ? 'YOUR TURN' : activePlayerName}
      </div>
    </div>
  );
}

interface DeckStackPropProps {
  label: string;
  drawCount: number;
  discardCount: number;
  epoch: 1 | 2 | 3;
  compact?: boolean;
}

export function DeckStackProp({ label, drawCount, discardCount, epoch, compact }: DeckStackPropProps) {
  return (
    <div
      className={`deck-stack-prop ${compact ? 'is-compact' : ''}`}
      title={`${label}: ${drawCount} in Draw Pile · ${discardCount} in Discard · Epoch ${EPOCH_ROMAN[epoch - 1]} (Refill ${getHandRefillTarget(epoch)})`}
    >
      <div className="deck-card-stack">
        <div className="deck-shadow s2" />
        <div className="deck-shadow s1" />
        <div className="deck-top-card">
          <img src="/art/ui/lurk_card_back.webp" alt="Deck" className="deck-back-img" />
          <span className="deck-count-badge">{drawCount}</span>
          <span className="deck-pack-badge">E·{EPOCH_ROMAN[epoch - 1]}</span>
        </div>
      </div>
      <div className="deck-meta-strip">
        <span className="deck-lbl">{label}</span>
        <span className="deck-disc">Disc {discardCount}</span>
      </div>
    </div>
  );
}
