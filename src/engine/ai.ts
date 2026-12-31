import { NICHES } from './cards';
import {
  canAmbushFromHand,
  canAmbushIntoSlot,
  canCommitToSlot,
  canMigrateCreature,
  canPlayCard,
  cardDef,
  computeNichePoolSplit,
  countDependentsOnHost,
  evaluateNiche,
  getBracedValue,
  getGorgeValue,
  getSlotOccupants,
  hasPredatorInNiche,
  isNicheLocked,
  isOrganismActive,
  isOrganismDormant,
  isPolarBlizzardActive,
  isSlotLocked,
  otherPlayer,
} from './engine';
import type { GameAction, GameState, PlayerId } from './types';

export function chooseAiAction(state: GameState, pid: PlayerId): GameAction {
  const me = state.players[pid];
  const oppId = otherPlayer(pid);
  const opp = state.players[oppId];

  // 1. Dusk Drift assignments (respects Glacier Seal, Snap Freeze & 1-Predator-per-Niche cap!)
  if (state.phase === 'dusk_drift') {
    const drifters = me.board.filter(u => !u.stressed && !u.parasiteFor && u.location.zone === 'drift');
    const unlockedNiches = state.activeNiches.filter(id => !isNicheLocked(state, id));
    const assignments: Record<string, { nicheId: string; slotId: string }> = {};
    const assignedPredNiches = new Set<string>();
    for (const d of drifters) {
      const def = cardDef(d.defId);
      const eligible = unlockedNiches.filter(
        nid =>
          def.kind !== 'Predator' ||
          def.keywords.includes('Pack') ||
          (!hasPredatorInNiche(state, pid, nid) && !assignedPredNiches.has(nid))
      );
      if (eligible.length === 0) continue;
      let bestNiche = eligible[0];
      let bestSlot = NICHES[bestNiche].slots[NICHES[bestNiche].slots.length - 1].id;
      let bestScore = -999;

      for (const nid of eligible) {
        const niche = NICHES[nid];
        const ev = evaluateNiche(state, nid, false);
        const oppPreyCount = Object.keys(ev[oppId].preyBreakdowns).length;
        const score =
          def.kind === 'Prey'
            ? niche.biomassPool * 2.5 + (ev[pid].effectiveForage <= ev[oppId].effectiveForage ? 4 : 1)
            : oppPreyCount * 5 + (ev[oppId].forage > 0 ? 6 : 1) + niche.biomassPool;
        if (score > bestScore) {
          bestScore = score;
          bestNiche = nid;
          const validSlot =
            niche.slots.find(
              s =>
                !isSlotLocked(state, nid, s.id) &&
                (s.role === 'Any' || s.role === def.kind) &&
                getSlotOccupants(state, nid, s.id).length < s.max
            ) ?? niche.slots[niche.slots.length - 1];
          bestSlot = validSlot.id;
        }
      }
      assignments[d.uid] = { nicheId: bestNiche, slotId: bestSlot };
      if (def.kind === 'Predator' && !def.keywords.includes('Pack')) {
        assignedPredNiches.add(bestNiche);
      }
    }
    return { type: 'ASSIGN_DRIFT', player: pid, assignments };
  }

  // 1b. Free Evolution Rummage (Gen 3 & Gen 6): pitch an unplayable or excess basic Plant for a fresh evolved card!
  if (me.pendingEvolutionRummage) {
    const plantCount = me.board.filter(u => !u.parasiteFor && (u.isWasteland || cardDef(u.defId).kind === 'Plant')).length;
    let discardIdx: number | null = null;
    if (plantCount >= 4) {
      const extraBasicPlant = me.hand.findIndex(id => {
        const d = cardDef(id);
        return d.kind === 'Plant' && d.tier === 1 && (d.supportCapacity ?? 1) <= 1;
      });
      if (extraBasicPlant !== -1) discardIdx = extraBasicPlant;
    }
    if (discardIdx === null && me.hand.length >= 2) {
      const unplayableLowTier = me.hand.findIndex((id, idx) => {
        const d = cardDef(id);
        return d.tier === 1 && d.kind !== 'Plant' && !canPlayCard(state, pid, idx).ok;
      });
      if (unplayableLowTier !== -1) discardIdx = unplayableLowTier;
    }
    return { type: 'EVOLUTION_RUMMAGE', player: pid, discardHandIndex: discardIdx };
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
    // Fallback: pitch an unplayable/excess card face-down as Peat (+1E) or Fodder (1◇ Neutral Socket)!
    const totalPlants = me.board.filter(u => !u.parasiteFor && (u.isWasteland || cardDef(u.defId).kind === 'Plant')).length;
    if (me.hand.length >= 2 && totalPlants < 5) {
      const pitchIdx = me.hand.findIndex((_, idx) => !canPlayCard(state, pid, idx).ok);
      if (pitchIdx !== -1) {
        // Choose Fodder when holding a 1+◇ Prey that lacks a 2nd Plant socket while we already have >=1 matching Plant!
        const hasMatchingOpenPlant = me.board.some(
          u => !u.isWasteland && !u.parasiteFor && !u.stressed && cardDef(u.defId).kind === 'Plant' && countDependentsOnHost(state, u.uid) < (cardDef(u.defId).supportCapacity ?? 1)
        );
        const totalOpenPlantSockets = me.board.reduce((sum, u) => {
          if (u.parasiteFor || u.stressed) return sum;
          if (u.pitchKind === 'fodder') return sum + Math.max(0, 1 - countDependentsOnHost(state, u.uid));
          if (u.isWasteland) return sum;
          const d = cardDef(u.defId);
          return d.kind === 'Plant' ? sum + Math.max(0, (d.supportCapacity ?? 1) - countDependentsOnHost(state, u.uid)) : sum;
        }, 0);
        const wantsFodder =
          hasMatchingOpenPlant &&
          totalOpenPlantSockets === 1 &&
          me.hand.some((id, i) => {
            if (i === pitchIdx) return false;
            const d = cardDef(id);
            return (
              d.kind === 'Prey' &&
              d.foodReq.kind === 'plant' &&
              d.foodReq.count === 2 &&
              (d.foodReq.aspectCount ?? 2) === 1 &&
              d.manaCost <= totalPlants
            );
          });
        return { type: 'PLAY_WASTELAND', player: pid, handIndex: pitchIdx, pitchKind: wantsFodder ? 'fodder' : 'peat' };
      }
    }
  }

  // 2b. Prof. Bramble Epoch I: Reclaim Soil (flip Peat or Fodder into Verdant Canopy Sprout!)
  if (!me.epochAbilityUsedThisGen && me.biologistId === 'bramble' && me.epoch === 1) {
    const waste = me.board.find(u => u.isWasteland);
    if (waste) {
      return { type: 'BIOLOGIST_ACTION', player: pid, targetUid: waste.uid };
    }
  }

  // 3. Migrate a Nomadic (or unanchored Ambush) Dormant Creature if a spare Healthy socket is available!
  const dormantUnit = me.board.find(
    u =>
      !u.stressed &&
      !u.parasiteFor &&
      u.location.zone === 'home' &&
      isOrganismDormant(state, u) &&
      canMigrateCreature(state, pid, u).ok
  );
  if (dormantUnit) {
    return { type: 'MIGRATE_CREATURE', player: pid, creatureUid: dormantUnit.uid };
  }

  // 4. Ambush straight from hand into an open Niche! (Respecting 1-Predator territorial cap!)
  if (state.activeNiches.length > 0 && !isPolarBlizzardActive(state)) {
    const ambushers = me.hand
      .map((defId, idx) => ({ defId, idx, def: cardDef(defId) }))
      .filter(x => x.def.keywords.includes('Ambush') && canAmbushFromHand(state, pid, x.idx).ok)
      .sort((a, b) => b.def.manaCost - a.def.manaCost);
    for (const amb of ambushers) {
      for (const nid of state.activeNiches) {
        const niche = NICHES[nid];
        const slot = niche.slots.find(s => canAmbushIntoSlot(state, amb.defId, niche, s, pid).ok);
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

  // 5. Cast Adaptations & high-impact Forces (preferring Exerted rival Plants for Parched traps!)
  const forceCandidates = me.hand
    .map((defId, idx) => ({ defId, idx, def: cardDef(defId) }))
    .filter(
      x =>
        (x.def.kind === 'Event' || x.def.kind === 'Weather' || x.def.kind === 'Adaptation') &&
        canPlayCard(state, pid, x.idx).ok
    );

  const pickBestParchPlant = () =>
    opp.board
      .filter(u => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed && !u.parched)
      .sort(
        (a, b) =>
          (Number(b.exerted) * 10 + countDependentsOnHost(state, b.uid) * 3) -
          (Number(a.exerted) * 10 + countDependentsOnHost(state, a.uid) * 3)
      )[0];

  for (const fc of forceCandidates) {
    // Permanent Adaptations are high priority early/mid-game!
    if (fc.def.kind === 'Adaptation') {
      const alreadyOwned = (state.activeAdaptations ?? []).some(a => a.owner === pid && a.defId === fc.defId);
      if (!alreadyOwned || fc.defId === 'cordyceps_bloom') {
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx };
      }
    }
    if (fc.defId === 'sonar_pulse') {
      return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx };
    }
    if (fc.defId === 'scorching_drought') {
      const oppPlant = pickBestParchPlant();
      if (oppPlant) {
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx, targetUid: oppPlant.uid };
      }
    }
    if (fc.defId === 'snap_freeze') {
      const oppPlant = pickBestParchPlant();
      if (oppPlant) {
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx, targetUid: oppPlant.uid };
      }
    }
    if (fc.defId === 'glacier_seal' && state.activeNiches.length > 0) {
      // Seal a Niche where we are ALREADY winning!
      const winningNiche = state.activeNiches.find(nid => {
        if (isNicheLocked(state, nid)) return false;
        const ev = evaluateNiche(state, nid, false);
        return ev.winner === pid && ev[pid].effectiveForage > 0;
      });
      if (winningNiche) {
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx, targetNicheId: winningNiche };
      }
    }
    if (fc.defId === 'crushing_depth') {
      // Prioritize finishing an already-Stressed rival Creature (Double-Stress Natural Death -> Fodder!), else highest-dependent host!
      const oppTarget = opp.board
        .filter(
          u =>
            !u.isWasteland &&
            !u.parasiteFor &&
            u.location.zone === 'home' &&
            (cardDef(u.defId).kind !== 'Plant' || !u.stressed)
        )
        .sort((a, b) => {
          const aKill = a.stressed && cardDef(a.defId).kind !== 'Plant' ? 10 : 0;
          const bKill = b.stressed && cardDef(b.defId).kind !== 'Plant' ? 10 : 0;
          return (bKill + countDependentsOnHost(state, b.uid)) - (aKill + countDependentsOnHost(state, a.uid));
        })[0];
      if (oppTarget) {
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx, targetUid: oppTarget.uid };
      }
    }
    if (
      fc.defId === 'sandstorm' &&
      state.activeNiches.length > 0 &&
      !state.activeWeather.some(w => w.defId === 'sandstorm') &&
      state.forecastWeather?.defId !== 'sandstorm'
    ) {
      return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx };
    }
    if (
      fc.defId === 'monsoon_flood' &&
      state.activeNiches.length > 0 &&
      !state.activeWeather.some(w => w.defId === 'monsoon_flood' && w.owner === pid) &&
      !(state.forecastWeather?.defId === 'monsoon_flood' && state.forecastWeather.owner === pid)
    ) {
      return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx };
    }
    if (
      fc.defId === 'polar_blizzard' &&
      state.activeNiches.length > 0 &&
      !isPolarBlizzardActive(state) &&
      state.forecastWeather?.defId !== 'polar_blizzard'
    ) {
      return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx };
    }
    if (fc.defId === 'sunbaked_frenzy' && state.activeNiches.length > 0) {
      return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx };
    }
    if (fc.defId === 'abyssal_surge' && me.board.some(u => !u.parasiteFor && (u.location.zone === 'drift' || u.faceDown))) {
      return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx };
    }
    if (fc.defId === 'flash_heat') {
      // Ecological counterplay: prioritize stressing a Cuckoo-infested plant or Prickly Pear!
      const infested = me.board.find(
        u =>
          !u.isWasteland &&
          !u.parasiteFor &&
          cardDef(u.defId).kind === 'Plant' &&
          !u.stressed &&
          me.board.some(p => Boolean(p.parasiteFor) && p.hostUids.includes(u.uid))
      );
      const pear = me.board.find(u => u.defId === 'prickly_pear' && !u.stressed);
      const anyPlant = me.board.find(u => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed && countDependentsOnHost(state, u.uid) === 0);
      if (infested || pear || anyPlant) {
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx, targetUid: (infested ?? pear ?? anyPlant)!.uid };
      }
    }
    if (fc.defId === 'wildfire_regrowth') {
      const exertedPlants = me.board.filter(u => !u.stressed && !u.parasiteFor && u.exerted && (u.isWasteland || cardDef(u.defId).kind === 'Plant')).length;
      const infested = me.board.find(
        u =>
          !u.isWasteland &&
          !u.parasiteFor &&
          cardDef(u.defId).kind === 'Plant' &&
          !u.stressed &&
          me.board.some(p => Boolean(p.parasiteFor) && p.hostUids.includes(u.uid))
      );
      const sacPlant =
        infested ??
        me.board.find(u => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed && countDependentsOnHost(state, u.uid) === 0);
      if (exertedPlants >= 2 && sacPlant) {
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx, targetUid: sacPlant.uid };
      }
    }
  }

  // 6. Play & Dock Creatures onto physical Food Sockets (including On-Board Invasive Parasites!)
  const creatureCandidates = me.hand
    .map((defId, idx) => ({ defId, idx, def: cardDef(defId) }))
    .filter(x => (x.def.kind === 'Prey' || x.def.kind === 'Predator') && canPlayCard(state, pid, x.idx).ok)
    .sort((a, b) => {
      const scoreDef = (d: typeof a.def) => {
        if (d.id === 'sea_lamprey') return 6.5;
        if (d.id === 'cuckoo_usurper') return 4.2;
        const gorgeBonus = getGorgeValue(d) * 1.7;
        const scavBonus = d.keywords.includes('Scavenge') ? 1.2 : 0;
        return (d.forage ?? 0) + gorgeBonus + scavBonus + (d.threat ?? 0) * 2 + (d.id === 'beaver_dam_engineer' ? 4 : 0);
      };
      return scoreDef(b.def) - scoreDef(a.def);
    });

  if (creatureCandidates[0]) {
    return { type: 'PLAY_CREATURE', player: pid, handIndex: creatureCandidates[0].idx };
  }

  // 7. Activate Exert abilities (Diamondback Matriarch Venom Strike)
  const matriarch = me.board.find(
    u => u.defId === 'diamondback_matriarch' && isOrganismActive(state, u) && !u.exerted && !u.acclimating
  );
  if (matriarch) {
    const oppExposed = opp.board.find(u => !u.stressed && !u.parasiteFor && u.location.zone !== 'home');
    if (oppExposed) {
      return { type: 'ACTIVATE_ABILITY', player: pid, sourceUid: matriarch.uid, targetUid: oppExposed.uid };
    }
  }

  // 7b. Dr. Linnea Frost Epoch I: Grant Braced 2 to an active Prey before contesting!
  if (!me.epochAbilityUsedThisGen && me.biologistId === 'linnea' && me.epoch === 1) {
    const target = me.board.find(
      u =>
        !u.isWasteland &&
        !u.parasiteFor &&
        isOrganismActive(state, u) &&
        cardDef(u.defId).kind === 'Prey' &&
        getBracedValue(u) === 0
    );
    if (target) {
      return { type: 'BIOLOGIST_ACTION', player: pid, targetUid: target.uid };
    }
  }

  // 8. Contest Active Niches (respecting Predator Rest & Feed sheltering, Acclimating, Sealed Niches & 1-Predator cap!)
  if (state.activeNiches.length > 0) {
    // Identify 1 linked Prey per Stressed Predator that should stay Sheltered at Home to nurse that Predator back to health!
    const nursePreyUids = new Set<string>();
    for (const pred of me.board) {
      if (pred.stressed && !pred.parasiteFor && cardDef(pred.defId).kind === 'Predator' && !pred.duskStressedSkipNextDawn) {
        const linkedHealthyPrey = pred.hostUids
          .map(id => me.board.find(u => u.uid === id))
          .filter((h): h is NonNullable<typeof h> => Boolean(h && !h.stressed && !h.parasiteFor && h.location.zone === 'home'))
          .sort((a, b) => (cardDef(a.defId).forage ?? 0) - (cardDef(b.defId).forage ?? 0));
        if (linkedHealthyPrey[0]) {
          nursePreyUids.add(linkedHealthyPrey[0].uid);
        }
      }
    }

    const readyCreatures = me.board
      .filter(
        u =>
          !u.isWasteland &&
          !u.parasiteFor &&
          !nursePreyUids.has(u.uid) &&
          isOrganismActive(state, u) &&
          !u.acclimating &&
          u.location.zone === 'home' &&
          cardDef(u.defId).kind !== 'Plant'
      )
      .sort((a, b) => {
        const da = cardDef(a.defId);
        const db = cardDef(b.defId);
        return (db.forage ?? 0) + (db.threat ?? 0) * 2 - ((da.forage ?? 0) + (da.threat ?? 0) * 2);
      });

    for (const c of readyCreatures) {
      const def = cardDef(c.defId);

      // Aquatic Drift: send to Currents to hide destination until Dusk (unless Polar Blizzard!)
      if (def.keywords.includes('Drift') && !isPolarBlizzardActive(state)) {
        return {
          type: 'CONTEST_NICHE',
          player: pid,
          creatureUid: c.uid,
          nicheId: state.activeNiches[0],
          slotId: 'drift',
          useDrift: true,
        };
      }

      // Score every valid (niche, slot) pair using v0.6 Margin Sweep + Shared Grazing + Gorge/Scavenge intuition!
      let bestPick: { nicheId: string; slotId: string; score: number } | null = null;
      const gorgeVal = getGorgeValue(def);
      const isScavenger = def.keywords.includes('Scavenge');

      for (const nid of state.activeNiches) {
        const niche = NICHES[nid];
        const ev = evaluateNiche(state, nid, false);
        const oppPreyCount = Object.keys(ev[oppId].preyBreakdowns).length;
        for (const slot of niche.slots) {
          const check = canCommitToSlot(state, pid, c, niche, slot);
          if (!check.ok) continue;

          let score = niche.biomassPool * 1.2;
          if (def.kind === 'Prey') {
            const aspectBonus =
              slot.aspectBonusForage && def.aspects.some(a => slot.aspectBonusForage!.aspects.includes(a))
                ? slot.aspectBonusForage.bonus
                : 0;
            const effRawF = (def.forage ?? 0) + c.tempForage + (slot.bonusForage ?? 0) + aspectBonus;
            const immune = Boolean(slot.immuneToScare || c.defId === 'axolotl_matriarch');
            const netF = immune ? effRawF : Math.max(0, effRawF - ev[pid].unshieldedThreat);

            // Exact marginal Biomass swing (my gain + rival denied!) under Margin Sweep + Shared Grazing + Carrying Capacity
            const curMyF = ev[pid].effectiveForage;
            const curOppF = ev[oppId].effectiveForage;
            const proj =
              pid === 'p1'
                ? computeNichePoolSplit(niche.biomassPool, curMyF + netF, curOppF)
                : computeNichePoolSplit(niche.biomassPool, curOppF, curMyF + netF);
            const myDelta = proj.poolHarvest[pid] - ev[pid].poolHarvest;
            const oppDelta = ev[oppId].poolHarvest - proj.poolHarvest[oppId];
            score += (myDelta + oppDelta) * 3.5;

            if (slot.max === 1) score += 1.5;

            // Capitalizer (Gorge) loves piling into a Niche we project to WIN (if it survives Scare!)
            if (gorgeVal > 0 && netF > 0 && proj.winner === pid) {
              score += gorgeVal * 5;
            }
            // Opportunist (Scavenge) loves sneaking into a Niche we are NOT winning where no lethal Scare awaits!
            if (isScavenger && netF > 0 && proj.winner !== pid) {
              score += 4.5;
            }

            // Avoid feeding a fragile Prey straight into lethal unshielded AoE Threat!
            if (ev[pid].unshieldedThreat >= effRawF && !immune && !slot.protected) {
              score -= 9;
            }
          } else {
            score += (slot.bonusThreat ?? 0) * 4;
            if (oppPreyCount > 0) score += 5 + oppPreyCount * 3;
            if (ev[pid].forage > 0 && ev[oppId].threat > 0) score += 6; // Bodyguarding own Prey!
            if (c.defId === 'orca_pod') score += 5; // Wave-Wash creates its own prey target!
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

  // 8b. Use Home Exert abilities on remaining Sheltered Predators (Archerfish Water Jet!)
  const snipePredHome = me.board.find(
    u =>
      u.defId === 'archerfish' &&
      u.location.zone === 'home' &&
      isOrganismActive(state, u) &&
      !u.exerted &&
      !u.acclimating
  );
  if (snipePredHome) {
    const oppExposedPrey = opp.board.find(
      u => !u.stressed && !u.parasiteFor && !u.faceDown && u.location.zone === 'niche' && cardDef(u.defId).kind === 'Prey'
    );
    if (oppExposedPrey) {
      return {
        type: 'ACTIVATE_ABILITY',
        player: pid,
        sourceUid: snipePredHome.uid,
        targetUid: oppExposedPrey.uid,
      };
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
