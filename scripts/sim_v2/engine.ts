import { CARDS_V2 } from './cards';
import { BIOLOGISTS_V2, BIOLOGIST_BY_BIOME, type BiologistId } from './biologists';
import { CORE_NICHES, getCoreNicheIdsByTier } from './niches';
import type {
  Aspect,
  BiomeDeckDef,
  BoardUnit,
  CardDef,
  GameState,
  NicheInstance,
  PlayerId,
  PlayerState,
  SocketSlotReq,
} from './types';

export function biologistsActive(state: GameState): boolean {
  return Boolean(state.experimentConfig?.enableBiologists);
}

export function signatureCardsActive(state: GameState): boolean {
  return state.experimentConfig?.enableSignatureCards ?? Boolean(state.experimentConfig?.enableBiologists);
}

export const BIOMASS_GOAL = 26;
export const STARTING_HAND_SIZE = 7;
export const MAX_HAND_LIMIT = 10;
export const MAX_GENERATIONS = 16;

let uidCounter = 1;
function nextUid(prefix = 'u'): string {
  return `${prefix}${uidCounter++}`;
}

export function otherPlayer(pid: PlayerId): PlayerId {
  return pid === 'p1' ? 'p2' : 'p1';
}

export function nextRand(state: GameState): number {
  state.seed = (state.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(state.seed ^ (state.seed >>> 15), 1 | state.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function shuffleInPlace<T>(state: GameState, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand(state) * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

// ============================================================================
// STATE CREATION & DAWN / NICHE SETUP
// ============================================================================

function makeEmptyEnergy(): Record<Aspect | 'C', number> {
  return { V: 0, Q: 0, U: 0, A: 0, F: 0, C: 0 };
}

function createPlayerState(id: PlayerId, deck: BiomeDeckDef): PlayerState {
  const bio = BIOLOGIST_BY_BIOME[deck.id];
  return {
    id,
    biomeId: deck.id,
    aspects: [...deck.aspects] as [Aspect, Aspect],
    biomass: 0,
    epoch: 1,
    pack2: [...deck.pack2],
    pack3: [...deck.pack3],
    drawPile: [...deck.pack1],
    hand: [],
    discardPile: [],
    exilePile: [],
    board: [],
    plantsPlayedThisGen: 0,
    preyPlayedThisGen: 0,
    floraExertedCountThisGen: 0,
    nonWeatheredCommitsThisGen: 0,
    floatingEnergy: makeEmptyEnergy(),
    bankedDawnEnergy: makeEmptyEnergy(),
    pendingBonusDawnDraw: 0,
    pendingEvolutionRummage: false,
    pendingWanderingPredators: [],
    pendingMomentumBoonNextGen: false,
    momentumBoonAvailableThisGen: false,
    pendingGen3Impulse: false,
    passed: false,
    gorgeBiomassThisGen: 0,
    committedToCurrentsThisGen: false,
    nicheWinsThisGen: 0,
    nichesContestedThisGen: 0,
    glacialDominanceWonThisGen: false,
    whalesFallInterceptionPending: false,
    friendlyFloraStressedThisGen: false,
    creatureDiedOrOverwhelmedThisGen: false,
    impulseCardId: null,
    scorchedChargeUids: [],
    mycorrhizalBloomNicheIds: [],
    swiftReplayCardId: null,
    predatorGlobalTempThreat: 0,
    wadiOverwhelmTriggered: false,
    lammergeierDrewThisGen: false,
    altaiTriggeredThisGen: false,
    wildebeestTriggeredThisGen: false,
    mooseUsedThisGen: false,
    biologistId: bio?.id ?? 'aris_solis',
    biologistSingleUseSpent: false,
    biologistUnlocked: false,
    biologistBaseUsedThisGen: false,
    biologistUnlockUsedThisGen: false,
    ambushPlayedThisGen: 0,
    ambushRevealedThisMatch: 0,
    weatherActionsThisMatch: 0,
  };
}

export function createSimGame(
  deckA: BiomeDeckDef,
  deckB: BiomeDeckDef,
  seed: number,
  experimentConfig?: GameState['experimentConfig']
): GameState {
  const state: GameState = {
    seed: seed | 0,
    generation: 1,
    biomassGoal: BIOMASS_GOAL,
    initiative: 'p1',
    initiativeSeizedBy: null,
    activePlayer: 'p1',
    firstPassedThisGen: null,
    players: {
      p1: createPlayerState('p1', deckA),
      p2: createPlayerState('p2', deckB),
    },
    activeNiches: [],
    activeWeather: null,
    forecastWeather: null,
    adaptations: [],
    nicheSealedThisGen: false,
    winner: null,
    experimentConfig,
    telemetry: {
      cardsPlayedByPlayer: { p1: {}, p2: {} },
      creaturesPlayed: { p1: 0, p2: 0 },
      phenomenaCast: { p1: 0, p2: 0 },
      floraPlayed: { p1: 0, p2: 0 },
      perishTriggers: { p1: 0, p2: 0 },
      displaceTriggers: { p1: 0, p2: 0 },
      pruneActions: { p1: 0, p2: 0 },
      weatherCasts: 0,
      evaporateCount: 0,
      lingerCount: 0,
      flushCount: 0,
      firstPredatorActiveGen: { p1: null, p2: null },
      biologistBaseTriggers: { p1: 0, p2: 0 },
      biologistSingleUseGen: { p1: null, p2: null },
      signatureCardDrawnGen: { p1: null, p2: null },
      signatureCardPlayedGen: { p1: null, p2: null },
      biomassSources: {
        p1: { pool: 0, huntBounty: 0, gorge: 0, scavenge: 0, aboveCapEngine: 0, steal: 0, interception: 0 },
        p2: { pool: 0, huntBounty: 0, gorge: 0, scavenge: 0, aboveCapEngine: 0, steal: 0, interception: 0 },
      },
    },
  };

  // Deal opening hands with >= 2 Flora guaranteed
  const startSize = experimentConfig?.startingHandSize ?? STARTING_HAND_SIZE;
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    for (let attempt = 0; attempt < 25; attempt++) {
      p.drawPile.push(...p.hand);
      p.hand = [];
      shuffleInPlace(state, p.drawPile);
      for (let i = 0; i < startSize && p.drawPile.length > 0; i++) {
        p.hand.push(p.drawPile.pop()!);
      }
      const floraCount = p.hand.filter(cid => CARDS_V2[cid]?.kind === 'Flora').length;
      if (floraCount >= 2) break;
    }
  }

  // Initialize shuffled DL-023 Core Set Tiered Niche Sub-Decks by default
  const schedInit = experimentConfig?.nicheSchedule ?? 'tiered_deck';
  if (schedInit === 'tiered_deck') {
    state.nicheDecks = {
      early_g2: shuffleInPlace(state, getCoreNicheIdsByTier('early_g2')),
      early_g3: shuffleInPlace(state, getCoreNicheIdsByTier('early_g3')),
      early_g4: shuffleInPlace(state, getCoreNicheIdsByTier('early_g4')),
      mid_utility: shuffleInPlace(state, getCoreNicheIdsByTier('mid_utility')),
      climax_utility: shuffleInPlace(state, getCoreNicheIdsByTier('climax_utility')),
    };
  }

  state.activeNiches = buildNichesForGen(state, 1);
  return state;
}

function drawNicheFromSubDeck(
  state: GameState,
  tier: 'early_g2' | 'early_g3' | 'early_g4' | 'mid_utility' | 'climax_utility'
): string {
  if (!state.nicheDecks) {
    state.nicheDecks = {
      early_g2: shuffleInPlace(state, getCoreNicheIdsByTier('early_g2')),
      early_g3: shuffleInPlace(state, getCoreNicheIdsByTier('early_g3')),
      early_g4: shuffleInPlace(state, getCoreNicheIdsByTier('early_g4')),
      mid_utility: shuffleInPlace(state, getCoreNicheIdsByTier('mid_utility')),
      climax_utility: shuffleInPlace(state, getCoreNicheIdsByTier('climax_utility')),
    };
  }
  const deck = state.nicheDecks[tier];
  if (deck.length === 0) {
    deck.push(...shuffleInPlace(state, getCoreNicheIdsByTier(tier)));
  }
  return deck.pop()!;
}

export function buildNichesForGen(state: GameState, gen: number): NicheInstance[] {
  const niches: NicheInstance[] = [];
  const asym = Boolean(state.experimentConfig?.asymmetricNiches);
  const sched = state.experimentConfig?.nicheSchedule ?? 'tiered_deck';
  const mk = (id: string, name: string, biomassPool: number, bounty: NicheInstance['bounty'], defId?: string): NicheInstance => ({
    id,
    defId,
    name,
    biomassPool,
    bounty,
    forageSlotClaimer: null,
    threatSlotClaimer: null,
    forageSlotFrozen: false,
    threatSlotFrozen: false,
    sealed: false,
  });

  if (sched === 'tiered_deck') {
    const mkDef = (slotIdx: number, defId: string): NicheInstance => {
      const d = CORE_NICHES[defId];
      return mk(`n_g${gen}_${slotIdx}_${defId}`, d.name, d.biomassPool, d.bounty, defId);
    };
    if (gen === 2) {
      niches.push(mkDef(1, drawNicheFromSubDeck(state, 'early_g2')));
    } else if (gen === 3) {
      niches.push(mkDef(1, drawNicheFromSubDeck(state, 'early_g3')));
    } else if (gen === 4) {
      niches.push(mkDef(1, drawNicheFromSubDeck(state, 'early_g4')));
    } else if (gen === 5) {
      niches.push(mkDef(1, 'great_stampede'));
      niches.push(mkDef(2, drawNicheFromSubDeck(state, 'mid_utility')));
    } else if (gen >= 6) {
      niches.push(mkDef(1, 'sunken_reef'));
      niches.push(mkDef(2, drawNicheFromSubDeck(state, 'climax_utility')));
    }
  } else if (gen === 2) {
    niches.push(mk(`n_g${gen}_1`, 'Gen 2 Skirmish', 3, 'none'));
  } else if (gen === 3) {
    niches.push(mk(`n_g${gen}_1`, 'Gen 3 Frontier', 4, 'bank_1c'));
  } else if (gen === 4) {
    if (sched === 'delay_g5' || sched === 'delay_g6') {
      niches.push(mk(`n_g${gen}_1`, 'Sunlit Clearing', 6, 'cleanse_1'));
    } else if (sched === 'mild_asym') {
      niches.push(mk(`n_g${gen}_1`, 'Sunlit Clearing', 5, 'cleanse_1'));
      niches.push(mk(`n_g${gen}_2`, 'Tidal Basin', 2, 'draw_1'));
    } else {
      niches.push(mk(`n_g${gen}_1`, 'Sunlit Clearing', asym ? 5 : 4, 'cleanse_1'));
      niches.push(mk(`n_g${gen}_2`, 'Tidal Basin', asym ? 2 : 3, 'draw_1'));
    }
  } else if (gen === 5) {
    if (sched === 'delay_g6') {
      niches.push(mk(`n_g${gen}_1`, 'Verdant Valley', 7, 'draw_1'));
    } else if (sched === 'mild_asym') {
      niches.push(mk(`n_g${gen}_1`, 'Verdant Valley', 5, 'cleanse_1'));
      niches.push(mk(`n_g${gen}_2`, 'Sunken Reef', 3, 'draw_1'));
    } else {
      niches.push(mk(`n_g${gen}_1`, 'Verdant Valley', asym ? 6 : 4, asym ? 'cleanse_1' : 'bank_1c'));
      niches.push(mk(`n_g${gen}_2`, 'Sunken Reef', asym ? 2 : 4, asym ? 'bank_1c' : 'draw_1'));
    }
  } else if (gen >= 6) {
    if (sched === 'mild_asym') {
      niches.push(mk(`n_g${gen}_1`, 'Climax Canopy', 6, 'cleanse_1'));
      niches.push(mk(`n_g${gen}_2`, 'Great Migration', 3, 'draw_1'));
    } else {
      niches.push(mk(`n_g${gen}_1`, 'Climax Canopy', asym ? 7 : 4, asym ? 'cleanse_1' : 'draw_1'));
      niches.push(mk(`n_g${gen}_2`, 'Great Migration', asym ? 2 : 5, asym ? 'draw_1' : 'cleanse_1'));
    }
  }

  // Re-attach Constructed Niches (The Timber Pond) for Healthy, Fed Dam-Building Beavers (max 1/player)
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const eng =
      state.players[pid].board.find(
        u => u.defId === 'channel_carving_hippo' && !u.stressed && !isUnitUnfed(state, u)
      ) ??
      state.players[pid].board.find(
        u => u.defId === 'dam_building_beaver' && !u.stressed && !isUnitUnfed(state, u)
      );
    if (eng) {
      niches.push(makeConstructedNiche(state, pid, eng));
    }
  }

  return niches;
}

function makeConstructedNiche(
  state: GameState,
  pid: PlayerId,
  sourceUnit: BoardUnit
): NicheInstance {
  const isHippo = sourceUnit.defId === 'channel_carving_hippo';
  const pool = isHippo ? 3 : state.players[pid].epoch >= 3 ? 3 : 2;
  return {
    id: `n_pond_${pid}_g${state.generation}`,
    name: isHippo ? `The Tidal Oxbow (${pid})` : `The Timber Pond (${pid})`,
    biomassPool: pool,
    bounty: 'none',
    forageSlotClaimer: null,
    threatSlotClaimer: null,
    forageSlotFrozen: false,
    threatSlotFrozen: false,
    sealed: false,
    constructedOwner: pid,
    constructedSourceUid: sourceUnit.uid,
  };
}

export function syncConstructedNiches(state: GameState): void {
  // Collapse any Constructed Niche whose Habitat Engineer is gone, Stressed, or Unfed
  const surviving: NicheInstance[] = [];
  for (const n of state.activeNiches) {
    if (n.constructedOwner && n.constructedSourceUid) {
      const p = state.players[n.constructedOwner];
      const eng = p.board.find(u => u.uid === n.constructedSourceUid);
      if (!eng || eng.stressed || isUnitUnfed(state, eng)) {
        // Immediate collapse: return committed units Home without scoring
        for (const pid of ['p1', 'p2'] as PlayerId[]) {
          for (const u of state.players[pid].board) {
            if (u.location.kind === 'niche' && u.location.nicheId === n.id) {
              u.location = { kind: 'home' };
              u.hiddenAmbush = false;
            }
          }
        }
        continue;
      }
    }
    surviving.push(n);
  }
  state.activeNiches = surviving;

  // Add Constructed Niche if player has a Healthy Fed Hippo (3B) or Beaver (2B/3B) and no Constructed Niche yet (Gen 2+)
  if (state.generation >= 2) {
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      const hasPond = state.activeNiches.some(n => n.constructedOwner === pid);
      if (!hasPond) {
        const eng =
          state.players[pid].board.find(
            u => u.defId === 'channel_carving_hippo' && !u.stressed && !isUnitUnfed(state, u)
          ) ??
          state.players[pid].board.find(
            u => u.defId === 'dam_building_beaver' && !u.stressed && !isUnitUnfed(state, u)
          );
        if (eng) {
          state.activeNiches.push(makeConstructedNiche(state, pid, eng));
        }
      }
    }
  }
}

// ============================================================================
// CORE UNIT / KEYWORD / SOCKET / UNFED QUERIES
// ============================================================================

export function getUnitKind(u: BoardUnit): 'Flora' | 'Prey' | 'Predator' {
  if (u.isPeat || u.isFodder || u.isUmbralSoil || u.reclaimedAspect) return 'Flora';
  const def = CARDS_V2[u.defId];
  if (def.kind === 'Flora') return 'Flora';
  if (def.kind === 'Prey') return 'Prey';
  return 'Predator';
}

export function isFlora(u: BoardUnit): boolean {
  return getUnitKind(u) === 'Flora';
}

export function isCreature(u: BoardUnit): boolean {
  const k = getUnitKind(u);
  return k === 'Prey' || k === 'Predator';
}

export function isInvasive(u: BoardUnit): boolean {
  return !u.isPeat && !u.isFodder && !u.isUmbralSoil && !u.reclaimedAspect && CARDS_V2[u.defId].keywords.includes('Invasive');
}

export function isWeathered(u: BoardUnit): boolean {
  if (u.isPeat || u.isFodder || u.isUmbralSoil || u.reclaimedAspect) return false;
  return CARDS_V2[u.defId].keywords.includes('Weathered');
}

export function isSaprophyte(u: BoardUnit): boolean {
  if (u.isPeat || u.isFodder || u.isUmbralSoil || u.reclaimedAspect) return false;
  return CARDS_V2[u.defId].keywords.includes('Saprophyte');
}

export function hasAdaptation(state: GameState, pid: PlayerId, defId: string): boolean {
  return state.adaptations.some(a => a.owner === pid && a.defId === defId);
}

export function countHealthyFlora(state: GameState, pid: PlayerId): number {
  return state.players[pid].board.filter(u => isFlora(u) && !u.stressed).length;
}

export function hasCanopyShelter(state: GameState, pid: PlayerId): boolean {
  return hasAdaptation(state, pid, 'understory_canopy') && countHealthyFlora(state, pid) >= 4;
}

export function getUnitProvidedSockets(
  state: GameState,
  u: BoardUnit
): { count: number; aspects: Aspect[] | 'STAR' | 'NEUTRAL' } {
  const owner = u.boardOwner;
  if (u.isPeat) {
    if (hasAdaptation(state, owner, 'crucible_grit')) {
      return { count: 1, aspects: ['A'] };
    }
    return { count: 0, aspects: 'NEUTRAL' };
  }
  if (u.isFodder) {
    const aspects: Aspect[] = [];
    if (hasAdaptation(state, owner, 'crucible_grit')) aspects.push('A');
    if (state.players[owner].board.some(b => b.defId === 'titan_corpse_flower' && isFlora(b))) {
      aspects.push('U');
    }
    if (aspects.length > 0) return { count: 1, aspects };
    return { count: 1, aspects: 'NEUTRAL' };
  }
  if (u.isUmbralSoil) {
    return { count: 1, aspects: ['U'] };
  }
  if (u.reclaimedAspect) {
    return { count: 1, aspects: [u.reclaimedAspect] };
  }
  const def = CARDS_V2[u.defId];
  return def.socketsProv ?? { count: 0, aspects: 'NEUTRAL' };
}

export function getUsedSocketCount(state: GameState, host: BoardUnit): number {
  let used = 0;
  for (const u of state.players[host.boardOwner].board) {
    for (const hUid of u.hostUids) {
      if (hUid === host.uid) used++;
    }
  }
  return used;
}

export function getFloraAspects(u: BoardUnit): Aspect[] {
  if (u.isPeat || u.isFodder) return [];
  if (u.isUmbralSoil) return ['U'];
  if (u.reclaimedAspect) return [u.reclaimedAspect];
  return CARDS_V2[u.defId].aspects;
}

export function isUnitUnfed(state: GameState, u: BoardUnit, depth = 0): boolean {
  if (isFlora(u) || u.isWanderingToken || depth > 4) return false;
  const def = CARDS_V2[u.defId];
  const reqCount = def.foodReq.slots.length;
  if (reqCount === 0) return false;
  if (u.hostUids.length < reqCount) return true;

  const board = state.players[u.boardOwner].board;
  for (const hUid of u.hostUids) {
    const host = board.find(b => b.uid === hUid);
    if (!host) return true;
    if (host.stressed) {
      // Exceptions that stay fed on Stressed hosts:
      if (isSaprophyte(u)) {
        // Saprophyte Prey stays fed on Stressed Flora; Saprophyte Predator stays fed on Stressed Prey
      } else if (def.kind === 'Prey' && isWeathered(u) && isFlora(host)) {
        const fa = getFloraAspects(host);
        if (!fa.includes('A') && !fa.includes('F')) return true;
      } else {
        return true;
      }
    }
    if (def.kind === 'Predator') {
      if (host.acclimating) return true;
      if (isUnitUnfed(state, host, depth + 1)) return true;
    }
  }
  return false;
}

export function isAnchored(state: GameState, u: BoardUnit): boolean {
  return state.players[u.boardOwner].board.some(other => other.hostUids.includes(u.uid));
}

export function socketMatchesReq(
  provAspects: Aspect[] | 'STAR' | 'NEUTRAL',
  req: SocketSlotReq
): boolean {
  if (req === 'ANY') return true;
  if (provAspects === 'STAR') return true;
  if (provAspects === 'NEUTRAL') return false;
  return req.some(r => provAspects.includes(r));
}

/**
 * Find valid host UIDs for a card with `foodReq`, optionally ignoring a displaced unit's sockets.
 */
export function findHostAssignment(
  state: GameState,
  casterPid: PlayerId,
  def: CardDef,
  ignoreUnitUid?: string
): string[] | null {
  const { hostKind, slots } = def.foodReq;
  if (hostKind === 'none' || slots.length === 0) return [];

  const targetBoardOwner: PlayerId = hostKind === 'rival_Flora' ? otherPlayer(casterPid) : casterPid;
  const requiredHostTier = hostKind === 'Prey' ? 'Prey' : 'Flora';
  const isSap = def.keywords.includes('Saprophyte');
  const isWeath = def.keywords.includes('Weathered');

  const board = state.players[targetBoardOwner].board;

  // Build list of available individual socket entries (each entry = 1 open socket on a host)
  const openSockets: { uid: string; aspects: Aspect[] | 'STAR' | 'NEUTRAL'; priority: number }[] = [];

  for (const h of board) {
    if (h.uid === ignoreUnitUid) continue;
    if (getUnitKind(h) !== requiredHostTier) continue;

    // Check host eligibility
    if (requiredHostTier === 'Flora') {
      if (h.stressed && !isSap) {
        if (!(isWeath && (getFloraAspects(h).includes('A') || getFloraAspects(h).includes('F')))) {
          continue;
        }
      }
    } else {
      // Prey hosting Predator
      if (h.acclimating) continue;
      if (isUnitUnfed(state, h)) continue;
      if (h.stressed && !isSap) continue;
    }

    const prov = getUnitProvidedSockets(state, h);
    if (prov.count <= 0) continue;

    // Count sockets used by units OTHER than ignoreUnitUid
    let used = 0;
    for (const u of board) {
      if (u.uid === ignoreUnitUid) continue;
      for (const hu of u.hostUids) {
        if (hu === h.uid) used++;
      }
    }
    const free = prov.count - used;
    if (free <= 0) continue;

    // Priority: prefer Rot-Vein Shelf / Stressed Flora for Saprophytes; prefer Weathered Flora for non-Weathered; prefer non-STAR when specific aspect matches
    let prio = 0;
    if (isSap && (h.stressed || h.defId === 'rot_vein_shelf' || h.defId === 'nurse_log')) prio += 10;
    if (isWeathered(h)) prio += 3;
    if (prov.aspects === 'NEUTRAL') prio += 2; // use Fodder for ANY slots first!
    if (prov.aspects === 'STAR') prio -= 2; // save omni sockets for tighter slots

    for (let k = 0; k < free; k++) {
      openSockets.push({ uid: h.uid, aspects: prov.aspects, priority: prio });
    }
  }

  // Sort specific reqs before 'ANY'
  const indexedReqs = slots.map((r, idx) => ({ r, idx, spec: r === 'ANY' ? 1 : 0 }));
  indexedReqs.sort((a, b) => a.spec - b.spec);

  // Backtracking match (slots.length <= 3, super fast!)
  const chosen: string[] = new Array(slots.length);
  const usedIdx = new Set<number>();

  // Sort openSockets by priority descending
  openSockets.sort((a, b) => b.priority - a.priority);

  function backtrack(step: number): boolean {
    if (step === indexedReqs.length) return true;
    const { r, idx } = indexedReqs[step];
    for (let i = 0; i < openSockets.length; i++) {
      if (usedIdx.has(i)) continue;
      if (!socketMatchesReq(openSockets[i].aspects, r)) continue;
      usedIdx.add(i);
      chosen[idx] = openSockets[i].uid;
      if (backtrack(step + 1)) return true;
      usedIdx.delete(i);
    }
    return false;
  }

  if (backtrack(0)) return chosen;
  return null;
}

export function tryAutoRetetherPredators(state: GameState, pid: PlayerId): void {
  const p = state.players[pid];
  for (const pred of p.board) {
    if (getUnitKind(pred) !== 'Predator') continue;
    const def = CARDS_V2[pred.defId];
    const reqLen = def.foodReq.slots.length;
    // Filter out dead hosts
    pred.hostUids = pred.hostUids.filter(hUid => p.board.some(b => b.uid === hUid));
    if (pred.hostUids.length < reqLen) {
      // Try full re-assignment preserving existing hosts if possible, or fresh
      const assigned = findHostAssignment(state, pid, def, pred.uid);
      if (assigned) {
        pred.hostUids = assigned;
      }
    }
  }
}

export function checkAmbushHostSnaps(state: GameState): void {
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    for (const u of state.players[pid].board) {
      if (u.hiddenAmbush && isUnitUnfed(state, u)) {
        u.hiddenAmbush = false;
        u.location = { kind: 'home' };
      }
    }
  }
}

// ============================================================================
// ENERGY PAYMENT SOLVER
// ============================================================================

export function getFloraEnergyInfo(
  u: BoardUnit
): { amount: number; aspects: Aspect[] | 'STAR' | 'MIX_VC' | 'MIX_UC' | 'C' } | null {
  if (!isFlora(u)) return null;
  if (u.exerted || u.stressed || u.frozenThisGen) return null;
  if (u.isFodder) return null;
  if (u.isPeat) return { amount: 1, aspects: 'C' };
  if (u.isUmbralSoil) return { amount: 1, aspects: ['U'] };
  if (u.reclaimedAspect) return { amount: 1, aspects: [u.reclaimedAspect] };
  const def = CARDS_V2[u.defId];
  if (!def.energyAmount || !def.energyAspects) return null;
  return { amount: def.energyAmount, aspects: def.energyAspects };
}

export function getEffectiveCardCost(state: GameState, def: CardDef, pid?: PlayerId): number {
  let c = def.cost;
  if (state.activeWeather?.defId === 'new_moon' && def.keywords.includes('Ambush')) {
    c = Math.max(1, c - 1);
  }
  if (
    pid &&
    biologistsActive(state) &&
    state.players[pid].biologistId === 'mara_vance' &&
    state.players[pid].biologistUnlocked &&
    def.keywords.includes('Ambush') &&
    state.players[pid].ambushPlayedThisGen === 0
  ) {
    c = Math.max(1, c - 1);
  }
  if (
    state.activeWeather?.defId === 'spring_sunshower' &&
    def.kind === 'Prey' &&
    !def.keywords.includes('Invasive') &&
    pid &&
    state.players[pid].preyPlayedThisGen === 0
  ) {
    c = Math.max(1, c - 1);
  }
  return c;
}

export function notifyFriendlyFloraStressed(state: GameState, pid: PlayerId): void {
  const p = state.players[pid];
  p.friendlyFloraStressedThisGen = true;
  // Dr. Aris Solis Base Passive (Pyrophytic Ash): 1/Gen when a friendly Flora becomes Stressed during Daylight, give a friendly Prey +1F
  if (biologistsActive(state) && p.biologistId === 'aris_solis' && !p.biologistBaseUsedThisGen) {
    const candidates = p.board
      .filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && !u.stressed)
      .sort((a, b) => {
        const sa = (a.location.kind !== 'home' ? 20 : !a.acclimating ? 10 : 0) + (CARDS_V2[a.defId].forage ?? 0);
        const sb = (b.location.kind !== 'home' ? 20 : !b.acclimating ? 10 : 0) + (CARDS_V2[b.defId].forage ?? 0);
        return sb - sa;
      });
    if (candidates.length > 0) {
      candidates[0].tempForage += 1;
      p.biologistBaseUsedThisGen = true;
      state.telemetry.biologistBaseTriggers[pid]++;
    }
  }
}

export interface EnergyPaymentPlan {
  floatingSpent: Record<Aspect | 'C', number>;
  floraToExert: string[];
  leftoverColorless: number;
}

function sourceSatisfiesPip(
  srcAspects: Aspect[] | 'STAR' | 'MIX_VC' | 'MIX_UC' | 'C',
  pip: Aspect | Aspect[]
): boolean {
  if (srcAspects === 'STAR') return true;
  if (srcAspects === 'C') return false;
  const want = Array.isArray(pip) ? pip : [pip];
  if (srcAspects === 'MIX_VC') return want.includes('V');
  if (srcAspects === 'MIX_UC') return want.includes('U');
  return want.some(w => srcAspects.includes(w));
}

export function findEnergyPayment(
  state: GameState,
  pid: PlayerId,
  cost: number,
  pips: (Aspect | Aspect[])[]
): EnergyPaymentPlan | null {
  if (cost <= 0) {
    return { floatingSpent: makeEmptyEnergy(), floraToExert: [], leftoverColorless: 0 };
  }
  const p = state.players[pid];
  const floatingSpent = makeEmptyEnergy();
  const remPips: (Aspect | Aspect[])[] = [];
  let remCost = cost;

  // 1. Spend matching colored floating energy on pips first
  const availFloat = { ...p.floatingEnergy };
  for (const pip of pips) {
    const opts = Array.isArray(pip) ? pip : [pip];
    let paid = false;
    for (const a of opts) {
      if (availFloat[a] > 0 && remCost > 0) {
        availFloat[a]--;
        floatingSpent[a]++;
        remCost--;
        paid = true;
        break;
      }
    }
    if (!paid) remPips.push(pip);
  }

  // 2. Spend colorless/remaining floating energy on generic cost (leave room for remPips)
  const genericNeed = Math.max(0, remCost - remPips.length);
  let genericLeft = genericNeed;
  for (const k of ['C', 'V', 'Q', 'U', 'A', 'F'] as (Aspect | 'C')[]) {
    while (availFloat[k] > 0 && genericLeft > 0) {
      availFloat[k]--;
      floatingSpent[k]++;
      genericLeft--;
      remCost--;
    }
  }

  if (remCost <= 0 && remPips.length === 0) {
    return { floatingSpent, floraToExert: [], leftoverColorless: 0 };
  }

  // 3. Collect available Flora sources sorted by smart Exert safety priority
  const droughtActive = state.activeWeather?.defId === 'scorching_drought';
  const candidates = p.board
    .map(u => {
      const info = getFloraEnergyInfo(u);
      if (!info) return null;
      const deps = getUsedSocketCount(state, u);
      let costScore = 0;
      if (u.parched) costScore += 100; // strongly avoid exerting Parched Flora
      if (u.defId === 'boreal_spruce') costScore += 6; // try to keep Spruce un-exerted if possible
      if (droughtActive && p.floraExertedCountThisGen >= 2 && !isWeathered(u) && deps > 0) {
        costScore += 30 + deps * 10; // avoid 4th exert on non-Weathered loaded Flora!
      }
      if (isWeathered(u)) costScore -= 5;
      if (u.isPeat) costScore -= 8; // spend Peat first
      if (info.aspects === 'STAR') costScore += 4;
      costScore += deps * 3;
      if (info.amount >= 2) costScore += 2; // save +2E megaflora if only 1 needed
      return { u, info, costScore };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.costScore - b.costScore);

  const chosenFlora: { u: BoardUnit; info: { amount: number; aspects: Aspect[] | 'STAR' | 'MIX_VC' | 'MIX_UC' | 'C' } }[] = [];
  const usedUids = new Set<string>();

  // Assign 1 Flora per remaining pip (note: +2E Flora with 1 colored aspect satisfies 1 pip + 1 generic; +2A/+2Q/+2F satisfies up to 2 pips of that color!)
  const pipQueue = [...remPips];
  while (pipQueue.length > 0) {
    const pip = pipQueue.shift()!;
    // Check if an already-chosen 2E mono-aspect Flora has an unused colored point left
    let reused = false;
    for (const cf of chosenFlora) {
      if (cf.info.amount === 2 && Array.isArray(cf.info.aspects) && sourceSatisfiesPip(cf.info.aspects, pip)) {
        // Count how many pips already attributed? Simple check: mark remaining colored capacity
        const cap = (cf as unknown as { remColor: number }).remColor;
        if (cap > 0) {
          (cf as unknown as { remColor: number }).remColor--;
          reused = true;
          break;
        }
      }
    }
    if (reused) continue;

    const pick = candidates.find(c => !usedUids.has(c.u.uid) && sourceSatisfiesPip(c.info.aspects, pip));
    if (!pick) return null;
    usedUids.add(pick.u.uid);
    const entry = {
      u: pick.u,
      info: pick.info,
      remColor: pick.info.amount === 2 && Array.isArray(pick.info.aspects) ? 1 : 0,
    };
    chosenFlora.push(entry);
  }

  let totalFromFlora = chosenFlora.reduce((s, x) => s + x.info.amount, 0);
  while (totalFromFlora < remCost) {
    const pick = candidates.find(c => !usedUids.has(c.u.uid));
    if (!pick) return null;
    usedUids.add(pick.u.uid);
    chosenFlora.push({ u: pick.u, info: pick.info });
    totalFromFlora += pick.info.amount;
  }

  // Re-order floraToExert: if Scorching Drought is active, put load-bearing non-Weathered Flora FIRST (exerts 1-3 are safe!) and Weathered/Peat LAST (exerts 4+!)
  if (droughtActive) {
    chosenFlora.sort((a, b) => {
      const safeA = isWeathered(a.u) || a.u.isPeat ? 1 : 0;
      const safeB = isWeathered(b.u) || b.u.isPeat ? 1 : 0;
      return safeA - safeB;
    });
  }

  return {
    floatingSpent,
    floraToExert: chosenFlora.map(x => x.u.uid),
    leftoverColorless: Math.max(0, totalFromFlora - remCost),
  };
}

export function executeEnergyPayment(state: GameState, pid: PlayerId, plan: EnergyPaymentPlan): void {
  const p = state.players[pid];
  for (const k of ['V', 'Q', 'U', 'A', 'F', 'C'] as (Aspect | 'C')[]) {
    p.floatingEnergy[k] -= plan.floatingSpent[k];
  }
  for (const uid of plan.floraToExert) {
    const u = p.board.find(b => b.uid === uid);
    if (!u) continue;
    u.exerted = true;
    p.floraExertedCountThisGen++;
    if (u.parched) {
      u.parched = false;
      u.stressed = true;
      notifyFriendlyFloraStressed(state, pid);
      starveAttachedInvasives(state, u);
    }
    if (
      state.activeWeather?.defId === 'scorching_drought' &&
      p.floraExertedCountThisGen >= 4 &&
      !isWeathered(u) &&
      !u.stressed
    ) {
      u.stressed = true;
      u.parched = false;
      notifyFriendlyFloraStressed(state, pid);
      starveAttachedInvasives(state, u);
    }
  }
  if (plan.leftoverColorless > 0) {
    p.floatingEnergy.C += plan.leftoverColorless;
  }
  syncConstructedNiches(state);
  checkAmbushHostSnaps(state);
}

// ============================================================================
// CORE GAME VERBS: DRAW, SCOUT, RUMMAGE, CLEANSE, PARCH, STRESS, KILL, WEATHER
// ============================================================================

export function drawCards(state: GameState, pid: PlayerId, count: number): string[] {
  const p = state.players[pid];
  const drawn: string[] = [];
  for (let i = 0; i < count; i++) {
    if (p.hand.length >= MAX_HAND_LIMIT) break;
    if (p.drawPile.length === 0) {
      if (p.discardPile.length === 0) break;
      p.drawPile = shuffleInPlace(state, [...p.discardPile]);
      p.discardPile = [];
    }
    const card = p.drawPile.pop();
    if (card) {
      p.hand.push(card);
      drawn.push(card);
    }
  }
  return drawn;
}

/** Heuristic Scout X: keep highest-value cards on top, bottom excess Flora late or clunky cards early */
export function performScout(state: GameState, pid: PlayerId, count: number, sendOneToDiscard = false): void {
  const p = state.players[pid];
  if (p.drawPile.length === 0 && p.discardPile.length > 0) {
    p.drawPile = shuffleInPlace(state, [...p.discardPile]);
    p.discardPile = [];
  }
  const peeked: string[] = [];
  for (let i = 0; i < count && p.drawPile.length > 0; i++) {
    peeked.push(p.drawPile.pop()!);
  }
  if (peeked.length === 0) return;

  const floraOnBoard = p.board.filter(isFlora).length;
  const floraInHand = p.hand.filter(cid => CARDS_V2[cid].kind === 'Flora').length;
  const needFlora = floraOnBoard + floraInHand < 5;

  const scoreCard = (cid: string): number => {
    const def = CARDS_V2[cid];
    if (def.kind === 'Flora') {
      if (def.energyAmount && def.energyAmount >= 2) return 8;
      if (def.keywords.includes('Abundant')) return 7;
      return needFlora ? 6 : 1;
    }
    return def.pack * 3 + (def.kind === 'Predator' ? 2 : 1);
  };

  peeked.sort((a, b) => scoreCard(b) - scoreCard(a)); // best first

  if (sendOneToDiscard && peeked.length > 0) {
    const worst = peeked.pop()!;
    p.discardPile.push(worst);
  }

  // Keep good ones (score >= 4) on top, bottom the weak ones
  const keep: string[] = [];
  const bottom: string[] = [];
  for (const cid of peeked) {
    if (scoreCard(cid) >= 4 || keep.length === 0) keep.push(cid);
    else bottom.push(cid);
  }
  // Bottom goes to index 0 of drawPile
  for (const cid of bottom) {
    p.drawPile.unshift(cid);
  }
  // Top goes to end of drawPile (last pushed = drawn first)
  for (let i = keep.length - 1; i >= 0; i--) {
    p.drawPile.push(keep[i]);
  }
}

export function performRummage(state: GameState, pid: PlayerId): void {
  const p = state.players[pid];
  if (p.hand.length === 0) return;
  const floraOnBoard = p.board.filter(isFlora).length;
  const sigId = BIOLOGISTS_V2[p.biologistId as BiologistId]?.signatureCardId;
  // Pick worst card in hand to discard
  let worstIdx = 0;
  let worstScore = Infinity;
  for (let i = 0; i < p.hand.length; i++) {
    const def = CARDS_V2[p.hand[i]];
    let sc = def.pack * 3 + (def.cost >= 3 && floraOnBoard < 3 ? -3 : 2);
    if (def.kind === 'Flora' && floraOnBoard >= 5) sc = 0;
    if (def.kind === 'Flora' && floraOnBoard < 3) sc = 10;
    if (sigId && p.hand[i] === sigId) sc += 15;
    if (sc < worstScore) {
      worstScore = sc;
      worstIdx = i;
    }
  }
  const [disc] = p.hand.splice(worstIdx, 1);
  p.discardPile.push(disc);
  drawCards(state, pid, 1);
}

export function totalSharedDiscardCount(state: GameState): number {
  return state.players.p1.discardPile.length + state.players.p2.discardPile.length;
}

export function exileFromSharedDiscard(state: GameState, preferredPid: PlayerId, count: number): boolean {
  if (totalSharedDiscardCount(state) < count) return false;
  const opp = otherPlayer(preferredPid);
  // Prefer exiling from opponent's Discard first (denying their Compost/Reshuffle), then own Discard
  for (let i = 0; i < count; i++) {
    if (state.players[opp].discardPile.length > 0) {
      const c = state.players[opp].discardPile.pop()!;
      state.players[opp].exilePile.push(c);
    } else if (state.players[preferredPid].discardPile.length > 0) {
      const c = state.players[preferredPid].discardPile.pop()!;
      state.players[preferredPid].exilePile.push(c);
    }
  }
  return true;
}

export function starveAttachedInvasives(state: GameState, hostFlora: BoardUnit): void {
  const board = state.players[hostFlora.boardOwner].board;
  const attached = board.filter(u => isInvasive(u) && u.hostUids.includes(hostFlora.uid));
  for (const inv of attached) {
    killUnit(state, inv, 'cleanse_invasive');
  }
}

export function cleanseUnit(state: GameState, u: BoardUnit): void {
  u.stressed = false;
  u.duskStressedSkipNextDawn = false;
  u.parched = false;
  if (isFlora(u)) {
    starveAttachedInvasives(state, u);
  }
  syncConstructedNiches(state);
}

export function parchFlora(state: GameState, targetFlora: BoardUnit): boolean {
  if (!isFlora(targetFlora)) return false;
  if (isWeathered(targetFlora)) return false;
  if (targetFlora.stressed) return false;
  if (targetFlora.exerted) {
    targetFlora.stressed = true;
    targetFlora.parched = false;
    notifyFriendlyFloraStressed(state, targetFlora.boardOwner);
    starveAttachedInvasives(state, targetFlora);
    syncConstructedNiches(state);
    checkAmbushHostSnaps(state);
  } else {
    targetFlora.parched = true;
  }
  return true;
}

export function stressCreature(
  state: GameState,
  target: BoardUnit,
  isDuskStress = false
): 'stressed' | 'killed' {
  if (target.stressed) {
    killUnit(state, target, 'double_stress', isDuskStress);
    return 'killed';
  }
  target.stressed = true;
  if (isDuskStress) {
    target.duskStressedSkipNextDawn = true;
  }
  syncConstructedNiches(state);
  checkAmbushHostSnaps(state);
  return 'stressed';
}

/**
 * v1.3.2 DL-020 Universal Bounce Legality:
 * - Own unanchored Creatures may always be Recalled from Home or Niches.
 * - Invasive Parasites are always bounceable.
 * - Opposing unanchored Creatures may ONLY be bounced if Exposed (in Niche/Currents) or Stressed!
 */
export function canBounceTarget(state: GameState, target: BoardUnit, casterPid: PlayerId): boolean {
  if (!isCreature(target)) return false;
  if (isAnchored(state, target)) return false;
  if (target.owner === casterPid) return true;
  if (isInvasive(target)) return true;
  return target.location.kind === 'niche' || target.location.kind === 'currents' || target.stressed;
}

export function bounceUnitToHand(state: GameState, target: BoardUnit): boolean {
  if (isAnchored(state, target)) return false;
  const bOwner = state.players[target.boardOwner];
  const idx = bOwner.board.findIndex(u => u.uid === target.uid);
  if (idx === -1) return false;
  bOwner.board.splice(idx, 1);
  if (target.isWanderingToken) {
    syncConstructedNiches(state);
    return true;
  }
  const realOwner = state.players[target.owner];
  if (realOwner.hand.length < MAX_HAND_LIMIT) {
    realOwner.hand.push(target.defId);
  } else {
    realOwner.discardPile.push(target.defId);
  }
  syncConstructedNiches(state);
  return true;
}

export function killUnit(
  state: GameState,
  unit: BoardUnit,
  cause: 'double_stress' | 'sacrifice' | 'displace' | 'prune' | 'cleanse_invasive' | 'haboob',
  duringDusk = false
): void {
  const bOwner = state.players[unit.boardOwner];
  const idx = bOwner.board.findIndex(u => u.uid === unit.uid);
  if (idx === -1) return;
  const wasExposed = unit.location.kind === 'niche' || unit.location.kind === 'currents';
  bOwner.board.splice(idx, 1);

  if (unit.isWanderingToken) {
    syncConstructedNiches(state);
    return;
  }

  if (isCreature(unit) && !isInvasive(unit)) {
    state.players[unit.owner].creatureDiedOrOverwhelmedThisGen = true;
  }

  // Detach dependents if Prey died, then try auto-re-tether
  if (getUnitKind(unit) === 'Prey') {
    for (const dep of bOwner.board) {
      if (dep.hostUids.includes(unit.uid)) {
        dep.hostUids = dep.hostUids.filter(id => id !== unit.uid);
      }
    }
    tryAutoRetetherPredators(state, unit.boardOwner);
  }

  syncConstructedNiches(state);
  checkAmbushHostSnaps(state);

  const realOwner = state.players[unit.owner];
  const def = CARDS_V2[unit.defId];

  const triggerBramblePerish = () => {
    if (biologistsActive(state) && realOwner.biologistId === 'prof_bramble' && !realOwner.biologistBaseUsedThisGen) {
      realOwner.biologistBaseUsedThisGen = true;
      performScout(state, unit.owner, 1);
      state.telemetry.biologistBaseTriggers[unit.owner]++;
    }
  };

  // Umbral Flora-flip Perish cards do NOT enter Discard
  if (def.id === 'burying_beetle' || def.id === 'truffle_boar' || def.id === 'understory_pangolin') {
    state.telemetry.perishTriggers[unit.owner]++;
    realOwner.board.push(makeTokenFlora(unit.owner, unit.defId, { isFodder: true }));
    triggerBramblePerish();
    return;
  }
  if (def.id === 'spore_crown_stag') {
    state.telemetry.perishTriggers[unit.owner]++;
    realOwner.board.push(makeTokenFlora(unit.owner, unit.defId, { isUmbralSoil: true, exerted: true }));
    triggerBramblePerish();
    return;
  }

  // Otherwise goes to owner's Discard Pile
  realOwner.discardPile.push(unit.defId);

  // Resolve remaining Perish triggers
  if (!def.keywords.includes('Perish')) return;
  state.telemetry.perishTriggers[unit.owner]++;
  triggerBramblePerish();

  if (def.id === 'krill_swarm') {
    drawCards(state, unit.owner, 1);
  } else if (def.id === 'giant_siphonophore') {
    // Put 1 non-Invasive Creature from own Discard on top of Draw Pile
    const candidates = realOwner.discardPile
      .map((cid, i) => ({ cid, idx: i, def: CARDS_V2[cid] }))
      .filter(x => x.def && (x.def.kind === 'Prey' || x.def.kind === 'Predator') && !x.def.keywords.includes('Invasive'));
    if (candidates.length > 0) {
      candidates.sort((a, b) => (b.def.pack * 10 + b.def.cost * 3) - (a.def.pack * 10 + a.def.cost * 3));
      const [rec] = realOwner.discardPile.splice(candidates[0].idx, 1);
      realOwner.drawPile.push(rec);
    }
  } else if (def.id === 'death_cap_hopper') {
    if (duringDusk || wasExposed) {
      const opp = state.players[otherPlayer(unit.owner)];
      const exposedTargets = opp.board.filter(
        u => isCreature(u) && !isInvasive(u) && (u.location.kind === 'niche' || u.location.kind === 'currents')
      );
      if (exposedTargets.length > 0) {
        // Prefer already-Stressed for Double-Stress kill, else highest stats
        exposedTargets.sort((a, b) => {
          const sa = (a.stressed ? 20 : 0) + (CARDS_V2[a.defId].threat ?? CARDS_V2[a.defId].forage ?? 0);
          const sb = (b.stressed ? 20 : 0) + (CARDS_V2[b.defId].threat ?? CARDS_V2[b.defId].forage ?? 0);
          return sb - sa;
        });
        stressCreature(state, exposedTargets[0], duringDusk);
      }
    }
  } else if (def.id === 'marrow_jackal') {
    if (exileFromSharedDiscard(state, unit.owner, 2)) {
      drawCards(state, unit.owner, 1);
    }
  } else if (def.id === 'canyon_jackal') {
    if (!duringDusk) {
      realOwner.floatingEnergy.A += 1;
    }
  } else if (def.id === 'sidewinder_stalker') {
    const opp = state.players[otherPlayer(unit.owner)];
    const floraTargets = opp.board.filter(u => isFlora(u) && !u.stressed && !isWeathered(u));
    if (floraTargets.length > 0) {
      floraTargets.sort((a, b) => {
        const sa = (a.exerted ? 20 : 0) + getUsedSocketCount(state, a) * 5;
        const sb = (b.exerted ? 20 : 0) + getUsedSocketCount(state, b) * 5;
        return sb - sa;
      });
      parchFlora(state, floraTargets[0]);
    }
  } else if (def.id === 'gemsbok_charger') {
    realOwner.predatorGlobalTempThreat += 1;
  } else if (def.id === 'vampire_squid') {
    performScout(state, unit.owner, 2, true);
  }
}

export function makeTokenFlora(
  owner: PlayerId,
  defId: string,
  opts: { isPeat?: boolean; isFodder?: boolean; isUmbralSoil?: boolean; exerted?: boolean }
): BoardUnit {
  return {
    uid: nextUid('f'),
    defId,
    owner,
    boardOwner: owner,
    hostUids: [],
    isPeat: opts.isPeat,
    isFodder: opts.isFodder,
    isUmbralSoil: opts.isUmbralSoil,
    stressed: false,
    duskStressedSkipNextDawn: false,
    exerted: opts.exerted ?? false,
    parched: false,
    frozenThisGen: false,
    acclimating: false,
    hiddenAmbush: false,
    tempForage: 0,
    tempThreat: 0,
    tempClashThreat: 0,
    tempBraced: 0,
    tempDrift: false,
    tempNomadic: false,
    tempClashStress: false,
    migratedThisGen: false,
    abilityUsedThisGen: false,
    location: { kind: 'home' },
  };
}

// ============================================================================
// WEATHER OPERATIONS & ALTAI IBEX TRIGGER
// ============================================================================

function triggerAltaiIbexOnWeatherShift(state: GameState): void {
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    if (p.altaiTriggeredThisGen) continue;
    const ibexes = p.board.filter(u => u.defId === 'altai_ibex' && !u.stressed && !isUnitUnfed(state, u));
    if (ibexes.length === 0) continue;
    p.altaiTriggeredThisGen = true;
    for (const ibex of ibexes) {
      ibex.tempBraced = Math.max(ibex.tempBraced, 1); // Braced 1 -> Braced 2
      // Optional Migration if at Home and has a Stressed/Parched host
      if (ibex.location.kind === 'home') {
        const needsMove = ibex.hostUids.some(hUid => {
          const h = p.board.find(b => b.uid === hUid);
          return !h || h.stressed || h.parched;
        });
        if (needsMove) {
          const newHosts = findHostAssignment(state, pid, CARDS_V2['altai_ibex'], ibex.uid);
          if (newHosts) ibex.hostUids = newHosts;
        }
      }
    }
  }
}

export function canLingerWeather(state: GameState): boolean {
  const w = state.activeWeather;
  return w !== null && w.activeAtDawn && !w.lingering && !w.lingeredTonight;
}

export function lingerWeather(state: GameState, actorPid?: PlayerId): boolean {
  if (!canLingerWeather(state)) return false;
  state.activeWeather!.lingering = true;
  state.activeWeather!.lingeredTonight = true;
  state.telemetry.lingerCount++;
  const ap = actorPid ?? state.activePlayer;
  if (ap) {
    const p = state.players[ap];
    p.weatherActionsThisMatch++;
    if (biologistsActive(state) && p.biologistId === 'anara_baatar' && !p.biologistBaseUsedThisGen) {
      p.biologistBaseUsedThisGen = true;
      performScout(state, ap, 1);
      state.telemetry.biologistBaseTriggers[ap]++;
    }
  }
  triggerAltaiIbexOnWeatherShift(state);
  return true;
}

export function evaporateWeather(state: GameState, actorPid?: PlayerId): boolean {
  if (!state.activeWeather) return false;
  const old = state.activeWeather;
  state.players[old.owner].discardPile.push(old.defId);
  state.activeWeather = null;
  state.telemetry.evaporateCount++;
  const ap = actorPid ?? state.activePlayer;
  if (ap) {
    const p = state.players[ap];
    p.weatherActionsThisMatch++;
    if (biologistsActive(state) && p.biologistId === 'anara_baatar' && !p.biologistBaseUsedThisGen) {
      p.biologistBaseUsedThisGen = true;
      performScout(state, ap, 1);
      state.telemetry.biologistBaseTriggers[ap]++;
    }
  }
  triggerAltaiIbexOnWeatherShift(state);
  return true;
}

export function flushForecast(state: GameState): boolean {
  if (!state.forecastWeather) return false;
  const old = state.forecastWeather;
  state.players[old.owner].discardPile.push(old.defId);
  state.forecastWeather = null;
  state.telemetry.flushCount++;
  return true;
}

export function triggerReefSanctuaryCommit(state: GameState, pid: PlayerId): void {
  const rs = state.adaptations.find(a => a.owner === pid && a.defId === 'reef_sanctuary' && !a.usedThisGen);
  if (rs) {
    rs.usedThisGen = true;
    performScout(state, pid, 1);
  }
}

export function migratePreyToHealthySockets(state: GameState, pid: PlayerId, u: BoardUnit): boolean {
  if (getUnitKind(u) !== 'Prey' || isInvasive(u) || u.location.kind !== 'home') return false;
  const p = state.players[pid];
  const def = CARDS_V2[u.defId];
  const newHosts = findHostAssignment(state, pid, def, u.uid);
  if (!newHosts) return false;
  u.hostUids = newHosts;
  u.migratedThisGen = true;
  if (biologistsActive(state) && p.biologistId === 'tariq_al_rifai' && !p.biologistBaseUsedThisGen) {
    p.biologistBaseUsedThisGen = true;
    performScout(state, pid, 1);
    state.telemetry.biologistBaseTriggers[pid]++;
  }
  if (def.id === 'salt_flat_flamingo') {
    performScout(state, pid, 1);
    u.tempForage += 1;
  } else if (def.id === 'wildebeest_stampede' && !p.wildebeestTriggeredThisGen) {
    p.wildebeestTriggeredThisGen = true;
    const allyPrey = p.board.find(b => b.uid !== u.uid && getUnitKind(b) === 'Prey' && !b.stressed && !isInvasive(b));
    if (allyPrey) allyPrey.tempForage += 1;
  }
  return true;
}

export function castWeather(state: GameState, pid: PlayerId, defId: string, targetUid?: string): void {
  state.telemetry.weatherCasts++;
  state.players[pid].weatherActionsThisMatch++;
  if (defId === 'high_tide') performScout(state, pid, 2);
  if (defId === 'jet_stream') {
    performScout(state, pid, 3);
    drawCards(state, pid, 1);
    // v1.3 Jet Stream: immediate sky authority — displaces non-Lingering Active Weather straight into Active!
    if (state.activeWeather === null || !state.activeWeather.lingering) {
      if (state.activeWeather !== null) {
        state.players[state.activeWeather.owner].discardPile.push(state.activeWeather.defId);
      }
      state.activeWeather = {
        defId,
        owner: pid,
        activeAtDawn: false,
        lingering: false,
        lingeredTonight: false,
      };
      triggerAltaiIbexOnWeatherShift(state);
      return;
    }
  }

  if (state.activeWeather === null) {
    const isSpringSunshower = defId === 'spring_sunshower';
    state.activeWeather = {
      defId,
      owner: pid,
      activeAtDawn: isSpringSunshower, // Lingering 1-Dusk Weather: fades after this Dusk and cannot Linger again!
      lingering: isSpringSunshower,
      lingeredTonight: false,
    };
    if (defId === 'pollen_bloom') {
      state.players[pid].bankedDawnEnergy.V += 1;
    } else if (isSpringSunshower) {
      // v1.4 DL-022 Spring Sunshower Clear Skies ETB: target friendly Prey +1F Dusk!
      const p = state.players[pid];
      const prey =
        p.board.find(u => u.uid === targetUid && getUnitKind(u) === 'Prey' && !isInvasive(u)) ??
        p.board.find(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind !== 'home') ??
        p.board.find(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && !u.stressed);
      if (prey) prey.tempForage += 1;
    }
  } else {
    if (state.forecastWeather) {
      state.players[state.forecastWeather.owner].discardPile.push(state.forecastWeather.defId);
    }
    state.forecastWeather = {
      defId,
      owner: pid,
      activeAtDawn: false,
      lingering: defId === 'spring_sunshower',
      lingeredTonight: false,
    };
  }
  triggerAltaiIbexOnWeatherShift(state);
}

// ============================================================================
// ACTIONS & EXECUTION
// ============================================================================

export type SimAction =
  | { type: 'play_flora'; cardId: string; fromImpulse?: boolean }
  | { type: 'pitch_flora'; cardId: string; tokenKind: 'peat' | 'fodder' }
  | {
      type: 'play_creature';
      cardId: string;
      fromImpulse?: boolean;
      hostUids: string[];
      displaceUid?: string;
      ambushNicheId?: string;
    }
  | {
      type: 'play_phenomenon';
      cardId: string;
      fromImpulse?: boolean;
      mode?: number;
      mode2?: number;
      targetUid?: string;
      targetUid2?: string;
      nicheId?: string;
      thermalBurstFloraUid?: string;
    }
  | {
      type: 'commit_unit';
      unitUid: string;
      target: 'currents' | string;
      moosePartnerUid?: string;
      floodgatesPartnerUid?: string;
      leopardSkyMode?: 'flush' | 'linger';
    }
  | { type: 'activate_unit'; unitUid: string; ability: 'wrasse_nurse' | 'musk_ox_linger' | 'stag_pump' | 'nomadic_migrate'; targetUid?: string }
  | { type: 'activate_adaptation'; defId: string; mode?: number; targetUid?: string; targetUid2?: string }
  | { type: 'activate_weather_jet_stream'; unitUid: string }
  | {
      type: 'activate_biologist';
      mode?: number;
      targetUid?: string;
      targetUid2?: string;
      floraUid?: string;
      weatherCardId?: string;
      weatherSource?: 'hand' | 'discard';
    }
  | { type: 'prune_invasive'; parasiteUid: string }
  | { type: 'pass' };

function removeCardFromPlaySource(state: GameState, pid: PlayerId, cardId: string, fromImpulse?: boolean): boolean {
  const p = state.players[pid];
  if (fromImpulse) {
    if (p.impulseCardId !== cardId) return false;
    p.impulseCardId = null;
    return true;
  }
  const idx = p.hand.indexOf(cardId);
  if (idx === -1) return false;
  p.hand.splice(idx, 1);
  return true;
}

function recordCardPlayed(state: GameState, pid: PlayerId, cardId: string): void {
  state.telemetry.cardsPlayedByPlayer[pid][cardId] = (state.telemetry.cardsPlayedByPlayer[pid][cardId] ?? 0) + 1;
  const sigId = BIOLOGISTS_V2[state.players[pid].biologistId as BiologistId]?.signatureCardId;
  if (sigId && cardId === sigId && state.telemetry.signatureCardPlayedGen[pid] === null) {
    state.telemetry.signatureCardPlayedGen[pid] = state.generation;
  }
  const def = CARDS_V2[cardId];
  if (!def) return;
  if (def.kind === 'Flora') state.telemetry.floraPlayed[pid]++;
  else if (def.kind === 'Prey' || def.kind === 'Predator') state.telemetry.creaturesPlayed[pid]++;
  else state.telemetry.phenomenaCast[pid]++;
}

export function applyAction(state: GameState, pid: PlayerId, action: SimAction): boolean {
  const p = state.players[pid];
  const oppPid = otherPlayer(pid);
  const opp = state.players[oppPid];

  if (action.type === 'pass') {
    p.passed = true;
    if (state.firstPassedThisGen === null) {
      state.firstPassedThisGen = pid;
      // Dr. Linnea Frost Base Passive (Sub-Zero Patience): When you Hard Pass first (Gen 2+), Scout 1
      if (state.generation >= 2 && biologistsActive(state) && p.biologistId === 'linnea_frost' && !p.biologistBaseUsedThisGen) {
        p.biologistBaseUsedThisGen = true;
        performScout(state, pid, 1);
        state.telemetry.biologistBaseTriggers[pid]++;
      }
      // Permafrost Reign: Daylight Pass-First Linger!
      if (hasAdaptation(state, pid, 'permafrost_reign') && canLingerWeather(state)) {
        // Linger own or beneficial weather (Blizzard / Polar Vortex / New Moon / Scorching Drought)
        const wId = state.activeWeather!.defId;
        if (
          state.activeWeather!.owner === pid ||
          wId === 'whiteout_blizzard' ||
          wId === 'polar_vortex'
        ) {
          lingerWeather(state, pid);
        }
      }
    }
    return true;
  }

  if (action.type === 'play_flora') {
    if (p.plantsPlayedThisGen >= 1) return false;
    const def = CARDS_V2[action.cardId];
    if (!def || def.kind !== 'Flora') return false;
    const plan = findEnergyPayment(state, pid, def.cost, def.pips);
    if (!plan) return false;
    if (!removeCardFromPlaySource(state, pid, action.cardId, action.fromImpulse)) return false;

    executeEnergyPayment(state, pid, plan);
    p.plantsPlayedThisGen++;
    recordCardPlayed(state, pid, action.cardId);

    let entersEx = def.keywords.includes('entersExerted');
    // Titan Corpse-Flower enters Ready while any Weather is Active
    if (def.id === 'titan_corpse_flower' && state.activeWeather !== null) {
      entersEx = false;
    }

    p.board.push({
      uid: nextUid('f'),
      defId: def.id,
      owner: pid,
      boardOwner: pid,
      hostUids: [],
      stressed: false,
      duskStressedSkipNextDawn: false,
      exerted: entersEx,
      parched: false,
      frozenThisGen: false,
      acclimating: false,
      hiddenAmbush: false,
      tempForage: 0,
      tempThreat: 0,
      tempClashThreat: 0,
      tempBraced: 0,
      tempDrift: false,
      tempNomadic: false,
      tempClashStress: false,
      migratedThisGen: false,
      abilityUsedThisGen: false,
      location: { kind: 'home' },
    });
    return true;
  }

  if (action.type === 'pitch_flora') {
    if (p.plantsPlayedThisGen >= 1) return false;
    const idx = p.hand.indexOf(action.cardId);
    if (idx === -1) return false;
    p.hand.splice(idx, 1);
    p.plantsPlayedThisGen++;
    state.telemetry.floraPlayed[pid]++;
    p.board.push(
      makeTokenFlora(pid, action.cardId, {
        isPeat: action.tokenKind === 'peat',
        isFodder: action.tokenKind === 'fodder',
        exerted: false,
      })
    );
    return true;
  }

  if (action.type === 'play_creature') {
    const def = CARDS_V2[action.cardId];
    if (!def || (def.kind !== 'Prey' && def.kind !== 'Predator')) return false;
    const effCost = getEffectiveCardCost(state, def, pid);
    const plan = findEnergyPayment(state, pid, effCost, def.pips);
    if (!plan) return false;

    const isAmb = def.keywords.includes('Ambush');
    if (isAmb && action.ambushNicheId) {
      const n = state.activeNiches.find(ni => ni.id === action.ambushNicheId && !ni.sealed);
      if (!n) return false;
      // Check Predator 1-per-Niche cap for Ambush Predator
      if (def.kind === 'Predator' && !def.keywords.includes('Pack')) {
        const existingNonPack = p.board.some(
          u =>
            getUnitKind(u) === 'Predator' &&
            u.location.kind === 'niche' &&
            u.location.nicheId === n.id &&
            !(CARDS_V2[u.defId].keywords.includes('Pack') || !!u.tempPack)
        );
        if (existingNonPack) return false;
      }
    }

    // Apex Displace is mandatory
    if (def.keywords.includes('Apex Displace') && !action.displaceUid) return false;
    let displacedUnit: BoardUnit | undefined;
    if (action.displaceUid) {
      displacedUnit = p.board.find(u => u.uid === action.displaceUid && u.location.kind === 'home');
      if (!displacedUnit || displacedUnit.isWanderingToken) return false;
      if (getUnitKind(displacedUnit) !== def.kind) return false;
    }

    // Verify hosts (ignoring displacedUnit's sockets)
    const assignedHosts = findHostAssignment(state, pid, def, action.displaceUid);
    if (!assignedHosts) return false;

    if (!removeCardFromPlaySource(state, pid, action.cardId, action.fromImpulse)) return false;
    executeEnergyPayment(state, pid, plan);
    recordCardPlayed(state, pid, action.cardId);

    const isInv = def.keywords.includes('Invasive');
    if (def.kind === 'Prey' && !isInv) {
      p.preyPlayedThisGen++;
    }
    if (def.keywords.includes('Ambush')) {
      p.ambushPlayedThisGen++;
    }
    const targetBoardOwner: PlayerId = isInv ? oppPid : pid;
    const hasSwift =
      def.keywords.includes('Swift') ||
      (p.swiftReplayCardId === def.id && def.kind === 'Prey');
    if (p.swiftReplayCardId === def.id) p.swiftReplayCardId = null;

    const enteredAmbush = Boolean(isAmb && action.ambushNicheId);
    let initTempForage = hasSwift && def.kind === 'Prey' ? 1 : 0;
    let initTempThreat = 0;
    if (enteredAmbush && p.momentumBoonAvailableThisGen) {
      p.momentumBoonAvailableThisGen = false;
      if (def.kind === 'Prey') initTempForage += 1;
      else if (def.kind === 'Predator') initTempThreat += 1;
    }

    const newUnit: BoardUnit = {
      uid: nextUid(def.kind === 'Prey' ? 'p' : 'r'),
      defId: def.id,
      owner: pid,
      boardOwner: targetBoardOwner,
      hostUids: assignedHosts,
      stressed: false,
      duskStressedSkipNextDawn: false,
      exerted: false,
      parched: false,
      frozenThisGen: false,
      acclimating: !(hasSwift || isAmb || isInv),
      hiddenAmbush: enteredAmbush,
      enteredViaAmbushThisGen: enteredAmbush,
      tempForage: initTempForage,
      tempThreat: initTempThreat,
      tempClashThreat: 0,
      tempBraced: 0,
      tempDrift: false,
      tempNomadic: false,
      tempClashStress: false,
      migratedThisGen: false,
      abilityUsedThisGen: false,
      location: enteredAmbush ? { kind: 'niche', nicheId: action.ambushNicheId! } : { kind: 'home' },
    };

    // Track first active Predator Gen if Swift or Ambush
    if (def.kind === 'Predator' && !newUnit.acclimating && state.telemetry.firstPredatorActiveGen[pid] === null) {
      state.telemetry.firstPredatorActiveGen[pid] = state.generation;
    }

    // POST-DOCK TIMING: Dock incoming unit BEFORE killing displaced unit!
    state.players[targetBoardOwner].board.push(newUnit);

    // Transfer Predators docked on displaced Prey onto incoming Prey if incoming Prey provides matching sockets
    if (displacedUnit) {
      state.telemetry.displaceTriggers[pid]++;
      if (def.kind === 'Prey') {
        const newProv = getUnitProvidedSockets(state, newUnit);
        let freeNewSockets = newProv.count;
        for (const dep of p.board) {
          if (dep.uid === newUnit.uid) continue;
          for (let i = 0; i < dep.hostUids.length; i++) {
            if (dep.hostUids[i] === displacedUnit.uid && freeNewSockets > 0) {
              const depDef = CARDS_V2[dep.defId];
              const slotReq = depDef.foodReq.slots[i] ?? 'ANY';
              if (socketMatchesReq(newProv.aspects, slotReq)) {
                dep.hostUids[i] = newUnit.uid;
                freeNewSockets--;
              }
            }
          }
        }
      }
      // Now kill displacedUnit & resolve its Perish post-dock
      killUnit(state, displacedUnit, 'displace');
    }

    // Resolve ETB & Displace arrival triggers
    if (def.id === 'cleaner_wrasse') {
      const target = findBestCleanseTarget(state, pid);
      if (target) cleanseUnit(state, target);
    } else if (def.id === 'orca_matriarch' || def.id === 'tusked_narwhal') {
      // Optional bounce unanchored Exposed/Stressed opposing Prey (or Invasive) — DL-020 / Linnea Signature!
      const oppTargets = [
        ...opp.board.filter(u => getUnitKind(u) === 'Prey' && canBounceTarget(state, u, pid)),
        ...p.board.filter(u => isInvasive(u) && u.owner === oppPid),
      ];
      if (oppTargets.length > 0) {
        oppTargets.sort((a, b) => (CARDS_V2[b.defId].forage ?? 0) + (isInvasive(b) ? 5 : 0) - ((CARDS_V2[a.defId].forage ?? 0) + (isInvasive(a) ? 5 : 0)));
        bounceUnitToHand(state, oppTargets[0]);
      }
    } else if (def.id === 'giant_capybara' || def.id === 'harp_seal' || def.id === 'krill_swarm') {
      performScout(state, pid, 1);
    } else if (def.id === 'savanna_bull_elephant') {
      const stressedFlora = p.board.find(u => isFlora(u) && (u.stressed || u.parched));
      if (stressedFlora) cleanseUnit(state, stressedFlora);
      performRummage(state, pid);
    } else if (def.id === 'forest_gaur') {
      // v1.3.1 DL-019: Forest Gaur grants other friendly Prey +1F until Dusk unconditionally on entry!
      for (const ally of p.board) {
        if (ally.uid !== newUnit.uid && getUnitKind(ally) === 'Prey' && !isInvasive(ally)) {
          ally.tempForage += 1;
        }
      }
    }

    if (displacedUnit) {
      if (def.id === 'blue_whale') {
        // v1.3.2 DL-020: Blue Whale Displace bounces 1 unanchored Exposed/Stressed opposing Prey + Scout 2 + Flush!
        const unanchoredOppPrey = opp.board.filter(
          u => getUnitKind(u) === 'Prey' && !isInvasive(u) && canBounceTarget(state, u, pid)
        );
        if (unanchoredOppPrey.length > 0) {
          unanchoredOppPrey.sort(
            (a, b) =>
              ((CARDS_V2[b.defId].forage ?? 0) + (b.tempForage ?? 0) + (b.location.kind === 'niche' ? 4 : 0)) -
              ((CARDS_V2[a.defId].forage ?? 0) + (a.tempForage ?? 0) + (a.location.kind === 'niche' ? 4 : 0))
          );
          bounceUnitToHand(state, unanchoredOppPrey[0]);
        }
        flushForecast(state);
        performScout(state, pid, 2);
      } else if (def.id === 'woolly_mammoth') {
        const allyPrey = p.board.find(
          u => u.uid !== newUnit.uid && getUnitKind(u) === 'Prey' && !u.stressed && !isInvasive(u)
        );
        if (allyPrey) {
          allyPrey.tempForage += 1;
          allyPrey.tempBraced += 2;
        }
      } else if (def.id === 'wildebeest_stampede' && !p.wildebeestTriggeredThisGen) {
        p.wildebeestTriggeredThisGen = true;
        const allyPrey = p.board.find(
          u => u.uid !== newUnit.uid && getUnitKind(u) === 'Prey' && !u.stressed && !isInvasive(u)
        );
        if (allyPrey) allyPrey.tempForage += 1;
      } else if (def.id === 'giant_river_otter') {
        performScout(state, pid, 2);
        const readyPrey = p.board.find(
          u =>
            getUnitKind(u) === 'Prey' &&
            !isInvasive(u) &&
            !u.acclimating &&
            !u.stressed &&
            !u.exerted &&
            !isUnitUnfed(state, u) &&
            u.location.kind === 'home' &&
            !CARDS_V2[u.defId].keywords.includes('Ambush') &&
            !CARDS_V2[u.defId].keywords.includes('ShelterOnly')
        );
        if (readyPrey && state.activeNiches.some(n => !n.sealed)) {
          readyPrey.tempDrift = true;
          readyPrey.location = { kind: 'currents' };
          p.committedToCurrentsThisGen = true;
          triggerReefSanctuaryCommit(state, pid);
        }
      } else if (def.id === 'truffle_boar') {
        const target = findBestCleanseTarget(state, pid);
        if (target) cleanseUnit(state, target);
      } else if (def.id === 'steppe_lammergeier') {
        if (state.activeWeather && state.activeWeather.owner !== pid) {
          evaporateWeather(state);
        } else if (canLingerWeather(state) && state.activeWeather!.owner === pid) {
          lingerWeather(state);
        }
      } else if (def.id === 'dune_deathstalker') {
        const oppFlora = opp.board.filter(u => isFlora(u) && !u.stressed && !isWeathered(u));
        if (oppFlora.length > 0) {
          oppFlora.sort((a, b) => (b.exerted ? 20 : 0) + getUsedSocketCount(state, b) * 5 - ((a.exerted ? 20 : 0) + getUsedSocketCount(state, a) * 5));
          parchFlora(state, oppFlora[0]);
        }
      }
    }

    syncConstructedNiches(state);
    return true;
  }

  if (action.type === 'play_phenomenon') {
    const def = CARDS_V2[action.cardId];
    if (!def) return false;
    if (def.id === 'whale_fall' || (def.id === 'permafrost_entombment' && action.mode === 2)) {
      const sac = p.board.find(u => u.uid === action.targetUid && isCreature(u) && !isInvasive(u) && !u.isWanderingToken);
      if (!sac) return false;
    }
    const plan = findEnergyPayment(state, pid, def.cost, def.pips);
    if (!plan) return false;
    if (!removeCardFromPlaySource(state, pid, action.cardId, action.fromImpulse)) return false;

    executeEnergyPayment(state, pid, plan);
    recordCardPlayed(state, pid, action.cardId);

    if (def.kind === 'Weather') {
      castWeather(state, pid, def.id, action.targetUid);
      return true;
    }

    if (def.kind === 'Adaptation') {
      state.adaptations.push({
        uid: nextUid('ad'),
        defId: def.id,
        owner: pid,
        usedThisGen: false,
      });
      return true;
    }

    // Event goes to Discard after resolving
    resolveEvent(state, pid, def.id, action);
    p.discardPile.push(def.id);
    syncConstructedNiches(state);
    checkAmbushHostSnaps(state);
    return true;
  }

  if (action.type === 'commit_unit') {
    const u = p.board.find(b => b.uid === action.unitUid);
    if (!u || !canUnitCommit(state, u)) return false;
    const def = CARDS_V2[u.defId];

    // Dr. Henrik Solberg Base Passive Downside (Deep Dormancy): Commit at most 1 Prey per Niche until Vernal Break
    const henrikLocked = biologistsActive(state) && p.biologistId === 'henrik_solberg' && !p.biologistUnlocked;
    if (henrikLocked && action.target !== 'currents' && getUnitKind(u) === 'Prey') {
      const alreadyPreyHere = p.board.some(
        b => getUnitKind(b) === 'Prey' && !isInvasive(b) && b.location.kind === 'niche' && b.location.nicheId === action.target
      );
      if (alreadyPreyHere) return false;
    }

    // Whiteout Blizzard tax: 2nd+ non-Weathered commit costs 1E
    const paysBlizzard = (unit: BoardUnit): boolean =>
      state.activeWeather?.defId === 'whiteout_blizzard' &&
      !isWeathered(unit) &&
      p.nonWeatheredCommitsThisGen >= 1;

    let extraCost = paysBlizzard(u) ? 1 : 0;
    let partnerMoose: BoardUnit | undefined;
    if (action.moosePartnerUid && def.id === 'boreal_moose' && !p.mooseUsedThisGen && action.target !== 'currents' && !henrikLocked) {
      partnerMoose = p.board.find(b => b.uid === action.moosePartnerUid && b.uid !== u.uid && getUnitKind(b) === 'Prey' && canUnitCommit(state, b));
      if (partnerMoose) {
        const simulatedCount = p.nonWeatheredCommitsThisGen + (isWeathered(u) ? 0 : 1);
        if (state.activeWeather?.defId === 'whiteout_blizzard' && !isWeathered(partnerMoose) && simulatedCount >= 1) {
          extraCost += 1;
        }
      }
    }

    if (action.leopardSkyMode && def.id === 'leopard_seal') {
      extraCost += 1;
    }

    if (extraCost > 0) {
      const plan = findEnergyPayment(state, pid, extraCost, []);
      if (!plan) return false;
      executeEnergyPayment(state, pid, plan);
    }

    if (action.target === 'currents') {
      if (!(def.keywords.includes('Drift') || u.tempDrift)) return false;
      if (!state.activeNiches.some(n => !n.sealed)) return false;
      u.location = { kind: 'currents' };
      p.committedToCurrentsThisGen = true;
      if (!isWeathered(u)) p.nonWeatheredCommitsThisGen++;
      if (p.momentumBoonAvailableThisGen) {
        p.momentumBoonAvailableThisGen = false;
        if (getUnitKind(u) === 'Prey') u.tempForage += 1;
        else if (getUnitKind(u) === 'Predator') u.tempThreat += 1;
      }
      // Dr. Mara Vance Base Passive (Bathyal Sonar): 1/Gen on Currents commit -> Scout 1
      if (biologistsActive(state) && p.biologistId === 'mara_vance' && !p.biologistBaseUsedThisGen) {
        p.biologistBaseUsedThisGen = true;
        performScout(state, pid, 1);
        state.telemetry.biologistBaseTriggers[pid]++;
      }
      // Dr. Nadiya Okafor Unlocked (Open the Floodgates): 1/Gen committing a Prey to Currents may also move 1 other ready non-Ambush Prey into Currents
      if (
        getUnitKind(u) === 'Prey' &&
        biologistsActive(state) &&
        p.biologistId === 'nadiya_okafor' &&
        p.biologistUnlocked &&
        !p.biologistUnlockUsedThisGen
      ) {
        const partner =
          (action.floodgatesPartnerUid
            ? p.board.find(
                b =>
                  b.uid === action.floodgatesPartnerUid &&
                  b.uid !== u.uid &&
                  getUnitKind(b) === 'Prey' &&
                  canUnitCommit(state, b) &&
                  !CARDS_V2[b.defId].keywords.includes('Ambush')
              )
            : p.board
                .filter(
                  b =>
                    b.uid !== u.uid &&
                    getUnitKind(b) === 'Prey' &&
                    canUnitCommit(state, b) &&
                    !CARDS_V2[b.defId].keywords.includes('Ambush')
                )
                .sort((a, b) => (CARDS_V2[b.defId].forage ?? 0) - (CARDS_V2[a.defId].forage ?? 0))[0]);
        if (partner) {
          p.biologistUnlockUsedThisGen = true;
          partner.tempDrift = true;
          partner.location = { kind: 'currents' };
          if (!isWeathered(partner)) p.nonWeatheredCommitsThisGen++;
        }
      }
      triggerReefSanctuaryCommit(state, pid);
      return true;
    }

    const niche = state.activeNiches.find(n => n.id === action.target && !n.sealed);
    if (!niche) return false;

    // Check 1-Predator-per-Niche cap (order-independent: at most 1 non-Pack friendly Predator per Niche)
    if (getUnitKind(u) === 'Predator') {
      const friendlyPredsHere = p.board.filter(
        b => getUnitKind(b) === 'Predator' && b.location.kind === 'niche' && b.location.nicheId === niche.id
      );
      const uHasPack = def.keywords.includes('Pack') || !!u.tempPack;
      if (friendlyPredsHere.length > 0 && !uHasPack) {
        const hasNonPackAlready = friendlyPredsHere.some(
          b => !(CARDS_V2[b.defId].keywords.includes('Pack') || !!b.tempPack)
        );
        if (hasNonPackAlready) return false;
      }
    }

    // Claim Named Slot if unoccupied and not frozen
    let claimedSlot: 'forage' | 'threat' | null = null;
    if (getUnitKind(u) === 'Prey' && !niche.forageSlotClaimer && !niche.forageSlotFrozen) {
      niche.forageSlotClaimer = u.uid;
      claimedSlot = 'forage';
    } else if (getUnitKind(u) === 'Predator' && !niche.threatSlotClaimer && !niche.threatSlotFrozen) {
      niche.threatSlotClaimer = u.uid;
      claimedSlot = 'threat';
    }

    u.location = { kind: 'niche', nicheId: niche.id, namedSlot: claimedSlot };
    if (!isWeathered(u)) p.nonWeatheredCommitsThisGen++;
    if (p.momentumBoonAvailableThisGen) {
      p.momentumBoonAvailableThisGen = false;
      if (getUnitKind(u) === 'Prey') u.tempForage += 1;
      else if (getUnitKind(u) === 'Predator') u.tempThreat += 1;
    }

    // On-commit triggers
    if (def.id === 'canopy_owl' && state.activeWeather === null) {
      const allyPrey = p.board.find(
        b => getUnitKind(b) === 'Prey' && b.location.kind === 'niche' && b.location.nicheId === niche.id
      );
      if (allyPrey) allyPrey.tempForage += 1;
    }
    if (def.id === 'leopard_seal' && action.leopardSkyMode) {
      const hasPartner = p.board.some(
        b => b.uid !== u.uid && getUnitKind(b) === 'Predator' && b.location.kind === 'niche' && b.location.nicheId === niche.id
      );
      if (hasPartner) {
        if (action.leopardSkyMode === 'flush') flushForecast(state);
        if (action.leopardSkyMode === 'linger') lingerWeather(state, pid);
      }
    }

    if (partnerMoose) {
      p.mooseUsedThisGen = true;
      partnerMoose.location = { kind: 'niche', nicheId: niche.id, namedSlot: null };
      if (!isWeathered(partnerMoose)) p.nonWeatheredCommitsThisGen++;
    }

    return true;
  }

  if (action.type === 'activate_unit') {
    const u = p.board.find(b => b.uid === action.unitUid);
    if (!u || u.abilityUsedThisGen) return false;
    const def = CARDS_V2[u.defId];

    if (action.ability === 'wrasse_nurse') {
      if (def.id !== 'cleaner_wrasse' || u.stressed || u.exerted || u.acclimating || isUnitUnfed(state, u) || u.location.kind !== 'home') return false;
      const targetPred = p.board.find(b => b.uid === action.targetUid && getUnitKind(b) === 'Predator' && b.stressed);
      if (!targetPred) return false;
      u.exerted = true;
      u.abilityUsedThisGen = true;
      targetPred.nursedByWrasse = true;
      return true;
    }

    if (action.ability === 'musk_ox_linger') {
      if (def.id !== 'musk_ox' || u.stressed || u.exerted || u.acclimating || isUnitUnfed(state, u) || u.location.kind !== 'home') return false;
      if (!canLingerWeather(state)) return false;
      const plan = findEnergyPayment(state, pid, 1, ['F']);
      if (!plan) return false;
      executeEnergyPayment(state, pid, plan);
      u.exerted = true;
      u.abilityUsedThisGen = true;
      lingerWeather(state);
      return true;
    }

    if (action.ability === 'stag_pump') {
      if (def.id !== 'spore_crown_stag' || u.stressed || isUnitUnfed(state, u)) return false;
      if (!exileFromSharedDiscard(state, pid, 1)) return false;
      u.tempForage += 2;
      u.abilityUsedThisGen = true;
      return true;
    }

    if (action.ability === 'nomadic_migrate') {
      if (!(def.keywords.includes('Nomadic') || u.tempNomadic)) return false;
      if (u.migratedThisGen || u.location.kind !== 'home') return false;
      if (!migratePreyToHealthySockets(state, pid, u)) return false;
      u.migratedThisGen = true;
      return true;
    }
    return false;
  }

  if (action.type === 'activate_adaptation') {
    const ad = state.adaptations.find(a => a.owner === pid && a.defId === action.defId && !a.usedThisGen);
    if (!ad) return false;

    if (action.defId === 'nomads_instinct') {
      // v1.4 DL-022 Nomad's Instinct (1A): Mode 1 Migrate target friendly Prey; Mode 2 (if friendly Flora Stressed this Gen) Rummage 1
      if (action.mode === 2) {
        if (!p.friendlyFloraStressedThisGen || p.hand.length === 0) return false;
        ad.usedThisGen = true;
        performRummage(state, pid);
        return true;
      }
      const targetPrey = p.board.find(
        u => u.uid === action.targetUid && getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'home'
      );
      if (!targetPrey) return false;
      if (!migratePreyToHealthySockets(state, pid, targetPrey)) return false;
      ad.usedThisGen = true;
      return true;
    }

    if (action.defId === 'mycelial_network') {
      const sac = p.board.find(u => u.uid === action.targetUid && isCreature(u) && !isInvasive(u) && !u.isWanderingToken);
      if (!sac) return false;
      const plan = findEnergyPayment(state, pid, 1, ['U']);
      if (!plan) return false;
      executeEnergyPayment(state, pid, plan);
      ad.usedThisGen = true;
      killUnit(state, sac, 'sacrifice');
      if (action.mode === 2) {
        // Exile 2 from Discard -> put non-Invasive Creature from own Discard on top of Draw Pile
        const eligibleIdx = p.discardPile.findIndex(
          cid => (CARDS_V2[cid].kind === 'Prey' || CARDS_V2[cid].kind === 'Predator') && !CARDS_V2[cid].keywords.includes('Invasive')
        );
        if (eligibleIdx !== -1 && totalSharedDiscardCount(state) >= 3) {
          const [rec] = p.discardPile.splice(eligibleIdx, 1);
          exileFromSharedDiscard(state, pid, 2);
          p.drawPile.push(rec);
        } else {
          drawCards(state, pid, 1);
        }
      } else {
        drawCards(state, pid, 1);
      }
      return true;
    }

    if (action.defId === 'pelagic_mastery') {
      const prey = p.board.find(
        u =>
          u.uid === action.targetUid &&
          getUnitKind(u) === 'Prey' &&
          !isInvasive(u) &&
          canUnitCommit(state, u) &&
          !CARDS_V2[u.defId].keywords.includes('Ambush')
      );
      if (!prey || !state.activeNiches.some(n => !n.sealed)) return false;
      ad.usedThisGen = true;
      prey.tempDrift = true;
      prey.location = { kind: 'currents' };
      p.committedToCurrentsThisGen = true;
      triggerReefSanctuaryCommit(state, pid);
      return true;
    }

    if (action.defId === 'crucible_grit') {
      if (p.hand.length > 2 || p.impulseCardId !== null) return false;
      if (p.drawPile.length === 0 && p.discardPile.length > 0) {
        p.drawPile = shuffleInPlace(state, [...p.discardPile]);
        p.discardPile = [];
      }
      if (p.drawPile.length === 0) return false;
      ad.usedThisGen = true;
      p.impulseCardId = p.drawPile.pop()!;
      return true;
    }

    if (action.defId === 'scorched_mycelium') {
      const flora = p.board.find(u => u.uid === action.targetUid && isFlora(u) && !u.stressed);
      if (!flora || totalSharedDiscardCount(state) < 2) return false;
      ad.usedThisGen = true;
      flora.stressed = true;
      notifyFriendlyFloraStressed(state, pid);
      starveAttachedInvasives(state, flora);
      exileFromSharedDiscard(state, pid, 2);
      if (action.mode === 1) {
        p.floatingEnergy.A += 1;
      } else if (action.mode === 2) {
        p.floatingEnergy.U += 1;
      } else {
        const buffTarget = p.board.find(u => u.uid === action.targetUid2 && isCreature(u) && !isInvasive(u));
        if (buffTarget) {
          if (getUnitKind(buffTarget) === 'Prey') buffTarget.tempForage += 1;
          else buffTarget.tempThreat += 1;
        }
      }
      syncConstructedNiches(state);
      checkAmbushHostSnaps(state);
      return true;
    }
    return false;
  }

  if (action.type === 'activate_weather_jet_stream') {
    if (state.activeWeather?.defId !== 'jet_stream') return false;
    const u = p.board.find(b => b.uid === action.unitUid && getUnitKind(b) === 'Prey' && !isInvasive(b));
    if (!u || u.abilityUsedThisGen || CARDS_V2[u.defId].keywords.includes('Ambush')) return false;
    if (u.location.kind === 'home' && canUnitCommit(state, u) && state.activeNiches.some(n => !n.sealed)) {
      u.tempDrift = true;
      u.location = { kind: 'currents' };
      u.abilityUsedThisGen = true;
      p.committedToCurrentsThisGen = true;
      triggerReefSanctuaryCommit(state, pid);
      return true;
    }
    if (u.location.kind === 'currents') {
      u.location = { kind: 'home' };
      u.abilityUsedThisGen = true;
      return true;
    }
    return false;
  }

  if (action.type === 'prune_invasive') {
    const inv = p.board.find(u => u.uid === action.parasiteUid && isInvasive(u));
    if (!inv) return false;
    const host = p.board.find(u => u.uid === inv.hostUids[0] && isFlora(u) && !u.stressed);
    if (!host) return false;
    const plan = findEnergyPayment(state, pid, 1, []);
    if (!plan) return false;
    executeEnergyPayment(state, pid, plan);
    host.stressed = true;
    notifyFriendlyFloraStressed(state, pid);
    state.telemetry.pruneActions[pid]++;
    killUnit(state, inv, 'prune');
    syncConstructedNiches(state);
    checkAmbushHostSnaps(state);
    return true;
  }

  if (action.type === 'activate_biologist') {
    if (!biologistsActive(state) || p.biologistSingleUseSpent) return false;
    const bio = BIOLOGISTS_V2[p.biologistId as BiologistId];
    if (!bio) return false;

    const payAndSpend = (): boolean => {
      const plan = findEnergyPayment(state, pid, bio.singleUseCost, bio.singleUsePips);
      if (!plan) return false;
      executeEnergyPayment(state, pid, plan);
      p.biologistSingleUseSpent = true;
      state.telemetry.biologistSingleUseGen[pid] = state.generation;
      return true;
    };

    switch (bio.id) {
      case 'aris_solis': {
        if (p.epoch < 2) return false;
        const flora =
          p.board.find(u => u.uid === action.floraUid && isFlora(u) && !u.stressed) ??
          p.board
            .filter(u => isFlora(u) && !u.stressed)
            .sort((a, b) => (getUsedSocketCount(state, a) * 10 + (a.exerted ? 0 : 5)) - (getUsedSocketCount(state, b) * 10 + (b.exerted ? 0 : 5)))[0];
        if (!flora) return false;
        if (!payAndSpend()) return false;
        flora.stressed = true;
        flora.parched = false;
        notifyFriendlyFloraStressed(state, pid);
        starveAttachedInvasives(state, flora);
        evaporateWeather(state, pid);
        const preyPool = p.board
          .filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && !u.stressed)
          .sort((a, b) => {
            const sa = (a.location.kind !== 'home' ? 20 : !a.acclimating ? 10 : 0) + (CARDS_V2[a.defId].forage ?? 0);
            const sb = (b.location.kind !== 'home' ? 20 : !b.acclimating ? 10 : 0) + (CARDS_V2[b.defId].forage ?? 0);
            return sb - sa;
          });
        const picked: BoardUnit[] = [];
        for (const uid of [action.targetUid]) {
          if (!uid) continue;
          const match = preyPool.find(u => u.uid === uid && !picked.includes(u));
          if (match) picked.push(match);
        }
        for (const u of preyPool) {
          if (picked.length >= 1) break;
          if (!picked.includes(u)) picked.push(u);
        }
        for (const pr of picked) pr.tempForage += 1;
        syncConstructedNiches(state);
        checkAmbushHostSnaps(state);
        return true;
      }

      case 'mara_vance': {
        // DL-026: Epoch II+ & friendly Creature in Currents (Drift) — zero graveyard prereq! Draw 1 & unlock -1E first Ambush/Gen
        if (p.epoch < 2 || !p.board.some(u => u.location.kind === 'currents')) return false;
        if (!payAndSpend()) return false;
        p.biologistUnlocked = true;
        drawCards(state, pid, 1);
        return true;
      }

      case 'prof_bramble': {
        if (!p.board.some(u => u.isFodder)) return false;
        if (!payAndSpend()) return false;
        p.biologistUnlocked = true;
        return true;
      }

      case 'tariq_al_rifai': {
        if (p.epoch < 2) return false;
        const candidates = p.board.filter(
          u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'home' && !u.stressed
        );
        if (candidates.length === 0) return false;
        // Verify at least 1 candidate has valid healthy sockets to migrate onto
        const canMoveAny = candidates.some(u => findHostAssignment(state, pid, CARDS_V2[u.defId], u.uid) !== null);
        if (!canMoveAny) return false;
        if (!payAndSpend()) return false;
        const ordered: BoardUnit[] = [];
        for (const uid of [action.targetUid, action.targetUid2]) {
          if (!uid) continue;
          const m = candidates.find(u => u.uid === uid && !ordered.includes(u));
          if (m) ordered.push(m);
        }
        for (const c of candidates) {
          if (!ordered.includes(c)) ordered.push(c);
        }
        let moved = 0;
        for (const pr of ordered) {
          if (moved >= 2) break;
          if (migratePreyToHealthySockets(state, pid, pr)) {
            pr.tempForage += 1;
            moved++;
          }
        }
        return true;
      }

      case 'katya_voronova': {
        // DL-026: 0E Burst — Epoch II+, an opposing Creature is Stressed, AND (Weather Active OR Initiative) — zero graveyard prereq!
        if (p.epoch < 2) return false;
        if (state.activeWeather === null && state.initiative !== pid) return false;
        const target =
          opp.board.find(u => u.uid === action.targetUid && isCreature(u) && !isInvasive(u) && u.stressed) ??
          opp.board
            .filter(u => isCreature(u) && !isInvasive(u) && u.stressed)
            .sort((a, b) => (CARDS_V2[b.defId].cost * 5 + (CARDS_V2[b.defId].threat ?? CARDS_V2[b.defId].forage ?? 0)) - (CARDS_V2[a.defId].cost * 5 + (CARDS_V2[a.defId].threat ?? CARDS_V2[a.defId].forage ?? 0)))[0];
        if (!target) return false;
        if (!payAndSpend()) return false;
        stressCreature(state, target, false); // Double-Stress kills it!
        drawCards(state, pid, 1);
        return true;
      }

      case 'nadiya_okafor': {
        if (countHealthyFlora(state, pid) < 4) return false;
        const hasDriftOrNiche =
          state.activeNiches.some(n => n.constructedOwner === pid) ||
          p.board.some(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && (CARDS_V2[u.defId].keywords.includes('Drift') || u.tempDrift));
        if (!hasDriftOrNiche) return false;
        if (!payAndSpend()) return false;
        p.biologistUnlocked = true;
        return true;
      }

      case 'linnea_frost': {
        if (p.epoch < 2 || state.initiative !== pid) return false;
        const wantFlush = action.mode === 2 || (!canLingerWeather(state) && state.forecastWeather !== null);
        if (wantFlush) {
          if (!state.forecastWeather) return false;
          if (!payAndSpend()) return false;
          flushForecast(state);
          drawCards(state, pid, 1);
          return true;
        }
        if (!canLingerWeather(state)) return false;
        if (!payAndSpend()) return false;
        lingerWeather(state, pid);
        return true;
      }

      case 'layla_kouri': {
        // DL-026: Prereq lowered from >=2 to >=1 revealed Ambush Creature
        if (p.ambushRevealedThisMatch < 1) return false;
        if (!payAndSpend()) return false;
        p.biologistUnlocked = true;
        return true;
      }

      case 'anara_baatar': {
        if (p.epoch < 3 || state.activeWeather === null || p.weatherActionsThisMatch < 2) return false;
        // Find Weather card in hand or Discard
        let src: 'hand' | 'discard' | null = null;
        let idx = -1;
        if (action.weatherCardId && action.weatherSource === 'hand') {
          idx = p.hand.indexOf(action.weatherCardId);
          if (idx !== -1 && CARDS_V2[action.weatherCardId]?.kind === 'Weather') src = 'hand';
        } else if (action.weatherCardId && action.weatherSource === 'discard') {
          idx = p.discardPile.indexOf(action.weatherCardId);
          if (idx !== -1 && CARDS_V2[action.weatherCardId]?.kind === 'Weather') src = 'discard';
        }
        if (src === null) {
          const dIdx = p.discardPile.findIndex(cid => CARDS_V2[cid]?.kind === 'Weather' && cid !== state.activeWeather!.defId);
          if (dIdx !== -1) {
            src = 'discard';
            idx = dIdx;
          } else {
            const hIdx = p.hand.findIndex(cid => CARDS_V2[cid]?.kind === 'Weather' && cid !== state.activeWeather!.defId);
            if (hIdx !== -1) {
              src = 'hand';
              idx = hIdx;
            }
          }
        }
        if (src === null || idx === -1) return false;
        if (!payAndSpend()) return false;
        const chosenId = src === 'hand' ? p.hand.splice(idx, 1)[0] : p.discardPile.splice(idx, 1)[0];
        const prev = state.activeWeather!;
        state.players[prev.owner].discardPile.push(prev.defId);
        state.activeWeather = {
          defId: chosenId,
          owner: pid,
          activeAtDawn: chosenId === 'spring_sunshower',
          lingering: chosenId === 'spring_sunshower',
          lingeredTonight: false,
        };
        p.weatherActionsThisMatch++;
        triggerAltaiIbexOnWeatherShift(state);
        return true;
      }

      case 'henrik_solberg': {
        if (p.epoch < 2 || countHealthyFlora(state, pid) < 4) return false;
        if (!payAndSpend()) return false;
        p.biologistUnlocked = true;
        const preyPool = p.board
          .filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && !u.stressed)
          .sort((a, b) => {
            const sa = (a.location.kind !== 'home' ? 20 : !a.acclimating ? 10 : 0) + (CARDS_V2[a.defId].forage ?? 0);
            const sb = (b.location.kind !== 'home' ? 20 : !b.acclimating ? 10 : 0) + (CARDS_V2[b.defId].forage ?? 0);
            return sb - sa;
          })
          .slice(0, 2);
        for (const pr of preyPool) pr.tempBraced += 1;
        return true;
      }
    }
  }

  return false;
}

export function canUnitCommit(state: GameState, u: BoardUnit): boolean {
  if (!isCreature(u) || isInvasive(u)) return false;
  if (u.location.kind !== 'home') return false;
  if (u.acclimating || u.stressed || u.exerted) return false;
  if (CARDS_V2[u.defId].keywords.includes('ShelterOnly')) return false;
  if (isUnitUnfed(state, u)) return false;
  return true;
}

function findBestCleanseTarget(state: GameState, pid: PlayerId, shelteredOnly = false): BoardUnit | null {
  const p = state.players[pid];
  const candidates = p.board.filter(u => {
    if (isInvasive(u)) return false;
    if (shelteredOnly && u.location.kind !== 'home') return false;
    const hasParasite = isFlora(u) && p.board.some(b => isInvasive(b) && b.hostUids.includes(u.uid));
    return u.stressed || u.parched || hasParasite;
  });
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    const score = (u: BoardUnit) =>
      (isFlora(u) ? 15 + getUsedSocketCount(state, u) * 8 : 10) +
      (u.stressed ? 10 : 5) +
      (CARDS_V2[u.defId]?.threat ?? CARDS_V2[u.defId]?.forage ?? 0) * 2;
    return score(b) - score(a);
  });
  return candidates[0];
}

// ============================================================================
// EVENT RESOLUTION (ALL 26 v1.3 EVENTS)
// ============================================================================

function resolveEvent(
  state: GameState,
  pid: PlayerId,
  defId: string,
  action: Extract<SimAction, { type: 'play_phenomenon' }>
): void {
  const p = state.players[pid];
  const oppPid = otherPlayer(pid);
  const opp = state.players[oppPid];

  switch (defId) {
    case 'morning_dew': {
      const t = p.board.find(u => u.uid === action.targetUid) ?? findBestCleanseTarget(state, pid);
      if (t) {
        cleanseUnit(state, t);
        if (state.activeWeather === null && getUnitKind(t) === 'Prey') {
          t.tempForage += 1;
        }
      } else if (state.activeWeather === null) {
        const prey = p.board.find(u => getUnitKind(u) === 'Prey' && !isInvasive(u));
        if (prey) prey.tempForage += 1;
      }
      break;
    }

    case 'sunbreak_surge': {
      // DL-024 Pack I V (1V): Mode 1 Cleanse 1 friendly Organism; Mode 2 target friendly Prey +2F Dusk (Clear Skies -> Draw 1 on Modes 1-2);
      // Mode 3 target opposing Exposed Prey gets -2F (min 0F, zero Stress) until Dusk (no Clear Skies draw).
      if (action.mode === 3) {
        const oppPrey =
          opp.board.find(
            u => u.uid === action.targetUid && getUnitKind(u) === 'Prey' && !isInvasive(u) && (u.location.kind === 'niche' || u.location.kind === 'currents')
          ) ??
          opp.board.find(
            u => getUnitKind(u) === 'Prey' && !isInvasive(u) && (u.location.kind === 'niche' || u.location.kind === 'currents')
          );
        if (oppPrey) {
          oppPrey.tempForageFloorZeroPenalty = (oppPrey.tempForageFloorZeroPenalty ?? 0) + 2;
        }
        break;
      }
      if (action.mode === 1) {
        const t = p.board.find(u => u.uid === action.targetUid) ?? findBestCleanseTarget(state, pid);
        if (t) cleanseUnit(state, t);
      } else {
        const prey =
          p.board.find(u => u.uid === action.targetUid && getUnitKind(u) === 'Prey' && !isInvasive(u)) ??
          p.board.find(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind !== 'home') ??
          p.board.find(u => getUnitKind(u) === 'Prey' && !isInvasive(u));
        if (prey) prey.tempForage += 2;
      }
      if (state.activeWeather === null) {
        drawCards(state, pid, 1);
      }
      break;
    }

    case 'root_reclamation': {
      if (action.mode === 1) {
        const soil = p.board.find(u => u.uid === action.targetUid && (u.isPeat || u.isFodder));
        if (soil) {
          const wasPeat = Boolean(soil.isPeat);
          soil.isPeat = false;
          soil.isFodder = false;
          soil.reclaimedAspect = 'V';
          soil.exerted = true;
          if (wasPeat) p.floatingEnergy.C += 1;
        }
      } else {
        const t = p.board.find(u => u.uid === action.targetUid) ?? findBestCleanseTarget(state, pid);
        if (t) cleanseUnit(state, t);
        // v1.3 Mode 2 also grants +1F Dusk on target/best friendly Prey!
        const buffPrey =
          (t && getUnitKind(t) === 'Prey' && !isInvasive(t) ? t : null) ??
          p.board.find(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind !== 'home') ??
          p.board.find(u => getUnitKind(u) === 'Prey' && !isInvasive(u));
        if (buffPrey) buffPrey.tempForage += 1;
        if (countHealthyFlora(state, pid) >= 4) drawCards(state, pid, 1);
      }
      break;
    }

    case 'overgrowth_cataclysm': {
      // v1.3 Pack III V (5E, VV): double friendly Prey Forage in 1 Niche + create temporary 4B Sunlit Glade Niche this Dusk!
      const nid = action.nicheId ?? state.activeNiches.find(n => !n.sealed)?.id;
      let doubledAny = false;
      if (nid) {
        for (const u of p.board) {
          if (getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche' && u.location.nicheId === nid) {
            u.tempDoubleForage = true;
            doubledAny = true;
          }
        }
      }
      if (!doubledAny) {
        // Fallback if cast before committing: double up to 2 ready friendly Prey
        let cnt = 0;
        for (const u of p.board) {
          if (cnt >= 2) break;
          if (getUnitKind(u) === 'Prey' && !isInvasive(u) && !u.stressed && !u.acclimating) {
            u.tempDoubleForage = true;
            cnt++;
          }
        }
      }
      // Spawn temporary 4B Sunlit Glade Niche for this Dusk (if not already present for this player)
      const gladeId = `temp_glade_${state.generation}_${pid}`;
      if (!state.activeNiches.some(n => n.id === gladeId)) {
        state.activeNiches.push({
          id: gladeId,
          name: 'Sunlit Glade',
          biomassPool: 4,
          bounty: 'none',
          forageSlotClaimer: null,
          threatSlotClaimer: null,
          forageSlotFrozen: false,
          threatSlotFrozen: false,
          sealed: false,
          temporaryGlade: true,
        });
      }
      break;
    }

    case 'riptide': {
      const target =
        opp.board.find(u => u.uid === action.targetUid) ??
        p.board.find(u => u.uid === action.targetUid);
      if (target && canBounceTarget(state, target, pid)) {
        const ownIt = target.owner === pid;
        if (bounceUnitToHand(state, target)) {
          if (ownIt) {
            drawCards(state, pid, 1);
          } else {
            // v1.3: bouncing opposing unanchored Exposed/Stressed Creature also Scouts 1!
            performScout(state, pid, 1);
          }
        }
      }
      break;
    }

    case 'ebb_and_flow': {
      // DL-024 Pack I Q (1Q): Scout 1, choose:
      // Mode 1 (default): Draw 1 & optional Migrate 1 friendly Prey to open matching Healthy Flora.
      // Mode 2: Target opposing Exposed Prey gets -1F (min 1F) Dusk, loses Named Slot bonus, and draw 1.
      performScout(state, pid, 1);
      if (action.mode === 2) {
        const oppPrey =
          opp.board.find(
            u => u.uid === action.targetUid && getUnitKind(u) === 'Prey' && !isInvasive(u) && (u.location.kind === 'niche' || u.location.kind === 'currents')
          ) ??
          opp.board.find(
            u => getUnitKind(u) === 'Prey' && !isInvasive(u) && (u.location.kind === 'niche' || u.location.kind === 'currents')
          );
        if (oppPrey) {
          oppPrey.tempForageFloorOnePenalty = (oppPrey.tempForageFloorOnePenalty ?? 0) + 1;
          for (const n of state.activeNiches) {
            if (n.forageSlotClaimer === oppPrey.uid) {
              n.forageSlotClaimer = null;
            }
          }
          if (oppPrey.location.kind === 'niche') {
            oppPrey.location = { kind: 'niche', nicheId: oppPrey.location.nicheId, namedSlot: null };
          }
        }
        drawCards(state, pid, 1);
        break;
      }
      drawCards(state, pid, 1);
      const migPrey =
        p.board.find(u => u.uid === action.targetUid && getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'home') ??
        p.board.find(u => {
          if (getUnitKind(u) !== 'Prey' || isInvasive(u) || u.location.kind !== 'home') return false;
          return u.hostUids.some(hUid => {
            const h = p.board.find(b => b.uid === hUid);
            return !h || h.stressed || h.parched;
          });
        });
      if (migPrey) {
        migratePreyToHealthySockets(state, pid, migPrey);
      }
      break;
    }

    case 'upwelling': {
      // v1.4 DL-022 Pack II Q (1Q+1): Scout 1; Mode 1 Niche/Currents Prey +2F (solo -> draw 1); Mode 2 Pred +1T & Pack Dusk
      performScout(state, pid, 1);
      if (action.mode === 2) {
        const pred =
          p.board.find(u => u.uid === action.targetUid && getUnitKind(u) === 'Predator') ??
          p.board.find(u => getUnitKind(u) === 'Predator' && (u.location.kind === 'niche' || u.location.kind === 'currents')) ??
          p.board.find(u => getUnitKind(u) === 'Predator' && !u.stressed && !u.acclimating);
        if (pred) {
          pred.tempThreat += 1;
          pred.tempPack = true;
        }
      } else {
        const prey =
          p.board.find(
            u =>
              u.uid === action.targetUid &&
              getUnitKind(u) === 'Prey' &&
              !isInvasive(u) &&
              (u.location.kind === 'niche' || u.location.kind === 'currents')
          ) ??
          p.board.find(
            u => getUnitKind(u) === 'Prey' && !isInvasive(u) && (u.location.kind === 'niche' || u.location.kind === 'currents')
          );
        if (prey) {
          prey.tempForage += 2;
          let isSolo = false;
          if (prey.location.kind === 'niche') {
            const nid = prey.location.nicheId;
            const friendlyPreyHere = p.board.filter(
              u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche' && u.location.nicheId === nid
            );
            isSolo = friendlyPreyHere.length === 1;
          } else if (prey.location.kind === 'currents') {
            const friendlyPreyInCurrents = p.board.filter(
              u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'currents'
            );
            isSolo = friendlyPreyInCurrents.length === 1;
          }
          if (isSolo) drawCards(state, pid, 1);
        }
      }
      break;
    }

    case 'maelstrom': {
      // v1.4 DL-022 Pack III Q (2Q+2): Return up to 2 Exposed/Stressed unanchored opp Creatures to hand; move up to 1 ready non-Ambush friendly Prey to Currents; Scout 2
      const bouncedUids = new Set<string>();
      const explicitTargets = [action.targetUid, action.targetUid2].filter(Boolean) as string[];
      for (const tUid of explicitTargets) {
        if (bouncedUids.size >= 2) break;
        const t =
          opp.board.find(u => u.uid === tUid && !isInvasive(u) && canBounceTarget(state, u, pid)) ??
          p.board.find(u => u.uid === tUid && isInvasive(u) && u.owner === oppPid);
        if (t && bounceUnitToHand(state, t)) {
          bouncedUids.add(t.uid);
        }
      }
      if (bouncedUids.size < 2) {
        const autoTargets = [
          ...opp.board.filter(u => !isInvasive(u) && canBounceTarget(state, u, pid)),
          ...p.board.filter(u => isInvasive(u) && u.owner === oppPid),
        ].sort(
          (a, b) =>
            (CARDS_V2[b.defId].cost * 4 + (b.location.kind === 'niche' ? 8 : 0) + (b.stressed ? 4 : 0)) -
            (CARDS_V2[a.defId].cost * 4 + (a.location.kind === 'niche' ? 8 : 0) + (a.stressed ? 4 : 0))
        );
        for (const t of autoTargets) {
          if (bouncedUids.size >= 2) break;
          if (bounceUnitToHand(state, t)) bouncedUids.add(t.uid);
        }
      }
      const driftPrey = p.board.find(
        u =>
          getUnitKind(u) === 'Prey' &&
          !isInvasive(u) &&
          canUnitCommit(state, u) &&
          !CARDS_V2[u.defId].keywords.includes('Ambush')
      );
      if (driftPrey && state.activeNiches.some(n => !n.sealed)) {
        driftPrey.tempDrift = true;
        driftPrey.location = { kind: 'currents' };
        p.committedToCurrentsThisGen = true;
        triggerReefSanctuaryCommit(state, pid);
      }
      performScout(state, pid, 2);
      break;
    }

    case 'tidal_surge': {
      performScout(state, pid, 1);
      if (action.mode === 1) {
        const t = p.board.find(u => u.uid === action.targetUid) ?? findBestCleanseTarget(state, pid);
        if (t) cleanseUnit(state, t);
      } else if (action.mode === 2) {
        const prey = p.board.find(
          u =>
            u.uid === action.targetUid &&
            getUnitKind(u) === 'Prey' &&
            !isInvasive(u) &&
            canUnitCommit(state, u) &&
            !CARDS_V2[u.defId].keywords.includes('Ambush')
        );
        if (prey && state.activeNiches.some(n => !n.sealed)) {
          prey.tempDrift = true;
          prey.location = { kind: 'currents' };
          p.committedToCurrentsThisGen = true;
          triggerReefSanctuaryCommit(state, pid);
        }
      } else if (action.mode === 3) {
        // v1.3 Mode 3: always Draw 1 + Flush Forecast!
        flushForecast(state);
        drawCards(state, pid, 1);
      }
      break;
    }

    case 'spore_snare': {
      // v1.3 Pack I U (1U): Stress Exposed opposing Prey <=2F; OR exile 2 from shared Discard to Stress any Exposed opposing Prey!
      const target = opp.board.find(
        u =>
          u.uid === action.targetUid &&
          getUnitKind(u) === 'Prey' &&
          !isInvasive(u) &&
          (u.location.kind === 'niche' || u.location.kind === 'currents')
      );
      if (target) {
        const baseF = (CARDS_V2[target.defId].forage ?? 0) + target.tempForage;
        if (baseF <= 2) {
          stressCreature(state, target, false);
        } else if (exileFromSharedDiscard(state, pid, 2)) {
          stressCreature(state, target, false);
        }
      }
      break;
    }

    case 'festering_wound': {
      const target = opp.board.find(u => u.uid === action.targetUid && isCreature(u) && !isInvasive(u));
      if (target && (target.stressed || target.location.kind === 'niche' || target.location.kind === 'currents')) {
        const res = stressCreature(state, target, false);
        // v1.3: Draw 1 if it kills!
        if (res === 'killed') {
          drawCards(state, pid, 1);
        }
      }
      break;
    }

    case 'reapers_toll': {
      // v1.3.3 DL-021: 3E (2U+1) + Exile 2 cards from shared Discard -> kill Stressed Creature & gain +1B (no steal swing)!
      const target =
        opp.board.find(u => u.uid === action.targetUid && isCreature(u) && u.stressed) ??
        p.board.find(u => u.uid === action.targetUid && isCreature(u) && u.stressed);
      if (target && target.stressed && exileFromSharedDiscard(state, pid, 2)) {
        const wasOpp = target.owner === oppPid;
        killUnit(state, target, 'double_stress');
        if (wasOpp) {
          p.biomass += 1;
          state.telemetry.biomassSources[pid].aboveCapEngine += 1;
        }
      }
      break;
    }

    case 'compost_necromancy': {
      // v1.3.1 DL-019 (4E, UU): Reanimate the best Creature from EITHER Discard pile into open friendly sockets with Swift!
      type Candidate = { sourcePid: PlayerId; idx: number; cardId: string; hosts: string[]; score: number };
      const candidates: Candidate[] = [];
      for (const srcPid of [pid, oppPid] as PlayerId[]) {
        const pile = state.players[srcPid].discardPile;
        for (let i = 0; i < pile.length; i++) {
          const cid = pile[i];
          const cdef = CARDS_V2[cid];
          if (!cdef || (cdef.kind !== 'Prey' && cdef.kind !== 'Predator')) continue;
          if (cdef.keywords.includes('Invasive') || cdef.keywords.includes('Apex Displace')) continue;
          const hosts = findHostAssignment(state, pid, cdef);
          if (!hosts) continue;
          const score =
            cdef.cost * 5 +
            (cdef.forage ?? 0) * 4 +
            (cdef.threat ?? 0) * 4 +
            (cdef.pack === 3 ? 6 : cdef.pack === 2 ? 3 : 0);
          candidates.push({ sourcePid: srcPid, idx: i, cardId: cid, hosts, score });
        }
      }
      if (candidates.length > 0) {
        candidates.sort((a, b) => b.score - a.score);
        const best = candidates[0];
        state.players[best.sourcePid].discardPile.splice(best.idx, 1);
        const cdef = CARDS_V2[best.cardId];
        p.board.push({
          uid: nextUid(cdef.kind === 'Prey' ? 'p' : 'r'),
          defId: cdef.id,
          owner: pid,
          boardOwner: pid,
          hostUids: best.hosts,
          stressed: false,
          duskStressedSkipNextDawn: false,
          exerted: false,
          parched: false,
          frozenThisGen: false,
          acclimating: false, // v1.3.1 Swift!
          hiddenAmbush: false,
          tempForage: 0,
          tempThreat: 0,
          tempClashThreat: 0,
          tempBraced: 0,
          tempDrift: false,
          tempNomadic: false,
          tempClashStress: false,
          migratedThisGen: false,
          abilityUsedThisGen: false,
          location: { kind: 'home' },
        });
        if (cdef.kind === 'Predator' && state.telemetry.firstPredatorActiveGen[pid] === null) {
          state.telemetry.firstPredatorActiveGen[pid] = state.generation;
        }
      }
      break;
    }

    case 'black_spore_blight': {
      // v1.3 Pack III U (5E, UU): Exile 4 from shared Discard -> Stress up to 2 opposing Prey in 1 Niche!
      if (exileFromSharedDiscard(state, pid, 4)) {
        let nid = action.nicheId;
        if (!nid) {
          // Pick Niche with most opposing Prey
          let bestCnt = 0;
          for (const n of state.activeNiches) {
            const cnt = opp.board.filter(
              u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche' && u.location.nicheId === n.id
            ).length;
            if (cnt > bestCnt) {
              bestCnt = cnt;
              nid = n.id;
            }
          }
        }
        if (nid) {
          const targets = opp.board
            .filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche' && u.location.nicheId === nid)
            .sort((a, b) => (b.stressed ? 20 : 0) + (CARDS_V2[b.defId].forage ?? 0) - ((a.stressed ? 20 : 0) + (CARDS_V2[a.defId].forage ?? 0)))
            .slice(0, 2);
          for (const t of targets) {
            stressCreature(state, t, false);
          }
        }
      }
      break;
    }

    case 'solar_surge': {
      const f = p.board.find(u => u.uid === action.thermalBurstFloraUid && isFlora(u) && !u.stressed);
      if (f) {
        f.stressed = true;
        f.parched = false;
        notifyFriendlyFloraStressed(state, pid);
        starveAttachedInvasives(state, f);
        p.floatingEnergy.A += 2;
      }
      break;
    }

    case 'scorched_charge': {
      // v1.3 Pack I A (1A): Target friendly Prey +2F Dusk; if it survives on winning side of its Niche -> +1B + Impulse 1!
      const prey =
        p.board.find(u => u.uid === action.targetUid && getUnitKind(u) === 'Prey' && !isInvasive(u)) ??
        p.board.find(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind !== 'home') ??
        p.board.find(u => getUnitKind(u) === 'Prey' && !isInvasive(u));
      if (prey) {
        prey.tempForage += 2;
        if (!p.scorchedChargeUids.includes(prey.uid)) {
          p.scorchedChargeUids.push(prey.uid);
        }
      }
      break;
    }

    case 'sirocco_break': {
      if (action.mode === 1) {
        const f = opp.board.find(u => u.uid === action.targetUid && isFlora(u) && !u.stressed && !isWeathered(u));
        if (f) parchFlora(state, f);
      } else {
        const pred = p.board.find(u => u.uid === action.targetUid && getUnitKind(u) === 'Predator');
        if (pred) pred.tempThreat += 1;
        if (state.activeWeather && (state.activeWeather.owner !== pid || action.mode2 === 1)) {
          evaporateWeather(state);
        }
      }
      break;
    }

    case 'sunburn_barrage': {
      // v1.3.1 DL-019 (2E, A): Parch opposing Flora; if opp controls a Stressed CREATURE -> +1B (no self-counting Flora)!
      const f =
        opp.board.find(u => u.uid === action.targetUid && isFlora(u) && !u.stressed && !isWeathered(u)) ??
        opp.board
          .filter(u => isFlora(u) && !u.stressed && !isWeathered(u))
          .sort((a, b) => (b.exerted ? 20 : 0) + getUsedSocketCount(state, b) * 5 - ((a.exerted ? 20 : 0) + getUsedSocketCount(state, a) * 5))[0];
      if (f) {
        parchFlora(state, f);
      }
      const oppHasStressedCreature = opp.board.some(u => isCreature(u) && !isInvasive(u) && u.stressed);
      if (oppHasStressedCreature) {
        p.biomass += 1;
        state.telemetry.biomassSources[pid].aboveCapEngine += 1;
      }
      break;
    }

    case 'pyroclastic_surge': {
      // v1.3.3 DL-021 (5E, AA): Parch 1 opposing non-Weathered Flora + +1B per Stressed opposing CREATURE (max +2B)!
      const oppFlora = opp.board
        .filter(u => isFlora(u) && !u.stressed && !isWeathered(u))
        .sort((a, b) => (b.exerted ? 20 : 0) + getUsedSocketCount(state, b) * 5 - ((a.exerted ? 20 : 0) + getUsedSocketCount(state, a) * 5))
        .slice(0, 1);
      for (const fl of oppFlora) {
        parchFlora(state, fl);
      }
      const stressedOppCreatures = opp.board.filter(u => isCreature(u) && !isInvasive(u) && u.stressed).length;
      const burn = Math.min(2, stressedOppCreatures);
      if (burn > 0) {
        p.biomass += burn;
        state.telemetry.biomassSources[pid].aboveCapEngine += burn;
      }
      break;
    }

    case 'hoarfrost_shell': {
      if (action.mode === 1) {
        const prey = p.board.find(u => u.uid === action.targetUid && getUnitKind(u) === 'Prey' && !isInvasive(u));
        if (prey) {
          // v1.3 Mode 1: +1F AND Braced 1 Dusk!
          prey.tempForage += 1;
          prey.tempBraced += 1;
        }
      } else {
        const t =
          p.board.find(u => u.uid === action.targetUid && u.location.kind === 'home') ??
          findBestCleanseTarget(state, pid, true);
        if (t && t.location.kind === 'home') cleanseUnit(state, t);
      }
      break;
    }

    case 'glacier_seal': {
      if (action.mode === 1) {
        const unlockedCount = state.activeNiches.filter(n => !n.sealed).length;
        const niche = state.activeNiches.find(n => n.id === action.nicheId && !n.sealed);
        if (niche && unlockedCount >= 2 && !state.nicheSealedThisGen && isNicheEmpty(state, niche.id)) {
          niche.sealed = true;
          state.nicheSealedThisGen = true;
        }
      } else {
        const f = opp.board.find(u => u.uid === action.targetUid && isFlora(u) && !u.stressed && !u.exerted);
        if (f) {
          f.frozenThisGen = true;
        } else if (action.nicheId) {
          const n = state.activeNiches.find(ni => ni.id === action.nicheId && !ni.sealed);
          if (n && !n.forageSlotClaimer) n.forageSlotFrozen = true;
        }
        if (canLingerWeather(state) && state.activeWeather!.owner === pid) {
          lingerWeather(state);
        }
      }
      break;
    }

    case 'still_of_winter': {
      // DL-024 Pack I F (1F): Mode 1 Linger fading Weather + draw 1;
      // Mode 2 Reduce target Niche's Biomass Pool by 1B (min 1B) until Dusk & Freeze an unoccupied Named Slot (+draw 1 if Sheltered Creature)
      if (action.mode === 1) {
        if (lingerWeather(state)) {
          drawCards(state, pid, 1);
        }
      } else {
        const niche =
          state.activeNiches.find(n => n.id === action.nicheId && !n.sealed) ??
          state.activeNiches.find(
            n => !n.sealed && ((!n.forageSlotClaimer && !n.forageSlotFrozen) || (!n.threatSlotClaimer && !n.threatSlotFrozen))
          ) ??
          state.activeNiches.find(n => !n.sealed);
        if (niche) {
          niche.poolReductionThisGen = (niche.poolReductionThisGen ?? 0) + 1;
          if (action.mode2 === 2 && !niche.threatSlotClaimer && !niche.threatSlotFrozen) {
            niche.threatSlotFrozen = true;
          } else if (!niche.forageSlotClaimer && !niche.forageSlotFrozen) {
            niche.forageSlotFrozen = true;
          } else if (!niche.threatSlotClaimer && !niche.threatSlotFrozen) {
            niche.threatSlotFrozen = true;
          }
        }
        if (p.board.some(u => isCreature(u) && !isInvasive(u) && u.location.kind === 'home')) {
          drawCards(state, pid, 1);
        }
      }
      break;
    }

    case 'katabatic_gust': {
      // DL-025 Pack II F (1F+1): Mode 1 target Niche friendly Pred +1 Clash-T & Clash-Stress Dusk;
      // Mode 2 up to 2 friendly Prey in same Niche gain Braced 1 (cap 3); if control Weathered Creature -> draw 1
      if (action.mode === 1) {
        const pred =
          p.board.find(u => u.uid === action.targetUid && getUnitKind(u) === 'Predator' && u.location.kind === 'niche') ??
          p.board.find(u => getUnitKind(u) === 'Predator' && u.location.kind === 'niche');
        if (pred) {
          pred.tempClashThreat += 1;
          pred.tempClashStress = true;
        }
      } else {
        const nid =
          action.nicheId ??
          state.activeNiches.find(
            n => !n.sealed && p.board.some(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche' && u.location.nicheId === n.id)
          )?.id;
        if (nid) {
          const preyHere = p.board
            .filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche' && u.location.nicheId === nid)
            .slice(0, 2);
          for (const pr of preyHere) {
            const curBraced = getBaseBraced(pr) + pr.tempBraced;
            if (curBraced < 3) {
              pr.tempBraced += 1;
            }
          }
        }
        if (p.board.some(u => isCreature(u) && !isInvasive(u) && isWeathered(u))) {
          drawCards(state, pid, 1);
        }
      }
      break;
    }

    case 'glacial_avalanche': {
      // v1.4 DL-022 Pack III F (2F+3): Target 1 Niche: Stress up to 1 opposing Exposed Predator there,
      // all non-Weathered opposing Prey there get -2F Dusk (min 1F floor). May Linger a fading Weather.
      const nid =
        action.nicheId ??
        state.activeNiches.find(
          n => !n.sealed && opp.board.some(u => isCreature(u) && !isInvasive(u) && u.location.kind === 'niche' && u.location.nicheId === n.id)
        )?.id;
      if (nid) {
        const oppPreds = opp.board
          .filter(u => getUnitKind(u) === 'Predator' && u.location.kind === 'niche' && u.location.nicheId === nid)
          .sort((a, b) => ((b.stressed ? 20 : 0) + (CARDS_V2[b.defId].threat ?? 0)) - ((a.stressed ? 20 : 0) + (CARDS_V2[a.defId].threat ?? 0)));
        if (oppPreds.length > 0) {
          stressCreature(state, oppPreds[0], false);
        }
        for (const oppPrey of opp.board) {
          if (
            getUnitKind(oppPrey) === 'Prey' &&
            !isInvasive(oppPrey) &&
            oppPrey.location.kind === 'niche' &&
            oppPrey.location.nicheId === nid &&
            !isWeathered(oppPrey)
          ) {
            oppPrey.tempForageFloorOnePenalty = (oppPrey.tempForageFloorOnePenalty ?? 0) + 2;
          }
        }
      }
      if (
        canLingerWeather(state) &&
        (state.activeWeather!.owner === pid ||
          ['whiteout_blizzard', 'polar_vortex', 'rime_squall'].includes(state.activeWeather!.defId))
      ) {
        lingerWeather(state);
      }
      break;
    }

    case 'dry_season_brushfire': {
      let didBurst = false;
      if (action.thermalBurstFloraUid) {
        const f = p.board.find(u => u.uid === action.thermalBurstFloraUid && isFlora(u) && !u.stressed);
        if (f) {
          f.stressed = true;
          f.parched = false;
          notifyFriendlyFloraStressed(state, pid);
          starveAttachedInvasives(state, f);
          didBurst = true;
        }
      }
      const runMode1 = didBurst || action.mode === 1;
      const runMode2 = didBurst || action.mode === 2;
      if (runMode1) {
        evaporateWeather(state);
        performRummage(state, pid);
      }
      if (runMode2) {
        const nid = action.nicheId ?? state.activeNiches.find(n => !n.sealed)?.id;
        if (nid) {
          for (const u of p.board) {
            if (getUnitKind(u) === 'Prey' && u.location.kind === 'niche' && u.location.nicheId === nid) {
              u.tempForage += 1;
            }
          }
        }
        if (state.activeWeather === null && countHealthyFlora(state, pid) >= 4) {
          drawCards(state, pid, 1);
        }
      }
      break;
    }

    case 'floodplain_surge': {
      // v1.3 adds Scout 1 upfront!
      performScout(state, pid, 1);
      if (action.mode === 1) {
        const uids = [action.targetUid, action.targetUid2].filter(Boolean) as string[];
        for (const uid of uids) {
          const prey = p.board.find(
            u =>
              u.uid === uid &&
              getUnitKind(u) === 'Prey' &&
              !isInvasive(u) &&
              canUnitCommit(state, u) &&
              !CARDS_V2[u.defId].keywords.includes('Ambush')
          );
          if (prey && state.activeNiches.some(n => !n.sealed)) {
            prey.tempDrift = true;
            prey.location = { kind: 'currents' };
            p.committedToCurrentsThisGen = true;
            triggerReefSanctuaryCommit(state, pid);
          }
        }
      } else {
        const t = p.board.find(u => u.uid === action.targetUid) ?? findBestCleanseTarget(state, pid);
        if (t) {
          cleanseUnit(state, t);
          if (getUnitKind(t) === 'Prey') t.tempNomadic = true;
        }
      }
      break;
    }

    case 'winter_timberline': {
      // v1.3.2 DL-020: 2E & Entwine relaxed to >=4 Healthy Flora OR Initiative!
      const both = countHealthyFlora(state, pid) >= 4 || state.initiative === pid;
      const runMode1 = both || action.mode === 1;
      const runMode2 = both || action.mode === 2;
      if (runMode1 && action.nicheId) {
        const preyHere = p.board.filter(
          u => getUnitKind(u) === 'Prey' && u.location.kind === 'niche' && u.location.nicheId === action.nicheId
        );
        const primary = preyHere.find(u => u.uid === action.targetUid) ?? preyHere[0];
        if (primary) {
          const baseBraced = getBaseBraced(primary);
          if (baseBraced + primary.tempBraced < 2) {
            primary.tempBraced = 2 - baseBraced;
          }
          for (const ally of preyHere) {
            if (ally.uid !== primary.uid) ally.tempForage += 1;
          }
        }
      }
      if (runMode2) {
        const nid = action.nicheId ?? state.activeNiches.find(n => !n.sealed)?.id;
        if (nid) {
          for (const pred of p.board) {
            if (getUnitKind(pred) === 'Predator' && pred.location.kind === 'niche' && pred.location.nicheId === nid) {
              pred.tempClashThreat += 1;
            }
          }
        }
        if (canLingerWeather(state) && state.activeWeather!.owner === pid) {
          lingerWeather(state);
        }
      }
      break;
    }

    case 'mycorrhizal_bloom': {
      // v1.3.2 DL-020: Mode 1 sacrifices any Prey directly into an entersExerted V/U Flora;
      // Mode 2 exiles 1 -> Niche Prey +1F + Draw 1 + +1B if you win that Niche with >=2 surviving Prey!
      if (action.mode === 1) {
        const sac = p.board.find(u => u.uid === action.targetUid && getUnitKind(u) === 'Prey' && !isInvasive(u));
        if (sac) {
          const aspectChoice: Aspect = p.board.filter(u => isFlora(u) && getFloraAspects(u).includes('U')).length < 2 ? 'U' : 'V';
          killUnit(state, sac, 'sacrifice');
          const soil = p.board.find(u => u.isFodder || u.isPeat);
          if (soil) {
            soil.isFodder = false;
            soil.isPeat = false;
            soil.reclaimedAspect = aspectChoice;
            soil.exerted = true;
          } else {
            p.board.push(makeTokenFlora(pid, sac.defId, { reclaimedAspect: aspectChoice, exerted: true }));
          }
        }
      } else {
        if (action.nicheId && exileFromSharedDiscard(state, pid, 1)) {
          for (const u of p.board) {
            if (getUnitKind(u) === 'Prey' && u.location.kind === 'niche' && u.location.nicheId === action.nicheId) {
              u.tempForage += 1;
            }
          }
          if (!p.mycorrhizalBloomNicheIds.includes(action.nicheId)) {
            p.mycorrhizalBloomNicheIds.push(action.nicheId);
          }
          drawCards(state, pid, 1);
        }
      }
      break;
    }

    case 'flash_flood': {
      const modes = [action.mode, action.mode2].filter((m): m is number => m !== undefined);
      for (const m of modes) {
        if (m === 1) {
          if (state.activeWeather && state.activeWeather.owner !== pid) {
            evaporateWeather(state);
          } else {
            flushForecast(state);
          }
        } else if (m === 2) {
          const target =
            opp.board.find(u => u.uid === action.targetUid) ??
            p.board.find(u => u.uid === action.targetUid);
          if (target && canBounceTarget(state, target, pid)) {
            const ownPrey = target.owner === pid && getUnitKind(target) === 'Prey';
            const bouncedId = target.defId;
            if (bounceUnitToHand(state, target) && ownPrey) {
              p.swiftReplayCardId = bouncedId;
            }
          }
        } else if (m === 3) {
          let moved = 0;
          for (const prey of p.board) {
            if (moved >= 2) break;
            if (getUnitKind(prey) !== 'Prey' || isInvasive(prey)) continue;
            const badHost = prey.hostUids.some(hUid => {
              const h = p.board.find(b => b.uid === hUid);
              return !h || h.stressed || h.parched;
            });
            if (badHost || prey.defId === 'salt_flat_flamingo') {
              const newHosts = findHostAssignment(state, pid, CARDS_V2[prey.defId], prey.uid);
              if (newHosts) {
                prey.hostUids = newHosts;
                moved++;
                if (prey.defId === 'salt_flat_flamingo') {
                  performScout(state, pid, 1);
                  prey.tempForage += 1;
                }
              }
            }
          }
          performScout(state, pid, 2);
        }
      }
      break;
    }

    case 'chinook_melt': {
      if (action.mode === 1) {
        // DL-025 Mode 1: Evaporate Weather -> Draw 1, else Rummage 1 (removed extra +1C Dawn Bank!)
        const evap = evaporateWeather(state);
        if (evap) {
          drawCards(state, pid, 1);
        } else {
          performRummage(state, pid);
        }
      } else {
        if (canLingerWeather(state) && state.activeWeather!.owner === pid) {
          lingerWeather(state);
        } else {
          const t = findBestCleanseTarget(state, pid, true);
          if (t) cleanseUnit(state, t);
        }
        const prey = p.board.find(u => u.uid === action.targetUid && getUnitKind(u) === 'Prey' && !isInvasive(u));
        if (prey) prey.tempBraced += 1;
      }
      break;
    }

    case 'calving_glacier': {
      const both = state.initiative === pid;
      const runMode1 = both || action.mode === 1;
      const runMode2 = both || action.mode === 2;
      if (runMode1) {
        const unlockedCount = state.activeNiches.filter(n => !n.sealed).length;
        const niche = state.activeNiches.find(n => n.id === action.nicheId && !n.sealed);
        if (niche && unlockedCount >= 2 && !state.nicheSealedThisGen && isNicheEmpty(state, niche.id)) {
          niche.sealed = true;
          state.nicheSealedThisGen = true;
        }
        const prey = p.board.find(
          u =>
            u.uid === action.targetUid2 &&
            getUnitKind(u) === 'Prey' &&
            !isInvasive(u) &&
            canUnitCommit(state, u) &&
            !CARDS_V2[u.defId].keywords.includes('Ambush')
        );
        if (prey && state.activeNiches.some(n => !n.sealed)) {
          prey.tempDrift = true;
          prey.location = { kind: 'currents' };
          p.committedToCurrentsThisGen = true;
          triggerReefSanctuaryCommit(state, pid);
        }
      }
      if (runMode2) {
        const oppPrey =
          opp.board.find(u => u.uid === action.targetUid && getUnitKind(u) === 'Prey' && canBounceTarget(state, u, pid)) ??
          p.board.find(u => u.uid === action.targetUid && isInvasive(u));
        if (oppPrey) bounceUnitToHand(state, oppPrey);
        performScout(state, pid, 2);
      }
      break;
    }

    case 'whale_fall': {
      // v1.3 2E (QU): Sacrifice friendly Creature -> Scout 2, Draw 2, remaining ally Prey +2F Dusk, unconditional Interception!
      const sac = p.board.find(u => u.uid === action.targetUid && isCreature(u) && !isInvasive(u) && !u.isWanderingToken);
      if (sac) {
        killUnit(state, sac, 'sacrifice');
        performScout(state, pid, 2);
        drawCards(state, pid, 2);
        const allyPrey =
          p.board.find(u => u.uid === action.targetUid2 && getUnitKind(u) === 'Prey' && !isInvasive(u)) ??
          p.board.find(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind !== 'home') ??
          p.board.find(u => getUnitKind(u) === 'Prey' && !isInvasive(u));
        if (allyPrey) allyPrey.tempForage += 2;
        p.whalesFallInterceptionPending = true;
      }
      break;
    }

    case 'permafrost_entombment': {
      // DL-026 Dr. Katya Voronova Pack II Signature Event (2E [1F+1U]):
      // Mode 1: Stress target Exposed or Stressed opposing Creature (if it dies, draw 1);
      // Mode 2: Sacrifice a friendly Creature to draw 2.
      if (action.mode === 2) {
        const sac = p.board.find(u => u.uid === action.targetUid && isCreature(u) && !isInvasive(u) && !u.isWanderingToken);
        if (sac) {
          killUnit(state, sac, 'sacrifice');
          drawCards(state, pid, 2);
        }
      } else {
        const target =
          opp.board.find(
            u => u.uid === action.targetUid && isCreature(u) && !isInvasive(u) && (u.stressed || u.location.kind === 'niche' || u.location.kind === 'currents')
          ) ??
          opp.board
            .filter(u => isCreature(u) && !isInvasive(u) && (u.stressed || u.location.kind === 'niche' || u.location.kind === 'currents'))
            .sort((a, b) => ((b.stressed ? 25 : 0) + (CARDS_V2[b.defId].threat ?? CARDS_V2[b.defId].forage ?? 0)) - ((a.stressed ? 25 : 0) + (CARDS_V2[a.defId].threat ?? CARDS_V2[a.defId].forage ?? 0)))[0];
        if (target) {
          const res = stressCreature(state, target, false);
          if (res === 'killed') {
            drawCards(state, pid, 1);
          }
        }
      }
      break;
    }
  }
}

export function isNicheEmpty(state: GameState, nicheId: string): boolean {
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    if (state.players[pid].board.some(u => u.location.kind === 'niche' && u.location.nicheId === nicheId)) {
      return false;
    }
  }
  return true;
}

// ============================================================================
// DUSK 4-STEP RESOLUTION
// ============================================================================

export function getBaseBraced(u: BoardUnit): number {
  const kw = CARDS_V2[u.defId].keywords;
  if (kw.includes('Braced 3')) return 3;
  if (kw.includes('Braced 2')) return 2;
  if (kw.includes('Braced 1')) return 1;
  return 0;
}

export function computeNichePoolSplit(
  pool: number,
  f1: number,
  f2: number
): { winner: PlayerId | null; harvest: Record<PlayerId, number> } {
  const p1 = Math.max(0, f1);
  const p2 = Math.max(0, f2);
  if (p1 === 0 && p2 === 0) return { winner: null, harvest: { p1: 0, p2: 0 } };
  if (p1 === p2) {
    const each = Math.min(p1, Math.floor(pool / 2));
    return { winner: null, harvest: { p1: each, p2: each } };
  }
  const wPid: PlayerId = p1 > p2 ? 'p1' : 'p2';
  const lPid: PlayerId = otherPlayer(wPid);
  const fW = wPid === 'p1' ? p1 : p2;
  const fL = lPid === 'p1' ? p1 : p2;
  const harvest: Record<PlayerId, number> = { p1: 0, p2: 0 };

  let rem = pool;
  const sweep = Math.min(rem, fW - fL, fW);
  harvest[wPid] += sweep;
  rem -= sweep;

  while (rem > 0) {
    let progressed = false;
    if (harvest[wPid] < fW && rem > 0) {
      harvest[wPid]++;
      rem--;
      progressed = true;
    }
    if (harvest[lPid] < fL && rem > 0) {
      harvest[lPid]++;
      rem--;
      progressed = true;
    }
    if (!progressed) break;
  }
  return { winner: wPid, harvest };
}

export type DriftAssigner = (state: GameState, pid: PlayerId) => Record<string, string>;

export function resolveDusk(state: GameState, assignDrift: DriftAssigner): void {
  const unlockedNiches = state.activeNiches.filter(n => !n.sealed);

  // 0A. Simultaneous Drift Assignment
  if (unlockedNiches.length > 0) {
    const p1Map = assignDrift(state, 'p1');
    const p2Map = assignDrift(state, 'p2');
    for (const [pid, map] of [
      ['p1', p1Map],
      ['p2', p2Map],
    ] as [PlayerId, Record<string, string>][]) {
      const p = state.players[pid];
      for (const u of p.board) {
        if (u.location.kind === 'currents') {
          const nid = map[u.uid] ?? unlockedNiches[0].id;
          const valid = unlockedNiches.find(n => n.id === nid) ?? unlockedNiches[0];
          u.location = { kind: 'niche', nicheId: valid.id, namedSlot: null };
          u.droppedFromCurrentsThisGen = true;
        }
      }
    }
  } else {
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      for (const u of state.players[pid].board) {
        if (u.location.kind === 'currents') u.location = { kind: 'home' };
      }
    }
  }

  // 0B. Ambush Reveal & Reveal Triggers
  const shrikeArmed = new Set<string>();
  const anglerIntercept = new Set<string>();
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    const hollowBonus = state.firstPassedThisGen === pid && hasAdaptation(state, pid, 'hollow_permafrost');

    for (const u of p.board) {
      if (!u.hiddenAmbush) continue;
      u.hiddenAmbush = false;
      p.ambushRevealedThisMatch++;
      const def = CARDS_V2[u.defId];
      // Dr. Katya Voronova Base Passive (Rime Shroud): Ambush Creatures gain Braced 1 on the Dusk they are revealed
      if (biologistsActive(state) && p.biologistId === 'katya_voronova') {
        u.tempBraced += 1;
        state.telemetry.biologistBaseTriggers[pid]++;
      }
      // Dr. Layla Kouri Base Passive Upside (Nocturnal Blood, Epoch II+): Ambush Creatures get +1F/+1T if friendly Flora Stressed this Daylight
      if (biologistsActive(state) && p.biologistId === 'layla_kouri' && p.epoch >= 2 && p.friendlyFloraStressedThisGen) {
        if (def.kind === 'Prey') u.tempForage += 1;
        else u.tempThreat += 1;
        state.telemetry.biologistBaseTriggers[pid]++;
      }
      if (hollowBonus) {
        if (def.kind === 'Prey') u.tempForage += 1;
        else u.tempThreat += 1;
      }
      if (def.id === 'nocturne_shrike' && totalSharedDiscardCount(state) >= 3) {
        exileFromSharedDiscard(state, pid, 3);
        u.tempThreat += 1;
        shrikeArmed.add(u.uid);
      } else if (def.id === 'clouded_leopard' && u.location.kind === 'niche') {
        const nid = u.location.nicheId;
        const friendlyPreyHere = p.board.filter(
          b => getUnitKind(b) === 'Prey' && b.location.kind === 'niche' && b.location.nicheId === nid
        );
        if (friendlyPreyHere.length >= 2 && totalSharedDiscardCount(state) >= 2) {
          exileFromSharedDiscard(state, pid, 2);
          for (const fp of friendlyPreyHere) fp.tempForage += 1;
        }
      } else if (def.id === 'abyssal_anglerfish' && p.committedToCurrentsThisGen) {
        u.tempThreat += 1;
        anglerIntercept.add(u.uid);
      }
    }
  }

  // 0C. Pre-Dusk multi-Niche checks (Savanna Bull Elephant, Giant River Otter, Nadiya Base Passive)
  const nichesContestedWithPrey: Record<PlayerId, number> = { p1: 0, p2: 0 };
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    const preyNiches = new Set<string>();
    const allNiches = new Set<string>();
    for (const u of p.board) {
      if (u.location.kind === 'niche') {
        allNiches.add(u.location.nicheId);
        if (getUnitKind(u) === 'Prey') preyNiches.add(u.location.nicheId);
      }
    }
    p.nichesContestedThisGen = allNiches.size;
    nichesContestedWithPrey[pid] = preyNiches.size;

    // Dr. Nadiya Okafor Base Passive (Braided Channels): 1/Gen at Dusk if contested >=2 Niches with friendly Prey -> Scout 1
    if (preyNiches.size >= 2 && biologistsActive(state) && p.biologistId === 'nadiya_okafor' && !p.biologistBaseUsedThisGen) {
      p.biologistBaseUsedThisGen = true;
      performScout(state, pid, 1);
      state.telemetry.biologistBaseTriggers[pid]++;
    }

    if (preyNiches.size >= 2) {
      for (const u of p.board) {
        if (u.defId === 'savanna_bull_elephant' && u.location.kind === 'niche') {
          const nid = u.location.nicheId;
          for (const ally of p.board) {
            if (getUnitKind(ally) === 'Prey' && ally.location.kind === 'niche' && ally.location.nicheId === nid) {
              ally.tempForage += 1;
            }
          }
        }
        if (u.defId === 'giant_river_otter' && u.location.kind === 'niche') {
          u.tempThreat += 1;
        }
      }
    }
  }

  // Track Cordyceps Tendril 1/Gen per parasite uid
  const cordycepsTriggered = new Set<string>();
  const soloWinThisGen: Record<PlayerId, boolean> = { p1: false, p2: false };
  const driftWinThisGen: Record<PlayerId, boolean> = { p1: false, p2: false };

  // Resolve each unlocked Niche
  for (const niche of unlockedNiches) {
    const preds: Record<PlayerId, BoardUnit[]> = {
      p1: state.players.p1.board.filter(u => getUnitKind(u) === 'Predator' && u.location.kind === 'niche' && u.location.nicheId === niche.id),
      p2: state.players.p2.board.filter(u => getUnitKind(u) === 'Predator' && u.location.kind === 'niche' && u.location.nicheId === niche.id),
    };
    const preys: Record<PlayerId, BoardUnit[]> = {
      p1: state.players.p1.board.filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche' && u.location.nicheId === niche.id),
      p2: state.players.p2.board.filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche' && u.location.nicheId === niche.id),
    };

    const polarVortex = state.activeWeather?.defId === 'polar_vortex';
    const rimeSquall = state.activeWeather?.defId === 'rime_squall';
    const haboob = state.activeWeather?.defId === 'red_dust_haboob';
    const altaiFront = state.activeWeather?.defId === 'altai_monsoonal_front';

    // -------- STEP 1: PREDATOR CLASH --------
    const calcPredTotals = (pid: PlayerId): { clashTotal: number; breakthroughTotal: number } => {
      let clash = 0;
      let bt = 0;
      const list = preds[pid];
      const p = state.players[pid];
      for (const u of list) {
        const def = CARDS_V2[u.defId];
        let t = (def.threat ?? 0) + u.tempThreat + p.predatorGlobalTempThreat;
        if (niche.threatSlotClaimer === u.uid && !niche.threatSlotFrozen && !((polarVortex || rimeSquall) && !isWeathered(u))) {
          t += 1;
        }
        if ((def.id === 'orca_outrider' || def.id === 'arctic_wolf') && list.length >= 2) {
          t += 1;
        }
        if (def.id === 'polar_bear' && state.initiative === pid) {
          t += 1;
        }
        if (def.id === 'horned_sand_viper' && state.activeWeather !== null) {
          t += 1;
        }
        if (haboob) t += 1;

        bt += t;
        clash +=
          t +
          u.tempClashThreat +
          (def.id === 'ash_stride_secretarybird' && state.activeWeather === null ? 1 : 0) +
          (polarVortex && isWeathered(u) ? 1 : 0) +
          (altaiFront && state.activeWeather!.owner === pid && isWeathered(u) ? 1 : 0);
      }
      return { clashTotal: clash, breakthroughTotal: bt };
    };

    const t1 = calcPredTotals('p1');
    const t2 = calcPredTotals('p2');

    let attacker: PlayerId | null = null;
    let breakthrough = 0;
    const opposingStressedInNiche: Record<PlayerId, boolean> = { p1: false, p2: false };

    if (t1.clashTotal !== t2.clashTotal) {
      attacker = t1.clashTotal > t2.clashTotal ? 'p1' : 'p2';
      const defender = otherPlayer(attacker);
      const attTot = attacker === 'p1' ? t1 : t2;
      const defTot = defender === 'p1' ? t1 : t2;

      breakthrough = Math.max(0, attTot.breakthroughTotal - defTot.breakthroughTotal);

      // Step-1 Clash-Stress check
      if (preds[defender].length > 0) {
        const hasPolarBear = preds[attacker].some(u => u.defId === 'polar_bear');
        const hasClashStress =
          polarVortex ||
          hasPolarBear ||
          preds[attacker].some(u => {
            if (u.tempClashStress) return true;
            const id = u.defId;
            if (id === 'snow_leopard' || id === 'leopard_seal' || id === 'permafrost_cave_lion') {
              return true;
            }
            if (id === 'taiga_wolverine' && preds[attacker].length >= 2) return true;
            if (id === 'timberline_grizzly' && preys[attacker].length >= 2) return true;
            return false;
          });
        if (hasClashStress) {
          if (hasPolarBear) {
            // v1.3 Polar Bear: Clash-Stress ALL defeated opposing Predators in that Niche!
            for (const dp of [...preds[defender]]) {
              stressCreature(state, dp, true);
            }
          } else {
            const defPredsSorted = [...preds[defender]].sort((a, b) => {
              const sa = (a.stressed ? 20 : 0) + (CARDS_V2[a.defId].threat ?? 0);
              const sb = (b.stressed ? 20 : 0) + (CARDS_V2[b.defId].threat ?? 0);
              return sb - sa;
            });
            stressCreature(state, defPredsSorted[0], true);
          }
          opposingStressedInNiche[attacker] = true;
        }
      }
    }

    // -------- STEP 2: NON-STACKING WARD + AOE SCARE + HUNT BOUNTY --------
    const survivingForage: Record<PlayerId, Map<string, number>> = { p1: new Map(), p2: new Map() };

    // First compute base Forage for both sides
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      const p = state.players[pid];
      const list = preys[pid];
      const hasGaur = list.some(u => u.defId === 'forest_gaur');
      const gaurUid = list.find(u => u.defId === 'forest_gaur')?.uid;
      const hasHealthyShelteredPrey = p.board.some(
        b => getUnitKind(b) === 'Prey' && !isInvasive(b) && b.location.kind === 'home' && !b.stressed && !isUnitUnfed(state, b)
      );

      for (const u of list) {
        const def = CARDS_V2[u.defId];
        let f = (def.forage ?? 0) + u.tempForage;
        if (niche.forageSlotClaimer === u.uid && !niche.forageSlotFrozen && !((polarVortex || rimeSquall) && !isWeathered(u))) {
          f += 1;
        }
        if ((def.id === 'canopy_finch' || def.id === 'giant_capybara') && list.length >= 2) {
          f += 1;
        }
        if (def.id === 'bracken_tapir' && countHealthyFlora(state, pid) >= 4) {
          f += 1;
        }
        if (hasGaur && (list.filter(b => b.defId === 'forest_gaur').length >= 2 || u.uid !== gaurUid)) {
          f += 1;
        }
        if (def.id === 'leatherback_voyager' && list.length === 1) {
          f += 1;
        }
        if ((def.id === 'reef_manta' || def.id === 'harp_seal') && list.length === 1 && hasHealthyShelteredPrey) {
          f += 1;
        }
        if (def.id === 'alkali_avocet' && u.migratedThisGen) {
          f += 1;
        }
        if (def.id === 'tundra_caribou' && state.activeWeather !== null) {
          f += 1;
        }
        if (def.id === 'marrow_millipede' || def.id === 'dune_deathstalker') {
          const hasStressedHost =
            state.activeWeather?.defId === 'peat_fog' ||
            u.hostUids.some(hUid => {
              const h = p.board.find(b => b.uid === hUid);
              return h && (h.stressed || h.defId === 'rot_vein_shelf' || h.defId === 'nurse_log');
            });
          if (hasStressedHost) f += 1;
        }
        if (def.id === 'dusk_leech_moth' && state.activeWeather !== null) {
          f += 1;
        }
        if (state.activeWeather?.defId === 'pollen_bloom' && list.length >= 2) {
          f += 1;
        }
        if (state.activeWeather?.defId === 'high_tide' && list.length === 1) {
          f += 1;
        }
        if (altaiFront && state.activeWeather!.owner === pid && isWeathered(u)) {
          f += 1;
        }
        // Prof. Bramble Unlocked (Awaken the Mycorrhiza): Prey docked on Fodder get +1F in Niches with >=2 friendly Prey
        if (
          biologistsActive(state) &&
          p.biologistId === 'prof_bramble' &&
          p.biologistUnlocked &&
          list.length >= 2 &&
          u.hostUids.some(hUid => p.board.find(b => b.uid === hUid)?.isFodder)
        ) {
          f += 1;
        }
        // Dr. Henrik Solberg Base Passive Upside (Deep Dormancy): Solo Prey in a Niche gets +1F while controlling a Healthy Sheltered Prey
        if (
          biologistsActive(state) &&
          p.biologistId === 'henrik_solberg' &&
          list.length === 1 &&
          hasHealthyShelteredPrey
        ) {
          f += 1;
          state.telemetry.biologistBaseTriggers[pid]++;
        }
        // Dr. Layla Kouri Base Passive Downside (Nocturnal Blood): non-Ambush Prey have -1F (min 1F) until Eclipse Unbound
        if (
          biologistsActive(state) &&
          p.biologistId === 'layla_kouri' &&
          !p.biologistUnlocked &&
          !def.keywords.includes('Ambush')
        ) {
          f = Math.max(1, f - 1);
        }
        if (rimeSquall && state.activeWeather!.owner !== pid && def.keywords.includes('Swift')) {
          f = Math.max(1, f - 1);
        }
        if (state.activeWeather?.defId === 'new_moon' && !isWeathered(u) && !hasCanopyShelter(state, pid)) {
          f = Math.max(1, f - 1);
        }
        if (u.tempDoubleForage) {
          f = f * 2;
        }
        if (u.tempForageFloorOnePenalty && u.tempForageFloorOnePenalty > 0 && f > 0) {
          f = Math.max(1, f - u.tempForageFloorOnePenalty);
        }
        if (u.tempForageFloorZeroPenalty && u.tempForageFloorZeroPenalty > 0) {
          f = Math.max(0, f - u.tempForageFloorZeroPenalty);
        }
        survivingForage[pid].set(u.uid, Math.max(0, f));
      }
    }

    // Apply Breakthrough to defending side
    if (attacker && breakthrough > 0) {
      const defender = otherPlayer(attacker);
      const maxWard = preds[defender].reduce((mx, u) => Math.max(mx, CARDS_V2[u.defId].ward ?? 0), 0);
      const netBreakthrough = Math.max(0, breakthrough - maxWard);

      let overwhelmedCount = 0;
      const newlyOverwhelmedUids = new Set<string>();

      for (const u of [...preys[defender]]) {
        const baseF = survivingForage[defender].get(u.uid) ?? 0;
        let braced = getBaseBraced(u) + u.tempBraced;
        if (u.defId === 'boreal_moose' && preys[defender].length >= 2) {
          braced += 1;
        }
        const applied = Math.max(0, netBreakthrough - braced);
        const effF = Math.max(0, baseF - applied);
        survivingForage[defender].set(u.uid, effF);

        if (effF === 0 && applied > 0) {
          overwhelmedCount++;
          newlyOverwhelmedUids.add(u.uid);
          stressCreature(state, u, true);
          opposingStressedInNiche[attacker] = true;
        } else if (applied > 0 && effF > 0 && u.defId === 'woolly_mammoth') {
          drawCards(state, defender, 1);
        }
      }

      if (overwhelmedCount > 0) {
        state.players[defender].creatureDiedOrOverwhelmedThisGen = true;
        // Flat +1 Hunt Bounty
        state.players[attacker].biomass += 1;
        state.telemetry.biomassSources[attacker].huntBounty += 1;

        const cleanSweepAllDefPrey = preys[defender].every(u => (survivingForage[defender].get(u.uid) ?? 0) === 0);

        for (const pred of preds[attacker]) {
          const pid_att = attacker;
          const pAtt = state.players[pid_att];
          const pDef = state.players[defender];
          if (pred.defId === 'caracal_striker' && !pred.abilityUsedThisGen) {
            pred.abilityUsedThisGen = true;
            // v1.3 Caracal Striker: restores +1B flat on Overwhelm + Rummage!
            pAtt.biomass += 1;
            state.telemetry.biomassSources[pid_att].aboveCapEngine += 1;
            performRummage(state, pid_att);
          } else if (pred.defId === 'martial_eagle' && !pred.abilityUsedThisGen) {
            pred.abilityUsedThisGen = true;
            // v1.3 Martial Eagle: restores +2B flat on Overwhelm!
            pAtt.biomass += 2;
            state.telemetry.biomassSources[pid_att].aboveCapEngine += 2;
          } else if (pred.defId === 'polar_bear' && !pred.abilityUsedThisGen && cleanSweepAllDefPrey) {
            // v1.3 Polar Bear: clean-sweep Overwhelm all opposing Prey -> Draw 1 (1/Gen)!
            pred.abilityUsedThisGen = true;
            drawCards(state, pid_att, 1);
          } else if (pred.defId === 'orca_matriarch' && !pred.abilityUsedThisGen && preds[attacker].length >= 2) {
            pred.abilityUsedThisGen = true;
            drawCards(state, pid_att, 1);
          } else if (pred.defId === 'trapdoor_huntsman') {
            if (exileFromSharedDiscard(state, pid_att, 1)) drawCards(state, pid_att, 1);
          } else if (pred.defId === 'nocturne_shrike' && shrikeArmed.has(pred.uid)) {
            const stolen = Math.min(1, pDef.biomass);
            pDef.biomass -= stolen;
            pAtt.biomass += stolen;
            state.telemetry.biomassSources[pid_att].steal += stolen;
          } else if (pred.defId === 'wadi_monitor' && !pred.abilityUsedThisGen) {
            pred.abilityUsedThisGen = true;
            performScout(state, pid_att, 2);
            pAtt.wadiOverwhelmTriggered = true;
          } else if (pred.defId === 'horned_sand_viper' && !pred.abilityUsedThisGen) {
            const otherStressed = pDef.board.find(
              b => isCreature(b) && !isInvasive(b) && b.stressed && !newlyOverwhelmedUids.has(b.uid)
            );
            if (otherStressed && totalSharedDiscardCount(state) >= 3) {
              pred.abilityUsedThisGen = true;
              exileFromSharedDiscard(state, pid_att, 3);
              stressCreature(state, otherStressed, true);
            }
          }
        }
      }
    }

    // Steppe Lammergeier Stress-draw check
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      if (
        opposingStressedInNiche[pid] &&
        !state.players[pid].lammergeierDrewThisGen &&
        preds[pid].some(u => u.defId === 'steppe_lammergeier')
      ) {
        state.players[pid].lammergeierDrewThisGen = true;
        drawCards(state, pid, 1);
      }
    }

    // -------- STEP 3: CARRYING CAPACITY + MARGIN SWEEP + SHARED GRAZING --------
    let sumF1 = 0;
    let survCount1 = 0;
    for (const u of preys.p1) {
      if (!state.players.p1.board.some(b => b.uid === u.uid)) continue;
      const ef = survivingForage.p1.get(u.uid) ?? 0;
      sumF1 += ef;
      if (ef > 0) survCount1++;
    }
    let sumF2 = 0;
    let survCount2 = 0;
    for (const u of preys.p2) {
      if (!state.players.p2.board.some(b => b.uid === u.uid)) continue;
      const ef = survivingForage.p2.get(u.uid) ?? 0;
      sumF2 += ef;
      if (ef > 0) survCount2++;
    }

    const effectivePool = Math.max(
      1,
      niche.biomassPool + (state.activeWeather?.defId === 'spring_sunshower' ? 1 : 0) - (niche.poolReductionThisGen ?? 0)
    );
    const split = computeNichePoolSplit(effectivePool, sumF1, sumF2);
    const poolTake = { ...split.harvest };
    const interceptGain: Record<PlayerId, number> = { p1: 0, p2: 0 };

    // Dusk Pool Interception (redirects from rival's poolTake, 0 Above-Cap!)
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      const oppPid = otherPlayer(pid);
      // Dusk-Leech Moth: survives (>0F) on non-winning side
      if (split.winner === oppPid && poolTake[oppPid] >= 1) {
        for (const u of preys[pid]) {
          if (u.defId === 'dusk_leech_moth' && (survivingForage[pid].get(u.uid) ?? 0) > 0 && poolTake[oppPid] >= 1) {
            poolTake[oppPid]--;
            interceptGain[pid]++;
          }
        }
      }
      // Abyssal Anglerfish: revealed with Currents unit
      for (const pred of preds[pid]) {
        if (anglerIntercept.has(pred.uid) && poolTake[oppPid] >= 1) {
          poolTake[oppPid]--;
          interceptGain[pid]++;
        }
      }
      // Cordyceps Tendril (1/Gen, v1.3.1 DL-019): sitting on oppPid's board, if oppPid harvests >= 1 from a Niche
      if (split.harvest[oppPid] >= 1 && poolTake[oppPid] >= 1) {
        const tendril = state.players[oppPid].board.find(
          u => u.defId === 'cordyceps_tendril' && u.owner === pid && !cordycepsTriggered.has(u.uid)
        );
        if (tendril) {
          cordycepsTriggered.add(tendril.uid);
          poolTake[oppPid]--;
          interceptGain[pid]++;
        }
      }
      // Whale Fall (1/Gen): if opponent harvests >= 1
      if (state.players[pid].whalesFallInterceptionPending && poolTake[oppPid] >= 1) {
        state.players[pid].whalesFallInterceptionPending = false;
        poolTake[oppPid]--;
        interceptGain[pid]++;
      }
    }

    // Credit Pool & Interception Biomass
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      state.players[pid].biomass += poolTake[pid] + interceptGain[pid];
      state.telemetry.biomassSources[pid].pool += poolTake[pid];
      state.telemetry.biomassSources[pid].interception += interceptGain[pid];
    }

    // Niche Winner tracking & Utility Bounty
    if (split.winner) {
      const wPid = split.winner;
      const lPid = otherPlayer(wPid);
      state.players[wPid].nicheWinsThisGen++;
      const wSurvCount = wPid === 'p1' ? survCount1 : survCount2;
      const lSurvCount = lPid === 'p1' ? survCount1 : survCount2;
      if (wSurvCount === 1) soloWinThisGen[wPid] = true;
      if (
        preys[wPid].some(u => u.droppedFromCurrentsThisGen) ||
        preds[wPid].some(u => u.droppedFromCurrentsThisGen)
      ) {
        driftWinThisGen[wPid] = true;
      }
      if (lSurvCount === 0) state.players[wPid].glacialDominanceWonThisGen = true;

      // v1.3.2 DL-020: Mycorrhizal Bloom Mode 2 -> +1B if you win that Niche with >=2 surviving Prey!
      if (wSurvCount >= 2 && state.players[wPid].mycorrhizalBloomNicheIds.includes(niche.id)) {
        state.players[wPid].biomass += 1;
        state.telemetry.biomassSources[wPid].aboveCapEngine += 1;
      }

      const wp = state.players[wPid];
      const lp = state.players[otherPlayer(wPid)];
      switch (niche.bounty) {
        case 'bank_1c':
          wp.bankedDawnEnergy.C += 1;
          break;
        case 'cleanse_1': {
          const ct = findBestCleanseTarget(state, wPid);
          if (ct) cleanseUnit(state, ct);
          break;
        }
        case 'draw_1':
          drawCards(state, wPid, 1);
          break;
        case 'scout_1':
          performScout(state, wPid, 1);
          break;
        case 'rummage_1':
          performRummage(state, wPid);
          break;
        case 'momentum_boon_g3':
          wp.pendingMomentumBoonNextGen = true;
          break;
        case 'rummage_1_impulse_g3':
          performRummage(state, wPid);
          wp.pendingGen3Impulse = true;
          break;
        case 'scout_1_bank_1c':
          performScout(state, wPid, 1);
          wp.bankedDawnEnergy.C += 1;
          break;
        case 'cleanse_1_or_scout_1': {
          const ct = findBestCleanseTarget(state, wPid);
          if (ct) cleanseUnit(state, ct);
          else performScout(state, wPid, 1);
          break;
        }
        case 'cleanse_1_scout_1': {
          const ct = findBestCleanseTarget(state, wPid);
          if (ct) cleanseUnit(state, ct);
          performScout(state, wPid, 1);
          break;
        }
        case 'gain_fodder':
          wp.board.push(makeTokenFlora(wPid, 'mossy_fern_glade', { isFodder: true }));
          break;
        case 'wandering_pred_2t':
          wp.pendingWanderingPredators.push(2);
          break;
        case 'wandering_pred_3t':
          wp.pendingWanderingPredators.push(3);
          break;
        case 'seize_initiative_draw_1':
          state.initiativeSeizedBy = wPid;
          drawCards(state, wPid, 1);
          break;
        case 'fodder_or_peat': {
          const hasBlockedCreature = wp.hand.some(cid => {
            const d = CARDS_V2[cid];
            return d && (d.kind === 'Prey' || d.kind === 'Predator') && !d.keywords.includes('Invasive') && findHostAssignment(state, wPid, d) === null;
          });
          if (hasBlockedCreature || wp.board.filter(u => isFlora(u) && !u.isPeat).length < 3) {
            wp.board.push(makeTokenFlora(wPid, 'mossy_fern_glade', { isFodder: true }));
          } else {
            wp.board.push(makeTokenFlora(wPid, 'mossy_fern_glade', { isPeat: true, exerted: true }));
          }
          break;
        }
        case 'reclaim_discard': {
          const candidates = wp.discardPile
            .map((cid, idx) => ({ cid, idx, def: CARDS_V2[cid] }))
            .filter(x => x.def && !x.def.keywords.includes('Invasive'));
          if (candidates.length > 0 && wp.hand.length < MAX_HAND_LIMIT) {
            candidates.sort((a, b) => {
              const s = (d: CardDef) => d.pack * 10 + (d.kind === 'Predator' ? 6 : d.kind === 'Prey' ? 4 : d.kind === 'Flora' ? 1 : 5);
              return s(b.def) - s(a.def);
            });
            const [reclaimed] = wp.discardPile.splice(candidates[0].idx, 1);
            wp.hand.push(reclaimed);
          } else {
            performScout(state, wPid, 2);
            drawCards(state, wPid, 1);
          }
          break;
        }
        case 'scout_2_draw_1_trailing_cleanse': {
          performScout(state, wPid, 2);
          drawCards(state, wPid, 1);
          if (wp.biomass < lp.biomass) {
            const ct = findBestCleanseTarget(state, wPid);
            if (ct) cleanseUnit(state, ct);
          }
          break;
        }
        case 'bank_2c_flush': {
          wp.bankedDawnEnergy.C += 2;
          if (state.forecastWeather && state.forecastWeather.owner !== wPid) {
            state.players[state.forecastWeather.owner].discardPile.push(state.forecastWeather.defId);
            state.forecastWeather = null;
            state.telemetry.flushCount++;
          }
          break;
        }
      }
    }

    // -------- STEP 4 (PER-NICHE): GORGE, SCAVENGE & SCORCHED CHARGE --------
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      const p = state.players[pid];
      const list = preys[pid];
      for (const u of list) {
        if (!p.board.some(b => b.uid === u.uid)) continue;
        const ef = survivingForage[pid].get(u.uid) ?? 0;
        if (ef <= 0) continue;
        const def = CARDS_V2[u.defId];

        // Gorge & Scorched Charge (winning side only)
        if (split.winner === pid) {
          let g = 0;
          if (def.keywords.includes('Gorge 3')) g = 3;
          else if (def.keywords.includes('Gorge 2')) g = 2;
          else if (def.keywords.includes('Gorge 1')) g = 1;
          else if (def.id === 'leatherback_voyager' && list.length === 1) g = 1;
          else if (def.id === 'alkali_avocet' && u.migratedThisGen) g = 1;
          else if (def.id === 'pallid_fennec' && p.friendlyFloraStressedThisGen) g = 1;
          if (g > 0) {
            p.biomass += g;
            p.gorgeBiomassThisGen += g;
            state.telemetry.biomassSources[pid].gorge += g;
          }
          if (p.scorchedChargeUids.includes(u.uid)) {
            // v1.3.2 DL-020: +1B on Niche win (free Impulse draw removed!)
            p.biomass += 1;
            state.telemetry.biomassSources[pid].aboveCapEngine += 1;
          }
        } else {
          // Scavenge (Losses & Ties)
          if (def.keywords.includes('Scavenge')) {
            p.biomass += 1;
            state.telemetry.biomassSources[pid].scavenge += 1;
          }
        }
      }
    }
  }

  // -------- STEP 4 (GLOBAL END-OF-DUSK TRIGGERS) --------
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    const opp = state.players[otherPlayer(pid)];

    // Non-Stacking Glacial Dominance (highest bonus only, 1/Gen)
    if (p.glacialDominanceWonThisGen) {
      let gd = 0;
      if (hasAdaptation(state, pid, 'permafrost_reign')) gd = 2; // DL-025: +3B -> +2B!
      else if (state.activeWeather?.defId === 'whiteout_blizzard') gd = 1;
      if (gd > 0) {
        p.biomass += gd;
        state.telemetry.biomassSources[pid].aboveCapEngine += gd;
      }
    }

    // Understory Canopy (allHealthyAndFed) & Primeval Climax (v1.3.2 DL-020: >=4 Healthy Flora + >=2 Niches -> +2B [1 win] / +3B [>=2 wins]!)
    const allHealthyAndFed = !p.board.some(u => !isInvasive(u) && (u.stressed || isUnitUnfed(state, u)));
    if (p.nichesContestedThisGen >= 2 && allHealthyAndFed && hasAdaptation(state, pid, 'understory_canopy')) {
      drawCards(state, pid, 1);
    }
    if (
      p.nichesContestedThisGen >= 2 &&
      p.nicheWinsThisGen >= 1 &&
      countHealthyFlora(state, pid) >= 4 &&
      hasAdaptation(state, pid, 'primeval_climax')
    ) {
      const bonus = p.nicheWinsThisGen >= 2 ? 3 : 2;
      p.biomass += bonus;
      state.telemetry.biomassSources[pid].aboveCapEngine += bonus;
    }

    // Pelagic Mastery (v1.3.1 DL-019: Healthy Sheltered Prey + solo win -> +1B!)
    if (
      hasAdaptation(state, pid, 'pelagic_mastery') &&
      soloWinThisGen[pid] &&
      p.board.some(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'home' && !u.stressed && !isUnitUnfed(state, u))
    ) {
      p.biomass += 1;
      state.telemetry.biomassSources[pid].aboveCapEngine += 1;
    }

    // DL-025 Reef Sanctuary: End of Dusk if you won a Niche with a Creature that dropped from Currents -> draw 1! (dropped Sheltered-Prey double-gate)
    if (hasAdaptation(state, pid, 'reef_sanctuary') && driftWinThisGen[pid]) {
      drawCards(state, pid, 1);
    }

    // v1.4 DL-022 Peat Fog: End of Dusk (1/Gen) if a friendly Creature died or was Overwhelmed this Gen -> draw 1!
    if (state.activeWeather?.defId === 'peat_fog' && p.creatureDiedOrOverwhelmedThisGen) {
      drawCards(state, pid, 1);
    }

    // Winter Reserve (Pass-First + >=1 Sheltered Creature)
    if (
      hasAdaptation(state, pid, 'winter_reserve') &&
      state.firstPassedThisGen === pid &&
      p.board.some(u => isCreature(u) && !isInvasive(u) && u.location.kind === 'home')
    ) {
      drawCards(state, pid, 1);
    }

    // Boreal Spruce (Gen 2+, Pass-First, un-Exerted)
    if (state.generation >= 2 && state.firstPassedThisGen === pid) {
      for (const u of p.board) {
        if (u.defId === 'boreal_spruce' && !u.stressed && !u.exerted) {
          p.bankedDawnEnergy.C += 1;
        }
      }
    }

    // Hollow Permafrost (Pass-First + opposing Stressed Creature -> exile 1 to draw 1)
    if (
      hasAdaptation(state, pid, 'hollow_permafrost') &&
      state.firstPassedThisGen === pid &&
      opp.board.some(u => isCreature(u) && !isInvasive(u) && u.stressed)
    ) {
      if (exileFromSharedDiscard(state, pid, 1)) {
        drawCards(state, pid, 1);
      }
    }

    // Wadi Monitor End-of-Dusk optional Recall of Stressed unanchored friendly Prey -> draw 1
    if (p.wadiOverwhelmTriggered) {
      const stressedPrey = p.board.find(
        u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.stressed && !isAnchored(state, u)
      );
      if (stressedPrey && bounceUnitToHand(state, stressedPrey)) {
        drawCards(state, pid, 1);
      }
    }

    // Red-Dust Haboob: Stress each Sheltered, already-Stressed, non-Weathered Creature (killing it)
    if (state.activeWeather?.defId === 'red_dust_haboob' && !hasCanopyShelter(state, pid)) {
      const doomed = p.board.filter(
        u => isCreature(u) && !isInvasive(u) && u.location.kind === 'home' && u.stressed && !isWeathered(u)
      );
      for (const d of doomed) {
        killUnit(state, d, 'haboob', true);
      }
    }
  }

  // Record Predator Rest-&-Feed eligibility BEFORE moving units back Home
  const predRecoveredSet = new Set<string>();
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    for (const u of p.board) {
      if (getUnitKind(u) === 'Predator' && u.stressed) {
        const hasShelteredHost = u.hostUids.some(hUid => {
          const h = p.board.find(b => b.uid === hUid);
          return h && h.location.kind === 'home' && !h.stressed;
        });
        if (hasShelteredHost || u.nursedByWrasse) {
          predRecoveredSet.add(u.uid);
        }
      }
    }
  }

  // DL-024: Death-Cap Hopper self-Stresses at End of Dusk if it entered play via Ambush this Gen!
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const hoppers = state.players[pid].board.filter(u => u.defId === 'death_cap_hopper' && u.enteredViaAmbushThisGen);
    for (const h of hoppers) {
      stressCreature(state, h, true);
    }
  }

  // Return all Creatures Home & check victory
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    for (const u of state.players[pid].board) {
      u.location = { kind: 'home' };
      u.hiddenAmbush = false;
      u.enteredViaAmbushThisGen = false;
      u.tempForage = 0;
      u.tempDoubleForage = false;
      u.tempForageFloorOnePenalty = 0;
      u.tempForageFloorZeroPenalty = 0;
      u.tempThreat = 0;
      u.tempClashThreat = 0;
      u.tempBraced = 0;
      u.tempDrift = false;
      u.tempNomadic = false;
      u.tempClashStress = false;
      u.tempPack = false;
      u.droppedFromCurrentsThisGen = false;
      u.nursedByWrasse = false;
    }
  }

  // Check Victory (>= 26 Biomass)
  const b1 = state.players.p1.biomass;
  const b2 = state.players.p2.biomass;
  if (b1 >= state.biomassGoal || b2 >= state.biomassGoal) {
    if (b1 > b2) state.winner = 'p1';
    else if (b2 > b1) state.winner = 'p2';
    else if (state.players.p1.nicheWinsThisGen > state.players.p2.nicheWinsThisGen) state.winner = 'p1';
    else if (state.players.p2.nicheWinsThisGen > state.players.p1.nicheWinsThisGen) state.winner = 'p2';
    else state.winner = 'draw';
    return;
  }

  if (state.generation >= MAX_GENERATIONS) {
    if (b1 > b2) state.winner = 'p1';
    else if (b2 > b1) state.winner = 'p2';
    else state.winner = 'draw';
    return;
  }

  // Advance to next Dawn
  advanceToNextDawn(state, predRecoveredSet);
}

// ============================================================================
// DAWN RECOVERY, WEATHER CYCLE & EPOCH EVOLUTION
// ============================================================================

function advanceToNextDawn(state: GameState, predRecoveredSet: Set<string>): void {
  state.generation++;
  state.nicheSealedThisGen = false;

  // Initiative goes to Wind-Scoured Ridge winner if seized, else whoever Hard Passed first (fallback: flip)
  if (state.initiativeSeizedBy) {
    state.initiative = state.initiativeSeizedBy;
    state.initiativeSeizedBy = null;
  } else if (state.firstPassedThisGen) {
    state.initiative = state.firstPassedThisGen;
  } else {
    state.initiative = otherPlayer(state.initiative);
  }
  state.activePlayer = state.initiative;
  state.firstPassedThisGen = null;

  // Dawn Weather Cycle
  if (state.activeWeather) {
    if (state.activeWeather.activeAtDawn) {
      if (state.activeWeather.lingeredTonight) {
        state.activeWeather.lingeredTonight = false;
      } else {
        state.players[state.activeWeather.owner].discardPile.push(state.activeWeather.defId);
        state.activeWeather = null;
      }
    } else {
      state.activeWeather.activeAtDawn = true;
    }
  }
  if (state.activeWeather === null && state.forecastWeather !== null) {
    state.activeWeather = {
      defId: state.forecastWeather.defId,
      owner: state.forecastWeather.owner,
      activeAtDawn: true,
      lingering: state.forecastWeather.defId === 'spring_sunshower',
      lingeredTonight: false,
    };
    state.forecastWeather = null;
  }

  // Adaptation reset
  for (const ad of state.adaptations) ad.usedThisGen = false;

  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    p.passed = false;
    p.plantsPlayedThisGen = 0;
    p.preyPlayedThisGen = 0;
    p.floraExertedCountThisGen = 0;
    p.nonWeatheredCommitsThisGen = 0;
    p.gorgeBiomassThisGen = 0;
    p.committedToCurrentsThisGen = false;
    p.nicheWinsThisGen = 0;
    p.nichesContestedThisGen = 0;
    p.glacialDominanceWonThisGen = false;
    p.whalesFallInterceptionPending = false;
    p.friendlyFloraStressedThisGen = false;
    p.creatureDiedOrOverwhelmedThisGen = false;
    p.scorchedChargeUids = [];
    p.mycorrhizalBloomNicheIds = [];
    p.swiftReplayCardId = null;
    p.predatorGlobalTempThreat = 0;
    p.wadiOverwhelmTriggered = false;
    p.lammergeierDrewThisGen = false;
    p.altaiTriggeredThisGen = false;
    p.wildebeestTriggeredThisGen = false;
    p.mooseUsedThisGen = false;
    p.biologistBaseUsedThisGen = false;
    p.biologistUnlockUsedThisGen = false;
    p.ambushPlayedThisGen = 0;

    // Unspent impulse card stays exiled
    if (p.impulseCardId) {
      p.exilePile.push(p.impulseCardId);
      p.impulseCardId = null;
    }

    // Floating energy resets; banked Dawn energy arrives!
    p.floatingEnergy = { ...p.bankedDawnEnergy };
    p.bankedDawnEnergy = makeEmptyEnergy();

    // DL-023: Previous Generation's ephemeral Wandering Predator tokens vanish cleanly at End of Census (no Perish/Discard!)
    p.board = p.board.filter(u => !u.isWanderingToken);

    // DL-023: Spawn queued Wandering Predator tokens (Ready at Home, 0 Sockets, 1 Gen)
    if (p.pendingWanderingPredators.length > 0) {
      for (const threat of p.pendingWanderingPredators) {
        p.board.push({
          uid: nextUid('wp'),
          defId: threat === 3 ? 'wandering_predator_3t' : 'wandering_predator_2t',
          owner: pid,
          boardOwner: pid,
          hostUids: [],
          stressed: false,
          duskStressedSkipNextDawn: false,
          exerted: false,
          parched: false,
          frozenThisGen: false,
          acclimating: false,
          hiddenAmbush: false,
          tempForage: 0,
          tempThreat: 0,
          tempClashThreat: 0,
          tempBraced: 0,
          tempDrift: false,
          tempNomadic: false,
          tempClashStress: false,
          migratedThisGen: false,
          abilityUsedThisGen: false,
          isWanderingToken: true,
          location: { kind: 'home' },
        });
      }
      p.pendingWanderingPredators = [];
    }

    // Board recovery
    for (const u of p.board) {
      u.exerted = false;
      u.parched = false;
      u.frozenThisGen = false;
      u.migratedThisGen = false;
      u.abilityUsedThisGen = false;

      if (u.acclimating) {
        u.acclimating = false;
        if (getUnitKind(u) === 'Predator' && state.telemetry.firstPredatorActiveGen[pid] === null) {
          state.telemetry.firstPredatorActiveGen[pid] = state.generation;
        }
      }

      if (isFlora(u)) {
        u.stressed = false;
      } else if (getUnitKind(u) === 'Prey') {
        if (u.stressed) {
          if (u.duskStressedSkipNextDawn) {
            u.duskStressedSkipNextDawn = false;
          } else {
            u.stressed = false;
          }
        }
      } else if (getUnitKind(u) === 'Predator') {
        if (u.stressed && predRecoveredSet.has(u.uid)) {
          u.stressed = false;
          u.duskStressedSkipNextDawn = false;
        } else if (u.duskStressedSkipNextDawn) {
          u.duskStressedSkipNextDawn = false;
        }
      }
    }

    tryAutoRetetherPredators(state, pid);

    // Epoch Evolution (Gen 3 -> Epoch II, Gen 6 -> Epoch III)
    // Inject into Draw Pile only + 1 guaranteed new-Pack card (or Biologist Signature Card!) + Free Evolution Rummage
    let evolvedPack: string[] | null = null;
    if (state.generation === 3 && p.epoch === 1) {
      p.epoch = 2;
      evolvedPack = [...p.pack2];
      p.pack2 = [];
    } else if (state.generation === 6 && p.epoch === 2) {
      p.epoch = 3;
      evolvedPack = [...p.pack3];
      p.pack3 = [];
    }

    // v1.5 DL-023 Dawn Draw: 1 in Epoch I (Gen 2), 2 in Epoch II-III (Gen 3+) — overridable via experimentConfig
    const [e1Draw, e2Draw] = state.experimentConfig?.dawnDraw ?? [1, 2];
    const baseDawnDraw = p.epoch === 1 ? e1Draw : e2Draw;
    if (evolvedPack && evolvedPack.length > 0) {
      shuffleInPlace(state, evolvedPack);
      const bio = BIOLOGISTS_V2[p.biologistId as BiologistId];
      let guaranteed: string;
      if (signatureCardsActive(state) && bio && bio.signaturePack === p.epoch) {
        // Biologist Guaranteed Evolution Draw replaces random guaranteed Pack card (exact same hand/draw count!)
        guaranteed = bio.signatureCardId;
        state.telemetry.signatureCardDrawnGen[pid] = state.generation;
      } else {
        guaranteed = evolvedPack.pop()!;
      }
      p.drawPile.push(...evolvedPack);
      shuffleInPlace(state, p.drawPile);
      if (p.hand.length < MAX_HAND_LIMIT) {
        p.hand.push(guaranteed);
      } else {
        p.discardPile.push(guaranteed);
      }
      drawCards(state, pid, Math.max(0, baseDawnDraw - 1) + p.pendingBonusDawnDraw);
      p.pendingBonusDawnDraw = 0;
      // Execute Free Evolution Rummage cleanly
      performRummage(state, pid);
    } else {
      drawCards(state, pid, baseDawnDraw + p.pendingBonusDawnDraw);
      p.pendingBonusDawnDraw = 0;
    }

    // DL-024: Activate Gen 2 Momentum rewards for this Generation ONLY (expire at Census!)
    p.momentumBoonAvailableThisGen = p.pendingMomentumBoonNextGen;
    p.pendingMomentumBoonNextGen = false;
    if (p.pendingGen3Impulse) {
      p.pendingGen3Impulse = false;
      if (p.drawPile.length === 0 && p.discardPile.length > 0) {
        p.drawPile = shuffleInPlace(state, [...p.discardPile]);
        p.discardPile = [];
      }
      if (p.drawPile.length > 0 && p.impulseCardId === null) {
        p.impulseCardId = p.drawPile.pop()!;
      }
    }
  }

  state.activeNiches = buildNichesForGen(state, state.generation);
}

// ============================================================================
// FULL GAME LOOP
// ============================================================================

export function runFullGame(
  deckA: BiomeDeckDef,
  deckB: BiomeDeckDef,
  seed: number,
  chooseAction: (state: GameState, pid: PlayerId) => SimAction,
  assignDrift: DriftAssigner,
  experimentConfig?: GameState['experimentConfig']
): GameState {
  const state = createSimGame(deckA, deckB, seed, experimentConfig);
  let safetyCounter = 0;

  while (state.winner === null && safetyCounter < 4000) {
    safetyCounter++;
    const p1 = state.players.p1;
    const p2 = state.players.p2;

    if (p1.passed && p2.passed) {
      resolveDusk(state, assignDrift);
      continue;
    }

    let pid = state.activePlayer;
    if (state.players[pid].passed) {
      pid = otherPlayer(pid);
      state.activePlayer = pid;
    }

    const action = chooseAction(state, pid);
    const ok = applyAction(state, pid, action);
    if (!ok) {
      // Fallback: hard pass if AI proposed an illegal action
      applyAction(state, pid, { type: 'pass' });
    }

    // Alternate active player unless opponent already passed
    const nextPid = otherPlayer(pid);
    state.activePlayer = state.players[nextPid].passed ? pid : nextPid;
  }

  if (state.winner === null) {
    const b1 = state.players.p1.biomass;
    const b2 = state.players.p2.biomass;
    state.winner = b1 > b2 ? 'p1' : b2 > b1 ? 'p2' : 'draw';
  }
  return state;
}
