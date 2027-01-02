import { BIOLOGISTS, CARDS, getCoreNicheIdsByTier, NICHES, STARTER_DECKS } from './cards';
import {
  canActivateBiologistSingleUse,
  countHealthyFlora,
  exileFromSharedDiscard,
  getEffectiveCardCost,
  getNicheDef,
  hasCanopyShelter,
  isCreatureUnit,
  isFloraUnit,
  notifyFriendlyFloraStressed,
  performRummage,
  performScout,
  resolveV15BiologistSingleUse,
  resolveV15Event,
  resolveV15NicheBounty,
  resolveV15Perish,
  spawnFodderToken,
  triggerAltaiIbexOnWeatherShift,
  triggerReefSanctuaryCommit,
  type BiologistReadyCheck,
  type V15Deps,
} from './v15Helpers';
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

export { getNicheDef, getEffectiveCardCost, countHealthyFlora };

export const DEFAULT_BIOMASS_GOAL = 26;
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

/** v1.5 (DL-023): Epoch I draws 1/Gen; Epoch II–III draw 2/Gen. */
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

/** Guarantees >=2 Flora in every opening 7-card hand to prevent Turn 1–2 Flora screw. */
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
    pendingBonusDawnAspectMana: {},
    pendingEvolutionRummage: false,
    bonusMana: emptyBonusMana(),
    passed: false,
    biologistSingleUseSpent: false,
    biologistUnlocked: false,
    biologistBaseUsedThisGen: false,
    friendlyFloraStressedThisGen: false,
    ambushRevealedThisMatch: 0,
    weatherActionsThisMatch: 0,
    ambushDiscountUsedThisGen: false,
    nadiyaDoubleDriftUsedThisGen: false,
    lastReshuffleSeq: 0,
    lastDrawSeq: 0,
    lastDrawCount: 0,
  });

  const state: GameState = {
    version: 5,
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
      early_g2: getCoreNicheIdsByTier('early_g2'),
      early_g3: getCoreNicheIdsByTier('early_g3'),
      early_g4: getCoreNicheIdsByTier('early_g4'),
      mid_utility: getCoreNicheIdsByTier('mid_utility'),
      climax_utility: getCoreNicheIdsByTier('climax_utility'),
    },
    activeNiches: [],
    temporaryNiches: {},
    nichePoolReductions: {},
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
  shuffleInPlace(state.nicheDecks.early_g2, state);
  shuffleInPlace(state.nicheDecks.early_g3, state);
  shuffleInPlace(state.nicheDecks.early_g4, state);
  shuffleInPlace(state.nicheDecks.mid_utility, state);
  shuffleInPlace(state.nicheDecks.climax_utility, state);

  drawCards(state, state.players.p1, STARTING_HAND_SIZE);
  drawCards(state, state.players.p2, STARTING_HAND_SIZE);
  ensureOpeningPlant(state, state.players.p1);
  ensureOpeningPlant(state, state.players.p2);

  addLog(state, `Generation 1 begins! Cultivate Flora or pitch a card face-down as Peat (+1E) or Fodder (1◇ Socket). Gen 2 opens a 3B Skirmish Niche.`);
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
export function lingerActiveWeather(state: GameState, actorPid?: PlayerId): boolean {
  if (!canLingerWeather(state)) return false;
  const active = state.activeWeather[0]!;
  active.lingering = true;
  active.lingeredTonight = true;
  active.turnsRemaining = 2;
  const ap = actorPid ?? state.activePlayer;
  if (ap) {
    const p = state.players[ap];
    p.weatherActionsThisMatch++;
    if (p.biologistId === 'anara_baatar' && !p.biologistBaseUsedThisGen) {
      p.biologistBaseUsedThisGen = true;
      performScout(state, ap, 1, addLog);
      addLog(state, `🌪️ Dr. Anara Baatar (Barometric Sense): Scouted 1 on Linger!`);
    }
  }
  triggerAltaiIbexOnWeatherShift(state, { isOrganismDormant, findValidHostUids, addLog });
  return true;
}

/** Arid Evaporate / direct Weather clear: clears active Weather immediately (even if Lingering). */
export function clearActiveWeather(state: GameState, actorPid?: PlayerId): ActiveWeather | null {
  const active = state.activeWeather[0] ?? null;
  if (!active) return null;
  state.activeWeather = [];
  const ap = actorPid ?? state.activePlayer;
  if (ap) {
    const p = state.players[ap];
    p.weatherActionsThisMatch++;
    if (p.biologistId === 'anara_baatar' && !p.biologistBaseUsedThisGen) {
      p.biologistBaseUsedThisGen = true;
      performScout(state, ap, 1, addLog);
      addLog(state, `🌪️ Dr. Anara Baatar (Barometric Sense): Scouted 1 on Evaporate!`);
    }
  }
  triggerAltaiIbexOnWeatherShift(state, { isOrganismDormant, findValidHostUids, addLog });
  return active;
}

export function flushForecastWeather(state: GameState): boolean {
  if (!state.forecastWeather) return false;
  const old = state.forecastWeather;
  state.players[old.owner].discardPile.push(old.defId);
  state.forecastWeather = null;
  addLog(state, `Flushed queued Forecast (${old.name})!`);
  return true;
}

/** Dawn-Fade Weather + Incoming Forecast Front: Clear Skies -> Active (Fresh); Active Weather -> Queued in Forecast for next Dawn (1 full Gen). */
function castWeatherFront(
  state: GameState,
  def: CardDefinition,
  owner: PlayerId,
  targetUid?: string
): { mode: 'active' | 'forecast'; replacedForecastName?: string } {
  const p = state.players[owner];
  p.weatherActionsThisMatch++;
  if (def.id === 'high_tide') performScout(state, owner, 2, addLog);
  if (def.id === 'jet_stream') {
    performScout(state, owner, 3, addLog);
    drawCards(state, p, 1);
    // Jet Stream immediate sky authority: displaces non-Lingering Active Weather straight into Active!
    if (state.activeWeather.length === 0 || !state.activeWeather[0].lingering) {
      if (state.activeWeather[0]) {
        state.players[state.activeWeather[0].owner].discardPile.push(state.activeWeather[0].defId);
      }
      state.activeWeather = [
        {
          defId: def.id,
          owner,
          name: def.name,
          activeAtDawn: false,
          lingering: false,
          lingeredTonight: false,
          turnsRemaining: 2,
        },
      ];
      triggerAltaiIbexOnWeatherShift(state, { isOrganismDormant, findValidHostUids, addLog });
      return { mode: 'active' };
    }
  }

  const nativeLingering = def.keywords.includes('Lingering') || def.id === 'spring_sunshower';
  if (state.activeWeather.length === 0) {
    const entry: ActiveWeather = {
      defId: def.id,
      owner,
      name: def.name,
      activeAtDawn: nativeLingering,
      lingering: nativeLingering,
      lingeredTonight: false,
      turnsRemaining: nativeLingering ? 1 : 2,
    };
    state.activeWeather = [entry];
    if (def.id === 'pollen_bloom') {
      if (!p.pendingBonusDawnAspectMana) p.pendingBonusDawnAspectMana = {};
      p.pendingBonusDawnAspectMana.V = (p.pendingBonusDawnAspectMana.V ?? 0) + 1;
    } else if (def.id === 'spring_sunshower') {
      const prey =
        p.board.find(u => u.uid === targetUid && isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey') ??
        p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone !== 'home') ??
        p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && !u.stressed);
      if (prey) prey.tempForage += 1;
    }
    triggerAltaiIbexOnWeatherShift(state, { isOrganismDormant, findValidHostUids, addLog });
    return { mode: 'active' };
  }
  const replacedForecastName = state.forecastWeather?.name;
  if (state.forecastWeather) {
    state.players[state.forecastWeather.owner].discardPile.push(state.forecastWeather.defId);
  }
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
  triggerAltaiIbexOnWeatherShift(state, { isOrganismDormant, findValidHostUids, addLog });
  return { mode: 'forecast', replacedForecastName };
}

// ===== ADAPTATIONS, LOCKS & CONSTRUCTED NICHE HELPERS =====

export function hasAdaptation(state: GameState, pid: PlayerId, defId: string): boolean {
  return (state.activeAdaptations ?? []).some(a => a.owner === pid && a.defId === defId);
}

export function isPolarBlizzardActive(state: GameState): boolean {
  const id = state.activeWeather[0]?.defId;
  return id === 'whiteout_blizzard' || id === 'polar_vortex' || id === 'rime_squall';
}

export function isNicheLocked(state: GameState, nicheId: string): boolean {
  return (state.lockedNiches ?? []).includes(nicheId);
}

export function isSlotLocked(state: GameState, nicheId: string, slotId: string): boolean {
  return (state.lockedSlots ?? []).includes(`${nicheId}:${slotId}`);
}

export function getEffectivePlantAspects(_state: GameState | undefined, _pid: PlayerId, plant: BoardOrganism): Aspect[] {
  if (plant.isUmbralSoil) return ['U'];
  if (plant.reclaimedAspect) return [plant.reclaimedAspect];
  if (plant.isWasteland) return [];
  const def = cardDef(plant.defId);
  if (def.socketAspectMode === 'STAR') return ['V', 'A', 'Q', 'F', 'U'];
  return def.aspects;
}

/** Keeps Constructed Niches (Dam-Building Beaver & Channel-Carving Hippo -> The Timber Pond) synchronized with board state. */
export function syncConstructedNiches(state: GameState): void {
  if (!state.constructedNiches) state.constructedNiches = [];
  const links: GameState['constructedNiches'] = [];
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    for (const u of state.players[pid].board) {
      if ((u.defId === 'dam_building_beaver' || u.defId === 'channel_carving_hippo') && isOrganismActive(state, u)) {
        links.push({ nicheId: 'timber_pond', owner: pid, sourceUid: u.uid });
      }
    }
  }
  state.constructedNiches = links;

  const hasTimberPond = state.activeNiches.includes('timber_pond');
  if (state.generation >= 2 && links.length > 0) {
    if (!hasTimberPond) {
      state.activeNiches.push('timber_pond');
      const builderName = cardDef(state.players[links[0].owner].board.find(b => b.uid === links[0].sourceUid)?.defId ?? 'dam_building_beaver').name;
      addLog(state, `${builderName} constructed The Timber Pond as an extra Niche on the Horizon!`);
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
  if (isFodderUnit(host) || host.isUmbralSoil || host.reclaimedAspect) {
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

  if (host.stressed) {
    // Saprophyte Creatures stay fed on Stressed Flora!
    if (depDef.keywords.includes('Saprophyte') && isFloraUnit(host)) {
      return true;
    }
    // Weathered Prey stay fed even when their linked Arid/Frigid Plant is Stressed!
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
  if (unit.isWasteland || unit.isUmbralSoil || unit.reclaimedAspect || unit.parasiteFor || unit.isWanderingToken) return false;
  const def = cardDef(unit.defId);
  if (def.kind === 'Plant') return false;
  if (def.foodReq.kind === 'none') return false;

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

/** Permanent accumulated Biomass score for a player. */
export function getPlayerBiomass(state: GameState, pid: PlayerId): number {
  return state.players[pid].biomass;
}

export function getOrganismBiomass(_state: GameState, unit: BoardOrganism): number {
  if (unit.isWasteland || unit.parasiteFor) return 0;
  return cardDef(unit.defId).biomass;
}

/** Migration: ONLY Nomadic creatures (or unanchored Ambush arrivals / tempNomadic) can Migrate sockets! */
export function canMigrateCreature(
  state: GameState,
  pid: PlayerId,
  creature: BoardOrganism
): { ok: boolean; reason?: string } {
  if (creature.isWasteland || creature.parasiteFor || creature.isWanderingToken) return { ok: false, reason: 'Cannot Migrate' };
  if (creature.stressed) return { ok: false, reason: 'Creature is Stressed' };
  if (creature.location.zone !== 'home') return { ok: false, reason: 'Must be at Home to Migrate' };
  if (creature.migratedThisGen) return { ok: false, reason: 'Already Migrated this Gen' };
  const def = cardDef(creature.defId);
  if (def.kind !== 'Prey' && def.kind !== 'Predator') return { ok: false, reason: 'Only Creatures can Migrate' };
  const isUnanchored = creature.hostUids.length === 0;
  if (!def.keywords.includes('Nomadic') && !creature.tempNomadic && !isUnanchored) {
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

  const saprophyte = def.keywords.includes('Saprophyte');
  const targetKind = req.kind === 'plant' ? 'Plant' : 'Prey';
  const hostAspects = (u: BoardOrganism): Aspect[] => {
    if (targetKind === 'Plant') return getEffectivePlantAspects(state, pid, u);
    const hd = cardDef(u.defId);
    return hd.socketAspectMode === 'STAR' ? ['V', 'A', 'Q', 'F', 'U'] : hd.aspects;
  };

  const isAnyHealthyHost = (u: BoardOrganism): boolean => {
    if (u.parasiteFor || isPeatUnit(u)) return false;
    if (isFodderUnit(u)) {
      return targetKind === 'Plant' && !u.stressed && getOpenSockets(state, u, excludeChildUid) > 0;
    }
    const ud = cardDef(u.defId);
    if (ud.kind !== targetKind) return false;
    if (getOpenSockets(state, u, excludeChildUid) <= 0) return false;
    if (u.stressed) {
      if (saprophyte && targetKind === 'Plant') return true;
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
  const droughtActive = state?.activeWeather[0]?.defId === 'scorching_drought';
  for (const u of player.board) {
    if (u.stressed || u.exerted || u.parasiteFor || u.frozenThisGen) continue;
    if (isFodderUnit(u)) continue;
    if (u.isWasteland) {
      sources.push({ kind: 'plant', uid: u.uid, aspects: [], amount: 1, safetyRank: 1 });
      continue;
    }
    if (u.isUmbralSoil) {
      sources.push({ kind: 'plant', uid: u.uid, aspects: ['U'], amount: 1, safetyRank: 2 });
      continue;
    }
    if (u.reclaimedAspect) {
      sources.push({ kind: 'plant', uid: u.uid, aspects: [u.reclaimedAspect], amount: 1, safetyRank: 2 });
      continue;
    }
    const def = cardDef(u.defId);
    if (def.kind !== 'Plant') continue;
    const dependents = player.board.filter(d => !d.parasiteFor && d.hostUids.includes(u.uid));
    let safetyRank = dependents.length === 0 ? 2 : 4 + dependents.length;
    if (u.defId === 'boreal_spruce') safetyRank += 6; // Prefer keeping Boreal Spruce un-exerted for Dusk +1C bank
    if (u.parched || (droughtActive && !isWeatheredDef(def))) safetyRank += 25;

    const energyAspects: Aspect[] =
      def.energyOutputMode === 'STAR'
        ? ['V', 'A', 'Q', 'F', 'U']
        : def.energyOutputMode === 'MIX_VC'
          ? ['V']
          : def.energyOutputMode === 'MIX_UC'
            ? ['U']
            : def.aspects;

    sources.push({
      kind: 'plant',
      uid: u.uid,
      aspects: energyAspects,
      amount: def.manaOutput ?? 1,
      parched: Boolean(u.parched),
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

/** Exerts a Plant and resolves Parched & Scorching Drought traps! */
function exertPlant(state: GameState, plant: BoardOrganism): void {
  plant.exerted = true;
  if (plant.isWasteland) return;

  // Parched trap OR Scorching Drought Weather: non-Weathered Flora Stresses when Exerted!
  const droughtHit =
    state.activeWeather[0]?.defId === 'scorching_drought' &&
    !isWeatheredDef(cardDef(plant.defId));
  if (plant.parched || droughtHit) {
    plant.parched = false;
    applyStress(state, plant, droughtHit ? 'Scorching Drought (Exerted)' : 'Exerted while Parched', true);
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
  _altExertUid?: string,
  _decomposeUid?: string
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
    if (def.manaCost > 0) {
      const payment = findManaPayment(player, def.manaCost, def.aspectPips, def.anyOfPip, state);
      if (!payment) return { ok: false, reason: `Need ${def.manaCost} Energy (${def.aspectPips.join('') || 'any'})` };
    }
    return { ok: true };
  }

  const effectiveManaCost = getEffectiveCardCost(state, pid, def, false);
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

  if (def.id === 'solar_surge') {
    if (!player.board.some(u => isFloraUnit(u) && !u.stressed)) {
      return { ok: false, reason: 'Need a Healthy Flora to Stress' };
    }
  }
  if (def.id === 'whale_fall') {
    if (!player.board.some(u => isCreatureUnit(u) && !u.isWanderingToken)) {
      return { ok: false, reason: 'Need a friendly Creature to sacrifice' };
    }
  }
  if (def.id === 'reapers_toll') {
    const totalDisc = state.players.p1.discardPile.length + state.players.p2.discardPile.length;
    if (totalDisc < 2) return { ok: false, reason: 'Need ≥2 cards in shared Discard' };
    if (![...opp.board, ...player.board].some(u => isCreatureUnit(u) && u.stressed)) {
      return { ok: false, reason: 'Need a Stressed Creature target' };
    }
  }
  if (def.id === 'black_spore_blight') {
    const totalDisc = state.players.p1.discardPile.length + state.players.p2.discardPile.length;
    if (totalDisc < 4) return { ok: false, reason: 'Need ≥4 cards in shared Discard' };
    if (!opp.board.some(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone === 'niche')) {
      return { ok: false, reason: 'Need an opposing Prey in a Niche' };
    }
  }
  if (def.id === 'festering_wound') {
    if (!opp.board.some(u => isCreatureUnit(u) && (u.stressed || u.location.zone !== 'home'))) {
      return { ok: false, reason: 'Need an Exposed or Stressed opposing Creature' };
    }
  }
  if (def.id === 'spore_snare') {
    const totalDisc = state.players.p1.discardPile.length + state.players.p2.discardPile.length;
    const hasTarget = opp.board.some(u => {
      if (!isCreatureUnit(u) || CARDS[u.defId]?.kind !== 'Prey' || u.location.zone === 'home') return false;
      const baseF = (CARDS[u.defId].forage ?? 0) + u.tempForage;
      return baseF <= 2 || totalDisc >= 2;
    });
    if (!hasTarget) return { ok: false, reason: 'Need an Exposed opposing Prey (≤2F, or ≥2 Discard to exile)' };
  }
  if (def.id === 'compost_necromancy') {
    const canRevive = [...player.discardPile, ...opp.discardPile].some(cid => {
      const cd = CARDS[cid];
      if (!cd || (cd.kind !== 'Prey' && cd.kind !== 'Predator')) return false;
      if (cd.keywords.includes('Invasive') || cd.keywords.includes('Apex Displace')) return false;
      return findValidHostUids(state, pid, cid) !== null;
    });
    if (!canRevive) return { ok: false, reason: 'No reanimatable Creature in Discard with open sockets' };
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
  if (state.activeWeather[0]?.defId === 'whiteout_blizzard' && !isWeatheredDef(def)) {
    return { ok: false, reason: 'Blocked by Whiteout Blizzard' };
  }
  if (!def.keywords.includes('Ambush')) return { ok: false, reason: 'Card does not have Ambush' };
  const effectiveCost = getEffectiveCardCost(state, pid, def, true);
  const payment = findManaPayment(player, effectiveCost, def.aspectPips, def.anyOfPip, state);
  if (!payment) return { ok: false, reason: `Need ${effectiveCost} Energy` };
  const hosts = findValidHostUids(state, pid, defId);
  if (!hosts) {
    return {
      ok: false,
      reason: `Needs open ${def.foodReq.kind === 'prey' ? 'Prey' : 'Plant'} socket(s) to dock Ambush`,
    };
  }
  return { ok: true };
}

export function canPayMana(
  state: GameState,
  pid: PlayerId,
  cost: number,
  aspectPips: Aspect[],
  anyOfPip?: Aspect[],
  excludePlantUid?: string
): boolean {
  return findManaPayment(state.players[pid], cost, aspectPips, anyOfPip, state, excludePlantUid) !== null;
}

export function checkBiologistSingleUse(state: GameState, pid: PlayerId): BiologistReadyCheck {
  return canActivateBiologistSingleUse(
    state,
    pid,
    (st, p, cost, pips, anyOfPip, excludePlantUid) =>
      findManaPayment(st.players[p], cost, pips, anyOfPip, st, excludePlantUid) !== null,
    canLingerWeather,
    findValidHostUids
  );
}

function makeV15Deps(): V15Deps {
  return {
    otherPlayer,
    cardDef,
    addLog,
    drawCards: (st, pid, count) => drawCards(st, st.players[pid], count),
    makeUid,
    isFodderUnit,
    isPeatUnit,
    isWeatheredDef,
    hasAdaptation,
    isOrganismActive,
    isOrganismDormant,
    getBracedValue,
    canBounceUnit,
    countDependentsOnHost,
    findValidHostUids,
    applyStressDetailed,
    parchPlant,
    cleanseOneOrganism,
    purgeParasitesOnHost,
    killCreature: (st, boardOwner, uid, reason, duringDusk = false) =>
      killCreatureToFodder(st, boardOwner, uid, reason, duringDusk),
    awardBiomass: (st, pid, amount, reason) => awardBiomass(st, pid, amount, reason),
    canLingerWeather,
    lingerActiveWeather,
    evaporateActiveWeather: (st, actorPid) => clearActiveWeather(st, actorPid) !== null,
    flushForecastWeather,
    syncConstructedNiches,
    isNicheLocked,
    canPayEnergy: (st, pid, cost, pips, anyOfPip, excludePlantUid) =>
      findManaPayment(st.players[pid], cost, pips, anyOfPip, st, excludePlantUid) !== null,
    payEnergy: (st, pid, cost, pips, anyOfPip, excludePlantUid) => {
      const plan = findManaPayment(st.players[pid], cost, pips, anyOfPip, st, excludePlantUid);
      if (!plan) throw new Error(`Need ${cost} Energy`);
      spendManaPayment(st, st.players[pid], plan, cost);
    },
  };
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

/**
 * v1.5 Creature Death -> Perish Resolution (DL-015):
 * Removes a dying Creature, unanchors dependents, starves Parasites, resolves Perish triggers
 * (Umbral Flora-flip Perish units flip onto owner's Flora row; others enter Discard & resolve Perish).
 */
function killCreatureToFodder(
  state: GameState,
  boardOwner: PlayerId,
  uid: string,
  reason: string,
  duringDusk = false
): BoardOrganism | null {
  const board = state.players[boardOwner].board;
  const idx = board.findIndex(u => u.uid === uid);
  if (idx === -1) return null;
  const [dying] = board.splice(idx, 1);
  const def = cardDef(dying.defId);
  const realOwner = dying.parasiteFor ?? boardOwner;

  if (dying.isWanderingToken) {
    syncConstructedNiches(state);
    return dying;
  }

  state.players[realOwner].creatureDiedOrOverwhelmedThisGen = true;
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

  const perishRes = resolveV15Perish(state, dying, realOwner, duringDusk, makeV15Deps());
  if (!perishRes.flippedToBoard && !dying.isWasteland && !def.isToken) {
    state.players[realOwner].discardPile.push(dying.defId);
  }
  syncConstructedNiches(state);
  if (!perishRes.flippedToBoard) {
    addLog(state, `💀 ${def.name} (${state.players[realOwner].name}) died (${reason}).`);
  }
  return dying;
}

/** Ecological Parasite Counterplay: when a host becomes Stressed or leaves play, any Parasites docked on it starve & go to Discard! */
function purgeParasitesOnHost(state: GameState, hostOwner: PlayerId, hostUid: string, reason: string): string[] {
  const board = state.players[hostOwner].board;
  const detachedNames: string[] = [];
  for (let i = board.length - 1; i >= 0; i--) {
    const p = board[i];
    if (p.parasiteFor && p.hostUids.includes(hostUid)) {
      board.splice(i, 1);
      const pDef = cardDef(p.defId);
      if (!pDef.isToken) state.players[p.parasiteFor].discardPile.push(p.defId);
      detachedNames.push(pDef.name);
      addLog(state, `💀 ${pDef.name} starved (${reason})!`);
    }
  }
  return detachedNames;
}

/** Cleanse helper: heals 1 Stressed organism (Predator -> Prey -> Plant) OR purges 1 Parasite off `pid`'s board! */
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

/** Plant Trap: Parches target Plant — Weathered Plants resist; Exerted Plants Stress immediately; Ready Plants arm a Parched trap! */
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

  // Double-Stress Natural Death: Stressing an already-Stressed CREATURE kills it & triggers Perish!
  // Plants NEVER die from Stress (they remain Stressed and regrow at Dawn).
  if (unit.stressed) {
    if (def.kind === 'Plant') return { applied: false, diedToFodder: false };
    killCreatureToFodder(state, unit.owner, unit.uid, `Double-Stress: ${reason}`, !isDaylight);
    return { applied: true, diedToFodder: true };
  }

  unit.stressed = true;
  unit.exerted = false;
  unit.parched = false;

  if (!isDaylight && def.kind !== 'Plant') {
    unit.duskStressedSkipNextDawn = true;
  }

  if (isDaylight && unit.location.zone !== 'home') {
    unit.location = { zone: 'home' };
    unit.faceDown = false;
  }

  if (def.kind === 'Plant') {
    notifyFriendlyFloraStressed(state, unit.owner, addLog);
  }

  purgeParasitesOnHost(state, unit.owner, unit.uid, `${def.name} became Stressed`);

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
  if (creature.isWasteland) return { ok: false, reason: 'Flora cannot Contest' };
  if (creature.parasiteFor) return { ok: false, reason: 'Parasites cannot Contest Niches' };
  const def = cardDef(creature.defId);
  if (def.keywords.includes('ShelterOnly')) return { ok: false, reason: `${def.name} stays Sheltered at Home` };
  if (creature.stressed) return { ok: false, reason: 'Creature is Stressed' };
  if (creature.acclimating) return { ok: false, reason: 'Acclimating (enters ready next Dawn)' };
  if (isOrganismDormant(state, creature)) return { ok: false, reason: 'Food Link snapped (Dormant)' };
  if (def.kind !== 'Prey' && def.kind !== 'Predator') return { ok: false, reason: 'Only Creatures can Contest' };
  if (creature.location.zone !== 'home') return { ok: false, reason: 'Already Committed' };
  if (isNicheLocked(state, niche.id)) return { ok: false, reason: 'Niche is Sealed by Glacier Seal' };
  if (isSlotLocked(state, niche.id, slot.id)) return { ok: false, reason: 'Slot is Frozen' };

  const p = state.players[pid];
  if (def.kind === 'Prey' && p.biologistId === 'henrik_solberg' && !p.biologistUnlocked) {
    const hasPreyHere = p.board.some(
      u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone === 'niche' && u.location.nicheId === niche.id
    );
    if (hasPreyHere) {
      return { ok: false, reason: 'Timberline Solitude: max 1 Prey per Niche until Vernal Break' };
    }
  }

  if (state.activeWeather[0]?.defId === 'whiteout_blizzard' && !isWeatheredDef(def)) {
    const nonWeatheredHere = p.board.some(
      u => isCreatureUnit(u) && !isWeatheredDef(cardDef(u.defId)) && u.location.zone === 'niche' && u.location.nicheId === niche.id
    );
    if (nonWeatheredHere) {
      return { ok: false, reason: 'Whiteout Blizzard: max 1 non-Weathered Creature here' };
    }
  }

  if (def.kind === 'Predator' && !def.keywords.includes('Pack') && !creature.tempPack && hasPredatorInNiche(state, pid, niche.id)) {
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
  const niche = getNicheDef(state, nicheId) ?? NICHES.sunlit_clearing;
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

  const weatherId = state.activeWeather[0]?.defId ?? null;
  const weatherOwner = state.activeWeather[0]?.owner ?? null;

  const visibleInNiche: Record<PlayerId, BoardOrganism[]> = { p1: [], p2: [] };
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    for (const u of state.players[pid].board) {
      if (u.stressed || u.parasiteFor || u.location.zone !== 'niche' || u.location.nicheId !== nicheId) continue;
      scores[pid].unitUids.push(u.uid);
      if (u.faceDown && !revealHidden) continue;
      visibleInNiche[pid].push(u);
    }
  }

  const defensiveShield: Record<PlayerId, number> = { p1: 0, p2: 0 };
  const preyRawList: Record<PlayerId, Array<{ uid: string; defId: string; rawForage: number; immuneToScare: boolean; braced: number; weathered: boolean }>> = {
    p1: [],
    p2: [],
  };

  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    const unitsHere = visibleInNiche[pid];
    const preyHere = unitsHere.filter(u => cardDef(u.defId).kind === 'Prey');
    const predHere = unitsHere.filter(u => cardDef(u.defId).kind === 'Predator');
    const hasHealthyShelteredPrey = p.board.some(
      u => isCreatureUnit(u) && cardDef(u.defId).kind === 'Prey' && u.location.zone === 'home' && isOrganismActive(state, u)
    );
    const healthyFloraCount = countHealthyFlora(state, pid);
    const hasGaur = preyHere.some(u => u.defId === 'forest_gaur');
    const gaurUid = preyHere.find(u => u.defId === 'forest_gaur')?.uid;

    for (const u of unitsHere) {
      const def = cardDef(u.defId);
      const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);
      const weathered = isWeatheredDef(def);

      const slotF = getEffectiveSlotForageBonus(state, slot, def, false);
      const slotT = getEffectiveSlotThreatBonus(state, slot, def);

      if (def.kind === 'Prey') {
        let f = (def.forage ?? 0) + u.tempForage + slotF;
        // DL-024 Swift Prey entry-Gen +1F burst
        if (def.keywords.includes('Swift') && u.enteredGen === state.generation) f += 1;
        // Creature passives
        if ((def.id === 'canopy_finch' || def.id === 'giant_capybara') && preyHere.length >= 2) f += 1;
        if (def.id === 'bracken_tapir' && healthyFloraCount >= 4) f += 1;
        if (hasGaur && (preyHere.filter(b => b.defId === 'forest_gaur').length >= 2 || u.uid !== gaurUid)) f += 1;
        if (def.id === 'leatherback_voyager' && preyHere.length === 1) f += 1;
        if ((def.id === 'reef_manta' || def.id === 'harp_seal') && preyHere.length === 1 && hasHealthyShelteredPrey) f += 1;
        if (def.id === 'alkali_avocet' && u.migratedThisGen) f += 1;
        if (def.id === 'tundra_caribou' && weatherId !== null) f += 1;
        if (def.id === 'marrow_millipede' || def.id === 'dune_deathstalker') {
          const sapBonus =
            weatherId === 'peat_fog' ||
            u.hostUids.some(hUid => {
              const h = p.board.find(b => b.uid === hUid);
              return h && (h.stressed || h.defId === 'rot_vein_shelf' || h.defId === 'nurse_log');
            });
          if (sapBonus) f += 1;
        }
        if (def.id === 'dusk_leech_moth' && weatherId !== null) f += 1;
        // Weather modifiers
        if (weatherId === 'pollen_bloom' && preyHere.length >= 2) f += 1;
        if (weatherId === 'high_tide' && preyHere.length === 1) f += 1;
        if (weatherId === 'rime_squall' && weatherOwner !== pid && def.keywords.includes('Swift') && !weathered) f -= 1;
        if ((weatherId === 'polar_vortex' || weatherId === 'altai_monsoonal_front') && !weathered) f -= 1;
        if (weatherId === 'altai_monsoonal_front' && weathered) f += 1;
        // DL-026 Biologist passives
        if (p.biologistId === 'prof_bramble' && p.biologistUnlocked && preyHere.length >= 2) {
          const onFodder = u.hostUids.some(hUid => {
            const h = p.board.find(b => b.uid === hUid);
            return h && isFodderUnit(h);
          });
          if (onFodder) f += 1;
        }
        if (p.biologistId === 'henrik_solberg' && preyHere.length === 1 && hasHealthyShelteredPrey) f += 1;
        if (p.biologistId === 'layla_kouri') {
          if (!def.keywords.includes('Ambush') && !p.biologistUnlocked) {
            f = Math.max(1, f - 1);
          } else if (def.keywords.includes('Ambush') && p.epoch >= 2 && p.friendlyFloraStressedThisGen) {
            f += 1;
          }
        }
        // Double Forage (Overgrowth Cataclysm) & floor penalties
        if (u.tempDoubleForage) f *= 2;
        if (u.tempForageFloorOnePenalty) f = Math.max(1, f - u.tempForageFloorOnePenalty);
        if (u.tempForageFloorZeroPenalty) f = Math.max(0, f - u.tempForageFloorZeroPenalty);

        const rawF = Math.max(0, f);
        let braced = getBracedValue(u);
        if (p.biologistId === 'katya_voronova' && (u.faceDown || u.ambushedFromHand)) braced += 1;
        if (hasAdaptation(state, pid, 'hollow_permafrost') && (def.keywords.includes('Ambush') || def.keywords.includes('Saprophyte'))) {
          braced += 1;
        }
        const immune = Boolean(slot?.immuneToScare);
        preyRawList[pid].push({ uid: u.uid, defId: u.defId, rawForage: rawF, immuneToScare: immune, braced, weathered });
        scores[pid].forage += rawF;

        if (u.defId === 'savanna_bull_elephant') defensiveShield[pid] += 2;
        if (u.defId === 'boreal_moose' && preyHere.length >= 2) defensiveShield[pid] += 1;
      } else if (def.kind === 'Predator') {
        let t = (def.threat ?? 0) + u.tempThreat + slotT + (p.predatorGlobalTempThreat ?? 0);
        if ((def.keywords.includes('Pack') || u.tempPack) && unitsHere.length >= 2) t += 1;
        if ((def.id === 'orca_outrider' || def.id === 'arctic_wolf') && predHere.length >= 2) t += 1;
        if (def.id === 'polar_bear' && state.initiative === pid) t += 1;
        if (def.id === 'horned_sand_viper' && weatherId !== null) t += 1;
        if (def.id === 'ash_stride_secretarybird' && weatherId === null) t += 1;
        if (p.biologistId === 'layla_kouri' && def.keywords.includes('Ambush') && p.epoch >= 2 && p.friendlyFloraStressedThisGen) {
          t += 1;
        }
        if ((weatherId === 'polar_vortex' || weatherId === 'altai_monsoonal_front') && !weathered) t -= 1;
        if (u.doubleThreatThisDusk) t *= 2;
        scores[pid].threat += Math.max(0, t);

        if (def.defensiveThreat) defensiveShield[pid] += def.defensiveThreat;
        if (def.id === 'giant_river_otter' && unitsHere.length >= 2) defensiveShield[pid] += 1;
      }
    }
  }

  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const opp = otherPlayer(pid);
    const breakthrough = Math.max(0, scores[opp].threat - scores[pid].threat - defensiveShield[pid]);
    scores[pid].unshieldedThreat = breakthrough;

    const canopyShield = hasCanopyShelter(state, pid);
    let effSum = 0;
    let overwhelmedCount = 0;
    for (const item of preyRawList[pid]) {
      const weatherExtraScare =
        (weatherId === 'new_moon' || weatherId === 'red_dust_haboob') && !item.weathered && !canopyShield ? 1 : 0;
      const preBracedScare = item.immuneToScare ? 0 : Math.max(0, breakthrough + weatherExtraScare);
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

  const effectivePool = Math.max(
    1,
    niche.biomassPool + (weatherId === 'spring_sunshower' ? 1 : 0) - (state.nichePoolReductions?.[nicheId] ?? 0)
  );
  const split = computeNichePoolSplit(effectivePool, scores.p1.effectiveForage, scores.p2.effectiveForage);
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    scores[pid].poolHarvest = split.poolHarvest[pid];
    scores[pid].marginSweepBio = split.marginSweep[pid];
    scores[pid].sharedGrazingBio = split.sharedGrazing[pid];

    const p = state.players[pid];
    const preyCountHere = preyRawList[pid].length;
    for (const item of preyRawList[pid]) {
      const bd = scores[pid].preyBreakdowns[item.uid];
      if (!bd || bd.effectiveForage <= 0) continue;
      const def = cardDef(item.defId);
      const unit = p.board.find(u => u.uid === item.uid);
      if (split.winner === pid) {
        let g = getGorgeValue(def);
        if (def.id === 'leatherback_voyager' && preyCountHere === 1) g = 1;
        else if (def.id === 'alkali_avocet' && unit?.migratedThisGen) g = 1;
        else if (def.id === 'pallid_fennec' && p.friendlyFloraStressedThisGen) g = 1;
        scores[pid].gorgeBio += g;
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
    // Crucible Grit (v1.5 Adaptation): 1/Gen when an opposing Creature becomes Stressed, gain +1B!
    const grit = (state.activeAdaptations ?? []).find(
      a => a.owner === rival && a.defId === 'crucible_grit' && !a.usedThisGen
    );
    if (grit) {
      grit.usedThisGen = true;
      awardBiomass(state, rival, 1, 'Crucible Grit Adaptation', biomassGains);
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
    const niche = getNicheDef(state, nicheId);
    if (!niche) continue;
    nichePreSteps[nicheId] = [];
    nicheUnitsMap[nicheId] = { p1: [], p2: [] };
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      for (const u of state.players[pid].board) {
        if (u.stressed || u.parasiteFor || u.location.zone !== 'niche' || u.location.nicheId !== nicheId) continue;
        const def = cardDef(u.defId);
        if (def.kind !== 'Prey' && def.kind !== 'Predator') continue;
        const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);
        const slotF = getEffectiveSlotForageBonus(state, slot, def, false);
        const slotT = getEffectiveSlotThreatBonus(state, slot, def);
        const initF = def.kind === 'Prey' ? Math.max(0, (def.forage ?? 0) + u.tempForage + slotF) : 0;
        const initT = def.kind === 'Predator' ? Math.max(0, ((def.threat ?? 0) + u.tempThreat + slotT) * (u.doubleThreatThisDusk ? 2 : 1)) : 0;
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
          immuneToScare: Boolean(slot?.immuneToScare),
          protectedSlot: Boolean(slot?.protected),
          stressedBeforeEval: false,
          stressedAfter: false,
        });
      }
    }
  }

  // 1. Flip Ambush creatures (played from hand!) & record Drift drops
  const shrikeArmedUids = new Set<string>();
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    for (const u of p.board) {
      if (u.stressed || u.location.zone !== 'niche') continue;
      const nicheId = u.location.nicheId;
      const niche = getNicheDef(state, nicheId);
      if (!niche) continue;
      const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);
      const slotLabel = slot?.label ?? 'Open Slot';
      const wasAmbush = Boolean(u.faceDown);
      const wasDrifting = u.driftChosenNicheId === nicheId;
      let revealNote: string | undefined;

      if (wasAmbush) {
        u.faceDown = false;
        p.ambushRevealedThisMatch += 1;
        addLog(state, `${cardDef(u.defId).name} (${p.name}) sprung its Ambush in ${niche.name}!`);

        // v1.5 Ambush Reveal Triggers
        const totalDisc = state.players.p1.discardPile.length + state.players.p2.discardPile.length;
        if (u.defId === 'nocturne_shrike' && totalDisc >= 3) {
          u.tempThreat += 1;
          shrikeArmedUids.add(u.uid);
          revealNote = '+1T & +1B Overwhelm (≥3 Discard)';
        } else if (u.defId === 'clouded_leopard') {
          const allyHere = p.board.some(
            b => b.uid !== u.uid && !b.stressed && b.location.zone === 'niche' && b.location.nicheId === nicheId
          );
          if (allyHere) {
            u.tempThreat += 1;
            revealNote = '+1T Pack Ambush!';
          }
        } else if (u.defId === 'abyssal_anglerfish' && p.committedToCurrentsThisGen) {
          u.tempThreat += 1;
          revealNote = '+1T Currents Ambush!';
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
          note: revealNote,
        });
      }
    }
  }

  // 2. Active Weather Dusk Hazard (Red-Dust Haboob: Stresses 1 Exposed non-Weathered Creature per side without Canopy Shelter!)
  for (const w of state.activeWeather) {
    if (w.defId === 'red_dust_haboob') {
      for (const pid of ['p1', 'p2'] as PlayerId[]) {
        if (hasCanopyShelter(state, pid)) continue;
        const target = state.players[pid].board
          .filter(u => isCreatureUnit(u) && !u.stressed && u.location.zone === 'niche' && !isWeatheredDef(cardDef(u.defId)))
          .sort((a, b) => (cardDef(a.defId).forage ?? cardDef(a.defId).threat ?? 0) - (cardDef(b.defId).forage ?? cardDef(b.defId).threat ?? 0))[0];
        if (target && target.location.zone === 'niche') {
          const nicheId = target.location.nicheId;
          const nicheName = getNicheDef(state, nicheId)?.name ?? nicheId;
          const def = cardDef(target.defId);
          if (applyDuskStressWithAdaptations(state, target, 'Red-Dust Haboob', biomassGains)) {
            const note = `Red-Dust Haboob Stressed ${def.name} (${state.players[pid].name}) in ${nicheName}.`;
            weatherEvents.push(note);
            const targetSummary = nicheUnitsMap[nicheId]?.[pid].find(s => s.uid === target.uid);
            if (targetSummary) {
              targetSummary.stressedBeforeEval = true;
              targetSummary.stressedAfter = true;
              targetSummary.stressReason = 'Haboob!';
              targetSummary.forage = 0;
            }
            nichePreSteps[nicheId]?.push({
              type: 'weather_hit',
              weatherDefId: w.defId,
              weatherName: w.name,
              weatherOwner: w.owner,
              targetUid: target.uid,
              targetDefId: target.defId,
              targetOwner: pid,
              stressed: true,
              note,
            });
          }
        }
      }
    }
  }

  // 3. Evaluate every active Niche -> Deterministic Combat Script, Hunt Bounties, Harvest Payout & Utility Bounties!
  const turnOrder: [PlayerId, PlayerId] = [state.initiative, otherPlayer(state.initiative)];
  const nicheWinsByPlayer: Record<PlayerId, number> = { p1: 0, p2: 0 };
  const nichesContestedWithPrey: Record<PlayerId, number> = { p1: 0, p2: 0 };

  for (const nicheId of state.activeNiches) {
    const niche = getNicheDef(state, nicheId);
    if (!niche) continue;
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

      // Track Prey contested for Nadiya Okafor & Primeval Climax
      if (activePreyBySide[defender].length > 0) {
        // counted below per niche
      }

      // v1.5 Predator Hunt Bounty & Overwhelm Triggers!
      if (overwhelmedCount > 0 && evalRes[attacker].threat > 0) {
        const hunter = state.players[attacker];
        const defenderBoard = state.players[defender].board;
        state.players[defender].creatureDiedOrOverwhelmedThisGen = true;
        let bonusBio = 0;
        const parts = [`Predator Hunt (+1 Bio · ${overwhelmedCount} Prey scared)`];

        for (const pred of activePredsBySide[attacker]) {
          if (pred.defId === 'caracal_striker' && !pred.abilityUsedThisGen) {
            pred.abilityUsedThisGen = true;
            bonusBio += 1;
            parts.push('+1 Caracal Striker');
          } else if (pred.defId === 'martial_eagle' && !pred.abilityUsedThisGen) {
            pred.abilityUsedThisGen = true;
            bonusBio += 2;
            parts.push('+2 Martial Eagle');
          } else if (pred.defId === 'trapdoor_huntsman') {
            bonusBio += 1;
            parts.push('+1 Trapdoor Huntsman');
          } else if (pred.defId === 'nocturne_shrike' && shrikeArmedUids.has(pred.uid)) {
            bonusBio += 1;
            parts.push('+1 Nocturne Shrike');
          } else if (pred.defId === 'horned_sand_viper' && !pred.abilityUsedThisGen) {
            pred.abilityUsedThisGen = true;
            bonusBio += 1;
            parts.push('+1 Horned Sand-Viper');
          } else if (pred.defId === 'wadi_monitor' && !pred.abilityUsedThisGen) {
            pred.abilityUsedThisGen = true;
            const oppFlora = defenderBoard.find(u => isFloraUnit(u) && !u.stressed && !isWeatheredDef(cardDef(u.defId)));
            if (oppFlora) parchPlant(state, oppFlora, 'Wadi Monitor');
          } else if (pred.defId === 'polar_bear' && !pred.abilityUsedThisGen && evalRes[defender].effectiveForage === 0) {
            pred.abilityUsedThisGen = true;
            drawCards(state, hunter, 1);
            parts.push('Polar Bear Clean Sweep (Draw 1)');
          } else if (pred.defId === 'orca_matriarch' && !pred.abilityUsedThisGen && activePredsBySide[attacker].length >= 2) {
            pred.abilityUsedThisGen = true;
            drawCards(state, hunter, 1);
            parts.push('Orca Matriarch Pod (Draw 1)');
          }
        }

        const huntTotal = 1 + bonusBio;
        huntBioEarned[attacker] += huntTotal;
        awardBiomass(state, attacker, huntTotal, `Predator Hunt in ${niche.name}`, biomassGains);
        const reason = parts.join(' · ');
        bountyNotes.push(`${hunter.name} Hunt Bounty: +${huntTotal} Bio!`);
        combatSteps.push({
          type: 'hunt_bounty',
          owner: attacker,
          amount: huntTotal,
          overwhelmedCount,
          sidewinderBonus: 0,
          arisEpoch3Bonus: 0,
          polarBearBonus: 0,
          sourceUids: activePredsBySide[attacker].map(p => p.uid),
          reason,
        });
      }

      // Woolly Mammoth: surviving incoming Breakthrough Threat awards +1 Biomass!
      if (evalRes[defender].unshieldedThreat > 0) {
        for (const u of activePreyBySide[defender]) {
          const bd = evalRes[defender].preyBreakdowns[u.uid];
          if (u.defId === 'woolly_mammoth' && bd && bd.effectiveForage > 0) {
            awardBiomass(state, defender, 1, 'Woolly Mammoth Unyielding', biomassGains);
          }
        }
      }

      // Steppe Lammergeier: if any Creature was Stressed in its Niche at Dusk -> +1 Biomass!
      if (overwhelmedCount > 0 && activePredsBySide[attacker].some(p => p.defId === 'steppe_lammergeier')) {
        awardBiomass(state, attacker, 1, 'Steppe Lammergeier Carrion', biomassGains);
      }
    }

    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      if (activePreyBySide[pid].length > 0) nichesContestedWithPrey[pid] += 1;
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
        if (effF <= 0) continue;
        const def = cardDef(u.defId);
        const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);
        const baseForage = def.forage ?? 0;
        const slotBonus = getEffectiveSlotForageBonus(state, slot, def, false);
        const rawForage = bd?.rawForage ?? Math.max(0, baseForage + u.tempForage + slotBonus);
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
          weatherBonus: 0,
          rawForage,
          scarePenalty,
          totalForageAdded: effF,
          newSideForage: runningForage[pid],
          immuneToScare: Boolean(bd?.immuneToScare),
        });
      }
    }

    // BEAT 5: Margin Sweep + Shared Grazing + Gorge / Scavenge + v1.5 Utility Bounties & Win Triggers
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

    // Dusk-Leech Moth: survives Dusk in a Niche where rival harvested >=1B -> Siphon 1B!
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      const oppPid = otherPlayer(pid);
      if (evalRes[oppPid].poolHarvest >= 1) {
        for (const u of activePreyBySide[pid]) {
          const bd = evalRes[pid].preyBreakdowns[u.uid];
          if (u.defId === 'dusk_leech_moth' && bd && bd.effectiveForage > 0) {
            siphonBiomass(state, pid, 1, 'Dusk-Leech Moth Siphon', biomassGains);
            bonusPayouts.push({ owner: pid, label: 'Dusk-Leech Moth Siphon +1B', amount: 1, isSiphon: true, sourceUid: u.uid, sourceDefId: u.defId });
          }
        }
      }
    }

    if (evalRes.winner) {
      const wPid = evalRes.winner;
      const lPid = otherPlayer(wPid);
      nicheWinsByPlayer[wPid] += 1;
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

      // Gorge X (Capitalizer Prey on Winning Side, surviving >0F)
      const survivingWinnerPrey = winnerPlayer.board.filter(u => {
        if (u.stressed || u.parasiteFor || u.location.zone !== 'niche' || u.location.nicheId !== nicheId) return false;
        const bd = evalRes[wPid].preyBreakdowns[u.uid];
        return cardDef(u.defId).kind === 'Prey' && Boolean(bd && bd.effectiveForage > 0);
      });

      for (const u of survivingWinnerPrey) {
        const def = cardDef(u.defId);
        let gorgeVal = getGorgeValue(def);
        if (def.id === 'leatherback_voyager' && activePreyBySide[wPid].length === 1) gorgeVal = 1;
        else if (def.id === 'alkali_avocet' && u.migratedThisGen) gorgeVal = 1;
        else if (def.id === 'pallid_fennec' && winnerPlayer.friendlyFloraStressedThisGen) gorgeVal = 1;
        if (gorgeVal > 0) {
          awardBiomass(state, wPid, gorgeVal, `${def.name} Gorge +${gorgeVal}`, biomassGains);
          const gLabel = `${def.name}: Gorge +${gorgeVal} Bio`;
          bountyNotes.push(gLabel);
          bonusPayouts.push({ owner: wPid, label: gLabel, amount: gorgeVal, isGorge: true, sourceUid: u.uid, sourceDefId: u.defId });
        }
        // Scorched Charge win bonus
        if (winnerPlayer.scorchedChargeUids?.includes(u.uid)) {
          awardBiomass(state, wPid, 1, 'Scorched Charge Win', biomassGains);
          bonusPayouts.push({ owner: wPid, label: 'Scorched Charge +1 Bio', amount: 1, sourceUid: u.uid, sourceDefId: u.defId });
        }
      }

      // Mycorrhizal Bloom Mode 2 win bonus (+1B with >=2 surviving Prey)
      if (winnerPlayer.mycorrhizalBloomNicheIds?.includes(nicheId) && survivingWinnerPrey.length >= 2) {
        awardBiomass(state, wPid, 1, 'Mycorrhizal Bloom Swarm Win', biomassGains);
        bonusPayouts.push({ owner: wPid, label: 'Mycorrhizal Bloom +1 Bio', amount: 1 });
      }

      // Reef Sanctuary Adaptation: win a Niche with a Drift Creature -> Draw 1
      if (
        hasAdaptation(state, wPid, 'reef_sanctuary') &&
        winnerPlayer.board.some(u => !u.stressed && u.location.zone === 'niche' && u.location.nicheId === nicheId && u.driftChosenNicheId === nicheId)
      ) {
        drawCards(state, winnerPlayer, 1);
        bountyNotes.push('Reef Sanctuary: Draw 1');
      }

      // Pelagic Mastery Adaptation: Sheltered Prey at Home + solo Prey Niche win -> +1B
      const hasShelteredPrey = winnerPlayer.board.some(u => isCreatureUnit(u) && cardDef(u.defId).kind === 'Prey' && u.location.zone === 'home' && isOrganismActive(state, u));
      if (hasAdaptation(state, wPid, 'pelagic_mastery') && hasShelteredPrey && activePreyBySide[wPid].length === 1) {
        awardBiomass(state, wPid, 1, 'Pelagic Mastery Solo Win', biomassGains);
        bonusPayouts.push({ owner: wPid, label: 'Pelagic Mastery +1 Bio', amount: 1 });
      }

      // Glacial Dominance: Permafrost Reign (+3B) or Whiteout Blizzard (+1B) on uncontested Niche wins!
      if (evalRes[lPid].effectiveForage === 0) {
        if (hasAdaptation(state, wPid, 'permafrost_reign')) {
          awardBiomass(state, wPid, 3, 'Permafrost Reign Glacial Dominance', biomassGains);
          bountyNotes.push('Permafrost Reign +3 Bio');
          bonusPayouts.push({ owner: wPid, label: 'Permafrost Reign +3 Bio', amount: 3 });
        } else if (state.activeWeather[0]?.defId === 'whiteout_blizzard') {
          awardBiomass(state, wPid, 1, 'Whiteout Blizzard Uncontested', biomassGains);
          bountyNotes.push('Whiteout Blizzard +1 Bio');
          bonusPayouts.push({ owner: wPid, label: 'Whiteout Blizzard +1 Bio', amount: 1 });
        }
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

    // Scavenge (Opportunist Prey on non-winning side surviving >0F)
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
        bonusPayouts.push({ owner: pid, label: `${def.name}: Scavenge +1 Bio`, amount: 1, isScavenge: true, sourceUid: u.uid, sourceDefId: u.defId });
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

  // 4. End-of-Dusk v1.5 Triggers: Primeval Climax, Cordyceps Tendril, Peat Fog, Boreal Spruce, Hollow Permafrost, Nadiya Base Passive, Death-Cap Hopper self-Stress, Wandering Predators vanish!
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    const oppPid = otherPlayer(pid);

    // Primeval Climax Adaptation: >=4 Healthy Flora & contested >=2 Niches -> +1B per Niche won (max +3B)
    if (hasAdaptation(state, pid, 'primeval_climax') && countHealthyFlora(state, pid) >= 4 && nichesContestedWithPrey[pid] >= 2 && nicheWinsByPlayer[pid] > 0) {
      const climaxBio = Math.min(3, nicheWinsByPlayer[pid]);
      awardBiomass(state, pid, climaxBio, 'Primeval Climax', biomassGains);
    }

    // Cordyceps Tendril Invasive Parasite: drains +1B if rival harvested >=2B this Dusk
    const oppDelta = state.players[oppPid].biomass - (oppPid === 'p1' ? startP1 : startP2);
    if (oppDelta >= 2) {
      const cordycepsCount = state.players[oppPid].board.filter(u => u.defId === 'cordyceps_tendril' && u.parasiteFor === pid && !u.stressed).length;
      if (cordycepsCount > 0) {
        awardBiomass(state, pid, cordycepsCount, 'Cordyceps Tendril Parasite', biomassGains);
      }
    }

    // Peat Fog Weather: if your Creature died or was Overwhelmed this Gen -> Draw 1
    if (state.activeWeather[0]?.defId === 'peat_fog' && p.creatureDiedOrOverwhelmedThisGen) {
      drawCards(state, p, 1);
      addLog(state, `Peat Fog (${p.name}): Drew 1 card from Dusk attrition!`);
    }

    // Hollow Permafrost Adaptation: Dusk death draws 1
    if (hasAdaptation(state, pid, 'hollow_permafrost') && p.creatureDiedOrOverwhelmedThisGen) {
      drawCards(state, p, 1);
      addLog(state, `Hollow Permafrost (${p.name}): Drew 1 card!`);
    }

    // Boreal Spruce: un-Exerted & Healthy at Dusk -> Bank +1C next Dawn
    for (const u of p.board) {
      if (u.defId === 'boreal_spruce' && !u.stressed && !u.exerted) {
        p.pendingBonusDawnMana = (p.pendingBonusDawnMana ?? 0) + 1;
      }
    }

    // Dr. Nadiya Okafor Base Passive (Delta Survey): 1/Gen at Dusk, if contested >=2 Niches with friendly Prey -> Scout 1
    if (p.biologistId === 'nadiya_okafor' && !p.biologistBaseUsedThisGen && nichesContestedWithPrey[pid] >= 2) {
      p.biologistBaseUsedThisGen = true;
      performScout(state, pid, 1, addLog);
      addLog(state, `🌿 Dr. Nadiya Okafor (Delta Survey): Scouted 1 after contesting ≥2 Niches!`);
    }

    // Death-Cap Hopper: self-Stresses after Dusk if it Ambushed this Gen
    for (const u of [...p.board]) {
      if (u.defId === 'death_cap_hopper' && u.ambushedFromHand && !u.stressed) {
        applyStressDetailed(state, u, 'Death-Cap Hopper Ambush recoil', false);
      }
    }
  }

  // Snapshot Sheltered (Home) Creatures BEFORE returning Niche units Home (for Predator Rest & Feed + Winter Reserve!)
  const shelteredAtDusk: Record<PlayerId, number> = {
    p1: countShelteredCreatures(state, 'p1'),
    p2: countShelteredCreatures(state, 'p2'),
  };
  const shelteredUidsAtDusk = collectShelteredUids(state);

  // 5. Return all Creatures Home & expire 1-Gen Wandering Predator tokens!
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    state.players[pid].board = state.players[pid].board.filter(u => !u.isWanderingToken);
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
  return resolveV15NicheBounty(state, winner, niche, {
    drawCards: (st, pid, count) => drawCards(st, st.players[pid], count),
    addLog,
    cleanseOneOrganism,
    makeUid,
    flushForecastWeather,
    otherPlayer,
  });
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
    p.biologistBaseUsedThisGen = false;
    p.friendlyFloraStressedThisGen = false;
    p.ambushDiscountUsedThisGen = false;
    p.nadiyaDoubleDriftUsedThisGen = false;
    p.momentumBoonUsedThisGen = false;
    p.committedToCurrentsThisGen = false;
    p.creatureDiedOrOverwhelmedThisGen = false;
    p.predatorGlobalTempThreat = 0;
    p.scorchedChargeUids = [];
    p.mycorrhizalBloomNicheIds = [];
    p.whalesFallInterceptionPending = false;
    p.springSunshowerDiscountUsed = false;
    p.altaiTriggeredThisGen = false;
    p.wildebeestTriggeredThisGen = false;
    p.mooseUsedThisGen = false;
    for (const u of p.board) {
      if (u.acclimating && !u.stressed) {
        clearedAcclimatingByPlayer[pid].push(u.uid);
      }
      u.tempForage = 0;
      u.tempThreat = 0;
      u.tempClashThreat = 0;
      u.tempClashStress = false;
      u.tempDoubleForage = false;
      u.tempForageFloorZeroPenalty = 0;
      u.tempForageFloorOnePenalty = 0;
      u.tempDrift = false;
      u.tempNomadic = false;
      u.tempPack = false;
      u.doubleThreatThisDusk = false;
      u.acclimating = false;
      u.tempBraced = 0;
      u.parched = false;
      u.frozenThisGen = false;
      u.migratedThisGen = false;
      u.abilityUsedThisGen = false;
      u.cuckooTriggeredThisGen = false;
      u.flytrapTriggeredThisGen = false;
    }
  }
  for (const ad of state.activeAdaptations ?? []) {
    ad.usedThisGen = false;
  }
  state.temporaryNiches = {};
  state.nichePoolReductions = {};

  // v1.5 Dawn-Fade Weather + Forecast Front + Lingering Rollover:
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
  // Wind-Scoured Ridge Seize Initiative overrides normal Hard-Pass initiative
  const seizeP1 = Boolean(state.players.p1.pendingSeizeInitiative);
  const seizeP2 = Boolean(state.players.p2.pendingSeizeInitiative);
  state.players.p1.pendingSeizeInitiative = false;
  state.players.p2.pendingSeizeInitiative = false;
  if (seizeP1 && !seizeP2) {
    state.initiative = 'p1';
  } else if (seizeP2 && !seizeP1) {
    state.initiative = 'p2';
  } else if (state.firstPassedThisGen) {
    state.initiative = state.firstPassedThisGen;
  }
  state.firstPassedThisGen = null;

  // Advance Generation -> Automatic Dawn (3-Tier Stress Recovery, Adaptations, Evolution & Signature Draws, 1->2 Dawn Draw)!
  state.generation += 1;
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    if (p.impulseCardId && p.impulseExpiresGen && state.generation > p.impulseExpiresGen) {
      p.discardPile.push(p.impulseCardId);
      p.impulseCardId = null;
      p.impulseExpiresGen = undefined;
    }
  }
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
  const nicheNames = state.activeNiches.map(id => getNicheDef(state, id)?.name ?? id).join(' & ');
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

    // 1. TIER 1 (PLANTS / FLORA): Always regrow automatically at Dawn! (Dormant dependents above immediately wake up!)
    for (const u of p.board) {
      if (!u.parasiteFor && isFloraUnit(u) && u.stressed) {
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

    // 2. TIER 2 (PREY): Dusk-Stressed Prey skip this Dawn (miss 1 full Gen); Daylight-Stressed Prey recover if fed.
    const preyUnits = p.board.filter(u => isCreatureUnit(u) && cardDef(u.defId).kind === 'Prey');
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
    const predUnits = p.board.filter(u => isCreatureUnit(u) && cardDef(u.defId).kind === 'Predator');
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

    // 3b. Winter Reserve (v1.5 Adaptation): Cleanse 1 Stressed organism & +1C per Sheltered Creature (max +2C)!
    const winterReserves = (state.activeAdaptations ?? []).filter(a => a.owner === pid && a.defId === 'winter_reserve');
    for (const _wr of winterReserves) {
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
        const msg = `Winter Reserve (${p.name}): ${parts.join(' · ')}`;
        addLog(state, msg);
        events.push({ owner: pid, defId: 'winter_reserve', kind: 'regrew', text: msg });
      }
    }

    // 3c. Banked Energy from Dusk / Niche Bounties / Pollen Bloom
    const bankedEnergy = p.pendingBonusDawnMana ?? 0;
    if (bankedEnergy > 0) {
      p.bonusMana.C += bankedEnergy;
      p.pendingBonusDawnMana = 0;
      if (summary) summary.bankedEnergyArrived += bankedEnergy;
      const msg = `${p.name} received +${bankedEnergy}C banked Energy at Dawn!`;
      addLog(state, msg);
      events.push({ owner: pid, defId: 'tidal_pool', kind: 'regrew', text: msg });
    }
    if (p.pendingBonusDawnAspectMana) {
      let aspectAdded = 0;
      const labels: string[] = [];
      for (const asp of ['V', 'Q', 'U', 'A', 'F'] as Aspect[]) {
        const amt = p.pendingBonusDawnAspectMana[asp] ?? 0;
        if (amt > 0) {
          p.bonusMana[asp] += amt;
          aspectAdded += amt;
          labels.push(`+${amt}${asp}`);
        }
      }
      p.pendingBonusDawnAspectMana = undefined;
      if (aspectAdded > 0) {
        if (summary) summary.bankedEnergyArrived += aspectAdded;
        const msg = `${p.name} received ${labels.join(' ')} banked Aspect Energy at Dawn!`;
        addLog(state, msg);
        events.push({ owner: pid, defId: 'pollen_bloom', kind: 'regrew', text: msg });
      }
    }

    // 3d. Spawn Wandering Predator Token from Carrion Ridge / Moonlit Bone-Bed Niche Bounty!
    const wanderThreat = p.pendingWanderingPredatorThreat ?? 0;
    if (wanderThreat > 0) {
      p.pendingWanderingPredatorThreat = 0;
      const tokenDefId = wanderThreat >= 3 ? 'wandering_predator_3t' : 'wandering_predator_2t';
      const token = makeBoardUnit(state, pid, tokenDefId, []);
      token.isWanderingToken = true;
      token.acclimating = false;
      token.enteredGen = state.generation;
      p.board.push(token);
      const msg = `🐺 ${p.name} gained a Wandering Predator (${wanderThreat}T Swift token, vanishes at Dusk)!`;
      addLog(state, msg);
      events.push({ owner: pid, defId: tokenDefId, kind: 'regrew', text: msg });
    }

    // 4. Refresh Exerted on all Healthy organisms
    for (const u of p.board) {
      if (!u.stressed) u.exerted = false;
    }

    // 5. Fixed Epoch Evolution (Gen 3 -> Epoch II, Gen 6 -> Epoch III)
    // DL-026 Guaranteed Evolution Signature Card Draw + Pack Injection + Free Evolution Rummage!
    p.pendingEvolutionRummage = false;
    const bio = BIOLOGISTS[p.biologistId];
    if (state.generation >= 3 && p.epoch < 2) {
      p.epoch = 2;
      let guaranteedId: string | undefined;
      let isSigDraw = false;
      if (bio.signaturePack === 2 && !p.signatureDelivered && CARDS[bio.signatureCardId]) {
        guaranteedId = bio.signatureCardId;
        p.signatureDelivered = true;
        isSigDraw = true;
      }
      if (p.pack2.length > 0) {
        shuffleInPlace(p.pack2, state);
        if (summary) summary.packCardIdsAdded = [...p.pack2];
        if (!guaranteedId) {
          guaranteedId = p.pack2.pop()!;
        }
        p.drawPile.push(...p.pack2);
        p.pack2 = [];
        shuffleInPlace(p.drawPile, state);
        p.lastReshuffleSeq = (p.lastReshuffleSeq ?? 0) + 1;
      }
      if (guaranteedId) {
        if (summary) {
          summary.guaranteedPackCardId = guaranteedId;
          summary.isSignatureDraw = isSigDraw;
        }
        if (p.hand.length < MAX_HAND_LIMIT) p.hand.push(guaranteedId);
        else p.drawPile.push(guaranteedId);
      }
      p.pendingEvolutionRummage = true;
      if (summary) {
        summary.evolvedToEpoch = 2;
        summary.previousAbilityName = 'Epoch I (1 Draw/Gen)';
        summary.newAbilityName = isSigDraw
          ? `★ Signature: ${CARDS[bio.signatureCardId].name}`
          : 'Epoch II Pack Unsealed';
        summary.newAbilityText = isSigDraw
          ? `${CARDS[bio.signatureCardId].rulesText} · Dawn Draw increases to 2/Gen!`
          : `12 Pack II cards shuffled into Library · Dawn Draw increases to 2/Gen!`;
        summary.newRefillCap = getHandRefillTarget(p.epoch);
        summary.evolutionRummageAvailable = true;
      }
      const msg = `${p.name} evolved to Epoch II! (Draw 2/Gen · ${isSigDraw ? `★ Signature: ${CARDS[bio.signatureCardId].name}` : '+1 Pack II Card'} · Free Rummage)`;
      addLog(state, msg);
      events.push({ owner: pid, defId: isSigDraw ? bio.signatureCardId : undefined, kind: 'evolved', text: msg });
    } else if (state.generation >= 6 && p.epoch < 3) {
      p.epoch = 3;
      let guaranteedId: string | undefined;
      let isSigDraw = false;
      if (bio.signaturePack === 3 && !p.signatureDelivered && CARDS[bio.signatureCardId]) {
        guaranteedId = bio.signatureCardId;
        p.signatureDelivered = true;
        isSigDraw = true;
      }
      if (p.pack3.length > 0) {
        shuffleInPlace(p.pack3, state);
        if (summary) summary.packCardIdsAdded = [...p.pack3];
        if (!guaranteedId) {
          guaranteedId = p.pack3.pop()!;
        }
        p.drawPile.push(...p.pack3);
        p.pack3 = [];
        shuffleInPlace(p.drawPile, state);
        p.lastReshuffleSeq = (p.lastReshuffleSeq ?? 0) + 1;
      }
      if (guaranteedId) {
        if (summary) {
          summary.guaranteedPackCardId = guaranteedId;
          summary.isSignatureDraw = isSigDraw;
        }
        if (p.hand.length < MAX_HAND_LIMIT) p.hand.push(guaranteedId);
        else p.drawPile.push(guaranteedId);
      }
      p.pendingEvolutionRummage = true;
      if (summary) {
        summary.evolvedToEpoch = 3;
        summary.previousAbilityName = 'Epoch II';
        summary.newAbilityName = isSigDraw
          ? `★ Signature: ${CARDS[bio.signatureCardId].name}`
          : 'Epoch III Climax Unsealed';
        summary.newAbilityText = isSigDraw
          ? `${CARDS[bio.signatureCardId].rulesText} · Climax Pack III live!`
          : `12 Climax Pack III cards shuffled into Library!`;
        summary.newRefillCap = getHandRefillTarget(p.epoch);
        summary.evolutionRummageAvailable = true;
      }
      const msg = `${p.name} evolved to Epoch III! (${isSigDraw ? `★ Signature: ${CARDS[bio.signatureCardId].name}` : '+1 Pack III Card'} · Free Rummage)`;
      addLog(state, msg);
      events.push({ owner: pid, defId: isSigDraw ? bio.signatureCardId : undefined, kind: 'evolved', text: msg });
    }

    // 6. v1.5 Dawn Draw: 1/Gen in Epoch I -> 2/Gen in Epoch II-III (+ Pending Bonus Dawn Draw)!
    // On Evolution turns (Gen 3 / Gen 6), the guaranteed Signature/Pack card already counts as 1 of the 2 Dawn draws.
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

function drawFromNicheSubDeck(
  state: GameState,
  key: keyof GameState['nicheDecks'],
  fallbackId: string
): string {
  const deck = state.nicheDecks[key];
  if (!deck || deck.length === 0) {
    const fresh = getCoreNicheIdsByTier(key);
    shuffleInPlace(fresh, state);
    state.nicheDecks[key] = fresh;
  }
  return state.nicheDecks[key].shift() ?? fallbackId;
}

function dealNichesForGeneration(state: GameState): void {
  // DL-023 Core Set v1.5 Tiered Utility Niche Schedule:
  // Gen 1: 0 Niches (Setup)
  // Gen 2: 1 Early Gen-2 Utility Niche (2B + momentum/scouting/bounty)
  // Gen 3: 1 Early Gen-3 Utility Niche (3B + energy/cleanse/drift bounty)
  // Gen 4: 1 Early Gen-4 Utility Niche (4B + draw/weather/migration bounty)
  // Gen 5: 1 Pure Biomass Niche (Great Stampede, 5B) + 1 Mid Utility Niche (3B + utility)
  // Gen 6+: 1 Pure Biomass Niche (Sunken Reef, 6B) + 1 Climax Utility Niche (3B + utility)
  if (state.generation === 1) {
    state.activeNiches = [];
    return;
  }
  if (state.generation === 2) {
    state.activeNiches = [drawFromNicheSubDeck(state, 'early_g2', 'sunlit_clearing')];
  } else if (state.generation === 3) {
    state.activeNiches = [drawFromNicheSubDeck(state, 'early_g3', 'tidal_pool')];
  } else if (state.generation === 4) {
    state.activeNiches = [drawFromNicheSubDeck(state, 'early_g4', 'blooming_oasis')];
  } else if (state.generation === 5) {
    state.activeNiches = ['great_stampede', drawFromNicheSubDeck(state, 'mid_utility', 'mangrove_labyrinth')];
  } else {
    state.activeNiches = ['sunken_reef', drawFromNicheSubDeck(state, 'climax_utility', 'abyssal_upwelling')];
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
      const defId = p.hand[action.handIndex];
      const def = cardDef(defId);
      if (def.manaCost > 0) {
        const payment = resolveManaPayment(state, action.player, def.manaCost, def.aspectPips, def.anyOfPip, action.manaPayment);
        spendManaPayment(state, p, payment, def.manaCost);
      }
      p.hand.splice(action.handIndex, 1);
      const unit = makeBoardUnit(state, action.player, defId, []);
      unit.enteredGen = state.generation;
      if (def.entersExerted) {
        unit.exerted = true;
      }
      p.board.push(unit);
      p.plantsPlayedThisGen += 1;
      let extraNote = '';
      // Titan Corpse Flower ETB: if Weather is active, draw 1 card
      if (def.id === 'titan_corpse_flower' && state.activeWeather.length > 0) {
        drawCards(state, p, 1);
        extraNote = ' · Drew 1 (Weather active)';
      }
      addLog(state, `${p.name} cultivated ${def.name}${def.entersExerted ? ' (Enters Exerted)' : ''}${extraNote}.`);
      recordActionEvent(state, {
        player: action.player,
        kind: 'play_plant',
        defId,
        verb: def.tier === 3 ? 'CULTIVATED MEGAFLORA' : 'CULTIVATED FLORA',
        title: def.name,
        subtitle: `+${def.manaOutput ?? 1} Energy · Opens ${def.supportCapacity ?? 1} Socket(s)${def.entersExerted ? ' · Enters Exerted' : ''}${extraNote}`,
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
      unit.enteredGen = state.generation;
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
      let displacedUid: string | null = null;
      let inheritedDependents: Array<{ uid: string; count: number }> = [];

      const requestedDisplaceUid = action.displaceUid ?? action.outcompeteUid;
      const apexMandatory = isApexDisplaceCard(def);
      const canDisplace = hasDisplaceKeyword(def);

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
          if (!chosenHosts && canDisplace) {
            const cands = findDisplaceCandidates(state, action.player, defId).sort(
              (a, b) => (cardDef(a.defId).forage ?? cardDef(a.defId).threat ?? 0) - (cardDef(b.defId).forage ?? cardDef(b.defId).threat ?? 0)
            );
            displaceCand = cands[0];
          }
        }
      }

      if (displaceCand) {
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

      const effectiveCost = getEffectiveCardCost(state, action.player, def, false);
      if (effectiveCost < def.manaCost) {
        if (state.activeWeather[0]?.defId === 'spring_sunshower' && def.kind === 'Prey' && !p.springSunshowerDiscountUsed) {
          p.springSunshowerDiscountUsed = true;
        } else if (p.biologistId === 'mara_vance' && p.biologistUnlocked && !p.ambushDiscountUsedThisGen && def.keywords.includes('Ambush')) {
          p.ambushDiscountUsedThisGen = true;
        }
      }
      const payment = resolveManaPayment(state, action.player, effectiveCost, def.aspectPips, def.anyOfPip, action.manaPayment);
      spendManaPayment(state, p, payment, effectiveCost);
      p.hand.splice(action.handIndex, 1);

      if (displacedUid) {
        const dIdx = p.board.findIndex(u => u.uid === displacedUid);
        if (dIdx !== -1) {
          const [removed] = p.board.splice(dIdx, 1);
          const rDef = cardDef(removed.defId);
          if (!removed.isWasteland && !rDef.isToken) {
            p.discardPile.push(removed.defId);
          }
          p.creatureDiedOrOverwhelmedThisGen = true;
          purgeParasitesOnHost(state, action.player, displacedUid, `${rDef.name} displaced by ${def.name}`);
          addLog(state, `${def.name} displaced ${rDef.name} (${p.name})!`);
          resolveV15Perish(state, removed, action.player, false, makeV15Deps());
        }
      }

      if (isInvasiveParasite) {
        const parasite = makeBoardUnit(state, oppId, defId, chosenHosts);
        parasite.parasiteFor = action.player;
        parasite.acclimating = false;
        parasite.enteredGen = state.generation;
        opp.board.push(parasite);
        syncConstructedNiches(state);

        const hostNames = chosenHosts.map(id => resolveUnitLabel(state, id) ?? id).join(' + ');
        addLog(state, `${p.name} infested ${opp.name}'s ${hostNames} with Invasive ${def.name}!`);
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
      unit.acclimating = !def.keywords.includes('Swift');
      unit.enteredGen = state.generation;

      if (displacedUid && inheritedDependents.length > 0) {
        for (const depInfo of inheritedDependents) {
          const dep = p.board.find(u => u.uid === depInfo.uid);
          if (dep) {
            dep.hostUids = dep.hostUids.map(id => (id === displacedUid ? unit.uid : id));
          }
        }
      }

      p.board.push(unit);
      syncConstructedNiches(state);

      let extraNote = unit.acclimating ? ' · Acclimating' : ' · Swift (+1F/ready)!';
      let biomassDelta: ActionEvent['biomassDelta'];

      // Core Set v1.5 Creature ETBs
      if (def.id === 'krill_swarm' || def.id === 'harp_seal' || def.id === 'giant_capybara') {
        performScout(state, action.player, 1, addLog);
        extraNote += ' · Scouted 1';
      } else if (def.id === 'orca_matriarch' || def.id === 'tusked_narwhal') {
        performScout(state, action.player, 2, addLog);
        extraNote += ' · Scouted 2';
      } else if (def.id === 'savanna_bull_elephant') {
        if (clearActiveWeather(state, action.player)) {
          extraNote += ' · Evaporated Weather!';
        }
      } else if (def.id === 'forest_gaur') {
        let boosted = 0;
        for (const ally of p.board) {
          if (ally.uid !== unit.uid && isCreatureUnit(ally) && cardDef(ally.defId).kind === 'Prey') {
            ally.tempForage += 1;
            boosted += 1;
          }
        }
        if (boosted > 0) extraNote += ` · +1F to ${boosted} ally Prey`;
      } else if (def.id === 'cleaner_wrasse') {
        const cleaned = cleanseOneOrganism(state, action.player);
        if (cleaned) extraNote += ` · ${cleaned}`;
      }

      // Displace ETB bonuses
      if (displacedName) {
        extraNote += ` · Displaced ${displacedName}`;
        if (def.id === 'blue_whale' || def.id === 'giant_river_otter') {
          const bounceTarget = opp.board.find(
            u => isCreatureUnit(u) && (u.stressed || u.location.zone !== 'home') && canBounceUnit(state, oppId, u.uid)
          );
          if (bounceTarget) {
            const bIdx = opp.board.findIndex(u => u.uid === bounceTarget.uid);
            if (bIdx !== -1) {
              opp.board.splice(bIdx, 1);
              if (!bounceTarget.isWanderingToken) {
                if (opp.hand.length < MAX_HAND_LIMIT) opp.hand.push(bounceTarget.defId);
                else opp.discardPile.push(bounceTarget.defId);
              }
              syncConstructedNiches(state);
              extraNote += ` · Bounced ${cardDef(bounceTarget.defId).name}!`;
            }
          }
        } else if (def.id === 'woolly_mammoth') {
          const ally = p.board.find(u => u.uid !== unit.uid && isCreatureUnit(u) && cardDef(u.defId).kind === 'Prey');
          if (ally) {
            ally.tempForage += 1;
            ally.tempBraced = (ally.tempBraced ?? 0) + 2;
            extraNote += ` · ${cardDef(ally.defId).name} +1F & Braced 2`;
          }
        } else if (def.id === 'wildebeest_stampede') {
          const ally = p.board.find(u => u.uid !== unit.uid && isCreatureUnit(u) && cardDef(u.defId).kind === 'Prey');
          if (ally) {
            ally.tempForage += 1;
            extraNote += ` · ${cardDef(ally.defId).name} +1F`;
          }
        } else if (def.id === 'truffle_boar') {
          unit.tempForage += 1;
          extraNote += ' · +1F';
        } else if (def.id === 'steppe_lammergeier') {
          unit.tempThreat += 1;
          extraNote += ' · +1T';
        } else if (def.id === 'dune_deathstalker') {
          const oppFlora = opp.board.find(u => isFloraUnit(u) && !u.stressed);
          if (oppFlora) {
            parchPlant(state, oppFlora, 'Dune Deathstalker');
            extraNote += ` · Parched ${cardDef(oppFlora.defId).name}`;
          }
        } else if (def.id === 'timberline_grizzly') {
          unit.tempThreat += 1;
          unit.tempBraced = (unit.tempBraced ?? 0) + 2;
          extraNote += ' · +1T & Braced 2';
        }
      }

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
      const niche = getNicheDef(state, action.nicheId);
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

      const effectiveCost = getEffectiveCardCost(state, action.player, def, true);
      if (effectiveCost < def.manaCost) {
        if (p.biologistId === 'mara_vance' && p.biologistUnlocked && !p.ambushDiscountUsedThisGen) {
          p.ambushDiscountUsedThisGen = true;
        } else if (state.activeWeather[0]?.defId === 'spring_sunshower' && def.kind === 'Prey' && !p.springSunshowerDiscountUsed) {
          p.springSunshowerDiscountUsed = true;
        }
      }
      const payment = resolveManaPayment(state, action.player, effectiveCost, def.aspectPips, def.anyOfPip, action.manaPayment);
      spendManaPayment(state, p, payment, effectiveCost);
      p.hand.splice(action.handIndex, 1);

      const unit = makeBoardUnit(state, action.player, defId, chosenHosts);
      unit.ambushedFromHand = true;
      unit.faceDown = true;
      unit.acclimating = false;
      unit.enteredGen = state.generation;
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
      creature.migratedThisGen = true;
      syncConstructedNiches(state);

      let extraNote = '';
      // Tariq Al-Rifai Base Passive (Seasoned Wayfinder): 1/Gen when a friendly Creature Migrates -> Scout 1
      if (p.biologistId === 'tariq_al_rifai' && !p.biologistBaseUsedThisGen) {
        p.biologistBaseUsedThisGen = true;
        performScout(state, action.player, 1, addLog);
        extraNote += ' · Wayfinder Scout 1';
      }
      // Salt-Flat Flamingo: on Migrate -> Scout 1 & +1F this Dusk
      if (creature.defId === 'salt_flat_flamingo') {
        performScout(state, action.player, 1, addLog);
        creature.tempForage += 1;
        extraNote += ' · Scout 1 & +1F';
      }
      // Wildebeest Stampede: 1/Gen when a friendly Creature Migrates -> another friendly Prey gains +1F
      if (!p.wildebeestTriggeredThisGen && p.board.some(u => isCreatureUnit(u) && u.defId === 'wildebeest_stampede' && !u.stressed)) {
        const ally = p.board.find(u => u.uid !== creature.uid && isCreatureUnit(u) && cardDef(u.defId).kind === 'Prey');
        if (ally) {
          p.wildebeestTriggeredThisGen = true;
          ally.tempForage += 1;
          extraNote += ` · Stampede +1F to ${cardDef(ally.defId).name}`;
        }
      }

      const hostNames = newHosts.map(id => resolveUnitLabel(state, id) ?? id).join(' + ');
      addLog(state, `${p.name} migrated ${cardDef(creature.defId).name} onto ${hostNames}${extraNote}!`);
      recordActionEvent(state, {
        player: action.player,
        kind: 'migrate',
        defId: creature.defId,
        verb: 'NOMADIC MIGRATION',
        title: cardDef(creature.defId).name,
        subtitle: `Re-tethered onto ${hostNames}${extraNote}`,
        affectedUids: [creature.uid, ...newHosts],
      });
      advanceTurn(state);
      return state;
    }

    case 'CAST_FORCE': {
      const check = canPlayCard(state, action.player, action.handIndex, action.altExertUid, action.decomposeUid);
      if (!check.ok) throw new Error(check.reason);
      const p = state.players[action.player];
      const defId = p.hand[action.handIndex];
      const def = cardDef(defId);

      const effectiveCost = getEffectiveCardCost(state, action.player, def, false);
      const payment = resolveManaPayment(state, action.player, effectiveCost, def.aspectPips, def.anyOfPip, action.manaPayment);
      spendManaPayment(state, p, payment, effectiveCost);
      p.hand.splice(action.handIndex, 1);

      let affectedUids: string[] = [];
      let stressedUids: string[] = [];
      let subtitle = def.rulesText;
      let biomassDelta: ActionEvent['biomassDelta'];

      if (def.kind === 'Weather') {
        const wf = castWeatherFront(state, def, action.player, action.targetUid);
        subtitle =
          wf.mode === 'forecast'
            ? `Queued in Forecast (rolls in next Dawn) · ${def.rulesText}`
            : `Active Weather Front! ${def.rulesText}`;
        addLog(
          state,
          wf.mode === 'forecast'
            ? `${p.name} queued ${def.name} in Forecast (rolls in next Dawn)!`
            : `${p.name} unleashed Weather Front: ${def.name}!`
        );
      } else if (def.kind === 'Adaptation') {
        if (!state.activeAdaptations) state.activeAdaptations = [];
        state.activeAdaptations.push({
          uid: makeUid(def.id, state),
          defId: def.id,
          owner: action.player,
          name: def.name,
          usedThisGen: false,
        });
        subtitle = `Permanent Adaptation active: ${def.rulesText}`;
        addLog(state, `${p.name} evolved permanent Adaptation: ${def.name}!`);
      } else {
        const res = resolveV15Event(state, action, def, makeV15Deps());
        subtitle = res.subtitle;
        affectedUids = res.affectedUids;
        stressedUids = res.stressedUids;
        biomassDelta = res.biomassDelta;
        addLog(state, `${p.name} cast ${def.name}: ${subtitle}`);
      }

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
              : 'CAST EVENT',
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
      const src = p.board.find(u => u.uid === action.sourceUid);
      if (!src || !isOrganismActive(state, src) || src.exerted) throw new Error('Organism cannot activate ability');
      if (src.acclimating) throw new Error('Creature is Acclimating until next Dawn');
      const def = cardDef(src.defId);
      if (!def.canExertAbility) throw new Error('No active ability');

      const affectedUids = [src.uid];
      const stressedUids: string[] = [];
      let subtitle = def.exertAbilityLabel || 'Activated ability';

      if (src.defId === 'cleaner_wrasse') {
        src.exerted = true;
        const cleaned = cleanseOneOrganism(state, action.player);
        subtitle = cleaned ?? 'No Stressed organism to cleanse';
        addLog(state, `${p.name} exerted Cleaner Wrasse: ${subtitle}`);
      } else if (src.defId === 'musk_ox') {
        if (!canLingerWeather(state)) throw new Error('No fading Weather to Linger');
        src.exerted = true;
        lingerActiveWeather(state, action.player);
        subtitle = `Lingered ${state.activeWeather[0]?.name ?? 'Weather'}!`;
        addLog(state, `${p.name} exerted Musk Ox to Linger ${state.activeWeather[0]?.name ?? 'Weather'}!`);
      } else if (src.defId === 'spore_crown_stag') {
        if (src.abilityUsedThisGen) throw new Error('Already used Spore-Crown Stag ability this Gen');
        if (!exileFromSharedDiscard(state, action.player, 1)) throw new Error('Need ≥1 card in Discard to Exile');
        src.abilityUsedThisGen = true;
        src.tempForage += 2;
        subtitle = 'Exiled 1 card from Discard → +2 Forage this Dusk!';
        addLog(state, `${p.name} activated Spore-Crown Stag (+2F this Dusk)!`);
      } else {
        if (def.kind === 'Plant') exertPlant(state, src);
        else src.exerted = true;
        addLog(state, `${p.name} activated ${def.name}.`);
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
      });

      advanceTurn(state);
      return state;
    }

    case 'BIOLOGIST_ACTION': {
      if (state.phase !== 'daylight' || state.activePlayer !== action.player) throw new Error('Not your turn');
      const res = resolveV15BiologistSingleUse(state, action, makeV15Deps());
      recordActionEvent(state, {
        player: action.player,
        kind: 'biologist',
        verb: 'BIOLOGIST ABILITY',
        title: res.title,
        subtitle: res.subtitle,
        affectedUids: res.affectedUids,
        stressedUids: res.stressedUids,
      });
      advanceTurn(state);
      return state;
    }

    case 'PRUNE_INVASIVE': {
      if (state.phase !== 'daylight' || state.activePlayer !== action.player) throw new Error('Not your turn');
      const p = state.players[action.player];
      const idx = p.board.findIndex(u => u.uid === action.parasiteUid && u.parasiteFor && u.parasiteFor !== action.player);
      if (idx === -1) throw new Error('Invasive parasite not found on your board');
      const payment = resolveManaPayment(state, action.player, 1, [], undefined, action.manaPayment);
      spendManaPayment(state, p, payment, 1);
      const [removed] = p.board.splice(idx, 1);
      const pOwner = removed.parasiteFor!;
      if (!cardDef(removed.defId).isToken) {
        state.players[pOwner].discardPile.push(removed.defId);
      }
      addLog(state, `${p.name} spent 1E to Prune ${cardDef(removed.defId).name}!`);
      resolveV15Perish(state, removed, pOwner, false, makeV15Deps());
      recordActionEvent(state, {
        player: action.player,
        kind: 'ability',
        defId: removed.defId,
        verb: 'PRUNED INVASIVE',
        title: cardDef(removed.defId).name,
        subtitle: 'Paid 1 Energy to purge Invasive Parasite & free Food Socket',
        affectedUids: [removed.uid],
      });
      advanceTurn(state);
      return state;
    }

    case 'CONTEST_NICHE': {
      if (state.phase !== 'daylight' || state.activePlayer !== action.player) throw new Error('Not your turn');
      if (state.activeNiches.length === 0) throw new Error('No active Niches this Generation');
      const p = state.players[action.player];
      const creature = p.board.find(u => u.uid === action.creatureUid);
      if (!creature || !isOrganismActive(state, creature) || creature.location.zone !== 'home') {
        throw new Error('Creature cannot contest (Stressed or Dormant)');
      }
      if (creature.acclimating) {
        throw new Error('Creature is Acclimating until next Dawn');
      }
      const def = cardDef(creature.defId);
      if (def.keywords.includes('ShelterOnly')) {
        throw new Error(`${def.name} cannot Contest Niches (Shelter-Only)`);
      }

      // Drift into Currents (face-up, destination hidden until Dusk!)
      if (action.useDrift && (def.keywords.includes('Drift') || creature.tempDrift)) {
        if (isPolarBlizzardActive(state) && !isWeatheredDef(def)) {
          throw new Error('Polar Blizzard blocks Drift commits');
        }
        creature.location = { zone: 'drift' };
        creature.faceDown = false;
        p.committedToCurrentsThisGen = true;
        const affectedUids = [creature.uid];
        let driftNote = 'Drifting — hides destination until Dusk';

        // Dr. Mara Vance Base Passive (Abyssal Current): 1/Gen when committing a Creature to Currents -> Scout 1
        if (p.biologistId === 'mara_vance' && !p.biologistBaseUsedThisGen) {
          p.biologistBaseUsedThisGen = true;
          performScout(state, action.player, 1, addLog);
          driftNote += ' · Scout 1';
        }
        // Reef Sanctuary Adaptation: 1/Gen when committing to Currents -> Scout 1
        triggerReefSanctuaryCommit(state, action.player, addLog);

        // Nadiya Okafor Unlocked (Delta Confluence): 1/Gen when a Prey commits to Currents, auto-Drift 1 extra ready non-Ambush Prey!
        if (
          p.biologistId === 'nadiya_okafor' &&
          p.biologistUnlocked &&
          !p.nadiyaDoubleDriftUsedThisGen &&
          def.kind === 'Prey'
        ) {
          const companion = p.board.find(
            u =>
              u.uid !== creature.uid &&
              isCreatureUnit(u) &&
              cardDef(u.defId).kind === 'Prey' &&
              isOrganismActive(state, u) &&
              !u.acclimating &&
              u.location.zone === 'home' &&
              !cardDef(u.defId).keywords.includes('Ambush') &&
              !cardDef(u.defId).keywords.includes('ShelterOnly')
          );
          if (companion) {
            p.nadiyaDoubleDriftUsedThisGen = true;
            companion.tempDrift = true;
            companion.location = { zone: 'drift' };
            affectedUids.push(companion.uid);
            driftNote += ` · Delta Confluence drifted ${cardDef(companion.defId).name}!`;
            addLog(state, `Nadiya Okafor's Delta Confluence carried ${cardDef(companion.defId).name} into Currents alongside ${def.name}!`);
          }
        }

        addLog(state, `${p.name} sent ${def.name} into Currents (Drift — picks Niche at Dusk)!`);
        recordActionEvent(state, {
          player: action.player,
          kind: 'drift',
          defId: creature.defId,
          verb: 'SENT TO CURRENTS',
          title: def.name,
          subtitle: driftNote,
          affectedUids,
        });
        advanceTurn(state);
        return state;
      }

      const niche = getNicheDef(state, action.nicheId);
      if (!niche || !state.activeNiches.includes(niche.id)) throw new Error('Invalid Niche');
      const slot = niche.slots.find(s => s.id === action.slotId);
      if (!slot) throw new Error('Invalid Slot');

      const check = canCommitToSlot(state, action.player, creature, niche, slot);
      if (!check.ok) throw new Error(check.reason);

      const affectedUids = [creature.uid];
      const stressedUids: string[] = [];

      creature.location = { zone: 'niche', nicheId: niche.id, slotId: slot.id };
      creature.faceDown = false;

      let extraNote = '';
      let biomassDelta: ActionEvent['biomassDelta'];

      // Sunlit Clearing Momentum Boon (+1F / +1T on first Niche commit this Gen!)
      if (p.pendingMomentumBoonGen === state.generation && !p.momentumBoonUsedThisGen) {
        p.momentumBoonUsedThisGen = true;
        if (def.kind === 'Prey') {
          creature.tempForage += 1;
          extraNote += ' · +1F (Sunlit Clearing Momentum)';
        } else {
          creature.tempThreat += 1;
          extraNote += ' · +1T (Sunlit Clearing Momentum)';
        }
      }

      // Canopy Owl: commit under Clear Skies -> Scout 1
      if (def.id === 'canopy_owl' && state.activeWeather.length === 0) {
        performScout(state, action.player, 1, addLog);
        extraNote += ' · Clear Skies Scout 1';
      }

      // Leopard Seal: commit -> Linger own fading Weather, or Flush rival Forecast
      if (def.id === 'leopard_seal') {
        if (state.activeWeather[0]?.owner === action.player && canLingerWeather(state)) {
          lingerActiveWeather(state, action.player);
          extraNote += ` · Lingered ${state.activeWeather[0].name}`;
        } else if (state.forecastWeather && state.forecastWeather.owner !== action.player) {
          flushForecastWeather(state);
          extraNote += ' · Flushed rival Forecast';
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
        // Dr. Linnea Frost Base Passive (Glacial Patience): Gen 2+ Hard Pass first -> Scout 1!
        if (p.biologistId === 'linnea_frost' && state.generation >= 2 && !p.biologistBaseUsedThisGen) {
          p.biologistBaseUsedThisGen = true;
          performScout(state, action.player, 1, addLog);
          extraPassNote = ' · Glacial Patience: Scout 1!';
          addLog(state, `Dr. Linnea Frost's Glacial Patience triggered (Scout 1)!`);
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
      const p = state.players[action.player];
      const drifters = getDriftingUnits(state, action.player);
      const affectedUids: string[] = [];
      const unlockedNiches = state.activeNiches.filter(id => !isNicheLocked(state, id));
      for (const u of drifters) {
        const uDef = cardDef(u.defId);
        const eligibleNiches = unlockedNiches.filter(id => {
          if (uDef.kind === 'Predator' && !uDef.keywords.includes('Pack') && !u.tempPack && hasPredatorInNiche(state, action.player, id)) {
            return false;
          }
          // Henrik Solberg Tundra Solitude: max 1 friendly Prey per Niche
          if (p.biologistId === 'henrik_solberg' && uDef.kind === 'Prey') {
            const preyInNiche = p.board.filter(
              b => b.uid !== u.uid && isCreatureUnit(b) && cardDef(b.defId).kind === 'Prey' && b.location.zone === 'niche' && b.location.nicheId === id
            ).length;
            if (preyInNiche >= 1) return false;
          }
          return true;
        });
        if (eligibleNiches.length === 0) {
          u.location = { zone: 'home' };
          addLog(state, `${uDef.name} returned Home (no eligible open Niche!).`);
          continue;
        }
        const pick = action.assignments[u.uid];
        const fallbackNicheId = eligibleNiches[0];
        const targetNicheId = pick && eligibleNiches.includes(pick.nicheId) ? pick.nicheId : fallbackNicheId;
        const niche = getNicheDef(state, targetNicheId);
        if (!niche) {
          u.location = { zone: 'home' };
          continue;
        }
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
