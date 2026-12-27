import { BIOLOGISTS, CARDS, NICHES, STARTER_DECKS } from './cards';
import type {
  ActionEvent,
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
  GameAction,
  GameState,
  NicheCombatStep,
  NicheDef,
  NicheEvaluation,
  NicheSlotDef,
  PlayerId,
  PlayerState,
} from './types';

export const DEFAULT_BIOMASS_GOAL = 20;
export const MAX_HAND_LIMIT = 9;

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

export function getHandRefillTarget(epoch: 1 | 2 | 3): number {
  return epoch === 1 ? 5 : epoch === 2 ? 6 : 7;
}

export function addLog(state: GameState, text: string): void {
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
  for (let i = 0; i < count; i++) {
    if (player.hand.length >= MAX_HAND_LIMIT) break;
    if (player.drawPile.length === 0) {
      if (player.discardPile.length === 0) break;
      player.drawPile = shuffleInPlace([...player.discardPile], state);
      player.discardPile = [];
    }
    const card = player.drawPile.pop();
    if (card) {
      player.hand.push(card);
      drawn += 1;
    }
  }
  return drawn;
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
    bonusMana: emptyBonusMana(),
    passed: false,
    epochAbilityUsedThisGen: false,
    firstPredatorContestedThisGen: false,
  });

  const state: GameState = {
    version: 3,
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
      epoch1: ['sunlit_clearing', 'tidal_pool'],
      epoch2: ['blooming_oasis', 'frozen_pass'],
      epoch3: ['great_stampede', 'sunken_reef'],
    },
    activeNiches: [],
    activeWeather: [],
    activeAdaptations: [],
    constructedNiches: [],
    lockedNiches: [],
    lockedSlots: [],
    winner: null,
    winReason: null,
    log: [],
  };

  shuffleInPlace(state.players.p1.drawPile, state);
  shuffleInPlace(state.players.p2.drawPile, state);
  shuffleInPlace(state.nicheDecks.epoch1, state);
  shuffleInPlace(state.nicheDecks.epoch2, state);
  shuffleInPlace(state.nicheDecks.epoch3, state);

  drawCards(state, state.players.p1, 5);
  drawCards(state, state.players.p2, 5);

  addLog(state, `Generation 1 begins! Cultivate Flora or pitch a card face-down as Wasteland. Niches open in Gen 2.`);
  return state;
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

/** Counts how many board organisms currently tether directly onto `hostUid`. */
export function countDependentsOnHost(state: GameState, hostUid: string, excludeChildUid?: string): number {
  let count = 0;
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    for (const u of state.players[pid].board) {
      if (u.uid === excludeChildUid) continue;
      if (u.hostUids.includes(hostUid)) count += 1;
    }
  }
  return count;
}

/** Returns remaining open Food Sockets on a Plant or Prey. */
export function getOpenSockets(state: GameState, host: BoardOrganism, excludeChildUid?: string): number {
  if (host.isWasteland) return 0;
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
  if (!host || host.isWasteland) return false;
  const hostDef = cardDef(host.defId);
  const depDef = cardDef(dependent.defId);

  // Drought-Hardy Prey stay fed even when their linked Arid Plant is Stressed!
  if (host.stressed) {
    if (depDef.keywords.includes('Drought-Hardy') && hostDef.kind === 'Plant' && hostDef.aspects.includes('A')) {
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
  if (unit.isWasteland) return false;
  const def = cardDef(unit.defId);
  if (def.kind === 'Plant') return false;
  if (def.foodReq.kind === 'none') return false;
  // Face-down Ambush cards played straight from hand haven't docked yet until returning Home at Dusk
  if (unit.ambushedFromHand && unit.faceDown) return false;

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
      : def.foodReq.eachAspect && def.foodReq.eachAspect.length > 0
        ? 1 // Dual-aspect single host OR 2 separate hosts validated at docking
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

/** An organism is Active if it is neither Stressed nor Dormant (Unfed). */
export function isOrganismActive(state: GameState, unit: BoardOrganism): boolean {
  return !unit.stressed && !isOrganismDormant(state, unit);
}

/** Permanent accumulated Biomass score for a player (v0.2+). */
export function getPlayerBiomass(state: GameState, pid: PlayerId): number {
  return state.players[pid].biomass;
}

export function getOrganismBiomass(_state: GameState, unit: BoardOrganism): number {
  if (unit.isWasteland) return 0;
  return cardDef(unit.defId).biomass;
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
  const droughtHardy = def.keywords.includes('Drought-Hardy');

  if (req.kind === 'invasive_opponent_prey') {
    const oppPrey = opp.board
      .filter(u => cardDef(u.defId).kind === 'Prey' && isOrganismActive(state, u))
      .sort((a, b) => getOpenSockets(state, b, excludeChildUid) - getOpenSockets(state, a, excludeChildUid));
    return oppPrey[0] ? [oppPrey[0].uid] : null;
  }

  if (req.kind === 'invasive_opponent_plant') {
    const oppPlant = opp.board
      .filter(u => !u.isWasteland && !u.stressed && cardDef(u.defId).kind === 'Plant')
      .sort((a, b) => getOpenSockets(state, b, excludeChildUid) - getOpenSockets(state, a, excludeChildUid));
    return oppPlant[0] ? [oppPlant[0].uid] : null;
  }

  const targetKind = req.kind === 'plant' ? 'Plant' : 'Prey';
  const hostAspects = (u: BoardOrganism): Aspect[] =>
    targetKind === 'Plant' ? getEffectivePlantAspects(state, pid, u) : cardDef(u.defId).aspects;

  const isCandidate = (u: BoardOrganism, aspectChoices: Aspect[]) => {
    if (u.isWasteland) return false;
    const ud = cardDef(u.defId);
    if (ud.kind !== targetKind) return false;
    if (getOpenSockets(state, u, excludeChildUid) <= 0) return false;
    if (u.stressed) {
      if (!(droughtHardy && targetKind === 'Plant' && ud.aspects.includes('A'))) return false;
    } else if (isOrganismDormant(state, u)) {
      return false;
    }
    return hostAspects(u).some(a => aspectChoices.includes(a));
  };

  if (req.eachAspect && req.eachAspect.length > 0) {
    if (req.count === 1) {
      const dual = me.board.find(
        u => isCandidate(u, req.eachAspect!) && req.eachAspect!.every(a => hostAspects(u).includes(a))
      );
      if (dual) return [dual.uid];
    }
    const chosen: string[] = [];
    for (const asp of req.eachAspect) {
      const match = me.board.find(u => !chosen.includes(u.uid) && isCandidate(u, [asp]));
      if (!match) return null;
      chosen.push(match.uid);
    }
    return chosen;
  }

  const chosen: string[] = [];
  const pool = [...me.board].sort((a, b) => Number(a.stressed) - Number(b.stressed));
  for (const u of pool) {
    if (chosen.length >= req.count) break;
    if (!isCandidate(u, req.aspectChoices)) continue;
    chosen.push(u.uid);
  }
  if (chosen.length < req.count) {
    for (const u of pool) {
      if (chosen.length >= req.count) break;
      const alreadyPicked = chosen.filter(id => id === u.uid).length;
      if (isCandidate(u, req.aspectChoices) && getOpenSockets(state, u, excludeChildUid) - alreadyPicked > 0) {
        chosen.push(u.uid);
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
  const droughtHardy = def.keywords.includes('Drought-Hardy');

  if (req.kind === 'invasive_opponent_prey') {
    if (hostUids.length !== 1) return false;
    const h = state.players[oppId].board.find(u => u.uid === hostUids[0]);
    return Boolean(h && cardDef(h.defId).kind === 'Prey' && isOrganismActive(state, h));
  }

  if (req.kind === 'invasive_opponent_plant') {
    if (hostUids.length !== 1) return false;
    const h = state.players[oppId].board.find(u => u.uid === hostUids[0]);
    return Boolean(h && !h.isWasteland && !h.stressed && cardDef(h.defId).kind === 'Plant');
  }

  const targetKind = req.kind === 'plant' ? 'Plant' : 'Prey';
  const hostAspects = (u: BoardOrganism): Aspect[] =>
    targetKind === 'Plant' ? getEffectivePlantAspects(state, pid, u) : cardDef(u.defId).aspects;

  const hosts = hostUids.map(id => state.players[pid].board.find(u => u.uid === id));
  if (hosts.some(h => !h)) return false;

  const counts = new Map<string, number>();
  for (const h of hosts as BoardOrganism[]) {
    if (h.isWasteland) return false;
    const hd = cardDef(h.defId);
    if (hd.kind !== targetKind) return false;
    if (h.stressed && !(droughtHardy && targetKind === 'Plant' && hd.aspects.includes('A'))) return false;
    if (!h.stressed && isOrganismDormant(state, h)) return false;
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
  return (hosts as BoardOrganism[]).every(h => hostAspects(h).some(a => req.aspectChoices.includes(a)));
}

/** Returns all currently eligible host board UIDs that a card in hand could dock onto (for glowing UI sockets!). */
export function getCandidateHostUidsForCard(state: GameState, pid: PlayerId, defId: string): Set<string> {
  const result = new Set<string>();
  const def = cardDef(defId);
  const req = def.foodReq;
  if (req.kind === 'none') return result;

  const me = state.players[pid];
  const opp = state.players[otherPlayer(pid)];
  const droughtHardy = def.keywords.includes('Drought-Hardy');

  if (req.kind === 'invasive_opponent_prey') {
    for (const u of opp.board) {
      if (cardDef(u.defId).kind === 'Prey' && isOrganismActive(state, u)) result.add(u.uid);
    }
    return result;
  }

  if (req.kind === 'invasive_opponent_plant') {
    for (const u of opp.board) {
      if (!u.isWasteland && !u.stressed && cardDef(u.defId).kind === 'Plant') {
        result.add(u.uid);
      }
    }
    return result;
  }

  const targetKind = req.kind === 'plant' ? 'Plant' : 'Prey';
  const hostAspects = (u: BoardOrganism): Aspect[] =>
    targetKind === 'Plant' ? getEffectivePlantAspects(state, pid, u) : cardDef(u.defId).aspects;

  for (const u of me.board) {
    if (u.isWasteland) continue;
    const ud = cardDef(u.defId);
    if (ud.kind !== targetKind) continue;
    if (getOpenSockets(state, u) <= 0) continue;
    if (u.stressed && !(droughtHardy && targetKind === 'Plant' && ud.aspects.includes('A'))) continue;
    if (!u.stressed && isOrganismDormant(state, u)) continue;
    if (hostAspects(u).some(a => req.aspectChoices.includes(a))) {
      result.add(u.uid);
    }
  }
  return result;
}

// ===== PLANT MANA PAYMENT SOLVER =====

interface ManaSource {
  kind: 'plant' | 'bonus';
  uid?: string;
  aspect?: Aspect | 'C';
  aspects: Aspect[];
  amount: number;
}

function getReadyManaSources(player: PlayerState, state?: GameState): ManaSource[] {
  const sources: ManaSource[] = [];
  for (const a of ['V', 'A', 'Q', 'F', 'U', 'C'] as (Aspect | 'C')[]) {
    const qty = player.bonusMana[a] || 0;
    for (let i = 0; i < qty; i++) {
      sources.push({ kind: 'bonus', aspect: a, aspects: a === 'C' ? [] : [a], amount: 1 });
    }
  }
  for (const u of player.board) {
    if (u.stressed || u.exerted) continue;
    if (u.isWasteland) {
      sources.push({ kind: 'plant', uid: u.uid, aspects: [], amount: 1 });
      continue;
    }
    const def = cardDef(u.defId);
    if (def.kind !== 'Plant') continue;
    sources.push({
      kind: 'plant',
      uid: u.uid,
      aspects: getEffectivePlantAspects(state, player.id, u),
      amount: def.manaOutput ?? 1,
    });
  }
  return sources;
}

export function getAvailableMana(player: PlayerState, state?: GameState): { total: number; byAspect: Record<Aspect, number> } {
  const sources = getReadyManaSources(player, state);
  const byAspect: Record<Aspect, number> = { V: 0, A: 0, Q: 0, F: 0, U: 0 };
  let total = 0;
  for (const s of sources) {
    total += s.amount;
    for (const a of s.aspects) {
      byAspect[a] += s.amount;
    }
  }
  return { total, byAspect };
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

  const units: { sourceIdx: number; aspects: Aspect[]; isBonus: boolean }[] = [];
  sources.forEach((s, idx) => {
    for (let k = 0; k < s.amount; k++) {
      units.push({ sourceIdx: idx, aspects: s.aspects, isBonus: s.kind === 'bonus' });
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
      .sort((a, b) => Number(b.u.isBonus) - Number(a.u.isBonus) || a.u.aspects.length - b.u.aspects.length);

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
      // Spend bonus mana first, then Wastelands (0 aspects), then single-aspect Plants
      const aScore = a.s.kind === 'bonus' ? 0 : a.s.aspects.length === 0 ? 1 : 2 + a.s.aspects.length;
      const bScore = b.s.kind === 'bonus' ? 0 : b.s.aspects.length === 0 ? 1 : 2 + b.s.aspects.length;
      return aScore - bScore || a.s.amount - b.s.amount;
    });

  for (const { s, idx } of remainingSources) {
    if (paidMana >= manaCost) break;
    chosenSourceIndices.add(idx);
    paidMana += s.amount;
  }

  if (paidMana < manaCost) return null;
  return Array.from(chosenSourceIndices).map(idx => sources[idx]);
}

function spendManaPayment(player: PlayerState, payment: ManaSource[]): void {
  for (const src of payment) {
    if (src.kind === 'bonus' && src.aspect) {
      player.bonusMana[src.aspect] = Math.max(0, (player.bonusMana[src.aspect] || 0) - 1);
    } else if (src.kind === 'plant' && src.uid) {
      const unit = player.board.find(u => u.uid === src.uid);
      if (unit) unit.exerted = true;
    }
  }
}

// ===== PLAYABILITY & PREREQUISITE VALIDATORS =====

export function canSatisfyPlayPrereq(state: GameState, pid: PlayerId, def: CardDefinition): boolean {
  const player = state.players[pid];
  const prereq = def.playPrereq;
  if (prereq.kind === 'none') return true;
  if (prereq.kind === 'min_healthy_plants') {
    const count = player.board.filter(u => !u.isWasteland && cardDef(u.defId).kind === 'Plant' && !u.stressed).length;
    return count >= prereq.count;
  }
  if (prereq.kind === 'min_healthy_prey') {
    const count = player.board.filter(
      u => !u.isWasteland && cardDef(u.defId).kind === 'Prey' && isOrganismActive(state, u)
    ).length;
    return count >= prereq.count;
  }
  if (prereq.kind === 'healthy_creature') {
    return player.board.some(u => {
      if (u.isWasteland || !isOrganismActive(state, u)) return false;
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
  altExertUid?: string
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
  if (def.altExertCost) {
    const hasEligible = player.board.some(
      u =>
        !u.isWasteland &&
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
  if (!payment) return { ok: false, reason: `Need ${effectiveManaCost} Mana (${def.aspectPips.join('') || 'any'})` };

  if (def.kind === 'Prey' || def.kind === 'Predator') {
    const hosts = findValidHostUids(state, pid, defId);
    if (!hosts) {
      return { ok: false, reason: `No open Food Socket (${def.reqLabel})` };
    }
  }

  if (def.id === 'flash_heat' || def.id === 'wildfire_regrowth') {
    const healthyPlants = player.board.filter(u => !u.isWasteland && cardDef(u.defId).kind === 'Plant' && !u.stressed);
    if (healthyPlants.length === 0) return { ok: false, reason: 'Need a Healthy Plant to Stress' };
  }

  if (def.id === 'glacier_seal') {
    const hasUnlocked = state.activeNiches.some(id => !isNicheLocked(state, id));
    if (!hasUnlocked) return { ok: false, reason: 'No unlocked active Niche to Seal' };
  }

  if (def.id === 'snap_freeze') {
    const hasOppPlant = opp.board.some(u => !u.isWasteland && cardDef(u.defId).kind === 'Plant' && !u.stressed);
    const hasOpenNamedSlot = state.activeNiches.some(nid => {
      if (isNicheLocked(state, nid)) return false;
      const n = NICHES[nid];
      return n.slots.some(
        s => s.max === 1 && !isSlotLocked(state, nid, s.id) && getSlotOccupants(state, nid, s.id).length === 0
      );
    });
    if (!hasOppPlant && !hasOpenNamedSlot) {
      return { ok: false, reason: 'Need a rival Healthy Plant or empty Named Slot' };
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
  if (isPolarBlizzardActive(state)) return { ok: false, reason: 'Blocked by Polar Blizzard' };
  const player = state.players[pid];
  const defId = player.hand[handIndex];
  if (!defId) return { ok: false, reason: 'Invalid card' };
  const def = cardDef(defId);
  if (!def.keywords.includes('Ambush')) return { ok: false, reason: 'Card does not have Ambush' };
  const payment = findManaPayment(player, def.manaCost, def.aspectPips, def.anyOfPip, state);
  if (!payment) return { ok: false, reason: `Need ${def.manaCost} Mana` };
  return { ok: true };
}

// ===== STRESS & BIOMASS HELPERS =====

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

function applyStress(state: GameState, unit: BoardOrganism, reason: string, isDaylight = true): boolean {
  if (unit.stressed || unit.isWasteland) return false;
  const def = cardDef(unit.defId);
  if ((def.keywords.includes('Hardy') || unit.tempHardy) && !unit.hardyUsedThisGen) {
    unit.hardyUsedThisGen = true;
    addLog(state, `${def.name} shrugged off Stress with Hardy (${reason}).`);
    return false;
  }
  unit.stressed = true;
  unit.exerted = false;

  if (isDaylight && unit.location.zone !== 'home') {
    unit.location = { zone: 'home' };
    unit.faceDown = false;
  }

  // Cuckoo Usurper trigger: if a Plant hosting a rival Cuckoo Usurper is Stressed, Cuckoo's owner gets +1 Bonus Dawn Draw!
  if (def.kind === 'Plant') {
    const rivalPid = otherPlayer(unit.owner);
    for (const cuckoo of state.players[rivalPid].board) {
      if (cuckoo.defId === 'cuckoo_usurper' && !cuckoo.stressed && cuckoo.hostUids.includes(unit.uid)) {
        state.players[rivalPid].pendingBonusDawnDraw += 1;
        addLog(state, `Cuckoo Usurper (${state.players[rivalPid].name}) gained +1 Bonus Dawn Draw when ${def.name} became Stressed!`);
      }
    }
  }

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

  // Prickly Pear Cluster triggers +1 Arid Mana when Stressed during Daylight!
  if (isDaylight && unit.defId === 'prickly_pear') {
    state.players[unit.owner].bonusMana.A += 1;
    addLog(state, `Prickly Pear Cluster triggered (+1 Arid Mana) when Stressed!`);
  }
  addLog(state, `${def.name} (${state.players[unit.owner].name}) became Stressed (${reason}).`);
  return true;
}

// ===== NICHE EVALUATION (FORAGE VS. THREAT) =====

export function getSlotOccupants(state: GameState, nicheId: string, slotId: string): BoardOrganism[] {
  const all = [...state.players.p1.board, ...state.players.p2.board];
  return all.filter(
    u => !u.stressed && u.location.zone === 'niche' && u.location.nicheId === nicheId && u.location.slotId === slotId
  );
}

export function hasPredatorInNiche(state: GameState, pid: PlayerId, nicheId: string): boolean {
  return state.players[pid].board.some(
    u =>
      !u.stressed &&
      !u.isWasteland &&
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
  const def = cardDef(creature.defId);
  if (creature.stressed) return { ok: false, reason: 'Creature is Stressed' };
  if (creature.acclimating) return { ok: false, reason: 'Acclimating (enters ready next Dawn)' };
  if (isOrganismDormant(state, creature)) return { ok: false, reason: 'Food Link snapped (Dormant — Migrate first!)' };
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
  if (isPolarBlizzardActive(state)) return { ok: false, reason: 'Blocked by Polar Blizzard' };
  if (isNicheLocked(state, niche.id)) return { ok: false, reason: 'Niche is Sealed by Glacier Seal' };
  if (isSlotLocked(state, niche.id, slot.id)) return { ok: false, reason: 'Slot is Frozen by Snap Freeze' };
  const def = cardDef(defId);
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
  if (isPolarBlizzardActive(state) || rivalHasArcherfish) return 0;
  let bonus = slot.bonusForage ?? 0;
  if (slot.aspectBonusForage && def.aspects.some(a => slot.aspectBonusForage!.aspects.includes(a))) {
    bonus += slot.aspectBonusForage.bonus;
  }
  return bonus;
}

function getEffectiveSlotThreatBonus(state: GameState, slot: NicheSlotDef | undefined, def: CardDefinition): number {
  if (!slot || def.kind !== 'Predator') return 0;
  if (isPolarBlizzardActive(state)) return 0;
  return slot.bonusThreat ?? 0;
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
      if (u.stressed || u.location.zone !== 'niche' || u.location.nicheId !== nicheId) continue;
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
  const preyRawList: Record<PlayerId, Array<{ uid: string; rawForage: number; immuneToScare: boolean }>> = {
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
      const leafcutterBonus = u.defId === 'leafcutter_ant' && preyCount[pid] >= 2 ? 1 : 0;
      const weatherF = droughtActiveBy[pid] && def.kind === 'Prey' && def.aspects.includes('A') ? 1 : 0;

      const rawF = Math.max(0, (def.forage ?? 0) + u.tempForage + slotF + weatherF + leafcutterBonus);
      let t = (def.threat ?? 0) + u.tempThreat + slotT;
      if (u.doubleThreatThisDusk) t *= 2;

      if (def.kind === 'Prey') {
        const immune = Boolean(slot?.immuneToScare || u.defId === 'axolotl_matriarch');
        preyRawList[pid].push({ uid: u.uid, rawForage: rawF, immuneToScare: immune });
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

  // v0.4 Apex Standoff & Per-Prey AoE Scare:
  // 1) Predators clash (Winner Threat - Loser Threat - Defensive Shields = Breakthrough AoE Threat).
  // 2) Breakthrough Threat subtracts from EACH opposing Prey individually!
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
      const scareApplied = item.immuneToScare ? 0 : Math.max(0, breakthrough - monsoonDrop);
      const effF = Math.max(0, item.rawForage - scareApplied);
      const isOverwhelmed = !item.immuneToScare && item.rawForage > 0 && effF === 0;
      scores[pid].preyBreakdowns[item.uid] = {
        uid: item.uid,
        rawForage: item.rawForage,
        effectiveForage: effF,
        scareApplied,
        overwhelmed: isOverwhelmed,
        immuneToScare: item.immuneToScare,
      };
      effSum += effF;
      if (isOverwhelmed) overwhelmedCount += 1;
    }
    scores[pid].effectiveForage = effSum;
    scores[pid].overwhelmedPreyCount = overwhelmedCount;
    scores[pid].overwhelmed = overwhelmedCount > 0;
  }

  // ONLY Effective Forage > 0 harvests the Niche Biomass Pool! (Predators score via flat Hunt Bounty!)
  let winner: PlayerId | null = null;
  if (scores.p1.effectiveForage > scores.p2.effectiveForage) winner = 'p1';
  else if (scores.p2.effectiveForage > scores.p1.effectiveForage) winner = 'p2';
  else if (scores.p1.effectiveForage > 0 && scores.p1.effectiveForage === scores.p2.effectiveForage) {
    winner = state.firstPassedThisGen ?? state.initiative;
  }

  return { nicheId, p1: scores.p1, p2: scores.p2, winner };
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
  return state.players[pid].board.filter(u => !u.stressed && u.location.zone === 'drift');
}

function countShelteredCreatures(state: GameState, pid: PlayerId): number {
  return state.players[pid].board.filter(
    u =>
      !u.isWasteland &&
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
    runCensusAndAdvanceDawn(state, report, startP1, startP2, sheltered);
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
      const exPlant = state.players[rival].board.find(
        p => !p.stressed && p.exerted && (p.isWasteland || cardDef(p.defId).kind === 'Plant')
      );
      if (exPlant) exPlant.exerted = false;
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
        if (u.stressed || u.location.zone !== 'niche' || u.location.nicheId !== nicheId) continue;
        const def = cardDef(u.defId);
        if (def.kind !== 'Prey' && def.kind !== 'Predator') continue;
        const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);
        const weatherF = droughtActiveBy[pid] && def.kind === 'Prey' && def.aspects.includes('A') ? 1 : 0;
        const slotF = getEffectiveSlotForageBonus(state, slot, def, false);
        const slotT = getEffectiveSlotThreatBonus(state, slot, def);
        const initF =
          def.kind === 'Prey'
            ? Math.max(0, (def.forage ?? 0) + u.tempForage + slotF + weatherF)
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

      if (wasAmbush && u.defId === 'blind_cave_fish') {
        state.players[pid].pendingBonusDawnDraw += 1;
        bonusDawnDraw = 1;
        revealNote = '+1 Bonus Dawn Draw!';
        addLog(state, `Blind Cave Fish ambushed & granted +1 Bonus Dawn Draw!`);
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

  // 2. Active Sandstorm Weather
  for (const w of state.activeWeather) {
    if (w.defId === 'sandstorm') {
      for (const pid of ['p1', 'p2'] as PlayerId[]) {
        for (const u of state.players[pid].board) {
          if (u.stressed || u.location.zone !== 'niche') continue;
          const def = cardDef(u.defId);
          if (def.kind !== 'Prey' || def.aspects.includes('A')) continue;
          const nicheId = u.location.nicheId;
          const slot = NICHES[nicheId].slots.find(s => s.id === (u.location as { slotId: string }).slotId);
          if (slot?.protected) continue;
          if ((def.forage ?? 0) + u.tempForage <= 3) {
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
            } else {
              nichePreSteps[nicheId]?.push({
                type: 'weather_hit',
                weatherDefId: w.defId,
                weatherName: w.name,
                weatherOwner: w.owner,
                targetUid: u.uid,
                targetDefId: u.defId,
                targetOwner: pid,
                stressed: false,
                hardyBlocked: true,
                note: `${def.name} shrugged off Sandstorm with Hardy!`,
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
        if (u.stressed || u.location.zone !== 'niche' || u.location.nicheId !== nicheId) continue;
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
        const leafBonus = u.defId === 'leafcutter_ant' && activePreyBySide[pid].length >= 2 ? 1 : 0;
        const weatherF = droughtActiveBy[pid] && def.kind === 'Prey' && def.aspects.includes('A') ? 1 : 0;
        const f =
          def.kind === 'Prey'
            ? Math.max(0, (def.forage ?? 0) + u.tempForage + slotF + weatherF + leafBonus)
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
        const hasSidewinder = activePredsBySide[attacker].some(x => x.defId === 'sidewinder');
        const hasPolarBear = activePredsBySide[attacker].some(x => x.defId === 'polar_bear');
        const sidewinderBonus = hasSidewinder ? 1 : 0;
        const polarBearBonus = hasPolarBear ? 2 : 0;
        const arisEpoch3Bonus = hunter.biologistId === 'aris' && hunter.epoch === 3 ? 1 : 0;
        const huntTotal = 1 + sidewinderBonus + polarBearBonus + arisEpoch3Bonus;

        huntBioEarned[attacker] += huntTotal;
        awardBiomass(state, attacker, huntTotal, `Predator Hunt in ${niche.name}`, biomassGains);
        const parts = [`Predator Hunt (+1 Bio · ${overwhelmedCount} Prey scared)`];
        if (sidewinderBonus > 0) parts.push('+1 Sidewinder');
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
        const leafBonus = u.defId === 'leafcutter_ant' && activePreyBySide[pid].length >= 2 ? 1 : 0;
        const weatherBonus = (droughtActiveBy[pid] && def.aspects.includes('A') ? 1 : 0) + leafBonus;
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

    // BEAT 5: Verdict, Harvest Payout & Niche Hazard Stress
    let outcomeText = `${niche.name} went unharvested.`;
    let utilityNote: string | undefined;
    const bonusPayouts: Array<{
      label: string;
      amount: number;
      isSiphon?: boolean;
      sourceUid?: string;
      sourceDefId?: string;
    }> = [];

    if (evalRes.winner) {
      const wPid = evalRes.winner;
      const lPid = otherPlayer(wPid);
      const winnerPlayer = state.players[wPid];
      outcomeText = `${winnerPlayer.name} harvested ${niche.name} (${evalRes[wPid].effectiveForage}F vs ${evalRes[lPid].effectiveForage}F)!`;
      awardBiomass(state, wPid, niche.biomassPool, `${niche.name} Harvest`, biomassGains);
      bountyNotes.unshift(`+${niche.biomassPool} Biomass`);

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

      // Axolotl Matriarch: +1 bonus Biomass & Refresh 2 Plants!
      const axolotlUnit = winnerPlayer.board.find(
        u => !u.stressed && u.defId === 'axolotl_matriarch' && u.location.zone === 'niche' && u.location.nicheId === nicheId
      );
      if (axolotlUnit) {
        awardBiomass(state, wPid, 1, 'Axolotl Matriarch Multiplier', biomassGains);
        let refreshed = 0;
        for (const p of winnerPlayer.board) {
          if (!p.stressed && p.exerted && (p.isWasteland || cardDef(p.defId).kind === 'Plant') && refreshed < 2) {
            p.exerted = false;
            refreshed += 1;
          }
        }
        const axLabel = `Axolotl: +1 Bio${refreshed > 0 ? ` & Refreshed ${refreshed} Plants` : ''}`;
        bountyNotes.push(axLabel);
        bonusPayouts.push({
          label: axLabel,
          amount: 1,
          sourceUid: axolotlUnit.uid,
          sourceDefId: axolotlUnit.defId,
        });
      }

      // Sea Lamprey (Invasive): +1 Siphon Biomass!
      const lampreyUnit = winnerPlayer.board.find(
        u => !u.stressed && u.defId === 'sea_lamprey' && u.location.zone === 'niche' && u.location.nicheId === nicheId
      );
      if (lampreyUnit) {
        siphonBiomass(state, wPid, 1, 'Sea Lamprey Siphon', biomassGains);
        bountyNotes.push('Lamprey Siphon +1 Bio');
        bonusPayouts.push({
          label: 'Lamprey Siphon +1 Bio',
          amount: 1,
          isSiphon: true,
          sourceUid: lampreyUnit.uid,
          sourceDefId: lampreyUnit.defId,
        });
      }

      // Dr. Mara Vance Epoch III (Twilight Siphon): +1 Siphon Biomass when Ambush or Drift creature wins!
      if (winnerPlayer.biologistId === 'mara' && winnerPlayer.epoch === 3) {
        const sneakUnit = winnerPlayer.board.find(
          u =>
            !u.stressed &&
            u.location.zone === 'niche' &&
            u.location.nicheId === nicheId &&
            (u.ambushedFromHand || u.driftChosenNicheId === nicheId)
        );
        if (sneakUnit) {
          siphonBiomass(state, wPid, 1, 'Dr. Vance Twilight Siphon', biomassGains);
          bountyNotes.push('Twilight Siphon +1 Bio');
          bonusPayouts.push({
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
          label: 'Glacial Dominance +2 Bio',
          amount: 2,
        });
      }
    } else {
      addLog(state, `Dusk — ${niche.name} went unharvested.`);
    }

    // Hazard Slot Stress (e.g. Frozen Pass Losers)
    if (evalRes.winner) {
      const loserPid = otherPlayer(evalRes.winner);
      for (const u of state.players[loserPid].board) {
        if (u.stressed || u.location.zone !== 'niche' || u.location.nicheId !== nicheId) continue;
        const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);
        if (
          slot?.protected ||
          !slot?.hazardLosersStress ||
          u.defId === 'dromedary_camel' ||
          u.defId === 'mountain_goat'
        ) {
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

    const tiebreakerUsed =
      evalRes.winner !== null &&
      evalRes.p1.effectiveForage > 0 &&
      evalRes.p1.effectiveForage === evalRes.p2.effectiveForage;

    combatSteps.push({
      type: 'niche_verdict',
      winner: evalRes.winner,
      p1EffectiveForage: evalRes.p1.effectiveForage,
      p2EffectiveForage: evalRes.p2.effectiveForage,
      tiebreakerUsed,
      biomassAwarded: evalRes.winner ? niche.biomassPool : 0,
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
      outcomeText,
      bountySummary: bountyNotes.filter(Boolean).join(' · ') || undefined,
      p1: {
        forage: evalRes.p1.forage,
        threat: evalRes.p1.threat,
        unshieldedThreat: evalRes.p1.unshieldedThreat,
        effectiveForage: evalRes.p1.effectiveForage,
        overwhelmed: evalRes.p1.overwhelmed,
        huntBountyBio: huntBioEarned.p1,
        units: sideUnits.p1,
      },
      p2: {
        forage: evalRes.p2.forage,
        threat: evalRes.p2.threat,
        unshieldedThreat: evalRes.p2.unshieldedThreat,
        effectiveForage: evalRes.p2.effectiveForage,
        overwhelmed: evalRes.p2.overwhelmed,
        huntBountyBio: huntBioEarned.p2,
        units: sideUnits.p2,
      },
      combatSteps,
    });
  }

  // 4. Dusk Symbiosis Climax Megaflora Triggers (+1 Biomass if feeding >= 2 Healthy Prey!) & Prof. Bramble Epoch III
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    for (const u of p.board) {
      if (u.stressed || u.isWasteland) continue;
      if (u.defId === 'saguaro_sanctuary' || u.defId === 'hydrothermal_vent' || u.defId === 'strangler_fig') {
        const healthyFed = p.board.filter(dep => dep.hostUids.includes(u.uid) && !dep.stressed).length;
        if (healthyFed >= 2) {
          awardBiomass(state, pid, 1, `${cardDef(u.defId).name} Symbiosis Climax`, biomassGains);
        }
      }
    }

    // Prof. Bramble Epoch III (Climax Bloom): +1 Biomass if unbroken 3-tier chain (Plant -> Prey -> Predator)
    if (p.biologistId === 'bramble' && p.epoch === 3) {
      const hasFullChain = p.board.some(pred => {
        if (pred.isWasteland || cardDef(pred.defId).kind !== 'Predator' || !isOrganismActive(state, pred)) return false;
        return pred.hostUids.some(preyUid => {
          const prey = findBoardUnit(state, preyUid);
          if (!prey || prey.isWasteland || cardDef(prey.defId).kind !== 'Prey' || !isOrganismActive(state, prey)) return false;
          return prey.hostUids.some(plantUid => {
            const plant = findBoardUnit(state, plantUid);
            return Boolean(plant && !plant.isWasteland && !plant.stressed && cardDef(plant.defId).kind === 'Plant');
          });
        });
      });
      if (hasFullChain) {
        awardBiomass(state, pid, 1, 'Prof. Bramble Climax Bloom (3-Tier Chain)', biomassGains);
      }
    }
  }

  // Snapshot Sheltered (Home) Creatures BEFORE returning Niche units Home (for Hibernation Den Dawn bonus!)
  const shelteredAtDusk: Record<PlayerId, number> = {
    p1: countShelteredCreatures(state, 'p1'),
    p2: countShelteredCreatures(state, 'p2'),
  };

  // 5. Return all Creatures Home (docking any newly flipped Ambush creatures onto open Food Sockets!)
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    for (const u of state.players[pid].board) {
      u.location = { zone: 'home' };
      u.faceDown = false;
      u.driftChosenNicheId = null;
      if (u.ambushedFromHand) {
        u.ambushedFromHand = false;
        const hosts = findValidHostUids(state, pid, u.defId, u.uid);
        if (hosts) {
          u.hostUids = hosts;
          addLog(state, `${cardDef(u.defId).name} returned Home and docked onto your food chain.`);
        } else {
          u.hostUids = [];
          addLog(state, `${cardDef(u.defId).name} returned Home without an open Food Socket (Dormant).`);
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

  runCensusAndAdvanceDawn(state, report, startP1, startP2, shelteredAtDusk);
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
    case 'refresh_1_plant': {
      const exPlant = player.board.find(u => !u.stressed && u.exerted && (u.isWasteland || cardDef(u.defId).kind === 'Plant'));
      if (exPlant) exPlant.exerted = false;
      return 'Refreshed 1 Plant';
    }
    case 'cleanse_1_refresh_1': {
      const st = player.board.find(u => u.stressed);
      if (st) st.stressed = false;
      const exPlant = player.board.find(u => !u.stressed && u.exerted && (u.isWasteland || cardDef(u.defId).kind === 'Plant'));
      if (exPlant) exPlant.exerted = false;
      return st ? `Cleansed ${cardDef(st.defId).name}` : 'Refreshed 1 Plant';
    }
    case 'cleanse_2_refresh_1': {
      let cleansed = 0;
      for (const u of player.board) {
        if (u.stressed && cleansed < 2) {
          u.stressed = false;
          cleansed += 1;
        }
      }
      const exPlant = player.board.find(u => !u.stressed && u.exerted && (u.isWasteland || cardDef(u.defId).kind === 'Plant'));
      if (exPlant) exPlant.exerted = false;
      return `Cleansed ${cleansed} Organism(s)`;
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
  shelteredAtDusk: Record<PlayerId, number> = { p1: 0, p2: 0 }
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
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    p.bonusMana = emptyBonusMana();
    p.passed = false;
    p.plantsPlayedThisGen = 0;
    p.maxPlantsThisGen = 1;
    p.epochAbilityUsedThisGen = false;
    p.firstPredatorContestedThisGen = false;
    for (const u of p.board) {
      u.tempForage = 0;
      u.tempThreat = 0;
      u.doubleThreatThisDusk = false;
      u.hardyUsedThisGen = false;
      u.acclimating = false;
      u.tempHardy = false;
    }
  }

  state.activeWeather = [];
  state.lockedNiches = [];
  state.lockedSlots = [];
  if (state.firstPassedThisGen) {
    state.initiative = state.firstPassedThisGen;
  }
  state.firstPassedThisGen = null;

  // Advance Generation -> Automatic Dawn (Regrow, Auto-Relink, Adaptations, Fixed Epoch Evolution, Escalating Refill 5->6->7)!
  state.generation += 1;
  const dawnEvents = runAutomaticDawn(state, shelteredAtDusk);
  report.dawnEvents = dawnEvents;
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
  shelteredAtDusk: Record<PlayerId, number> = { p1: 0, p2: 0 }
): DuskDawnEvent[] {
  const events: DuskDawnEvent[] = [];

  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];

    // 1. Stressed Plants regrow automatically!
    for (const u of p.board) {
      if (!u.isWasteland && cardDef(u.defId).kind === 'Plant' && u.stressed) {
        u.stressed = false;
        events.push({
          owner: pid,
          defId: u.defId,
          kind: 'regrew',
          text: `${cardDef(u.defId).name} (${p.name}) regrew at Dawn`,
        });
      }
    }

    // 2. Stressed Creatures recover if their food link is Healthy (or auto-relink if a spare socket is open!)
    const preyUnits = p.board.filter(u => !u.isWasteland && cardDef(u.defId).kind === 'Prey');
    const predUnits = p.board.filter(u => !u.isWasteland && cardDef(u.defId).kind === 'Predator');

    for (const u of [...preyUnits, ...predUnits]) {
      const hadBrokenLink = isOrganismDormant(state, u);
      if (hadBrokenLink) {
        const spareHosts = findValidHostUids(state, pid, u.defId, u.uid);
        if (spareHosts) {
          u.hostUids = spareHosts;
          u.stressed = false;
          events.push({
            owner: pid,
            defId: u.defId,
            kind: 'relinked',
            text: `${cardDef(u.defId).name} (${p.name}) migrated onto an open Food Socket!`,
          });
        } else {
          events.push({
            owner: pid,
            defId: u.defId,
            kind: 'dormant',
            text: `${cardDef(u.defId).name} (${p.name}) remains Dormant (needs Food Socket)`,
          });
        }
      } else if (u.stressed) {
        u.stressed = false;
        events.push({
          owner: pid,
          defId: u.defId,
          kind: 'regrew',
          text: `${cardDef(u.defId).name} (${p.name}) fed and recovered`,
        });
      }
    }

    // 2b. Hibernation Den Adaptation: recover 1 extra Stressed organism & +1C per Sheltered Creature (max +2M)!
    const hibernationDens = (state.activeAdaptations ?? []).filter(a => a.owner === pid && a.defId === 'hibernation_den');
    for (const _den of hibernationDens) {
      const stillStressed = p.board.find(u => u.stressed);
      if (stillStressed) {
        stillStressed.stressed = false;
      }
      const bonusC = Math.min(2, shelteredAtDusk[pid] ?? 0);
      if (bonusC > 0) {
        p.bonusMana.C += bonusC;
      }
      if (stillStressed || bonusC > 0) {
        const parts: string[] = [];
        if (stillStressed) parts.push(`recovered ${cardDef(stillStressed.defId).name}`);
        if (bonusC > 0) parts.push(`+${bonusC}C Sheltered Mana`);
        const msg = `Hibernation Den (${p.name}): ${parts.join(' · ')}`;
        addLog(state, msg);
        events.push({ owner: pid, defId: 'hibernation_den', kind: 'regrew', text: msg });
      }
    }

    // 3. Refresh Exerted on all Healthy organisms
    for (const u of p.board) {
      if (!u.stressed) u.exerted = false;
    }

    // 4. Fixed Epoch Evolution (Gen 3 -> Epoch II, Gen 6 -> Epoch III) with 1 guaranteed draw from new Pack!
    if (state.generation >= 3 && p.epoch < 2) {
      p.epoch = 2;
      if (p.pack2.length > 0) {
        shuffleInPlace(p.pack2, state);
        const guaranteed = p.pack2.pop()!;
        if (p.hand.length < MAX_HAND_LIMIT) p.hand.push(guaranteed);
        else p.drawPile.push(guaranteed);
        p.drawPile.push(...p.pack2);
        p.pack2 = [];
        shuffleInPlace(p.drawPile, state);
      }
      const bioAb = BIOLOGISTS[p.biologistId].epochAbilities[1].name;
      const msg = `${p.name} evolved to Epoch II! (Refill → 6 · Active: ${bioAb})`;
      addLog(state, msg);
      events.push({ owner: pid, kind: 'evolved', text: msg });
    } else if (state.generation >= 6 && p.epoch < 3) {
      p.epoch = 3;
      if (p.pack3.length > 0) {
        shuffleInPlace(p.pack3, state);
        const guaranteed = p.pack3.pop()!;
        if (p.hand.length < MAX_HAND_LIMIT) p.hand.push(guaranteed);
        else p.drawPile.push(guaranteed);
        p.drawPile.push(...p.pack3);
        p.pack3 = [];
        shuffleInPlace(p.drawPile, state);
      }
      const bioAb = BIOLOGISTS[p.biologistId].epochAbilities[2].name;
      const msg = `${p.name} evolved to Epoch III! (Refill → 7 · Active: ${bioAb})`;
      addLog(state, msg);
      events.push({ owner: pid, kind: 'evolved', text: msg });
    }

    // 5. Escalating Dawn Hand Refill (5 -> 6 -> 7) + Pending Dusk Bonus Draw!
    const refillTarget = getHandRefillTarget(p.epoch);
    const neededForRefill = Math.max(0, refillTarget - p.hand.length);
    const totalToDraw = neededForRefill + p.pendingBonusDawnDraw;
    p.pendingBonusDawnDraw = 0;
    if (totalToDraw > 0) {
      drawCards(state, p, totalToDraw);
    }
  }

  return events;
}

function dealNichesForGeneration(state: GameState): void {
  if (state.generation === 1) {
    state.activeNiches = [];
    return;
  }
  const pickTwo = (arr: string[], fallback: string[]): string[] => {
    const pool = arr.length >= 2 ? arr : [...arr, ...fallback];
    return pool.slice(0, 2);
  };

  if (state.generation === 2) {
    state.activeNiches = pickTwo(state.nicheDecks.epoch1, ['sunlit_clearing', 'tidal_pool']);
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

export function applyAction(prevState: GameState, action: GameAction): GameState {
  const state = cloneState(prevState);
  if (state.phase === 'game_over') return state;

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
        subtitle: `+${def.manaOutput ?? 1} Mana · Opens ${def.supportCapacity ?? 1} Socket(s)${def.entersExerted ? ' · Enters Exerted' : ''}`,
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
      p.hand.splice(action.handIndex, 1);
      const unit = makeBoardUnit(state, action.player, 'barren_soil', []);
      unit.isWasteland = true;
      p.board.push(unit);
      p.plantsPlayedThisGen += 1;
      addLog(state, `${p.name} pitched a card face-down as a Wasteland (+1 Colorless Mana, 0 Food Sockets).`);
      recordActionEvent(state, {
        player: action.player,
        kind: 'play_wasteland',
        isFaceDownWasteland: true,
        verb: 'PLAYED WASTELAND',
        title: 'Face-Down Wasteland',
        subtitle: '+1 Colorless Mana · 0 Aspect Fixing · 0 Food Sockets',
        affectedUids: [unit.uid],
      });
      advanceTurn(state);
      return state;
    }

    case 'PLAY_CREATURE': {
      const check = canPlayCard(state, action.player, action.handIndex);
      if (!check.ok) throw new Error(check.reason);
      const p = state.players[action.player];
      const defId = p.hand[action.handIndex];
      const def = cardDef(defId);

      let chosenHosts: string[] | null = null;
      if (action.hostUids && action.hostUids.length > 0) {
        if (!validateExplicitHostUids(state, action.player, defId, action.hostUids)) {
          throw new Error('Selected host cannot feed this creature');
        }
        chosenHosts = [...action.hostUids];
      } else {
        chosenHosts = findValidHostUids(state, action.player, defId);
      }
      if (!chosenHosts) throw new Error(`No open Food Socket (${def.reqLabel})`);

      const payment = findManaPayment(p, def.manaCost, def.aspectPips, def.anyOfPip, state);
      if (!payment) throw new Error('Insufficient mana');
      spendManaPayment(p, payment);
      p.hand.splice(action.handIndex, 1);

      const unit = makeBoardUnit(state, action.player, defId, chosenHosts);
      // v0.3 Acclimating (Summoning Sickness): bypassed by Swift!
      unit.acclimating = !def.keywords.includes('Swift');

      // Prof. Bramble Epoch II (Root Network): Prey docked onto an Abundant Plant gets +1 Forage this Gen!
      let extraNote = unit.acclimating ? ' · Acclimating' : ' · Swift!';
      if (p.biologistId === 'bramble' && p.epoch === 2 && def.kind === 'Prey') {
        const dockedOnAbundant = chosenHosts.some(hUid => {
          const host = findBoardUnit(state, hUid);
          if (!host || host.isWasteland) return false;
          const hd = cardDef(host.defId);
          return hd.kind === 'Plant' && (hd.keywords.includes('Abundant') || (hd.supportCapacity ?? 1) >= 2);
        });
        if (dockedOnAbundant) {
          unit.tempForage += 1;
          extraNote += ' · +1F (Root Network)';
          addLog(state, `Prof. Bramble Root Network boosted ${def.name} (+1 Forage)!`);
        }
      }

      p.board.push(unit);
      syncConstructedNiches(state);

      const hostNames = chosenHosts.map(id => cardDef(findBoardUnit(state, id)!.defId).name).join(' + ');
      addLog(state, `${p.name} docked ${def.name} onto ${hostNames}!`);
      recordActionEvent(state, {
        player: action.player,
        kind: 'play_creature',
        defId,
        verb: def.kind === 'Predator' ? 'DOCKED PREDATOR' : 'DOCKED PREY',
        title: def.name,
        subtitle: `Linked to ${hostNames} · ${def.kind === 'Prey' ? `Forage ${def.forage ?? 0}` : `Threat ${def.threat ?? 0}`}${extraNote}`,
        affectedUids: [unit.uid, ...chosenHosts],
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

      const payment = findManaPayment(p, def.manaCost, def.aspectPips, def.anyOfPip, state);
      if (!payment) throw new Error('Insufficient mana');
      spendManaPayment(p, payment);
      p.hand.splice(action.handIndex, 1);

      const unit = makeBoardUnit(state, action.player, defId, []);
      unit.ambushedFromHand = true;
      unit.faceDown = true;
      unit.acclimating = false;
      unit.location = { zone: 'niche', nicheId: niche.id, slotId: slot.id };
      p.board.push(unit);

      addLog(state, `${p.name} played an Ambush face-down from hand into ${niche.name} (${slot.label})!`);
      recordActionEvent(state, {
        player: action.player,
        kind: 'ambush',
        isHiddenAmbush: true,
        verb: 'AMBUSH FROM HAND',
        title: 'Hidden Ambush',
        subtitle: `Played face-down into ${niche.name} · ${slot.label}`,
        nicheId: niche.id,
        slotId: slot.id,
        affectedUids: [unit.uid],
      });
      advanceTurn(state);
      return state;
    }

    case 'MIGRATE_CREATURE': {
      if (state.phase !== 'daylight' || state.activePlayer !== action.player) throw new Error('Not your turn');
      const p = state.players[action.player];
      const creature = p.board.find(u => u.uid === action.creatureUid);
      if (!creature || creature.stressed || creature.location.zone !== 'home') {
        throw new Error('Creature cannot Migrate right now');
      }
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
        verb: 'MIGRATED LINK',
        title: cardDef(creature.defId).name,
        subtitle: `Re-tethered onto ${hostNames}`,
        affectedUids: [creature.uid, ...newHosts],
      });
      advanceTurn(state);
      return state;
    }

    case 'CAST_FORCE': {
      const check = canPlayCard(state, action.player, action.handIndex, action.altExertUid);
      if (!check.ok) throw new Error(check.reason);
      const p = state.players[action.player];
      const opp = state.players[otherPlayer(action.player)];
      const [defId] = p.hand.splice(action.handIndex, 1);
      const def = cardDef(defId);

      let discount = 0;
      let exertedAlly: BoardOrganism | undefined;
      if (def.altExertCost) {
        if (def.altExertCost.mandatory || action.altExertUid) {
          exertedAlly = action.altExertUid
            ? p.board.find(u => u.uid === action.altExertUid && isOrganismActive(state, u) && !u.exerted && !u.acclimating)
            : p.board.find(
                u =>
                  !u.isWasteland &&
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

      const payment = findManaPayment(p, Math.max(0, def.manaCost - discount), def.aspectPips, def.anyOfPip, state);
      if (!payment) throw new Error('Insufficient mana');
      spendManaPayment(p, payment);

      const affectedUids: string[] = [];
      const stressedUids: string[] = [];
      let subtitle = def.rulesText;
      let biomassDelta: ActionEvent['biomassDelta'];

      switch (def.id) {
        case 'flash_heat': {
          const targetPlant =
            p.board.find(u => u.uid === action.targetUid && !u.isWasteland && cardDef(u.defId).kind === 'Plant' && !u.stressed) ??
            p.board.find(u => !u.isWasteland && cardDef(u.defId).kind === 'Plant' && !u.stressed);
          if (targetPlant) {
            affectedUids.push(targetPlant.uid);
            if (applyStress(state, targetPlant, 'Flash Heat', true)) stressedUids.push(targetPlant.uid);
          }
          p.bonusMana.A += 2;
          subtitle = '+2 Arid Mana this Generation';
          addLog(state, `${p.name} cast Flash Heat (+2 Arid Mana)!`);
          break;
        }
        case 'wildfire_regrowth': {
          const targetPlant =
            p.board.find(u => u.uid === action.targetUid && !u.isWasteland && cardDef(u.defId).kind === 'Plant' && !u.stressed) ??
            p.board.find(u => !u.isWasteland && cardDef(u.defId).kind === 'Plant' && !u.stressed);
          if (targetPlant) {
            affectedUids.push(targetPlant.uid);
            if (applyStress(state, targetPlant, 'Wildfire Regrowth', true)) stressedUids.push(targetPlant.uid);
          }
          let refreshed = 0;
          for (const pl of p.board) {
            if (pl.uid === targetPlant?.uid) continue;
            if (!pl.stressed && pl.exerted && (pl.isWasteland || cardDef(pl.defId).kind === 'Plant')) {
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
            opp.board.find(u => u.uid === action.targetUid && !u.isWasteland && cardDef(u.defId).kind === 'Plant' && !u.stressed) ??
            opp.board.find(u => !u.isWasteland && cardDef(u.defId).kind === 'Plant' && !u.stressed);
          if (oppPlant) {
            affectedUids.push(oppPlant.uid);
            if (applyStress(state, oppPlant, 'Scorching Drought', true)) stressedUids.push(oppPlant.uid);
          }
          state.activeWeather.push({ defId: def.id, owner: action.player, name: def.name });
          subtitle = oppPlant ? `Stressed ${cardDef(oppPlant.defId).name} & snapped its links!` : 'Weather active (+1F Arid Prey)';
          addLog(state, `${p.name} unleashed Scorching Drought!`);
          break;
        }
        case 'sandstorm': {
          state.activeWeather.push({ defId: def.id, owner: action.player, name: def.name });
          subtitle = 'Weather: weak non-Arid Exposed Prey Stress at Dusk';
          addLog(state, `${p.name} summoned Sandstorm!`);
          break;
        }
        case 'monsoon_flood': {
          state.activeWeather.push({ defId: def.id, owner: action.player, name: def.name });
          subtitle = 'Weather: ≥3F Prey Scare-shielded & Niche wins grant +1 Bonus Dawn Draw';
          addLog(state, `${p.name} summoned Monsoon Flood!`);
          break;
        }
        case 'polar_blizzard': {
          state.activeWeather.push({ defId: def.id, owner: action.player, name: def.name });
          subtitle = 'Global Weather: Named Slot bonuses disabled · Drift & Ambush blocked!';
          addLog(state, `${p.name} unleashed Polar Blizzard!`);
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
          const wantSlotLock = Boolean(action.targetNicheId && action.targetSlotId);
          if (wantSlotLock && action.targetNicheId && action.targetSlotId) {
            const key = `${action.targetNicheId}:${action.targetSlotId}`;
            if (!state.lockedSlots) state.lockedSlots = [];
            if (!state.lockedSlots.includes(key)) state.lockedSlots.push(key);
            const niche = NICHES[action.targetNicheId];
            const slot = niche?.slots.find(s => s.id === action.targetSlotId);
            subtitle = `Froze ${slot?.label ?? 'Named Slot'} in ${niche?.name ?? 'Niche'} for this Gen!`;
            addLog(state, `${p.name} cast Snap Freeze — froze ${slot?.label ?? action.targetSlotId} in ${niche?.name ?? action.targetNicheId}!`);
          } else {
            const oppPlant =
              opp.board.find(u => u.uid === action.targetUid && !u.isWasteland && cardDef(u.defId).kind === 'Plant' && !u.stressed) ??
              opp.board.find(u => !u.isWasteland && cardDef(u.defId).kind === 'Plant' && !u.stressed);
            if (oppPlant) {
              affectedUids.push(oppPlant.uid);
              const hit = applyStress(state, oppPlant, 'Snap Freeze', true);
              if (hit) stressedUids.push(oppPlant.uid);
              subtitle = hit ? `Froze & Stressed ${cardDef(oppPlant.defId).name}!` : `${cardDef(oppPlant.defId).name} resisted with Hardy!`;
              addLog(state, `${p.name} cast Snap Freeze on ${cardDef(oppPlant.defId).name}!`);
            } else {
              // Fallback to first empty unlocked Named Slot
              let lockedLabel = '';
              for (const nid of state.activeNiches) {
                if (isNicheLocked(state, nid)) continue;
                const niche = NICHES[nid];
                const slot = niche.slots.find(
                  s => s.max === 1 && !isSlotLocked(state, nid, s.id) && getSlotOccupants(state, nid, s.id).length === 0
                );
                if (slot) {
                  if (!state.lockedSlots) state.lockedSlots = [];
                  state.lockedSlots.push(`${nid}:${slot.id}`);
                  lockedLabel = `${slot.label} in ${niche.name}`;
                  break;
                }
              }
              subtitle = lockedLabel ? `Froze ${lockedLabel}!` : 'Snap Freeze fizzled (no target)';
            }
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
          const ambusher = opp.board.find(u => u.faceDown);
          if (ambusher) {
            p.duskPeekNote = `Sonar detected: ${cardDef(ambusher.defId).name} hidden in Ambush!`;
          }
          subtitle = `Drew ${got} card(s)${ambusher ? ' & revealed hidden Ambush!' : ''}`;
          addLog(state, `${p.name} cast Sonar Pulse (drew ${got} card(s)).`);
          break;
        }
        case 'riptide_shift': {
          const target =
            [...p.board, ...opp.board].find(u => u.uid === action.targetUid && u.location.zone === 'niche') ??
            opp.board.find(u => u.location.zone === 'niche');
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
          const target =
            opp.board.find(u => u.uid === action.targetUid && !u.isWasteland && !u.stressed && u.location.zone === 'home') ??
            opp.board.find(u => !u.isWasteland && !u.stressed && u.location.zone === 'home');
          if (target) {
            affectedUids.push(target.uid);
            const hit = applyStress(state, target, 'Crushing Depth', true);
            if (hit) stressedUids.push(target.uid);
            siphonBiomass(state, action.player, 1, 'Crushing Depth Siphon');
            biomassDelta = { player: action.player, amount: 1, reason: 'Crushing Depth Siphon' };
            subtitle = hit
              ? `Stressed ${cardDef(target.defId).name} & siphoned +1 Biomass!`
              : `Resisted Stress · Siphoned +1 Biomass!`;
          }
          break;
        }
        case 'abyssal_surge': {
          let refreshed = 0;
          for (const pl of p.board) {
            if (!pl.stressed && pl.exerted && (pl.isWasteland || cardDef(pl.defId).kind === 'Plant') && refreshed < 3) {
              pl.exerted = false;
              refreshed += 1;
              affectedUids.push(pl.uid);
            }
          }
          for (const u of p.board) {
            if (!u.stressed && (u.location.zone === 'drift' || u.faceDown)) {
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

      src.exerted = true;
      const affectedUids = [src.uid];
      const stressedUids: string[] = [];
      let subtitle = def.exertAbilityLabel || 'Activated ability';
      let biomassDelta: ActionEvent['biomassDelta'];

      if (src.defId === 'diamondback_matriarch') {
        const target =
          opp.board.find(u => u.uid === action.targetUid && !u.stressed && u.location.zone !== 'home') ??
          opp.board.find(u => !u.stressed && u.location.zone !== 'home');
        if (target) {
          affectedUids.push(target.uid);
          const hit = applyStress(state, target, 'Diamondback Venom Strike', true);
          if (hit) stressedUids.push(target.uid);
          awardBiomass(state, action.player, 1, 'Venom Strike Burn');
          biomassDelta = { player: action.player, amount: 1, reason: 'Venom Strike' };
          subtitle = hit
            ? `Stressed ${cardDef(target.defId).name} & gained +1 Biomass!`
            : `Hardy blocked Stress · +1 Biomass!`;
        } else {
          addLog(state, `${p.name} exerted Diamondback Matriarch (no Exposed target).`);
        }
      } else if (src.defId === 'venus_flytrap') {
        const target =
          opp.board.find(
            u =>
              u.uid === action.targetUid &&
              !u.stressed &&
              !u.faceDown &&
              u.location.zone === 'niche' &&
              cardDef(u.defId).kind === 'Prey'
          ) ??
          opp.board.find(
            u => !u.stressed && !u.faceDown && u.location.zone === 'niche' && cardDef(u.defId).kind === 'Prey'
          );
        if (target) {
          affectedUids.push(target.uid);
          target.tempForage -= 2;
          const tDef = cardDef(target.defId);
          const remainingForage = (tDef.forage ?? 0) + target.tempForage;
          if (remainingForage <= 1) {
            const hit = applyStress(state, target, 'Venus Flytrap Snap-Trap', true);
            if (hit) stressedUids.push(target.uid);
            subtitle = hit
              ? `Snapped ${tDef.name} (-2F → Stressed!)`
              : `Snapped ${tDef.name} (-2F · Hardy resisted Stress)`;
          } else {
            subtitle = `Snapped ${tDef.name} (-2 Forage)`;
          }
          addLog(state, `${p.name} triggered Venus Flytrap Snap-Trap on ${tDef.name} (-2F)!`);
        } else {
          addLog(state, `${p.name} exerted Venus Flytrap (no Exposed rival Prey).`);
        }
      } else if (src.defId === 'sidewinder') {
        const allyPred =
          p.board.find(
            u =>
              u.uid === action.targetUid &&
              u.uid !== src.uid &&
              !u.stressed &&
              cardDef(u.defId).kind === 'Predator'
          ) ??
          p.board.find(
            u =>
              u.uid !== src.uid &&
              !u.stressed &&
              u.location.zone === 'niche' &&
              cardDef(u.defId).kind === 'Predator'
          ) ??
          p.board.find(
            u => u.uid !== src.uid && !u.stressed && cardDef(u.defId).kind === 'Predator'
          );
        if (allyPred) {
          allyPred.tempThreat += 1;
          affectedUids.push(allyPred.uid);
          subtitle = `Rallied ${cardDef(allyPred.defId).name} (+1 Threat this Dusk)!`;
          addLog(state, `${p.name} exerted Sidewinder at Home to boost ${cardDef(allyPred.defId).name} (+1T)!`);
        } else {
          addLog(state, `${p.name} exerted Sidewinder (no allied Predator to rally).`);
        }
      } else if (src.defId === 'secretary_bird' || src.defId === 'archerfish') {
        const target =
          opp.board.find(
            u =>
              u.uid === action.targetUid &&
              !u.stressed &&
              !u.faceDown &&
              u.location.zone === 'niche' &&
              cardDef(u.defId).kind === 'Prey'
          ) ??
          opp.board.find(
            u => !u.stressed && !u.faceDown && u.location.zone === 'niche' && cardDef(u.defId).kind === 'Prey'
          );
        if (target) {
          affectedUids.push(target.uid);
          target.tempForage -= 1;
          const verbName = src.defId === 'secretary_bird' ? 'Stomped' : 'Sniped';
          subtitle = `${verbName} ${cardDef(target.defId).name} (-1 Forage this Dusk)!`;
          addLog(state, `${p.name} exerted ${def.name} at Home: ${verbName} ${cardDef(target.defId).name} (-1F)!`);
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
          p.board.find(u => u.uid === action.targetUid && !u.isWasteland && cardDef(u.defId).kind === 'Plant' && !u.stressed) ??
          p.board.find(u => !u.isWasteland && cardDef(u.defId).kind === 'Plant' && !u.stressed);
        if (!targetPlant) throw new Error('No Healthy Plant to Stress');
        p.epochAbilityUsedThisGen = true;
        const hit = applyStress(state, targetPlant, 'Dr. Solis Burn-Botany', true);
        p.bonusMana.A += 1;
        addLog(state, `Dr. Aris Solis burned ${cardDef(targetPlant.defId).name} for +1 Arid Mana!`);
        recordActionEvent(state, {
          player: action.player,
          kind: 'biologist',
          verb: 'EPOCH I ABILITY',
          title: 'Burn-Botany',
          subtitle: `Stressed ${cardDef(targetPlant.defId).name} for +1 Arid Mana`,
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
        const target = p.board.find(u => u.uid === action.targetUid && !u.stressed && (u.location.zone === 'drift' || u.faceDown));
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

      // Prof. Bramble — Epoch I ONLY: Reclaim Soil (flip a face-down Wasteland into Verdant Canopy Sprout!)
      if (p.biologistId === 'bramble' && p.epoch === 1) {
        const targetWaste =
          p.board.find(u => u.uid === action.targetUid && u.isWasteland) ??
          p.board.find(u => u.isWasteland);
        if (!targetWaste) throw new Error('Need a face-down Wasteland to reclaim');

        targetWaste.isWasteland = false;
        targetWaste.defId = 'canopy_sprout';
        targetWaste.stressed = false;
        p.epochAbilityUsedThisGen = true;
        addLog(state, `Prof. Bramble reclaimed a Wasteland into a Verdant Canopy Sprout (+1V, 1 Socket)!`);
        recordActionEvent(state, {
          player: action.player,
          kind: 'biologist',
          defId: 'canopy_sprout',
          verb: 'EPOCH I ABILITY',
          title: 'Reclaim Soil',
          subtitle: 'Transformed Wasteland → Canopy Sprout (+1V, 1 Socket)',
          affectedUids: [targetWaste.uid],
        });
        advanceTurn(state);
        return state;
      }

      // Dr. Linnea Frost — Epoch I ONLY: Frost-Hardy Stock (give Healthy Creature Hardy this Gen!)
      if (p.biologistId === 'linnea' && p.epoch === 1) {
        const isEligible = (u: BoardOrganism) => {
          if (u.isWasteland || !isOrganismActive(state, u)) return false;
          const d = cardDef(u.defId);
          return d.kind === 'Prey' || d.kind === 'Predator';
        };
        const target =
          p.board.find(u => u.uid === action.targetUid && isEligible(u)) ??
          p.board.find(u => isEligible(u) && !cardDef(u.defId).keywords.includes('Hardy') && !u.tempHardy) ??
          p.board.find(u => isEligible(u));
        if (!target) throw new Error('Need a Healthy Creature to grant Hardy');
        target.tempHardy = true;
        p.epochAbilityUsedThisGen = true;
        addLog(state, `Dr. Linnea Frost fortified ${cardDef(target.defId).name} with Hardy this Generation!`);
        recordActionEvent(state, {
          player: action.player,
          kind: 'biologist',
          defId: target.defId,
          verb: 'EPOCH I ABILITY',
          title: 'Frost-Hardy Stock',
          subtitle: `Granted Hardy to ${cardDef(target.defId).name} this Gen`,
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
        if (isPolarBlizzardActive(state)) throw new Error('Polar Blizzard blocks Drift commits');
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

      // Dr. Aris Solis Epoch II (Desert Ambush): first Predator to Contest gets +1 Threat!
      if (p.biologistId === 'aris' && p.epoch === 2 && def.kind === 'Predator' && !p.firstPredatorContestedThisGen) {
        p.firstPredatorContestedThisGen = true;
        creature.tempThreat += 1;
        extraNote += ' · +1T (Epoch II)';
      }

      // Desert Ostrich (Fierce): first into empty Named Slot -> +1 Forage & +1 direct Biomass!
      if (creature.defId === 'desert_ostrich' && slot.max === 1 && slotWasEmpty) {
        creature.tempForage += 1;
        awardBiomass(state, action.player, 1, 'Desert Ostrich Fierce Sprint');
        biomassDelta = { player: action.player, amount: 1, reason: 'Fierce Sprint' };
        extraNote += ' · Fierce +1F & +1 Bio!';
      }

      // Adélie Pebble Thief: steals +1 Forage from strongest rival Prey already in this Niche!
      if (creature.defId === 'adelie_thief') {
        const oppPrey = opp.board
          .filter(
            u =>
              !u.stressed &&
              !u.faceDown &&
              u.location.zone === 'niche' &&
              u.location.nicheId === niche.id &&
              cardDef(u.defId).kind === 'Prey'
          )
          .sort((a, b) => (cardDef(b.defId).forage ?? 0) + b.tempForage - ((cardDef(a.defId).forage ?? 0) + a.tempForage))[0];
        if (oppPrey) {
          oppPrey.tempForage -= 1;
          creature.tempForage += 1;
          affectedUids.push(oppPrey.uid);
          extraNote += ` · Stole +1F from ${cardDef(oppPrey.defId).name}!`;
          addLog(state, `Adélie Pebble Thief stole +1 Forage from ${cardDef(oppPrey.defId).name}!`);
        }
      }

      // Emperor Scorpion (Fierce): Stress weakest opposing Exposed Prey here with Forage <= 2
      if (creature.defId === 'emperor_scorpion') {
        const weakPrey = opp.board
          .filter(
            u =>
              !u.stressed &&
              !u.faceDown &&
              u.location.zone === 'niche' &&
              u.location.nicheId === niche.id &&
              cardDef(u.defId).kind === 'Prey' &&
              (cardDef(u.defId).forage ?? 0) + u.tempForage <= 2
          )
          .sort((a, b) => (cardDef(a.defId).forage ?? 0) - (cardDef(b.defId).forage ?? 0))[0];
        if (weakPrey) {
          const wSlot = niche.slots.find(s => s.id === (weakPrey.location as { slotId: string }).slotId);
          if (!wSlot?.protected && applyStress(state, weakPrey, 'Emperor Scorpion Sting', true)) {
            stressedUids.push(weakPrey.uid);
            affectedUids.push(weakPrey.uid);
            extraNote += ` · Stung ${cardDef(weakPrey.defId).name}!`;
          }
        }
      }

      // Orca Pod (Wave-Wash): drags 1 Sheltered rival Prey into this Niche's open floor!
      if (creature.defId === 'orca_pod') {
        const shelteredPrey = opp.board
          .filter(u => !u.isWasteland && isOrganismActive(state, u) && u.location.zone === 'home' && cardDef(u.defId).kind === 'Prey')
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

    case 'HARD_PASS': {
      if (state.phase !== 'daylight' || state.activePlayer !== action.player) throw new Error('Not your turn');
      const p = state.players[action.player];
      p.passed = true;
      const claimedInit = !state.firstPassedThisGen;
      let extraPassNote = '';
      if (claimedInit) {
        state.firstPassedThisGen = action.player;
        addLog(state, `${p.name} passed first (claims Initiative & Niche tiebreaker!).`);
        // Dr. Linnea Frost Epoch II (Winter Reserve): Hard Pass first -> recover 1 Stressed & +1 Bonus Dawn Draw!
        if (p.biologistId === 'linnea' && p.epoch === 2) {
          const st = p.board.find(u => u.stressed);
          if (st) {
            st.stressed = false;
            syncConstructedNiches(state);
          }
          p.pendingBonusDawnDraw += 1;
          extraPassNote = st
            ? ` · Winter Reserve: Cleansed ${cardDef(st.defId).name} & +1 Dawn Draw!`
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
