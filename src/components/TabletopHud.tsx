import React, { useState } from 'react';
import { BIOLOGISTS } from '../engine/cards';
import { cardDef, otherPlayer } from '../engine/engine';
import type { BoardOrganism, GameState, PlayerId } from '../engine/types';
import { AspectCoinGroup } from './Icons';

const STAGE_ROMAN = ['I', 'II', 'III'] as const;

/**
 * Predicts whether each Healthy Creature on a player's board currently has sufficient
 * Dawn food support so the tabletop can show a subtle fragility warning before Dawn!
 */
export function computeUnfedWarningUids(state: GameState, pid: PlayerId): Set<string> {
  const unfed = new Set<string>();
  const player = state.players[pid];
  const opp = state.players[otherPlayer(pid)];

  // Remaining prey capacity for predators
  const preyCap = new Map<string, number>();
  for (const u of player.board) {
    const def = cardDef(u.defId);
    if (def.kind === 'Prey' && !u.stressed) {
      preyCap.set(u.uid, def.supportCapacity ?? 1);
    }
  }

  // Remaining plant capacity for prey
  const plantCap = new Map<string, number>();
  for (const u of player.board) {
    const def = cardDef(u.defId);
    if (def.kind === 'Plant') {
      plantCap.set(u.uid, def.supportCapacity ?? 1);
    }
  }

  // Remaining opponent healthy prey for Invasive creatures
  const oppPreyCap = new Map<string, number>();
  for (const u of opp.board) {
    const def = cardDef(u.defId);
    if (def.kind === 'Prey' && !u.stressed) {
      oppPreyCap.set(u.uid, 1);
    }
  }

  // Step 1: Check Predators
  for (const u of player.board) {
    const def = cardDef(u.defId);
    if (def.kind !== 'Predator' || u.stressed || def.foodReq.kind === 'none') continue;
    if (def.foodReq.kind === 'prey') {
      const req = def.foodReq;
      if (req.eachAspect && req.eachAspect.length > 0) {
        // Dual requirement (e.g. Giant Squid: 1Q + 1U or 1 QU)
        const dual = player.board.find(
          p =>
            cardDef(p.defId).kind === 'Prey' &&
            !p.stressed &&
            (preyCap.get(p.uid) ?? 0) > 0 &&
            req.eachAspect!.every(a => cardDef(p.defId).aspects.includes(a))
        );
        if (dual) {
          preyCap.set(dual.uid, (preyCap.get(dual.uid) ?? 0) - 1);
          continue;
        }
        const used: string[] = [];
        let ok = true;
        for (const asp of req.eachAspect) {
          const match = player.board.find(
            p =>
              cardDef(p.defId).kind === 'Prey' &&
              !p.stressed &&
              (preyCap.get(p.uid) ?? 0) > 0 &&
              !used.includes(p.uid) &&
              cardDef(p.defId).aspects.includes(asp)
          );
          if (match) {
            used.push(match.uid);
          } else {
            ok = false;
            break;
          }
        }
        if (ok) {
          used.forEach(id => preyCap.set(id, (preyCap.get(id) ?? 0) - 1));
        } else {
          unfed.add(u.uid);
        }
      } else {
        const picked: string[] = [];
        for (let i = 0; i < req.count; i++) {
          const match = player.board.find(
            p =>
              cardDef(p.defId).kind === 'Prey' &&
              !p.stressed &&
              (preyCap.get(p.uid) ?? 0) > 0 &&
              cardDef(p.defId).aspects.some(a => req.aspectChoices.includes(a))
          );
          if (match) {
            picked.push(match.uid);
            preyCap.set(match.uid, (preyCap.get(match.uid) ?? 0) - 1);
          }
        }
        if (picked.length < req.count) unfed.add(u.uid);
      }
    }
  }

  // Step 2: Check Prey
  for (const u of player.board) {
    const def = cardDef(u.defId);
    if (def.kind !== 'Prey' || u.stressed || def.foodReq.kind === 'none') continue;
    const droughtAdapted = def.keywords.includes('Drought-Adapted');

    if (def.foodReq.kind === 'invasive_opponent_prey') {
      const target = opp.board.find(
        p => cardDef(p.defId).kind === 'Prey' && !p.stressed && (oppPreyCap.get(p.uid) ?? 0) > 0
      );
      if (target) {
        oppPreyCap.set(target.uid, 0);
      } else {
        unfed.add(u.uid);
      }
      continue;
    }

    if (def.foodReq.kind === 'plant') {
      const req = def.foodReq;
      const canUsePlant = (p: BoardOrganism, aspChoices: string[]) => {
        const pDef = cardDef(p.defId);
        if (pDef.kind !== 'Plant') return false;
        if ((plantCap.get(p.uid) ?? 0) <= 0) return false;
        if (p.stressed && !(droughtAdapted && pDef.aspects.includes('A'))) return false;
        return pDef.aspects.some(a => aspChoices.includes(a));
      };

      if (req.eachAspect && req.eachAspect.length > 0) {
        const used: string[] = [];
        let ok = true;
        for (const asp of req.eachAspect) {
          const match = player.board.find(p => canUsePlant(p, [asp]) && !used.includes(p.uid));
          if (match) used.push(match.uid);
          else {
            ok = false;
            break;
          }
        }
        if (ok) used.forEach(id => plantCap.set(id, (plantCap.get(id) ?? 0) - 1));
        else unfed.add(u.uid);
      } else {
        let got = 0;
        for (let i = 0; i < req.count; i++) {
          const match = player.board.find(p => canUsePlant(p, req.aspectChoices));
          if (match) {
            got += 1;
            plantCap.set(match.uid, (plantCap.get(match.uid) ?? 0) - 1);
          }
        }
        if (got < req.count) unfed.add(u.uid);
      }
    }
  }

  return unfed;
}

interface BiologistMedallionProps {
  playerName: string;
  isLocal: boolean;
  biologistId: 'aris' | 'mara';
  successionStage: 1 | 2 | 3;
  biomass: number;
  biomassGoal: number;
  isActiveTurn: boolean;
  isThinking?: boolean;
  hasInitiative: boolean;
  passed: boolean;
  manaTotal: number;
  manaBreakdown: string;
  handCount?: number;
  activeAbilityLabel?: string;
  canUseActiveAbility?: boolean;
  onUseActiveAbility?: () => void;
}

export function BiologistMedallion({
  playerName,
  isLocal,
  biologistId,
  successionStage,
  biomass,
  biomassGoal,
  isActiveTurn,
  isThinking,
  hasInitiative,
  passed,
  manaTotal,
  manaBreakdown,
  handCount,
  activeAbilityLabel,
  canUseActiveAbility,
  onUseActiveAbility,
}: BiologistMedallionProps) {
  const [showStages, setShowStages] = useState(false);
  const bio = BIOLOGISTS[biologistId];
  const pct = Math.min(1, biomass / Math.max(1, biomassGoal));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - pct);

  return (
    <div
      className={`bio-medallion ${isActiveTurn ? 'is-active-turn' : ''} ${isLocal ? 'is-local' : 'is-opp'}`}
      onMouseEnter={() => setShowStages(true)}
      onMouseLeave={() => setShowStages(false)}
    >
      {/* Portrait inside SVG Radial 0->25 Biomass Ring */}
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
          <span className="initiative-pip" title="Holds Initiative (Acts First)">
            ★
          </span>
        )}
        <div className="bio-score-plaque" title={`Healthy Biomass: ${biomass} / ${biomassGoal}`}>
          <span className="bio-score-cur">{biomass}</span>
          <span className="bio-score-sep">/</span>
          <span className="bio-score-goal">{biomassGoal}</span>
        </div>
      </div>

      {/* Nameplate + Aspect Coins + Stage Gems */}
      <div className="bio-medallion-meta">
        <div className="bio-medallion-name" title={`${playerName} — ${bio.name}`}>
          {isLocal ? 'You' : playerName}
        </div>
        <div className="bio-medallion-sub">{bio.name}</div>

        <div className="bio-medallion-row">
          <AspectCoinGroup aspects={bio.aspects} size={15} />
          <div className="stage-gems" title="Hover for Biologist Stage I–III abilities">
            {[1, 2, 3].map(st => (
              <span
                key={st}
                className={`stage-gem ${successionStage >= st ? 'unlocked' : ''}`}
              >
                {STAGE_ROMAN[st - 1]}
              </span>
            ))}
          </div>
        </div>

        {/* Mana & Status Strip */}
        <div className="bio-mana-line" title={`Ready Plant Mana: ${manaTotal} ${manaBreakdown}`}>
          <span className="mana-gem-pill">
            ◆ {manaTotal}M{manaBreakdown ? ` ${manaBreakdown}` : ''}
          </span>
          {!isLocal && typeof handCount === 'number' && (
            <span className="opp-hand-pill" title={`Opponent holds ${handCount} cards`}>
              ✋ {handCount}
            </span>
          )}
          {passed && <span className="passed-pill">PASSED</span>}
          {!passed && isThinking && <span className="thinking-pill">ACTING…</span>}
        </div>
      </div>

      {/* Diegetic Biologist Active Ability Brass Coin */}
      {isLocal && activeAbilityLabel && onUseActiveAbility && (
        <button
          type="button"
          id={biologistId === 'aris' ? 'btn-aris-burn' : 'btn-mara-shift'}
          className={`bio-ability-coin ${canUseActiveAbility ? 'is-ready' : ''}`}
          disabled={!canUseActiveAbility}
          onClick={onUseActiveAbility}
          title={bio.stages[biologistId === 'aris' ? 0 : 1]}
        >
          <span className="coin-sigil">{biologistId === 'aris' ? '🔥' : '🌊'}</span>
          <span className="coin-label">{activeAbilityLabel}</span>
        </button>
      )}

      {/* Hover Popover for Full Stage I–III Details */}
      {showStages && (
        <div className={`bio-stages-popover ${isLocal ? 'pop-up' : 'pop-down'}`}>
          <div className="pop-header">
            <strong>{bio.name}</strong>
            <span>{bio.title}</span>
          </div>
          {bio.stages.map((txt, idx) => (
            <div
              key={idx}
              className={`pop-stage ${successionStage >= idx + 1 ? 'unlocked' : ''}`}
            >
              <span className="pop-stage-dot">{successionStage >= idx + 1 ? '●' : '○'}</span>
              <span>{txt}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface PhaseDialProps {
  generation: number;
  phase: GameState['phase'];
  activePlayerName: string;
  isMyTurn: boolean;
}

export function PhaseDial({ generation, phase, activePlayerName, isMyTurn }: PhaseDialProps) {
  const steps: { id: GameState['phase']; label: string }[] = [
    { id: 'dawn_choice', label: 'Dawn' },
    { id: 'daylight', label: 'Day' },
    { id: 'dusk_drift', label: 'Dusk' },
    { id: 'game_over', label: 'End' },
  ];

  return (
    <div className="phase-dial">
      <div className="phase-dial-top">
        <span className="gen-crest" id="gen-indicator">
          GEN {generation}
        </span>
        <span className={`turn-indicator ${isMyTurn ? 'my-turn' : ''}`}>
          {phase === 'game_over' ? 'CENSUS' : isMyTurn ? 'YOUR TURN' : `${activePlayerName}`}
        </span>
      </div>
      <div className="phase-dial-arc">
        {steps.map(s => (
          <span key={s.id} className={`dial-node ${phase === s.id ? 'active' : ''}`}>
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

interface DeckStackPropProps {
  label: string;
  drawCount: number;
  discardCount: number;
  stage: 1 | 2 | 3;
  compact?: boolean;
}

export function DeckStackProp({ label, drawCount, discardCount, stage, compact }: DeckStackPropProps) {
  return (
    <div
      className={`deck-stack-prop ${compact ? 'is-compact' : ''}`}
      title={`${label}: ${drawCount} in Draw Pile · ${discardCount} in Discard · Pack ${STAGE_ROMAN[stage - 1]}`}
    >
      <div className="deck-card-stack">
        <div className="deck-shadow s2" />
        <div className="deck-shadow s1" />
        <div className="deck-top-card">
          <img src="/art/ui/lurk_card_back.webp" alt="Deck" className="deck-back-img" />
          <span className="deck-count-badge">{drawCount}</span>
          <span className="deck-pack-badge">P·{STAGE_ROMAN[stage - 1]}</span>
        </div>
      </div>
      <div className="deck-meta-strip">
        <span className="deck-lbl">{label}</span>
        <span className="deck-disc">Disc {discardCount}</span>
      </div>
    </div>
  );
}
