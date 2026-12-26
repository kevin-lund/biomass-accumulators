import { CARDS, NICHES } from './cards';
import {
  canCommitToSlot,
  canPlayCard,
  cardDef,
  evaluateNiche,
  getAvailableMana,
  getSlotOccupants,
  otherPlayer,
} from './engine';
import type { GameAction, GameState, PlayerId } from './types';

export function chooseAiAction(state: GameState, aiId: PlayerId): GameAction {
  const ai = state.players[aiId];
  const opp = state.players[otherPlayer(aiId)];

  // 1. Dawn Succession Choice
  if (state.phase === 'dawn_choice') {
    const healthyPlants = ai.board.filter(u => cardDef(u.defId).kind === 'Plant' && !u.stressed).length;
    const healthyPrey = ai.board.filter(u => cardDef(u.defId).kind === 'Prey' && !u.stressed).length;
    let advance = false;
    if (ai.successionStage === 1) {
      // Advance to Pack II once we have >= 2 Plants (or Gen 3+ for Arid aggro)
      advance = healthyPlants >= 2 || (ai.biologistId === 'aris' && state.generation >= 3);
    } else if (ai.successionStage === 2) {
      // Advance to Pack III once we have >= 4 Plants or Gen 5+ with Prey online
      advance = healthyPlants >= 4 || (state.generation >= 5 && healthyPrey >= 2);
    }
    return { type: 'DAWN_ADVANCE', player: aiId, advanceSuccession: advance };
  }

  // 2. Dusk Drift Assignment
  if (state.phase === 'dusk_drift') {
    const drifters = ai.board.filter(u => !u.stressed && u.location.zone === 'drift');
    const assignments: Record<string, { nicheId: string; slotId: string }> = {};
    for (const u of drifters) {
      const def = cardDef(u.defId);
      let bestNicheId = state.activeNiches[0];
      let bestScore = -999;
      for (const nid of state.activeNiches) {
        const ev = evaluateNiche(state, nid, false);
        const myEff = ev[aiId].effectiveForage;
        const oppEff = ev[otherPlayer(aiId)].effectiveForage;
        const delta = def.kind === 'Prey' ? (def.forage ?? 0) : (def.threat ?? 0);
        // Prefer flipping a close/losing Niche into a win!
        const flipsWin = myEff <= oppEff && myEff + delta > oppEff ? 10 : 0;
        const score = flipsWin + (NICHES[nid].epoch * 3) - Math.abs(oppEff - myEff);
        if (score > bestScore) {
          bestScore = score;
          bestNicheId = nid;
        }
      }
      const niche = NICHES[bestNicheId];
      const openNamed = niche.slots.find(
        s =>
          s.max === 1 &&
          (s.role === 'Any' || s.role === def.kind) &&
          !s.requiresPreyPresent &&
          getSlotOccupants(state, niche.id, s.id).length === 0
      );
      const openZone = niche.slots.find(s => s.max > 1) ?? niche.slots[niche.slots.length - 1];
      assignments[u.uid] = { nicheId: bestNicheId, slotId: (openNamed ?? openZone).id };
    }
    return { type: 'ASSIGN_DRIFT', player: aiId, assignments };
  }

  // 3. Daylight Action Priorities

  // Priority A: Play a Plant (prefer Pack III Megaflora > Pack II > Pack I)
  if (ai.plantsPlayedThisGen < ai.maxPlantsThisGen) {
    const playablePlants = ai.hand
      .map((id, idx) => ({ id, idx, def: cardDef(id) }))
      .filter(x => x.def.kind === 'Plant' && canPlayCard(state, aiId, x.idx).ok)
      .sort((a, b) => b.def.tier - a.def.tier);
    if (playablePlants.length > 0) {
      return { type: 'PLAY_PLANT', player: aiId, handIndex: playablePlants[0].idx };
    }
  }

  // Priority B: Play a Predator (highest biomass first!)
  const playablePreds = ai.hand
    .map((id, idx) => ({ id, idx, def: cardDef(id) }))
    .filter(x => x.def.kind === 'Predator' && canPlayCard(state, aiId, x.idx).ok)
    .sort((a, b) => b.def.biomass - a.def.biomass);
  if (playablePreds.length > 0) {
    return { type: 'PLAY_CREATURE', player: aiId, handIndex: playablePreds[0].idx };
  }

  // Priority C: Play a Prey (highest biomass/forage first)
  const playablePrey = ai.hand
    .map((id, idx) => ({ id, idx, def: cardDef(id) }))
    .filter(x => x.def.kind === 'Prey' && canPlayCard(state, aiId, x.idx).ok)
    .sort((a, b) => b.def.biomass + (b.def.forage ?? 0) - (a.def.biomass + (a.def.forage ?? 0)));
  if (playablePrey.length > 0) {
    return { type: 'PLAY_CREATURE', player: aiId, handIndex: playablePrey[0].idx };
  }

  // Priority D: If we haven't played a Plant yet this Gen and have no Plant card in hand, cultivate Barren Soil
  if (ai.plantsPlayedThisGen < ai.maxPlantsThisGen) {
    const anyPlantInHand = ai.hand.some(id => cardDef(id).kind === 'Plant');
    if (!anyPlantInHand) {
      return { type: 'PLAY_BARREN_SOIL', player: aiId };
    }
  }

  // Priority E: Dr. Aris Solis Stage I Burn-Botany if it unlocks a card in hand (or Stage III Biomass burst!)
  if (ai.biologistId === 'aris' && !ai.biologistStage1UsedThisGen) {
    const healthyPlants = ai.board.filter(u => cardDef(u.defId).kind === 'Plant' && !u.stressed);
    if (healthyPlants.length >= 2) {
      const preferPear = healthyPlants.find(u => u.defId === 'prickly_pear') ?? healthyPlants[0];
      const mana = getAvailableMana(ai);
      const wantsMana = ai.hand.some(id => {
        const d = cardDef(id);
        return d.kind !== 'Plant' && d.manaCost === mana.total + 1;
      });
      if (wantsMana || ai.successionStage === 3) {
        return { type: 'BIOLOGIST_ACTION', player: aiId, targetUid: preferPear.uid };
      }
    }
  }

  // Priority F: Cast a useful Force
  for (let i = 0; i < ai.hand.length; i++) {
    const def = cardDef(ai.hand[i]);
    if (def.kind !== 'Event' && def.kind !== 'Weather') continue;
    if (!canPlayCard(state, aiId, i).ok) continue;

    if (def.id === 'flash_heat') {
      const target = ai.board.find(u => u.defId === 'prickly_pear' && !u.stressed) ?? ai.board.find(u => cardDef(u.defId).kind === 'Plant' && !u.stressed);
      if (target) return { type: 'CAST_FORCE', player: aiId, handIndex: i, targetUid: target.uid };
    }
    if (def.id === 'scorching_drought') {
      const oppPlant = opp.board.find(u => cardDef(u.defId).kind === 'Plant' && !u.stressed);
      if (oppPlant) return { type: 'CAST_FORCE', player: aiId, handIndex: i, targetUid: oppPlant.uid };
    }
    if (def.id === 'crushing_depth') {
      const oppTarget = opp.board
        .filter(u => !u.stressed && u.location.zone === 'home')
        .sort((a, b) => cardDef(b.defId).biomass - cardDef(a.defId).biomass)[0];
      if (oppTarget) return { type: 'CAST_FORCE', player: aiId, handIndex: i, targetUid: oppTarget.uid };
    }
    if (def.id === 'riptide_shift') {
      const oppInNamed = opp.board.find(u => {
        if (u.location.zone !== 'niche') return false;
        const slot = NICHES[u.location.nicheId].slots.find(s => s.id === (u.location as { slotId: string }).slotId);
        return slot && slot.max === 1 && !slot.immuneToEvents;
      });
      if (oppInNamed) return { type: 'CAST_FORCE', player: aiId, handIndex: i, targetUid: oppInNamed.uid };
      continue;
    }
    if (def.id === 'sandstorm' || def.id === 'sonar_pulse' || def.id === 'abyssal_surge' || def.id === 'sunbaked_frenzy') {
      return { type: 'CAST_FORCE', player: aiId, handIndex: i };
    }
  }

  // Priority G: Activate Diamondback Matriarch if opponent has Exposed creature
  const matriarch = ai.board.find(u => u.defId === 'diamondback_matriarch' && !u.stressed && !u.exerted);
  if (matriarch) {
    const oppExposed = opp.board.find(u => !u.stressed && u.location.zone !== 'home');
    if (oppExposed) {
      return { type: 'ACTIVATE_ABILITY', player: aiId, sourceUid: matriarch.uid, targetUid: oppExposed.uid };
    }
  }

  // Priority H: Contest an active Niche with Healthy Home Creatures
  if (state.activeNiches.length > 0) {
    const homeCreatures = ai.board
      .filter(u => !u.stressed && u.location.zone === 'home' && cardDef(u.defId).kind !== 'Plant' && !cardDef(u.defId).isToken || (u.defId === 'migrating_megafauna' || u.defId === 'ancient_leviathan'))
      .filter(u => !u.stressed && u.location.zone === 'home' && ((cardDef(u.defId).forage ?? 0) > 0 || (cardDef(u.defId).threat ?? 0) > 0));

    for (const c of homeCreatures) {
      const def = cardDef(c.defId);

      // Aquatic Drift: send to Currents!
      if (def.keywords.includes('Drift') && !def.keywords.includes('Lurk')) {
        return {
          type: 'CONTEST_NICHE',
          player: aiId,
          creatureUid: c.uid,
          nicheId: state.activeNiches[0],
          slotId: 'drift',
          useDrift: true,
        };
      }

      // Pick best legal slot across active Niches
      let bestPick: { nicheId: string; slotId: string; score: number } | null = null;
      for (const nid of state.activeNiches) {
        const niche = NICHES[nid];
        const ev = evaluateNiche(state, nid, false);
        for (const slot of niche.slots) {
          const check = canCommitToSlot(state, aiId, c, niche, slot);
          if (!check.ok) continue;
          // Don't feed weak Prey into a Niche already dominated by huge opposing Threat unless protected/immune
          if (
            def.kind === 'Prey' &&
            ev[otherPlayer(aiId)].threat >= (def.forage ?? 0) + (slot.bonusForage ?? 0) + ev[aiId].threat &&
            !slot.protected &&
            !slot.immuneToScare &&
            !def.keywords.includes('Hardy')
          ) {
            continue;
          }
          let score = niche.epoch * 3;
          if (slot.max === 1) score += 4;
          if (slot.bonusForage && def.kind === 'Prey') score += slot.bonusForage * 2;
          if (slot.bonusThreat && def.kind === 'Predator') score += slot.bonusThreat * 2;
          if (slot.protected) score += 3;
          if (slot.threatCountsAsForage && def.kind === 'Predator') score += 8;
          if (slot.hazardLosersStress && c.defId !== 'dromedary_camel') score -= 3;
          if (!bestPick || score > bestPick.score) {
            bestPick = { nicheId: nid, slotId: slot.id, score };
          }
        }
      }

      if (bestPick) {
        return {
          type: 'CONTEST_NICHE',
          player: aiId,
          creatureUid: c.uid,
          nicheId: bestPick.nicheId,
          slotId: bestPick.slotId,
          useLurk: def.keywords.includes('Lurk'),
        };
      }
    }
  }

  return { type: 'HARD_PASS', player: aiId };
}

export function describeCardShort(defId: string): string {
  const d = CARDS[defId];
  return d ? `${d.name} (${d.kind})` : defId;
}
