import { CARDS_V2 } from './cards';
import { BIOLOGISTS_V2, type BiologistId } from './biologists';
import {
  biologistsActive,
  canBounceTarget,
  canLingerWeather,
  canUnitCommit,
  countHealthyFlora,
  findEnergyPayment,
  findHostAssignment,
  getBaseBraced,
  getEffectiveCardCost,
  getFloraAspects,
  getUnitKind,
  getUsedSocketCount,
  hasAdaptation,
  isAnchored,
  isCreature,
  isFlora,
  isInvasive,
  isNicheEmpty,
  isSaprophyte,
  isUnitUnfed,
  isWeathered,
  otherPlayer,
  totalSharedDiscardCount,
  type SimAction,
} from './engine';
import type { BoardUnit, CardDef, GameState, NicheInstance, PlayerId } from './types';

function estimateAvailableEnergy(state: GameState, pid: PlayerId): number {
  const p = state.players[pid];
  let total =
    p.floatingEnergy.V +
    p.floatingEnergy.Q +
    p.floatingEnergy.U +
    p.floatingEnergy.A +
    p.floatingEnergy.F +
    p.floatingEnergy.C;
  for (const u of p.board) {
    if (!isFlora(u) || u.exerted || u.stressed || u.frozenThisGen || u.isFodder) continue;
    if (u.isPeat || u.isUmbralSoil || u.reclaimedAspect) total += 1;
    else total += CARDS_V2[u.defId].energyAmount ?? 0;
  }
  return total;
}

function getPlayableCards(state: GameState, pid: PlayerId): { cardId: string; fromImpulse: boolean }[] {
  const p = state.players[pid];
  const out: { cardId: string; fromImpulse: boolean }[] = [];
  const seen = new Set<string>();
  if (p.impulseCardId) {
    out.push({ cardId: p.impulseCardId, fromImpulse: true });
  }
  for (const cid of p.hand) {
    if (seen.has(cid)) continue;
    seen.add(cid);
    out.push({ cardId: cid, fromImpulse: false });
  }
  return out;
}

function isBeneficialWeatherFor(state: GameState, pid: PlayerId, weatherId: string): boolean {
  const p = state.players[pid];
  if (weatherId === 'pollen_bloom' || weatherId === 'spring_sunshower') return p.aspects.includes('V');
  if (weatherId === 'high_tide' || weatherId === 'jet_stream') return p.aspects.includes('Q');
  if (weatherId === 'new_moon' || weatherId === 'peat_fog') return p.aspects.includes('U');
  if (weatherId === 'scorching_drought' || weatherId === 'red_dust_haboob') return p.aspects.includes('A');
  if (weatherId === 'rime_squall' || weatherId === 'whiteout_blizzard' || weatherId === 'polar_vortex') return p.aspects.includes('F');
  if (weatherId === 'altai_monsoonal_front') return state.activeWeather?.owner === pid || (p.aspects.includes('A') && p.aspects.includes('F'));
  return false;
}

function canPayCard(state: GameState, pid: PlayerId, def: CardDef): boolean {
  const cost = getEffectiveCardCost(state, def, pid);
  return findEnergyPayment(state, pid, cost, def.pips) !== null;
}

function scoreDisplaceTarget(state: GameState, pid: PlayerId, u: BoardUnit, incomingDef: CardDef): number {
  const def = CARDS_V2[u.defId];
  let sc = 0;
  if (def.keywords.includes('Perish')) sc += 25;
  if (u.stressed) sc += 14;
  if (u.defId === 'dune_jerboa') sc += 16; // 0 Pred sockets, great upgrade target!
  if (u.defId === 'canopy_owl' && incomingDef.kind === 'Predator') sc += 10;
  if (u.defId === 'cleaner_wrasse') sc -= 15; // keep Wrasse for nursing unless desperate
  if (u.defId === 'dam_building_beaver' || u.defId === 'channel_carving_hippo') sc -= 25; // keep Constructed Niche!
  // Prefer replacing lower pack / lower stats
  sc += (3 - def.pack) * 6;
  sc -= (def.forage ?? def.threat ?? 0) * 3;
  // Don't displace a unit strictly stronger than incoming
  if (incomingDef.kind === 'Prey' && (def.forage ?? 0) >= (incomingDef.forage ?? 0) && !def.keywords.includes('Perish') && !u.stressed) {
    sc -= 20;
  }
  if (incomingDef.kind === 'Predator' && (def.threat ?? 0) > (incomingDef.threat ?? 0) && !def.keywords.includes('Perish') && !u.stressed) {
    sc -= 25;
  }
  return sc;
}

function findBestDisplaceCandidate(
  state: GameState,
  pid: PlayerId,
  incomingDef: CardDef,
  requireOpenSockets: boolean
): BoardUnit | null {
  const p = state.players[pid];
  const candidates = p.board.filter(
    u =>
      u.location.kind === 'home' &&
      getUnitKind(u) === incomingDef.kind &&
      !isInvasive(u) &&
      !u.isWanderingToken &&
      findHostAssignment(state, pid, incomingDef, u.uid) !== null
  );
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => scoreDisplaceTarget(state, pid, b, incomingDef) - scoreDisplaceTarget(state, pid, a, incomingDef));
  const best = candidates[0];
  const bestScore = scoreDisplaceTarget(state, pid, best, incomingDef);
  // If we don't NEED sockets (optional Displace), only displace if it's genuinely profitable (score > 0 or strong Displace arrival)
  const hasArrivalBonus = [
    'forest_gaur',
    'blue_whale',
    'woolly_mammoth',
    'wildebeest_stampede',
    'giant_river_otter',
    'truffle_boar',
    'steppe_lammergeier',
    'dune_deathstalker',
  ].includes(incomingDef.id);
  if (!requireOpenSockets && bestScore < (hasArrivalBonus ? 2 : 12)) {
    return null;
  }
  return best;
}

function estimateSideForageInNiche(state: GameState, pid: PlayerId, niche: NicheInstance): number {
  const p = state.players[pid];
  const preys = p.board.filter(
    u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche' && u.location.nicheId === niche.id
  );
  const hasShelteredPrey = p.board.some(
    b => getUnitKind(b) === 'Prey' && !isInvasive(b) && b.location.kind === 'home' && !b.stressed
  );
  let sum = 0;
  for (const u of preys) {
    const def = CARDS_V2[u.defId];
    let f = (def.forage ?? 0) + u.tempForage;
    if (niche.forageSlotClaimer === u.uid && !niche.forageSlotFrozen) f += 1;
    if (def.id === 'leatherback_voyager' && preys.length === 1) f += 1;
    if ((def.id === 'reef_manta' || def.id === 'harp_seal') && preys.length === 1 && hasShelteredPrey) f += 1;
    if (def.id === 'tundra_caribou' && state.activeWeather !== null) f += 1;
    if ((def.id === 'canopy_finch' || def.id === 'giant_capybara') && preys.length >= 2) f += 1;
    if (u.tempDoubleForage) f *= 2;
    if (u.tempForageFloorOnePenalty && u.tempForageFloorOnePenalty > 0 && f > 0) {
      f = Math.max(1, f - u.tempForageFloorOnePenalty);
    }
    if (u.tempForageFloorZeroPenalty && u.tempForageFloorZeroPenalty > 0) {
      f = Math.max(0, f - u.tempForageFloorZeroPenalty);
    }
    sum += f;
  }
  return sum;
}

function estimateSideThreatInNiche(state: GameState, pid: PlayerId, niche: NicheInstance): number {
  const preds = state.players[pid].board.filter(
    u => getUnitKind(u) === 'Predator' && u.location.kind === 'niche' && u.location.nicheId === niche.id
  );
  let sum = 0;
  for (const u of preds) {
    const def = CARDS_V2[u.defId];
    let t = (def.threat ?? 0) + u.tempThreat + state.players[pid].predatorGlobalTempThreat;
    if (niche.threatSlotClaimer === u.uid && !niche.threatSlotFrozen) t += 1;
    if ((def.id === 'orca_outrider' || def.id === 'arctic_wolf') && preds.length >= 2) t += 1;
    if (def.id === 'polar_bear' && state.initiative === pid) t += 1;
    if (def.id === 'horned_sand_viper' && state.activeWeather !== null) t += 1;
    if (state.activeWeather?.defId === 'red_dust_haboob') t += 1;
    sum += t;
  }
  return sum;
}

/** Contextual value of a Niche's Utility Bounty (in Biomass-equivalent heuristic points, ~4 pts = 1B) */
function scoreNicheBounty(state: GameState, pid: PlayerId, niche: NicheInstance): number {
  const p = state.players[pid];
  const opp = state.players[otherPlayer(pid)];
  // If winning Biomass closes the game right now, pure Biomass dominates utility
  const closeToGoal = p.biomass >= state.biomassGoal - 6 || opp.biomass >= state.biomassGoal - 6;
  const mult = closeToGoal ? 0.55 : 1.0;
  const hasStressed = p.board.some(u => !isInvasive(u) && (u.stressed || u.parched));
  const hasPred = p.board.some(u => getUnitKind(u) === 'Predator' && !u.isWanderingToken);
  const leanHand = p.hand.length <= 5;
  const trailing = p.biomass < opp.biomass;

  let val = 0;
  switch (niche.bounty) {
    case 'none':
      return 0;
    case 'scout_1':
    case 'rummage_1':
      val = 3;
      break;
    case 'momentum_boon_g3':
      val = 6;
      break;
    case 'rummage_1_impulse_g3':
      val = 7;
      break;
    case 'bank_1c':
      val = 5;
      break;
    case 'scout_1_bank_1c':
      val = 7;
      break;
    case 'cleanse_1':
    case 'cleanse_1_or_scout_1':
      val = hasStressed ? 9 : 3;
      break;
    case 'cleanse_1_scout_1':
      val = hasStressed ? 11 : 4;
      break;
    case 'draw_1':
      val = leanHand ? 10 : 6;
      break;
    case 'gain_fodder':
      val = 10;
      break;
    case 'fodder_or_peat':
      val = 11;
      break;
    case 'seize_initiative_draw_1':
      val = (leanHand ? 10 : 7) + (p.aspects.includes('F') ? 5 : 3);
      break;
    case 'wandering_pred_2t':
      val = hasPred ? 9 : 14;
      break;
    case 'wandering_pred_3t':
      val = hasPred ? 13 : 18;
      break;
    case 'reclaim_discard':
      val = p.discardPile.length >= 2 ? 13 : 10;
      break;
    case 'scout_2_draw_1_trailing_cleanse':
      val = (leanHand ? 12 : 8) + (trailing && hasStressed ? 7 : 0);
      break;
    case 'bank_2c_flush':
      val = 11 + (state.forecastWeather && state.forecastWeather.owner !== pid ? 6 : 0);
      break;
  }
  return Math.round(val * mult);
}

// ============================================================================
// MAIN DAYLIGHT HEURISTIC AI
// ============================================================================

export function chooseHeuristicAction(state: GameState, pid: PlayerId): SimAction {
  const p = state.players[pid];
  const oppPid = otherPlayer(pid);
  const opp = state.players[oppPid];
  const unlockedNiches = state.activeNiches.filter(n => !n.sealed);
  const playable = getPlayableCards(state, pid);

  // -------------------------------------------------------------------------
  // 0. INITIATIVE EMPTY-NICHE SEAL (Glacier Seal / Calving Glacier)
  // -------------------------------------------------------------------------
  if (unlockedNiches.length >= 2 && !state.nicheSealedThisGen) {
    const emptyNiches = unlockedNiches.filter(n => isNicheEmpty(state, n.id));
    if (emptyNiches.length > 0) {
      const readyPreyCount = p.board.filter(u => getUnitKind(u) === 'Prey' && canUnitCommit(state, u)).length;
      const shouldSeal = readyPreyCount <= 2 || p.aspects.includes('F');
      if (shouldSeal) {
        // Pick lowest-pool or secondary empty niche to seal (prefer sealing opponent's Timber Pond or smaller/draw niche)
        emptyNiches.sort((a, b) => (b.constructedOwner === oppPid ? 20 : 0) - (a.constructedOwner === oppPid ? 20 : 0) || a.biomassPool - b.biomassPool);
        const sealTarget = emptyNiches[0];

        const cg = playable.find(x => x.cardId === 'calving_glacier');
        if (cg && canPayCard(state, pid, CARDS_V2['calving_glacier'])) {
          const driftCandidate = p.board.find(
            u => getUnitKind(u) === 'Prey' && !isInvasive(u) && canUnitCommit(state, u) && !CARDS_V2[u.defId].keywords.includes('Ambush')
          );
          const oppBounce = opp.board.find(u => getUnitKind(u) === 'Prey' && canBounceTarget(state, u, pid));
          return {
            type: 'play_phenomenon',
            cardId: 'calving_glacier',
            fromImpulse: cg.fromImpulse,
            mode: 1,
            nicheId: sealTarget.id,
            targetUid: oppBounce?.uid,
            targetUid2: driftCandidate?.uid,
          };
        }

        const gs = playable.find(x => x.cardId === 'glacier_seal');
        if (gs && canPayCard(state, pid, CARDS_V2['glacier_seal'])) {
          return {
            type: 'play_phenomenon',
            cardId: 'glacier_seal',
            fromImpulse: gs.fromImpulse,
            mode: 1,
            nicheId: sealTarget.id,
          };
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // 1. PLAY 1 FLORA PER GENERATION (or Pitch Peat/Fodder if out of Flora)
  // -------------------------------------------------------------------------
  if (p.plantsPlayedThisGen === 0) {
    const floraCards = playable.filter(x => CARDS_V2[x.cardId].kind === 'Flora' && canPayCard(state, pid, CARDS_V2[x.cardId]));
    if (floraCards.length > 0) {
      const hasJerboaGen1 = state.generation === 1 && p.hand.includes('dune_jerboa');
      const availBeforeFlora = estimateAvailableEnergy(state, pid);
      const has2EPreyInHand = p.hand.some(cid => {
        const d = CARDS_V2[cid];
        return d.kind === 'Prey' && !d.keywords.includes('Invasive') && !d.keywords.includes('ShelterOnly') && d.cost === 2;
      });
      const needReadyFloraNow = hasJerboaGen1 || (state.generation === 2 && availBeforeFlora < 2 && has2EPreyInHand);

      const energyFloraCount = p.board.filter(u => isFlora(u) && !u.isFodder && (u.isPeat || u.isUmbralSoil || u.reclaimedAspect || (CARDS_V2[u.defId].energyAmount ?? 0) > 0)).length;
      const hasSocketBlockedPrey = p.hand.some(cid => {
        const d = CARDS_V2[cid];
        return d.kind === 'Prey' && !d.keywords.includes('Invasive') && findHostAssignment(state, pid, d) === null;
      });

      floraCards.sort((a, b) => {
        const da = CARDS_V2[a.cardId];
        const db = CARDS_V2[b.cardId];
        const score = (d: CardDef): number => {
          let s = 0;
          if (hasJerboaGen1) {
            if (!d.keywords.includes('entersExerted') && d.aspects.includes('A')) s += 60;
          }
          if (needReadyFloraNow && !d.keywords.includes('entersExerted') && (d.energyAmount ?? 0) > 0) {
            s += 45;
          }
          if (d.id === 'cathedral_redwood') s += 38;
          if (d.id === 'titan_corpse_flower') s += state.activeWeather ? 36 : 24;
          if (d.energyAmount && d.energyAmount >= 2) s += 30; // Megaflora!
          if (d.id === 'banyan_grove') {
            // v1.3.1 DL-019: 1V, entersExerted, +1V Exert · 2V sockets! Strong Pack II Flora once not energy-starved!
            s += energyFloraCount >= 2 || hasSocketBlockedPrey ? 28 : 10;
          } else if (d.keywords.includes('Abundant')) {
            s += state.generation === 1 ? 36 : 26;
          }
          if (d.id === 'kelp_bed') s += 18;
          if (d.id === 'rot_vein_shelf' && p.hand.includes('marrow_millipede')) s += 20;
          if (d.keywords.includes('Weathered')) s += 14;
          if (d.id === 'boreal_spruce') s += 13;
          if (d.keywords.includes('entersExerted')) {
            s += state.generation === 1 ? 26 : 8;
          } else if ((d.energyAmount ?? 0) > 0) {
            s += 14;
          }
          return s;
        };
        return score(db) - score(da);
      });
      return { type: 'play_flora', cardId: floraCards[0].cardId, fromImpulse: floraCards[0].fromImpulse };
    }

    // No Flora in hand -> consider pitching Peat or Fodder if < 5 Flora on board
    const floraCount = p.board.filter(isFlora).length;
    if (floraCount < 5 && p.hand.length >= 2) {
      // Check if pitching Fodder unlocks a Creature in hand right now, else Peat if energy-starved
      const hasBlockedPrey = p.hand.some(cid => {
        const d = CARDS_V2[cid];
        return d.kind === 'Prey' && !d.keywords.includes('Invasive') && findHostAssignment(state, pid, d) === null;
      });
      // Pick least useful card to pitch (never pitch a Pack III closer or sole playable Creature)
      const pitchCandidates = [...p.hand].sort((a, b) => {
        const da = CARDS_V2[a];
        const db = CARDS_V2[b];
        const val = (d: CardDef) =>
          d.pack * 10 + (d.kind === 'Predator' ? 6 : d.kind === 'Prey' ? 4 : 2) + (d.cost >= 3 && floraCount < 3 ? -6 : 0);
        return val(da) - val(db);
      });
      if (pitchCandidates.length > 0 && (floraCount < 3 || hasBlockedPrey)) {
        return {
          type: 'pitch_flora',
          cardId: pitchCandidates[0],
          tokenKind: hasBlockedPrey ? 'fodder' : 'peat',
        };
      }
    }
  }

  // -------------------------------------------------------------------------
  // 2. CRUCIBLE GRIT IMPULSE (activate early while hand <= 2!)
  // -------------------------------------------------------------------------
  if (
    hasAdaptation(state, pid, 'crucible_grit') &&
    !state.adaptations.find(a => a.owner === pid && a.defId === 'crucible_grit')?.usedThisGen &&
    p.hand.length <= 2 &&
    p.impulseCardId === null &&
    (p.drawPile.length > 0 || p.discardPile.length > 0)
  ) {
    return { type: 'activate_adaptation', defId: 'crucible_grit' };
  }

  // -------------------------------------------------------------------------
  // 3. UNIT UTILITY ACTIVATIONS (Wrasse Nurse, Nomadic Migrate, Stag Pump, Prune)
  // -------------------------------------------------------------------------
  // 3A. Cleaner Wrasse nursing a Stressed Predator
  const stressedPred = p.board.find(u => getUnitKind(u) === 'Predator' && u.stressed && !u.nursedByWrasse);
  if (stressedPred) {
    const wrasse = p.board.find(
      u =>
        u.defId === 'cleaner_wrasse' &&
        !u.abilityUsedThisGen &&
        !u.stressed &&
        !u.exerted &&
        !u.acclimating &&
        !isUnitUnfed(state, u) &&
        u.location.kind === 'home'
    );
    if (wrasse) {
      return { type: 'activate_unit', unitUid: wrasse.uid, ability: 'wrasse_nurse', targetUid: stressedPred.uid };
    }
  }

  // 3B. Nomadic Migrate (dodge Stressed/Parched Flora or trigger Flamingo/Wildebeest bonus!)
  for (const u of p.board) {
    const def = CARDS_V2[u.defId];
    if (!(def.keywords.includes('Nomadic') || u.tempNomadic)) continue;
    if (u.migratedThisGen || u.location.kind !== 'home') continue;
    const badHost = u.hostUids.some(hUid => {
      const h = p.board.find(b => b.uid === hUid);
      return !h || h.stressed || h.parched;
    });
    const wantsBonus =
      (u.defId === 'salt_flat_flamingo' ||
        u.defId === 'alkali_avocet' ||
        (u.defId === 'wildebeest_stampede' && !p.wildebeestTriggeredThisGen)) &&
      unlockedNiches.length > 0;
    if (badHost || wantsBonus) {
      const newHosts = findHostAssignment(state, pid, def, u.uid);
      if (newHosts && newHosts.some(uid => !u.hostUids.includes(uid) || wantsBonus)) {
        return { type: 'activate_unit', unitUid: u.uid, ability: 'nomadic_migrate' };
      }
    }
  }

  // 3B2. Nomad's Instinct Adaptation (1/Gen: Migrate Prey OR Rummage 1 if friendly Flora Stressed this Gen!)
  const niAd = state.adaptations.find(a => a.owner === pid && a.defId === 'nomads_instinct' && !a.usedThisGen);
  if (niAd) {
    // Mode 1: Migrate a Prey with bad host or Flamingo/Avocet/Wildebeest trigger
    const migTarget = p.board.find(u => {
      if (getUnitKind(u) !== 'Prey' || isInvasive(u) || u.location.kind !== 'home') return false;
      const badHost = u.hostUids.some(hUid => {
        const h = p.board.find(b => b.uid === hUid);
        return !h || h.stressed || h.parched;
      });
      const wantsBonus =
        (u.defId === 'salt_flat_flamingo' ||
          u.defId === 'alkali_avocet' ||
          (u.defId === 'wildebeest_stampede' && !p.wildebeestTriggeredThisGen)) &&
        unlockedNiches.length > 0;
      if (!badHost && !wantsBonus) return false;
      return findHostAssignment(state, pid, CARDS_V2[u.defId], u.uid) !== null;
    });
    if (migTarget) {
      return { type: 'activate_adaptation', defId: 'nomads_instinct', mode: 1, targetUid: migTarget.uid };
    }
    if (p.friendlyFloraStressedThisGen && p.hand.length > 0) {
      return { type: 'activate_adaptation', defId: 'nomads_instinct', mode: 2 };
    }
  }

  // 3C. Spore-Crown Stag Pump (+2F for 1 Discard card when contesting — DL-020!)
  if (unlockedNiches.length > 0 && totalSharedDiscardCount(state) >= 1) {
    const stag = p.board.find(
      u => u.defId === 'spore_crown_stag' && !u.abilityUsedThisGen && !u.stressed && !isUnitUnfed(state, u) && (!u.acclimating || u.location.kind === 'niche')
    );
    if (stag) {
      return { type: 'activate_unit', unitUid: stag.uid, ability: 'stag_pump' };
    }
  }

  // 3D. Prune enemy Cordyceps Tendril if we have no Cleanse/Solar Surge/Bounce
  const enemyParasite = p.board.find(u => isInvasive(u) && u.owner === oppPid);
  if (enemyParasite) {
    const host = p.board.find(u => u.uid === enemyParasite.hostUids[0] && isFlora(u) && !u.stressed);
    const hasBetterAnswer =
      playable.some(x => ['morning_dew', 'root_reclamation', 'hoarfrost_shell', 'tidal_surge', 'solar_surge', 'riptide', 'cleaner_wrasse'].includes(x.cardId));
    if (host && !hasBetterAnswer && findEnergyPayment(state, pid, 1, []) !== null && getUsedSocketCount(state, host) <= 1) {
      return { type: 'prune_invasive', parasiteUid: enemyParasite.uid };
    }
  }

  // -------------------------------------------------------------------------
  // 3E. BIOLOGIST SINGLE-USE ACTIVATED ABILITY (Once per Match)
  // -------------------------------------------------------------------------
  if (biologistsActive(state) && !p.biologistSingleUseSpent) {
    const bio = BIOLOGISTS_V2[p.biologistId as BiologistId];
    if (bio && findEnergyPayment(state, pid, bio.singleUseCost, bio.singleUsePips) !== null) {
      switch (bio.id) {
        case 'katya_voronova': {
          const oppStressed = opp.board
            .filter(u => isCreature(u) && !isInvasive(u) && u.stressed)
            .sort((a, b) => (CARDS_V2[b.defId].cost * 5 + (CARDS_V2[b.defId].threat ?? CARDS_V2[b.defId].forage ?? 0)) - (CARDS_V2[a.defId].cost * 5 + (CARDS_V2[a.defId].threat ?? CARDS_V2[a.defId].forage ?? 0)))[0];
          if (p.epoch >= 2 && (state.activeWeather !== null || state.initiative === pid) && oppStressed) {
            return { type: 'activate_biologist', targetUid: oppStressed.uid };
          }
          break;
        }
        case 'layla_kouri': {
          if (p.ambushRevealedThisMatch >= 1) {
            return { type: 'activate_biologist' };
          }
          break;
        }
        case 'henrik_solberg': {
          const preyCnt = p.board.filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && !u.stressed).length;
          if (p.epoch >= 2 && countHealthyFlora(state, pid) >= 4 && preyCnt >= 2 && unlockedNiches.length > 0) {
            return { type: 'activate_biologist' };
          }
          break;
        }
        case 'mara_vance': {
          if (p.epoch >= 2 && p.board.some(u => u.location.kind === 'currents')) {
            return { type: 'activate_biologist' };
          }
          break;
        }
        case 'prof_bramble': {
          const preyCnt = p.board.filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u)).length;
          if (p.board.some(u => u.isFodder) && preyCnt >= 2) {
            return { type: 'activate_biologist' };
          }
          break;
        }
        case 'nadiya_okafor': {
          const hasDriftOrNiche =
            state.activeNiches.some(n => n.constructedOwner === pid) ||
            p.board.some(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && (CARDS_V2[u.defId].keywords.includes('Drift') || u.tempDrift));
          if (countHealthyFlora(state, pid) >= 4 && hasDriftOrNiche) {
            return { type: 'activate_biologist' };
          }
          break;
        }
        case 'linnea_frost': {
          if (p.epoch >= 2 && state.initiative === pid) {
            if (canLingerWeather(state) && isBeneficialWeatherFor(state, pid, state.activeWeather!.defId)) {
              return { type: 'activate_biologist', mode: 1 };
            }
            if (state.forecastWeather && state.forecastWeather.owner !== pid) {
              return { type: 'activate_biologist', mode: 2 };
            }
          }
          break;
        }
        case 'anara_baatar': {
          if (p.epoch >= 3 && state.activeWeather !== null && p.weatherActionsThisMatch >= 2) {
            const activeBad = !isBeneficialWeatherFor(state, pid, state.activeWeather.defId) || state.activeWeather.activeAtDawn;
            const dW = p.discardPile.find(cid => CARDS_V2[cid]?.kind === 'Weather' && cid !== state.activeWeather!.defId && isBeneficialWeatherFor(state, pid, cid));
            const hW = p.hand.find(cid => CARDS_V2[cid]?.kind === 'Weather' && cid !== state.activeWeather!.defId && isBeneficialWeatherFor(state, pid, cid));
            if (activeBad && (dW || hW)) {
              return {
                type: 'activate_biologist',
                weatherCardId: dW ?? hW,
                weatherSource: dW ? 'discard' : 'hand',
              };
            }
          }
          break;
        }
        case 'aris_solis': {
          if (p.epoch >= 2 && unlockedNiches.length > 0) {
            const hostileW = state.activeWeather !== null && !isBeneficialWeatherFor(state, pid, state.activeWeather.defId);
            const activePrey = p.board.filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && !u.stressed && (!u.acclimating || u.location.kind !== 'home'));
            const safeFlora = p.board.find(u => isFlora(u) && !u.stressed && getUsedSocketCount(state, u) === 0);
            if (safeFlora && activePrey.length >= 2 && (hostileW || state.generation >= 5)) {
              return { type: 'activate_biologist', floraUid: safeFlora.uid };
            }
          }
          break;
        }
        case 'tariq_al_rifai': {
          if (p.epoch >= 2 && unlockedNiches.length > 0) {
            const homePrey = p.board.filter(
              u =>
                getUnitKind(u) === 'Prey' &&
                !isInvasive(u) &&
                u.location.kind === 'home' &&
                !u.stressed &&
                !u.acclimating &&
                findHostAssignment(state, pid, CARDS_V2[u.defId], u.uid) !== null
            );
            const hasAvocetOrPair = homePrey.length >= 2 || homePrey.some(u => u.defId === 'alkali_avocet' || u.defId === 'salt_flat_flamingo');
            if (hasAvocetOrPair && state.generation >= 4) {
              return { type: 'activate_biologist', targetUid: homePrey[0]?.uid, targetUid2: homePrey[1]?.uid };
            }
          }
          break;
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // 4. SOLAR SURGE THERMAL BURST (only when it unlocks a bigger play or kills Parasite!)
  // -------------------------------------------------------------------------
  const surge = playable.find(x => x.cardId === 'solar_surge');
  if (surge) {
    const availE = estimateAvailableEnergy(state, pid);
    const wantsBurst = playable.some(x => {
      const d = CARDS_V2[x.cardId];
      return d.id !== 'solar_surge' && d.cost > availE && d.cost <= availE + 2;
    });
    const safeFlora = p.board
      .filter(u => isFlora(u) && !u.stressed)
      .sort((a, b) => {
        const score = (f: BoardUnit) => {
          const hasInv = p.board.some(x => isInvasive(x) && x.hostUids.includes(f.uid));
          const deps = p.board.filter(x => !isInvasive(x) && x.hostUids.includes(f.uid));
          const harmedDeps = deps.filter(
            d => !isSaprophyte(d) && !(isWeathered(d) && (getFloraAspects(f).includes('A') || getFloraAspects(f).includes('F')))
          ).length;
          const sapDeps = deps.filter(isSaprophyte).length;
          return (hasInv ? 40 : 0) + sapDeps * 15 + (f.exerted ? 8 : 0) - harmedDeps * 25;
        };
        return score(b) - score(a);
      })[0];

    if (safeFlora) {
      const hasInv = p.board.some(x => isInvasive(x) && x.hostUids.includes(safeFlora.uid));
      const harmedDeps = p.board.filter(
        x =>
          !isInvasive(x) &&
          x.hostUids.includes(safeFlora.uid) &&
          !isSaprophyte(x) &&
          !(isWeathered(x) && (getFloraAspects(safeFlora).includes('A') || getFloraAspects(safeFlora).includes('F')))
      ).length;
      if (hasInv || (wantsBurst && harmedDeps === 0)) {
        return {
          type: 'play_phenomenon',
          cardId: 'solar_surge',
          fromImpulse: surge.fromImpulse,
          thermalBurstFloraUid: safeFlora.uid,
        };
      }
    }
  }

  // -------------------------------------------------------------------------
  // 5. HIGH-IMPACT REACTIVE & HAYMAKER EVENTS (Executions, Cleanse, Bounce, Parch, Sky)
  // -------------------------------------------------------------------------
  // 5.0 Permafrost Entombment (DL-026 Katya Pack II Sig, 2E [F+U]): Stress Exposed or Stressed opp Creature (draw 1 on kill) OR sac friendly Creature -> draw 2
  const entomb = playable.find(x => x.cardId === 'permafrost_entombment');
  if (entomb && canPayCard(state, pid, CARDS_V2['permafrost_entombment'])) {
    const expTargets = opp.board
      .filter(u => isCreature(u) && !isInvasive(u) && (u.stressed || u.location.kind === 'niche' || u.location.kind === 'currents'))
      .sort((a, b) => ((b.stressed ? 35 : 0) + (CARDS_V2[b.defId].threat ?? CARDS_V2[b.defId].forage ?? 0) * 4) - ((a.stressed ? 35 : 0) + (CARDS_V2[a.defId].threat ?? CARDS_V2[a.defId].forage ?? 0) * 4));
    if (expTargets.length > 0 && (expTargets[0].stressed || (CARDS_V2[expTargets[0].defId].threat ?? CARDS_V2[expTargets[0].defId].forage ?? 0) >= 2)) {
      return { type: 'play_phenomenon', cardId: 'permafrost_entombment', fromImpulse: entomb.fromImpulse, mode: 1, targetUid: expTargets[0].uid };
    }
    const sacTarget = p.board.find(
      u => isCreature(u) && !isInvasive(u) && !u.isWanderingToken && u.location.kind === 'home' && (CARDS_V2[u.defId].keywords.includes('Perish') || u.stressed)
    );
    if (sacTarget && p.hand.length <= 7) {
      return { type: 'play_phenomenon', cardId: 'permafrost_entombment', fromImpulse: entomb.fromImpulse, mode: 2, targetUid: sacTarget.uid };
    }
  }
  // 5A. Reaper's Toll (v1.3.1 DL-019: 4E + Exile 2 Discard -> kill Stressed opposing Creature & Steal 1B!)
  const toll = playable.find(x => x.cardId === 'reapers_toll');
  if (toll && canPayCard(state, pid, CARDS_V2['reapers_toll']) && totalSharedDiscardCount(state) >= 2) {
    const oppStressed = opp.board
      .filter(u => isCreature(u) && !isInvasive(u) && u.stressed)
      .sort((a, b) => (CARDS_V2[b.defId].threat ?? CARDS_V2[b.defId].forage ?? 0) - (CARDS_V2[a.defId].threat ?? CARDS_V2[a.defId].forage ?? 0))[0];
    if (oppStressed) {
      return { type: 'play_phenomenon', cardId: 'reapers_toll', fromImpulse: toll.fromImpulse, targetUid: oppStressed.uid };
    }
  }

  // 5A2. Compost Necromancy (4E, UU): Reanimate strong Pack II-III Creature from EITHER Discard pile!
  const necro = playable.find(x => x.cardId === 'compost_necromancy');
  if (necro && canPayCard(state, pid, CARDS_V2['compost_necromancy'])) {
    const hasReanimTarget = [pid, oppPid].some(srcPid =>
      state.players[srcPid].discardPile.some(cid => {
        const d = CARDS_V2[cid];
        return (
          (d.kind === 'Prey' || d.kind === 'Predator') &&
          !d.keywords.includes('Invasive') &&
          !d.keywords.includes('Apex Displace') &&
          (d.pack >= 2 || d.cost >= 2) &&
          findHostAssignment(state, pid, d) !== null
        );
      })
    );
    if (hasReanimTarget) {
      return { type: 'play_phenomenon', cardId: 'compost_necromancy', fromImpulse: necro.fromImpulse };
    }
  }

  // 5A3. Black-Spore Blight (5E, UU): Exile 4 Discard -> Stress up to 2 opposing Prey in 1 Niche!
  const blight = playable.find(x => x.cardId === 'black_spore_blight');
  if (blight && canPayCard(state, pid, CARDS_V2['black_spore_blight']) && totalSharedDiscardCount(state) >= 4) {
    let bestNid: string | null = null;
    let bestVal = 0;
    for (const n of unlockedNiches) {
      const oppPreyHere = opp.board.filter(
        u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche' && u.location.nicheId === n.id
      );
      if (oppPreyHere.length === 0) continue;
      const val = oppPreyHere.reduce((s, u) => s + (CARDS_V2[u.defId].forage ?? 0) + (u.stressed ? 5 : 2), 0);
      if (val > bestVal) {
        bestVal = val;
        bestNid = n.id;
      }
    }
    if (bestNid && bestVal >= 5) {
      return { type: 'play_phenomenon', cardId: 'black_spore_blight', fromImpulse: blight.fromImpulse, nicheId: bestNid };
    }
  }

  // 5B. Festering Wound (kill Stressed opposing Creature -> Draw 1, OR Stress strong Exposed unit)
  const wound = playable.find(x => x.cardId === 'festering_wound');
  if (wound && canPayCard(state, pid, CARDS_V2['festering_wound'])) {
    const targets = opp.board
      .filter(u => isCreature(u) && !isInvasive(u) && (u.stressed || u.location.kind === 'niche' || u.location.kind === 'currents'))
      .sort((a, b) => {
        const sa = (a.stressed ? 30 : 0) + (a.defId === 'dam_building_beaver' ? 15 : 0) + (CARDS_V2[a.defId].threat ?? CARDS_V2[a.defId].forage ?? 0) * 3;
        const sb = (b.stressed ? 30 : 0) + (b.defId === 'dam_building_beaver' ? 15 : 0) + (CARDS_V2[b.defId].threat ?? CARDS_V2[b.defId].forage ?? 0) * 3;
        return sb - sa;
      });
    if (targets.length > 0 && (targets[0].stressed || (CARDS_V2[targets[0].defId].threat ?? CARDS_V2[targets[0].defId].forage ?? 0) >= 2 || targets[0].defId === 'dam_building_beaver')) {
      return { type: 'play_phenomenon', cardId: 'festering_wound', fromImpulse: wound.fromImpulse, targetUid: targets[0].uid };
    }
  }

  // 5B2. Spore Snare (1U): Anti-Rush Snare — Stress Exposed opposing Prey <=2F (or exile 2 to Stress any Exposed Prey!)
  const snare = playable.find(x => x.cardId === 'spore_snare');
  if (snare && canPayCard(state, pid, CARDS_V2['spore_snare'])) {
    const canExile2 = totalSharedDiscardCount(state) >= 2;
    const snareTargets = opp.board
      .filter(u => {
        if (getUnitKind(u) !== 'Prey' || isInvasive(u)) return false;
        if (u.location.kind !== 'niche' && u.location.kind !== 'currents') return false;
        const effF = (CARDS_V2[u.defId].forage ?? 0) + u.tempForage;
        return effF <= 2 || canExile2;
      })
      .sort((a, b) => {
        const sa = (a.stressed ? 30 : 0) + ((CARDS_V2[a.defId].forage ?? 0) + a.tempForage) * 4 + (CARDS_V2[a.defId].keywords.includes('Swift') ? 6 : 0);
        const sb = (b.stressed ? 30 : 0) + ((CARDS_V2[b.defId].forage ?? 0) + b.tempForage) * 4 + (CARDS_V2[b.defId].keywords.includes('Swift') ? 6 : 0);
        return sb - sa;
      });
    if (snareTargets.length > 0) {
      return { type: 'play_phenomenon', cardId: 'spore_snare', fromImpulse: snare.fromImpulse, targetUid: snareTargets[0].uid };
    }
  }

  // 5C. Cleanse Events when a friendly unit is Stressed/Parched/Infested
  const badFriendly = p.board.find(
    u => !isInvasive(u) && (u.stressed || u.parched || (isFlora(u) && p.board.some(b => isInvasive(b) && b.hostUids.includes(u.uid))))
  );
  if (badFriendly) {
    for (const cid of ['morning_dew', 'sunbreak_surge', 'hoarfrost_shell', 'root_reclamation', 'tidal_surge', 'floodplain_surge']) {
      const card = playable.find(x => x.cardId === cid);
      if (!card || !canPayCard(state, pid, CARDS_V2[cid])) continue;
      if (cid === 'hoarfrost_shell' && badFriendly.location.kind !== 'home') continue;
      return {
        type: 'play_phenomenon',
        cardId: cid,
        fromImpulse: card.fromImpulse,
        mode: cid === 'morning_dew' || cid === 'sunbreak_surge' || cid === 'tidal_surge' ? 1 : 2,
        targetUid: badFriendly.uid,
      };
    }
  }

  // 5D. Root Reclamation Mode 1 (reclaim Fodder/Peat into V Flora)
  const reclaim = playable.find(x => x.cardId === 'root_reclamation');
  if (reclaim && canPayCard(state, pid, CARDS_V2['root_reclamation'])) {
    const soil = p.board.find(u => u.isFodder || u.isPeat);
    if (soil) {
      return { type: 'play_phenomenon', cardId: 'root_reclamation', fromImpulse: reclaim.fromImpulse, mode: 1, targetUid: soil.uid };
    }
  }

  // 5E. Riptide (v1.3.2 DL-020: bounce Exposed/Stressed unanchored opposing Creature + Scout 1, Invasive, or rescue Stressed friendly Prey)
  const riptide = playable.find(x => x.cardId === 'riptide');
  if (riptide && canPayCard(state, pid, CARDS_V2['riptide'])) {
    const oppTargets = [
      ...opp.board.filter(
        u =>
          !isInvasive(u) &&
          canBounceTarget(state, u, pid) &&
          (CARDS_V2[u.defId].cost >= 2 || u.location.kind === 'niche' || u.tempForage > 0 || u.stressed)
      ),
      ...p.board.filter(u => isInvasive(u) && u.owner === oppPid),
    ].sort(
      (a, b) =>
        (CARDS_V2[b.defId].cost * 4 + (b.location.kind === 'niche' ? 8 : 0) + b.tempForage * 4 + (isInvasive(b) ? 10 : 0)) -
        (CARDS_V2[a.defId].cost * 4 + (a.location.kind === 'niche' ? 8 : 0) + a.tempForage * 4 + (isInvasive(a) ? 10 : 0))
    );
    if (oppTargets.length > 0) {
      return { type: 'play_phenomenon', cardId: 'riptide', fromImpulse: riptide.fromImpulse, targetUid: oppTargets[0].uid };
    }
    const rescue = p.board.find(u => isCreature(u) && !isInvasive(u) && u.stressed && !isAnchored(state, u));
    if (rescue) {
      return { type: 'play_phenomenon', cardId: 'riptide', fromImpulse: riptide.fromImpulse, targetUid: rescue.uid };
    }
  }

  // 5F. Sirocco Break (Evaporate hostile Weather OR Parch Exerted loaded opposing Flora)
  const sirocco = playable.find(x => x.cardId === 'sirocco_break');
  if (sirocco && canPayCard(state, pid, CARDS_V2['sirocco_break'])) {
    if (state.activeWeather && !isBeneficialWeatherFor(state, pid, state.activeWeather.defId)) {
      const myPred = p.board.find(u => getUnitKind(u) === 'Predator' && !u.acclimating && !u.stressed);
      return { type: 'play_phenomenon', cardId: 'sirocco_break', fromImpulse: sirocco.fromImpulse, mode: 2, targetUid: myPred?.uid };
    }
    const oppExertedLoaded = opp.board
      .filter(u => isFlora(u) && !u.stressed && !isWeathered(u) && (u.exerted || getUsedSocketCount(state, u) >= 2))
      .sort((a, b) => ((b.exerted ? 20 : 0) + getUsedSocketCount(state, b) * 10) - ((a.exerted ? 20 : 0) + getUsedSocketCount(state, a) * 10))[0];
    if (oppExertedLoaded && (oppExertedLoaded.exerted || getUsedSocketCount(state, oppExertedLoaded) >= 2)) {
      return { type: 'play_phenomenon', cardId: 'sirocco_break', fromImpulse: sirocco.fromImpulse, mode: 1, targetUid: oppExertedLoaded.uid };
    }
  }

  // 5F2. Sunburn Barrage (2E, A): Parch Exerted Flora (immediate Stress + +2B!) or burn +2B when opp has Stressed Creature!
  const sunburn = playable.find(x => x.cardId === 'sunburn_barrage');
  if (sunburn && canPayCard(state, pid, CARDS_V2['sunburn_barrage'])) {
    const oppHasStressedCr = opp.board.some(u => isCreature(u) && !isInvasive(u) && u.stressed);
    const oppFloraTarget = opp.board
      .filter(u => isFlora(u) && !u.stressed && !isWeathered(u))
      .sort((a, b) => ((b.exerted ? 25 : 0) + getUsedSocketCount(state, b) * 8) - ((a.exerted ? 25 : 0) + getUsedSocketCount(state, a) * 8))[0];
    if (oppHasStressedCr || (oppFloraTarget && (oppFloraTarget.exerted || getUsedSocketCount(state, oppFloraTarget) >= 2))) {
      return { type: 'play_phenomenon', cardId: 'sunburn_barrage', fromImpulse: sunburn.fromImpulse, targetUid: oppFloraTarget?.uid };
    }
  }

  // 5F3. Pyroclastic Surge (v1.3.1 DL-019: Parch up to 2 opposing Flora + +1B per Stressed opposing CREATURE, max +3B)!
  const pyro = playable.find(x => x.cardId === 'pyroclastic_surge');
  if (pyro && canPayCard(state, pid, CARDS_V2['pyroclastic_surge'])) {
    const oppNonWeathFlora = opp.board.filter(u => isFlora(u) && !u.stressed && !isWeathered(u));
    const exertedLoadedCnt = oppNonWeathFlora.filter(u => u.exerted && getUsedSocketCount(state, u) >= 1).length;
    const stressedCrCnt = opp.board.filter(u => isCreature(u) && !isInvasive(u) && u.stressed).length;
    if (stressedCrCnt >= 1 || exertedLoadedCnt >= 2) {
      return { type: 'play_phenomenon', cardId: 'pyroclastic_surge', fromImpulse: pyro.fromImpulse };
    }
  }

  // 5G. Chinook Melt (Evaporate + bank +1C + always Draw 1, or Linger + Braced 1)
  const chinook = playable.find(x => x.cardId === 'chinook_melt');
  if (chinook && canPayCard(state, pid, CARDS_V2['chinook_melt'])) {
    if (state.activeWeather && !isBeneficialWeatherFor(state, pid, state.activeWeather.defId)) {
      return { type: 'play_phenomenon', cardId: 'chinook_melt', fromImpulse: chinook.fromImpulse, mode: 1 };
    }
    if (canLingerWeather(state) && isBeneficialWeatherFor(state, pid, state.activeWeather!.defId)) {
      const prey = p.board.find(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && !u.stressed);
      return { type: 'play_phenomenon', cardId: 'chinook_melt', fromImpulse: chinook.fromImpulse, mode: 2, targetUid: prey?.uid };
    }
  }

  // 5H. Whale Fall (2E, QU): Sacrifice Perish/Stressed/spare Creature -> Scout 2 + Draw 2 + ally Prey +2F + unconditional Interception!
  const wf = playable.find(x => x.cardId === 'whale_fall');
  if (wf && canPayCard(state, pid, CARDS_V2['whale_fall']) && p.hand.length <= 8) {
    const sacCandidates = p.board
      .filter(u => isCreature(u) && !isInvasive(u) && !u.isWanderingToken)
      .sort((a, b) => {
        const sc = (u: BoardUnit) =>
          (CARDS_V2[u.defId].keywords.includes('Perish') ? 28 : 0) +
          (u.stressed ? 20 : 0) +
          (CARDS_V2[u.defId].forage !== undefined && CARDS_V2[u.defId].forage! <= 2 ? 10 : 0) -
          (u.location.kind === 'niche' ? 15 : 0);
        return sc(b) - sc(a);
      });
    if (
      sacCandidates.length > 0 &&
      (CARDS_V2[sacCandidates[0].defId].keywords.includes('Perish') ||
        sacCandidates[0].stressed ||
        p.board.filter(isCreature).length >= 2)
    ) {
      const buffAlly = p.board.find(
        u => u.uid !== sacCandidates[0].uid && getUnitKind(u) === 'Prey' && !isInvasive(u) && !u.stressed
      );
      return {
        type: 'play_phenomenon',
        cardId: 'whale_fall',
        fromImpulse: wf.fromImpulse,
        targetUid: sacCandidates[0].uid,
        targetUid2: buffAlly?.uid,
      };
    }
  }

  // 5I. Flash Flood (Pack III modal)
  const ff = playable.find(x => x.cardId === 'flash_flood');
  if (ff && canPayCard(state, pid, CARDS_V2['flash_flood'])) {
    const oppBounce = opp.board.find(u => !isInvasive(u) && canBounceTarget(state, u, pid) && CARDS_V2[u.defId].cost >= 2);
    const badWeather = (state.activeWeather && !isBeneficialWeatherFor(state, pid, state.activeWeather.defId)) || (state.forecastWeather && state.forecastWeather.owner !== pid);
    if (oppBounce || badWeather) {
      return {
        type: 'play_phenomenon',
        cardId: 'flash_flood',
        fromImpulse: ff.fromImpulse,
        mode: badWeather ? 1 : 3,
        mode2: oppBounce ? 2 : 3,
        targetUid: oppBounce?.uid,
      };
    }
  }

  // 5J. Maelstrom (v1.4 DL-022 Pack III Q, 4E 2Q+2): Bounce up to 2 Exposed/Stressed unanchored opp Creatures + Drift 1 Prey + Scout 2!
  const mael = playable.find(x => x.cardId === 'maelstrom');
  if (mael && canPayCard(state, pid, CARDS_V2['maelstrom'])) {
    const oppTargets = [
      ...opp.board.filter(u => !isInvasive(u) && canBounceTarget(state, u, pid)),
      ...p.board.filter(u => isInvasive(u) && u.owner === oppPid),
    ].sort(
      (a, b) =>
        (CARDS_V2[b.defId].cost * 4 + (b.location.kind === 'niche' ? 8 : 0) + (b.stressed ? 5 : 0)) -
        (CARDS_V2[a.defId].cost * 4 + (a.location.kind === 'niche' ? 8 : 0) + (a.stressed ? 5 : 0))
    );
    const hasDriftPrey = p.board.some(
      u => getUnitKind(u) === 'Prey' && !isInvasive(u) && canUnitCommit(state, u) && !CARDS_V2[u.defId].keywords.includes('Ambush')
    );
    if (oppTargets.length >= 2 || (oppTargets.length === 1 && (CARDS_V2[oppTargets[0].defId].cost >= 2 || hasDriftPrey))) {
      return {
        type: 'play_phenomenon',
        cardId: 'maelstrom',
        fromImpulse: mael.fromImpulse,
        targetUid: oppTargets[0]?.uid,
        targetUid2: oppTargets[1]?.uid,
      };
    }
  }

  // 5K. Glacial Avalanche (v1.4 DL-022 Pack III F, 5E 2F+3): Target 1 Niche -> Stress Exposed opp Pred + non-Weathered opp Prey -2F (min 1F) + optional Linger!
  const ga = playable.find(x => x.cardId === 'glacial_avalanche');
  if (ga && canPayCard(state, pid, CARDS_V2['glacial_avalanche']) && unlockedNiches.length > 0) {
    let bestNid: string | null = null;
    let bestScore = 0;
    for (const n of unlockedNiches) {
      const oppPreds = opp.board.filter(u => getUnitKind(u) === 'Predator' && u.location.kind === 'niche' && u.location.nicheId === n.id);
      const oppNonWeathPrey = opp.board.filter(
        u => getUnitKind(u) === 'Prey' && !isInvasive(u) && !isWeathered(u) && u.location.kind === 'niche' && u.location.nicheId === n.id
      );
      const sc =
        oppPreds.reduce((s, u) => s + (u.stressed ? 14 : 7) + (CARDS_V2[u.defId].threat ?? 0) * 2, 0) +
        oppNonWeathPrey.reduce((s, u) => s + Math.min(2, Math.max(0, (CARDS_V2[u.defId].forage ?? 0) + u.tempForage - 1)) * 4, 0);
      if (sc > bestScore) {
        bestScore = sc;
        bestNid = n.id;
      }
    }
    if (bestNid && bestScore >= 7) {
      return { type: 'play_phenomenon', cardId: 'glacial_avalanche', fromImpulse: ga.fromImpulse, nicheId: bestNid };
    }
  }

  // 5L. Still of Winter (v1.4 DL-022 Pack I F, 1F): Mode 1 Linger beneficial fading Weather + draw 1; Mode 2 Freeze open Named Slot (+draw 1 if Sheltered)!
  const sow = playable.find(x => x.cardId === 'still_of_winter');
  if (sow && canPayCard(state, pid, CARDS_V2['still_of_winter'])) {
    if (canLingerWeather(state) && isBeneficialWeatherFor(state, pid, state.activeWeather!.defId)) {
      return { type: 'play_phenomenon', cardId: 'still_of_winter', fromImpulse: sow.fromImpulse, mode: 1 };
    }
  }

  // 5M. Ebb and Flow (v1.4 DL-022 Pack I Q, 1Q): Scout 1, draw 1, optional Migrate Prey if a Prey wants Migration right now!
  const efEarly = playable.find(x => x.cardId === 'ebb_and_flow');
  if (efEarly && canPayCard(state, pid, CARDS_V2['ebb_and_flow']) && p.hand.length <= 8) {
    const migPrey = p.board.find(u => {
      if (getUnitKind(u) !== 'Prey' || isInvasive(u) || u.location.kind !== 'home') return false;
      const badHost = u.hostUids.some(hUid => {
        const h = p.board.find(b => b.uid === hUid);
        return !h || h.stressed || h.parched;
      });
      const wantsBonus = u.defId === 'salt_flat_flamingo' && unlockedNiches.length > 0;
      return (badHost || wantsBonus) && findHostAssignment(state, pid, CARDS_V2[u.defId], u.uid) !== null;
    });
    if (migPrey) {
      return { type: 'play_phenomenon', cardId: 'ebb_and_flow', fromImpulse: efEarly.fromImpulse, targetUid: migPrey.uid };
    }
  }

  // -------------------------------------------------------------------------
  // 6. PLAY CREATURES (Prey & Predators, Displace, Apex Displace, Invasive, Ambush)
  // -------------------------------------------------------------------------
  const creaturePlays: { action: SimAction; score: number }[] = [];
  for (const item of playable) {
    const def = CARDS_V2[item.cardId];
    if (def.kind !== 'Prey' && def.kind !== 'Predator') continue;
    if (!canPayCard(state, pid, def)) continue;

    // Invasive Parasite (Cordyceps Tendril)
    if (def.keywords.includes('Invasive')) {
      const hosts = findHostAssignment(state, pid, def);
      if (hosts) {
        creaturePlays.push({
          action: { type: 'play_creature', cardId: def.id, fromImpulse: item.fromImpulse, hostUids: hosts },
          score: 36,
        });
      }
      continue;
    }

    // Ambush Creatures (play straight into an active unlocked Niche on Gen 2+)
    if (def.keywords.includes('Ambush')) {
      if (unlockedNiches.length === 0) continue;
      const hosts = findHostAssignment(state, pid, def);
      if (!hosts) continue;
      // Pick best Niche for this Ambush
      let bestNiche: NicheInstance | null = null;
      let bestNScore = -999;
      for (const n of unlockedNiches) {
        if (def.kind === 'Predator' && !def.keywords.includes('Pack')) {
          const hasNonPack = p.board.some(
            u =>
              getUnitKind(u) === 'Predator' &&
              u.location.kind === 'niche' &&
              u.location.nicheId === n.id &&
              !(CARDS_V2[u.defId].keywords.includes('Pack') || !!u.tempPack)
          );
          if (hasNonPack) continue;
        }
        const oppPrey = opp.board.filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche' && u.location.nicheId === n.id);
        const oppPredT = estimateSideThreatInNiche(state, oppPid, n);
        let ns = n.biomassPool * 4 + scoreNicheBounty(state, pid, n);
        if (def.kind === 'Predator') {
          ns += oppPrey.length * 10;
          if ((def.threat ?? 0) > oppPredT) ns += 12;
        } else {
          ns -= oppPredT * 4;
        }
        if (ns > bestNScore) {
          bestNScore = ns;
          bestNiche = n;
        }
      }
      if (bestNiche) {
        let sc = def.pack * 12 + (def.threat ?? def.forage ?? 0) * 5 + 14;
        if (def.id === 'death_cap_hopper' && state.generation === 2) sc += 38;
        if (hasAdaptation(state, pid, 'hollow_permafrost') && state.firstPassedThisGen === null) sc += 15;
        creaturePlays.push({
          action: {
            type: 'play_creature',
            cardId: def.id,
            fromImpulse: item.fromImpulse,
            hostUids: hosts,
            ambushNicheId: bestNiche.id,
          },
          score: sc,
        });
      }
      continue;
    }

    // Mandatory Apex Displace (Martial Eagle)
    if (def.keywords.includes('Apex Displace')) {
      const disp = findBestDisplaceCandidate(state, pid, def, true);
      if (!disp) continue;
      const hosts = findHostAssignment(state, pid, def, disp.uid);
      if (!hosts) continue;
      creaturePlays.push({
        action: { type: 'play_creature', cardId: def.id, fromImpulse: item.fromImpulse, hostUids: hosts, displaceUid: disp.uid },
        score: 76,
      });
      continue;
    }

    // Regular or Optional Displace Creature
    const directHosts = findHostAssignment(state, pid, def);
    let chosenDisplace: BoardUnit | null = null;
    if (def.keywords.includes('Displace')) {
      chosenDisplace = findBestDisplaceCandidate(state, pid, def, directHosts === null);
    }

    const finalHosts = chosenDisplace ? findHostAssignment(state, pid, def, chosenDisplace.uid) : directHosts;
    if (!finalHosts) continue;

    const contestingPreyOnBoard = p.board.filter(
      u => getUnitKind(u) === 'Prey' && !isInvasive(u) && !CARDS_V2[u.defId].keywords.includes('ShelterOnly')
    ).length;

    let sc = def.pack * 11 + (def.forage ?? 0) * 5 + (def.threat ?? 0) * 6;
    if (def.kind === 'Prey' && !def.keywords.includes('ShelterOnly')) {
      if (contestingPreyOnBoard === 0) sc += 42;
      else if (contestingPreyOnBoard === 1 && state.generation >= 3) sc += 18;
    }
    if (def.id === 'dune_jerboa' && state.generation === 1) sc += 50;
    if (def.id === 'pronghorn_runner' && state.generation === 2) sc += 32;
    if (def.kind === 'Predator' && def.foodReq.slots.length === 1 && state.generation <= 4) sc += 34; // P0-01 Gen 3-4 bridge!
    if (def.kind === 'Predator' && def.foodReq.slots.length === 2 && state.generation >= 4) sc += 18;
    if (def.id === 'dam_building_beaver' || def.id === 'channel_carving_hippo') sc += 22;
    if (def.id === 'cleaner_wrasse') {
      sc += badFriendly || stressedPred ? 24 : contestingPreyOnBoard === 0 ? -15 : 8;
    }
    if (def.id === 'blue_whale') sc += 44; // v1.3 7F/Gorge 3 Tidal Wave bomb!
    if (def.id === 'polar_bear') sc += 38; // v1.3 5T/6T multi-Clash-Stress apex!
    if (def.id === 'woolly_mammoth') sc += 34; // v1.3 4E 5F/B3!
    if (
      def.id === 'orca_matriarch' ||
      def.id === 'silverback_guardian' ||
      def.id === 'steppe_lammergeier' ||
      def.id === 'giant_river_otter' ||
      def.id === 'savanna_bull_elephant' ||
      def.id === 'tusked_narwhal' ||
      def.id === 'timberline_grizzly'
    ) {
      sc += 28;
    }
    if (chosenDisplace) sc += 10;

    creaturePlays.push({
      action: {
        type: 'play_creature',
        cardId: def.id,
        fromImpulse: item.fromImpulse,
        hostUids: finalHosts,
        displaceUid: chosenDisplace?.uid,
      },
      score: sc,
    });
  }

  // Also score Adaptations & Weathers alongside Creatures so we don't ignore them or skip crucial Gen 2 Prey!
  const contestingPreyNow = p.board.filter(
    u => getUnitKind(u) === 'Prey' && !isInvasive(u) && !CARDS_V2[u.defId].keywords.includes('ShelterOnly')
  ).length;
  const macroPlays: { action: SimAction; score: number }[] = [...creaturePlays];

  for (const item of playable) {
    const def = CARDS_V2[item.cardId];
    if (!canPayCard(state, pid, def)) continue;

    if (def.kind === 'Adaptation') {
      if (hasAdaptation(state, pid, def.id)) continue; // avoid duplicate non-stacking Adaptation
      let sc = def.pack * 12 + 16;
      if (def.id === 'primeval_climax' || def.id === 'permafrost_reign' || def.id === 'pelagic_mastery') sc += 18;
      if (def.id === 'reef_sanctuary') sc += 14;
      if (def.id === 'nomads_instinct') sc += 14;
      if (def.id === 'mycelial_network' || def.id === 'winter_reserve' || def.id === 'hollow_permafrost') sc += 10;
      if (contestingPreyNow === 0 && def.id !== 'nomads_instinct') sc -= 35;
      else if (contestingPreyNow === 1 && state.generation <= 3 && def.id !== 'nomads_instinct') sc -= 14;
      if (state.generation <= 2 && def.id !== 'nomads_instinct') sc -= 20;
      if (def.id === 'nomads_instinct' && state.generation === 1 && contestingPreyNow === 0) sc -= 12;
      macroPlays.push({
        action: { type: 'play_phenomenon', cardId: def.id, fromImpulse: item.fromImpulse },
        score: sc,
      });
    } else if (def.kind === 'Weather') {
      const skiesClear = state.activeWeather === null;
      const hostileActive = state.activeWeather !== null && !isBeneficialWeatherFor(state, pid, state.activeWeather.defId);
      const alreadyMine = state.activeWeather?.defId === def.id;
      const jetCanDisplace = def.id === 'jet_stream' && (skiesClear || !state.activeWeather!.lingering);
      if (!alreadyMine && (skiesClear || hostileActive || jetCanDisplace)) {
        let sc = def.pack * 11 + (skiesClear ? 14 : 9);
        if (def.id === 'rime_squall') {
          const oppHasSwift = opp.board.some(u => getUnitKind(u) === 'Prey' && CARDS_V2[u.defId].keywords.includes('Swift'));
          sc += oppHasSwift ? 22 : 10;
          if (state.generation >= 2 && contestingPreyNow >= 1) sc += 8;
        }
        if (def.id === 'spring_sunshower') {
          const hasDiscountablePrey =
            p.preyPlayedThisGen === 0 &&
            playable.some(x => {
              const d = CARDS_V2[x.cardId];
              return d.kind === 'Prey' && !d.keywords.includes('Invasive') && d.cost >= 2 && findHostAssignment(state, pid, d) !== null;
            });
          sc += skiesClear ? 16 : 4;
          if (hasDiscountablePrey) sc += 26;
          if (unlockedNiches.length > 0 && contestingPreyNow >= 1) sc += 10;
        }
        if (def.id === 'peat_fog') {
          const hasSapOrPerish = p.board.some(
            u => !isInvasive(u) && (isSaprophyte(u) || CARDS_V2[u.defId].keywords.includes('Perish'))
          );
          sc += hasSapOrPerish ? 20 : 8;
          if (state.generation >= 2 && contestingPreyNow >= 1) sc += 8;
        }
        if (contestingPreyNow === 0 && def.id !== 'spring_sunshower') sc -= 35;
        else if (contestingPreyNow === 1 && state.generation <= 2 && def.id !== 'rime_squall' && def.id !== 'spring_sunshower' && def.id !== 'peat_fog') sc -= 18;
        if (state.generation === 1) sc -= 30;
        if (def.id === 'jet_stream') sc += 18; // Immediate sky authority + Scout 3 + Draw 1!
        if (def.id === 'red_dust_haboob' || def.id === 'polar_vortex') sc += 14;
        macroPlays.push({
          action: { type: 'play_phenomenon', cardId: def.id, fromImpulse: item.fromImpulse },
          score: sc,
        });
      }
    }
  }

  // Reserve 5E for Overgrowth Cataclysm when we have >=2 active/ready Prey and unlocked Niches so we commit & fire our Pack III closer!
  const readyOrCommittedPreyCount = p.board.filter(
    u => getUnitKind(u) === 'Prey' && !isInvasive(u) && (canUnitCommit(state, u) || u.location.kind === 'niche')
  ).length;
  const holdForOvergrowth =
    unlockedNiches.length > 0 &&
    readyOrCommittedPreyCount >= 2 &&
    playable.some(x => x.cardId === 'overgrowth_cataclysm') &&
    canPayCard(state, pid, CARDS_V2['overgrowth_cataclysm']);

  // Play top Creature/Adaptation/Weather before committing (lowered threshold so 2F Pack I Prey never get skipped!)
  if (macroPlays.length > 0 && !holdForOvergrowth) {
    macroPlays.sort((a, b) => b.score - a.score);
    if (macroPlays[0].score >= 16 || unlockedNiches.length === 0) {
      return macroPlays[0].action;
    }
  }

  // -------------------------------------------------------------------------
  // 7. COMMIT READY CREATURES TO NICHES / CURRENTS
  // -------------------------------------------------------------------------
  if (unlockedNiches.length > 0) {
    const readyUnits = p.board.filter(u => canUnitCommit(state, u));

    // Order: Prey first (especially Boreal Moose & Drift), then Predators (Canopy Owl after Prey, Pack after partner!)
    readyUnits.sort((a, b) => {
      const ka = getUnitKind(a) === 'Prey' ? 0 : 1;
      const kb = getUnitKind(b) === 'Prey' ? 0 : 1;
      if (ka !== kb) return ka - kb;
      if (a.defId === 'boreal_moose') return -1;
      if (b.defId === 'boreal_moose') return 1;
      if (a.defId === 'canopy_owl') return 1;
      if (b.defId === 'canopy_owl') return -1;
      return (CARDS_V2[b.defId].forage ?? CARDS_V2[b.defId].threat ?? 0) - (CARDS_V2[a.defId].forage ?? CARDS_V2[a.defId].threat ?? 0);
    });

    const totalReadyPrey = readyUnits.filter(u => getUnitKind(u) === 'Prey').length;
    const alreadyShelteredPrey = p.board.filter(
      u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'home' && !canUnitCommit(state, u) && !u.stressed
    ).length;

    // Smart Overgrowth Cataclysm timing: if we already committed Prey to a Niche AND still have 1 ready Prey at Home,
    // cast Overgrowth Cataclysm now so our committed Niche doubles AND our ready Prey walks straight into the new 4B Sunlit Glade!
    const ogPre = playable.find(x => x.cardId === 'overgrowth_cataclysm');
    if (ogPre && totalReadyPrey >= 1 && canPayCard(state, pid, CARDS_V2['overgrowth_cataclysm'])) {
      let bestOgNiche: NicheInstance | null = null;
      let bestOgF = 0;
      for (const n of unlockedNiches) {
        const myF = estimateSideForageInNiche(state, pid, n);
        if (myF > bestOgF) {
          bestOgF = myF;
          bestOgNiche = n;
        }
      }
      if (bestOgNiche && bestOgF >= 3) {
        return {
          type: 'play_phenomenon',
          cardId: 'overgrowth_cataclysm',
          fromImpulse: ogPre.fromImpulse,
          nicheId: bestOgNiche.id,
        };
      }
    }

    for (const u of readyUnits) {
      const def = CARDS_V2[u.defId];

      // Check Blizzard 2nd-commit 1E tax
      const blizzardTax =
        state.activeWeather?.defId === 'whiteout_blizzard' && !isWeathered(u) && p.nonWeatheredCommitsThisGen >= 1;
      if (blizzardTax && findEnergyPayment(state, pid, 1, []) === null) continue;

      // Keep Dam-Building Beaver Sheltered if opponent has serious Threat and we have other Prey
      if (u.defId === 'dam_building_beaver' && totalReadyPrey >= 2) {
        const oppHasThreat = opp.board.some(b => getUnitKind(b) === 'Predator' && !b.acclimating && !b.stressed && (CARDS_V2[b.defId].threat ?? 0) >= 2);
        if (oppHasThreat) continue;
      }

      // Keep 1 low-Forage Prey Sheltered if Pelagic Mastery or Reef Sanctuary is active and no other Sheltered Prey exists
      if (
        getUnitKind(u) === 'Prey' &&
        (hasAdaptation(state, pid, 'pelagic_mastery') || hasAdaptation(state, pid, 'reef_sanctuary')) &&
        alreadyShelteredPrey === 0 &&
        totalReadyPrey >= 2 &&
        (def.forage ?? 0) <= 2
      ) {
        continue;
      }

      // Keep 1 linked Prey Sheltered if a Stressed Predator depends on it and wasn't nursed by Wrasse
      if (
        getUnitKind(u) === 'Prey' &&
        totalReadyPrey >= 2 &&
        p.board.some(pred => getUnitKind(pred) === 'Predator' && pred.stressed && !pred.nursedByWrasse && pred.hostUids.includes(u.uid))
      ) {
        continue;
      }

      // Musk Ox Sheltered Linger check: if beneficial Weather is fading & we have 1F + another Prey, Linger instead of committing!
      if (
        u.defId === 'musk_ox' &&
        !u.abilityUsedThisGen &&
        canLingerWeather(state) &&
        isBeneficialWeatherFor(state, pid, state.activeWeather!.defId) &&
        findEnergyPayment(state, pid, 1, ['F']) !== null &&
        totalReadyPrey >= 2
      ) {
        return { type: 'activate_unit', unitUid: u.uid, ability: 'musk_ox_linger' };
      }

      // Dr. Henrik Solberg: while Deep Dormancy is active, keep 1 Prey Sheltered if we already committed a Prey to each Niche or have a spare!
      const henrikLocked = biologistsActive(state) && p.biologistId === 'henrik_solberg' && !p.biologistUnlocked;

      // Drift Units -> Currents when >=2 unlocked Niches OR Abyssal Anglerfish / Reef Sanctuary / Mara / Nadiya synergy!
      const hasDrift = def.keywords.includes('Drift') || u.tempDrift;
      const hasDriftPayoff =
        hasAdaptation(state, pid, 'reef_sanctuary') ||
        p.hand.includes('abyssal_anglerfish') ||
        p.board.some(b => b.defId === 'abyssal_anglerfish' && b.hiddenAmbush) ||
        (biologistsActive(state) && p.biologistId === 'mara_vance' && !p.biologistBaseUsedThisGen) ||
        (biologistsActive(state) && p.biologistId === 'nadiya_okafor' && p.biologistUnlocked && !p.biologistUnlockUsedThisGen);
      if (hasDrift && (unlockedNiches.length >= 2 || hasDriftPayoff)) {
        return { type: 'commit_unit', unitUid: u.uid, target: 'currents' };
      }

      // Pick best unlocked Niche
      let bestNiche: NicheInstance | null = null;
      let bestScore = -999;

      for (const n of unlockedNiches) {
        if (getUnitKind(u) === 'Predator') {
          const friendlyPredsHere = p.board.filter(
            b => getUnitKind(b) === 'Predator' && b.location.kind === 'niche' && b.location.nicheId === n.id
          );
          if (friendlyPredsHere.length > 0 && !(def.keywords.includes('Pack') || !!u.tempPack)) {
            if (friendlyPredsHere.some(b => !(CARDS_V2[b.defId].keywords.includes('Pack') || !!b.tempPack))) continue;
          }
        }

        const myPreyHere = p.board.filter(
          b => getUnitKind(b) === 'Prey' && !isInvasive(b) && b.location.kind === 'niche' && b.location.nicheId === n.id
        );
        if (henrikLocked && getUnitKind(u) === 'Prey' && myPreyHere.length >= 1) {
          continue;
        }
        const oppPreyHere = opp.board.filter(
          b => getUnitKind(b) === 'Prey' && !isInvasive(b) && b.location.kind === 'niche' && b.location.nicheId === n.id
        );
        const myPredsHere = p.board.filter(
          b => getUnitKind(b) === 'Predator' && b.location.kind === 'niche' && b.location.nicheId === n.id
        );
        const myF = estimateSideForageInNiche(state, pid, n);
        const oppF = estimateSideForageInNiche(state, oppPid, n);
        const myT = estimateSideThreatInNiche(state, pid, n);
        const oppT = estimateSideThreatInNiche(state, oppPid, n);

        let sc = n.biomassPool * 4 + scoreNicheBounty(state, pid, n);

        if (getUnitKind(u) === 'Prey') {
          if (!n.forageSlotClaimer && !n.forageSlotFrozen) sc += 5;
          const isSoloLover =
            u.defId === 'reef_manta' ||
            u.defId === 'leatherback_voyager' ||
            u.defId === 'harp_seal' ||
            u.defId === 'blue_whale' ||
            state.activeWeather?.defId === 'high_tide' ||
            hasAdaptation(state, pid, 'pelagic_mastery') ||
            (biologistsActive(state) && p.biologistId === 'henrik_solberg');
          const isFlockLover =
            u.defId === 'canopy_finch' ||
            u.defId === 'forest_gaur' ||
            u.defId === 'boreal_moose' ||
            u.defId === 'giant_capybara' ||
            state.activeWeather?.defId === 'pollen_bloom' ||
            (biologistsActive(state) && p.biologistId === 'prof_bramble' && p.biologistUnlocked);

          if (isSoloLover && myPreyHere.length > 0) sc -= 12;
          if (isFlockLover && myPreyHere.length > 0) sc += 8;

          // Spread across >=2 Niches for Primeval Climax / Understory Canopy / Savanna Bull Elephant / Giant River Otter / Nadiya!
          const wantsSpread =
            hasAdaptation(state, pid, 'primeval_climax') ||
            hasAdaptation(state, pid, 'understory_canopy') ||
            p.board.some(b => b.defId === 'savanna_bull_elephant' || b.defId === 'giant_river_otter') ||
            (biologistsActive(state) && p.biologistId === 'nadiya_okafor');
          if (wantsSpread && myPreyHere.length === 0) sc += 14;

          // Avoid suiciding into high opposing Threat unless Braced/big enough to survive
          const netOppT = Math.max(0, oppT - myT - getBaseBraced(u) - u.tempBraced);
          const myBaseF = (def.forage ?? 0) + u.tempForage;
          if (netOppT >= myBaseF) sc -= 18;
          if (myF <= oppF && myF + myBaseF > oppF) sc += 12; // flips the Niche win!
        } else {
          // Predator
          if (!n.threatSlotClaimer && !n.threatSlotFrozen) sc += 4;
          const isWard = (def.ward ?? 0) > 0;
          if (isWard) {
            // Ward Predators protect our own Prey against opposing Threat!
            sc += myPreyHere.length * 8 + (oppT > 0 ? 18 : 0);
          } else {
            sc += oppPreyHere.length * 10;
            const myPredT = (def.threat ?? 0) + u.tempThreat;
            if (myT + myPredT > oppT && oppPreyHere.length > 0) sc += 14;
            if (def.keywords.includes('Pack') && myPredsHere.length > 0) sc += 8;
          }
        }

        if (sc > bestScore) {
          bestScore = sc;
          bestNiche = n;
        }
      }

      if (bestNiche) {
        // Boreal Moose Trailbreaker dual-commit (disabled while Henrik Deep Dormancy cap is active!)
        let moosePartnerUid: string | undefined;
        if (u.defId === 'boreal_moose' && !p.mooseUsedThisGen && !henrikLocked) {
          const partner = readyUnits.find(
            other => other.uid !== u.uid && getUnitKind(other) === 'Prey' && other.defId !== 'dam_building_beaver' && other.defId !== 'channel_carving_hippo'
          );
          if (partner) {
            const extraBlizz =
              state.activeWeather?.defId === 'whiteout_blizzard' &&
              (!isWeathered(u) ? 1 : 0) + (!isWeathered(partner) ? 1 : 0) + p.nonWeatheredCommitsThisGen >= 2
                ? 2
                : 0;
            if (extraBlizz === 0 || findEnergyPayment(state, pid, extraBlizz, []) !== null) {
              moosePartnerUid = partner.uid;
            }
          }
        }

        // Leopard Seal partnered sky control
        let leopardSkyMode: 'flush' | 'linger' | undefined;
        if (u.defId === 'leopard_seal') {
          const hasPartner = p.board.some(
            b => getUnitKind(b) === 'Predator' && b.location.kind === 'niche' && b.location.nicheId === bestNiche!.id
          );
          if (hasPartner && findEnergyPayment(state, pid, 1, []) !== null) {
            if (canLingerWeather(state) && isBeneficialWeatherFor(state, pid, state.activeWeather!.defId)) {
              leopardSkyMode = 'linger';
            } else if (state.forecastWeather && state.forecastWeather.owner !== pid) {
              leopardSkyMode = 'flush';
            }
          }
        }

        return {
          type: 'commit_unit',
          unitUid: u.uid,
          target: bestNiche.id,
          moosePartnerUid,
          leopardSkyMode,
        };
      }
    }
  }

  // -------------------------------------------------------------------------
  // 8. POST-COMMIT COMBAT EVENTS, ADAPTATIONS & REMAINING PLAYS
  // -------------------------------------------------------------------------
  // High-value Rush/Tempo Buffs that fire even ahead of Pass-First:
  // 8A. Scorched Charge (1A): +2F Dusk on committed Prey; wins Niche -> +1B + Impulse 1!
  const scCard = playable.find(x => x.cardId === 'scorched_charge');
  if (scCard && canPayCard(state, pid, CARDS_V2['scorched_charge']) && unlockedNiches.length > 0) {
    const committedPrey = p.board
      .filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && (u.location.kind === 'niche' || u.location.kind === 'currents') && !p.scorchedChargeUids.includes(u.uid))
      .sort((a, b) => {
        const scU = (u: BoardUnit) => {
          const nid = u.location.kind === 'niche' ? u.location.nicheId : null;
          const n = nid ? unlockedNiches.find(x => x.id === nid) : null;
          const myF = n ? estimateSideForageInNiche(state, pid, n) : 0;
          const oppF = n ? estimateSideForageInNiche(state, oppPid, n) : 0;
          // Huge bonus if +2F flips a losing/tied Niche or secures a contested Niche!
          const flips = n && myF <= oppF && myF + 2 > oppF ? 30 : 0;
          const contested = n && oppF > 0 ? 12 : 6;
          return flips + contested + (n?.biomassPool ?? 3) * 2;
        };
        return scU(b) - scU(a);
      });
    if (committedPrey.length > 0) {
      return { type: 'play_phenomenon', cardId: 'scorched_charge', fromImpulse: scCard.fromImpulse, targetUid: committedPrey[0].uid };
    }
  }

  // 8B. Sunbreak Surge Mode 2 (1V: +2F Dusk + Clear Skies draw) or Mode 3 (DL-024: opposing Exposed Prey -2F min 0F zero Stress!)
  const sbCard = playable.find(x => x.cardId === 'sunbreak_surge');
  if (sbCard && canPayCard(state, pid, CARDS_V2['sunbreak_surge']) && unlockedNiches.length > 0) {
    const committedPrey = p.board
      .filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && (u.location.kind === 'niche' || u.location.kind === 'currents'))
      .sort((a, b) => {
        const scU = (u: BoardUnit) => {
          const nid = u.location.kind === 'niche' ? u.location.nicheId : null;
          const n = nid ? unlockedNiches.find(x => x.id === nid) : null;
          const myF = n ? estimateSideForageInNiche(state, pid, n) : 0;
          const oppF = n ? estimateSideForageInNiche(state, oppPid, n) : 0;
          return (n && myF <= oppF && myF + 2 > oppF ? 30 : 0) + (n?.biomassPool ?? 3) * 2;
        };
        return scU(b) - scU(a);
      });
    if (committedPrey.length > 0 && (state.activeWeather === null || opp.board.some(u => u.location.kind === 'niche'))) {
      return { type: 'play_phenomenon', cardId: 'sunbreak_surge', fromImpulse: sbCard.fromImpulse, mode: 2, targetUid: committedPrey[0].uid };
    }
    // DL-024 Mode 3: Tangle opposing Exposed Prey (-2F min 0F, great on Gen 2-3 when Verdant has no ready Prey!)
    const oppExposedPrey = opp.board
      .filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche' && (u.tempForageFloorZeroPenalty ?? 0) === 0)
      .sort((a, b) => ((CARDS_V2[b.defId].forage ?? 0) + b.tempForage) - ((CARDS_V2[a.defId].forage ?? 0) + a.tempForage));
    if (oppExposedPrey.length > 0 && (committedPrey.length === 0 || state.generation <= 3)) {
      return { type: 'play_phenomenon', cardId: 'sunbreak_surge', fromImpulse: sbCard.fromImpulse, mode: 3, targetUid: oppExposedPrey[0].uid };
    }
  }

  // 8C. Overgrowth Cataclysm fallback (if all Prey already committed, still double highest-Forage Niche!)
  const ogPost = playable.find(x => x.cardId === 'overgrowth_cataclysm');
  if (ogPost && canPayCard(state, pid, CARDS_V2['overgrowth_cataclysm']) && unlockedNiches.length > 0) {
    let bestOgNiche: NicheInstance | null = null;
    let bestOgF = 0;
    for (const n of unlockedNiches) {
      const myF = estimateSideForageInNiche(state, pid, n);
      if (myF > bestOgF) {
        bestOgF = myF;
        bestOgNiche = n;
      }
    }
    if (bestOgNiche && bestOgF >= 3) {
      return { type: 'play_phenomenon', cardId: 'overgrowth_cataclysm', fromImpulse: ogPost.fromImpulse, nicheId: bestOgNiche.id };
    }
  }

  // 8D. Winter Timberline (v1.3.2 DL-020: 2E V+F closer; evaluate before wantsPassFirst so Boreal Taiga casts it!)
  const wt = playable.find(x => x.cardId === 'winter_timberline');
  if (wt && canPayCard(state, pid, CARDS_V2['winter_timberline']) && unlockedNiches.length > 0) {
    const targetNiche =
      unlockedNiches.find(
        n => p.board.filter(u => getUnitKind(u) === 'Prey' && u.location.kind === 'niche' && u.location.nicheId === n.id).length >= 2
      ) ??
      unlockedNiches.find(n =>
        p.board.some(u => getUnitKind(u) === 'Prey' && u.location.kind === 'niche' && u.location.nicheId === n.id)
      );
    if (targetNiche) {
      return { type: 'play_phenomenon', cardId: 'winter_timberline', fromImpulse: wt.fromImpulse, mode: 1, nicheId: targetNiche.id };
    }
  }

  // Frigid Pass-First check: if we already committed our units & played our Flora/main threat and have Pass-First payoff, Pass First!
  const wantsPassFirst =
    state.firstPassedThisGen === null &&
    ((state.generation >= 2 && p.board.some(u => u.defId === 'boreal_spruce' && !u.exerted && !u.stressed)) ||
      hasAdaptation(state, pid, 'winter_reserve') ||
      hasAdaptation(state, pid, 'permafrost_reign') ||
      hasAdaptation(state, pid, 'hollow_permafrost'));

  if (!wantsPassFirst) {
    // Combat pump Events (Dry-Season Brushfire, Hoarfrost Shell Mode 1, Mycorrhizal Bloom, Morning Dew Clear Skies)

    const dsb = playable.find(x => x.cardId === 'dry_season_brushfire');
    if (dsb && canPayCard(state, pid, CARDS_V2['dry_season_brushfire']) && unlockedNiches.length > 0) {
      const targetNiche = unlockedNiches.find(n =>
        p.board.some(u => getUnitKind(u) === 'Prey' && u.location.kind === 'niche' && u.location.nicheId === n.id)
      );
      const hostileW = state.activeWeather !== null && !isBeneficialWeatherFor(state, pid, state.activeWeather.defId);
      const spareFlora = p.board.find(u => isFlora(u) && !u.stressed && getUsedSocketCount(state, u) === 0);
      if (targetNiche || hostileW) {
        return {
          type: 'play_phenomenon',
          cardId: 'dry_season_brushfire',
          fromImpulse: dsb.fromImpulse,
          mode: hostileW ? 1 : 2,
          nicheId: targetNiche?.id,
          thermalBurstFloraUid: hostileW && targetNiche && spareFlora ? spareFlora.uid : undefined,
        };
      }
    }

    // Hoarfrost Shell Mode 1 (v1.3: +1F AND Braced 1 Dusk!) — cast on any threatened OR contested committed Prey!
    const hs = playable.find(x => x.cardId === 'hoarfrost_shell');
    if (hs && canPayCard(state, pid, CARDS_V2['hoarfrost_shell']) && unlockedNiches.length > 0) {
      const targetPrey = p.board.find(u => {
        if (getUnitKind(u) !== 'Prey' || isInvasive(u) || u.location.kind !== 'niche') return false;
        const n = unlockedNiches.find(x => x.id === (u.location as { kind: 'niche'; nicheId: string }).nicheId);
        if (!n) return false;
        return estimateSideThreatInNiche(state, oppPid, n) > 0 || estimateSideForageInNiche(state, oppPid, n) > 0;
      });
      if (targetPrey) {
        return { type: 'play_phenomenon', cardId: 'hoarfrost_shell', fromImpulse: hs.fromImpulse, mode: 1, targetUid: targetPrey.uid };
      }
    }

    // Morning Dew (Clear Skies +1F combat trick when contesting a Niche)
    const md = playable.find(x => x.cardId === 'morning_dew');
    if (md && state.activeWeather === null && canPayCard(state, pid, CARDS_V2['morning_dew']) && unlockedNiches.length > 0) {
      const contestedPrey = p.board.find(u => {
        if (getUnitKind(u) !== 'Prey' || isInvasive(u) || u.location.kind !== 'niche') return false;
        const n = unlockedNiches.find(x => x.id === (u.location as { kind: 'niche'; nicheId: string }).nicheId);
        return Boolean(n && estimateSideForageInNiche(state, oppPid, n) > 0);
      });
      if (contestedPrey) {
        return { type: 'play_phenomenon', cardId: 'morning_dew', fromImpulse: md.fromImpulse, targetUid: contestedPrey.uid };
      }
    }

    // Root Reclamation Mode 2 (v1.3: +1F + Draw 1 at 4+ Healthy Flora!)
    if (reclaim && canPayCard(state, pid, CARDS_V2['root_reclamation']) && countHealthyFlora(state, pid) >= 4) {
      const activePrey = p.board.find(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche');
      if (activePrey) {
        return { type: 'play_phenomenon', cardId: 'root_reclamation', fromImpulse: reclaim.fromImpulse, mode: 2, targetUid: activePrey.uid };
      }
    }

    // v1.3.1 DL-019 Mycorrhizal Bloom: Mode 2 exiles 1 -> Niche Prey +1F + Draw 1; Mode 1 sacrifices Perish/Stressed Prey into V/U Flora!
    const mb = playable.find(x => x.cardId === 'mycorrhizal_bloom');
    if (mb && canPayCard(state, pid, CARDS_V2['mycorrhizal_bloom'])) {
      const targetNiche =
        unlockedNiches.find(
          n => p.board.filter(u => getUnitKind(u) === 'Prey' && u.location.kind === 'niche' && u.location.nicheId === n.id).length >= 2
        ) ??
        unlockedNiches.find(
          n => p.board.some(u => getUnitKind(u) === 'Prey' && u.location.kind === 'niche' && u.location.nicheId === n.id)
        );
      if (targetNiche && totalSharedDiscardCount(state) >= 1) {
        return { type: 'play_phenomenon', cardId: 'mycorrhizal_bloom', fromImpulse: mb.fromImpulse, mode: 2, nicheId: targetNiche.id };
      }
      const sacPrey = p.board.find(
        u =>
          getUnitKind(u) === 'Prey' &&
          !isInvasive(u) &&
          u.location.kind === 'home' &&
          (CARDS_V2[u.defId].keywords.includes('Perish') || u.stressed)
      );
      if (sacPrey) {
        return { type: 'play_phenomenon', cardId: 'mycorrhizal_bloom', fromImpulse: mb.fromImpulse, mode: 1, targetUid: sacPrey.uid };
      }
    }

    // Upwelling (v1.4 DL-022 Pack II Q, 1Q+1): Scout 1; Mode 1 solo/committed Prey +2F (+draw 1 if solo!); Mode 2 Pred +1T & Pack!
    const upw = playable.find(x => x.cardId === 'upwelling');
    if (upw && canPayCard(state, pid, CARDS_V2['upwelling']) && unlockedNiches.length > 0) {
      const committedPrey = p.board.filter(
        u => getUnitKind(u) === 'Prey' && !isInvasive(u) && (u.location.kind === 'niche' || u.location.kind === 'currents')
      );
      const soloPrey = committedPrey.find(u => {
        if (u.location.kind === 'niche') {
          const nid = u.location.nicheId;
          return p.board.filter(b => getUnitKind(b) === 'Prey' && !isInvasive(b) && b.location.kind === 'niche' && b.location.nicheId === nid).length === 1;
        }
        return p.board.filter(b => getUnitKind(b) === 'Prey' && !isInvasive(b) && b.location.kind === 'currents').length === 1;
      });
      if (soloPrey) {
        return { type: 'play_phenomenon', cardId: 'upwelling', fromImpulse: upw.fromImpulse, mode: 1, targetUid: soloPrey.uid };
      }
      const committedPred = p.board.find(
        u => getUnitKind(u) === 'Predator' && (u.location.kind === 'niche' || u.location.kind === 'currents')
      );
      if (committedPred) {
        return { type: 'play_phenomenon', cardId: 'upwelling', fromImpulse: upw.fromImpulse, mode: 2, targetUid: committedPred.uid };
      }
      if (committedPrey.length > 0) {
        return { type: 'play_phenomenon', cardId: 'upwelling', fromImpulse: upw.fromImpulse, mode: 1, targetUid: committedPrey[0].uid };
      }
    }

    // Katabatic Gust (v1.4 DL-022 Pack II F, 1F+1): Mode 1 Niche Pred +2 Clash-T & Clash-Stress; Mode 2 up to 2 Niche Prey Braced 1 (+draw 1 if Weathered)
    const kg = playable.find(x => x.cardId === 'katabatic_gust');
    if (kg && canPayCard(state, pid, CARDS_V2['katabatic_gust']) && unlockedNiches.length > 0) {
      // Mode 1 if we have a Niche Predator facing an opposing Predator in that Niche
      const clashPred = p.board.find(u => {
        if (getUnitKind(u) !== 'Predator' || u.location.kind !== 'niche') return false;
        const nid = u.location.nicheId;
        return opp.board.some(b => getUnitKind(b) === 'Predator' && b.location.kind === 'niche' && b.location.nicheId === nid);
      });
      if (clashPred) {
        return { type: 'play_phenomenon', cardId: 'katabatic_gust', fromImpulse: kg.fromImpulse, mode: 1, targetUid: clashPred.uid };
      }
      // Mode 2 if we have Niche Prey facing opposing Threat OR we control a Weathered Organism for card draw!
      const hasWeathered = p.board.some(u => !isInvasive(u) && isWeathered(u));
      const braceNiche =
        unlockedNiches.find(
          n =>
            p.board.some(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche' && u.location.nicheId === n.id) &&
            estimateSideThreatInNiche(state, oppPid, n) > 0
        ) ??
        (hasWeathered
          ? unlockedNiches.find(n =>
              p.board.some(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche' && u.location.nicheId === n.id)
            )
          : undefined);
      if (braceNiche) {
        return { type: 'play_phenomenon', cardId: 'katabatic_gust', fromImpulse: kg.fromImpulse, mode: 2, nicheId: braceNiche.id };
      }
    }

    // Still of Winter Mode 2 (DL-024 Pack I F, 1F): Reduce Niche Pool -1B (min 1B) & Freeze open Named Slot (+draw 1 if Sheltered Creature!)
    const sow2 = playable.find(x => x.cardId === 'still_of_winter');
    if (sow2 && canPayCard(state, pid, CARDS_V2['still_of_winter']) && unlockedNiches.length > 0) {
      const oppWinningNiche = unlockedNiches.find(n => {
        const oppF = estimateSideForageInNiche(state, oppPid, n);
        const myF = estimateSideForageInNiche(state, pid, n);
        return oppF > myF && n.biomassPool - (n.poolReductionThisGen ?? 0) > 1;
      });
      const openSlotNiche = unlockedNiches.find(
        n => (!n.forageSlotClaimer && !n.forageSlotFrozen) || (!n.threatSlotClaimer && !n.threatSlotFrozen)
      );
      const hasShelteredCr = p.board.some(u => isCreature(u) && !isInvasive(u) && u.location.kind === 'home');
      const targetN = oppWinningNiche ?? (hasShelteredCr || !opp.passed ? openSlotNiche : undefined);
      if (targetN) {
        return { type: 'play_phenomenon', cardId: 'still_of_winter', fromImpulse: sow2.fromImpulse, mode: 2, nicheId: targetN.id };
      }
    }

    // Ebb and Flow (DL-024 Pack I Q, 1Q): Mode 2 disrupt opposing Exposed Prey (-1F min 1F & strip Named Slot + draw 1) OR Mode 1 cantrip!
    const efLate = playable.find(x => x.cardId === 'ebb_and_flow');
    if (efLate && canPayCard(state, pid, CARDS_V2['ebb_and_flow']) && p.hand.length <= 8) {
      const oppSlotPrey = opp.board
        .filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche')
        .sort((a, b) => {
          const sa = (unlockedNiches.some(n => n.forageSlotClaimer === a.uid) ? 20 : 0) + (CARDS_V2[a.defId].forage ?? 0) + a.tempForage;
          const sb = (unlockedNiches.some(n => n.forageSlotClaimer === b.uid) ? 20 : 0) + (CARDS_V2[b.defId].forage ?? 0) + b.tempForage;
          return sb - sa;
        });
      if (oppSlotPrey.length > 0) {
        return { type: 'play_phenomenon', cardId: 'ebb_and_flow', fromImpulse: efLate.fromImpulse, mode: 2, targetUid: oppSlotPrey[0].uid };
      }
      return { type: 'play_phenomenon', cardId: 'ebb_and_flow', fromImpulse: efLate.fromImpulse, mode: 1 };
    }

    // Tidal Surge Mode 3 (v1.3: Scout 1 + always Draw 1 + Flush Forecast!)
    const ts = playable.find(x => x.cardId === 'tidal_surge');
    if (ts && canPayCard(state, pid, CARDS_V2['tidal_surge']) && p.hand.length <= 8) {
      return { type: 'play_phenomenon', cardId: 'tidal_surge', fromImpulse: ts.fromImpulse, mode: 3 };
    }

    // Floodplain Surge (v1.3: Scout 1 + Cleanse/Nomadic or launch Drift)
    const fps = playable.find(x => x.cardId === 'floodplain_surge');
    if (fps && canPayCard(state, pid, CARDS_V2['floodplain_surge'])) {
      const prey = p.board.find(u => getUnitKind(u) === 'Prey' && !isInvasive(u));
      if (prey) {
        return { type: 'play_phenomenon', cardId: 'floodplain_surge', fromImpulse: fps.fromImpulse, mode: 2, targetUid: prey.uid };
      }
    }

    // Mycelial Network Activation (sacrifice Perish or Stressed unit for card draw / recursion!)
    const mnAd = state.adaptations.find(a => a.owner === pid && a.defId === 'mycelial_network' && !a.usedThisGen);
    if (mnAd && findEnergyPayment(state, pid, 1, ['U']) !== null) {
      const sacTarget = p.board.find(
        u =>
          isCreature(u) &&
          !isInvasive(u) &&
          !u.isWanderingToken &&
          u.location.kind === 'home' &&
          (CARDS_V2[u.defId].keywords.includes('Perish') || u.stressed)
      );
      if (sacTarget) {
        const hasBigDiscardCreature = p.discardPile.some(
          cid => (CARDS_V2[cid].kind === 'Prey' || CARDS_V2[cid].kind === 'Predator') && CARDS_V2[cid].pack >= 2 && !CARDS_V2[cid].keywords.includes('Invasive')
        );
        return {
          type: 'activate_adaptation',
          defId: 'mycelial_network',
          mode: hasBigDiscardCreature && totalSharedDiscardCount(state) >= 3 ? 2 : 1,
          targetUid: sacTarget.uid,
        };
      }
    }

    // Scorched Mycelium Activation
    const smAd = state.adaptations.find(a => a.owner === pid && a.defId === 'scorched_mycelium' && !a.usedThisGen);
    if (smAd && totalSharedDiscardCount(state) >= 2) {
      const safeFlora = p.board.find(
        u =>
          isFlora(u) &&
          !u.stressed &&
          !p.board.some(
            x =>
              !isInvasive(x) &&
              x.hostUids.includes(u.uid) &&
              !isSaprophyte(x) &&
              !(isWeathered(x) && (getFloraAspects(u).includes('A') || getFloraAspects(u).includes('F')))
          )
      );
      const buffTarget = p.board.find(u => isCreature(u) && !isInvasive(u) && u.location.kind === 'niche');
      if (safeFlora && buffTarget) {
        return {
          type: 'activate_adaptation',
          defId: 'scorched_mycelium',
          mode: 3,
          targetUid: safeFlora.uid,
          targetUid2: buffTarget.uid,
        };
      }
    }

    // Glacier Seal Mode 2 (Freeze opponent's un-Exerted Flora + Linger)
    const gs = playable.find(x => x.cardId === 'glacier_seal');
    if (gs && canPayCard(state, pid, CARDS_V2['glacier_seal'])) {
      const oppReadyFlora = opp.board.find(u => isFlora(u) && !u.stressed && !u.exerted && !u.frozenThisGen && !u.isFodder);
      if (oppReadyFlora || (canLingerWeather(state) && isBeneficialWeatherFor(state, pid, state.activeWeather!.defId))) {
        return {
          type: 'play_phenomenon',
          cardId: 'glacier_seal',
          fromImpulse: gs.fromImpulse,
          mode: 2,
          targetUid: oppReadyFlora?.uid,
        };
      }
    }

    // Play any remaining decent macro card
    if (macroPlays.length > 0 && macroPlays[0].score >= 12) {
      return macroPlays[0].action;
    }
  }

  return { type: 'pass' };
}

// ============================================================================
// SIMULTANEOUS DUSK DRIFT ASSIGNMENT HEURISTIC
// ============================================================================

export function assignDriftHeuristic(state: GameState, pid: PlayerId): Record<string, string> {
  const result: Record<string, string> = {};
  const unlocked = state.activeNiches.filter(n => !n.sealed);
  if (unlocked.length === 0) return result;

  const p = state.players[pid];
  const oppPid = otherPlayer(pid);
  const opp = state.players[oppPid];

  const drifters = p.board.filter(u => u.location.kind === 'currents');
  if (drifters.length === 0) return result;

  // Track already-assigned drift units per niche
  const assignedPreyCount: Record<string, number> = {};
  const assignedPredCount: Record<string, number> = {};
  for (const n of unlocked) {
    assignedPreyCount[n.id] = p.board.filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche' && u.location.nicheId === n.id).length;
    assignedPredCount[n.id] = p.board.filter(u => getUnitKind(u) === 'Predator' && u.location.kind === 'niche' && u.location.nicheId === n.id).length;
  }

  // Assign Predators first, then Prey (largest first)
  drifters.sort((a, b) => {
    const ka = getUnitKind(a) === 'Predator' ? 0 : 1;
    const kb = getUnitKind(b) === 'Predator' ? 0 : 1;
    if (ka !== kb) return ka - kb;
    return (CARDS_V2[b.defId].forage ?? CARDS_V2[b.defId].threat ?? 0) - (CARDS_V2[a.defId].forage ?? CARDS_V2[a.defId].threat ?? 0);
  });

  for (const u of drifters) {
    const def = CARDS_V2[u.defId];
    let bestNiche = unlocked[0];
    let bestScore = -999;

    for (const n of unlocked) {
      if (getUnitKind(u) === 'Predator' && assignedPredCount[n.id] > 0 && !(def.keywords.includes('Pack') || !!u.tempPack)) {
        continue;
      }
      const myF = estimateSideForageInNiche(state, pid, n);
      const oppF = estimateSideForageInNiche(state, oppPid, n);
      const myT = estimateSideThreatInNiche(state, pid, n);
      const oppT = estimateSideThreatInNiche(state, oppPid, n);
      const oppPreyCount = opp.board.filter(b => getUnitKind(b) === 'Prey' && !isInvasive(b) && b.location.kind === 'niche' && b.location.nicheId === n.id).length;

      let sc = n.biomassPool * 5 + scoreNicheBounty(state, pid, n);
      if (getUnitKind(u) === 'Predator') {
        sc += oppPreyCount * 12;
        if ((def.threat ?? 0) + myT > oppT && oppPreyCount > 0) sc += 15;
      } else {
        const myPreyHere = assignedPreyCount[n.id];
        if (u.defId === 'giant_capybara') {
          sc += myPreyHere > 0 ? 12 : -4; // loves flocking!
        } else if (u.defId === 'leatherback_voyager' || u.defId === 'harp_seal' || u.defId === 'blue_whale' || state.activeWeather?.defId === 'high_tide') {
          sc += myPreyHere === 0 ? 14 : -14; // loves going solo!
        }
        const netThreat = Math.max(0, oppT - myT - getBaseBraced(u) - u.tempBraced);
        const effF = Math.max(0, (def.forage ?? 0) + u.tempForage - netThreat);
        if (effF === 0) sc -= 25;
        if (myF + effF > oppF) sc += 16 + (u.defId === 'blue_whale' ? 14 : u.defId === 'leatherback_voyager' ? 6 : 0);
      }

      if (sc > bestScore) {
        bestScore = sc;
        bestNiche = n;
      }
    }

    result[u.uid] = bestNiche.id;
    if (getUnitKind(u) === 'Prey') assignedPreyCount[bestNiche.id]++;
    else assignedPredCount[bestNiche.id]++;
  }

  return result;
}
