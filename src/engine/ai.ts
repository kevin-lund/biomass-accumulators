import {
  canAmbushFromHand,
  canAmbushIntoSlot,
  canCommitToSlot,
  canLingerWeather,
  canMigrateCreature,
  canPayMana,
  canPlayCard,
  cardDef,
  checkBiologistSingleUse,
  computeNichePoolSplit,
  countDependentsOnHost,
  evaluateNiche,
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
import { getNicheDef, isCreatureUnit, isFloraUnit, totalSharedDiscardCount } from './v15Helpers';

export function chooseAiAction(state: GameState, pid: PlayerId): GameAction {
  const me = state.players[pid];
  const oppId = otherPlayer(pid);
  const opp = state.players[oppId];

  // 1. Dusk Drift assignments (respects Glacier Seal, Henrik 1-Prey cap & 1-Predator-per-Niche cap!)
  if (state.phase === 'dusk_drift') {
    const drifters = me.board.filter(u => !u.stressed && !u.parasiteFor && u.location.zone === 'drift');
    const unlockedNiches = state.activeNiches.filter(id => !isNicheLocked(state, id));
    const assignments: Record<string, { nicheId: string; slotId: string }> = {};
    const assignedPredNiches = new Set<string>();
    const assignedPreyNiches = new Set<string>();
    for (const d of drifters) {
      const def = cardDef(d.defId);
      const eligible = unlockedNiches.filter(nid => {
        if (def.kind === 'Predator' && !def.keywords.includes('Pack') && !d.tempPack) {
          if (hasPredatorInNiche(state, pid, nid) || assignedPredNiches.has(nid)) return false;
        }
        if (me.biologistId === 'henrik_solberg' && def.kind === 'Prey') {
          const alreadyPrey =
            assignedPreyNiches.has(nid) ||
            me.board.some(
              b => b.uid !== d.uid && isCreatureUnit(b) && cardDef(b.defId).kind === 'Prey' && b.location.zone === 'niche' && b.location.nicheId === nid
            );
          if (alreadyPrey) return false;
        }
        return true;
      });
      if (eligible.length === 0) continue;
      let bestNiche = eligible[0];
      const fallbackNiche = getNicheDef(state, bestNiche);
      let bestSlot = fallbackNiche ? fallbackNiche.slots[fallbackNiche.slots.length - 1].id : 'open';
      let bestScore = -999;

      for (const nid of eligible) {
        const niche = getNicheDef(state, nid);
        if (!niche) continue;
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
      if (def.kind === 'Predator' && !def.keywords.includes('Pack') && !d.tempPack) {
        assignedPredNiches.add(bestNiche);
      }
      if (def.kind === 'Prey') {
        assignedPreyNiches.add(bestNiche);
      }
    }
    return { type: 'ASSIGN_DRIFT', player: pid, assignments };
  }

  // 1b. Free Evolution Rummage (Gen 3 & Gen 6)
  if (me.pendingEvolutionRummage) {
    const plantCount = me.board.filter(u => isFloraUnit(u)).length;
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

  // 2. Daylight: Cultivate Flora (prefer higher tier / Abundant / 0-cost early)
  if (me.plantsPlayedThisGen < me.maxPlantsThisGen) {
    const plantCandidates = me.hand
      .map((defId, idx) => ({ defId, idx, def: cardDef(defId) }))
      .filter(x => x.def.kind === 'Plant' && canPlayCard(state, pid, x.idx).ok)
      .sort(
        (a, b) =>
          (b.def.tier - a.def.tier) * 2 +
          ((b.def.supportCapacity ?? 1) - (a.def.supportCapacity ?? 1)) * 3 -
          (b.def.manaCost - a.def.manaCost)
      );
    if (plantCandidates[0]) {
      return { type: 'PLAY_PLANT', player: pid, handIndex: plantCandidates[0].idx };
    }
    const totalPlants = me.board.filter(u => isFloraUnit(u)).length;
    if (me.hand.length >= 2 && totalPlants < 5) {
      const pitchIdx = me.hand.findIndex((_, idx) => !canPlayCard(state, pid, idx).ok);
      if (pitchIdx !== -1) {
        const hasMatchingOpenPlant = me.board.some(
          u =>
            isFloraUnit(u) &&
            !u.isWasteland &&
            !u.stressed &&
            countDependentsOnHost(state, u.uid) < (cardDef(u.defId).supportCapacity ?? 1)
        );
        const totalOpenPlantSockets = me.board.reduce((sum, u) => {
          if (u.parasiteFor || u.stressed) return sum;
          if (u.pitchKind === 'fodder') return sum + Math.max(0, 1 - countDependentsOnHost(state, u.uid));
          if (u.isWasteland) return sum;
          if (u.isUmbralSoil || u.reclaimedAspect) return sum + Math.max(0, 1 - countDependentsOnHost(state, u.uid));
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

  // 2b. Prune enemy Invasive parasites clogging our board if affordable
  const enemyParasite = me.board.find(u => u.parasiteFor && u.parasiteFor !== pid);
  if (enemyParasite && canPayMana(state, pid, 1, [])) {
    return { type: 'PRUNE_INVASIVE', player: pid, parasiteUid: enemyParasite.uid };
  }

  // 3. Migrate a Dormant Creature if a spare Healthy socket is available
  const dormantUnit = me.board.find(
    u =>
      isCreatureUnit(u) &&
      !u.stressed &&
      u.location.zone === 'home' &&
      isOrganismDormant(state, u) &&
      canMigrateCreature(state, pid, u).ok
  );
  if (dormantUnit) {
    return { type: 'MIGRATE_CREATURE', player: pid, creatureUid: dormantUnit.uid };
  }

  // 4. DL-026 Biologist Single-Use Activated Ability (fire proactively once unlocked/ready!)
  const bioCheck = checkBiologistSingleUse(state, pid);
  if (bioCheck.ok) {
    const shouldFireBio =
      me.biologistId !== 'aris_solis' ||
      state.activeNiches.length > 0 ||
      state.activeWeather.length > 0;
    if (shouldFireBio) {
      return { type: 'BIOLOGIST_ACTION', player: pid };
    }
  }

  // 5. Ambush straight from hand into an open Niche!
  if (state.activeNiches.length > 0) {
    const ambushers = me.hand
      .map((defId, idx) => ({ defId, idx, def: cardDef(defId) }))
      .filter(x => x.def.keywords.includes('Ambush') && canAmbushFromHand(state, pid, x.idx).ok)
      .sort((a, b) => b.def.manaCost - a.def.manaCost);
    for (const amb of ambushers) {
      for (const nid of state.activeNiches) {
        const niche = getNicheDef(state, nid);
        if (!niche) continue;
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

  // 6. Cast Adaptations, Weather & high-impact v1.5 Events
  const forceCandidates = me.hand
    .map((defId, idx) => ({ defId, idx, def: cardDef(defId) }))
    .filter(
      x =>
        (x.def.kind === 'Event' || x.def.kind === 'Weather' || x.def.kind === 'Adaptation') &&
        canPlayCard(state, pid, x.idx).ok
    );

  const pickBestParchPlant = () =>
    opp.board
      .filter(u => isFloraUnit(u) && !u.stressed && !u.parched)
      .sort(
        (a, b) =>
          (Number(b.exerted) * 10 + countDependentsOnHost(state, b.uid) * 3) -
          (Number(a.exerted) * 10 + countDependentsOnHost(state, a.uid) * 3)
      )[0];

  for (const fc of forceCandidates) {
    if (fc.def.kind === 'Adaptation') {
      const alreadyOwned = (state.activeAdaptations ?? []).some(a => a.owner === pid && a.defId === fc.defId);
      if (!alreadyOwned) {
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx };
      }
      continue;
    }

    if (fc.def.kind === 'Weather') {
      const alreadyActiveMine = state.activeWeather.some(w => w.defId === fc.defId && w.owner === pid);
      const alreadyForecastMine = state.forecastWeather?.defId === fc.defId && state.forecastWeather.owner === pid;
      if (!alreadyActiveMine && !alreadyForecastMine && (state.generation >= 2 || fc.defId === 'spring_sunshower' || fc.defId === 'high_tide' || fc.defId === 'pollen_bloom')) {
        const oppPlant = fc.defId === 'scorching_drought' ? pickBestParchPlant() : undefined;
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx, targetUid: oppPlant?.uid };
      }
      continue;
    }

    // Core Set v1.5 Events: avoid wasting combat/niche events on Gen 1 when no Niches exist
    const needsNiche =
      fc.defId === 'sunbreak_surge' ||
      fc.defId === 'overgrowth_cataclysm' ||
      fc.defId === 'tidal_surge' ||
      fc.defId === 'floodplain_surge' ||
      fc.defId === 'upwelling' ||
      fc.defId === 'maelstrom' ||
      fc.defId === 'scorched_charge' ||
      fc.defId === 'sunburn_barrage' ||
      fc.defId === 'pyroclastic_surge' ||
      fc.defId === 'glacial_seal' ||
      fc.defId === 'glacial_avalanche' ||
      fc.defId === 'katabatic_gust' ||
      fc.defId === 'primeval_climax' ||
      fc.defId === 'mycorrhizal_bloom' ||
      fc.defId === 'permafrost_reign' ||
      fc.defId === 'permafrost_entombment';
    if (needsNiche && state.activeNiches.length === 0) continue;

    if (fc.defId === 'glacial_seal') {
      const winningNiche = state.activeNiches.find(nid => {
        if (isNicheLocked(state, nid)) return false;
        const ev = evaluateNiche(state, nid, false);
        return ev.winner === pid && ev[pid].effectiveForage > 0;
      });
      if (winningNiche) {
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx, targetNicheId: winningNiche };
      }
      continue;
    }

    if (fc.defId === 'flash_heat') {
      const sacPlant = me.board.find(u => isFloraUnit(u) && !u.stressed && countDependentsOnHost(state, u.uid) === 0);
      if (sacPlant && me.hand.length >= 2) {
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx, targetUid: sacPlant.uid };
      }
      continue;
    }

    if (fc.defId === 'morning_dew') {
      const hasStressed = me.board.some(u => !u.parasiteFor && u.stressed);
      if (hasStressed || (state.activeWeather.length === 0 && state.activeNiches.length > 0)) {
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx };
      }
      continue;
    }

    if (fc.defId === 'festering_wound') {
      const oppStressed = opp.board.find(u => isCreatureUnit(u) && u.stressed);
      if (oppStressed) {
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx, targetUid: oppStressed.uid };
      }
      continue;
    }

    if (fc.defId === 'riptide') {
      const oppTarget = opp.board.find(u => isCreatureUnit(u) && (u.stressed || u.location.zone !== 'home'));
      if (oppTarget) {
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx, targetUid: oppTarget.uid };
      }
      continue;
    }

    if (fc.defId === 'snap_freeze' || fc.defId === 'dry_season_brushfire') {
      const oppPlant = pickBestParchPlant();
      if (oppPlant || state.activeWeather.length > 0) {
        return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx, targetUid: oppPlant?.uid };
      }
      continue;
    }

    // All other playable v1.5 Events (draw, scout, removal, ramp, buffs, finishers)
    return { type: 'CAST_FORCE', player: pid, handIndex: fc.idx };
  }

  // 7. Play & Dock Creatures onto physical Food Sockets
  const creatureCandidates = me.hand
    .map((defId, idx) => ({ defId, idx, def: cardDef(defId) }))
    .filter(x => (x.def.kind === 'Prey' || x.def.kind === 'Predator') && canPlayCard(state, pid, x.idx).ok)
    .sort((a, b) => {
      const scoreDef = (d: typeof a.def) => {
        const gorgeBonus = getGorgeValue(d) * 1.7;
        const scavBonus = d.keywords.includes('Scavenge') ? 1.2 : 0;
        const swiftBonus = d.keywords.includes('Swift') && state.activeNiches.length > 0 ? 1.8 : 0;
        const sigBonus = d.isSignatureFor ? 2.5 : 0;
        return (d.forage ?? 0) + gorgeBonus + scavBonus + swiftBonus + sigBonus + (d.threat ?? 0) * 2;
      };
      return scoreDef(b.def) - scoreDef(a.def);
    });

  if (creatureCandidates[0]) {
    return { type: 'PLAY_CREATURE', player: pid, handIndex: creatureCandidates[0].idx };
  }

  // 8. Activate v1.5 Creature Exert / Active Abilities
  const cleaner = me.board.find(
    u => u.defId === 'cleaner_wrasse' && isOrganismActive(state, u) && !u.exerted && !u.acclimating
  );
  if (cleaner && me.board.some(u => !u.parasiteFor && u.stressed)) {
    return { type: 'ACTIVATE_ABILITY', player: pid, sourceUid: cleaner.uid };
  }
  const muskOx = me.board.find(
    u => u.defId === 'musk_ox' && isOrganismActive(state, u) && !u.exerted && !u.acclimating
  );
  if (muskOx && state.activeWeather[0]?.owner === pid && canLingerWeather(state)) {
    return { type: 'ACTIVATE_ABILITY', player: pid, sourceUid: muskOx.uid };
  }
  const stag = me.board.find(
    u => u.defId === 'spore_crown_stag' && isOrganismActive(state, u) && !u.abilityUsedThisGen && !u.acclimating
  );
  if (stag && state.activeNiches.length > 0 && totalSharedDiscardCount(state) >= 1) {
    return { type: 'ACTIVATE_ABILITY', player: pid, sourceUid: stag.uid };
  }

  // 9. Contest Active Niches
  if (state.activeNiches.length > 0) {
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
          isCreatureUnit(u) &&
          !nursePreyUids.has(u.uid) &&
          isOrganismActive(state, u) &&
          !u.acclimating &&
          u.location.zone === 'home' &&
          !cardDef(u.defId).keywords.includes('ShelterOnly')
      )
      .sort((a, b) => {
        const da = cardDef(a.defId);
        const db = cardDef(b.defId);
        // Wandering Predators vanish at Dusk — commit them first!
        const wa = a.isWanderingToken ? 20 : 0;
        const wb = b.isWanderingToken ? 20 : 0;
        return wb + (db.forage ?? 0) + (db.threat ?? 0) * 2 - (wa + (da.forage ?? 0) + (da.threat ?? 0) * 2);
      });

    for (const c of readyCreatures) {
      const def = cardDef(c.defId);

      // Drift into Currents (unless Polar Blizzard blocks non-Weathered Drift)
      if ((def.keywords.includes('Drift') || c.tempDrift) && (!isPolarBlizzardActive(state) || def.keywords.includes('Weathered'))) {
        return {
          type: 'CONTEST_NICHE',
          player: pid,
          creatureUid: c.uid,
          nicheId: state.activeNiches[0],
          slotId: 'drift',
          useDrift: true,
        };
      }

      let bestPick: { nicheId: string; slotId: string; score: number } | null = null;
      const gorgeVal = getGorgeValue(def);
      const isScavenger = def.keywords.includes('Scavenge');

      for (const nid of state.activeNiches) {
        const niche = getNicheDef(state, nid);
        if (!niche) continue;
        const ev = evaluateNiche(state, nid, false);
        const oppPreyCount = Object.keys(ev[oppId].preyBreakdowns).length;
        for (const slot of niche.slots) {
          const check = canCommitToSlot(state, pid, c, niche, slot);
          if (!check.ok) continue;

          let score = niche.biomassPool * 1.2 + (c.isWanderingToken ? 8 : 0);
          if (def.kind === 'Prey') {
            const aspectBonus =
              slot.aspectBonusForage && def.aspects.some(a => slot.aspectBonusForage!.aspects.includes(a))
                ? slot.aspectBonusForage.bonus
                : 0;
            const swiftEntry = def.keywords.includes('Swift') && c.enteredGen === state.generation ? 1 : 0;
            const effRawF = (def.forage ?? 0) + swiftEntry + c.tempForage + (slot.bonusForage ?? 0) + aspectBonus;
            const immune = Boolean(slot.immuneToScare);
            const netF = immune ? effRawF : Math.max(0, effRawF - ev[pid].unshieldedThreat);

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
            if (gorgeVal > 0 && netF > 0 && proj.winner === pid) score += gorgeVal * 5;
            if (isScavenger && netF > 0 && proj.winner !== pid) score += 4.5;
            if (ev[pid].unshieldedThreat >= effRawF && !immune && !slot.protected) score -= 9;
          } else {
            score += (slot.bonusThreat ?? 0) * 4;
            if (oppPreyCount > 0) score += 5 + oppPreyCount * 3;
            if (ev[pid].forage > 0 && ev[oppId].threat > 0) score += 6;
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

  return { type: 'HARD_PASS', player: pid };
}
