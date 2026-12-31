import { BIOLOGISTS, CARDS, NICHES, STARTER_DECKS } from './cards';
import type {
  ActionEvent,
  ActiveWeather,
  Aspect,
  BiologistDef,
  BoardOrganism,
  CardDefinition,
  DuskBiomassGain,
  DuskDawnEvent,
  DuskNicheReport,
  DuskNicheUnitSummary,
  DuskReport,
  DuskRevealEvent,
  ExplicitManaPayment,
  GameAction,
  GameHistoryEntry,
  GameState,
  NicheCombatStep,
  NicheDef,
  NicheEvaluation,
  NicheSlotDef,
  PlayerDawnSummary,
  PlayerId,
  PlayerState,
} from './types';

export const DEFAULT_BIOMASS_GOAL = 24;
export const STARTING_HAND_SIZE = 7;
export const DAWN_DRAW_COUNT = 1;
export const MAX_HAND_LIMIT = 9;

// Per-action log collector so actionHistory captures 100% of log lines even after state.log's 90-line cap
let activeActionLogSink: string[] | null = null;

// Seeded PRNG (mulberry32)
function nextRand(state: GameState): number {
  state.seed = (state.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(state.seed ^ (state.seed >>> 15), 1 | state.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffleInPlace<T>(arr: T[], state: GameState): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand(state) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

let uidCounter = 1;
function makeUid(prefix: string, state: GameState): string {
  uidCounter += 1;
  return `${prefix}-${state.generation}-${uidCounter}-${Math.floor(nextRand(state) * 100000)}`;
}

export function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

export function otherPlayer(p: PlayerId): PlayerId {
  return p === 'p1' ? 'p2' : 'p1';
}

export function cardDef(defId: string): CardDefinition {
  const def = CARDS[defId];
  if (!def) throw new Error(`Unknown card definition: ${defId}`);
  return def;
}

/** v0.13: Epoch I draws 1/Gen; Epoch II–III draw 2/Gen to prevent mid-game top-decking while keeping Gen 1–2 tight. */
export function getHandRefillTarget(epoch: 1 | 2 | 3): number {
  return epoch === 1 ? DAWN_DRAW_COUNT : 2;
}

export function isFodderUnit(unit: BoardOrganism): boolean {
  return unit.pitchKind === 'fodder' || unit.defId === 'fodder_patch';
}

export function isPeatUnit(unit: BoardOrganism): boolean {
  return Boolean(unit.isWasteland && !isFodderUnit(unit));
}

export function addLog(state: GameState, text: string): void {
  if (activeActionLogSink) activeActionLogSink.push(text);
  state.log.push({ gen: state.generation, phase: state.phase, text });
  if (state.log.length > 90) {
    state.log = state.log.slice(-90);
  }
}

function recordActionEvent(state: GameState, event: Omit<ActionEvent, 'seq' | 'gen'>): void {
  const nextSeq = (state.actionSeq ?? 0) + 1;
  state.actionSeq = nextSeq;
  state.lastActionEvent = {
    seq: nextSeq,
    gen: state.generation,
    ...event,
  };
}

export function emptyBonusMana(): Record<Aspect | 'C', number> {
  return { V: 0, A: 0, Q: 0, F: 0, U: 0, C: 0 };
}

function drawCards(state: GameState, player: PlayerState, count: number): number {
  let drawn = 0;
  let reshuffled = false;
  for (let i = 0; i < count; i++) {
    if (player.hand.length >= MAX_HAND_LIMIT) break;
    if (player.drawPile.length === 0) {
      if (player.discardPile.length === 0) break;
      player.drawPile = shuffleInPlace([...player.discardPile], state);
      player.discardPile = [];
      reshuffled = true;
    }
    const card = player.drawPile.pop();
    if (card) {
      player.hand.push(card);
      drawn += 1;
    }
  }
  if (reshuffled) {
    player.lastReshuffleSeq = (player.lastReshuffleSeq ?? 0) + 1;
  }
  if (drawn > 0) {
    player.lastDrawSeq = (player.lastDrawSeq ?? 0) + 1;
    player.lastDrawCount = drawn;
  }
  return drawn;
}

/** v0.13: Guarantees >=2 Plants in every opening 5-card hand to prevent Turn 1–2 Plant screw. */
function ensureOpeningPlant(state: GameState, player: PlayerState): void {
  const minOpeningPlants = 2;
  let plantCount = player.hand.filter(id => cardDef(id).kind === 'Plant').length;
  let swapped = false;
  while (plantCount < minOpeningPlants) {
    const plantIdx = player.drawPile.findIndex(id => cardDef(id).kind === 'Plant');
    const nonPlantHandIdx = player.hand.findIndex(id => cardDef(id).kind !== 'Plant');
    if (plantIdx === -1 || nonPlantHandIdx === -1) break;
    const [plant] = player.drawPile.splice(plantIdx, 1);
    const [swappedOut] = player.hand.splice(nonPlantHandIdx, 1);
    player.hand.push(plant);
    player.drawPile.push(swappedOut);
    plantCount += 1;
    swapped = true;
  }
  if (swapped) shuffleInPlace(player.drawPile, state);
}

export interface CreateGameOptions {
  p1Name: string;
  p2Name: string;
  p1Biologist: BiologistDef['id'];
  p2Biologist: BiologistDef['id'];
  seed?: number;
  biomassGoal?: number;
}

export function createGame(opts: CreateGameOptions): GameState {
  const seed = opts.seed ?? Math.floor(Date.now() % 1_000_000);
  const d1 = STARTER_DECKS[opts.p1Biologist];
  const d2 = STARTER_DECKS[opts.p2Biologist];

  const makePlayer = (id: PlayerId, name: string, biologistId: BiologistDef['id'], deck: typeof d1): PlayerState => ({
    id,
    name,
    biologistId,
    biomass: 0,
    epoch: 1,
    pack2: [...deck.pack2],
    pack3: [...deck.pack3],
    drawPile: [...deck.pack1],
    hand: [],
    discardPile: [],
    board: [],
    plantsPlayedThisGen: 0,
    maxPlantsThisGen: 1,
    pendingBonusDawnDraw: 0,
    pendingBonusDawnMana: 0,
    pendingEvolutionRummage: false,
    bonusMana: emptyBonusMana(),
    passed: false,
    epochAbilityUsedThisGen: false,
    firstPredatorContestedThisGen: false,
    lastReshuffleSeq: 0,
    lastDrawSeq: 0,
    lastDrawCount: 0,
  });

  const state: GameState = {
    version: 4,
    seed,
    generation: 1,
    phase: 'daylight',
    biomassGoal: opts.biomassGoal ?? DEFAULT_BIOMASS_GOAL,
    initiative: 'p1',
    activePlayer: 'p1',
    firstPassedThisGen: null,
    players: {
      p1: makePlayer('p1', opts.p1Name, opts.p1Biologist, d1),
      p2: makePlayer('p2', opts.p2Name, opts.p2Biologist, d2),
    },
    nicheDecks: {
      // Fixed Epoch 1 ramp: Gen 2 = Sunlit Clearing (Rush Skirmish), Gen 3 = Tidal Pool!
      epoch1: ['sunlit_clearing', 'tidal_pool'],
      epoch2: ['blooming_oasis', 'frozen_pass'],
      epoch3: ['great_stampede', 'sunken_reef'],
    },
    activeNiches: [],
    activeWeather: [],
    forecastWeather: null,
    activeAdaptations: [],
    constructedNiches: [],
    lockedNiches: [],
    lockedSlots: [],
    winner: null,
    winReason: null,
    log: [],
    actionHistory: [],
  };

  shuffleInPlace(state.players.p1.drawPile, state);
  shuffleInPlace(state.players.p2.drawPile, state);
  shuffleInPlace(state.nicheDecks.epoch2, state);
  shuffleInPlace(state.nicheDecks.epoch3, state);

  drawCards(state, state.players.p1, STARTING_HAND_SIZE);
  drawCards(state, state.players.p2, STARTING_HAND_SIZE);
  ensureOpeningPlant(state, state.players.p1);
  ensureOpeningPlant(state, state.players.p2);

  addLog(state, `Generation 1 begins! Cultivate Flora or pitch a card face-down as Peat (+1E) or Fodder (1◇ Socket). Gen 2 opens a Rush Niche.`);
  return state;
}

// ===== v0.14 ASPECT PIE PHASE 1 HELPERS (BRACED X, WEATHERED, 2-GEN WEATHER + FORECAST, UNANCHORED BOUNCE) =====

export function getBracedValue(unit: BoardOrganism): number {
  const def = cardDef(unit.defId);
  let base = 0;
  if (def.keywords.includes('Braced 3')) base = 3;
  else if (def.keywords.includes('Braced 2')) base = 2;
  else if (def.keywords.includes('Braced 1')) base = 1;
  return base + (unit.tempBraced ?? 0);
}

export function isWeatheredDef(def: CardDefinition): boolean {
  return def.keywords.includes('Weathered');
}

export function hasDockedDependents(state: GameState, owner: PlayerId, uid: string): boolean {
  return state.players[owner].board.some(u => !u.parasiteFor && u.hostUids.includes(uid));
}

/** Universal Guardrail: Bounce (hostile OR friendly) only targets unanchored organisms with 0 docked dependents. */
export function canBounceUnit(state: GameState, owner: PlayerId, uid: string): boolean {
  const unit = state.players[owner].board.find(u => u.uid === uid);
  if (!unit || unit.isWasteland || unit.parasiteFor) return false;
  return !hasDockedDependents(state, owner, uid);
}

/** Weather Rule: Active Weather fades after Dusk if it was active at Dawn, or if a Forecast is waiting (unless it Lingered tonight). Lingering Weather always fades after its next Dusk. */
export function willWeatherFadeTonight(state: GameState): boolean {
  const active = state.activeWeather[0];
  if (!active) return false;
  if (active.lingeredTonight) return false;
  if (active.lingering) return true;
  return active.activeAtDawn || Boolean(state.forecastWeather);
}

/** True if the active Weather is fading tonight and has not already become Lingering. */
export function canLingerWeather(state: GameState): boolean {
  const active = state.activeWeather[0];
  if (!active) return false;
  if (active.lingering || active.lingeredTonight) return false;
  return willWeatherFadeTonight(state);
}

/** Frigid Linger: prevents a fading Weather from fading tonight (holding back any Forecast); stamps it Lingering so it ALWAYS fades next Dusk and cannot Linger again. */
export function lingerActiveWeather(state: GameState): boolean {
  if (!canLingerWeather(state)) return false;
  const active = state.activeWeather[0]!;
  active.lingering = true;
  active.lingeredTonight = true;
  active.turnsRemaining = 2;
  return true;
}

/** Arid Evaporate / direct Weather clear: clears active Weather immediately (even if Lingering). */
export function clearActiveWeather(state: GameState): ActiveWeather | null {
  const active = state.activeWeather[0] ?? null;
  if (!active) return null;
  state.activeWeather = [];
  return active;
}

/** Dawn-Fade Weather + Incoming Forecast Front: Clear Skies -> Active (Fresh); Active Weather -> Queued in Forecast for next Dawn (1 full Gen). */
function castWeatherFront(
  state: GameState,
  def: CardDefinition,
  owner: PlayerId
): { mode: 'active' | 'forecast'; replacedForecastName?: string } {
  const nativeLingering = def.keywords.includes('Lingering');
  if (state.activeWeather.length === 0) {
    const entry: ActiveWeather = {
      defId: def.id,
      owner,
      name: def.name,
      activeAtDawn: false,
      lingering: nativeLingering,
      lingeredTonight: false,
      turnsRemaining: nativeLingering ? 1 : 2,
    };
    state.activeWeather = [entry];
    return { mode: 'active' };
  }
  const replacedForecastName = state.forecastWeather?.name;
  state.forecastWeather = {
    defId: def.id,
    owner,
    name: def.name,
    activeAtDawn: true,
    lingering: nativeLingering,
    lingeredTonight: false,
    turnsRemaining: 1,
  };
  const current = state.activeWeather[0];
  if (current) {
    current.turnsRemaining = willWeatherFadeTonight(state) ? 1 : 2;
  }
  return { mode: 'forecast', replacedForecastName };
}

// ===== v0.3 ADAPTATIONS, LOCKS & CONSTRUCTED NICHE HELPERS =====

export function hasAdaptation(state: GameState, pid: PlayerId, defId: string): boolean {
  return (state.activeAdaptations ?? []).some(a => a.owner === pid && a.defId === defId);
}

export function isPolarBlizzardActive(state: GameState): boolean {
  return state.activeWeather.some(w => w.defId === 'polar_blizzard');
}

export function isNicheLocked(state: GameState, nicheId: string): boolean {
  return (state.lockedNiches ?? []).includes(nicheId);
}

export function isSlotLocked(state: GameState, nicheId: string, slotId: string): boolean {
  return (state.lockedSlots ?? []).includes(`${nicheId}:${slotId}`);
}

export function getEffectivePlantAspects(state: GameState | undefined, pid: PlayerId, plant: BoardOrganism): Aspect[] {
  if (plant.isWasteland) return [];
  const base = cardDef(plant.defId).aspects;
  if (!state || plant.stressed || !hasAdaptation(state, pid, 'mycelial_bloom')) {
    return base;
  }
  const shared = new Set<Aspect>(base);
  for (const u of state.players[pid].board) {
    if (!u.isWasteland && !u.stressed && cardDef(u.defId).kind === 'Plant') {
      for (const a of cardDef(u.defId).aspects) shared.add(a);
    }
  }
  return Array.from(shared);
}

/** Keeps Constructed Niches (e.g. Beaver Dam Engineer -> The Timber Pond) synchronized with board state. */
export function syncConstructedNiches(state: GameState): void {
  if (!state.constructedNiches) state.constructedNiches = [];
  const links: GameState['constructedNiches'] = [];
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    for (const u of state.players[pid].board) {
      if (u.defId === 'beaver_dam_engineer' && isOrganismActive(state, u)) {
        links.push({ nicheId: 'timber_pond', owner: pid, sourceUid: u.uid });
      }
    }
  }
  state.constructedNiches = links;

  const hasTimberPond = state.activeNiches.includes('timber_pond');
  if (state.generation >= 2 && links.length > 0) {
    if (!hasTimberPond) {
      state.activeNiches.push('timber_pond');
      addLog(state, `Beaver Dam Engineer constructed The Timber Pond as a 3rd Niche on the Horizon!`);
    }
  } else if (hasTimberPond) {
    state.activeNiches = state.activeNiches.filter(id => id !== 'timber_pond');
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      for (const u of state.players[pid].board) {
        if (u.location.zone === 'niche' && u.location.nicheId === 'timber_pond') {
          u.location = { zone: 'home' };
          u.faceDown = false;
        }
      }
    }
    addLog(state, `The Timber Pond dam collapsed — committed creatures returned safely Home!`);
  }
}

// ===== PHYSICAL FOOD-CHAIN TETHER & DORMANCY HELPERS =====

export function findBoardUnit(state: GameState, uid: string): BoardOrganism | undefined {
  return state.players.p1.board.find(u => u.uid === uid) ?? state.players.p2.board.find(u => u.uid === uid);
}

/** Counts how many sockets are currently occupied on `hostUid` (supports 2-socket docking onto 1 Abundant host!). */
export function countDependentsOnHost(state: GameState, hostUid: string, excludeChildUid?: string): number {
  let count = 0;
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    for (const u of state.players[pid].board) {
      if (u.uid === excludeChildUid) continue;
      for (const h of u.hostUids) {
        if (h === hostUid) count += 1;
      }
    }
  }
  return count;
}

/** Returns remaining open Food Sockets on a Plant, Fodder, or awake Prey (Acclimating creatures cannot host until next Dawn!). */
export function getOpenSockets(state: GameState, host: BoardOrganism, excludeChildUid?: string): number {
  if (host.parasiteFor) return 0;
  if (isPeatUnit(host)) return 0;
  if (host.acclimating) return 0;
  if (isFodderUnit(host)) {
    if (host.stressed) return 0;
    const used = countDependentsOnHost(state, host.uid, excludeChildUid);
    return Math.max(0, 1 - used);
  }
  const def = cardDef(host.defId);
  if (def.kind !== 'Plant' && def.kind !== 'Prey') return 0;
  const cap = def.supportCapacity ?? 1;
  const used = countDependentsOnHost(state, host.uid, excludeChildUid);
  return Math.max(0, cap - used);
}

/** Checks if `host` is currently actively feeding `dependent` (with cycle guard). */
export function isHostFeedingUnit(
  state: GameState,
  host: BoardOrganism | undefined,
  dependent: BoardOrganism,
  visited = new Set<string>()
): boolean {
  if (!host || isPeatUnit(host) || host.parasiteFor) return false;
  if (isFodderUnit(host)) {
    return !host.stressed;
  }
  const hostDef = cardDef(host.defId);
  const depDef = cardDef(dependent.defId);

  // Weathered Prey stay fed even when their linked Arid/Frigid Plant is Stressed!
  if (host.stressed) {
    if (isWeatheredDef(depDef) && hostDef.kind === 'Plant' && (hostDef.aspects.includes('A') || hostDef.aspects.includes('F'))) {
      return true;
    }
    return false;
  }

  // If the host itself is Dormant (its own lower link snapped), it cannot feed upper tiers!
  if (isOrganismDormant(state, host, visited)) {
    return false;
  }

  return true;
}

/** True when a Creature's physical Food Link is missing or snapped (making it Unfed / Dormant). */
export function isOrganismDormant(
  state: GameState,
  unit: BoardOrganism,
  visited = new Set<string>()
): boolean {
  if (unit.isWasteland || unit.parasiteFor) return false;
  const def = cardDef(unit.defId);
  if (def.kind === 'Plant') return false;
  if (def.foodReq.kind === 'none') return false;

  // Mycelial Bloom Adaptation: your Prey never go Dormant while you control ANY Healthy Plant!
  if (def.kind === 'Prey' && hasAdaptation(state, unit.owner, 'mycelial_bloom')) {
    const hasHealthyPlant = state.players[unit.owner].board.some(
      p => !p.isWasteland && !p.stressed && cardDef(p.defId).kind === 'Plant'
    );
    if (hasHealthyPlant) return false;
  }

  if (visited.has(unit.uid)) return false;
  const nextVisited = new Set(visited);
  nextVisited.add(unit.uid);

  const requiredCount =
    def.foodReq.kind === 'invasive_opponent_prey' || def.foodReq.kind === 'invasive_opponent_plant'
      ? 1
      : def.foodReq.count;

  if (unit.hostUids.length < requiredCount) return true;

  for (const hUid of unit.hostUids) {
    const host = findBoardUnit(state, hUid);
    if (!isHostFeedingUnit(state, host, unit, nextVisited)) {
      return true;
    }
  }
  return false;
}

/** An organism is Active if it is neither Stressed, Dormant (Unfed), nor an enemy Parasite. */
export function isOrganismActive(state: GameState, unit: BoardOrganism): boolean {
  return !unit.stressed && !unit.parasiteFor && !isOrganismDormant(state, unit);
}

/** Permanent accumulated Biomass score for a player (v0.2+). */
export function getPlayerBiomass(state: GameState, pid: PlayerId): number {
  return state.players[pid].biomass;
}

export function getOrganismBiomass(_state: GameState, unit: BoardOrganism): number {
  if (unit.isWasteland || unit.parasiteFor) return 0;
  return cardDef(unit.defId).biomass;
}

/** v0.5 Option A Migration: ONLY Nomadic creatures (or unanchored Ambush arrivals) can Migrate sockets! */
export function canMigrateCreature(
  state: GameState,
  pid: PlayerId,
  creature: BoardOrganism
): { ok: boolean; reason?: string } {
  if (creature.isWasteland || creature.parasiteFor) return { ok: false, reason: 'Cannot Migrate' };
  if (creature.stressed) return { ok: false, reason: 'Creature is Stressed' };
  if (creature.location.zone !== 'home') return { ok: false, reason: 'Must be at Home to Migrate' };
  const def = cardDef(creature.defId);
  if (def.kind !== 'Prey' && def.kind !== 'Predator') return { ok: false, reason: 'Only Creatures can Migrate' };
  const isUnanchored = creature.hostUids.length === 0;
  if (!def.keywords.includes('Nomadic') && !isUnanchored) {
    return { ok: false, reason: 'Only Nomadic creatures can Migrate sockets' };
  }
  const hosts = findValidHostUids(state, pid, creature.defId, creature.uid);
  if (!hosts) return { ok: false, reason: 'No open Healthy Food Socket available' };
  return { ok: true };
}

export function hasDisplaceKeyword(def: CardDefinition): boolean {
  return def.keywords.includes('Displace') || def.keywords.includes('Apex Displace');
}

export function isApexDisplaceCard(def: CardDefinition): boolean {
  return def.keywords.includes('Apex Displace');
}

/**
 * v0.12 Codified Displace & Apex Displace:
 * Returns friendly Home creatures of the same kind that `defId` can Decompose to free their host socket(s).
 * Still requires any remaining open sockets (`findValidHostUids(..., cand.uid) !== null`)!
 */
export function findDisplaceCandidates(state: GameState, pid: PlayerId, defId: string): BoardOrganism[] {
  const def = cardDef(defId);
  if (!hasDisplaceKeyword(def)) return [];
  if (def.kind !== 'Prey' && def.kind !== 'Predator') return [];
  const me = state.players[pid];
  return me.board.filter(u => {
    if (u.isWasteland || u.parasiteFor || u.location.zone !== 'home') return false;
    const ud = cardDef(u.defId);
    if (ud.kind !== def.kind) return false;
    // Freeing u's occupied socket(s) MUST allow defId to satisfy ALL of its foodReq sockets!
    return findValidHostUids(state, pid, defId, u.uid) !== null;
  });
}

/** Backwards-compatible alias for findDisplaceCandidates. */
export function findOutcompeteCandidates(state: GameState, pid: PlayerId, defId: string): BoardOrganism[] {
  return findDisplaceCandidates(state, pid, defId);
}

/** Returns valid host UIDs that can feed `defId` right now (or `null` if no open matching sockets exist). */
export function findValidHostUids(
  state: GameState,
  pid: PlayerId,
  defId: string,
  excludeChildUid?: string
): string[] | null {
  const def = cardDef(defId);
  const req = def.foodReq;
  if (req.kind === 'none') return [];

  const me = state.players[pid];
  const opp = state.players[otherPlayer(pid)];
  const weathered = isWeatheredDef(def);

  if (req.kind === 'invasive_opponent_prey') {
    const oppPrey = opp.board
      .filter(
        u =>
          !u.isWasteland &&
          !u.parasiteFor &&
          cardDef(u.defId).kind === 'Prey' &&
          isOrganismActive(state, u) &&
          getOpenSockets(state, u, excludeChildUid) > 0
      )
      .sort((a, b) => (cardDef(b.defId).forage ?? 0) - (cardDef(a.defId).forage ?? 0));
    return oppPrey[0] ? [oppPrey[0].uid] : null;
  }

  if (req.kind === 'invasive_opponent_plant') {
    const oppPlant = opp.board
      .filter(
        u =>
          !u.isWasteland &&
          !u.parasiteFor &&
          !u.stressed &&
          cardDef(u.defId).kind === 'Plant' &&
          getOpenSockets(state, u, excludeChildUid) > 0
      )
      .sort((a, b) => getOpenSockets(state, b, excludeChildUid) - getOpenSockets(state, a, excludeChildUid));
    return oppPlant[0] ? [oppPlant[0].uid] : null;
  }

  const targetKind = req.kind === 'plant' ? 'Plant' : 'Prey';
  const hostAspects = (u: BoardOrganism): Aspect[] =>
    targetKind === 'Plant' ? getEffectivePlantAspects(state, pid, u) : cardDef(u.defId).aspects;

  const isAnyHealthyHost = (u: BoardOrganism): boolean => {
    if (u.parasiteFor || isPeatUnit(u)) return false;
    if (isFodderUnit(u)) {
      return targetKind === 'Plant' && !u.stressed && getOpenSockets(state, u, excludeChildUid) > 0;
    }
    const ud = cardDef(u.defId);
    if (ud.kind !== targetKind) return false;
    if (getOpenSockets(state, u, excludeChildUid) <= 0) return false;
    if (u.stressed) {
      if (!(weathered && targetKind === 'Plant' && (ud.aspects.includes('A') || ud.aspects.includes('F')))) return false;
    } else if (isOrganismDormant(state, u)) {
      return false;
    }
    return true;
  };

  const isAspectCandidate = (u: BoardOrganism, aspectChoices: Aspect[]) =>
    isAnyHealthyHost(u) && hostAspects(u).some(a => aspectChoices.includes(a));

  if (req.eachAspect && req.eachAspect.length > 0) {
    if (req.count === 1) {
      const dual = me.board.find(
        u => isAspectCandidate(u, req.eachAspect!) && req.eachAspect!.every(a => hostAspects(u).includes(a))
      );
      if (dual) return [dual.uid];
    }
    const chosen: string[] = [];
    for (const asp of req.eachAspect) {
      const distinct = me.board.find(u => !chosen.includes(u.uid) && isAspectCandidate(u, [asp]));
      if (distinct) {
        chosen.push(distinct.uid);
        continue;
      }
      const abundant = me.board.find(u => {
        const picked = chosen.filter(id => id === u.uid).length;
        return isAspectCandidate(u, [asp]) && getOpenSockets(state, u, excludeChildUid) - picked > 0;
      });
      if (!abundant) return null;
      chosen.push(abundant.uid);
    }
    return chosen.length >= req.count ? chosen.slice(0, req.count) : null;
  }

  const aspectNeeded = Math.min(req.count, req.aspectCount ?? req.count);
  const neutralNeeded = Math.max(0, req.count - aspectNeeded);

  const chosen: string[] = [];
  const pool = [...me.board].sort((a, b) => Number(a.stressed) - Number(b.stressed));

  // Step 1: Fill required Aspect socket(s) first (distinct hosts preferred, then 2nd socket on Abundant)
  for (const u of pool) {
    if (chosen.length >= aspectNeeded) break;
    if (!isAspectCandidate(u, req.aspectChoices)) continue;
    chosen.push(u.uid);
  }
  if (chosen.length < aspectNeeded) {
    for (const u of pool) {
      if (chosen.length >= aspectNeeded) break;
      const alreadyPicked = chosen.filter(id => id === u.uid).length;
      if (isAspectCandidate(u, req.aspectChoices) && getOpenSockets(state, u, excludeChildUid) - alreadyPicked > 0) {
        chosen.push(u.uid);
      }
    }
  }
  if (chosen.length < aspectNeeded) return null;

  // Step 2: Fill remaining neutral ◇ socket(s) — prefer Fodder first, then off-aspect hosts, then matching hosts!
  if (neutralNeeded > 0) {
    const neutralPool = [...pool].sort((a, b) => {
      const rank = (u: BoardOrganism) => {
        if (isFodderUnit(u)) return 0;
        if (!hostAspects(u).some(asp => req.aspectChoices.includes(asp))) return 1;
        return 2;
      };
      return rank(a) - rank(b) || Number(a.stressed) - Number(b.stressed);
    });
    for (const u of neutralPool) {
      if (chosen.length >= req.count) break;
      if (!isAnyHealthyHost(u)) continue;
      if (chosen.includes(u.uid)) continue;
      chosen.push(u.uid);
    }
    if (chosen.length < req.count) {
      for (const u of neutralPool) {
        if (chosen.length >= req.count) break;
        const alreadyPicked = chosen.filter(id => id === u.uid).length;
        if (isAnyHealthyHost(u) && getOpenSockets(state, u, excludeChildUid) - alreadyPicked > 0) {
          chosen.push(u.uid);
        }
      }
    }
  }

  return chosen.length >= req.count ? chosen.slice(0, req.count) : null;
}

/** Validates a player-specified `hostUids` array for docking `defId`. */
export function validateExplicitHostUids(
  state: GameState,
  pid: PlayerId,
  defId: string,
  hostUids: string[],
  excludeChildUid?: string
): boolean {
  const def = cardDef(defId);
  const req = def.foodReq;
  if (req.kind === 'none') return hostUids.length === 0;
  const oppId = otherPlayer(pid);
  const weathered = isWeatheredDef(def);

  if (req.kind === 'invasive_opponent_prey') {
    if (hostUids.length !== 1) return false;
    const h = state.players[oppId].board.find(u => u.uid === hostUids[0]);
    return Boolean(
      h &&
        !h.isWasteland &&
        !h.parasiteFor &&
        cardDef(h.defId).kind === 'Prey' &&
        isOrganismActive(state, h) &&
        getOpenSockets(state, h, excludeChildUid) > 0
    );
  }

  if (req.kind === 'invasive_opponent_plant') {
    if (hostUids.length !== 1) return false;
    const h = state.players[oppId].board.find(u => u.uid === hostUids[0]);
    return Boolean(
      h &&
        !h.isWasteland &&
        !h.parasiteFor &&
        !h.stressed &&
        cardDef(h.defId).kind === 'Plant' &&
        getOpenSockets(state, h, excludeChildUid) > 0
    );
  }

  const targetKind = req.kind === 'plant' ? 'Plant' : 'Prey';
  const hostAspects = (u: BoardOrganism): Aspect[] =>
    targetKind === 'Plant' ? getEffectivePlantAspects(state, pid, u) : cardDef(u.defId).aspects;

  const hosts = hostUids.map(id => state.players[pid].board.find(u => u.uid === id));
  if (hosts.some(h => !h)) return false;

  const counts = new Map<string, number>();
  for (const h of hosts as BoardOrganism[]) {
    if (isPeatUnit(h) || h.parasiteFor) return false;
    if (isFodderUnit(h)) {
      if (targetKind !== 'Plant' || h.stressed) return false;
    } else {
      const hd = cardDef(h.defId);
      if (hd.kind !== targetKind) return false;
      if (h.stressed && !(weathered && targetKind === 'Plant' && (hd.aspects.includes('A') || hd.aspects.includes('F')))) return false;
      if (!h.stressed && isOrganismDormant(state, h)) return false;
    }
    const used = (counts.get(h.uid) ?? 0) + 1;
    if (used > getOpenSockets(state, h, excludeChildUid)) return false;
    counts.set(h.uid, used);
  }

  if (req.eachAspect && req.eachAspect.length > 0) {
    if (req.count === 1 && hosts.length === 1) {
      return req.eachAspect.every(a => hostAspects(hosts[0]!).includes(a));
    }
    if (hosts.length < req.eachAspect.length) return false;
    const usedIdx = new Set<number>();
    for (const asp of req.eachAspect) {
      const idx = hosts.findIndex((h, i) => !usedIdx.has(i) && hostAspects(h!).includes(asp));
      if (idx === -1) return false;
      usedIdx.add(idx);
    }
    return true;
  }

  if (hosts.length !== req.count) return false;
  const aspectNeeded = Math.min(req.count, req.aspectCount ?? req.count);
  const matchingAspectCount = (hosts as BoardOrganism[]).filter(h =>
    hostAspects(h).some(a => req.aspectChoices.includes(a))
  ).length;
  return matchingAspectCount >= aspectNeeded;
}

/** Returns all currently eligible host board UIDs that a card in hand could dock onto (for glowing UI sockets!). */
export function getCandidateHostUidsForCard(state: GameState, pid: PlayerId, defId: string): Set<string> {
  const result = new Set<string>();
  const def = cardDef(defId);
  const req = def.foodReq;
  if (req.kind === 'none') return result;

  const me = state.players[pid];
  const opp = state.players[otherPlayer(pid)];
  const weathered = isWeatheredDef(def);

  if (req.kind === 'invasive_opponent_prey') {
    for (const u of opp.board) {
      if (!u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Prey' && isOrganismActive(state, u) && getOpenSockets(state, u) > 0) {
        result.add(u.uid);
      }
    }
    return result;
  }

  if (req.kind === 'invasive_opponent_plant') {
    for (const u of opp.board) {
      if (!u.isWasteland && !u.parasiteFor && !u.stressed && cardDef(u.defId).kind === 'Plant' && getOpenSockets(state, u) > 0) {
        result.add(u.uid);
      }
    }
    return result;
  }

  const targetKind = req.kind === 'plant' ? 'Plant' : 'Prey';
  const hostAspects = (u: BoardOrganism): Aspect[] =>
    targetKind === 'Plant' ? getEffectivePlantAspects(state, pid, u) : cardDef(u.defId).aspects;
  const hasNeutralSlot = (req.aspectCount ?? req.count) < req.count && !(req.eachAspect && req.eachAspect.length > 0);

  for (const u of me.board) {
    if (isPeatUnit(u) || u.parasiteFor) continue;
    if (isFodderUnit(u)) {
      if (targetKind === 'Plant' && hasNeutralSlot && !u.stressed && getOpenSockets(state, u) > 0) {
        result.add(u.uid);
      }
      continue;
    }
    const ud = cardDef(u.defId);
    if (ud.kind !== targetKind) continue;
    if (getOpenSockets(state, u) <= 0) continue;
    if (u.stressed && !(weathered && targetKind === 'Plant' && (ud.aspects.includes('A') || ud.aspects.includes('F')))) continue;
    if (!u.stressed && isOrganismDormant(state, u)) continue;
    if (hasNeutralSlot || hostAspects(u).some(a => req.aspectChoices.includes(a))) {
      result.add(u.uid);
    }
  }
  return result;
}

// ===== PLANT MANA PAYMENT SOLVER (v0.5 SMART PRIORITY + EXPLICIT OPTION 2 OVERRIDE + MEGAFLORA CHANGE) =====

interface ManaSource {
  kind: 'plant' | 'bonus';
  uid?: string;
  aspect?: Aspect | 'C';
  aspects: Aspect[];
  amount: number;
  parched?: boolean;
  hasCuckoo?: boolean;
  safetyRank: number;
}

function getReadyManaSources(player: PlayerState, state?: GameState): ManaSource[] {
  const sources: ManaSource[] = [];
  for (const a of ['V', 'A', 'Q', 'F', 'U', 'C'] as (Aspect | 'C')[]) {
    const qty = player.bonusMana[a] || 0;
    for (let i = 0; i < qty; i++) {
      sources.push({ kind: 'bonus', aspect: a, aspects: a === 'C' ? [] : [a], amount: 1, safetyRank: 0 });
    }
  }
  for (const u of player.board) {
    if (u.stressed || u.exerted || u.parasiteFor) continue;
    if (isFodderUnit(u)) {
      // Fodder provides 1 Neutral ◇ Food Socket and 0 Energy!
      continue;
    }
    if (u.isWasteland) {
      sources.push({ kind: 'plant', uid: u.uid, aspects: [], amount: 1, safetyRank: 1 });
      continue;
    }
    const def = cardDef(u.defId);
    if (def.kind !== 'Plant') continue;
    const hasCuckoo = player.board.some(
      p => p.defId === 'cuckoo_usurper' && Boolean(p.parasiteFor) && !p.stressed && !p.cuckooTriggeredThisGen && p.hostUids.includes(u.uid)
    );
    const dependents = player.board.filter(d => !d.parasiteFor && d.hostUids.includes(u.uid));
    const vulnerableDeps = dependents.filter(d => {
      const dd = cardDef(d.defId);
      // Weathered Prey stay fed on Stressed Arid/Frigid Plants!
      if (isWeatheredDef(dd) && (def.aspects.includes('A') || def.aspects.includes('F'))) return false;
      return true;
    });
    // Strategic safety priority:
    // Bonus (0) -> Wasteland (1) -> Empty Plant (2) -> Weathered-only Plant (3)
    // -> Fewest vulnerable dependents (4 + count) -> +2 Venus Flytrap -> +10 Cuckoo -> +25 Parched!
    let safetyRank = dependents.length === 0 ? 2 : vulnerableDeps.length === 0 ? 3 : 4 + vulnerableDeps.length;
    if (def.canExertAbility) safetyRank += 2;
    if (hasCuckoo) safetyRank += 10;
    if (u.parched) safetyRank += 25;

    sources.push({
      kind: 'plant',
      uid: u.uid,
      aspects: getEffectivePlantAspects(state, player.id, u),
      amount: def.manaOutput ?? 1,
      parched: Boolean(u.parched),
      hasCuckoo,
      safetyRank,
    });
  }
  return sources;
}

export function getAvailableMana(player: PlayerState, state?: GameState): { total: number; colorless: number; byAspect: Record<Aspect, number> } {
  const sources = getReadyManaSources(player, state);
  const byAspect: Record<Aspect, number> = { V: 0, A: 0, Q: 0, F: 0, U: 0 };
  let total = 0;
  let colorless = 0;
  for (const s of sources) {
    total += s.amount;
    if (s.aspects.length === 0) {
      colorless += s.amount;
    } else {
      for (const a of s.aspects) {
        byAspect[a] += s.amount;
      }
    }
  }
  return { total, colorless, byAspect };
}

function canSourcesSatisfyPips(sources: ManaSource[], aspectPips: Aspect[], anyOfPip?: Aspect[]): boolean {
  const requirements: Aspect[][] = aspectPips.map(a => [a]);
  if (anyOfPip && anyOfPip.length > 0) requirements.push(anyOfPip);
  if (requirements.length === 0) return true;

  const units: { aspects: Aspect[] }[] = [];
  for (const s of sources) {
    for (let k = 0; k < s.amount; k++) {
      units.push({ aspects: s.aspects });
    }
  }
  const used = new Set<number>();
  function assign(reqIdx: number): boolean {
    if (reqIdx === requirements.length) return true;
    const allowed = requirements[reqIdx];
    for (let i = 0; i < units.length; i++) {
      if (used.has(i)) continue;
      if (units[i].aspects.some(a => allowed.includes(a))) {
        used.add(i);
        if (assign(reqIdx + 1)) return true;
        used.delete(i);
      }
    }
    return false;
  }
  return assign(0);
}

function findManaPayment(
  player: PlayerState,
  manaCost: number,
  aspectPips: Aspect[],
  anyOfPip?: Aspect[],
  state?: GameState,
  excludePlantUid?: string
): ManaSource[] | null {
  if (manaCost <= 0 && aspectPips.length === 0 && !anyOfPip) return [];
  const allSources = getReadyManaSources(player, state);
  const sources = excludePlantUid ? allSources.filter(s => s.uid !== excludePlantUid) : allSources;

  const units: { sourceIdx: number; aspects: Aspect[]; safetyRank: number }[] = [];
  sources.forEach((s, idx) => {
    for (let k = 0; k < s.amount; k++) {
      units.push({ sourceIdx: idx, aspects: s.aspects, safetyRank: s.safetyRank });
    }
  });
  if (units.length < manaCost) return null;

  const requirements: Aspect[][] = aspectPips.map(a => [a]);
  if (anyOfPip && anyOfPip.length > 0) requirements.push(anyOfPip);

  const usedUnitIdx = new Set<number>();
  function assignReq(reqIdx: number): boolean {
    if (reqIdx === requirements.length) return true;
    const allowed = requirements[reqIdx];
    const order = units
      .map((u, i) => ({ u, i }))
      .filter(({ u, i }) => !usedUnitIdx.has(i) && u.aspects.some(a => allowed.includes(a)))
      .sort((a, b) => a.u.safetyRank - b.u.safetyRank || a.u.aspects.length - b.u.aspects.length);

    for (const { i } of order) {
      usedUnitIdx.add(i);
      if (assignReq(reqIdx + 1)) return true;
      usedUnitIdx.delete(i);
    }
    return false;
  }

  if (!assignReq(0)) return null;

  const chosenSourceIndices = new Set<number>();
  for (const ui of usedUnitIdx) chosenSourceIndices.add(units[ui].sourceIdx);

  let paidMana = 0;
  for (const si of chosenSourceIndices) paidMana += sources[si].amount;

  const remainingSources = sources
    .map((s, idx) => ({ s, idx }))
    .filter(({ idx }) => !chosenSourceIndices.has(idx))
    .sort((a, b) => {
      if (a.s.safetyRank !== b.s.safetyRank) return a.s.safetyRank - b.s.safetyRank;
      return a.s.aspects.length - b.s.aspects.length || a.s.amount - b.s.amount;
    });

  for (const { s, idx } of remainingSources) {
    if (paidMana >= manaCost) break;
    chosenSourceIndices.add(idx);
    paidMana += s.amount;
  }

  if (paidMana < manaCost) return null;
  return Array.from(chosenSourceIndices).map(idx => sources[idx]);
}

/** Exerts a Plant and resolves v0.5 Exert-triggered traps (Cuckoo Usurper draw & Parched -> Stress!). */
function exertPlant(state: GameState, plant: BoardOrganism): void {
  plant.exerted = true;
  if (plant.isWasteland) return;
  const ownerBoard = state.players[plant.owner].board;

  // 1. Cuckoo Usurper Parasite curse: exerting its host Plant grants the caster +1 Bonus Dawn Draw (max 1/Gen per Cuckoo)!
  for (const parasite of ownerBoard) {
    if (
      parasite.defId === 'cuckoo_usurper' &&
      parasite.parasiteFor &&
      !parasite.stressed &&
      !parasite.cuckooTriggeredThisGen &&
      parasite.hostUids.includes(plant.uid)
    ) {
      parasite.cuckooTriggeredThisGen = true;
      state.players[parasite.parasiteFor].pendingBonusDawnDraw += 1;
      addLog(
        state,
        `Cuckoo Usurper (${state.players[parasite.parasiteFor].name}) taxed ${cardDef(plant.defId).name} (+1 Bonus Dawn Draw)!`
      );
    }
  }

  // 2. Parched Plant trap: if this Plant was Parched this Generation, Exerting it immediately Stresses it!
  if (plant.parched) {
    plant.parched = false;
    applyStress(state, plant, 'Exerted while Parched', true);
  }
}

function spendManaPayment(state: GameState, player: PlayerState, payment: ManaSource[], manaCost: number): void {
  let totalPaid = 0;
  let changeAspect: Aspect | 'C' = 'C';
  for (const src of payment) {
    totalPaid += src.amount;
    if (src.kind === 'bonus' && src.aspect) {
      player.bonusMana[src.aspect] = Math.max(0, (player.bonusMana[src.aspect] || 0) - 1);
    } else if (src.kind === 'plant' && src.uid) {
      const unit = player.board.find(u => u.uid === src.uid);
      if (unit) {
        if (src.amount >= 2 && src.aspects.length > 0) {
          changeAspect = src.aspects[0];
        } else if (changeAspect === 'C' && src.aspects.length > 0) {
          changeAspect = src.aspects[0];
        }
        exertPlant(state, unit);
      }
    }
  }
  // v0.5 Floating Megaflora Change: leftover Mana from exerting a +2M Megaflora floats in your Mana Pool for this Gen!
  const leftover = Math.max(0, totalPaid - Math.max(0, manaCost));
  if (leftover > 0) {
    player.bonusMana[changeAspect] = (player.bonusMana[changeAspect] || 0) + leftover;
    addLog(state, `${player.name} floated +${leftover}${changeAspect} leftover Energy for this Generation.`);
  }
}

/** UI helper (Option 2): pre-selects the smartest Mana payment for a card so the player can confirm or swap Plants! */
export function previewSmartManaPayment(
  state: GameState,
  pid: PlayerId,
  manaCost: number,
  aspectPips: Aspect[],
  anyOfPip?: Aspect[]
): (ExplicitManaPayment & { totalPaid: number; leftoverChange: number; triggersParched: boolean; triggersCuckoo: boolean }) | null {
  const player = state.players[pid];
  const sources = findManaPayment(player, manaCost, aspectPips, anyOfPip, state);
  if (!sources) return null;
  const plantUids: string[] = [];
  const bonusAspects: Array<Aspect | 'C'> = [];
  let totalPaid = 0;
  for (const s of sources) {
    totalPaid += s.amount;
    if (s.kind === 'plant' && s.uid) plantUids.push(s.uid);
    else if (s.kind === 'bonus' && s.aspect) bonusAspects.push(s.aspect);
  }
  return {
    plantUids,
    bonusAspects,
    totalPaid,
    leftoverChange: Math.max(0, totalPaid - manaCost),
    triggersParched: sources.some(s => Boolean(s.parched)),
    triggersCuckoo: sources.some(s => Boolean(s.hasCuckoo)),
  };
}

/** Validates a player's explicit Mana selection (Option 2 UI & server action validation). */
export function validateExplicitManaPayment(
  state: GameState,
  pid: PlayerId,
  manaCost: number,
  aspectPips: Aspect[],
  anyOfPip: Aspect[] | undefined,
  selection: ExplicitManaPayment
): {
  ok: boolean;
  reason?: string;
  totalPaid: number;
  needed: number;
  leftoverChange: number;
  triggersParched: boolean;
  triggersCuckoo: boolean;
  sources: ManaSource[];
} {
  const player = state.players[pid];
  const ready = getReadyManaSources(player, state);
  const chosen: ManaSource[] = [];

  // Validate selected Plants (unique Ready Plants)
  const seenPlantUids = new Set<string>();
  for (const uid of selection.plantUids) {
    if (seenPlantUids.has(uid)) {
      return { ok: false, reason: 'Duplicate Plant selected', totalPaid: 0, needed: manaCost, leftoverChange: 0, triggersParched: false, triggersCuckoo: false, sources: [] };
    }
    const src = ready.find(s => s.kind === 'plant' && s.uid === uid);
    if (!src) {
      return { ok: false, reason: 'Selected Plant is not Ready', totalPaid: 0, needed: manaCost, leftoverChange: 0, triggersParched: false, triggersCuckoo: false, sources: [] };
    }
    seenPlantUids.add(uid);
    chosen.push(src);
  }

  // Validate selected Floating / Bonus Energy crystals
  const bonusAvail: Record<Aspect | 'C', number> = { ...player.bonusMana };
  for (const asp of selection.bonusAspects) {
    if ((bonusAvail[asp] || 0) <= 0) {
      return { ok: false, reason: `No Floating ${asp} Energy available`, totalPaid: 0, needed: manaCost, leftoverChange: 0, triggersParched: false, triggersCuckoo: false, sources: [] };
    }
    bonusAvail[asp] -= 1;
    chosen.push({ kind: 'bonus', aspect: asp, aspects: asp === 'C' ? [] : [asp], amount: 1, safetyRank: 0 });
  }

  const totalPaid = chosen.reduce((acc, s) => acc + s.amount, 0);
  const triggersParched = chosen.some(s => Boolean(s.parched));
  const triggersCuckoo = chosen.some(s => Boolean(s.hasCuckoo));
  const leftoverChange = Math.max(0, totalPaid - manaCost);

  if (totalPaid < manaCost) {
    return {
      ok: false,
      reason: `Select ${manaCost - totalPaid} more Energy (${totalPaid}/${manaCost})`,
      totalPaid,
      needed: manaCost,
      leftoverChange: 0,
      triggersParched,
      triggersCuckoo,
      sources: chosen,
    };
  }
  if (!canSourcesSatisfyPips(chosen, aspectPips, anyOfPip)) {
    const reqTxt = [
      ...aspectPips,
      ...(anyOfPip && anyOfPip.length > 0 ? [`(${anyOfPip.join('/')})`] : []),
    ].join('');
    return {
      ok: false,
      reason: `Missing Aspect pip(s): ${reqTxt}`,
      totalPaid,
      needed: manaCost,
      leftoverChange,
      triggersParched,
      triggersCuckoo,
      sources: chosen,
    };
  }
  return { ok: true, totalPaid, needed: manaCost, leftoverChange, triggersParched, triggersCuckoo, sources: chosen };
}

function resolveManaPayment(
  state: GameState,
  pid: PlayerId,
  manaCost: number,
  aspectPips: Aspect[],
  anyOfPip: Aspect[] | undefined,
  explicit?: ExplicitManaPayment
): ManaSource[] {
  if (manaCost <= 0 && aspectPips.length === 0 && !anyOfPip) return [];
  if (explicit) {
    const check = validateExplicitManaPayment(state, pid, manaCost, aspectPips, anyOfPip, explicit);
    if (!check.ok) throw new Error(check.reason || 'Invalid Energy selection');
    return check.sources;
  }
  const auto = findManaPayment(state.players[pid], manaCost, aspectPips, anyOfPip, state);
  if (!auto) throw new Error('Insufficient Energy');
  return auto;
}

/** UI helper: returns true if paying for this card in hand would require exerting a Parched Plant! */
export function wouldPaymentTriggerParched(state: GameState, pid: PlayerId, handIndex: number): boolean {
  const player = state.players[pid];
  const defId = player.hand[handIndex];
  if (!defId) return false;
  const def = cardDef(defId);
  if (def.kind === 'Plant' || def.manaCost <= 0) return false;
  const payment = findManaPayment(player, def.manaCost, def.aspectPips, def.anyOfPip, state);
  return Boolean(payment && payment.some(src => src.parched));
}

// ===== PLAYABILITY & PREREQUISITE VALIDATORS =====

export function canSatisfyPlayPrereq(state: GameState, pid: PlayerId, def: CardDefinition): boolean {
  const player = state.players[pid];
  const prereq = def.playPrereq;
  if (prereq.kind === 'none') return true;
  if (prereq.kind === 'min_healthy_plants') {
    const count = player.board.filter(
      u => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed
    ).length;
    return count >= prereq.count;
  }
  if (prereq.kind === 'min_healthy_prey') {
    const count = player.board.filter(
      u => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Prey' && isOrganismActive(state, u)
    ).length;
    return count >= prereq.count;
  }
  if (prereq.kind === 'healthy_creature') {
    return player.board.some(u => {
      if (u.isWasteland || u.parasiteFor || !isOrganismActive(state, u)) return false;
      const d = cardDef(u.defId);
      const kindMatch = prereq.creatureKind === 'Any' ? d.kind === 'Prey' || d.kind === 'Predator' : d.kind === prereq.creatureKind;
      return kindMatch && d.aspects.some(a => prereq.aspects.includes(a));
    });
  }
  return true;
}

export function canPlayCard(
  state: GameState,
  pid: PlayerId,
  handIndex: number,
  altExertUid?: string,
  decomposeUid?: string
): { ok: boolean; reason?: string } {
  if (state.phase !== 'daylight') return { ok: false, reason: 'Not Daylight phase' };
  if (state.activePlayer !== pid) return { ok: false, reason: 'Wait for your turn' };
  const player = state.players[pid];
  const opp = state.players[otherPlayer(pid)];
  const defId = player.hand[handIndex];
  if (!defId) return { ok: false, reason: 'Invalid card' };
  const def = cardDef(defId);

  if (!canSatisfyPlayPrereq(state, pid, def)) {
    return { ok: false, reason: def.reqLabel };
  }

  if (def.kind === 'Plant') {
    if (player.plantsPlayedThisGen >= player.maxPlantsThisGen) {
      return { ok: false, reason: 'Already cultivated Flora this Gen' };
    }
    return { ok: true };
  }

  let effectiveManaCost = def.manaCost;
  if (def.id === 'crushing_depth' && decomposeUid) {
    const sac = player.board.find(
      u =>
        u.uid === decomposeUid &&
        !u.isWasteland &&
        !u.parasiteFor &&
        u.location.zone === 'home' &&
        (cardDef(u.defId).kind === 'Prey' || cardDef(u.defId).kind === 'Predator')
    );
    if (!sac) return { ok: false, reason: 'Invalid creature to Decompose' };
    effectiveManaCost = Math.max(0, effectiveManaCost - 2);
  } else if (def.altExertCost) {
    const hasEligible = player.board.some(
      u =>
        !u.isWasteland &&
        !u.parasiteFor &&
        isOrganismActive(state, u) &&
        !u.exerted &&
        !u.acclimating &&
        cardDef(u.defId).kind === def.altExertCost!.creatureKind &&
        cardDef(u.defId).aspects.some(a => def.altExertCost!.aspects.includes(a)) &&
        (!altExertUid || u.uid === altExertUid)
    );
    if (def.altExertCost.mandatory && !hasEligible) {
      return { ok: false, reason: `Needs Ready ${def.altExertCost.aspects.join('/')} ${def.altExertCost.creatureKind}` };
    }
    if (altExertUid && hasEligible) {
      effectiveManaCost = Math.max(0, effectiveManaCost - def.altExertCost.discount);
    }
  }

  const payment = findManaPayment(player, effectiveManaCost, def.aspectPips, def.anyOfPip, state);
  if (!payment) return { ok: false, reason: `Need ${effectiveManaCost} Energy (${def.aspectPips.join('') || 'any'})` };

  if (def.kind === 'Prey' || def.kind === 'Predator') {
    if (isApexDisplaceCard(def)) {
      const displaceCands = findDisplaceCandidates(state, pid, defId);
      if (displaceCands.length === 0) {
        return { ok: false, reason: `Apex Displace: need a friendly ${def.kind} to Displace (${def.reqLabel})` };
      }
    } else {
      const hosts = findValidHostUids(state, pid, defId);
      const displaceCands = hasDisplaceKeyword(def) ? findDisplaceCandidates(state, pid, defId) : [];
      if (!hosts && displaceCands.length === 0) {
        return { ok: false, reason: `No open Food Socket (${def.reqLabel})` };
      }
    }
  }

  if (def.id === 'flash_heat' || def.id === 'wildfire_regrowth') {
    const healthyPlants = player.board.filter(u => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed);
    if (healthyPlants.length === 0) return { ok: false, reason: 'Need a Healthy Plant to Stress' };
  }

  if (def.id === 'glacier_seal') {
    const hasUnlocked = state.activeNiches.some(id => !isNicheLocked(state, id));
    if (!hasUnlocked) return { ok: false, reason: 'No unlocked active Niche to Seal' };
  }

  if (def.id === 'snap_freeze') {
    const hasOppPlant = opp.board.some(u => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed);
    if (!hasOppPlant) {
      return { ok: false, reason: 'Need a rival Healthy Plant to Parch' };
    }
  }

  return { ok: true };
}

/** Checks whether an `Ambush` creature in hand can be played face-down straight into a Niche! */
export function canAmbushFromHand(
  state: GameState,
  pid: PlayerId,
  handIndex: number
): { ok: boolean; reason?: string } {
  if (state.phase !== 'daylight') return { ok: false, reason: 'Not Daylight' };
  if (state.activePlayer !== pid) return { ok: false, reason: 'Not your turn' };
  if (state.activeNiches.length === 0) return { ok: false, reason: 'No active Niches this Gen' };
  const player = state.players[pid];
  const defId = player.hand[handIndex];
  if (!defId) return { ok: false, reason: 'Invalid card' };
  const def = cardDef(defId);
  if (isPolarBlizzardActive(state) && !isWeatheredDef(def)) {
    return { ok: false, reason: 'Blocked by Polar Blizzard' };
  }
  if (!def.keywords.includes('Ambush')) return { ok: false, reason: 'Card does not have Ambush' };
  const payment = findManaPayment(player, def.manaCost, def.aspectPips, def.anyOfPip, state);
  if (!payment) return { ok: false, reason: `Need ${def.manaCost} Energy` };
  const hosts = findValidHostUids(state, pid, defId);
  if (!hosts) {
    return {
      ok: false,
      reason: `Needs open ${def.foodReq.kind === 'prey' ? 'Prey' : 'Plant'} socket(s) to dock Ambush`,
    };
  }
  return { ok: true };
}

// ===== STRESS, PARCH, PARASITE, CLEANSE & BIOMASS HELPERS =====

function awardBiomass(state: GameState, pid: PlayerId, amount: number, reason: string, sink?: DuskBiomassGain[]): void {
  if (amount <= 0) return;
  state.players[pid].biomass += amount;
  sink?.push({ player: pid, amount, source: reason });
  addLog(state, `${state.players[pid].name} gained +${amount} Biomass (${reason}) → ${state.players[pid].biomass}/${state.biomassGoal}!`);
}

function siphonBiomass(state: GameState, thief: PlayerId, amount: number, reason: string, sink?: DuskBiomassGain[]): void {
  const victim = otherPlayer(thief);
  const stolen = Math.min(amount, state.players[victim].biomass);
  state.players[victim].biomass = Math.max(0, state.players[victim].biomass - stolen);
  state.players[thief].biomass += amount;
  sink?.push({ player: thief, amount, source: stolen > 0 ? `${reason} (stole ${stolen})` : reason });
  addLog(state, `${state.players[thief].name} siphoned +${amount} Biomass (${reason})!`);
}

/** Helper to flip a dying Creature face-down onto its owner's Flora row as Fodder (0E · 1◇ Neutral Socket). */
function spawnFodderOnBoard(state: GameState, owner: PlayerId): BoardOrganism {
  const fodder: BoardOrganism = {
    uid: makeUid('fodder_patch', state),
    defId: 'fodder_patch',
    owner,
    hostUids: [],
    isWasteland: true,
    pitchKind: 'fodder',
    stressed: false,
    exerted: false,
    acclimating: false,
    tempForage: 0,
    tempThreat: 0,
    location: { zone: 'home' },
  };
  state.players[owner].board.push(fodder);
  return fodder;
}

/**
 * v0.14 True Creature Death -> Guaranteed Fodder Creation (0E · 1◇):
 * Removes a dying Creature (Double-Stress, self-sacrifice, or starved Parasite — NOT Displace or Bounce!),
 * flips it onto its owner's Flora row as Fodder, starves any Parasites on it, and unanchors dependents.
 */
function killCreatureToFodder(state: GameState, boardOwner: PlayerId, uid: string, reason: string): BoardOrganism | null {
  const board = state.players[boardOwner].board;
  const idx = board.findIndex(u => u.uid === uid);
  if (idx === -1) return null;
  const [dying] = board.splice(idx, 1);
  const def = cardDef(dying.defId);
  const realOwner = dying.parasiteFor ?? boardOwner;

  // Starve any Parasites that were docked on this dying Creature
  purgeParasitesOnHost(state, boardOwner, uid, `${def.name} died`);

  // Any dependents docked on `uid` lose this host link and become Dormant / pulled Home
  for (const dep of board) {
    if (dep.hostUids.includes(uid)) {
      dep.hostUids = dep.hostUids.filter(id => id !== uid);
      if (dep.location.zone !== 'home' && isOrganismDormant(state, dep)) {
        dep.location = { zone: 'home' };
        dep.faceDown = false;
      }
    }
  }

  // Flip the dead Creature onto its owner's Flora row as Fodder (0E · 1◇ Neutral Socket)
  spawnFodderOnBoard(state, realOwner);
  syncConstructedNiches(state);
  addLog(state, `💀 ${def.name} (${state.players[realOwner].name}) died (${reason}) → flipped into Fodder (0E · 1◇)!`);
  return dying;
}

/** v0.5 Ecological Parasite Counterplay: when a host becomes Stressed or leaves play, any Parasites docked on it starve & die -> Fodder! */
function purgeParasitesOnHost(state: GameState, hostOwner: PlayerId, hostUid: string, reason: string): string[] {
  const board = state.players[hostOwner].board;
  const detachedNames: string[] = [];
  for (let i = board.length - 1; i >= 0; i--) {
    const p = board[i];
    if (p.parasiteFor && p.hostUids.includes(hostUid)) {
      board.splice(i, 1);
      const pDef = cardDef(p.defId);
      // v0.14 Starved Parasite is True Death -> flips into Fodder on its owner's Flora row!
      spawnFodderOnBoard(state, p.parasiteFor);
      detachedNames.push(pDef.name);
      addLog(state, `💀 ${pDef.name} starved (${reason}) → flipped into Fodder on ${state.players[p.parasiteFor].name}'s board!`);
    }
  }
  return detachedNames;
}

/** v0.5 Cleanse helper: heals 1 Stressed organism (Predator -> Prey -> Plant) OR purges 1 Parasite off `pid`'s board! */
function cleanseOneOrganism(state: GameState, pid: PlayerId): string | null {
  const p = state.players[pid];
  const stressedList = p.board
    .filter(u => !u.parasiteFor && u.stressed)
    .sort((a, b) => {
      const rank = (u: BoardOrganism) => (cardDef(u.defId).kind === 'Predator' ? 0 : cardDef(u.defId).kind === 'Prey' ? 1 : 2);
      return rank(a) - rank(b);
    });
  if (stressedList[0]) {
    stressedList[0].stressed = false;
    stressedList[0].duskStressedSkipNextDawn = false;
    syncConstructedNiches(state);
    return `Cleansed ${cardDef(stressedList[0].defId).name}`;
  }
  const parasiteIdx = p.board.findIndex(u => Boolean(u.parasiteFor));
  if (parasiteIdx !== -1) {
    const [par] = p.board.splice(parasiteIdx, 1);
    const pDef = cardDef(par.defId);
    if (par.parasiteFor && !pDef.isToken) {
      state.players[par.parasiteFor].discardPile.push(par.defId);
    }
    return `Purged ${pDef.name}`;
  }
  return null;
}

/** Removes an organism from play to its owner's discard pile (Decompose, e.g., Displace), freeing its host's socket and detaching any Parasites. */
function decomposeOrganism(state: GameState, owner: PlayerId, uid: string, reason: string): BoardOrganism | null {
  const p = state.players[owner];
  const idx = p.board.findIndex(u => u.uid === uid);
  if (idx === -1) return null;
  const [removed] = p.board.splice(idx, 1);
  const def = cardDef(removed.defId);
  const discardOwner = removed.parasiteFor ?? owner;
  if (!removed.isWasteland && !def.isToken) {
    state.players[discardOwner].discardPile.push(removed.defId);
  }
  purgeParasitesOnHost(state, owner, uid, `${def.name} decomposed`);
  // Any dependents docked on `uid` lose this host link and become unanchored/Dormant
  for (const dep of p.board) {
    if (dep.hostUids.includes(uid)) {
      dep.hostUids = dep.hostUids.filter(id => id !== uid);
      if (dep.location.zone !== 'home' && isOrganismDormant(state, dep)) {
        dep.location = { zone: 'home' };
        dep.faceDown = false;
      }
    }
  }
  syncConstructedNiches(state);
  addLog(state, `${def.name} (${p.name}) decomposed (${reason}).`);
  return removed;
}

/** v0.5/v0.14 Plant Trap: Parches target Plant — Weathered Plants resist; Exerted Plants Stress immediately; Ready Plants arm a Parched trap! */
function parchPlant(
  state: GameState,
  plant: BoardOrganism,
  reason: string
): { stressedNow: boolean; parchedArmed: boolean; weatheredBlocked: boolean } {
  if (plant.stressed || plant.isWasteland || plant.parasiteFor) {
    return { stressedNow: false, parchedArmed: false, weatheredBlocked: false };
  }
  const def = cardDef(plant.defId);
  if (isWeatheredDef(def)) {
    addLog(state, `${def.name} (${state.players[plant.owner].name}) resisted ${reason} (Weathered)!`);
    return { stressedNow: false, parchedArmed: false, weatheredBlocked: true };
  }
  if (plant.exerted) {
    const res = applyStressDetailed(state, plant, `${reason} (Exerted)`, true);
    return { stressedNow: res.applied, parchedArmed: false, weatheredBlocked: false };
  }
  plant.parched = true;
  addLog(state, `${def.name} (${state.players[plant.owner].name}) became Parched (${reason} — Stresses if Exerted this Gen)!`);
  return { stressedNow: false, parchedArmed: true, weatheredBlocked: false };
}

function applyStressDetailed(
  state: GameState,
  unit: BoardOrganism,
  reason: string,
  isDaylight = true
): { applied: boolean; diedToFodder: boolean } {
  if (unit.isWasteland || unit.parasiteFor) return { applied: false, diedToFodder: false };
  const def = cardDef(unit.defId);

  // v0.14 Double-Stress Natural Death: Stressing an already-Stressed CREATURE kills it -> Fodder (0E · 1◇)!
  // Plants NEVER die from Stress (they remain Stressed and regrow at Dawn).
  if (unit.stressed) {
    if (def.kind === 'Plant') return { applied: false, diedToFodder: false };
    killCreatureToFodder(state, unit.owner, unit.uid, `Double-Stress: ${reason}`);
    return { applied: true, diedToFodder: true };
  }

  unit.stressed = true;
  unit.exerted = false;
  unit.parched = false;

  // v0.5 Dusk Stress Persistence: Creatures Stressed at Dusk skip the immediate Dawn so they stay Stressed for 1 full Generation!
  if (!isDaylight && def.kind !== 'Plant') {
    unit.duskStressedSkipNextDawn = true;
  }

  if (isDaylight && unit.location.zone !== 'home') {
    unit.location = { zone: 'home' };
    unit.faceDown = false;
  }

  // v0.5 Ecological Parasite Counterplay: stressing a host immediately starves & kills any Parasites docked on it -> Fodder!
  purgeParasitesOnHost(state, unit.owner, unit.uid, `${def.name} became Stressed`);

  // If a lower host got Stressed during Daylight, pull any newly Dormant dependents out of Niches!
  if (isDaylight) {
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      for (const dep of state.players[pid].board) {
        if (dep.location.zone !== 'home' && isOrganismDormant(state, dep)) {
          dep.location = { zone: 'home' };
          dep.faceDown = false;
          addLog(state, `${cardDef(dep.defId).name} lost its Food Link and became Dormant!`);
        }
      }
    }
    syncConstructedNiches(state);
  }

  // Prickly Pear Cluster triggers +1 Arid Energy when Stressed during Daylight!
  if (isDaylight && unit.defId === 'prickly_pear') {
    state.players[unit.owner].bonusMana.A += 1;
    addLog(state, `Prickly Pear Cluster triggered (+1 Arid Energy) when Stressed!`);
  }
  // v0.13 Venus Flytrap passive (1/Gen): when a rival creature is Stressed in Daylight, gain +1C Energy!
  if (isDaylight && def.kind !== 'Plant') {
    const rival = state.players[otherPlayer(unit.owner)];
    for (const plant of rival.board) {
      if (plant.defId === 'venus_flytrap' && !plant.stressed && !plant.flytrapTriggeredThisGen) {
        plant.flytrapTriggeredThisGen = true;
        rival.bonusMana.C += 1;
        addLog(state, `Venus Flytrap (${rival.name}) digested Stressed rival ${def.name} (+1C Energy)!`);
      }
    }
  }
  addLog(state, `${def.name} (${state.players[unit.owner].name}) became Stressed (${reason}).`);
  return { applied: true, diedToFodder: false };
}

function applyStress(state: GameState, unit: BoardOrganism, reason: string, isDaylight = true): boolean {
  return applyStressDetailed(state, unit, reason, isDaylight).applied;
}

// ===== NICHE EVALUATION (FORAGE VS. THREAT) =====

export function getSlotOccupants(state: GameState, nicheId: string, slotId: string): BoardOrganism[] {
  const all = [...state.players.p1.board, ...state.players.p2.board];
  return all.filter(
    u => !u.stressed && !u.parasiteFor && u.location.zone === 'niche' && u.location.nicheId === nicheId && u.location.slotId === slotId
  );
}

export function hasPredatorInNiche(state: GameState, pid: PlayerId, nicheId: string): boolean {
  return state.players[pid].board.some(
    u =>
      !u.stressed &&
      !u.isWasteland &&
      !u.parasiteFor &&
      u.location.zone === 'niche' &&
      u.location.nicheId === nicheId &&
      cardDef(u.defId).kind === 'Predator'
  );
}

export function canCommitToSlot(
  state: GameState,
  pid: PlayerId,
  creature: BoardOrganism,
  niche: NicheDef,
  slot: NicheSlotDef
): { ok: boolean; reason?: string } {
  if (creature.isWasteland) return { ok: false, reason: 'Wastelands cannot Contest' };
  if (creature.parasiteFor) return { ok: false, reason: 'Parasites cannot Contest Niches' };
  const def = cardDef(creature.defId);
  if (creature.stressed) return { ok: false, reason: 'Creature is Stressed' };
  if (creature.acclimating) return { ok: false, reason: 'Acclimating (enters ready next Dawn)' };
  if (isOrganismDormant(state, creature)) return { ok: false, reason: 'Food Link snapped (Dormant)' };
  if (def.kind !== 'Prey' && def.kind !== 'Predator') return { ok: false, reason: 'Only Creatures can Contest' };
  if (creature.location.zone !== 'home') return { ok: false, reason: 'Already Committed' };
  if (isNicheLocked(state, niche.id)) return { ok: false, reason: 'Niche is Sealed by Glacier Seal' };
  if (isSlotLocked(state, niche.id, slot.id)) return { ok: false, reason: 'Slot is Frozen by Snap Freeze' };
  if (def.kind === 'Predator' && !def.keywords.includes('Pack') && hasPredatorInNiche(state, pid, niche.id)) {
    return { ok: false, reason: 'Territorial limit: max 1 Predator per Niche (unless Pack)' };
  }
  if (slot.role !== 'Any' && slot.role !== def.kind) {
    return { ok: false, reason: `Slot requires ${slot.role}` };
  }
  const occupants = getSlotOccupants(state, niche.id, slot.id);
  if (occupants.length >= slot.max) {
    return { ok: false, reason: 'Named Slot is locked' };
  }
  return { ok: true };
}

export function canAmbushIntoSlot(
  state: GameState,
  defId: string,
  niche: NicheDef,
  slot: NicheSlotDef,
  pid?: PlayerId
): { ok: boolean; reason?: string } {
  const def = cardDef(defId);
  if (isPolarBlizzardActive(state) && !isWeatheredDef(def)) {
    return { ok: false, reason: 'Blocked by Polar Blizzard' };
  }
  if (isNicheLocked(state, niche.id)) return { ok: false, reason: 'Niche is Sealed by Glacier Seal' };
  if (isSlotLocked(state, niche.id, slot.id)) return { ok: false, reason: 'Slot is Frozen by Snap Freeze' };
  if (pid && def.kind === 'Predator' && !def.keywords.includes('Pack') && hasPredatorInNiche(state, pid, niche.id)) {
    return { ok: false, reason: 'Territorial limit: max 1 Predator per Niche (unless Pack)' };
  }
  if (slot.role !== 'Any' && slot.role !== def.kind) {
    return { ok: false, reason: `Slot requires ${slot.role}` };
  }
  const occupants = getSlotOccupants(state, niche.id, slot.id);
  if (occupants.length >= slot.max) {
    return { ok: false, reason: 'Named Slot is locked' };
  }
  return { ok: true };
}

function getEffectiveSlotForageBonus(
  state: GameState,
  slot: NicheSlotDef | undefined,
  def: CardDefinition,
  rivalHasArcherfish: boolean
): number {
  if (!slot || def.kind !== 'Prey') return 0;
  if ((isPolarBlizzardActive(state) && !isWeatheredDef(def)) || rivalHasArcherfish) return 0;
  let bonus = slot.bonusForage ?? 0;
  if (slot.aspectBonusForage && def.aspects.some(a => slot.aspectBonusForage!.aspects.includes(a))) {
    bonus += slot.aspectBonusForage.bonus;
  }
  return bonus;
}

function getEffectiveSlotThreatBonus(state: GameState, slot: NicheSlotDef | undefined, def: CardDefinition): number {
  if (!slot || def.kind !== 'Predator') return 0;
  if (isPolarBlizzardActive(state) && !isWeatheredDef(def)) return 0;
  return slot.bonusThreat ?? 0;
}

/** Counts active Sea Lamprey Parasites attached to a Prey (-1 Forage each!). */
export function getLampreyPenalty(state: GameState, owner: PlayerId, preyUid: string): number {
  return state.players[owner].board.filter(
    p => p.defId === 'sea_lamprey' && Boolean(p.parasiteFor) && !p.stressed && p.hostUids.includes(preyUid)
  ).length;
}

export function getGorgeValue(def: CardDefinition): number {
  if (def.keywords.includes('Gorge 2')) return 2;
  if (def.keywords.includes('Gorge 1')) return 1;
  return 0;
}

/**
 * v0.6 Margin Sweep + Shared Grazing + Carrying Capacity:
 * - Strictly higher surviving Forage wins Utility Bounty & Margin Sweep (tie = null winner, even split).
 * - Every player's Pool harvest is strictly capped by their surviving Effective Forage (Carrying Capacity).
 * - Winner sweeps 1 Biomass per point of Lead (Margin = fW - fL) first.
 * - Remaining Pool splits round-robin (+1 each, Winner first) until empty or Carrying Capacity reached.
 */
export function computeNichePoolSplit(
  pool: number,
  p1Forage: number,
  p2Forage: number
): {
  winner: PlayerId | null;
  margin: number;
  poolHarvest: Record<PlayerId, number>;
  marginSweep: Record<PlayerId, number>;
  sharedGrazing: Record<PlayerId, number>;
  unharvestedPool: number;
} {
  const f1 = Math.max(0, p1Forage);
  const f2 = Math.max(0, p2Forage);
  const poolHarvest: Record<PlayerId, number> = { p1: 0, p2: 0 };
  const marginSweep: Record<PlayerId, number> = { p1: 0, p2: 0 };
  const sharedGrazing: Record<PlayerId, number> = { p1: 0, p2: 0 };

  if (f1 === 0 && f2 === 0) {
    return { winner: null, margin: 0, poolHarvest, marginSweep, sharedGrazing, unharvestedPool: pool };
  }

  // Exact Tie (>0F each): no Margin Sweep, no Utility Bounty; split Shared Grazing evenly (capped by Forage)!
  if (f1 === f2) {
    const each = Math.min(f1, Math.floor(pool / 2));
    sharedGrazing.p1 = each;
    sharedGrazing.p2 = each;
    poolHarvest.p1 = each;
    poolHarvest.p2 = each;
    return {
      winner: null,
      margin: 0,
      poolHarvest,
      marginSweep,
      sharedGrazing,
      unharvestedPool: Math.max(0, pool - each * 2),
    };
  }

  const wPid: PlayerId = f1 > f2 ? 'p1' : 'p2';
  const lPid: PlayerId = otherPlayer(wPid);
  const fW = wPid === 'p1' ? f1 : f2;
  const fL = lPid === 'p1' ? f1 : f2;
  const margin = fW - fL;

  let rem = pool;

  // Step 1: Margin Sweep (1 Biomass per point of Lead, capped by Pool and Winner Carrying Capacity)
  const sweep = Math.min(rem, margin, fW);
  marginSweep[wPid] = sweep;
  poolHarvest[wPid] += sweep;
  rem -= sweep;

  // Step 2: Shared Grazing (round-robin +1 Winner -> +1 Runner-Up while Pool remains & under Carrying Capacity)
  while (rem > 0) {
    let dealt = false;
    if (rem > 0 && poolHarvest[wPid] < fW) {
      sharedGrazing[wPid] += 1;
      poolHarvest[wPid] += 1;
      rem -= 1;
      dealt = true;
    }
    if (rem > 0 && poolHarvest[lPid] < fL) {
      sharedGrazing[lPid] += 1;
      poolHarvest[lPid] += 1;
      rem -= 1;
      dealt = true;
    }
    if (!dealt) break;
  }

  return {
    winner: wPid,
    margin,
    poolHarvest,
    marginSweep,
    sharedGrazing,
    unharvestedPool: rem,
  };
}

export function evaluateNiche(state: GameState, nicheId: string, revealHidden: boolean): NicheEvaluation {
  const niche = NICHES[nicheId];
  const scores: Record<PlayerId, NicheEvaluation['p1']> = {
    p1: {
      forage: 0,
      threat: 0,
      unshieldedThreat: 0,
      effectiveForage: 0,
      overwhelmed: false,
      overwhelmedPreyCount: 0,
      preyBreakdowns: {},
      unitUids: [],
      poolHarvest: 0,
      marginSweepBio: 0,
      sharedGrazingBio: 0,
      gorgeBio: 0,
      scavengeBio: 0,
    },
    p2: {
      forage: 0,
      threat: 0,
      unshieldedThreat: 0,
      effectiveForage: 0,
      overwhelmed: false,
      overwhelmedPreyCount: 0,
      preyBreakdowns: {},
      unitUids: [],
      poolHarvest: 0,
      marginSweepBio: 0,
      sharedGrazingBio: 0,
      gorgeBio: 0,
      scavengeBio: 0,
    },
  };

  const droughtActiveBy: Record<PlayerId, boolean> = {
    p1: state.activeWeather.some(w => w.defId === 'scorching_drought' && w.owner === 'p1'),
    p2: state.activeWeather.some(w => w.defId === 'scorching_drought' && w.owner === 'p2'),
  };
  const monsoonActiveBy: Record<PlayerId, boolean> = {
    p1: state.activeWeather.some(w => w.defId === 'monsoon_flood' && w.owner === 'p1'),
    p2: state.activeWeather.some(w => w.defId === 'monsoon_flood' && w.owner === 'p2'),
  };

  // Pre-scan visible units in this Niche for Archerfish, Leafcutter count, Hippo defensiveThreat, and Musk Ox Phalanx
  const visibleInNiche: Record<PlayerId, BoardOrganism[]> = { p1: [], p2: [] };
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    for (const u of state.players[pid].board) {
      if (u.stressed || u.parasiteFor || u.location.zone !== 'niche' || u.location.nicheId !== nicheId) continue;
      scores[pid].unitUids.push(u.uid);
      if (u.faceDown && !revealHidden) continue;
      visibleInNiche[pid].push(u);
    }
  }

  const hasArcherfish: Record<PlayerId, boolean> = {
    p1: visibleInNiche.p1.some(u => u.defId === 'archerfish'),
    p2: visibleInNiche.p2.some(u => u.defId === 'archerfish'),
  };
  const preyCount: Record<PlayerId, number> = {
    p1: visibleInNiche.p1.filter(u => cardDef(u.defId).kind === 'Prey').length,
    p2: visibleInNiche.p2.filter(u => cardDef(u.defId).kind === 'Prey').length,
  };

  const defensiveShield: Record<PlayerId, number> = { p1: 0, p2: 0 };
  const scareReduction: Record<PlayerId, number> = { p1: 0, p2: 0 };
  const preyRawList: Record<PlayerId, Array<{ uid: string; defId: string; rawForage: number; immuneToScare: boolean; braced: number }>> = {
    p1: [],
    p2: [],
  };

  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const opp = otherPlayer(pid);
    for (const u of visibleInNiche[pid]) {
      const def = cardDef(u.defId);
      const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);

      const slotF = getEffectiveSlotForageBonus(state, slot, def, hasArcherfish[opp]);
      const slotT = getEffectiveSlotThreatBonus(state, slot, def);
      const weatherF = droughtActiveBy[pid] && def.kind === 'Prey' && def.aspects.includes('A') ? 1 : 0;
      const lampreyPenalty = def.kind === 'Prey' ? getLampreyPenalty(state, pid, u.uid) : 0;

      const rawF = Math.max(0, (def.forage ?? 0) + u.tempForage + slotF + weatherF - lampreyPenalty);
      let t = (def.threat ?? 0) + u.tempThreat + slotT;
      if (u.doubleThreatThisDusk) t *= 2;

      if (def.kind === 'Prey') {
        const immune = Boolean(slot?.immuneToScare || u.defId === 'axolotl_matriarch');
        preyRawList[pid].push({ uid: u.uid, defId: u.defId, rawForage: rawF, immuneToScare: immune, braced: getBracedValue(u) });
        scores[pid].forage += rawF;
        if (def.defensiveThreat) {
          defensiveShield[pid] += def.defensiveThreat;
        }
        if (u.defId === 'musk_ox_phalanx') {
          scareReduction[pid] += 1;
        }
      }
      scores[pid].threat += Math.max(0, t);
    }
  }

  // v0.4/v0.14 Apex Standoff & Per-Prey AoE Scare (with Braced X Threat Shield!):
  // 1) Predators clash (Winner Threat - Loser Threat - Defensive Shields = Breakthrough AoE Threat).
  // 2) Breakthrough Threat subtracts from EACH opposing Prey individually, reduced by that Prey's Braced X!
  // 3) Only Prey whose individual Forage drops to 0 are Overwhelmed (Hunted)!
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const opp = otherPlayer(pid);
    const breakthrough = Math.max(
      0,
      scores[opp].threat - scores[pid].threat - defensiveShield[pid] - scareReduction[pid]
    );
    scores[pid].unshieldedThreat = breakthrough;

    let effSum = 0;
    let overwhelmedCount = 0;
    for (const item of preyRawList[pid]) {
      const monsoonDrop = monsoonActiveBy[pid] && item.rawForage >= 3 ? 1 : 0;
      const preBracedScare = item.immuneToScare ? 0 : Math.max(0, breakthrough - monsoonDrop);
      const bracedBlocked = item.immuneToScare ? 0 : Math.min(preBracedScare, item.braced);
      const scareApplied = Math.max(0, preBracedScare - bracedBlocked);
      const effF = Math.max(0, item.rawForage - scareApplied);
      const isOverwhelmed = !item.immuneToScare && item.rawForage > 0 && effF === 0;
      scores[pid].preyBreakdowns[item.uid] = {
        uid: item.uid,
        rawForage: item.rawForage,
        effectiveForage: effF,
        scareApplied,
        overwhelmed: isOverwhelmed,
        immuneToScare: item.immuneToScare,
        ...(bracedBlocked > 0 ? { bracedBlocked } : {}),
      };
      effSum += effF;
      if (isOverwhelmed) overwhelmedCount += 1;
    }
    scores[pid].effectiveForage = effSum;
    scores[pid].overwhelmedPreyCount = overwhelmedCount;
    scores[pid].overwhelmed = overwhelmedCount > 0;
  }

  // v0.6 Margin Sweep + Shared Grazing + Carrying Capacity + Gorge / Scavenge!
  const split = computeNichePoolSplit(niche.biomassPool, scores.p1.effectiveForage, scores.p2.effectiveForage);
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    scores[pid].poolHarvest = split.poolHarvest[pid];
    scores[pid].marginSweepBio = split.marginSweep[pid];
    scores[pid].sharedGrazingBio = split.sharedGrazing[pid];

    for (const item of preyRawList[pid]) {
      const bd = scores[pid].preyBreakdowns[item.uid];
      if (!bd || bd.effectiveForage <= 0) continue;
      const def = cardDef(item.defId);
      if (split.winner === pid) {
        scores[pid].gorgeBio += getGorgeValue(def);
      } else if (def.keywords.includes('Scavenge')) {
        scores[pid].scavengeBio += 1;
      }
    }
  }

  return {
    nicheId,
    p1: scores.p1,
    p2: scores.p2,
    winner: split.winner,
    margin: split.margin,
    unharvestedPool: split.unharvestedPool,
  };
}

// ===== TURN & PHASE TRANSITIONS =====

function advanceTurn(state: GameState): void {
  const cur = state.activePlayer;
  const opp = otherPlayer(cur);
  if (state.players.p1.passed && state.players.p2.passed) {
    beginDuskOrResolve(state);
    return;
  }
  if (!state.players[opp].passed) {
    state.activePlayer = opp;
  } else {
    state.activePlayer = cur;
  }
}

function getDriftingUnits(state: GameState, pid: PlayerId): BoardOrganism[] {
  return state.players[pid].board.filter(u => !u.stressed && !u.parasiteFor && u.location.zone === 'drift');
}

function collectShelteredUids(state: GameState): Set<string> {
  const uids = new Set<string>();
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    for (const u of state.players[pid].board) {
      if (
        !u.isWasteland &&
        !u.parasiteFor &&
        !u.stressed &&
        !isOrganismDormant(state, u) &&
        u.location.zone === 'home' &&
        (cardDef(u.defId).kind === 'Prey' || cardDef(u.defId).kind === 'Predator')
      ) {
        uids.add(u.uid);
      }
    }
  }
  return uids;
}

function countShelteredCreatures(state: GameState, pid: PlayerId): number {
  return state.players[pid].board.filter(
    u =>
      !u.isWasteland &&
      !u.parasiteFor &&
      !u.stressed &&
      !isOrganismDormant(state, u) &&
      u.location.zone === 'home' &&
      (cardDef(u.defId).kind === 'Prey' || cardDef(u.defId).kind === 'Predator')
  ).length;
}

function beginDuskOrResolve(state: GameState): void {
  if (state.activeNiches.length === 0) {
    const startP1 = state.players.p1.biomass;
    const startP2 = state.players.p2.biomass;
    const sheltered: Record<PlayerId, number> = {
      p1: countShelteredCreatures(state, 'p1'),
      p2: countShelteredCreatures(state, 'p2'),
    };
    const shelteredUids = collectShelteredUids(state);
    const report: DuskReport = {
      generation: state.generation,
      reveals: [],
      weatherEvents: [],
      niches: [],
      biomassGains: [],
      census: {
        p1Biomass: startP1,
        p2Biomass: startP2,
        p1Delta: 0,
        p2Delta: 0,
        biomassGoal: state.biomassGoal,
        winner: null,
        winReason: null,
      },
      dawnEvents: [],
    };
    runCensusAndAdvanceDawn(state, report, startP1, startP2, sheltered, shelteredUids);
    return;
  }
  const p1Drift = getDriftingUnits(state, 'p1');
  const p2Drift = getDriftingUnits(state, 'p2');
  if (p1Drift.length > 0 || p2Drift.length > 0) {
    state.phase = 'dusk_drift';
    state.activePlayer = p1Drift.length > 0 ? 'p1' : 'p2';
    addLog(state, `Dusk begins — assign Drifting Creatures from Currents to Niches!`);
    return;
  }
  resolveDuskAndCensus(state);
}

function applyDuskStressWithAdaptations(
  state: GameState,
  unit: BoardOrganism,
  reason: string,
  biomassGains: DuskBiomassGain[]
): boolean {
  const hit = applyStress(state, unit, reason, false);
  if (!hit) return false;
  const def = cardDef(unit.defId);
  if (def.kind === 'Prey' || def.kind === 'Predator') {
    const rival = otherPlayer(unit.owner);
    const cordycepsCopies = (state.activeAdaptations ?? []).filter(
      a => a.owner === rival && a.defId === 'cordyceps_bloom'
    );
    for (const _copy of cordycepsCopies) {
      awardBiomass(state, rival, 1, 'Cordyceps Bloom Adaptation', biomassGains);
      state.players[rival].pendingBonusDawnMana = (state.players[rival].pendingBonusDawnMana ?? 0) + 1;
    }
  }
  return true;
}

function resolveDuskAndCensus(state: GameState): void {
  const startP1 = state.players.p1.biomass;
  const startP2 = state.players.p2.biomass;
  const reveals: DuskRevealEvent[] = [];
  const weatherEvents: string[] = [];
  const nicheReports: DuskNicheReport[] = [];
  const biomassGains: DuskBiomassGain[] = [];

  const droughtActiveBy: Record<PlayerId, boolean> = {
    p1: state.activeWeather.some(w => w.defId === 'scorching_drought' && w.owner === 'p1'),
    p2: state.activeWeather.some(w => w.defId === 'scorching_drought' && w.owner === 'p2'),
  };
  const monsoonActiveBy: Record<PlayerId, boolean> = {
    p1: state.activeWeather.some(w => w.defId === 'monsoon_flood' && w.owner === 'p1'),
    p2: state.activeWeather.some(w => w.defId === 'monsoon_flood' && w.owner === 'p2'),
  };

  // Snapshot all creatures entering each active Niche BEFORE Ambush/Weather Stress alters them
  const nichePreSteps: Record<string, NicheCombatStep[]> = {};
  const nicheUnitsMap: Record<string, Record<PlayerId, DuskNicheUnitSummary[]>> = {};
  for (const nicheId of state.activeNiches) {
    const niche = NICHES[nicheId];
    nichePreSteps[nicheId] = [];
    nicheUnitsMap[nicheId] = { p1: [], p2: [] };
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      for (const u of state.players[pid].board) {
        if (u.stressed || u.parasiteFor || u.location.zone !== 'niche' || u.location.nicheId !== nicheId) continue;
        const def = cardDef(u.defId);
        if (def.kind !== 'Prey' && def.kind !== 'Predator') continue;
        const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);
        const weatherF = droughtActiveBy[pid] && def.kind === 'Prey' && def.aspects.includes('A') ? 1 : 0;
        const slotF = getEffectiveSlotForageBonus(state, slot, def, false);
        const slotT = getEffectiveSlotThreatBonus(state, slot, def);
        const lampreyPen = def.kind === 'Prey' ? getLampreyPenalty(state, pid, u.uid) : 0;
        const initF =
          def.kind === 'Prey'
            ? Math.max(0, (def.forage ?? 0) + u.tempForage + slotF + weatherF - lampreyPen)
            : 0;
        const initT =
          def.kind === 'Predator'
            ? Math.max(0, ((def.threat ?? 0) + u.tempThreat + slotT) * (u.doubleThreatThisDusk ? 2 : 1))
            : 0;
        nicheUnitsMap[nicheId][pid].push({
          uid: u.uid,
          defId: u.defId,
          name: def.name,
          kind: def.kind,
          slotId: slot?.id ?? 'open',
          slotLabel: slot?.label ?? 'Open',
          forage: initF,
          threat: initT,
          initialForage: initF,
          initialThreat: initT,
          wasFaceDown: Boolean(u.faceDown),
          wasDrifting: u.driftChosenNicheId === nicheId,
          immuneToScare: Boolean(slot?.immuneToScare || u.defId === 'axolotl_matriarch'),
          protectedSlot: Boolean(slot?.protected),
          stressedBeforeEval: false,
          stressedAfter: false,
        });
      }
    }
  }

  // 1. Flip Ambush creatures (played from hand!) & record Drift drops
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const opp = otherPlayer(pid);
    for (const u of state.players[pid].board) {
      if (u.stressed || u.location.zone !== 'niche') continue;
      const nicheId = u.location.nicheId;
      const niche = NICHES[nicheId];
      const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);
      const slotLabel = slot?.label ?? 'Open Slot';
      const wasAmbush = Boolean(u.faceDown);
      const wasDrifting = u.driftChosenNicheId === nicheId;
      let revealNote: string | undefined;
      let targetUid: string | undefined;
      let targetDefId: string | undefined;
      let targetOwner: PlayerId | undefined;
      let forageDelta: number | undefined;
      let stressedTarget: boolean | undefined;
      let hardyBlocked: boolean | undefined;
      let bonusDawnDraw: number | undefined;

      if (wasAmbush) {
        u.faceDown = false;
        addLog(state, `${cardDef(u.defId).name} (${state.players[pid].name}) sprung its Ambush in ${niche.name}!`);
      }

      if (wasAmbush && u.defId === 'abyssal_anglerfish') {
        const oppPrey = state.players[opp].board
          .filter(x => !x.stressed && x.location.zone === 'niche' && x.location.nicheId === nicheId && cardDef(x.defId).kind === 'Prey')
          .sort((a, b) => (cardDef(b.defId).forage ?? 0) - (cardDef(a.defId).forage ?? 0));
        if (oppPrey[0]) {
          oppPrey[0].tempForage -= 2;
          targetUid = oppPrey[0].uid;
          targetDefId = oppPrey[0].defId;
          targetOwner = opp;
          forageDelta = -2;
          revealNote = `Ambushed ${cardDef(oppPrey[0].defId).name} (-2 Forage)`;
          addLog(state, `Abyssal Anglerfish ambushed ${cardDef(oppPrey[0].defId).name} (-2 Forage)!`);
        }
      }

      if (u.defId === 'giant_squid' && (wasAmbush || wasDrifting)) {
        const oppPreds = state.players[opp].board.filter(
          x =>
            !x.stressed &&
            x.location.zone === 'niche' &&
            x.location.nicheId === nicheId &&
            cardDef(x.defId).kind === 'Predator' &&
            (cardDef(x.defId).threat ?? 0) + x.tempThreat <= 3
        );
        if (oppPreds[0]) {
          targetUid = oppPreds[0].uid;
          targetDefId = oppPreds[0].defId;
          targetOwner = opp;
          if (applyDuskStressWithAdaptations(state, oppPreds[0], 'Giant Squid Dusk Ambush', biomassGains)) {
            stressedTarget = true;
            revealNote = `Ambushed & Stressed ${cardDef(oppPreds[0].defId).name}!`;
            const targetSummary = nicheUnitsMap[nicheId]?.[opp].find(s => s.uid === oppPreds[0].uid);
            if (targetSummary) {
              targetSummary.stressedBeforeEval = true;
              targetSummary.stressedAfter = true;
              targetSummary.stressReason = 'Giant Squid Ambush!';
              targetSummary.forage = 0;
              targetSummary.threat = 0;
            }
          } else {
            hardyBlocked = true;
            revealNote = `${cardDef(oppPreds[0].defId).name} shrugged off Giant Squid with Hardy!`;
          }
        }
      }

      if (wasAmbush) {
        reveals.push({
          owner: pid,
          defId: u.defId,
          kind: 'ambush_flip',
          nicheId,
          nicheName: niche.name,
          slotLabel,
          note: revealNote,
        });
        nichePreSteps[nicheId]?.push({
          type: 'ambush_flip',
          owner: pid,
          uid: u.uid,
          defId: u.defId,
          name: cardDef(u.defId).name,
          slotLabel,
          targetUid,
          targetDefId,
          targetOwner,
          forageDelta,
          stressedTarget,
          hardyBlocked,
          bonusDawnDraw,
          note: revealNote,
        });
      } else if (wasDrifting) {
        reveals.push({
          owner: pid,
          defId: u.defId,
          kind: 'drift_drop',
          nicheId,
          nicheName: niche.name,
          slotLabel,
          note: revealNote,
        });
        nichePreSteps[nicheId]?.push({
          type: 'drift_drop',
          owner: pid,
          uid: u.uid,
          defId: u.defId,
          name: cardDef(u.defId).name,
          slotLabel,
          targetUid,
          targetDefId,
          targetOwner,
          stressedTarget,
          hardyBlocked,
          note: revealNote,
        });
      }
    }
  }

  // 2. Active Sandstorm Weather (skips Arid and Weathered Prey!)
  for (const w of state.activeWeather) {
    if (w.defId === 'sandstorm') {
      for (const pid of ['p1', 'p2'] as PlayerId[]) {
        for (const u of [...state.players[pid].board]) {
          if (u.stressed || u.location.zone !== 'niche') continue;
          const def = cardDef(u.defId);
          if (def.kind !== 'Prey' || def.aspects.includes('A') || isWeatheredDef(def)) continue;
          const nicheId = u.location.nicheId;
          const slot = NICHES[nicheId].slots.find(s => s.id === (u.location as { slotId: string }).slotId);
          if (slot?.protected) continue;
          if ((def.forage ?? 0) + u.tempForage <= 2) {
            if (applyDuskStressWithAdaptations(state, u, 'Sandstorm', biomassGains)) {
              const note = `Sandstorm Stressed ${def.name} (${state.players[pid].name}) in ${NICHES[nicheId].name}.`;
              weatherEvents.push(note);
              const targetSummary = nicheUnitsMap[nicheId]?.[pid].find(s => s.uid === u.uid);
              if (targetSummary) {
                targetSummary.stressedBeforeEval = true;
                targetSummary.stressedAfter = true;
                targetSummary.stressReason = 'Sandstorm!';
                targetSummary.forage = 0;
              }
              nichePreSteps[nicheId]?.push({
                type: 'weather_hit',
                weatherDefId: w.defId,
                weatherName: w.name,
                weatherOwner: w.owner,
                targetUid: u.uid,
                targetDefId: u.defId,
                targetOwner: pid,
                stressed: true,
                note,
              });
            }
          }
        }
      }
    }
  }

  // 3. Evaluate every active Niche -> Deterministic Combat Script, Hunt Bounties, Harvest Payout & Hazard Stress!
  const turnOrder: [PlayerId, PlayerId] = [state.initiative, otherPlayer(state.initiative)];

  for (const nicheId of state.activeNiches) {
    const niche = NICHES[nicheId];
    const evalRes = evaluateNiche(state, nicheId, true);
    const combatSteps: NicheCombatStep[] = [...(nichePreSteps[nicheId] ?? [])];
    const sideUnits: Record<PlayerId, DuskNicheUnitSummary[]> = nicheUnitsMap[nicheId] ?? { p1: [], p2: [] };

    const activePreyBySide: Record<PlayerId, BoardOrganism[]> = { p1: [], p2: [] };
    const activePredsBySide: Record<PlayerId, BoardOrganism[]> = { p1: [], p2: [] };
    const immuneForageBySide: Record<PlayerId, number> = { p1: 0, p2: 0 };
    const preyTotalForageByUid = new Map<string, number>();

    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      for (const u of state.players[pid].board) {
        if (u.stressed || u.parasiteFor || u.location.zone !== 'niche' || u.location.nicheId !== nicheId) continue;
        const def = cardDef(u.defId);
        if (def.kind === 'Prey') activePreyBySide[pid].push(u);
        else if (def.kind === 'Predator') activePredsBySide[pid].push(u);
      }
    }

    const hasArcherfish: Record<PlayerId, boolean> = {
      p1: activePredsBySide.p1.some(u => u.defId === 'archerfish'),
      p2: activePredsBySide.p2.some(u => u.defId === 'archerfish'),
    };

    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      const opp = otherPlayer(pid);
      for (const u of [...activePreyBySide[pid], ...activePredsBySide[pid]]) {
        const def = cardDef(u.defId);
        const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);
        const slotF = getEffectiveSlotForageBonus(state, slot, def, hasArcherfish[opp]);
        const slotT = getEffectiveSlotThreatBonus(state, slot, def);
        const weatherF = droughtActiveBy[pid] && def.kind === 'Prey' && def.aspects.includes('A') ? 1 : 0;
        const lampreyPen = def.kind === 'Prey' ? getLampreyPenalty(state, pid, u.uid) : 0;
        const f =
          def.kind === 'Prey'
            ? Math.max(0, (def.forage ?? 0) + u.tempForage + slotF + weatherF - lampreyPen)
            : 0;
        const t =
          def.kind === 'Predator'
            ? Math.max(0, ((def.threat ?? 0) + u.tempThreat + slotT) * (u.doubleThreatThisDusk ? 2 : 1))
            : 0;

        const existing = sideUnits[pid].find(s => s.uid === u.uid);
        if (existing) {
          existing.forage = f;
          existing.threat = t;
        }
        if (def.kind === 'Prey') {
          preyTotalForageByUid.set(u.uid, f);
          if (slot?.immuneToScare || u.defId === 'axolotl_matriarch') {
            immuneForageBySide[pid] += f;
          }
        }
      }
    }

    // BEAT 2: Predator Apex Standoff (1v1 Threat Lunge + Clash + Clash Dominance Stress!)
    const runningThreat: Record<PlayerId, number> = { p1: 0, p2: 0 };
    const maxPreds = Math.max(activePredsBySide.p1.length, activePredsBySide.p2.length);
    for (let i = 0; i < maxPreds; i++) {
      for (const pid of turnOrder) {
        const u = activePredsBySide[pid][i];
        if (!u) continue;
        const def = cardDef(u.defId);
        const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);
        const baseThreat = def.threat ?? 0;
        const slotBonus = getEffectiveSlotThreatBonus(state, slot, def);
        const rawT = baseThreat + u.tempThreat + slotBonus;
        const doubled = Boolean(u.doubleThreatThisDusk);
        const totalThreatAdded = Math.max(0, doubled ? rawT * 2 : rawT);
        runningThreat[pid] += totalThreatAdded;
        combatSteps.push({
          type: 'predator_threat',
          owner: pid,
          uid: u.uid,
          defId: u.defId,
          name: def.name,
          slotLabel: slot?.label ?? 'Open',
          baseThreat,
          tempThreat: u.tempThreat,
          slotBonus,
          doubled,
          totalThreatAdded,
          newSideThreat: runningThreat[pid],
        });
      }
    }

    if (evalRes.p1.threat > 0 || evalRes.p2.threat > 0) {
      const p1Canceled = Math.max(0, evalRes.p1.threat - evalRes.p2.unshieldedThreat);
      const p2Canceled = Math.max(0, evalRes.p2.threat - evalRes.p1.unshieldedThreat);

      // Card-specific Clash Dominance Stress (losing Predator is unscathed by default;
      // Snow Leopard Stresses any losing rival Predator, Orca Pod Stresses when winning by 2+T!)
      let clashStress: Extract<NicheCombatStep, { type: 'predator_clash' }>['clashStress'];
      if (evalRes.p1.threat !== evalRes.p2.threat) {
        const clashWinner: PlayerId = evalRes.p1.threat > evalRes.p2.threat ? 'p1' : 'p2';
        const clashLoser = otherPlayer(clashWinner);
        const margin = Math.abs(evalRes.p1.threat - evalRes.p2.threat);
        const loserPred = activePredsBySide[clashLoser][0];
        if (loserPred) {
          const hasSnowLeopard = activePredsBySide[clashWinner].some(p => p.defId === 'snow_leopard');
          const hasOrcaDominance = margin >= 2 && activePredsBySide[clashWinner].some(p => p.defId === 'orca_pod');
          if (hasSnowLeopard || hasOrcaDominance) {
            const reason = hasSnowLeopard ? 'Snow Leopard Clash Dominance!' : 'Orca Pod Apex Clash (2+T)!';
            const hit = applyDuskStressWithAdaptations(state, loserPred, reason, biomassGains);
            const summary = sideUnits[clashLoser].find(s => s.uid === loserPred.uid);
            if (summary && hit) {
              summary.stressedAfter = true;
              summary.stressReason = 'Clash Defeat!';
            }
            clashStress = {
              attacker: clashWinner,
              defender: clashLoser,
              targetUid: loserPred.uid,
              targetName: cardDef(loserPred.defId).name,
              stressed: hit,
              hardyBlocked: !hit,
              reason,
            };
          }
        }
      }

      combatSteps.push({
        type: 'predator_clash',
        p1Threat: evalRes.p1.threat,
        p2Threat: evalRes.p2.threat,
        canceledThreat: Math.max(p1Canceled, p2Canceled),
        p1Unshielded: evalRes.p2.unshieldedThreat,
        p2Unshielded: evalRes.p1.unshieldedThreat,
        clashStress,
      });
    }

    // BEAT 3: AoE Scare Sweep across EACH Opposing Prey, Per-Prey Hunts & Flat Predator Hunt Bounty!
    const bountyNotes: string[] = [];
    const huntBioEarned: Record<PlayerId, number> = { p1: 0, p2: 0 };

    for (const attacker of turnOrder) {
      const defender = otherPlayer(attacker);
      const scareAmount = evalRes[defender].unshieldedThreat;
      const defPrey = activePreyBySide[defender];

      if (scareAmount > 0 && defPrey.length > 0) {
        const affectedPrey = defPrey.map(u => {
          const def = cardDef(u.defId);
          const bd = evalRes[defender].preyBreakdowns[u.uid];
          const rawF = bd?.rawForage ?? (preyTotalForageByUid.get(u.uid) ?? 0);
          const effF = bd?.effectiveForage ?? rawF;
          return {
            uid: u.uid,
            defId: u.defId,
            name: def.name,
            forageBefore: rawF,
            forageAfter: effF,
            overwhelmed: Boolean(bd?.overwhelmed),
            immune: Boolean(bd?.immuneToScare),
            ...(bd?.bracedBlocked ? { bracedBlocked: bd.bracedBlocked } : {}),
          };
        });
        combatSteps.push({
          type: 'scare_strike',
          attacker,
          defender,
          scareAmount,
          forageBefore: evalRes[defender].forage,
          forageAfter: evalRes[defender].effectiveForage,
          immuneForage: immuneForageBySide[defender],
          overwhelmed: evalRes[defender].overwhelmed,
          affectedPrey,
        });
      }

      const hasJellyShield = state.players[defender].board.some(
        u => !u.stressed && u.defId === 'bioluminescent_jelly' && u.location.zone === 'niche' && u.location.nicheId === nicheId
      );
      const muskOxUnit = state.players[defender].board.find(
        u => !u.stressed && u.defId === 'musk_ox_phalanx' && u.location.zone === 'niche' && u.location.nicheId === nicheId
      );
      const attackerHasArcticFox = activePredsBySide[attacker].some(p => p.defId === 'arctic_fox');

      let overwhelmedCount = 0;
      for (const u of defPrey) {
        const bd = evalRes[defender].preyBreakdowns[u.uid];
        if (!bd || !bd.overwhelmed) continue;
        const def = cardDef(u.defId);
        const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);
        if (slot?.immuneToScare || u.defId === 'axolotl_matriarch') continue;
        if (slot?.protected && !attackerHasArcticFox) continue;

        // Monsoon Flood protects friendly Prey with raw Forage >= 3 from Hunt Stress!
        if (monsoonActiveBy[defender] && bd.rawForage >= 3) {
          combatSteps.push({
            type: 'prey_hunted',
            owner: defender,
            hunter: attacker,
            uid: u.uid,
            defId: u.defId,
            name: def.name,
            stressed: false,
            jellyShielded: true,
            reason: 'Shielded by Monsoon Flood!',
          });
          continue;
        }

        if (hasJellyShield && u.defId !== 'bioluminescent_jelly') {
          combatSteps.push({
            type: 'prey_hunted',
            owner: defender,
            hunter: attacker,
            uid: u.uid,
            defId: u.defId,
            name: def.name,
            stressed: false,
            jellyShielded: true,
            reason: 'Shielded by Bioluminescent Jelly!',
          });
          continue;
        }

        if (muskOxUnit && u.uid !== muskOxUnit.uid) {
          combatSteps.push({
            type: 'prey_hunted',
            owner: defender,
            hunter: attacker,
            uid: u.uid,
            defId: u.defId,
            name: def.name,
            stressed: false,
            jellyShielded: true,
            reason: 'Shielded by Musk Ox Phalanx!',
          });
          continue;
        }

        overwhelmedCount += 1;
        if (applyDuskStressWithAdaptations(state, u, `Hunted in ${niche.name}`, biomassGains)) {
          const summary = sideUnits[defender].find(s => s.uid === u.uid);
          if (summary) {
            summary.stressedAfter = true;
            summary.stressReason = 'Hunted!';
          }
          combatSteps.push({
            type: 'prey_hunted',
            owner: defender,
            hunter: attacker,
            uid: u.uid,
            defId: u.defId,
            name: def.name,
            stressed: true,
            reason: 'Hunted!',
          });
        } else {
          combatSteps.push({
            type: 'prey_hunted',
            owner: defender,
            hunter: attacker,
            uid: u.uid,
            defId: u.defId,
            name: def.name,
            stressed: false,
            hardyBlocked: true,
            reason: 'Shrugged off Hunt (Hardy)!',
          });
        }
      }

      // v0.4 Flat Predator Hunt Bounty: Predator earns +1 flat Biomass for a successful Hunt
      // (no matter how many Prey it overwhelmed) + card/Biologist bonuses!
      if (overwhelmedCount > 0 && evalRes[attacker].threat > 0) {
        const hunter = state.players[attacker];
        const hasPolarBear = activePredsBySide[attacker].some(x => x.defId === 'polar_bear');
        const sidewinderBonus = 0;
        const polarBearBonus = hasPolarBear ? 2 : 0;
        const arisEpoch3Bonus = hunter.biologistId === 'aris' && hunter.epoch === 3 ? 1 : 0;
        const huntTotal = 1 + polarBearBonus + arisEpoch3Bonus;

        huntBioEarned[attacker] += huntTotal;
        awardBiomass(state, attacker, huntTotal, `Predator Hunt in ${niche.name}`, biomassGains);
        const parts = [`Predator Hunt (+1 Bio · ${overwhelmedCount} Prey scared)`];
        if (polarBearBonus > 0) parts.push('+2 Polar Bear');
        if (arisEpoch3Bonus > 0) parts.push('+1 Apex Trophy');
        const reason = parts.join(' · ');
        bountyNotes.push(`${hunter.name} Hunt Bounty: +${huntTotal} Bio!`);
        combatSteps.push({
          type: 'hunt_bounty',
          owner: attacker,
          amount: huntTotal,
          overwhelmedCount,
          sidewinderBonus,
          arisEpoch3Bonus,
          polarBearBonus,
          sourceUids: activePredsBySide[attacker].map(p => p.uid),
          reason,
        });
      }
    }

    // BEAT 4: Surviving Prey Harvest Tally (post-Scare Effective Forage sums cleanly to the Verdict!)
    const runningForage: Record<PlayerId, number> = { p1: 0, p2: 0 };
    const maxPrey = Math.max(activePreyBySide.p1.length, activePreyBySide.p2.length);
    for (let i = 0; i < maxPrey; i++) {
      for (const pid of turnOrder) {
        const u = activePreyBySide[pid][i];
        if (!u) continue;
        const bd = evalRes[pid].preyBreakdowns[u.uid];
        const effF = bd?.effectiveForage ?? 0;
        if (effF <= 0) continue; // Overwhelmed Prey harvest 0 Forage!
        const opp = otherPlayer(pid);
        const def = cardDef(u.defId);
        const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);
        const baseForage = def.forage ?? 0;
        const slotBonus = getEffectiveSlotForageBonus(state, slot, def, hasArcherfish[opp]);
        const weatherBonus = droughtActiveBy[pid] && def.aspects.includes('A') ? 1 : 0;
        const rawForage = bd?.rawForage ?? Math.max(0, baseForage + u.tempForage + slotBonus + weatherBonus);
        const scarePenalty = bd?.scareApplied ?? 0;
        runningForage[pid] += effF;
        combatSteps.push({
          type: 'prey_forage',
          owner: pid,
          uid: u.uid,
          defId: u.defId,
          name: def.name,
          slotLabel: slot?.label ?? 'Open',
          baseForage,
          tempForage: u.tempForage,
          slotBonus,
          weatherBonus,
          rawForage,
          scarePenalty,
          totalForageAdded: effF,
          newSideForage: runningForage[pid],
          immuneToScare: Boolean(bd?.immuneToScare),
        });
      }
    }

    // BEAT 5: v0.6 Margin Sweep + Shared Grazing + Carrying Capacity + Gorge / Scavenge + Niche Hazard Stress
    let outcomeText = `${niche.name} went unharvested.`;
    let utilityNote: string | undefined;
    const bonusPayouts: Array<{
      owner: PlayerId;
      label: string;
      amount: number;
      isSiphon?: boolean;
      isGorge?: boolean;
      isScavenge?: boolean;
      sourceUid?: string;
      sourceDefId?: string;
    }> = [];

    // 5a) Pay out Pool Harvest (Margin Sweep + Shared Grazing, capped by each side's surviving Forage!)
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      const take = evalRes[pid].poolHarvest;
      if (take > 0) {
        const isWin = evalRes.winner === pid;
        const tag = isWin
          ? evalRes[pid].sharedGrazingBio > 0
            ? `${niche.name} Harvest (Sweep ${evalRes[pid].marginSweepBio} + Graze ${evalRes[pid].sharedGrazingBio})`
            : `${niche.name} Harvest (Sweep)`
          : `${niche.name} Shared Grazing`;
        awardBiomass(state, pid, take, tag, biomassGains);
      }
    }

    if (evalRes.winner) {
      const wPid = evalRes.winner;
      const lPid = otherPlayer(wPid);
      const winnerPlayer = state.players[wPid];
      const loserPlayer = state.players[lPid];
      const wTake = evalRes[wPid].poolHarvest;
      const lTake = evalRes[lPid].poolHarvest;

      outcomeText =
        lTake > 0
          ? `${winnerPlayer.name} won ${niche.name} (${evalRes[wPid].effectiveForage}F vs ${evalRes[lPid].effectiveForage}F) — Pool split ${wTake}–${lTake}!`
          : evalRes.unharvestedPool > 0
            ? `${winnerPlayer.name} won ${niche.name} (${evalRes[wPid].effectiveForage}F vs ${evalRes[lPid].effectiveForage}F) — harvested ${wTake}/${niche.biomassPool} Bio (Forage cap)!`
            : `${winnerPlayer.name} swept ${niche.name} (${evalRes[wPid].effectiveForage}F vs ${evalRes[lPid].effectiveForage}F) for +${wTake} Bio!`;

      bountyNotes.unshift(
        lTake > 0
          ? `${winnerPlayer.name} +${wTake} / ${loserPlayer.name} +${lTake} Bio`
          : `+${wTake}/${niche.biomassPool} Bio`
      );

      const utilNote = grantNicheUtility(state, wPid, niche);
      if (utilNote) {
        utilityNote = utilNote;
        bountyNotes.push(utilNote);
      }

      // Monsoon Flood Weather bonus: winning a Niche grants +1 Bonus Dawn Draw!
      if (monsoonActiveBy[wPid]) {
        winnerPlayer.pendingBonusDawnDraw += 1;
        const mNote = 'Monsoon: +1 Bonus Dawn Draw';
        utilityNote = utilityNote ? `${utilityNote} · ${mNote}` : mNote;
        bountyNotes.push(mNote);
      }

      // v0.6 Gorge X (Capitalizer Prey on Winning Side, surviving >0F — ABOVE Pool cap!)
      for (const u of winnerPlayer.board) {
        if (u.stressed || u.parasiteFor || u.location.zone !== 'niche' || u.location.nicheId !== nicheId) continue;
        const def = cardDef(u.defId);
        if (def.kind !== 'Prey') continue;
        const bd = evalRes[wPid].preyBreakdowns[u.uid];
        if (!bd || bd.effectiveForage <= 0) continue;
        const gorgeVal = getGorgeValue(def);
        if (gorgeVal > 0) {
          awardBiomass(state, wPid, gorgeVal, `${def.name} Gorge +${gorgeVal}`, biomassGains);
          let extraSuffix = '';
          // Axolotl Matriarch also banks +1 Energy for next Dawn when winning a Niche!
          if (u.defId === 'axolotl_matriarch') {
            winnerPlayer.pendingBonusDawnMana = (winnerPlayer.pendingBonusDawnMana ?? 0) + 1;
            extraSuffix = ' & +1 Energy next Dawn';
          }
          const gLabel = `${def.name}: Gorge +${gorgeVal} Bio${extraSuffix}`;
          bountyNotes.push(gLabel);
          bonusPayouts.push({
            owner: wPid,
            label: gLabel,
            amount: gorgeVal,
            isGorge: true,
            sourceUid: u.uid,
            sourceDefId: u.defId,
          });
        }
      }

      // Dr. Mara Vance Epoch III (Twilight Siphon): +1 Siphon Biomass when Ambush or Drift creature wins!
      if (winnerPlayer.biologistId === 'mara' && winnerPlayer.epoch === 3) {
        const sneakUnit = winnerPlayer.board.find(
          u =>
            !u.stressed &&
            !u.parasiteFor &&
            u.location.zone === 'niche' &&
            u.location.nicheId === nicheId &&
            (u.ambushedFromHand || u.driftChosenNicheId === nicheId)
        );
        if (sneakUnit) {
          siphonBiomass(state, wPid, 1, 'Dr. Vance Twilight Siphon', biomassGains);
          bountyNotes.push('Twilight Siphon +1 Bio');
          bonusPayouts.push({
            owner: wPid,
            label: 'Twilight Siphon +1 Bio',
            amount: 1,
            isSiphon: true,
            sourceUid: sneakUnit.uid,
            sourceDefId: sneakUnit.defId,
          });
        }
      }

      // Dr. Linnea Frost Epoch III (Glacial Dominance): +2 extra Biomass on uncontested Niche wins!
      if (winnerPlayer.biologistId === 'linnea' && winnerPlayer.epoch === 3 && evalRes[lPid].effectiveForage === 0) {
        awardBiomass(state, wPid, 2, 'Dr. Frost Glacial Dominance', biomassGains);
        bountyNotes.push('Glacial Dominance +2 Bio');
        bonusPayouts.push({
          owner: wPid,
          label: 'Glacial Dominance +2 Bio',
          amount: 2,
        });
      }
    } else if (evalRes.p1.effectiveForage > 0 && evalRes.p1.effectiveForage === evalRes.p2.effectiveForage) {
      const each = evalRes.p1.poolHarvest;
      outcomeText =
        each > 0
          ? `${niche.name} tied (${evalRes.p1.effectiveForage}F–${evalRes.p2.effectiveForage}F) — Shared Grazing +${each} Bio each!`
          : `${niche.name} tied (${evalRes.p1.effectiveForage}F–${evalRes.p2.effectiveForage}F) — no Utility Bounty.`;
      bountyNotes.unshift(`Tie · +${each} Bio each`);
      addLog(state, `Dusk — ${outcomeText}`);
    } else {
      addLog(state, `Dusk — ${niche.name} went unharvested.`);
    }

    // v0.6 Scavenge (Opportunist Prey on any NON-winning side, surviving >0F — ABOVE Pool cap!)
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      if (evalRes.winner === pid) continue;
      for (const u of state.players[pid].board) {
        if (u.stressed || u.parasiteFor || u.location.zone !== 'niche' || u.location.nicheId !== nicheId) continue;
        const def = cardDef(u.defId);
        if (def.kind !== 'Prey' || !def.keywords.includes('Scavenge')) continue;
        const bd = evalRes[pid].preyBreakdowns[u.uid];
        if (!bd || bd.effectiveForage <= 0) continue;
        awardBiomass(state, pid, 1, `${def.name} Scavenge`, biomassGains);
        const sLabel = `${def.name}: Scavenge +1 Bio (${state.players[pid].name})`;
        bountyNotes.push(sLabel);
        bonusPayouts.push({
          owner: pid,
          label: `${def.name}: Scavenge +1 Bio`,
          amount: 1,
          isScavenge: true,
          sourceUid: u.uid,
          sourceDefId: u.defId,
        });
      }
    }

    // v0.5 Sea Lamprey On-Board Parasite Siphon: whenever its host Prey Contests a Niche, its caster Siphons 1 Biomass!
    for (const victimPid of ['p1', 'p2'] as PlayerId[]) {
      for (const par of state.players[victimPid].board) {
        if (par.defId !== 'sea_lamprey' || !par.parasiteFor || par.stressed) continue;
        const host = state.players[victimPid].board.find(
          h => par.hostUids.includes(h.uid) && !h.stressed && h.location.zone === 'niche' && h.location.nicheId === nicheId
        );
        if (host) {
          siphonBiomass(state, par.parasiteFor, 1, `Sea Lamprey Parasite (${cardDef(host.defId).name})`, biomassGains);
          bountyNotes.push(`Lamprey Parasite Siphon +1 Bio (${state.players[par.parasiteFor].name})`);
          bonusPayouts.push({
            owner: par.parasiteFor,
            label: 'Lamprey Parasite Siphon +1 Bio',
            amount: 1,
            isSiphon: true,
            sourceUid: par.uid,
            sourceDefId: par.defId,
          });
        }
      }
    }

    // Hazard Slot Stress (e.g. Frozen Pass Losers)
    if (evalRes.winner) {
      const loserPid = otherPlayer(evalRes.winner);
      for (const u of state.players[loserPid].board) {
        if (u.stressed || u.parasiteFor || u.location.zone !== 'niche' || u.location.nicheId !== nicheId) continue;
        const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);
        if (slot?.protected || !slot?.hazardLosersStress) {
          continue;
        }
        const def = cardDef(u.defId);
        if (applyDuskStressWithAdaptations(state, u, `Frozen Pass Hazard`, biomassGains)) {
          const summary = sideUnits[loserPid].find(s => s.uid === u.uid);
          if (summary) {
            summary.stressedAfter = true;
            summary.stressReason = 'Hazard';
          }
          combatSteps.push({
            type: 'prey_hunted',
            owner: loserPid,
            hunter: evalRes.winner,
            uid: u.uid,
            defId: u.defId,
            name: def.name,
            stressed: true,
            isHazard: true,
            reason: 'Frozen Pass Hazard',
          });
        }
      }
    }

    combatSteps.push({
      type: 'niche_verdict',
      winner: evalRes.winner,
      p1EffectiveForage: evalRes.p1.effectiveForage,
      p2EffectiveForage: evalRes.p2.effectiveForage,
      tiebreakerUsed: false,
      biomassAwarded: evalRes.winner ? evalRes[evalRes.winner].poolHarvest : evalRes.p1.poolHarvest,
      biomassPool: niche.biomassPool,
      margin: evalRes.margin,
      p1PoolHarvest: evalRes.p1.poolHarvest,
      p2PoolHarvest: evalRes.p2.poolHarvest,
      p1MarginSweep: evalRes.p1.marginSweepBio,
      p2MarginSweep: evalRes.p2.marginSweepBio,
      p1SharedGrazing: evalRes.p1.sharedGrazingBio,
      p2SharedGrazing: evalRes.p2.sharedGrazingBio,
      unharvestedPool: evalRes.unharvestedPool,
      utilityNote,
      bonusPayouts,
      outcomeText,
    });

    nicheReports.push({
      nicheId,
      nicheName: niche.name,
      biomassPool: niche.biomassPool,
      bountyLabel: niche.bountyLabel,
      winner: evalRes.winner,
      margin: evalRes.margin,
      unharvestedPool: evalRes.unharvestedPool,
      outcomeText,
      bountySummary: bountyNotes.filter(Boolean).join(' · ') || undefined,
      p1: {
        forage: evalRes.p1.forage,
        threat: evalRes.p1.threat,
        unshieldedThreat: evalRes.p1.unshieldedThreat,
        effectiveForage: evalRes.p1.effectiveForage,
        overwhelmed: evalRes.p1.overwhelmed,
        huntBountyBio: huntBioEarned.p1,
        poolHarvest: evalRes.p1.poolHarvest,
        marginSweepBio: evalRes.p1.marginSweepBio,
        sharedGrazingBio: evalRes.p1.sharedGrazingBio,
        gorgeBio: evalRes.p1.gorgeBio,
        scavengeBio: evalRes.p1.scavengeBio,
        units: sideUnits.p1,
      },
      p2: {
        forage: evalRes.p2.forage,
        threat: evalRes.p2.threat,
        unshieldedThreat: evalRes.p2.unshieldedThreat,
        effectiveForage: evalRes.p2.effectiveForage,
        overwhelmed: evalRes.p2.overwhelmed,
        huntBountyBio: huntBioEarned.p2,
        poolHarvest: evalRes.p2.poolHarvest,
        marginSweepBio: evalRes.p2.marginSweepBio,
        sharedGrazingBio: evalRes.p2.sharedGrazingBio,
        gorgeBio: evalRes.p2.gorgeBio,
        scavengeBio: evalRes.p2.scavengeBio,
        units: sideUnits.p2,
      },
      combatSteps,
    });
  }

  // 4. Dusk Symbiosis Climax Megaflora Triggers (+1 Biomass if feeding >= 2 Healthy Prey!) & Prof. Bramble Epoch III
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    for (const u of p.board) {
      if (u.stressed || u.isWasteland || u.parasiteFor) continue;
      if (u.defId === 'saguaro_sanctuary' || u.defId === 'hydrothermal_vent' || u.defId === 'strangler_fig') {
        const healthyFed = p.board.filter(dep => !dep.parasiteFor && dep.hostUids.includes(u.uid) && !dep.stressed).length;
        if (healthyFed >= 2) {
          awardBiomass(state, pid, 1, `${cardDef(u.defId).name} Symbiosis Climax`, biomassGains);
        }
      }
    }

    // Prof. Bramble Epoch III (Climax Bloom): +1 Biomass if unbroken 3-tier chain (Plant -> Prey -> Predator)
    if (p.biologistId === 'bramble' && p.epoch === 3) {
      const hasFullChain = p.board.some(pred => {
        if (pred.isWasteland || pred.parasiteFor || cardDef(pred.defId).kind !== 'Predator' || !isOrganismActive(state, pred)) {
          return false;
        }
        return pred.hostUids.some(preyUid => {
          const prey = findBoardUnit(state, preyUid);
          if (!prey || prey.isWasteland || prey.parasiteFor || cardDef(prey.defId).kind !== 'Prey' || !isOrganismActive(state, prey)) {
            return false;
          }
          return prey.hostUids.some(plantUid => {
            const plant = findBoardUnit(state, plantUid);
            return Boolean(plant && !plant.isWasteland && !plant.parasiteFor && !plant.stressed && cardDef(plant.defId).kind === 'Plant');
          });
        });
      });
      if (hasFullChain) {
        awardBiomass(state, pid, 1, 'Prof. Bramble Climax Bloom (3-Tier Chain)', biomassGains);
      }
    }
  }

  // Snapshot Sheltered (Home) Creatures BEFORE returning Niche units Home (for Predator Rest & Feed + Hibernation Den!)
  const shelteredAtDusk: Record<PlayerId, number> = {
    p1: countShelteredCreatures(state, 'p1'),
    p2: countShelteredCreatures(state, 'p2'),
  };
  const shelteredUidsAtDusk = collectShelteredUids(state);

  // 5. Return all Creatures Home (docking any newly flipped Ambush creatures onto open Food Sockets!)
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    for (const u of state.players[pid].board) {
      u.location = { zone: 'home' };
      u.faceDown = false;
      u.driftChosenNicheId = null;
      if (u.ambushedFromHand) {
        u.ambushedFromHand = false;
        if (u.hostUids.length === 0) {
          const hosts = findValidHostUids(state, pid, u.defId, u.uid);
          if (hosts) {
            u.hostUids = hosts;
            addLog(state, `${cardDef(u.defId).name} returned Home and docked onto your food chain.`);
          } else {
            addLog(state, `${cardDef(u.defId).name} returned Home without an open Food Socket (Dormant).`);
          }
        }
      }
    }
  }

  const report: DuskReport = {
    generation: state.generation,
    reveals,
    weatherEvents,
    niches: nicheReports,
    biomassGains,
    census: {
      p1Biomass: state.players.p1.biomass,
      p2Biomass: state.players.p2.biomass,
      p1Delta: state.players.p1.biomass - startP1,
      p2Delta: state.players.p2.biomass - startP2,
      biomassGoal: state.biomassGoal,
      winner: null,
      winReason: null,
    },
    dawnEvents: [],
  };

  runCensusAndAdvanceDawn(state, report, startP1, startP2, shelteredAtDusk, shelteredUidsAtDusk);
}

function grantNicheUtility(state: GameState, winner: PlayerId, niche: NicheDef): string {
  const player = state.players[winner];
  switch (niche.bountyKey) {
    case 'bonus_draw_1':
      player.pendingBonusDawnDraw += 1;
      return '+1 Bonus Dawn Draw';
    case 'bonus_draw_2':
      player.pendingBonusDawnDraw += 2;
      return '+2 Bonus Dawn Draw';
    case 'bonus_energy_1':
    case 'refresh_1_plant': {
      player.pendingBonusDawnMana = (player.pendingBonusDawnMana ?? 0) + 1;
      return '+1 Energy next Dawn';
    }
    case 'cleanse_1_bonus_energy_1':
    case 'cleanse_1_refresh_1': {
      const cleaned = cleanseOneOrganism(state, winner);
      player.pendingBonusDawnMana = (player.pendingBonusDawnMana ?? 0) + 1;
      return cleaned ? `${cleaned} · +1 Energy next Dawn` : '+1 Energy next Dawn';
    }
    case 'cleanse_2_bonus_energy_1':
    case 'cleanse_2_refresh_1': {
      const notes: string[] = [];
      for (let i = 0; i < 2; i++) {
        const res = cleanseOneOrganism(state, winner);
        if (res) notes.push(res);
      }
      player.pendingBonusDawnMana = (player.pendingBonusDawnMana ?? 0) + 1;
      return notes.length > 0 ? `${notes.join(' · ')} · +1 Energy next Dawn` : '+1 Energy next Dawn';
    }
    case 'biomass_only':
      return '';
  }
}

function runCensusAndAdvanceDawn(
  state: GameState,
  report: DuskReport,
  startP1: number,
  startP2: number,
  shelteredAtDusk: Record<PlayerId, number> = { p1: 0, p2: 0 },
  shelteredUidsAtDusk: Set<string> = new Set()
): void {
  const b1 = state.players.p1.biomass;
  const b2 = state.players.p2.biomass;
  report.census.p1Biomass = b1;
  report.census.p2Biomass = b2;
  report.census.p1Delta = b1 - startP1;
  report.census.p2Delta = b2 - startP2;
  addLog(state, `Census (Gen ${state.generation}): ${state.players.p1.name} ${b1} vs. ${state.players.p2.name} ${b2} Biomass (Goal: ${state.biomassGoal}).`);

  const p1Wins = b1 >= state.biomassGoal;
  const p2Wins = b2 >= state.biomassGoal;
  if (p1Wins || p2Wins) {
    if (p1Wins && (!p2Wins || b1 > b2)) {
      state.winner = 'p1';
      state.winReason = `${state.players.p1.name} accumulated ${b1} Biomass at Census!`;
      state.phase = 'game_over';
      report.census.winner = 'p1';
      report.census.winReason = state.winReason;
      state.lastDuskReport = report;
      addLog(state, `🏆 ${state.winReason}`);
      return;
    }
    if (p2Wins && (!p1Wins || b2 > b1)) {
      state.winner = 'p2';
      state.winReason = `${state.players.p2.name} accumulated ${b2} Biomass at Census!`;
      state.phase = 'game_over';
      report.census.winner = 'p2';
      report.census.winReason = state.winReason;
      state.lastDuskReport = report;
      addLog(state, `🏆 ${state.winReason}`);
      return;
    }
    report.census.tiedSuddenDeath = true;
    addLog(state, `Tied at ${b1} Biomass — Sudden Death Generation begins!`);
  }

  // Keep unplayed cards in hand! Clear temporary per-Gen counters, Weather, Locks & Acclimating
  const clearedAcclimatingByPlayer: Record<PlayerId, string[]> = { p1: [], p2: [] };
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    p.bonusMana = emptyBonusMana();
    p.passed = false;
    p.plantsPlayedThisGen = 0;
    p.maxPlantsThisGen = 1;
    p.epochAbilityUsedThisGen = false;
    p.firstPredatorContestedThisGen = false;
    for (const u of p.board) {
      if (u.acclimating && !u.stressed) {
        clearedAcclimatingByPlayer[pid].push(u.uid);
      }
      u.tempForage = 0;
      u.tempThreat = 0;
      u.doubleThreatThisDusk = false;
      u.acclimating = false;
      u.tempBraced = 0;
      u.parched = false;
      u.cuckooTriggeredThisGen = false;
      u.flytrapTriggeredThisGen = false;
    }
  }

  // v0.14.1 Dawn-Fade Weather + Forecast Front + Lingering Rollover:
  // Active Weather fades after Dusk if it was active at Dawn, or if a Forecast is waiting — UNLESS it Lingered tonight.
  // Lingering Weather skips tonight's fade (holding back any Forecast), then ALWAYS fades after its next Dusk and cannot Linger again.
  const weatherDawnNotes: string[] = [];
  if (state.activeWeather.length > 0) {
    const active = state.activeWeather[0];
    if (!willWeatherFadeTonight(state)) {
      const wasLingered = Boolean(active.lingeredTonight);
      active.lingeredTonight = false;
      active.activeAtDawn = true;
      active.turnsRemaining = 1;
      const msg = wasLingered
        ? `❄ ${active.name} lingers into Dawn (always fades tonight${state.forecastWeather ? `; ${state.forecastWeather.name} waits in Forecast` : ''}).`
        : `☁ ${active.name} persists into Dawn (fades after Dusk).`;
      weatherDawnNotes.push(msg);
      addLog(state, msg);
    } else if (state.forecastWeather) {
      const incoming: ActiveWeather = {
        ...state.forecastWeather,
        activeAtDawn: true,
        lingeredTonight: false,
        turnsRemaining: 1,
      };
      state.activeWeather = [incoming];
      state.forecastWeather = null;
      const msg = `🌤 Forecast arrived: ${incoming.name} replaced ${active.name} (active at Dawn; fades after Dusk).`;
      weatherDawnNotes.push(msg);
      addLog(state, msg);
    } else {
      state.activeWeather = [];
      const msg = `☀ ${active.name} faded — skies are Clear!`;
      weatherDawnNotes.push(msg);
      addLog(state, msg);
    }
  } else if (state.forecastWeather) {
    const incoming: ActiveWeather = {
      ...state.forecastWeather,
      activeAtDawn: true,
      lingeredTonight: false,
      turnsRemaining: 1,
    };
    state.activeWeather = [incoming];
    state.forecastWeather = null;
    const msg = `🌤 Forecast arrived: ${incoming.name} rolled in at Dawn (fades after Dusk).`;
    weatherDawnNotes.push(msg);
    addLog(state, msg);
  }

  state.lockedNiches = [];
  state.lockedSlots = [];
  if (state.firstPassedThisGen) {
    state.initiative = state.firstPassedThisGen;
  }
  state.firstPassedThisGen = null;

  // Advance Generation -> Automatic Dawn (3-Tier Stress Recovery, Adaptations, Fixed Epoch Evolution, Escalating Refill 5->6->7)!
  state.generation += 1;
  const dawnByPlayer: Record<PlayerId, PlayerDawnSummary> = {
    p1: {
      newRefillCap: getHandRefillTarget(state.players.p1.epoch),
      packCardIdsAdded: [],
      cardsDrawnCount: 0,
      didReshuffleDiscard: false,
      bankedEnergyArrived: 0,
      regrownPlantUids: [],
      clearedAcclimatingUids: [...clearedAcclimatingByPlayer.p1],
    },
    p2: {
      newRefillCap: getHandRefillTarget(state.players.p2.epoch),
      packCardIdsAdded: [],
      cardsDrawnCount: 0,
      didReshuffleDiscard: false,
      bankedEnergyArrived: 0,
      regrownPlantUids: [],
      clearedAcclimatingUids: [...clearedAcclimatingByPlayer.p2],
    },
  };
  if (weatherDawnNotes.length > 0) {
    report.weatherEvents = [...report.weatherEvents, ...weatherDawnNotes];
  }
  const dawnEvents = runAutomaticDawn(state, shelteredAtDusk, shelteredUidsAtDusk, dawnByPlayer);
  report.dawnEvents = dawnEvents;
  report.dawnByPlayer = dawnByPlayer;
  state.lastDuskReport = report;

  dealNichesForGeneration(state);
  syncConstructedNiches(state);
  state.phase = 'daylight';
  state.activePlayer = state.initiative;
  const nicheNames = state.activeNiches.map(id => NICHES[id].name).join(' & ');
  addLog(state, `Generation ${state.generation} Daylight begins! ${nicheNames ? `Active Niches: ${nicheNames}.` : ''}`);
}

export function runAutomaticDawn(
  state: GameState,
  shelteredAtDusk: Record<PlayerId, number> = { p1: 0, p2: 0 },
  shelteredUidsAtDusk: Set<string> = new Set(),
  outDawnByPlayer?: Record<PlayerId, PlayerDawnSummary>
): DuskDawnEvent[] {
  const events: DuskDawnEvent[] = [];

  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    const summary = outDawnByPlayer?.[pid];

    // 1. TIER 1 (PLANTS): Always regrow automatically at Dawn! (Dormant dependents above immediately wake up!)
    for (const u of p.board) {
      if (!u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && u.stressed) {
        u.stressed = false;
        u.duskStressedSkipNextDawn = false;
        summary?.regrownPlantUids.push(u.uid);
        events.push({
          owner: pid,
          defId: u.defId,
          kind: 'regrew',
          text: `${cardDef(u.defId).name} (${p.name}) regrew at Dawn`,
        });
      }
    }

    // 2. TIER 2 (PREY): Dusk-Stressed Prey skip this Dawn (miss 1 full Gen); Daylight-Stressed Prey recover if fed. NO free Dawn auto-migration!
    const preyUnits = p.board.filter(u => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Prey');
    for (const u of preyUnits) {
      if (u.stressed) {
        if (u.duskStressedSkipNextDawn) {
          u.duskStressedSkipNextDawn = false;
          events.push({
            owner: pid,
            defId: u.defId,
            kind: 'dormant',
            text: `${cardDef(u.defId).name} (${p.name}) stays Stressed this Gen (recovers next Dawn)`,
          });
        } else if (!isOrganismDormant(state, u)) {
          u.stressed = false;
          events.push({
            owner: pid,
            defId: u.defId,
            kind: 'regrew',
            text: `${cardDef(u.defId).name} (${p.name}) fed and recovered at Dawn`,
          });
        }
      } else if (isOrganismDormant(state, u)) {
        events.push({
          owner: pid,
          defId: u.defId,
          kind: 'dormant',
          text: `${cardDef(u.defId).name} (${p.name}) remains Dormant (unlinked)`,
        });
      }
    }

    // 3. TIER 3 (PREDATORS — REST & FEED):
    // Dusk-Stressed Predators skip this Dawn (miss at least 1 Gen); otherwise a Stressed Predator ONLY recovers
    // if >=1 of its linked Prey hosts stayed Sheltered at Home during the Generation that just ended!
    // (Dormant Predators whose host was Stressed are NOT Stressed themselves, so they wake up automatically once their host recovers!)
    const predUnits = p.board.filter(u => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Predator');
    for (const u of predUnits) {
      if (u.stressed) {
        if (u.duskStressedSkipNextDawn) {
          u.duskStressedSkipNextDawn = false;
          events.push({
            owner: pid,
            defId: u.defId,
            kind: 'dormant',
            text: `${cardDef(u.defId).name} (${p.name}) enters Gen ${state.generation} Stressed (Shelter a linked Prey to recover)`,
          });
        } else if (!isOrganismDormant(state, u)) {
          const hadShelteredPrey = u.hostUids.some(hUid => {
            if (!shelteredUidsAtDusk.has(hUid)) return false;
            const host = findBoardUnit(state, hUid);
            return Boolean(host && !host.stressed && !isOrganismDormant(state, host));
          });
          if (hadShelteredPrey) {
            u.stressed = false;
            events.push({
              owner: pid,
              defId: u.defId,
              kind: 'regrew',
              text: `${cardDef(u.defId).name} (${p.name}) rested & fed on Sheltered Prey — recovered!`,
            });
          } else {
            events.push({
              owner: pid,
              defId: u.defId,
              kind: 'dormant',
              text: `${cardDef(u.defId).name} (${p.name}) remains Stressed (needs ≥1 linked Prey Sheltered at Home)`,
            });
          }
        }
      } else if (isOrganismDormant(state, u)) {
        events.push({
          owner: pid,
          defId: u.defId,
          kind: 'dormant',
          text: `${cardDef(u.defId).name} (${p.name}) is Dormant (host Prey Stressed)`,
        });
      }
    }

    // 3b. Hibernation Den Adaptation: Cleanse 1 Stressed organism (or purge 1 Parasite) & +1C per Sheltered Creature (max +2M)!
    const hibernationDens = (state.activeAdaptations ?? []).filter(a => a.owner === pid && a.defId === 'hibernation_den');
    for (const _den of hibernationDens) {
      const cleaned = cleanseOneOrganism(state, pid);
      const bonusC = Math.min(2, shelteredAtDusk[pid] ?? 0);
      if (bonusC > 0) {
        p.bonusMana.C += bonusC;
        if (summary) summary.bankedEnergyArrived += bonusC;
      }
      if (cleaned || bonusC > 0) {
        const parts: string[] = [];
        if (cleaned) parts.push(cleaned);
        if (bonusC > 0) parts.push(`+${bonusC}C Sheltered Energy`);
        const msg = `Hibernation Den (${p.name}): ${parts.join(' · ')}`;
        addLog(state, msg);
        events.push({ owner: pid, defId: 'hibernation_den', kind: 'regrew', text: msg });
      }
    }

    // 3c. Banked Energy from Dusk rewards (e.g. The Tidal Pool, The Timber Pond, Axolotl Matriarch, Cordyceps Bloom)
    const bankedEnergy = p.pendingBonusDawnMana ?? 0;
    if (bankedEnergy > 0) {
      p.bonusMana.C += bankedEnergy;
      p.pendingBonusDawnMana = 0;
      if (summary) summary.bankedEnergyArrived += bankedEnergy;
      const msg = `${p.name} received +${bankedEnergy}C banked Energy from Dusk!`;
      addLog(state, msg);
      events.push({ owner: pid, defId: 'tidal_pool', kind: 'regrew', text: msg });
    }

    // 4. Refresh Exerted on all Healthy organisms
    for (const u of p.board) {
      if (!u.stressed) u.exerted = false;
    }

    // 5. Fixed Epoch Evolution (Gen 3 -> Epoch II, Gen 6 -> Epoch III)
    // v0.12 Draw-Pile-Only Pack Injection: pull 1 Guaranteed Pack card into hand, shuffle remaining Pack into drawPile ONLY (no discard merge!), and unlock 1 free Evolution Rummage!
    p.pendingEvolutionRummage = false;
    if (state.generation >= 3 && p.epoch < 2) {
      const prevBioAb = BIOLOGISTS[p.biologistId].epochAbilities[p.epoch - 1];
      p.epoch = 2;
      if (p.pack2.length > 0) {
        shuffleInPlace(p.pack2, state);
        if (summary) summary.packCardIdsAdded = [...p.pack2];
        const guaranteed = p.pack2.pop()!;
        if (summary) summary.guaranteedPackCardId = guaranteed;
        if (p.hand.length < MAX_HAND_LIMIT) p.hand.push(guaranteed);
        else p.drawPile.push(guaranteed);
        p.drawPile.push(...p.pack2);
        p.pack2 = [];
        shuffleInPlace(p.drawPile, state);
        p.lastReshuffleSeq = (p.lastReshuffleSeq ?? 0) + 1;
      }
      p.pendingEvolutionRummage = true;
      const nextBioAb = BIOLOGISTS[p.biologistId].epochAbilities[1];
      if (summary) {
        summary.evolvedToEpoch = 2;
        summary.previousAbilityName = prevBioAb.name;
        summary.newAbilityName = nextBioAb.name;
        summary.newAbilityText = nextBioAb.text;
        summary.newRefillCap = getHandRefillTarget(p.epoch);
        summary.evolutionRummageAvailable = true;
      }
      const msg = `${p.name} evolved to Epoch II! (Draw 2/Gen · +1 Pack II Card · Free Rummage · Active: ${nextBioAb.name})`;
      addLog(state, msg);
      events.push({ owner: pid, kind: 'evolved', text: msg });
    } else if (state.generation >= 6 && p.epoch < 3) {
      const prevBioAb = BIOLOGISTS[p.biologistId].epochAbilities[p.epoch - 1];
      p.epoch = 3;
      if (p.pack3.length > 0) {
        shuffleInPlace(p.pack3, state);
        if (summary) summary.packCardIdsAdded = [...p.pack3];
        const guaranteed = p.pack3.pop()!;
        if (summary) summary.guaranteedPackCardId = guaranteed;
        if (p.hand.length < MAX_HAND_LIMIT) p.hand.push(guaranteed);
        else p.drawPile.push(guaranteed);
        p.drawPile.push(...p.pack3);
        p.pack3 = [];
        shuffleInPlace(p.drawPile, state);
        p.lastReshuffleSeq = (p.lastReshuffleSeq ?? 0) + 1;
      }
      p.pendingEvolutionRummage = true;
      const nextBioAb = BIOLOGISTS[p.biologistId].epochAbilities[2];
      if (summary) {
        summary.evolvedToEpoch = 3;
        summary.previousAbilityName = prevBioAb.name;
        summary.newAbilityName = nextBioAb.name;
        summary.newAbilityText = nextBioAb.text;
        summary.newRefillCap = getHandRefillTarget(p.epoch);
        summary.evolutionRummageAvailable = true;
      }
      const msg = `${p.name} evolved to Epoch III! (+1 Pack III Card · Free Rummage · Active: ${nextBioAb.name})`;
      addLog(state, msg);
      events.push({ owner: pid, kind: 'evolved', text: msg });
    }

    // 6. v0.13 Dawn Draw: 1/Gen in Epoch I -> 2/Gen in Epoch II-III (+ Pending Bonus Dawn Draw)!
    // On Evolution turns (Gen 3 / Gen 6), the guaranteed Pack card already counts as 1 of the 2 Dawn draws.
    const baseDrawCap = getHandRefillTarget(p.epoch);
    const evolvedThisDawn = Boolean(summary?.evolvedToEpoch);
    if (summary) summary.newRefillCap = baseDrawCap;
    const libraryDraws = evolvedThisDawn ? Math.max(1, baseDrawCap - 1) : baseDrawCap;
    const totalToDraw = libraryDraws + p.pendingBonusDawnDraw;
    p.pendingBonusDawnDraw = 0;
    const reshuffleBefore = p.lastReshuffleSeq ?? 0;
    if (totalToDraw > 0) {
      const drawnCount = drawCards(state, p, totalToDraw);
      if (summary) summary.cardsDrawnCount = drawnCount;
    }
    if (summary) summary.didReshuffleDiscard = (p.lastReshuffleSeq ?? 0) > reshuffleBefore;
  }

  return events;
}

function dealNichesForGeneration(state: GameState): void {
  // v0.12 Early Niche Ramp (0 -> 1 -> 1 -> 2):
  // Gen 1: 0 Niches (Setup)
  // Gen 2: 1 Rush Skirmish Niche (Sunlit Clearing, Pool 2 Bio, no economy snowball!)
  // Gen 3: 1 Transitional Niche (Tidal Pool, Pool 3 Bio)
  // Gen 4-5: 2 Epoch II Niches (Blooming Oasis + Frozen Pass)
  // Gen 6+: 2 Epoch III Niches (Great Stampede + Sunken Reef)
  if (state.generation === 1) {
    state.activeNiches = [];
    return;
  }
  const pickTwo = (arr: string[], fallback: string[]): string[] => {
    const pool = arr.length >= 2 ? arr : [...arr, ...fallback];
    return pool.slice(0, 2);
  };

  if (state.generation === 2) {
    state.activeNiches = ['sunlit_clearing'];
  } else if (state.generation === 3) {
    state.activeNiches = ['tidal_pool'];
  } else if (state.generation <= 5) {
    state.activeNiches = pickTwo(state.nicheDecks.epoch2, ['blooming_oasis', 'frozen_pass']);
  } else {
    state.activeNiches = pickTwo(state.nicheDecks.epoch3, ['great_stampede', 'sunken_reef']);
  }
}

function makeBoardUnit(state: GameState, owner: PlayerId, defId: string, hostUids: string[] = []): BoardOrganism {
  return {
    uid: makeUid(defId, state),
    defId,
    owner,
    hostUids,
    stressed: false,
    exerted: false,
    hardyUsedThisGen: false,
    tempForage: 0,
    tempThreat: 0,
    location: { zone: 'home' },
  };
}

// ===== MAIN ACTION REDUCER =====

function resolveUnitLabel(state: GameState, uid: string | undefined): string | undefined {
  if (!uid) return undefined;
  const u = findBoardUnit(state, uid);
  if (!u) return uid;
  if (isFodderUnit(u)) return 'Fodder';
  if (isPeatUnit(u)) return 'Peat';
  return cardDef(u.defId).name;
}

export function applyAction(prevState: GameState, action: GameAction): GameState {
  const state = cloneState(prevState);
  if (state.phase === 'game_over') return state;

  const actorBefore = state.players[action.player];
  const genBefore = state.generation;
  const epochBefore = actorBefore.epoch;
  const phaseBefore = state.phase;
  const logLenBefore = state.log.length;
  const p1BioBefore = getPlayerBiomass(state, 'p1');
  const p2BioBefore = getPlayerBiomass(state, 'p2');
  const duskGenBefore = state.lastDuskReport?.generation ?? 0;

  // Capture human-readable card/target/mana context BEFORE mutation
  let cardId: string | undefined;
  let cardName: string | undefined;
  let targetName: string | undefined;
  let nicheId: string | undefined;
  let slotId: string | undefined;
  let manaPaid: { plants: string[]; bonus: Array<Aspect | 'C'> } | undefined;

  if ('handIndex' in action && typeof action.handIndex === 'number') {
    const rawId = actorBefore.hand[action.handIndex];
    if (rawId) {
      cardId = rawId;
      cardName = cardDef(rawId).name;
    }
  } else if ('creatureUid' in action && action.creatureUid) {
    const u = findBoardUnit(state, action.creatureUid);
    if (u) {
      cardId = u.defId;
      cardName = resolveUnitLabel(state, u.uid);
    }
  } else if ('sourceUid' in action && action.sourceUid) {
    const u = findBoardUnit(state, action.sourceUid);
    if (u) {
      cardId = u.defId;
      cardName = resolveUnitLabel(state, u.uid);
    }
  }

  if ('targetUid' in action && action.targetUid) {
    targetName = resolveUnitLabel(state, action.targetUid);
  } else if ('displaceUid' in action && action.displaceUid) {
    targetName = resolveUnitLabel(state, action.displaceUid);
  } else if ('outcompeteUid' in action && action.outcompeteUid) {
    targetName = resolveUnitLabel(state, action.outcompeteUid);
  }
  if ('nicheId' in action && action.nicheId) nicheId = action.nicheId;
  if ('targetNicheId' in action && action.targetNicheId) nicheId = action.targetNicheId;
  if ('slotId' in action && action.slotId) slotId = action.slotId;
  if ('targetSlotId' in action && action.targetSlotId) slotId = action.targetSlotId;
  if ('manaPayment' in action && action.manaPayment) {
    manaPaid = {
      plants: action.manaPayment.plantUids.map(uid => resolveUnitLabel(state, uid) ?? uid),
      bonus: [...action.manaPayment.bonusAspects],
    };
  }

  const collectedLogs: string[] = [];
  const prevSink = activeActionLogSink;
  activeActionLogSink = collectedLogs;
  let next: GameState;
  try {
    next = applyActionCore(state, action);
  } finally {
    activeActionLogSink = prevSink;
  }

  const p1BioAfter = getPlayerBiomass(next, 'p1');
  const p2BioAfter = getPlayerBiomass(next, 'p2');
  const newLogs = collectedLogs.length > 0 ? collectedLogs : next.log.slice(logLenBefore).map(l => l.text);
  const evt = next.lastActionEvent;
  const duskGenAfter = next.lastDuskReport?.generation ?? 0;

  const entry: GameHistoryEntry = {
    seq: next.actionSeq ?? (next.actionHistory?.length ?? 0) + 1,
    gen: genBefore,
    epoch: epochBefore,
    phaseBefore,
    phaseAfter: next.phase,
    player: action.player,
    actorName: actorBefore.name,
    actionType: action.type,
    ...(cardId ? { cardId } : {}),
    ...(cardName ? { cardName } : {}),
    ...(nicheId ? { nicheId } : {}),
    ...(slotId ? { slotId } : {}),
    ...(targetName ? { targetName } : {}),
    ...(manaPaid ? { manaPaid } : {}),
    rawAction: JSON.parse(JSON.stringify(action)) as GameAction,
    verb: evt?.verb ?? action.type,
    summary: evt ? `${evt.title}${evt.subtitle ? ` — ${evt.subtitle}` : ''}` : newLogs[0] || action.type,
    logLines: newLogs,
    p1Bio: p1BioAfter,
    p2Bio: p2BioAfter,
    p1BioDelta: p1BioAfter - p1BioBefore,
    p2BioDelta: p2BioAfter - p2BioBefore,
    p1HandCount: next.players.p1.hand.length,
    p2HandCount: next.players.p2.hand.length,
    p1BoardCount: next.players.p1.board.length,
    p2BoardCount: next.players.p2.board.length,
    ...(duskGenAfter > duskGenBefore ? { triggeredDuskGen: duskGenAfter } : {}),
  };

  if (!next.actionHistory) next.actionHistory = [];
  next.actionHistory.push(entry);
  return next;
}

function applyActionCore(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'PLAY_PLANT': {
      const check = canPlayCard(state, action.player, action.handIndex);
      if (!check.ok) throw new Error(check.reason);
      const p = state.players[action.player];
      const [defId] = p.hand.splice(action.handIndex, 1);
      const def = cardDef(defId);
      const unit = makeBoardUnit(state, action.player, defId, []);
      if (def.entersExerted) {
        unit.exerted = true;
      }
      p.board.push(unit);
      p.plantsPlayedThisGen += 1;
      addLog(state, `${p.name} cultivated ${def.name}${def.entersExerted ? ' (Enters Exerted)' : ''}.`);
      recordActionEvent(state, {
        player: action.player,
        kind: 'play_plant',
        defId,
        verb: def.tier === 3 ? 'CULTIVATED MEGAFLORA' : 'CULTIVATED FLORA',
        title: def.name,
        subtitle: `+${def.manaOutput ?? 1} Energy · Opens ${def.supportCapacity ?? 1} Socket(s)${def.entersExerted ? ' · Enters Exerted' : ''}`,
        affectedUids: [unit.uid],
      });
      advanceTurn(state);
      return state;
    }

    case 'PLAY_WASTELAND': {
      if (state.phase !== 'daylight' || state.activePlayer !== action.player) throw new Error('Not your turn');
      const p = state.players[action.player];
      if (p.plantsPlayedThisGen >= p.maxPlantsThisGen) throw new Error('Already cultivated Flora this Generation');
      if (action.handIndex < 0 || action.handIndex >= p.hand.length) throw new Error('Invalid hand card');
      const pitchKind: 'peat' | 'fodder' = action.pitchKind === 'fodder' ? 'fodder' : 'peat';
      const tokenDefId = pitchKind === 'fodder' ? 'fodder_patch' : 'barren_soil';
      p.hand.splice(action.handIndex, 1);
      const unit = makeBoardUnit(state, action.player, tokenDefId, []);
      unit.isWasteland = true;
      unit.pitchKind = pitchKind;
      p.board.push(unit);
      p.plantsPlayedThisGen += 1;
      if (pitchKind === 'fodder') {
        addLog(state, `${p.name} pitched a card face-down as Fodder (0 Energy · 1 Neutral ◇ Food Socket).`);
        recordActionEvent(state, {
          player: action.player,
          kind: 'play_wasteland',
          defId: 'fodder_patch',
          isFaceDownWasteland: true,
          verb: 'PITCHED FODDER',
          title: 'Face-Down Fodder',
          subtitle: '0 Energy · 1 Neutral ◇ Food Socket (fills 2nd slot)',
          affectedUids: [unit.uid],
        });
      } else {
        addLog(state, `${p.name} pitched a card face-down as Peat (+1 Colorless Energy · 0 Food Sockets).`);
        recordActionEvent(state, {
          player: action.player,
          kind: 'play_wasteland',
          defId: 'barren_soil',
          isFaceDownWasteland: true,
          verb: 'PITCHED PEAT',
          title: 'Face-Down Peat',
          subtitle: '+1 Colorless Energy · 0 Aspect Fixing · 0 Food Sockets',
          affectedUids: [unit.uid],
        });
      }
      advanceTurn(state);
      return state;
    }

    case 'PLAY_CREATURE': {
      const check = canPlayCard(state, action.player, action.handIndex);
      if (!check.ok) throw new Error(check.reason);
      const p = state.players[action.player];
      const oppId = otherPlayer(action.player);
      const opp = state.players[oppId];
      const defId = p.hand[action.handIndex];
      const def = cardDef(defId);
      const isInvasiveParasite =
        def.keywords.includes('Invasive') &&
        (def.foodReq.kind === 'invasive_opponent_plant' || def.foodReq.kind === 'invasive_opponent_prey');

      let chosenHosts: string[] | null = null;
      let displacedName: string | null = null;
      let displacedForage = 0;
      let displacedUid: string | null = null;
      let inheritedDependents: Array<{ uid: string; count: number }> = [];

      const requestedDisplaceUid = action.displaceUid ?? action.outcompeteUid;
      const apexMandatory = isApexDisplaceCard(def);
      const canDisplace = hasDisplaceKeyword(def);

      // Determine whether this play is Displacing a friendly same-kind creature
      let displaceCand: BoardOrganism | undefined;
      if (requestedDisplaceUid && canDisplace) {
        const cands = findDisplaceCandidates(state, action.player, defId);
        displaceCand = cands.find(c => c.uid === requestedDisplaceUid);
        if (!displaceCand) throw new Error('Selected creature cannot be Displaced (remaining sockets not met)');
      } else if (apexMandatory) {
        const cands = findDisplaceCandidates(state, action.player, defId).sort(
          (a, b) => (cardDef(a.defId).threat ?? cardDef(a.defId).forage ?? 0) - (cardDef(b.defId).threat ?? cardDef(b.defId).forage ?? 0)
        );
        displaceCand = cands[0];
        if (!displaceCand) throw new Error(`Apex Displace requires a friendly ${def.kind} to Displace`);
      }

      if (!displaceCand) {
        if (action.hostUids && action.hostUids.length > 0) {
          if (!validateExplicitHostUids(state, action.player, defId, action.hostUids)) {
            throw new Error('Selected host cannot feed this creature');
          }
          chosenHosts = [...action.hostUids];
        } else {
          chosenHosts = findValidHostUids(state, action.player, defId);
          // Optional Displace fallback when no open sockets exist without Displacing!
          if (!chosenHosts && canDisplace) {
            const cands = findDisplaceCandidates(state, action.player, defId).sort(
              (a, b) => (cardDef(a.defId).forage ?? cardDef(a.defId).threat ?? 0) - (cardDef(b.defId).forage ?? cardDef(b.defId).threat ?? 0)
            );
            displaceCand = cands[0];
          }
        }
      }

      if (displaceCand) {
        // Validate sockets freed by displacing `displaceCand` + any remaining open sockets!
        if (action.hostUids && action.hostUids.length > 0) {
          if (!validateExplicitHostUids(state, action.player, defId, action.hostUids, displaceCand.uid)) {
            throw new Error('Selected host cannot feed this creature after Displace');
          }
          chosenHosts = [...action.hostUids];
        } else {
          chosenHosts = findValidHostUids(state, action.player, defId, displaceCand.uid);
        }
        if (!chosenHosts) throw new Error(`Displace still requires remaining open Food Socket (${def.reqLabel})`);

        displacedUid = displaceCand.uid;
        displacedName = cardDef(displaceCand.defId).name;
        displacedForage = cardDef(displaceCand.defId).forage ?? 0;

        // Preserve any friendly Predators docked on a Displaced Prey so they transfer onto the incoming Prey!
        if (def.kind === 'Prey') {
          for (const dep of p.board) {
            if (dep.uid !== displaceCand.uid && !dep.parasiteFor && dep.hostUids.includes(displaceCand.uid)) {
              const cnt = dep.hostUids.filter(id => id === displaceCand!.uid).length;
              inheritedDependents.push({ uid: dep.uid, count: cnt });
            }
          }
        }
      }

      if (!chosenHosts) throw new Error(`No open Food Socket (${def.reqLabel})`);

      const payment = resolveManaPayment(state, action.player, def.manaCost, def.aspectPips, def.anyOfPip, action.manaPayment);
      spendManaPayment(state, p, payment, def.manaCost);
      p.hand.splice(action.handIndex, 1);

      if (displacedUid) {
        // Remove displaced creature cleanly without breaking transferred Predators
        const dIdx = p.board.findIndex(u => u.uid === displacedUid);
        if (dIdx !== -1) {
          const [removed] = p.board.splice(dIdx, 1);
          const rDef = cardDef(removed.defId);
          if (!removed.isWasteland && !rDef.isToken) {
            p.discardPile.push(removed.defId);
          }
          purgeParasitesOnHost(state, action.player, displacedUid, `${rDef.name} displaced by ${def.name}`);
          addLog(state, `${def.name} displaced ${rDef.name} (${p.name})!`);
        }
      }

      if (isInvasiveParasite) {
        // v0.5 On-Board Invasive Parasite: physically enters on the OPPONENT'S board clogging their host's Food Socket!
        const parasite = makeBoardUnit(state, oppId, defId, chosenHosts);
        parasite.parasiteFor = action.player;
        parasite.acclimating = false;
        opp.board.push(parasite);
        syncConstructedNiches(state);

        const hostNames = chosenHosts.map(id => resolveUnitLabel(state, id) ?? id).join(' + ');
        addLog(state, `${p.name} infested ${opp.name}'s ${hostNames} with Parasite ${def.name}!`);
        recordActionEvent(state, {
          player: action.player,
          kind: 'play_creature',
          defId,
          verb: 'INFESTED PARASITE',
          title: def.name,
          subtitle: `Clogged ${opp.name}'s ${hostNames} socket · Curse active!`,
          affectedUids: [parasite.uid, ...chosenHosts],
        });
        advanceTurn(state);
        return state;
      }

      const unit = makeBoardUnit(state, action.player, defId, chosenHosts);
      // v0.3 Acclimating (Summoning Sickness): bypassed by Swift!
      unit.acclimating = !def.keywords.includes('Swift');

      // Transfer any friendly Predators that were feeding on the Displaced Prey onto the new Prey!
      if (displacedUid && inheritedDependents.length > 0) {
        for (const depInfo of inheritedDependents) {
          const dep = p.board.find(u => u.uid === depInfo.uid);
          if (dep) {
            dep.hostUids = dep.hostUids.map(id => (id === displacedUid ? unit.uid : id));
          }
        }
      }

      let extraNote = unit.acclimating ? ' · Acclimating' : ' · Swift!';
      let biomassDelta: ActionEvent['biomassDelta'];

      if (displacedName) {
        if (def.id === 'diamondback_matriarch') {
          unit.tempThreat += 1;
          extraNote += ` · Displaced ${displacedName} (+1T)`;
        } else if (def.id === 'giant_squid') {
          awardBiomass(state, action.player, 2, `Giant Squid Displaced ${displacedName}`);
          biomassDelta = { player: action.player, amount: 2, reason: 'Giant Squid Displace' };
          extraNote += ` · Displaced ${displacedName} (+2 Bio!)`;
        } else if (def.id === 'beaver_dam_engineer') {
          const bioGain = Math.min(2, displacedForage);
          if (bioGain > 0) {
            awardBiomass(state, action.player, bioGain, `Beaver Dam Displaced ${displacedName}`);
            biomassDelta = { player: action.player, amount: bioGain, reason: 'Beaver Dam Displace' };
            extraNote += ` · Displaced ${displacedName} (+${bioGain} Bio!)`;
          } else {
            extraNote += ` · Displaced ${displacedName}`;
          }
        } else {
          extraNote += ` · Displaced ${displacedName}`;
        }
      }

      p.board.push(unit);
      syncConstructedNiches(state);

      const hostNames = chosenHosts.map(id => resolveUnitLabel(state, id) ?? id).join(' + ');
      addLog(state, `${p.name} docked ${def.name} onto ${hostNames}${displacedName ? ` (Displaced ${displacedName}!)` : ''}!`);
      recordActionEvent(state, {
        player: action.player,
        kind: 'play_creature',
        defId,
        verb: displacedName
          ? apexMandatory
            ? 'APEX DISPLACE'
            : 'DISPLACED CREATURE'
          : def.kind === 'Predator'
            ? 'DOCKED PREDATOR'
            : 'DOCKED PREY',
        title: def.name,
        subtitle: `Linked to ${hostNames} · ${def.kind === 'Prey' ? `Forage ${def.forage ?? 0}` : `Threat ${(def.threat ?? 0) + unit.tempThreat}`}${extraNote}`,
        affectedUids: [unit.uid, ...chosenHosts],
        biomassDelta,
      });
      advanceTurn(state);
      return state;
    }

    case 'AMBUSH_FROM_HAND': {
      const check = canAmbushFromHand(state, action.player, action.handIndex);
      if (!check.ok) throw new Error(check.reason);
      const p = state.players[action.player];
      const defId = p.hand[action.handIndex];
      const def = cardDef(defId);
      const niche = NICHES[action.nicheId];
      if (!niche || !state.activeNiches.includes(niche.id)) throw new Error('Invalid Niche');
      const slot = niche.slots.find(s => s.id === action.slotId);
      if (!slot) throw new Error('Invalid Slot');
      const slotCheck = canAmbushIntoSlot(state, defId, niche, slot, action.player);
      if (!slotCheck.ok) throw new Error(slotCheck.reason);

      let chosenHosts: string[] | null = null;
      if (action.hostUids && action.hostUids.length > 0) {
        if (!validateExplicitHostUids(state, action.player, defId, action.hostUids)) {
          throw new Error('Selected host(s) cannot feed this Ambush creature');
        }
        chosenHosts = [...action.hostUids];
      } else {
        chosenHosts = findValidHostUids(state, action.player, defId);
      }
      if (!chosenHosts) throw new Error('No open Food Socket(s) to anchor Ambush');

      const payment = resolveManaPayment(state, action.player, def.manaCost, def.aspectPips, def.anyOfPip, action.manaPayment);
      spendManaPayment(state, p, payment, def.manaCost);
      p.hand.splice(action.handIndex, 1);

      const unit = makeBoardUnit(state, action.player, defId, chosenHosts);
      unit.ambushedFromHand = true;
      unit.faceDown = true;
      unit.acclimating = false;
      unit.location = { zone: 'niche', nicheId: niche.id, slotId: slot.id };
      p.board.push(unit);

      const hostNames = chosenHosts.map(id => resolveUnitLabel(state, id) ?? id).join(' + ');
      const kindLabel = def.kind === 'Predator' ? 'Predator' : 'Prey';
      addLog(
        state,
        `${p.name} played a hidden ${kindLabel} Ambush docked onto ${hostNames} → ${niche.name} (${slot.label})!`
      );
      recordActionEvent(state, {
        player: action.player,
        kind: 'ambush',
        isHiddenAmbush: true,
        verb: `${kindLabel.toUpperCase()} AMBUSH`,
        title: `Hidden ${kindLabel} Ambush`,
        subtitle: `Docked on ${hostNames} → ${niche.name} · ${slot.label}`,
        nicheId: niche.id,
        slotId: slot.id,
        affectedUids: [unit.uid, ...chosenHosts],
      });
      advanceTurn(state);
      return state;
    }

    case 'MIGRATE_CREATURE': {
      if (state.phase !== 'daylight' || state.activePlayer !== action.player) throw new Error('Not your turn');
      const p = state.players[action.player];
      const creature = p.board.find(u => u.uid === action.creatureUid);
      if (!creature) throw new Error('Creature not found');
      const migCheck = canMigrateCreature(state, action.player, creature);
      if (!migCheck.ok) throw new Error(migCheck.reason);

      let newHosts: string[] | null = null;
      if (action.hostUids && action.hostUids.length > 0) {
        if (!validateExplicitHostUids(state, action.player, creature.defId, action.hostUids, creature.uid)) {
          throw new Error('Selected host cannot feed this creature');
        }
        newHosts = [...action.hostUids];
      } else {
        newHosts = findValidHostUids(state, action.player, creature.defId, creature.uid);
      }
      if (!newHosts) throw new Error('No open Healthy Food Socket to Migrate to');

      creature.hostUids = newHosts;
      syncConstructedNiches(state);
      const hostNames = newHosts.map(id => cardDef(findBoardUnit(state, id)!.defId).name).join(' + ');
      addLog(state, `${p.name} migrated ${cardDef(creature.defId).name} onto ${hostNames}!`);
      recordActionEvent(state, {
        player: action.player,
        kind: 'migrate',
        defId: creature.defId,
        verb: 'NOMADIC MIGRATION',
        title: cardDef(creature.defId).name,
        subtitle: `Re-tethered onto ${hostNames}`,
        affectedUids: [creature.uid, ...newHosts],
      });
      advanceTurn(state);
      return state;
    }

    case 'CAST_FORCE': {
      const check = canPlayCard(state, action.player, action.handIndex, action.altExertUid, action.decomposeUid);
      if (!check.ok) throw new Error(check.reason);
      const p = state.players[action.player];
      const opp = state.players[otherPlayer(action.player)];
      const [defId] = p.hand.splice(action.handIndex, 1);
      const def = cardDef(defId);

      let discount = 0;
      let exertedAlly: BoardOrganism | undefined;
      let decomposedName: string | null = null;

      if (def.id === 'crushing_depth' && action.decomposeUid) {
        const sac = p.board.find(
          u =>
            u.uid === action.decomposeUid &&
            !u.isWasteland &&
            !u.parasiteFor &&
            u.location.zone === 'home' &&
            (cardDef(u.defId).kind === 'Prey' || cardDef(u.defId).kind === 'Predator')
        );
        if (sac) {
          decomposedName = cardDef(sac.defId).name;
          killCreatureToFodder(state, action.player, sac.uid, 'Crushing Depth Aristocrats (-2E)');
          discount = 2;
        }
      } else if (def.altExertCost) {
        if (def.altExertCost.mandatory || action.altExertUid) {
          exertedAlly = action.altExertUid
            ? p.board.find(u => u.uid === action.altExertUid && isOrganismActive(state, u) && !u.exerted && !u.acclimating)
            : p.board.find(
                u =>
                  !u.isWasteland &&
                  !u.parasiteFor &&
                  isOrganismActive(state, u) &&
                  !u.exerted &&
                  !u.acclimating &&
                  cardDef(u.defId).kind === def.altExertCost!.creatureKind &&
                  cardDef(u.defId).aspects.some(a => def.altExertCost!.aspects.includes(a))
              );
          if (exertedAlly) {
            exertedAlly.exerted = true;
            discount = def.altExertCost.discount;
          }
        }
      }

      const effectiveCost = Math.max(0, def.manaCost - discount);
      const payment = resolveManaPayment(state, action.player, effectiveCost, def.aspectPips, def.anyOfPip, action.manaPayment);
      spendManaPayment(state, p, payment, effectiveCost);

      const affectedUids: string[] = [];
      const stressedUids: string[] = [];
      let subtitle = def.rulesText;
      let biomassDelta: ActionEvent['biomassDelta'];

      switch (def.id) {
        case 'flash_heat': {
          const targetPlant =
            p.board.find(u => u.uid === action.targetUid && !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed) ??
            p.board.find(u => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed);
          if (targetPlant) {
            affectedUids.push(targetPlant.uid);
            if (applyStress(state, targetPlant, 'Flash Heat', true)) stressedUids.push(targetPlant.uid);
          }
          p.bonusMana.A += 2;
          subtitle = '+2 Arid Energy this Generation';
          addLog(state, `${p.name} cast Flash Heat (+2 Arid Energy)!`);
          break;
        }
        case 'wildfire_regrowth': {
          const targetPlant =
            p.board.find(u => u.uid === action.targetUid && !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed) ??
            p.board.find(u => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed);
          if (targetPlant) {
            affectedUids.push(targetPlant.uid);
            if (applyStress(state, targetPlant, 'Wildfire Regrowth', true)) stressedUids.push(targetPlant.uid);
          }
          let refreshed = 0;
          for (const pl of p.board) {
            if (pl.uid === targetPlant?.uid) continue;
            if (!pl.stressed && !pl.parasiteFor && pl.exerted && (pl.isWasteland || cardDef(pl.defId).kind === 'Plant')) {
              pl.exerted = false;
              refreshed += 1;
              affectedUids.push(pl.uid);
            }
          }
          drawCards(state, p, 1);
          subtitle = `Refreshed ${refreshed} Plant(s) & drew 1 card!`;
          addLog(state, `${p.name} cast Wildfire Regrowth — refreshed ${refreshed} Plant(s) & drew 1!`);
          break;
        }
        case 'scorching_drought': {
          const oppPlant =
            opp.board.find(u => u.uid === action.targetUid && !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed) ??
            opp.board.find(u => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed && u.exerted) ??
            opp.board.find(u => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed);
          let parchMsg = '2-Gen Weather (+1F Arid Prey)';
          if (oppPlant) {
            affectedUids.push(oppPlant.uid);
            const res = parchPlant(state, oppPlant, 'Scorching Drought');
            if (res.stressedNow) stressedUids.push(oppPlant.uid);
            parchMsg = res.stressedNow
              ? `Parched Exerted ${cardDef(oppPlant.defId).name} → Stressed immediately!`
              : res.parchedArmed
                ? `Parched ${cardDef(oppPlant.defId).name} (Stresses if Exerted this Gen!)`
                : `${cardDef(oppPlant.defId).name} resisted (Weathered)!`;
          }
          const wf = castWeatherFront(state, def, action.player);
          subtitle =
            wf.mode === 'forecast'
              ? `${parchMsg} · Forecast queued for next Dawn!`
              : `${parchMsg} · Active 2 Gens!`;
          addLog(
            state,
            wf.mode === 'forecast'
              ? `${p.name} queued Scorching Drought in the Forecast (rolls in next Dawn)!`
              : `${p.name} unleashed Scorching Drought (2 Gens)!`
          );
          break;
        }
        case 'sandstorm': {
          const wf = castWeatherFront(state, def, action.player);
          subtitle =
            wf.mode === 'forecast'
              ? 'Forecast queued for next Dawn: Exposed ≤2F non-Arid, non-Weathered Prey Stress at Dusk'
              : 'Active 2 Gens: Exposed ≤2F non-Arid, non-Weathered Prey Stress at Dusk';
          addLog(
            state,
            wf.mode === 'forecast'
              ? `${p.name} queued Sandstorm in the Forecast (rolls in next Dawn)!`
              : `${p.name} summoned Sandstorm (2 Gens)!`
          );
          break;
        }
        case 'monsoon_flood': {
          const wf = castWeatherFront(state, def, action.player);
          subtitle =
            wf.mode === 'forecast'
              ? 'Forecast queued for next Dawn: ≥3F Prey Scare-shielded & Niche wins +1 Dawn Draw'
              : 'Active 2 Gens: ≥3F Prey Scare-shielded & Niche wins grant +1 Bonus Dawn Draw';
          addLog(
            state,
            wf.mode === 'forecast'
              ? `${p.name} queued Monsoon Flood in the Forecast (rolls in next Dawn)!`
              : `${p.name} summoned Monsoon Flood (2 Gens)!`
          );
          break;
        }
        case 'polar_blizzard': {
          const wf = castWeatherFront(state, def, action.player);
          subtitle =
            wf.mode === 'forecast'
              ? 'Forecast queued for next Dawn: disables Named Slots & blocks non-Weathered Drift/Ambush!'
              : 'Active 2 Gens: disables Named Slot bonuses & blocks non-Weathered Drift/Ambush!';
          addLog(
            state,
            wf.mode === 'forecast'
              ? `${p.name} queued Polar Blizzard in the Forecast (rolls in next Dawn)!`
              : `${p.name} unleashed Polar Blizzard (2 Gens)!`
          );
          break;
        }
        case 'mycelial_bloom':
        case 'cordyceps_bloom':
        case 'hibernation_den': {
          if (!state.activeAdaptations) state.activeAdaptations = [];
          state.activeAdaptations.push({
            uid: makeUid(def.id, state),
            defId: def.id,
            owner: action.player,
            name: def.name,
          });
          subtitle = `Permanent Adaptation active: ${def.rulesText}`;
          addLog(state, `${p.name} evolved permanent Adaptation: ${def.name}!`);
          break;
        }
        case 'snap_freeze': {
          const oppPlant =
            opp.board.find(u => u.uid === action.targetUid && !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed) ??
            opp.board.find(u => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed && u.exerted) ??
            opp.board.find(u => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed);
          if (oppPlant) {
            affectedUids.push(oppPlant.uid);
            const res = parchPlant(state, oppPlant, 'Snap Freeze');
            if (res.stressedNow) stressedUids.push(oppPlant.uid);
            subtitle = res.stressedNow
              ? `Parched Exerted ${cardDef(oppPlant.defId).name} → Stressed immediately!`
              : res.parchedArmed
                ? `Parched ${cardDef(oppPlant.defId).name} (Stresses if Exerted this Gen!)`
                : `${cardDef(oppPlant.defId).name} resisted (Weathered)!`;
            addLog(state, `${p.name} cast Snap Freeze on ${cardDef(oppPlant.defId).name}!`);
          } else {
            subtitle = 'Snap Freeze fizzled (no target)';
          }
          break;
        }
        case 'glacier_seal': {
          const targetNicheId =
            action.targetNicheId && state.activeNiches.includes(action.targetNicheId) && !isNicheLocked(state, action.targetNicheId)
              ? action.targetNicheId
              : state.activeNiches.find(id => !isNicheLocked(state, id));
          if (targetNicheId) {
            if (!state.lockedNiches) state.lockedNiches = [];
            state.lockedNiches.push(targetNicheId);
            const nicheName = NICHES[targetNicheId]?.name ?? targetNicheId;
            subtitle = `Sealed ${nicheName} — no more Commits or Ambushes this Gen!`;
            addLog(state, `${p.name} cast Glacier Seal on ${nicheName}!`);
          }
          break;
        }
        case 'sunbaked_frenzy': {
          const contestingPred = p.board.find(
            u =>
              !u.stressed &&
              !u.parasiteFor &&
              u.location.zone === 'niche' &&
              cardDef(u.defId).kind === 'Predator' &&
              cardDef(u.defId).aspects.includes('A')
          );
          const targetPred = contestingPred ?? exertedAlly;
          if (targetPred) {
            targetPred.tempThreat += 2;
            affectedUids.push(targetPred.uid);
          }
          awardBiomass(state, action.player, 1, 'Sunbaked Frenzy');
          biomassDelta = { player: action.player, amount: 1, reason: 'Sunbaked Frenzy' };
          subtitle = targetPred
            ? `${cardDef(targetPred.defId).name} gains +2 Threat this Dusk & +1 direct Biomass!`
            : '+2 Predator Threat this Dusk & +1 direct Biomass!';
          break;
        }
        case 'sonar_pulse': {
          const got = drawCards(state, p, 2);
          subtitle = `Drew ${got} card(s)`;
          addLog(state, `${p.name} cast Sonar Pulse (drew ${got} card(s)).`);
          break;
        }
        case 'riptide_shift': {
          // v0.5/v0.14 Aquatic Succession + Unanchored-Only Bounce Guardrail:
          // Bouncing a creature to hand is ONLY legal when nothing is docked on top of it!
          const explicitBounce = p.board.find(
            u =>
              u.uid === action.targetUid &&
              !u.isWasteland &&
              !u.parasiteFor &&
              u.location.zone === 'home' &&
              (cardDef(u.defId).kind === 'Prey' || cardDef(u.defId).kind === 'Predator') &&
              canBounceUnit(state, action.player, u.uid)
          );
          if (explicitBounce) {
            const bIdx = p.board.findIndex(u => u.uid === explicitBounce.uid);
            if (bIdx !== -1) {
              p.board.splice(bIdx, 1);
              purgeParasitesOnHost(state, action.player, explicitBounce.uid, `${cardDef(explicitBounce.defId).name} bounced to hand`);
              if (p.hand.length < MAX_HAND_LIMIT) p.hand.push(explicitBounce.defId);
              else p.discardPile.push(explicitBounce.defId);
              syncConstructedNiches(state);
              subtitle = `Bounced ${cardDef(explicitBounce.defId).name} to hand (freed its Food Socket!)`;
              addLog(state, `${p.name} cast Riptide Shift — bounced ${cardDef(explicitBounce.defId).name} to hand!`);
            }
            break;
          }
          const target =
            [...p.board, ...opp.board].find(u => u.uid === action.targetUid && !u.parasiteFor && u.location.zone === 'niche') ??
            opp.board.find(u => !u.parasiteFor && u.location.zone === 'niche');
          if (target && target.location.zone === 'niche') {
            affectedUids.push(target.uid);
            const niche = NICHES[target.location.nicheId];
            if (target.owner === action.player) {
              target.location = { zone: 'home' };
              target.faceDown = false;
              subtitle = `Retreated ${cardDef(target.defId).name} safely Home`;
              addLog(state, `${p.name} retreated ${cardDef(target.defId).name} safely Home!`);
            } else {
              const openSlot = niche.slots.find(s => s.max > 1) ?? niche.slots[niche.slots.length - 1];
              target.location = { zone: 'niche', nicheId: niche.id, slotId: openSlot.id };
              subtitle = `Displaced rival out of Named Slot into ${openSlot.label}`;
              addLog(state, `${p.name} cast Riptide Shift — displaced rival into ${openSlot.label}!`);
            }
          }
          break;
        }
        case 'crushing_depth': {
          // v0.14 Umbral Wounded-Finisher synergy: can target already-Stressed rival Creatures to trigger Double-Stress Natural Death -> Fodder!
          const isValidTarget = (u: BoardOrganism) => {
            if (u.isWasteland || u.parasiteFor || u.location.zone !== 'home') return false;
            const d = cardDef(u.defId);
            if (d.kind === 'Plant') return !u.stressed;
            return true; // Healthy OR already-Stressed Creature (Double-Stress kills -> Fodder!)
          };
          const target =
            opp.board.find(u => u.uid === action.targetUid && isValidTarget(u)) ??
            opp.board.find(u => isValidTarget(u) && u.stressed && cardDef(u.defId).kind !== 'Plant') ??
            opp.board.find(u => isValidTarget(u));
          if (target) {
            affectedUids.push(target.uid);
            const targetName = cardDef(target.defId).name;
            const res = applyStressDetailed(state, target, 'Crushing Depth', true);
            if (res.applied) stressedUids.push(target.uid);
            siphonBiomass(state, action.player, 1, 'Crushing Depth Siphon');
            biomassDelta = { player: action.player, amount: 1, reason: 'Crushing Depth Siphon' };
            const sacNote = decomposedName ? ` (Sacrificed ${decomposedName} → Fodder)` : '';
            subtitle = res.diedToFodder
              ? `💀 Double-Stressed ${targetName} → Fodder & siphoned +1 Biomass!${sacNote}`
              : res.applied
                ? `Stressed ${targetName} & siphoned +1 Biomass!${sacNote}`
                : `Siphoned +1 Biomass!${sacNote}`;
          }
          break;
        }
        case 'abyssal_surge': {
          let refreshed = 0;
          for (const pl of p.board) {
            if (!pl.stressed && !pl.parasiteFor && pl.exerted && (pl.isWasteland || cardDef(pl.defId).kind === 'Plant') && refreshed < 3) {
              pl.exerted = false;
              refreshed += 1;
              affectedUids.push(pl.uid);
            }
          }
          for (const u of p.board) {
            if (!u.stressed && !u.parasiteFor && (u.location.zone === 'drift' || u.faceDown)) {
              const ud = cardDef(u.defId);
              if (ud.kind === 'Prey') u.tempForage += 2;
              if (ud.kind === 'Predator') u.tempThreat += 1;
              affectedUids.push(u.uid);
            }
          }
          subtitle = `Refreshed ${refreshed} Plants & boosted Drift/Ambush (+2F / +1T)!`;
          addLog(state, `${p.name} cast Abyssal Surge!`);
          break;
        }
      }

      // Permanent Adaptations remain active on board rather than going to discard!
      if (def.kind !== 'Adaptation') {
        p.discardPile.push(defId);
      }

      recordActionEvent(state, {
        player: action.player,
        kind: 'cast_force',
        defId,
        verb:
          def.kind === 'Adaptation'
            ? 'EVOLVED ADAPTATION'
            : def.kind === 'Weather'
              ? 'UNLEASHED WEATHER'
              : 'CAST FORCE',
        title: def.name,
        subtitle,
        nicheId: action.targetNicheId,
        slotId: action.targetSlotId,
        affectedUids,
        stressedUids,
        biomassDelta,
      });

      advanceTurn(state);
      return state;
    }

    case 'ACTIVATE_ABILITY': {
      if (state.phase !== 'daylight' || state.activePlayer !== action.player) throw new Error('Not your turn');
      const p = state.players[action.player];
      const opp = state.players[otherPlayer(action.player)];
      const src = p.board.find(u => u.uid === action.sourceUid);
      if (!src || !isOrganismActive(state, src) || src.exerted) throw new Error('Organism cannot activate ability');
      if (src.acclimating) throw new Error('Creature is Acclimating until next Dawn');
      const def = cardDef(src.defId);
      if (!def.canExertAbility) throw new Error('No exert ability');

      if (def.kind === 'Plant') {
        exertPlant(state, src);
      } else {
        src.exerted = true;
      }
      const affectedUids = [src.uid];
      const stressedUids: string[] = [];
      let subtitle = def.exertAbilityLabel || 'Activated ability';
      let biomassDelta: ActionEvent['biomassDelta'];

      if (src.defId === 'diamondback_matriarch') {
        const target =
          opp.board.find(u => u.uid === action.targetUid && !u.parasiteFor && u.location.zone !== 'home') ??
          opp.board.find(u => !u.stressed && !u.parasiteFor && u.location.zone !== 'home');
        if (target) {
          affectedUids.push(target.uid);
          const targetName = cardDef(target.defId).name;
          const res = applyStressDetailed(state, target, 'Diamondback Venom Strike', true);
          if (res.applied) stressedUids.push(target.uid);
          awardBiomass(state, action.player, 1, 'Venom Strike Burn');
          biomassDelta = { player: action.player, amount: 1, reason: 'Venom Strike' };
          subtitle = res.diedToFodder
            ? `💀 Double-Stressed ${targetName} → Fodder & gained +1 Biomass!`
            : `Stressed ${targetName} & gained +1 Biomass!`;
        } else {
          addLog(state, `${p.name} exerted Diamondback Matriarch (no Exposed target).`);
        }
      } else if (src.defId === 'archerfish') {
        const target =
          opp.board.find(
            u =>
              u.uid === action.targetUid &&
              !u.stressed &&
              !u.parasiteFor &&
              !u.faceDown &&
              u.location.zone === 'niche' &&
              cardDef(u.defId).kind === 'Prey'
          ) ??
          opp.board.find(
            u => !u.stressed && !u.parasiteFor && !u.faceDown && u.location.zone === 'niche' && cardDef(u.defId).kind === 'Prey'
          );
        if (target) {
          affectedUids.push(target.uid);
          target.tempForage -= 1;
          subtitle = `Sniped ${cardDef(target.defId).name} (-1 Forage this Dusk)!`;
          addLog(state, `${p.name} exerted ${def.name} at Home: Sniped ${cardDef(target.defId).name} (-1F)!`);
        } else {
          addLog(state, `${p.name} exerted ${def.name} (no Exposed rival Prey).`);
        }
      }

      recordActionEvent(state, {
        player: action.player,
        kind: 'ability',
        defId: src.defId,
        verb: def.kind === 'Plant' ? 'FLORA ABILITY' : 'CREATURE ABILITY',
        title: def.name,
        subtitle,
        affectedUids,
        stressedUids,
        biomassDelta,
      });

      advanceTurn(state);
      return state;
    }

    case 'BIOLOGIST_ACTION': {
      if (state.phase !== 'daylight' || state.activePlayer !== action.player) throw new Error('Not your turn');
      const p = state.players[action.player];
      if (p.epochAbilityUsedThisGen) throw new Error('Already used Epoch Biologist ability this Gen');

      // Dr. Aris Solis — Epoch I ONLY: Burn-Botany
      if (p.biologistId === 'aris' && p.epoch === 1) {
        const targetPlant =
          p.board.find(u => u.uid === action.targetUid && !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed) ??
          p.board.find(u => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === 'Plant' && !u.stressed);
        if (!targetPlant) throw new Error('No Healthy Plant to Stress');
        p.epochAbilityUsedThisGen = true;
        const hit = applyStress(state, targetPlant, 'Dr. Solis Burn-Botany', true);
        p.bonusMana.A += 1;
        addLog(state, `Dr. Aris Solis burned ${cardDef(targetPlant.defId).name} for +1 Arid Energy!`);
        recordActionEvent(state, {
          player: action.player,
          kind: 'biologist',
          verb: 'EPOCH I ABILITY',
          title: 'Burn-Botany',
          subtitle: `Stressed ${cardDef(targetPlant.defId).name} for +1 Arid Energy`,
          affectedUids: [targetPlant.uid],
          stressedUids: hit ? [targetPlant.uid] : [],
        });
        advanceTurn(state);
        return state;
      }

      // Dr. Mara Vance — Epoch I ONLY: Abyssal Recon (Cycle 1 card + scout next Niche)
      if (p.biologistId === 'mara' && p.epoch === 1) {
        if (p.hand.length === 0) throw new Error('No card in hand to cycle');
        const idx = action.discardHandIndex ?? 0;
        const [pitched] = p.hand.splice(Math.min(idx, p.hand.length - 1), 1);
        p.discardPile.push(pitched);
        drawCards(state, p, 1);
        const nextPreview = state.nicheDecks.epoch1[0] ?? state.nicheDecks.epoch2[0];
        if (nextPreview) {
          p.duskPeekNote = `Scouted: ${NICHES[nextPreview].name} (${NICHES[nextPreview].bountyLabel})`;
        }
        p.epochAbilityUsedThisGen = true;
        addLog(state, `Dr. Mara Vance cycled a card & scouted upcoming Niches!`);
        recordActionEvent(state, {
          player: action.player,
          kind: 'biologist',
          verb: 'EPOCH I ABILITY',
          title: 'Abyssal Recon',
          subtitle: 'Cycled 1 card & scouted upcoming Niche',
        });
        advanceTurn(state);
        return state;
      }

      // Dr. Mara Vance — Epoch II ONLY: Current Shift
      if (p.biologistId === 'mara' && p.epoch === 2) {
        const target = p.board.find(u => u.uid === action.targetUid && !u.stressed && !u.parasiteFor && (u.location.zone === 'drift' || u.faceDown));
        if (!target) throw new Error('Select a Drifting or Ambushing Creature');
        const wasHidden = Boolean(target.faceDown);
        p.epochAbilityUsedThisGen = true;
        let subtitle = 'Repositioned organism';
        if (!action.moveToNicheId) {
          target.location = { zone: 'home' };
          target.faceDown = false;
          subtitle = `Recalled ${cardDef(target.defId).name} safely Home`;
          addLog(state, `Dr. Mara Vance recalled ${cardDef(target.defId).name} Home.`);
        } else if (action.moveToNicheId === 'drift') {
          target.location = { zone: 'drift' };
          target.faceDown = false;
          subtitle = `Shifted ${cardDef(target.defId).name} into Currents (Drift)`;
          addLog(state, `Dr. Mara Vance shifted ${cardDef(target.defId).name} into Currents.`);
        }
        recordActionEvent(state, {
          player: action.player,
          kind: 'biologist',
          isHiddenAmbush: wasHidden && Boolean(target.faceDown),
          verb: 'EPOCH II ABILITY',
          title: 'Current Shift',
          subtitle,
          affectedUids: [target.uid],
        });
        advanceTurn(state);
        return state;
      }

      // Prof. Bramble — Epoch I ONLY: Reclaim Soil (flip face-down Peat or Fodder into Verdant Canopy Sprout!)
      if (p.biologistId === 'bramble' && p.epoch === 1) {
        const targetWaste =
          p.board.find(u => u.uid === action.targetUid && u.isWasteland) ??
          p.board.find(u => u.isWasteland);
        if (!targetWaste) throw new Error('Need face-down Peat or Fodder to reclaim');

        const oldLabel = isFodderUnit(targetWaste) ? 'Fodder' : 'Peat';
        targetWaste.isWasteland = false;
        targetWaste.pitchKind = undefined;
        targetWaste.defId = 'canopy_sprout';
        targetWaste.stressed = false;
        p.epochAbilityUsedThisGen = true;
        addLog(state, `Prof. Bramble reclaimed ${oldLabel} into a Verdant Canopy Sprout (+1V, 1V Socket)!`);
        recordActionEvent(state, {
          player: action.player,
          kind: 'biologist',
          defId: 'canopy_sprout',
          verb: 'EPOCH I ABILITY',
          title: 'Reclaim Soil',
          subtitle: `Transformed ${oldLabel} → Canopy Sprout (+1V, 1V Socket)`,
          affectedUids: [targetWaste.uid],
        });
        advanceTurn(state);
        return state;
      }

      // Dr. Linnea Frost — Epoch I ONLY: Frost-Braced Stock (give Healthy Prey Braced 2 this Gen!)
      if (p.biologistId === 'linnea' && p.epoch === 1) {
        const isEligible = (u: BoardOrganism) => {
          if (u.isWasteland || u.parasiteFor || !isOrganismActive(state, u)) return false;
          return cardDef(u.defId).kind === 'Prey';
        };
        const target =
          p.board.find(u => u.uid === action.targetUid && isEligible(u)) ??
          p.board.find(u => isEligible(u) && getBracedValue(u) === 0) ??
          p.board.find(u => isEligible(u));
        if (!target) throw new Error('Need a Healthy Prey to grant Braced 2');
        target.tempBraced = (target.tempBraced ?? 0) + 2;
        p.epochAbilityUsedThisGen = true;
        addLog(state, `Dr. Linnea Frost braced ${cardDef(target.defId).name} with Braced 2 this Generation!`);
        recordActionEvent(state, {
          player: action.player,
          kind: 'biologist',
          defId: target.defId,
          verb: 'EPOCH I ABILITY',
          title: 'Frost-Braced Stock',
          subtitle: `Granted Braced 2 to ${cardDef(target.defId).name} this Gen`,
          affectedUids: [target.uid],
        });
        advanceTurn(state);
        return state;
      }

      throw new Error('No active Biologist button ability in this Epoch');
    }

    case 'CONTEST_NICHE': {
      if (state.phase !== 'daylight' || state.activePlayer !== action.player) throw new Error('Not your turn');
      if (state.activeNiches.length === 0) throw new Error('No active Niches this Generation');
      const p = state.players[action.player];
      const opp = state.players[otherPlayer(action.player)];
      const creature = p.board.find(u => u.uid === action.creatureUid);
      if (!creature || !isOrganismActive(state, creature) || creature.location.zone !== 'home') {
        throw new Error('Creature cannot contest (Stressed or Dormant)');
      }
      if (creature.acclimating) {
        throw new Error('Creature is Acclimating until next Dawn');
      }
      const def = cardDef(creature.defId);

      // Drift into Currents (face-up, destination hidden until Dusk!)
      if (action.useDrift && def.keywords.includes('Drift')) {
        if (isPolarBlizzardActive(state) && !isWeatheredDef(def)) {
          throw new Error('Polar Blizzard blocks Drift commits');
        }
        creature.location = { zone: 'drift' };
        creature.faceDown = false;
        addLog(state, `${p.name} sent ${def.name} into Currents (Drift — picks Niche at Dusk)!`);
        recordActionEvent(state, {
          player: action.player,
          kind: 'drift',
          defId: creature.defId,
          verb: 'SENT TO CURRENTS',
          title: def.name,
          subtitle: 'Drifting — hides destination until Dusk',
          affectedUids: [creature.uid],
        });
        advanceTurn(state);
        return state;
      }

      const niche = NICHES[action.nicheId];
      if (!niche || !state.activeNiches.includes(niche.id)) throw new Error('Invalid Niche');
      const slot = niche.slots.find(s => s.id === action.slotId);
      if (!slot) throw new Error('Invalid Slot');

      const check = canCommitToSlot(state, action.player, creature, niche, slot);
      if (!check.ok) throw new Error(check.reason);

      const affectedUids = [creature.uid];
      const stressedUids: string[] = [];
      const slotWasEmpty = getSlotOccupants(state, niche.id, slot.id).length === 0;

      creature.location = { zone: 'niche', nicheId: niche.id, slotId: slot.id };
      creature.faceDown = false;

      let extraNote = '';
      let biomassDelta: ActionEvent['biomassDelta'];

      // Dr. Aris Solis Epoch II (Desert Ambush): first Predator to claim an empty Named Slot each Gen gets +1T!
      if (
        p.biologistId === 'aris' &&
        p.epoch === 2 &&
        def.kind === 'Predator' &&
        slot.max === 1 &&
        slotWasEmpty &&
        !p.firstPredatorContestedThisGen
      ) {
        p.firstPredatorContestedThisGen = true;
        creature.tempThreat += 1;
        extraNote += ' · +1T (Epoch II)';
      }

      // Prof. Bramble Epoch II (Root Network): first Prey to Contest each Gen gets +1F (+2F if docked on Abundant Plant)!
      if (p.biologistId === 'bramble' && p.epoch === 2 && def.kind === 'Prey' && !p.epochAbilityUsedThisGen) {
        p.epochAbilityUsedThisGen = true;
        const onAbundant = creature.hostUids.some(hUid => {
          const host = findBoardUnit(state, hUid);
          if (!host || host.isWasteland) return false;
          const hd = cardDef(host.defId);
          return hd.kind === 'Plant' && (hd.keywords.includes('Abundant') || (hd.supportCapacity ?? 1) >= 2);
        });
        const bonusF = onAbundant ? 2 : 1;
        creature.tempForage += bonusF;
        extraNote += ` · +${bonusF}F (Root Network)`;
      }

      // Desert Ostrich: first into empty Named Slot -> +1 Forage & +1 direct Biomass!
      if (creature.defId === 'desert_ostrich' && slot.max === 1 && slotWasEmpty) {
        creature.tempForage += 1;
        awardBiomass(state, action.player, 1, 'Desert Ostrich Sprint');
        biomassDelta = { player: action.player, amount: 1, reason: 'First-Mover Sprint' };
        extraNote += ' · +1F & +1 Bio!';
      }

      // Emperor Scorpion: deal -1 Forage this Dusk to weakest opposing Exposed Prey here
      if (creature.defId === 'emperor_scorpion') {
        const weakPrey = opp.board
          .filter(
            u =>
              !u.stressed &&
              !u.parasiteFor &&
              !u.faceDown &&
              u.location.zone === 'niche' &&
              u.location.nicheId === niche.id &&
              cardDef(u.defId).kind === 'Prey'
          )
          .sort((a, b) => (cardDef(a.defId).forage ?? 0) + a.tempForage - ((cardDef(b.defId).forage ?? 0) + b.tempForage))[0];
        if (weakPrey) {
          const wSlot = niche.slots.find(s => s.id === (weakPrey.location as { slotId: string }).slotId);
          if (!wSlot?.protected) {
            weakPrey.tempForage -= 1;
            affectedUids.push(weakPrey.uid);
            extraNote += ` · Stung ${cardDef(weakPrey.defId).name} (-1F)!`;
          }
        }
      }

      // Orca Pod (Wave-Wash): drags 1 Sheltered rival Prey into this Niche's open floor!
      if (creature.defId === 'orca_pod') {
        const shelteredPrey = opp.board
          .filter(u => !u.isWasteland && !u.parasiteFor && isOrganismActive(state, u) && u.location.zone === 'home' && cardDef(u.defId).kind === 'Prey')
          .sort((a, b) => (cardDef(b.defId).forage ?? 0) - (cardDef(a.defId).forage ?? 0))[0];
        if (shelteredPrey) {
          const openSlot = niche.slots.find(s => s.max > 1) ?? niche.slots[niche.slots.length - 1];
          shelteredPrey.location = { zone: 'niche', nicheId: niche.id, slotId: openSlot.id };
          shelteredPrey.faceDown = false;
          affectedUids.push(shelteredPrey.uid);
          extraNote += ` · Wave-Washed ${cardDef(shelteredPrey.defId).name}!`;
          addLog(state, `Orca Pod wave-washed ${cardDef(shelteredPrey.defId).name} into ${niche.name} (${openSlot.label})!`);
        }
      }

      addLog(state, `${p.name} committed ${def.name} to ${niche.name} (${slot.label}).`);
      recordActionEvent(state, {
        player: action.player,
        kind: 'contest_niche',
        defId: creature.defId,
        verb: 'CONTESTED NICHE',
        title: def.name,
        subtitle: `${niche.name} · ${slot.label}${extraNote}`,
        nicheId: niche.id,
        slotId: slot.id,
        affectedUids,
        stressedUids,
        biomassDelta,
      });

      advanceTurn(state);
      return state;
    }

    case 'EVOLUTION_RUMMAGE': {
      if (state.phase !== 'daylight' || state.activePlayer !== action.player) throw new Error('Not your turn');
      const p = state.players[action.player];
      if (!p.pendingEvolutionRummage) throw new Error('No Evolution Rummage available');
      p.pendingEvolutionRummage = false;

      if (action.discardHandIndex !== null && action.discardHandIndex >= 0 && action.discardHandIndex < p.hand.length) {
        const [pitched] = p.hand.splice(action.discardHandIndex, 1);
        p.discardPile.push(pitched);
        drawCards(state, p, 1);
        addLog(state, `${p.name} used Evolution Rummage (pitched ${cardDef(pitched).name}, drew 1 from evolved Library)!`);
        recordActionEvent(state, {
          player: action.player,
          kind: 'rummage',
          defId: pitched,
          verb: 'EVOLUTION RUMMAGE',
          title: `Rummaged ${cardDef(pitched).name}`,
          subtitle: 'Pitched 1 & drew 1 fresh card from evolved Library (free action)',
        });
      } else {
        addLog(state, `${p.name} kept their hand (skipped Evolution Rummage).`);
        recordActionEvent(state, {
          player: action.player,
          kind: 'rummage',
          verb: 'EVOLUTION RUMMAGE',
          title: 'Kept Hand',
          subtitle: 'Skipped free Evolution Rummage',
        });
      }
      // Free action: does NOT pass turn priority!
      return state;
    }

    case 'HARD_PASS': {
      if (state.phase !== 'daylight' || state.activePlayer !== action.player) throw new Error('Not your turn');
      const p = state.players[action.player];
      p.passed = true;
      const claimedInit = !state.firstPassedThisGen;
      let extraPassNote = '';
      if (claimedInit) {
        state.firstPassedThisGen = action.player;
        addLog(state, `${p.name} passed first (claims Initiative & Niche tiebreaker!).`);
        // Dr. Linnea Frost Epoch II (Winter Reserve): Hard Pass first -> Cleanse 1 Stressed / purge 1 Parasite & +1 Bonus Dawn Draw!
        if (p.biologistId === 'linnea' && p.epoch === 2) {
          const cleaned = cleanseOneOrganism(state, action.player);
          p.pendingBonusDawnDraw += 1;
          extraPassNote = cleaned
            ? ` · Winter Reserve: ${cleaned} & +1 Dawn Draw!`
            : ' · Winter Reserve: +1 Bonus Dawn Draw!';
          addLog(state, `Dr. Linnea Frost Winter Reserve triggered${extraPassNote}`);
        }
      } else {
        addLog(state, `${p.name} passed.`);
      }
      recordActionEvent(state, {
        player: action.player,
        kind: 'hard_pass',
        verb: 'HARD PASS',
        title: claimedInit ? 'Claimed Initiative' : 'Passed Daylight',
        subtitle: (claimedInit ? 'Acts first next Gen & wins ties' : 'Resolving Dusk!') + extraPassNote,
      });
      advanceTurn(state);
      return state;
    }

    case 'ASSIGN_DRIFT': {
      if (state.phase !== 'dusk_drift') throw new Error('Not in Dusk Drift phase');
      const drifters = getDriftingUnits(state, action.player);
      const affectedUids: string[] = [];
      const unlockedNiches = state.activeNiches.filter(id => !isNicheLocked(state, id));
      for (const u of drifters) {
        const uDef = cardDef(u.defId);
        const eligibleNiches = unlockedNiches.filter(
          id => uDef.kind !== 'Predator' || uDef.keywords.includes('Pack') || !hasPredatorInNiche(state, action.player, id)
        );
        if (eligibleNiches.length === 0) {
          u.location = { zone: 'home' };
          addLog(state, `${uDef.name} returned Home (no eligible open Niche!).`);
          continue;
        }
        const pick = action.assignments[u.uid];
        const fallbackNicheId = eligibleNiches[0];
        const targetNicheId = pick && eligibleNiches.includes(pick.nicheId) ? pick.nicheId : fallbackNicheId;
        const niche = NICHES[targetNicheId];
        let targetSlot = niche.slots.find(s => s.id === pick?.slotId);
        if (
          !targetSlot ||
          isSlotLocked(state, niche.id, targetSlot.id) ||
          (targetSlot.role !== 'Any' && targetSlot.role !== uDef.kind) ||
          getSlotOccupants(state, niche.id, targetSlot.id).length >= targetSlot.max
        ) {
          targetSlot = niche.slots.find(s => s.max > 1) ?? niche.slots[niche.slots.length - 1];
        }
        u.location = { zone: 'niche', nicheId: niche.id, slotId: targetSlot.id };
        u.driftChosenNicheId = niche.id;
        affectedUids.push(u.uid);
        addLog(state, `${uDef.name} dropped from Currents into ${niche.name} (${targetSlot.label})!`);
      }

      recordActionEvent(state, {
        player: action.player,
        kind: 'assign_drift',
        verb: 'DUSK DRIFT DROP',
        title: `${drifters.length} Drifter(s) Landed`,
        subtitle: 'Entering Dusk Showdown',
        affectedUids,
      });

      const opp = otherPlayer(action.player);
      if (getDriftingUnits(state, opp).length > 0) {
        state.activePlayer = opp;
      } else {
        resolveDuskAndCensus(state);
      }
      return state;
    }
  }
}
