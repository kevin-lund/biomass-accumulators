import { NICHES } from './cards';
import {
  canAmbushFromHand,
  canAmbushIntoSlot,
  canCommitToSlot,
  canPlayCard,
  cardDef,
  countDependentsOnHost,
  evaluateNiche,
  findValidHostUids,
  isOrganismActive,
  isOrganismDormant,
  otherPlayer,
} from './engine';
import type { GameAction, GameState, PlayerId } from './types';

export function chooseAiAction(state: GameState, pid: PlayerId): GameAction {
  const me = state.players[pid];
  const oppId = otherPlayer(pid);
  const opp = state.players[oppId];

  // 1. Dusk Drift assignments
  if (state.phase === 'dusk_drift') {
    const drifters = me.board.filter(u => !u.stressed && u.location.zone === 'drift');
    const assignments: Record<string, { nicheId: string; slotId: string }> = {};
    for (const d of drifters) {
      let bestNiche = state.activeNiches[0];
      let bestSlot = NICHES[bestNiche].slots[NICHES[bestNiche].slots.length - 1].id;
      let bestScore = -999;

      for (const nid of state.activeNiches) {
        const niche = NICHES[nid];
        const ev = evaluateNiche(state, nid, false);
        const def = cardDef(d.defId);
        // Prey love high-Biomass winnable Niches; Predators love Niches where opponent has vulnerable Prey!
        const score =
          def.kind === 'Prey'
            ? niche.biomassPool * 2.5 + (ev[pid].effectiveForage <= ev[oppId].effectiveForage ? 4 : 1)
            : (ev[oppId].forage > 0 ? 10 : 1) + niche.biomassPool;
        if (score > bestScore) {
          bestScore = score;
          bestNiche = nid;
          const validSlot =
            niche.slots.find(s => (s.role === 'Any' || s.role === def.kind) && s.max > 1) ??
            niche.slots[niche.slots.length - 1];
          bestSlot = validSlot.id;
        }
      }
      assignments[d.uid] = { nicheId: bestNiche, slotId: bestSlot };
    }
    return { type: 'ASSIGN_DRIFT', player: pid, assignments };
  }

  // 2. Daylight: Priority 1 — Cultivate a real Plant (prefer higher tier / Abundant)
  if (me.plantsPlayedThisGen < me.maxPlantsThisGen) {
    const plantCandidates = me.hand
      .map((defId, idx) => ({ defId, idx, def: cardDef(defId) }))
      .filter(x => x.def.kind === 'Plant' && canPlayCard(state, pid, x.idx).ok)
      .sort((a, b) => b.def.tier - a.def.tier || (b.def.supportCapacity ?? 1) - (a.def.supportCapacity ?? 1));
    if (plantCandidates[0]) {
      return { type: 'PLAY_PLANT', player: pid, handIndex: plantCandidates[0].idx };
    }
    // Fallback: play an unplayable/excess card face-down as a Wasteland if we have <= 4 Mana sources
    const totalPlants = me.board.filter(u => u.isWasteland || cardDef(u.defId).kind === 'Plant').length;
    if (me.hand.length >= 2 && totalPlants < 5) {
      const pitchIdx = me.hand.findIndex((_, idx) => !canPlayCard(state, pid, idx).ok);
      if (pitchIdx !== -1) {
        return { type: 'PLAY_WASTELAND', player: pid, handIndex: pitchIdx };
      }
    }
  }

  // 3. Migrate a Dormant Creature if a spare Healthy socket is available!
  const dormantUnit = me.board.find(
    u => !u.stressed && u.location.zone === 'home' && isOrganismDormant(state, u) && findValidHostUids(state, pid, u.defId, u.uid)
  );
  if (dormantUnit) {
    return { type: 'MIGRATE_CREATURE', player: pid, creatureUid: dormantUnit.uid };
  }

  // 4. Ambush straight from hand into an open Niche! (Genuine hidden-identity play!)
  if (state.activeNiches.length > 0) {
    const ambushers = me.hand
      .map((defId, idx) => ({ defId, idx, def: cardDef(defId) }))
      .filter(x => x.def.keywords.includes('Ambush') && canAmbushFromHand(state, pid, x.idx).ok)
      .sort((a, b) => b.def.manaCost - a.def.manaCost);
    for (const amb of ambushers) {
      for (const nid of state.activeNiches) {
        const niche = NICHES[nid];
        const slot = niche.slots.find(s => canAmbushIntoSlot(state, amb.defId, niche, s).ok);
        if (slot) {
          return {
            type: 'AMBUSH_FROM_HAND',
            player: pid,
            handIndex: amb.idx,
            nicheId: nid,
            slotId: slot.id,
          };
        }
      }
    }
  }

  // 5. Cast high-impact Forces (targeted at plants with dependents to snap opponent food chains!)
  const forceCandidates = me.hand
    .map((defId, idx) => ({ defId, idx, def: cardDef(defId) }))
    .filter(x => (x.def.kind === 'Event' || x.def.kind === 'Weather') && canPlayCard(state, pid, x.idx).ok);

  for (const fc of forceCandidates) {
    if (fc.defId === 'sonar_pulse') {
      return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx };
    }
    if (fc.defId === 'scorching_drought') {
      // Target rival Plant that feeds the most Prey to snap their food chain!
      const oppPlant = opp.board
        .filter(u => !u.isWasteland && cardDef(u.defId).kind === 'Plant' && !u.stressed)
        .sort((a, b) => countDependentsOnHost(state, b.uid) - countDependentsOnHost(state, a.uid))[0];
      if (oppPlant) {
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx, targetUid: oppPlant.uid };
      }
    }
    if (fc.defId === 'crushing_depth') {
      const oppTarget = opp.board
        .filter(u => !u.isWasteland && !u.stressed && u.location.zone === 'home')
        .sort((a, b) => countDependentsOnHost(state, b.uid) - countDependentsOnHost(state, a.uid))[0];
      if (oppTarget) {
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx, targetUid: oppTarget.uid };
      }
    }
    if (fc.defId === 'sandstorm' && state.activeNiches.length > 0 && !state.activeWeather.some(w => w.defId === 'sandstorm')) {
      return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx };
    }
    if (fc.defId === 'sunbaked_frenzy' && state.activeNiches.length > 0) {
      return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx };
    }
    if (fc.defId === 'abyssal_surge' && me.board.some(u => u.location.zone === 'drift' || u.faceDown)) {
      return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx };
    }
    if (fc.defId === 'flash_heat') {
      const pear = me.board.find(u => u.defId === 'prickly_pear' && !u.stressed);
      const anyPlant = me.board.find(u => !u.isWasteland && cardDef(u.defId).kind === 'Plant' && !u.stressed && countDependentsOnHost(state, u.uid) === 0);
      if (pear || anyPlant) {
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx, targetUid: (pear ?? anyPlant)!.uid };
      }
    }
  }

  // 6. Play & Dock Creatures onto physical Food Sockets (prefer highest Forage/Threat!)
  const creatureCandidates = me.hand
    .map((defId, idx) => ({ defId, idx, def: cardDef(defId) }))
    .filter(x => (x.def.kind === 'Prey' || x.def.kind === 'Predator') && canPlayCard(state, pid, x.idx).ok)
    .sort((a, b) => ((b.def.forage ?? 0) + (b.def.threat ?? 0)) - ((a.def.forage ?? 0) + (a.def.threat ?? 0)));

  if (creatureCandidates[0]) {
    return { type: 'PLAY_CREATURE', player: pid, handIndex: creatureCandidates[0].idx };
  }

  // 7. Activate Diamondback Matriarch Venom Strike (+1 direct Biomass & Stress Exposed rival!)
  const matriarch = me.board.find(
    u => u.defId === 'diamondback_matriarch' && isOrganismActive(state, u) && !u.exerted
  );
  if (matriarch) {
    const oppExposed = opp.board.find(u => !u.stressed && u.location.zone !== 'home');
    if (oppExposed) {
      return { type: 'ACTIVATE_ABILITY', player: pid, sourceUid: matriarch.uid, targetUid: oppExposed.uid };
    }
  }

  // 8. Contest Active Niches (Prey harvest Biomass Pools; Predators hunt rival Prey or guard allies; Drift floats!)
  if (state.activeNiches.length > 0) {
    const readyCreatures = me.board
      .filter(u => isOrganismActive(state, u) && u.location.zone === 'home' && cardDef(u.defId).kind !== 'Plant')
      .sort((a, b) => {
        const da = cardDef(a.defId);
        const db = cardDef(b.defId);
        return (db.forage ?? 0) + (db.threat ?? 0) - ((da.forage ?? 0) + (da.threat ?? 0));
      });

    for (const c of readyCreatures) {
      const def = cardDef(c.defId);

      // Aquatic Drift: send to Currents to hide destination until Dusk!
      if (def.keywords.includes('Drift')) {
        return {
          type: 'CONTEST_NICHE',
          player: pid,
          creatureUid: c.uid,
          nicheId: state.activeNiches[0],
          slotId: 'drift',
          useDrift: true,
        };
      }

      // Score every valid (niche, slot) pair
      let bestPick: { nicheId: string; slotId: string; score: number } | null = null;
      for (const nid of state.activeNiches) {
        const niche = NICHES[nid];
        const ev = evaluateNiche(state, nid, false);
        for (const slot of niche.slots) {
          const check = canCommitToSlot(state, pid, c, niche, slot);
          if (!check.ok) continue;

          let score = niche.biomassPool * 2;
          if (def.kind === 'Prey') {
            score += (slot.bonusForage ?? 0) * 3;
            if (slot.max === 1) score += 2;
            if (ev[oppId].threat > ev[pid].threat + 1 && !slot.immuneToScare && !slot.protected) {
              score -= 5; // Avoid walking into an unshielded Predator trap!
            }
          } else {
            // Predator: LOVE hunting Niches where rival has Prey, or escorting own Prey!
            score += (slot.bonusThreat ?? 0) * 3;
            if (ev[oppId].forage > 0) score += 8;
            if (ev[pid].forage > 0 && ev[oppId].threat > 0) score += 5;
          }
          if (!bestPick || score > bestPick.score) {
            bestPick = { nicheId: nid, slotId: slot.id, score };
          }
        }
      }

      if (bestPick && bestPick.score > 0) {
        return {
          type: 'CONTEST_NICHE',
          player: pid,
          creatureUid: c.uid,
          nicheId: bestPick.nicheId,
          slotId: bestPick.slotId,
        };
      }
    }
  }

  // 9. Epoch I Biologist Actions (Mara Recon Cycle if unplayable brick in hand)
  if (!me.epochAbilityUsedThisGen && me.biologistId === 'mara' && me.epoch === 1 && me.hand.length > 0) {
    const brickIdx = me.hand.findIndex((_, idx) => !canPlayCard(state, pid, idx).ok);
    if (brickIdx !== -1) {
      return { type: 'BIOLOGIST_ACTION', player: pid, discardHandIndex: brickIdx };
    }
  }

  return { type: 'HARD_PASS', player: pid };
}
