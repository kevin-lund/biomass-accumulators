import React, { useEffect, useRef, useState } from 'react';
import { BIOLOGISTS, biologistPortraitFocus, biologistPortraitSrc, CARDS } from '../engine/cards';
import { cardDef, getHandRefillTarget } from '../engine/engine';
import type { ActiveAdaptation, BiologistId, GameState } from '../engine/types';
import { AspectCoinGroup } from './Icons';

const EPOCH_ROMAN = ['I', 'II', 'III'] as const;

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
  biologistSingleUseSpent?: boolean;
  biologistUnlocked?: boolean;
  biologistDisabledReason?: string;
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
  biologistSingleUseSpent,
  biologistUnlocked,
  biologistDisabledReason,
  onUseActiveAbility,
  onHoverAdaptation,
}: BiologistMedallionProps) {
  const [showEpochs, setShowEpochs] = useState(false);
  const [displayBiomass, setDisplayBiomass] = useState(biomass);
  const [bioDeltaPop, setBioDeltaPop] = useState<{ key: number; delta: number } | null>(null);
  const [epochMorphPulse, setEpochMorphPulse] = useState(false);
  const prevBiomassRef = useRef(biomass);
  const prevEpochRef = useRef(epoch);
  const deltaKeyRef = useRef(0);

  useEffect(() => {
    if (epoch !== prevEpochRef.current) {
      prevEpochRef.current = epoch;
      setEpochMorphPulse(true);
      const t = window.setTimeout(() => setEpochMorphPulse(false), 1100);
      return () => window.clearTimeout(t);
    }
  }, [epoch]);

  useEffect(() => {
    const prev = prevBiomassRef.current;
    if (biomass === prev) {
      setDisplayBiomass(biomass);
      return;
    }
    const diff = biomass - prev;
    prevBiomassRef.current = biomass;
    deltaKeyRef.current += 1;
    setBioDeltaPop({ key: deltaKeyRef.current, delta: diff });

    const steps = Math.min(12, Math.max(1, Math.abs(diff) * 2));
    const startVal = prev;
    let frame = 0;
    const interval = window.setInterval(() => {
      frame += 1;
      if (frame >= steps) {
        setDisplayBiomass(biomass);
        window.clearInterval(interval);
      } else {
        setDisplayBiomass(Math.round(startVal + (diff * frame) / steps));
      }
    }, 36);

    const clearPop = window.setTimeout(() => setBioDeltaPop(null), 1350);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(clearPop);
    };
  }, [biomass]);

  const bio = BIOLOGISTS[biologistId];
  const sigCard = CARDS[bio.signatureCardId];
  const refillCap = getHandRefillTarget(epoch);
  const pct = Math.min(1, displayBiomass / Math.max(1, biomassGoal));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - pct);

  return (
    <div
      className={`bio-medallion ${isActiveTurn ? 'is-active-turn' : ''} ${isLocal ? 'is-local' : 'is-opp'} ${bioDeltaPop ? 'is-biomass-pulsing' : ''} ${epochMorphPulse ? 'is-epoch-morphing' : ''}`}
      data-bio-anchor={isLocal ? 'my' : 'opp'}
      onMouseEnter={() => setShowEpochs(true)}
      onMouseLeave={() => setShowEpochs(false)}
    >
      {/* Portrait inside SVG Radial 0->26 Permanent Biomass Ring */}
      <div className="bio-ring-wrap">
        <svg className="bio-ring-svg" viewBox="0 0 88 88" aria-hidden="true">
          <circle cx="44" cy="44" r={radius} className="bio-ring-track" />
          <circle
            cx="44"
            cy="44"
            r={radius}
            className={`bio-ring-progress ${displayBiomass >= biomassGoal ? 'is-climax' : ''}`}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
          />
        </svg>
        <img
          key={`${biologistId}-e${epoch}`}
          src={biologistPortraitSrc(biologistId, epoch)}
          alt={`${bio.name} (${bio.biomeName})`}
          className={`bio-medallion-img ${epochMorphPulse ? 'anim-portrait-swap' : ''}`}
          style={{ objectPosition: biologistPortraitFocus(biologistId, epoch) }}
        />
        {hasInitiative && (
          <span className="initiative-pip" title="Holds Initiative (Acts First & Wins Exact Ties)">
            ★
          </span>
        )}
        {bioDeltaPop && (
          <span
            key={bioDeltaPop.key}
            className={`bio-delta-float ${bioDeltaPop.delta > 0 ? 'is-gain' : 'is-loss'}`}
          >
            {bioDeltaPop.delta > 0 ? `+${bioDeltaPop.delta}` : bioDeltaPop.delta} BIO
          </span>
        )}
        <div className="bio-score-plaque" title={`Accumulated Biomass: ${biomass} / ${biomassGoal}`}>
          <span className="bio-score-cur">{displayBiomass}</span>
          <span className="bio-score-sep">/</span>
          <span className="bio-score-goal">{biomassGoal}</span>
        </div>
      </div>

      {/* Nameplate + Aspect Coins + Active Epoch Indicator */}
      <div className="bio-medallion-meta">
        <div className="bio-medallion-name" title={`${playerName} — ${bio.name} (${bio.biomeName})`}>
          {isLocal ? 'You' : playerName}
        </div>
        <div className="bio-medallion-sub">{bio.name}</div>

        <div className="bio-medallion-row">
          <AspectCoinGroup aspects={bio.aspects} size={15} />
          <div className="stage-gems" title={`Epoch ${EPOCH_ROMAN[epoch - 1]} (Dawn Draw ${refillCap}/Gen · Evolution Surge on Gen 3 & 6) — hover for Biologist dossier`}>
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

        {/* Energy, Dawn Draw & Status Strip */}
        <div className="bio-mana-line" title={`Ready Flora Energy: ${manaTotal} ${manaBreakdown}`}>
          <span className="mana-gem-pill">
            ◆ {manaTotal}E{manaBreakdown ? ` ${manaBreakdown}` : ''}
          </span>
          {!isLocal && typeof handCount === 'number' && (
            <span className="opp-hand-pill" title={`Opponent holds ${handCount} cards (Dawn Draw ${refillCap}/Gen)`}>
              ✋ {handCount}
            </span>
          )}
          {isLocal && (
            <span className="opp-hand-pill" title={`Fixed Dawn Draw: +${refillCap} card/Gen (+1 Guaranteed Evolution Card & Free Rummage on Gen 3 & 6)`}>
              Draw +{refillCap}/G
            </span>
          )}
          {passed && <span className="passed-pill">PASSED</span>}
          {!passed && isThinking && <span className="thinking-pill">ACTING…</span>}
        </div>
      </div>

      {/* DL-026 SINGLE-USE ACTIVATED ABILITY (Local) or BASE PASSIVE + UNLOCK STATUS (Rival) */}
      {isLocal && onUseActiveAbility ? (
        <button
          type="button"
          id="btn-bio-single-use"
          className={`bio-ability-coin ${canUseActiveAbility ? 'is-ready' : ''} ${biologistSingleUseSpent ? 'is-spent' : ''}`}
          disabled={!canUseActiveAbility}
          onClick={onUseActiveAbility}
          title={
            biologistSingleUseSpent
              ? `${bio.singleUse.name} (${biologistUnlocked ? 'ACTIVE PASSIVE UNLOCKED' : 'USED THIS MATCH'}): ${bio.singleUse.text}`
              : `${bio.singleUse.name} (${bio.singleUse.cost}E · ${bio.singleUse.prereqLabel}): ${bio.singleUse.text}${biologistDisabledReason ? ` — ${biologistDisabledReason}` : ''}`
          }
        >
          <span className="coin-sigil">{biologistSingleUseSpent ? (biologistUnlocked ? '★' : '✓') : bio.sigil}</span>
          <span className="coin-label">
            {biologistSingleUseSpent
              ? biologistUnlocked
                ? 'UNLOCKED'
                : 'USED'
              : bio.singleUse.buttonLabel}
          </span>
        </button>
      ) : (
        <div
          className="bio-active-passive-chip"
          title={`Base Passive — ${bio.basePassive.name}: ${bio.basePassive.text} · Single-Use: ${bio.singleUse.name} (${biologistSingleUseSpent ? (biologistUnlocked ? 'Unlocked' : 'Spent') : 'Available'})`}
        >
          <span className="passive-ep-name">
            {biologistUnlocked ? `★ ${bio.singleUse.name}` : bio.basePassive.name}
          </span>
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

      {/* Hover Popover: Base Passive + Single-Use Ability + Guaranteed Signature Card */}
      {showEpochs && (
        <div className={`bio-stages-popover ${isLocal ? 'pop-up' : 'pop-down'}`}>
          <div className="pop-header">
            <strong>{bio.name}</strong>
            <span>{bio.biomeName} · {bio.title}</span>
          </div>
          <div className="pop-stage unlocked is-live-epoch">
            <span className="pop-stage-badge">PASSIVE</span>
            <span>
              <strong>{bio.basePassive.name}:</strong> {bio.basePassive.text}
            </span>
          </div>
          <div className={`pop-stage ${biologistUnlocked ? 'unlocked is-live-epoch' : canUseActiveAbility ? 'unlocked' : ''}`}>
            <span className="pop-stage-badge">
              {biologistSingleUseSpent ? (biologistUnlocked ? '★ ON' : '✓ USED') : `${bio.singleUse.cost}E · 1×`}
            </span>
            <span>
              <strong>{bio.singleUse.name}</strong> ({bio.singleUse.prereqLabel}): {bio.singleUse.text}
            </span>
          </div>
          {sigCard && (
            <div className={`pop-stage ${epoch >= bio.signaturePack ? 'unlocked' : ''}`}>
              <img
                src={`/art/cards/${sigCard.id}.webp`}
                alt={sigCard.name}
                className="pop-stage-thumb"
              />
              <span>
                <strong>★ Pack {bio.signaturePack === 2 ? 'II' : 'III'} Signature — {sigCard.name}:</strong> {sigCard.rulesText}
              </span>
            </div>
          )}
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
  ownerKey?: 'my' | 'opp';
  drawCount: number;
  discardCount: number;
  epoch: 1 | 2 | 3;
  compact?: boolean;
  isShuffling?: boolean;
  onClickDraw?: () => void;
  onClickDiscard?: () => void;
}

export function DeckStackProp({
  label,
  ownerKey = 'my',
  drawCount,
  discardCount,
  epoch,
  compact,
  isShuffling,
  onClickDraw,
  onClickDiscard,
}: DeckStackPropProps) {
  const thicknessLayers = drawCount <= 0 ? 0 : Math.min(5, Math.max(1, Math.ceil(drawCount / 4)));
  const clickableDraw = Boolean(onClickDraw);
  const clickableDisc = Boolean(onClickDiscard);

  return (
    <div
      className={`deck-stack-prop ${compact ? 'is-compact' : ''} ${isShuffling ? 'is-shuffling' : ''} ${drawCount === 0 ? 'is-empty' : ''}`}
      data-deck-owner={ownerKey}
    >
      <button
        type="button"
        id={ownerKey === 'my' ? 'btn-my-draw-pile' : 'btn-opp-draw-pile'}
        className={`deck-card-stack ${clickableDraw ? 'is-clickable' : ''}`}
        data-deck-anchor={ownerKey}
        disabled={!clickableDraw}
        onClick={onClickDraw}
        title={`${label}: ${drawCount} in Draw Pile · Epoch ${EPOCH_ROMAN[epoch - 1]} (Draw +${getHandRefillTarget(epoch)}/Gen)${clickableDraw ? ' — Click to inspect remaining cards' : ''}`}
      >
        {Array.from({ length: thicknessLayers }).map((_, idx) => {
          const depth = thicknessLayers - idx;
          return (
            <div
              key={idx}
              className="deck-layer-edge"
              style={{ transform: `translate(${depth * 1.4}px, ${depth * 1.7}px)` }}
              aria-hidden="true"
            />
          );
        })}

        {isShuffling && (
          <>
            <div className="deck-riffle-half half-left" aria-hidden="true">
              <img src="/art/ui/lurk_card_back.webp" alt="" className="deck-back-img" />
            </div>
            <div className="deck-riffle-half half-right" aria-hidden="true">
              <img src="/art/ui/lurk_card_back.webp" alt="" className="deck-back-img" />
            </div>
          </>
        )}

        <div className="deck-top-card">
          {drawCount > 0 ? (
            <img src="/art/ui/lurk_card_back.webp" alt="Deck" className="deck-back-img" />
          ) : (
            <div className="deck-empty-well">↺</div>
          )}
          <span className="deck-count-badge">{drawCount}</span>
          <span className="deck-pack-badge">E·{EPOCH_ROMAN[epoch - 1]}</span>
          {isShuffling && <span className="deck-shuffle-tag">SHUFFLE</span>}
        </div>
      </button>

      <div className="deck-meta-strip">
        <span className="deck-lbl">{label}</span>
        <button
          type="button"
          id={ownerKey === 'my' ? 'btn-my-discard-pile' : 'btn-opp-discard-pile'}
          className={`deck-disc-btn ${clickableDisc ? 'is-clickable' : ''}`}
          data-discard-anchor={ownerKey}
          disabled={!clickableDisc}
          onClick={onClickDiscard}
          title={clickableDisc ? `Inspect Discard Pile (${discardCount} cards)` : `Discard Pile: ${discardCount}`}
        >
          Disc {discardCount}
        </button>
      </div>
    </div>
  );
}
