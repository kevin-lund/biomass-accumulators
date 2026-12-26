import { BIOLOGISTS, CARDS, NICHES, STARTER_DECKS } from './cards';
import type {
  ActionEvent,
  Aspect,
  BiologistDef,
  BoardOrganism,
  CardDefinition,
  DuskDawnFeedingEvent,
  DuskNicheReport,
  DuskNicheUnitSummary,
  DuskReport,
  DuskRevealEvent,
  GameAction,
  GameState,
  NicheDef,
  NicheEvaluation,
  NicheSlotDef,
  PlayerId,
  PlayerState,
} from './types';

export const DEFAULT_BIOMASS_GOAL = 25;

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

export function addLog(state: GameState, text: string): void {
  state.log.push({ gen: state.generation, phase: state.phase, text });
  if (state.log.length > 90) {
    state.log = state.log.slice(-90);
  }
}

function recordActionEvent(
  state: GameState,
  event: Omit<ActionEvent, 'seq' | 'gen'>
): void {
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
    successionStage: 1,
    pack2: [...deck.pack2],
    pack3: [...deck.pack3],
    drawPile: [...deck.pack1],
    hand: [],
    discardPile: [],
    decomposedPile: [],
    board: [],
    plantsPlayedThisGen: 0,
    maxPlantsThisGen: 1,
    bonusMana: emptyBonusMana(),
    passed: false,
    biologistStage1UsedThisGen: false,
    biologistStage2UsedThisGen: false,
  });

  const state: GameState = {
    version: 1,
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
    dawnConfirmed: { p1: true, p2: true },
    nicheDecks: {
      epoch1: ['sunlit_clearing', 'tidal_pool'],
      epoch2: ['frozen_pass', 'blooming_oasis'],
      epoch3: ['great_stampede', 'sunken_reef'],
    },
    activeNiches: [],
    activeWeather: [],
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

  // Dr. Mara Vance Stage I: peek upcoming Niche at Dawn
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    if (state.players[pid].biologistId === 'mara') {
      const nextNicheId = state.nicheDecks.epoch1[0];
      if (nextNicheId) {
        state.players[pid].duskPeekNote = `Next Epoch Niche: ${NICHES[nextNicheId].name} (${NICHES[nextNicheId].bountyLabel})`;
      }
    }
  }

  addLog(state, `Generation 1 — Dawn Setup (No central Niches yet). Both Biologists drew 5 Pack I cards.`);
  return state;
}

// ===== BIOMASS & SUPPLY HELPERS =====

export function getOrganismBiomass(state: GameState, unit: BoardOrganism): number {
  if (unit.stressed) return 0;
  const def = cardDef(unit.defId);
  let bio = def.biomass + unit.bonusBiomass + unit.tempBiomass;
  const owner = state.players[unit.owner];

  // Diamondback Matriarch: +2 Biomass if >= 2 Stressed Plants
  if (unit.defId === 'diamondback_matriarch') {
    const stressedPlants = owner.board.filter(u => cardDef(u.defId).kind === 'Plant' && u.stressed).length;
    if (stressedPlants >= 2) bio += 2;
  }

  // Dr. Aris Solis Stage III: Healthy Arid Creatures gain +1 Biomass per Stressed Plant
  if (owner.biologistId === 'aris' && owner.successionStage >= 3 && def.kind !== 'Plant' && def.aspects.includes('A')) {
    const stressedPlants = owner.board.filter(u => cardDef(u.defId).kind === 'Plant' && u.stressed).length;
    bio += stressedPlants;
  }

  return Math.max(0, bio);
}

export function getPlayerBiomass(state: GameState, pid: PlayerId): number {
  return state.players[pid].board.reduce((sum, u) => sum + getOrganismBiomass(state, u), 0);
}

export interface ManaSummary {
  total: number;
  byAspect: Record<Aspect, number>;
  colorless: number;
}

export function getAvailableMana(player: PlayerState): ManaSummary {
  const byAspect: Record<Aspect, number> = { V: 0, A: 0, Q: 0, F: 0, U: 0 };
  let total = 0;
  let colorless = player.bonusMana.C;
  total += player.bonusMana.C;

  for (const asp of ['V', 'A', 'Q', 'F', 'U'] as Aspect[]) {
    const b = player.bonusMana[asp];
    byAspect[asp] += b;
    total += b;
  }

  for (const u of player.board) {
    const def = cardDef(u.defId);
    if (def.kind !== 'Plant' || u.stressed || u.exerted) continue;
    const out = def.manaOutput ?? 1;
    total += out;
    if (def.aspects.length === 0) {
      colorless += out;
    } else {
      for (const a of def.aspects) byAspect[a] += out;
    }
  }

  return { total, byAspect, colorless };
}

interface ManaSource {
  kind: 'bonus' | 'plant';
  uid?: string;
  aspect?: Aspect | 'C';
  aspects: Aspect[];
  amount: number;
}

function listManaSources(player: PlayerState): ManaSource[] {
  const sources: ManaSource[] = [];
  for (const asp of ['V', 'A', 'Q', 'F', 'U'] as Aspect[]) {
    for (let i = 0; i < player.bonusMana[asp]; i++) {
      sources.push({ kind: 'bonus', aspect: asp, aspects: [asp], amount: 1 });
    }
  }
  for (let i = 0; i < player.bonusMana.C; i++) {
    sources.push({ kind: 'bonus', aspect: 'C', aspects: [], amount: 1 });
  }
  // Prefer single-aspect plants before dual-aspect plants, and 1-mana plants before 2-mana plants
  const readyPlants = player.board
    .filter(u => cardDef(u.defId).kind === 'Plant' && !u.stressed && !u.exerted)
    .sort((a, b) => {
      const da = cardDef(a.defId);
      const db = cardDef(b.defId);
      if ((da.manaOutput ?? 1) !== (db.manaOutput ?? 1)) return (da.manaOutput ?? 1) - (db.manaOutput ?? 1);
      return da.aspects.length - db.aspects.length;
    });

  for (const p of readyPlants) {
    const def = cardDef(p.defId);
    sources.push({ kind: 'plant', uid: p.uid, aspects: def.aspects, amount: def.manaOutput ?? 1 });
  }
  return sources;
}

// Backtracking check for paying exact total mana + aspect pips
function findManaPayment(
  player: PlayerState,
  totalCost: number,
  aspectPips: Aspect[],
  anyOfPip?: Aspect[]
): ManaSource[] | null {
  if (totalCost <= 0) return [];
  const sources = listManaSources(player);
  const totalAvail = sources.reduce((s, x) => s + x.amount, 0);
  if (totalAvail < totalCost) return null;

  // Expand each source into atomic 1-mana units linked to source index (for 2-mana plants, using 1 unit exerts whole plant)
  const requiredPips: Aspect[][] = [
    ...aspectPips.map(a => [a]),
    ...(anyOfPip && anyOfPip.length > 0 ? [anyOfPip] : []),
  ];

  const usedIndices = new Set<number>();
  const pipSatisfied = new Array(requiredPips.length).fill(false);

  // Match required pips first (prefer bonus mana & single-aspect plants)
  const units: { srcIdx: number; aspects: Aspect[] }[] = [];
  sources.forEach((s, idx) => {
    for (let k = 0; k < s.amount; k++) {
      units.push({ srcIdx: idx, aspects: s.aspects });
    }
  });

  const usedUnits = new Set<number>();
  function assignPip(pipIdx: number): boolean {
    if (pipIdx >= requiredPips.length) return true;
    const allowed = requiredPips[pipIdx];
    for (let u = 0; u < units.length; u++) {
      if (usedUnits.has(u)) continue;
      if (units[u].aspects.some(a => allowed.includes(a))) {
        usedUnits.add(u);
        pipSatisfied[pipIdx] = true;
        if (assignPip(pipIdx + 1)) return true;
        usedUnits.delete(u);
        pipSatisfied[pipIdx] = false;
      }
    }
    return false;
  }

  if (!assignPip(0)) return null;

  for (const u of usedUnits) usedIndices.add(units[u].srcIdx);

  let paidAmount = 0;
  for (const idx of usedIndices) paidAmount += sources[idx].amount;

  // Fill remaining generic mana
  for (let i = 0; i < sources.length && paidAmount < totalCost; i++) {
    if (usedIndices.has(i)) continue;
    usedIndices.add(i);
    paidAmount += sources[i].amount;
  }

  if (paidAmount < totalCost) return null;
  return [...usedIndices].map(i => sources[i]);
}

function spendManaPayment(player: PlayerState, payment: ManaSource[]): void {
  for (const src of payment) {
    if (src.kind === 'bonus' && src.aspect) {
      player.bonusMana[src.aspect] = Math.max(0, player.bonusMana[src.aspect] - 1);
    } else if (src.kind === 'plant' && src.uid) {
      const unit = player.board.find(u => u.uid === src.uid);
      if (unit) unit.exerted = true;
    }
  }
}

export function canPayManaForCard(
  player: PlayerState,
  def: CardDefinition,
  discount = 0
): boolean {
  const cost = Math.max(0, def.manaCost - discount);
  return findManaPayment(player, cost, def.aspectPips, def.anyOfPip) !== null;
}

// ===== FOOD POOL CHECKS =====

interface FoodSlot {
  aspects: Aspect[];
  stressed: boolean;
}

function getFoodPool(state: GameState, pid: PlayerId, tier: 'plant' | 'prey', includeStressedAridPlants = false): FoodSlot[] {
  const slots: FoodSlot[] = [];
  for (const u of state.players[pid].board) {
    const def = cardDef(u.defId);
    if (tier === 'plant' && def.kind === 'Plant') {
      if (u.stressed && !(includeStressedAridPlants && def.aspects.includes('A'))) continue;
      const cap = def.supportCapacity ?? 1;
      for (let i = 0; i < cap; i++) slots.push({ aspects: def.aspects, stressed: u.stressed });
    }
    if (tier === 'prey' && def.kind === 'Prey') {
      if (u.stressed) continue;
      const cap = def.supportCapacity ?? 1;
      for (let i = 0; i < cap; i++) slots.push({ aspects: def.aspects, stressed: false });
    }
  }
  return slots;
}

function canSatisfyCreatureFood(
  pool: FoodSlot[],
  req: CardDefinition['foodReq'],
  droughtAdapted: boolean
): FoodSlot[] | null {
  if (req.kind === 'none' || req.kind === 'invasive_opponent_prey') return pool;

  const remaining = [...pool];
  // Sort so healthy slots are consumed before stressed Arid slots, single-aspect before dual
  remaining.sort((a, b) => Number(a.stressed) - Number(b.stressed) || a.aspects.length - b.aspects.length);

  const pickOne = (allowed: Aspect[]): boolean => {
    const idx = remaining.findIndex(s => {
      if (s.stressed && !droughtAdapted) return false;
      return s.aspects.some(a => allowed.includes(a));
    });
    if (idx === -1) return false;
    remaining.splice(idx, 1);
    return true;
  };

  if (req.eachAspect && req.eachAspect.length > 0) {
    // Special rule: a single dual-aspect food source matching ALL required aspects satisfies both!
    const dualIdx = remaining.findIndex(s => {
      if (s.stressed && !droughtAdapted) return false;
      return req.eachAspect!.every(a => s.aspects.includes(a));
    });
    if (req.count === 1 && dualIdx !== -1) {
      remaining.splice(dualIdx, 1);
      return remaining;
    }
    // Otherwise satisfy each required aspect separately
    for (const a of req.eachAspect) {
      if (!pickOne([a])) return null;
    }
    const extra = Math.max(0, req.count - req.eachAspect.length);
    for (let i = 0; i < extra; i++) {
      if (!pickOne(req.aspectChoices)) return null;
    }
    return remaining;
  }

  for (let i = 0; i < req.count; i++) {
    if (!pickOne(req.aspectChoices)) return null;
  }
  return remaining;
}

export function canPlayCard(
  state: GameState,
  pid: PlayerId,
  handIndex: number,
  altExertUid?: string
): { ok: boolean; reason?: string } {
  if (state.phase !== 'daylight') return { ok: false, reason: 'Not in Daylight phase' };
  if (state.activePlayer !== pid) return { ok: false, reason: 'Not your turn' };
  const player = state.players[pid];
  const defId = player.hand[handIndex];
  if (!defId) return { ok: false, reason: 'Invalid card index' };
  const def = cardDef(defId);

  // Plant limit & prerequisites
  if (def.kind === 'Plant') {
    if (player.plantsPlayedThisGen >= player.maxPlantsThisGen) {
      return { ok: false, reason: `Already played ${player.maxPlantsThisGen} Plant(s) this Generation` };
    }
  }

  // Play prerequisite check (Pack II/III Flora & Forces)
  if (def.playPrereq.kind === 'min_healthy_plants') {
    const healthyPlants = player.board.filter(u => cardDef(u.defId).kind === 'Plant' && !u.stressed).length;
    if (healthyPlants < def.playPrereq.count) {
      return { ok: false, reason: `Requires ${def.playPrereq.count} Healthy Plants` };
    }
  } else if (def.playPrereq.kind === 'healthy_creature') {
    const prereq = def.playPrereq;
    const match = player.board.some(u => {
      if (u.stressed) return false;
      const ud = cardDef(u.defId);
      const kindOk =
        prereq.creatureKind === 'Any'
          ? ud.kind === 'Prey' || ud.kind === 'Predator'
          : ud.kind === prereq.creatureKind;
      return kindOk && ud.aspects.some(a => prereq.aspects.includes(a));
    });
    if (!match) return { ok: false, reason: def.reqLabel };
  }

  // Mandatory or optional alt exert cost check
  let discount = 0;
  if (def.altExertCost) {
    const validExertUnits = player.board.filter(u => {
      if (u.stressed || u.exerted) return false;
      const ud = cardDef(u.defId);
      return ud.kind === def.altExertCost!.creatureKind && ud.aspects.some(a => def.altExertCost!.aspects.includes(a));
    });
    if (def.altExertCost.mandatory) {
      if (validExertUnits.length === 0) return { ok: false, reason: `Requires a Ready ${def.altExertCost.creatureKind} to Exert` };
      if (altExertUid && !validExertUnits.some(u => u.uid === altExertUid)) {
        return { ok: false, reason: 'Selected Creature cannot pay Exert cost' };
      }
      discount = def.altExertCost.discount;
    } else if (altExertUid) {
      if (!validExertUnits.some(u => u.uid === altExertUid)) {
        return { ok: false, reason: 'Selected Creature cannot pay optional Exert cost' };
      }
      discount = def.altExertCost.discount;
    }
  }

  // Mana check
  if (!canPayManaForCard(player, def, discount)) {
    return { ok: false, reason: 'Not enough Plant Mana / Aspect Pips' };
  }

  // Food supply check when playing Creatures (must have enough Healthy food on board to support existing + new)
  if (def.kind === 'Prey' || def.kind === 'Predator') {
    if (def.foodReq.kind === 'invasive_opponent_prey') {
      const opp = state.players[otherPlayer(pid)];
      const oppHealthyPrey = opp.board.filter(u => cardDef(u.defId).kind === 'Prey' && !u.stressed).length;
      const myInvasiveCount = player.board.filter(u => cardDef(u.defId).foodReq.kind === 'invasive_opponent_prey').length;
      if (oppHealthyPrey <= myInvasiveCount) {
        return { ok: false, reason: 'Requires an opponent to control a Healthy Prey' };
      }
    } else if (def.foodReq.kind === 'plant') {
      let pool = getFoodPool(state, pid, 'plant', true);
      const existingPrey = player.board.filter(u => cardDef(u.defId).kind === 'Prey' && !u.stressed);
      for (const ep of existingPrey) {
        const ed = cardDef(ep.defId);
        const nextPool = canSatisfyCreatureFood(pool, ed.foodReq, ed.keywords.includes('Drought-Adapted'));
        if (nextPool) pool = nextPool;
      }
      const fits = canSatisfyCreatureFood(pool, def.foodReq, def.keywords.includes('Drought-Adapted'));
      if (!fits) return { ok: false, reason: `Needs open Healthy food (${def.reqLabel})` };
    } else if (def.foodReq.kind === 'prey') {
      let pool = getFoodPool(state, pid, 'prey', false);
      const existingPreds = player.board.filter(u => cardDef(u.defId).kind === 'Predator' && !u.stressed);
      for (const ep of existingPreds) {
        const ed = cardDef(ep.defId);
        const nextPool = canSatisfyCreatureFood(pool, ed.foodReq, false);
        if (nextPool) pool = nextPool;
      }
      const fits = canSatisfyCreatureFood(pool, def.foodReq, false);
      if (!fits) return { ok: false, reason: `Needs open Healthy Prey (${def.reqLabel})` };
    }
  }

  // Flash Heat needs a Healthy Plant to stress
  if (def.id === 'flash_heat') {
    const healthyPlants = player.board.filter(u => cardDef(u.defId).kind === 'Plant' && !u.stressed);
    if (healthyPlants.length === 0) return { ok: false, reason: 'Need a Healthy Plant to Stress' };
  }

  return { ok: true };
}

// ===== STRESS HELPER (RESPECTING HARDY & PRICKLY PEAR) =====

function applyStress(state: GameState, unit: BoardOrganism, reason: string, isDaylight = true): boolean {
  if (unit.stressed) return false;
  const def = cardDef(unit.defId);
  if (def.keywords.includes('Hardy') && !unit.hardyUsedThisGen) {
    unit.hardyUsedThisGen = true;
    addLog(state, `${def.name} shrugged off Stress with Hardy (${reason}).`);
    return false;
  }
  unit.stressed = true;
  unit.exerted = false;
  // Pull out of Niches/Drift if stressed during Daylight
  if (isDaylight && unit.location.zone !== 'home') {
    unit.location = { zone: 'home' };
    unit.faceDown = false;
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

export function canCommitToSlot(
  state: GameState,
  pid: PlayerId,
  creature: BoardOrganism,
  niche: NicheDef,
  slot: NicheSlotDef
): { ok: boolean; reason?: string; willDisplace?: BoardOrganism } {
  const def = cardDef(creature.defId);
  if (creature.stressed) return { ok: false, reason: 'Creature is Stressed' };
  if (def.kind !== 'Prey' && def.kind !== 'Predator') return { ok: false, reason: 'Only Creatures can Contest' };
  if (creature.location.zone !== 'home') return { ok: false, reason: 'Already Committed' };
  if (slot.role !== 'Any' && slot.role !== def.kind) {
    return { ok: false, reason: `Slot requires ${slot.role}` };
  }
  if (slot.requiresPreyPresent) {
    const anyPreyInNiche = [...state.players.p1.board, ...state.players.p2.board].some(
      u =>
        !u.stressed &&
        u.location.zone === 'niche' &&
        u.location.nicheId === niche.id &&
        (cardDef(u.defId).kind === 'Prey' || u.faceDown)
    );
    if (!anyPreyInNiche) return { ok: false, reason: 'Requires at least 1 Prey in Niche first' };
  }

  const occupants = getSlotOccupants(state, niche.id, slot.id);
  if (occupants.length >= slot.max) {
    if (slot.canDisplaceHigherThreat && def.kind === 'Predator' && occupants.length === 1) {
      const current = occupants[0];
      const curThreat = (cardDef(current.defId).threat ?? 0) + current.tempThreat;
      const myThreat = (def.threat ?? 0) + creature.tempThreat;
      if (myThreat > curThreat) {
        return { ok: true, willDisplace: current };
      }
      return { ok: false, reason: `Locked (Need Threat > ${curThreat} to Displace)` };
    }
    return { ok: false, reason: 'Named Slot is locked' };
  }
  return { ok: true };
}

export function evaluateNiche(state: GameState, nicheId: string, revealHidden: boolean): NicheEvaluation {
  const niche = NICHES[nicheId];
  const scores: Record<PlayerId, NicheEvaluation['p1']> = {
    p1: { forage: 0, threat: 0, unshieldedThreat: 0, effectiveForage: 0, overwhelmed: false, unitUids: [] },
    p2: { forage: 0, threat: 0, unshieldedThreat: 0, effectiveForage: 0, overwhelmed: false, unitUids: [] },
  };

  const droughtActiveBy: Record<PlayerId, boolean> = {
    p1: state.activeWeather.some(w => w.defId === 'scorching_drought' && w.owner === 'p1'),
    p2: state.activeWeather.some(w => w.defId === 'scorching_drought' && w.owner === 'p2'),
  };

  // Track immune-to-scare forage separately so unshielded threat doesn't suppress immune Prey
  const immuneForage: Record<PlayerId, number> = { p1: 0, p2: 0 };
  const vulnerableForage: Record<PlayerId, number> = { p1: 0, p2: 0 };

  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const owner = state.players[pid];
    const stressedPlants = owner.board.filter(u => cardDef(u.defId).kind === 'Plant' && u.stressed).length;

    for (const u of owner.board) {
      if (u.stressed || u.location.zone !== 'niche' || u.location.nicheId !== nicheId) continue;
      scores[pid].unitUids.push(u.uid);
      if (u.faceDown && !revealHidden) continue;

      const def = cardDef(u.defId);
      const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);

      let f = (def.forage ?? 0) + u.tempForage;
      let t = (def.threat ?? 0) + u.tempThreat;

      if (def.kind === 'Prey' && slot?.bonusForage) f += slot.bonusForage;
      if (def.kind === 'Predator' && slot?.bonusThreat) t += slot.bonusThreat;

      // Sidewinder bonus if controlling a Stressed Plant
      if (u.defId === 'sidewinder' && stressedPlants > 0) t += 1;

      // Scorching Drought bonus to Drought-Adapted
      if (droughtActiveBy[pid] && def.keywords.includes('Drought-Adapted')) {
        if (def.kind === 'Prey') f += 1;
        if (def.kind === 'Predator') t += 1;
      }

      // Mara Stage III bonus on revealed Drift or Lurk creatures
      if (revealHidden && owner.biologistId === 'mara' && owner.successionStage >= 3) {
        if (def.keywords.includes('Drift') || def.keywords.includes('Lurk')) {
          if (def.kind === 'Prey') f += 2;
          if (def.kind === 'Predator') t += 2;
        }
      }

      if (u.doubleThreatThisDusk) t *= 2;

      // Apex Overlook: Predator's Threat also counts as Forage!
      if (def.kind === 'Predator' && slot?.threatCountsAsForage) {
        immuneForage[pid] += t;
      }

      if (def.kind === 'Prey') {
        if (slot?.immuneToScare || u.defId === 'axolotl_matriarch') {
          immuneForage[pid] += Math.max(0, f);
        } else {
          vulnerableForage[pid] += Math.max(0, f);
        }
      }

      scores[pid].threat += Math.max(0, t);
    }
    scores[pid].forage = immuneForage[pid] + vulnerableForage[pid];
  }

  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const opp = otherPlayer(pid);
    const unshielded = Math.max(0, scores[opp].threat - scores[pid].threat);
    scores[pid].unshieldedThreat = unshielded;
    const effVuln = Math.max(0, vulnerableForage[pid] - unshielded);
    scores[pid].effectiveForage = immuneForage[pid] + effVuln;
    scores[pid].overwhelmed = vulnerableForage[pid] > 0 && effVuln === 0;
  }

  let winner: PlayerId | null = null;
  if (scores.p1.effectiveForage > scores.p2.effectiveForage) winner = 'p1';
  else if (scores.p2.effectiveForage > scores.p1.effectiveForage) winner = 'p2';
  else if (scores.p1.effectiveForage === 0 && scores.p2.effectiveForage === 0) {
    if (scores.p1.threat > scores.p2.threat) winner = 'p1';
    else if (scores.p2.threat > scores.p1.threat) winner = 'p2';
  } else if (scores.p1.effectiveForage === scores.p2.effectiveForage && scores.p1.effectiveForage > 0) {
    // Initiative (first to pass) breaks exact ties!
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

function beginDuskOrResolve(state: GameState): void {
  if (state.activeNiches.length === 0) {
    const emptyReport: DuskReport = {
      generation: state.generation,
      reveals: [],
      weatherEvents: [],
      niches: [],
      census: {
        p1Biomass: getPlayerBiomass(state, 'p1'),
        p2Biomass: getPlayerBiomass(state, 'p2'),
        biomassGoal: state.biomassGoal,
        winner: null,
        winReason: null,
      },
      dawnFeedingEvents: [],
    };
    runCensusAndAdvanceDawn(state, emptyReport);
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

function resolveDuskAndCensus(state: GameState): void {
  const reveals: DuskRevealEvent[] = [];
  const weatherEvents: string[] = [];
  const nicheReports: DuskNicheReport[] = [];

  // 1. Flip Lurking creatures & fire Dusk reveal triggers (also record Drift drops)
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const opp = otherPlayer(pid);
    for (const u of state.players[pid].board) {
      if (u.stressed || u.location.zone !== 'niche') continue;
      const nicheId = u.location.nicheId;
      const niche = NICHES[nicheId];
      const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);
      const slotLabel = slot?.label ?? 'Open Slot';
      const wasLurking = Boolean(u.faceDown);
      const wasDrifting = u.driftChosenNicheId === nicheId;
      let revealNote: string | undefined;

      if (wasLurking) {
        u.faceDown = false;
        addLog(state, `${cardDef(u.defId).name} (${state.players[pid].name}) revealed from Lurk in ${niche.name}!`);
      }

      // Blind Cave Fish reveal: scout (draw 1 card)
      if (wasLurking && u.defId === 'blind_cave_fish') {
        drawCards(state, state.players[pid], 1);
        revealNote = 'Scouted cavern (+1 card)';
        addLog(state, `Blind Cave Fish scouted the cavern (drew 1 card).`);
      }

      // Abyssal Anglerfish reveal: -2 Forage to strongest opposing Exposed Prey here
      if (wasLurking && u.defId === 'abyssal_anglerfish') {
        const oppPrey = state.players[opp].board
          .filter(x => !x.stressed && x.location.zone === 'niche' && x.location.nicheId === nicheId && cardDef(x.defId).kind === 'Prey')
          .sort((a, b) => (cardDef(b.defId).forage ?? 0) - (cardDef(a.defId).forage ?? 0));
        if (oppPrey[0]) {
          oppPrey[0].tempForage -= 2;
          revealNote = `Ambushed ${cardDef(oppPrey[0].defId).name} (-2 Forage)`;
          addLog(state, `Abyssal Anglerfish ambushed ${cardDef(oppPrey[0].defId).name} (-2 Forage)!`);
        }
      }

      // Giant Squid reveal: Stress opposing Exposed Predator with Threat < 6
      if (u.defId === 'giant_squid' && (wasLurking || wasDrifting)) {
        const oppPreds = state.players[opp].board.filter(
          x =>
            !x.stressed &&
            x.location.zone === 'niche' &&
            x.location.nicheId === nicheId &&
            cardDef(x.defId).kind === 'Predator' &&
            (cardDef(x.defId).threat ?? 0) + x.tempThreat < 6
        );
        if (oppPreds[0]) {
          const hit = applyStress(state, oppPreds[0], 'Giant Squid Dusk Ambush', false);
          if (hit) {
            revealNote = `Ambushed & Stressed ${cardDef(oppPreds[0].defId).name}!`;
          }
        }
      }

      if (wasLurking) {
        reveals.push({
          owner: pid,
          defId: u.defId,
          kind: 'lurk_flip',
          nicheId,
          nicheName: niche.name,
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
      }
    }
  }

  // 2. Active Sandstorm Weather: Exposed non-Arid Prey with Forage <= 3 become Stressed unless Protected
  for (const w of state.activeWeather) {
    if (w.defId === 'sandstorm') {
      for (const pid of ['p1', 'p2'] as PlayerId[]) {
        for (const u of state.players[pid].board) {
          if (u.stressed || u.location.zone !== 'niche') continue;
          const def = cardDef(u.defId);
          if (def.kind !== 'Prey' || def.aspects.includes('A')) continue;
          const slot = NICHES[u.location.nicheId].slots.find(s => s.id === (u.location as { slotId: string }).slotId);
          if (slot?.protected) continue;
          if ((def.forage ?? 0) + u.tempForage <= 3) {
            if (applyStress(state, u, 'Sandstorm', false)) {
              weatherEvents.push(`Sandstorm Stressed ${def.name} (${state.players[pid].name}) in ${NICHES[u.location.nicheId].name}.`);
            }
          }
        }
      }
    }
  }

  // 3. Evaluate every active Niche and award Bounties + Exposure Stress
  for (const nicheId of state.activeNiches) {
    const niche = NICHES[nicheId];
    const evalRes = evaluateNiche(state, nicheId, true);

    // Snapshot committed units per side before Exposure Stress & return home
    const sideUnits: Record<PlayerId, DuskNicheUnitSummary[]> = { p1: [], p2: [] };
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      for (const u of state.players[pid].board) {
        if (u.stressed || u.location.zone !== 'niche' || u.location.nicheId !== nicheId) continue;
        const def = cardDef(u.defId);
        if (def.kind !== 'Prey' && def.kind !== 'Predator') continue;
        const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);
        const f = def.kind === 'Prey' ? Math.max(0, (def.forage ?? 0) + u.tempForage + (slot?.bonusForage ?? 0)) : 0;
        const t =
          def.kind === 'Predator'
            ? Math.max(0, ((def.threat ?? 0) + u.tempThreat + (slot?.bonusThreat ?? 0)) * (u.doubleThreatThisDusk ? 2 : 1))
            : 0;
        sideUnits[pid].push({
          uid: u.uid,
          defId: u.defId,
          name: def.name,
          kind: def.kind,
          slotLabel: slot?.label ?? 'Open',
          forage: f,
          threat: t,
          stressedAfter: false,
        });
      }
    }

    let outcomeText = `${niche.name} ended uncontested.`;
    let bountySummary: string | undefined;

    if (evalRes.winner) {
      const winnerPlayer = state.players[evalRes.winner];
      const oppPid = otherPlayer(evalRes.winner);
      outcomeText = `${winnerPlayer.name} claimed ${niche.name} (${evalRes[evalRes.winner].effectiveForage} vs ${evalRes[oppPid].effectiveForage} Eff. Forage)`;
      addLog(
        state,
        `Dusk — ${niche.name} won by ${winnerPlayer.name} (Eff. Forage ${evalRes[evalRes.winner].effectiveForage} vs ${evalRes[oppPid].effectiveForage})! Bounty: ${niche.bountyLabel}`
      );
      const bountyNotes: string[] = [];
      bountyNotes.push(grantBounty(state, evalRes.winner, niche));

      // Dr. Aris Solis Stage II: draw 1 card whenever you win a Niche
      if (winnerPlayer.biologistId === 'aris' && winnerPlayer.successionStage >= 2) {
        drawCards(state, winnerPlayer, 1);
        bountyNotes.push('Dr. Solis Stage II: +1 card');
        addLog(state, `Dr. Aris Solis (Stage II) drew 1 momentum card!`);
      }

      // Axolotl Matriarch: winning a Niche with this Refreshes 2 Plants
      const hadAxolotl = winnerPlayer.board.some(
        u => !u.stressed && u.defId === 'axolotl_matriarch' && u.location.zone === 'niche' && u.location.nicheId === nicheId
      );
      if (hadAxolotl) {
        let refreshed = 0;
        for (const p of winnerPlayer.board) {
          if (cardDef(p.defId).kind === 'Plant' && !p.stressed && p.exerted && refreshed < 2) {
            p.exerted = false;
            refreshed += 1;
          }
        }
        if (refreshed > 0) {
          bountyNotes.push(`Axolotl refreshed ${refreshed} Plant(s)`);
          addLog(state, `Axolotl Matriarch refreshed ${refreshed} Plant(s)!`);
        }
      }
      bountySummary = bountyNotes.filter(Boolean).join(' · ');
    } else {
      addLog(state, `Dusk — ${niche.name} ended uncontested.`);
    }

    // Scare-Overwhelm & Hazard Stress
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      const hasJellyShield = state.players[pid].board.some(
        u => !u.stressed && u.defId === 'bioluminescent_jelly' && u.location.zone === 'niche' && u.location.nicheId === nicheId
      );

      for (const u of state.players[pid].board) {
        if (u.stressed || u.location.zone !== 'niche' || u.location.nicheId !== nicheId) continue;
        const def = cardDef(u.defId);
        const slot = niche.slots.find(s => s.id === (u.location as { slotId: string }).slotId);
        if (slot?.protected) continue;

        if (
          evalRes[pid].overwhelmed &&
          def.kind === 'Prey' &&
          !slot?.immuneToScare &&
          u.defId !== 'axolotl_matriarch' &&
          !(hasJellyShield && u.defId !== 'bioluminescent_jelly')
        ) {
          if (applyStress(state, u, `Scare-Overwhelmed in ${niche.name}`, false)) {
            const summary = sideUnits[pid].find(s => s.uid === u.uid);
            if (summary) {
              summary.stressedAfter = true;
              summary.stressReason = 'Scare-Overwhelmed';
            }
          }
        } else if (
          slot?.hazardLosersStress &&
          evalRes.winner &&
          evalRes.winner !== pid &&
          u.defId !== 'dromedary_camel'
        ) {
          if (applyStress(state, u, `Frozen Pass Hazard`, false)) {
            const summary = sideUnits[pid].find(s => s.uid === u.uid);
            if (summary) {
              summary.stressedAfter = true;
              summary.stressReason = 'Hazard';
            }
          }
        }
      }
    }

    nicheReports.push({
      nicheId,
      nicheName: niche.name,
      bountyLabel: niche.bountyLabel,
      winner: evalRes.winner,
      outcomeText,
      bountySummary,
      p1: {
        forage: evalRes.p1.forage,
        threat: evalRes.p1.threat,
        unshieldedThreat: evalRes.p1.unshieldedThreat,
        effectiveForage: evalRes.p1.effectiveForage,
        overwhelmed: evalRes.p1.overwhelmed,
        units: sideUnits.p1,
      },
      p2: {
        forage: evalRes.p2.forage,
        threat: evalRes.p2.threat,
        unshieldedThreat: evalRes.p2.unshieldedThreat,
        effectiveForage: evalRes.p2.effectiveForage,
        overwhelmed: evalRes.p2.overwhelmed,
        units: sideUnits.p2,
      },
    });
  }

  // Return all Creatures Home
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    for (const u of state.players[pid].board) {
      u.location = { zone: 'home' };
      u.faceDown = false;
      u.driftChosenNicheId = null;
    }
  }

  const report: DuskReport = {
    generation: state.generation,
    reveals,
    weatherEvents,
    niches: nicheReports,
    census: {
      p1Biomass: getPlayerBiomass(state, 'p1'),
      p2Biomass: getPlayerBiomass(state, 'p2'),
      biomassGoal: state.biomassGoal,
      winner: null,
      winReason: null,
    },
    dawnFeedingEvents: [],
  };

  runCensusAndAdvanceDawn(state, report);
}

function grantBounty(state: GameState, winner: PlayerId, niche: NicheDef): string {
  const player = state.players[winner];
  switch (niche.bountyKey) {
    case 'extra_plant_and_draw': {
      const plantIdx = player.hand.findIndex(id => {
        const d = cardDef(id);
        if (d.kind !== 'Plant') return false;
        if (d.playPrereq.kind === 'min_healthy_plants') {
          return player.board.filter(u => cardDef(u.defId).kind === 'Plant' && !u.stressed).length >= d.playPrereq.count;
        }
        return d.playPrereq.kind === 'none';
      });
      let note = '';
      if (plantIdx !== -1) {
        const [defId] = player.hand.splice(plantIdx, 1);
        player.board.push(makeBoardUnit(state, winner, defId));
        note = `Cultivated ${cardDef(defId).name} + Drew 1`;
        addLog(state, `${player.name} immediately cultivated ${cardDef(defId).name} from the Clearing Bounty!`);
      } else {
        player.board.push(makeBoardUnit(state, winner, 'barren_soil'));
        note = `Gained Barren Soil + Drew 1`;
        addLog(state, `${player.name} gained a Barren Soil token from the Clearing Bounty.`);
      }
      drawCards(state, player, 1);
      return note;
    }
    case 'cleanse_2_refresh_1': {
      let cleansed = 0;
      for (const u of player.board) {
        if (u.stressed && cleansed < 2) {
          u.stressed = false;
          cleansed += 1;
        }
      }
      const exPlant = player.board.find(u => cardDef(u.defId).kind === 'Plant' && !u.stressed && u.exerted);
      if (exPlant) exPlant.exerted = false;
      addLog(state, `${player.name} cleansed ${cleansed} Organism(s) from The Tidal Pool.`);
      return `Cleansed ${cleansed} Organism(s)${exPlant ? ' + Refreshed 1 Plant' : ''}`;
    }
    case 'claim_alpine_refuge': {
      player.board.push(makeBoardUnit(state, winner, 'alpine_refuge'));
      return 'Claimed Alpine Refuge (3 Biomass Plant)';
    }
    case 'evolve_3_and_draw': {
      const target = player.board
        .filter(u => !u.stressed && cardDef(u.defId).kind !== 'Plant')
        .sort((a, b) => getOrganismBiomass(state, b) - getOrganismBiomass(state, a))[0];
      let note = '';
      if (target) {
        target.bonusBiomass += 3;
        note = `${cardDef(target.defId).name} gained +3 Biomass + Drew 1`;
        addLog(state, `${cardDef(target.defId).name} gained +3 permanent Biomass!`);
      } else {
        player.board.push(makeBoardUnit(state, winner, 'alpine_refuge'));
        note = 'Gained Alpine Refuge + Drew 1';
      }
      drawCards(state, player, 1);
      return note;
    }
    case 'recruit_megafauna_6': {
      player.board.push(makeBoardUnit(state, winner, 'migrating_megafauna'));
      return 'Recruited Migrating Megafauna (6 Biomass)';
    }
    case 'recruit_leviathan_7': {
      player.board.push(makeBoardUnit(state, winner, 'ancient_leviathan'));
      return 'Recruited Ancient Leviathan (7 Biomass)';
    }
  }
}

function runCensusAndAdvanceDawn(state: GameState, report?: DuskReport): void {
  const b1 = getPlayerBiomass(state, 'p1');
  const b2 = getPlayerBiomass(state, 'p2');
  addLog(state, `Census (Gen ${state.generation}): ${state.players.p1.name} ${b1} Biomass vs. ${state.players.p2.name} ${b2} Biomass (Goal: ${state.biomassGoal}).`);

  const duskReport: DuskReport = report ?? {
    generation: state.generation,
    reveals: [],
    weatherEvents: [],
    niches: [],
    census: {
      p1Biomass: b1,
      p2Biomass: b2,
      biomassGoal: state.biomassGoal,
      winner: null,
      winReason: null,
    },
    dawnFeedingEvents: [],
  };
  duskReport.census.p1Biomass = b1;
  duskReport.census.p2Biomass = b2;
  duskReport.census.biomassGoal = state.biomassGoal;

  const p1Wins = b1 >= state.biomassGoal;
  const p2Wins = b2 >= state.biomassGoal;
  if (p1Wins || p2Wins) {
    if (p1Wins && (!p2Wins || b1 > b2)) {
      state.winner = 'p1';
      state.winReason = `${state.players.p1.name} reached ${b1} Healthy Biomass at Census!`;
      state.phase = 'game_over';
      duskReport.census.winner = 'p1';
      duskReport.census.winReason = state.winReason;
      state.lastDuskReport = duskReport;
      addLog(state, `🏆 ${state.winReason}`);
      return;
    }
    if (p2Wins && (!p1Wins || b2 > b1)) {
      state.winner = 'p2';
      state.winReason = `${state.players.p2.name} reached ${b2} Healthy Biomass at Census!`;
      state.phase = 'game_over';
      duskReport.census.winner = 'p2';
      duskReport.census.winReason = state.winReason;
      state.lastDuskReport = duskReport;
      addLog(state, `🏆 ${state.winReason}`);
      return;
    }
    duskReport.census.tiedSuddenDeath = true;
    addLog(state, `Tied at ${b1} Biomass — Sudden Death Generation begins!`);
  }

  // Discard non-Retain cards & reset temporary end-of-gen buffs
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    const retained: string[] = [];
    for (const cid of p.hand) {
      if (cardDef(cid).keywords.includes('Retain')) retained.push(cid);
      else p.discardPile.push(cid);
    }
    p.hand = retained;
    p.bonusMana = emptyBonusMana();
    p.passed = false;
    p.plantsPlayedThisGen = 0;
    p.maxPlantsThisGen = 1;
    p.biologistStage1UsedThisGen = false;
    p.biologistStage2UsedThisGen = false;
    for (const u of p.board) {
      u.tempBiomass = 0;
      u.tempForage = 0;
      u.tempThreat = 0;
      u.doubleThreatThisDusk = false;
      u.hardyUsedThisGen = false;
    }
  }

  state.activeWeather = [];
  if (state.firstPassedThisGen) {
    state.initiative = state.firstPassedThisGen;
  }
  state.firstPassedThisGen = null;

  // Advance Generation -> Run Stateless Top-Down Feeding!
  state.generation += 1;
  const feedingEvents = runDawnTopDownFeeding(state);
  duskReport.dawnFeedingEvents = feedingEvents;
  state.lastDuskReport = duskReport;

  // Deal central Niches for the new Generation (Gen 2–5 Value, Gen 6+ Biomass)
  dealNichesForGeneration(state);

  // Check if either player can still Advance Succession
  const p1CanSucc = state.players.p1.successionStage < 3;
  const p2CanSucc = state.players.p2.successionStage < 3;
  state.dawnConfirmed = { p1: !p1CanSucc, p2: !p2CanSucc };

  if (state.dawnConfirmed.p1 && state.dawnConfirmed.p2) {
    finishDawnAndStartDaylight(state);
  } else {
    state.phase = 'dawn_choice';
    state.activePlayer = !state.dawnConfirmed.p1 ? 'p1' : 'p2';
  }
}

export function runDawnTopDownFeeding(state: GameState): DuskDawnFeedingEvent[] {
  const events: DuskDawnFeedingEvent[] = [];

  // Snapshot healthy Prey for Invasive opponent feeding before Prey change state
  const healthyPreySnapshot: Record<PlayerId, number> = {
    p1: state.players.p1.board.filter(u => cardDef(u.defId).kind === 'Prey' && !u.stressed).length,
    p2: state.players.p2.board.filter(u => cardDef(u.defId).kind === 'Prey' && !u.stressed).length,
  };

  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    const opp = otherPlayer(pid);

    // 1. Predators feed on currently Healthy Prey
    let preyPool = getFoodPool(state, pid, 'prey', false);
    const predators = p.board
      .filter(u => cardDef(u.defId).kind === 'Predator')
      .sort((a, b) => cardDef(b.defId).biomass - cardDef(a.defId).biomass);
    for (const pred of predators) {
      const def = cardDef(pred.defId);
      const next = canSatisfyCreatureFood(preyPool, def.foodReq, false);
      if (next) {
        preyPool = next;
        if (pred.stressed) {
          const txt = `${def.name} (${p.name}) fed and recovered`;
          addLog(state, `Dawn: ${def.name} fed and recovered.`);
          events.push({ owner: pid, defId: pred.defId, name: def.name, kind: 'recovered', text: txt });
        }
        pred.stressed = false;
      } else {
        pred.stressed = true;
        const txt = `${def.name} (${p.name}) starved — Stressed`;
        addLog(state, `Dawn: ${def.name} (${p.name}) starved — Stressed for Gen ${state.generation}!`);
        events.push({ owner: pid, defId: pred.defId, name: def.name, kind: 'starved', text: txt });
      }
    }

    // 2. Prey feed on currently Healthy Plants (or Stressed Arid Plants if Drought-Adapted; or Opponent Prey if Invasive)
    let plantPool = getFoodPool(state, pid, 'plant', true);
    let invasiveSlotsLeft = healthyPreySnapshot[opp];
    const preys = p.board
      .filter(u => cardDef(u.defId).kind === 'Prey')
      .sort((a, b) => cardDef(b.defId).biomass - cardDef(a.defId).biomass);
    for (const prey of preys) {
      const def = cardDef(prey.defId);
      if (def.foodReq.kind === 'invasive_opponent_prey') {
        if (invasiveSlotsLeft > 0) {
          invasiveSlotsLeft -= 1;
          if (prey.stressed) {
            const txt = `${def.name} (${p.name}) leeched off rival Prey and recovered`;
            addLog(state, `Dawn: ${def.name} leeched off rival Prey and recovered.`);
            events.push({ owner: pid, defId: prey.defId, name: def.name, kind: 'recovered', text: txt });
          }
          prey.stressed = false;
        } else {
          prey.stressed = true;
          const txt = `${def.name} (${p.name}) had no Healthy rival Prey — Stressed`;
          addLog(state, `Dawn: ${def.name} (${p.name}) had no Healthy rival Prey — Stressed!`);
          events.push({ owner: pid, defId: prey.defId, name: def.name, kind: 'starved', text: txt });
        }
        continue;
      }
      const next = canSatisfyCreatureFood(plantPool, def.foodReq, def.keywords.includes('Drought-Adapted'));
      if (next) {
        plantPool = next;
        if (prey.stressed) {
          const txt = `${def.name} (${p.name}) fed and recovered`;
          addLog(state, `Dawn: ${def.name} fed and recovered.`);
          events.push({ owner: pid, defId: prey.defId, name: def.name, kind: 'recovered', text: txt });
        }
        prey.stressed = false;
      } else {
        prey.stressed = true;
        const txt = `${def.name} (${p.name}) starved — Stressed`;
        addLog(state, `Dawn: ${def.name} (${p.name}) starved — Stressed for Gen ${state.generation}!`);
        events.push({ owner: pid, defId: prey.defId, name: def.name, kind: 'starved', text: txt });
      }
    }

    // 3. Plants Regrow / Bloom
    for (const plant of p.board.filter(u => cardDef(u.defId).kind === 'Plant')) {
      if (plant.stressed) {
        plant.stressed = false;
        const def = cardDef(plant.defId);
        events.push({
          owner: pid,
          defId: plant.defId,
          name: def.name,
          kind: 'recovered',
          text: `${def.name} (${p.name}) regrew at Dawn`,
        });
      }
    }

    // 4. Refresh Exerted on all Healthy organisms
    for (const u of p.board) {
      if (!u.stressed) u.exerted = false;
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

  if (state.generation <= 3) {
    state.activeNiches = pickTwo(state.nicheDecks.epoch1, ['sunlit_clearing', 'tidal_pool']);
  } else if (state.generation <= 5) {
    state.activeNiches = pickTwo(state.nicheDecks.epoch2, ['frozen_pass', 'blooming_oasis']);
  } else {
    state.activeNiches = pickTwo(state.nicheDecks.epoch3, ['great_stampede', 'sunken_reef']);
  }

  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    if (state.players[pid].biologistId === 'mara') {
      const nextGen = state.generation + 1;
      const nextEpoch = nextGen <= 3 ? state.nicheDecks.epoch1 : nextGen <= 5 ? state.nicheDecks.epoch2 : state.nicheDecks.epoch3;
      const preview = nextEpoch[0];
      if (preview) {
        state.players[pid].duskPeekNote = `Upcoming Epoch: ${NICHES[preview].name} — ${NICHES[preview].bountyLabel}`;
      }
    }
  }
}

function finishDawnAndStartDaylight(state: GameState): void {
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    const needed = Math.max(0, 5 - p.hand.length);
    drawCards(state, p, needed);
  }
  state.phase = 'daylight';
  state.activePlayer = state.initiative;
  const nicheNames = state.activeNiches.map(id => NICHES[id].name).join(' & ');
  addLog(state, `Generation ${state.generation} Daylight begins! ${nicheNames ? `Active Niches: ${nicheNames}.` : ''}`);
}

function makeBoardUnit(state: GameState, owner: PlayerId, defId: string): BoardOrganism {
  return {
    uid: makeUid(defId, state),
    defId,
    owner,
    stressed: false,
    exerted: false,
    hardyUsedThisGen: false,
    bonusBiomass: 0,
    tempBiomass: 0,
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
    case 'DAWN_ADVANCE': {
      if (state.phase !== 'dawn_choice') return state;
      const p = state.players[action.player];
      if (state.dawnConfirmed[action.player]) return state;

      let title = `Held at Stage ${p.successionStage}`;
      let subtitle = `Kept Pack ${p.successionStage === 1 ? 'I' : 'II'} tight`;
      if (action.advanceSuccession && p.successionStage < 3) {
        if (p.successionStage === 1) {
          p.successionStage = 2;
          p.drawPile.push(...p.pack2);
          p.pack2 = [];
          shuffleInPlace(p.drawPile, state);
          title = 'Evolved to Pack II';
          subtitle = `Unlocked ${BIOLOGISTS[p.biologistId].name} Stage II`;
          addLog(state, `${p.name} advanced to Succession Pack II (Unlocked ${BIOLOGISTS[p.biologistId].name} Stage II)!`);
        } else if (p.successionStage === 2) {
          p.successionStage = 3;
          p.drawPile.push(...p.pack3);
          p.pack3 = [];
          shuffleInPlace(p.drawPile, state);
          title = 'Evolved to Pack III';
          subtitle = `Unlocked ${BIOLOGISTS[p.biologistId].name} Stage III`;
          addLog(state, `${p.name} advanced to Succession Pack III (Unlocked ${BIOLOGISTS[p.biologistId].name} Stage III)!`);
        }
      } else {
        addLog(state, `${p.name} held at Succession Stage ${p.successionStage}.`);
      }

      recordActionEvent(state, {
        player: action.player,
        kind: 'dawn_advance',
        verb: action.advanceSuccession ? 'SUCCESSION EVOLVED' : 'HELD SUCCESSION',
        title,
        subtitle,
      });

      state.dawnConfirmed[action.player] = true;
      if (state.dawnConfirmed.p1 && state.dawnConfirmed.p2) {
        finishDawnAndStartDaylight(state);
      } else {
        state.activePlayer = otherPlayer(action.player);
      }
      return state;
    }

    case 'PLAY_PLANT': {
      const check = canPlayCard(state, action.player, action.handIndex);
      if (!check.ok) throw new Error(check.reason);
      const p = state.players[action.player];
      const [defId] = p.hand.splice(action.handIndex, 1);
      const def = cardDef(defId);
      const unit = makeBoardUnit(state, action.player, defId);
      p.board.push(unit);
      p.plantsPlayedThisGen += 1;
      addLog(state, `${p.name} cultivated ${def.name}.`);
      recordActionEvent(state, {
        player: action.player,
        kind: 'play_plant',
        defId,
        verb: def.tier === 3 ? 'CULTIVATED MEGAFLORA' : 'CULTIVATED FLORA',
        title: def.name,
        subtitle: `+${def.manaOutput ?? 1} Mana · Feeds ${def.supportCapacity ?? 1}${def.biomass ? ` · ${def.biomass} Bio` : ''}`,
        affectedUids: [unit.uid],
      });
      advanceTurn(state);
      return state;
    }

    case 'PLAY_BARREN_SOIL': {
      if (state.phase !== 'daylight' || state.activePlayer !== action.player) throw new Error('Not your turn');
      const p = state.players[action.player];
      if (p.plantsPlayedThisGen >= p.maxPlantsThisGen) throw new Error('Already played a Plant this Generation');
      const unit = makeBoardUnit(state, action.player, 'barren_soil');
      p.board.push(unit);
      p.plantsPlayedThisGen += 1;
      addLog(state, `${p.name} cultivated Barren Soil (+1 colorless Mana, 0 Food).`);
      recordActionEvent(state, {
        player: action.player,
        kind: 'play_barren_soil',
        defId: 'barren_soil',
        verb: 'CULTIVATED FALLBACK',
        title: 'Barren Soil',
        subtitle: '+1 Colorless Mana · 0 Food Supply',
        affectedUids: [unit.uid],
      });
      advanceTurn(state);
      return state;
    }

    case 'PLAY_CREATURE': {
      const check = canPlayCard(state, action.player, action.handIndex);
      if (!check.ok) throw new Error(check.reason);
      const p = state.players[action.player];
      const [defId] = p.hand.splice(action.handIndex, 1);
      const def = cardDef(defId);
      const payment = findManaPayment(p, def.manaCost, def.aspectPips, def.anyOfPip);
      if (!payment) throw new Error('Insufficient mana');
      spendManaPayment(p, payment);
      const unit = makeBoardUnit(state, action.player, defId);
      p.board.push(unit);
      addLog(state, `${p.name} played ${def.name} (${def.biomass} Biomass).`);
      recordActionEvent(state, {
        player: action.player,
        kind: 'play_creature',
        defId,
        verb: def.kind === 'Predator' ? 'SUMMONED PREDATOR' : 'PLAYED PREY',
        title: def.name,
        subtitle: `${def.biomass} Bio · ${def.kind === 'Prey' ? `Forage ${def.forage ?? 0}` : `Threat ${def.threat ?? 0}`}`,
        affectedUids: [unit.uid],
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

      // Pay alt exert cost if applicable
      let discount = 0;
      let exertedAlly: BoardOrganism | undefined;
      if (def.altExertCost) {
        if (def.altExertCost.mandatory || action.altExertUid) {
          exertedAlly = action.altExertUid
            ? p.board.find(u => u.uid === action.altExertUid && !u.stressed && !u.exerted)
            : p.board.find(
                u =>
                  !u.stressed &&
                  !u.exerted &&
                  cardDef(u.defId).kind === def.altExertCost!.creatureKind &&
                  cardDef(u.defId).aspects.some(a => def.altExertCost!.aspects.includes(a))
              );
          if (exertedAlly) {
            exertedAlly.exerted = true;
            discount = def.altExertCost.discount;
          }
        }
      }

      const payment = findManaPayment(p, Math.max(0, def.manaCost - discount), def.aspectPips, def.anyOfPip);
      if (!payment) throw new Error('Insufficient mana');
      spendManaPayment(p, payment);

      const affectedUids: string[] = [];
      const stressedUids: string[] = [];
      let subtitle = def.rulesText;

      // Resolve Force Effects
      switch (def.id) {
        case 'flash_heat': {
          const targetPlant =
            p.board.find(u => u.uid === action.targetUid && cardDef(u.defId).kind === 'Plant' && !u.stressed) ??
            p.board.find(u => cardDef(u.defId).kind === 'Plant' && !u.stressed);
          if (targetPlant) {
            affectedUids.push(targetPlant.uid);
            if (applyStress(state, targetPlant, 'Flash Heat', true)) stressedUids.push(targetPlant.uid);
          }
          p.bonusMana.A += 2;
          drawCards(state, p, 1);
          subtitle = '+2 Arid Mana & drew 1 card';
          addLog(state, `${p.name} cast Flash Heat (+2 Arid Mana, drew 1 card)!`);
          break;
        }
        case 'scorching_drought': {
          const oppPlant =
            opp.board.find(u => u.uid === action.targetUid && cardDef(u.defId).kind === 'Plant' && !u.stressed) ??
            opp.board.find(u => cardDef(u.defId).kind === 'Plant' && !u.stressed);
          if (oppPlant) {
            affectedUids.push(oppPlant.uid);
            if (applyStress(state, oppPlant, 'Scorching Drought', true)) stressedUids.push(oppPlant.uid);
          }
          const ownPlant = p.board.find(u => u.uid === action.secondTargetUid && cardDef(u.defId).kind === 'Plant' && !u.stressed);
          if (ownPlant) {
            affectedUids.push(ownPlant.uid);
            if (applyStress(state, ownPlant, 'Scorching Drought', true)) stressedUids.push(ownPlant.uid);
          }
          state.activeWeather.push({ defId: def.id, owner: action.player, name: def.name });
          subtitle = oppPlant ? `Stressed ${cardDef(oppPlant.defId).name} & Weather active` : 'Weather active';
          addLog(state, `${p.name} unleashed Scorching Drought (Weather)!`);
          break;
        }
        case 'sandstorm': {
          state.activeWeather.push({ defId: def.id, owner: action.player, name: def.name });
          subtitle = 'Weather: weak non-Arid Prey Stress at Dusk';
          addLog(state, `${p.name} summoned Sandstorm (Weather — weak non-Arid Prey will Stress at Dusk)!`);
          break;
        }
        case 'sunbaked_frenzy': {
          if (exertedAlly) {
            exertedAlly.doubleThreatThisDusk = true;
            affectedUids.push(exertedAlly.uid);
          }
          for (const u of p.board) {
            if (!u.stressed && cardDef(u.defId).kind !== 'Plant' && cardDef(u.defId).aspects.includes('A')) {
              u.tempBiomass += 1;
              affectedUids.push(u.uid);
            }
          }
          subtitle = '+1 Biomass to Arid Creatures & 2× Predator Threat';
          addLog(state, `${p.name} triggered Sunbaked Frenzy (+1 Biomass to Arid Creatures & 2× Predator Threat)!`);
          break;
        }
        case 'sonar_pulse': {
          drawCards(state, p, 1);
          const lurkingOpp = opp.board.find(u => u.faceDown);
          if (lurkingOpp) {
            p.duskPeekNote = `Sonar revealed: ${cardDef(lurkingOpp.defId).name} lurking!`;
          }
          subtitle = 'Drew 1 card & scouted Lurking shadows';
          addLog(state, `${p.name} cast Sonar Pulse (drew 1 card & scouted).`);
          break;
        }
        case 'riptide_shift': {
          const target =
            [...p.board, ...opp.board].find(u => u.uid === action.targetUid && u.location.zone === 'niche') ??
            opp.board.find(u => u.location.zone === 'niche');
          if (target && target.location.zone === 'niche') {
            affectedUids.push(target.uid);
            const niche = NICHES[target.location.nicheId];
            const slot = niche.slots.find(s => s.id === (target.location as { slotId: string }).slotId);
            if (slot?.immuneToEvents) {
              subtitle = `Blocked — ${cardDef(target.defId).name} is protected`;
              addLog(state, `Riptide Shift fizzled — ${cardDef(target.defId).name} is protected on ${slot.label}!`);
            } else if (target.owner === action.player) {
              target.location = { zone: 'home' };
              target.faceDown = false;
              subtitle = `Retreated ${cardDef(target.defId).name} safely Home`;
              addLog(state, `${p.name} used Riptide Shift to retreat ${cardDef(target.defId).name} safely Home!`);
            } else {
              const openSlot = niche.slots.find(s => s.max > 1) ?? niche.slots[niche.slots.length - 1];
              target.location = { zone: 'niche', nicheId: niche.id, slotId: openSlot.id };
              subtitle = `Displaced ${cardDef(target.defId).name} to ${openSlot.label}`;
              addLog(state, `${p.name} cast Riptide Shift — displaced ${cardDef(target.defId).name} into ${openSlot.label}!`);
            }
          }
          break;
        }
        case 'crushing_depth': {
          const target =
            opp.board.find(u => u.uid === action.targetUid && !u.stressed && u.location.zone === 'home') ??
            opp.board.find(u => !u.stressed && u.location.zone === 'home');
          if (target) {
            affectedUids.push(target.uid);
            const hit = applyStress(state, target, 'Crushing Depth', true);
            if (hit) stressedUids.push(target.uid);
            subtitle = hit
              ? `Stressed Sheltered ${cardDef(target.defId).name}!`
              : `${cardDef(target.defId).name} shrugged off with Hardy`;
          }
          break;
        }
        case 'abyssal_surge': {
          let refreshed = 0;
          for (const pl of p.board) {
            if (cardDef(pl.defId).kind === 'Plant' && !pl.stressed && pl.exerted && refreshed < 3) {
              pl.exerted = false;
              refreshed += 1;
              affectedUids.push(pl.uid);
            }
          }
          for (const u of p.board) {
            if (!u.stressed && (u.location.zone === 'drift' || u.faceDown)) {
              const ud = cardDef(u.defId);
              if (ud.kind === 'Prey') u.tempForage += 2;
              if (ud.kind === 'Predator') u.tempThreat += 2;
              affectedUids.push(u.uid);
            }
          }
          subtitle = `Refreshed ${refreshed} Plants & boosted Drift/Lurk +2`;
          addLog(state, `${p.name} cast Abyssal Surge (Refreshed ${refreshed} Plants & boosted Drift/Lurk +2)!`);
          break;
        }
      }

      if (def.keywords.includes('Decompose')) {
        p.decomposedPile.push(defId);
      } else {
        p.discardPile.push(defId);
      }

      recordActionEvent(state, {
        player: action.player,
        kind: 'cast_force',
        defId,
        verb: def.kind === 'Weather' ? 'UNLEASHED WEATHER' : 'CAST FORCE',
        title: def.name,
        subtitle,
        affectedUids,
        stressedUids,
      });

      advanceTurn(state);
      return state;
    }

    case 'ACTIVATE_ABILITY': {
      if (state.phase !== 'daylight' || state.activePlayer !== action.player) throw new Error('Not your turn');
      const p = state.players[action.player];
      const opp = state.players[otherPlayer(action.player)];
      const src = p.board.find(u => u.uid === action.sourceUid);
      if (!src || src.stressed || src.exerted) throw new Error('Creature cannot activate ability');
      const def = cardDef(src.defId);
      if (!def.canExertAbility) throw new Error('No exert ability');

      src.exerted = true;
      const affectedUids = [src.uid];
      const stressedUids: string[] = [];
      let subtitle = def.exertAbilityLabel || 'Activated ability';

      if (src.defId === 'diamondback_matriarch') {
        const target =
          opp.board.find(u => u.uid === action.targetUid && !u.stressed && u.location.zone !== 'home') ??
          opp.board.find(u => !u.stressed && u.location.zone !== 'home');
        if (target) {
          affectedUids.push(target.uid);
          const hit = applyStress(state, target, 'Diamondback Venom Strike', true);
          if (hit) stressedUids.push(target.uid);
          subtitle = hit
            ? `Venom Strike Stressed ${cardDef(target.defId).name}!`
            : `${cardDef(target.defId).name} resisted Venom with Hardy`;
        } else {
          addLog(state, `${p.name} exerted Diamondback Matriarch (no Exposed target).`);
        }
      }

      recordActionEvent(state, {
        player: action.player,
        kind: 'ability',
        defId: src.defId,
        verb: 'CREATURE ABILITY',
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
      const p = state.players[action.player];
      if (p.biologistId === 'aris') {
        if (p.biologistStage1UsedThisGen) throw new Error('Already used Dr. Solis Stage I this Gen');
        const targetPlant =
          p.board.find(u => u.uid === action.targetUid && cardDef(u.defId).kind === 'Plant' && !u.stressed) ??
          p.board.find(u => cardDef(u.defId).kind === 'Plant' && !u.stressed);
        if (!targetPlant) throw new Error('No Healthy Plant to Stress');
        p.biologistStage1UsedThisGen = true;
        const hit = applyStress(state, targetPlant, 'Dr. Solis Burn-Botany', true);
        p.bonusMana.A += 1;
        addLog(state, `Dr. Aris Solis burned ${cardDef(targetPlant.defId).name} for +1 Arid Mana!`);
        recordActionEvent(state, {
          player: action.player,
          kind: 'biologist',
          verb: 'BIOLOGIST ABILITY',
          title: 'Dr. Aris Solis · Burn-Botany',
          subtitle: `Stressed ${cardDef(targetPlant.defId).name} for +1 Arid Mana`,
          affectedUids: [targetPlant.uid],
          stressedUids: hit ? [targetPlant.uid] : [],
        });
        advanceTurn(state);
        return state;
      }

      if (p.biologistId === 'mara') {
        if (p.successionStage < 2) throw new Error('Unlock Pack II for Stage II ability');
        if (p.biologistStage2UsedThisGen) throw new Error('Already used Dr. Vance Stage II this Gen');
        const target = p.board.find(u => u.uid === action.targetUid && !u.stressed && (u.location.zone === 'drift' || u.faceDown));
        if (!target) throw new Error('Select a Drifting or Lurking Creature');
        const wasHidden = Boolean(target.faceDown);
        p.biologistStage2UsedThisGen = true;
        let subtitle = 'Repositioned organism';
        if (!action.moveToNicheId) {
          target.location = { zone: 'home' };
          target.faceDown = false;
          subtitle = `Recalled ${cardDef(target.defId).name} safely Home`;
          addLog(state, `Dr. Mara Vance pulled ${cardDef(target.defId).name} safely back to Sheltered.`);
        } else if (action.moveToNicheId === 'drift') {
          target.location = { zone: 'drift' };
          target.faceDown = false;
          subtitle = `Shifted ${cardDef(target.defId).name} into Currents (Drift)`;
          addLog(state, `Dr. Mara Vance shifted ${cardDef(target.defId).name} into Currents (Drift).`);
        } else if (action.moveToSlotId) {
          target.location = { zone: 'niche', nicheId: action.moveToNicheId, slotId: action.moveToSlotId };
          subtitle = `Repositioned shadow into ${NICHES[action.moveToNicheId].name}`;
          addLog(state, `Dr. Mara Vance repositioned a shadow into ${NICHES[action.moveToNicheId].name}.`);
        }
        recordActionEvent(state, {
          player: action.player,
          kind: 'biologist',
          isHiddenLurk: wasHidden && Boolean(target.faceDown),
          verb: 'BIOLOGIST ABILITY',
          title: 'Dr. Mara Vance · Abyssal Shift',
          subtitle,
          affectedUids: [target.uid],
        });
        advanceTurn(state);
        return state;
      }
      return state;
    }

    case 'CONTEST_NICHE': {
      if (state.phase !== 'daylight' || state.activePlayer !== action.player) throw new Error('Not your turn');
      if (state.activeNiches.length === 0) throw new Error('No active Niches this Generation');
      const p = state.players[action.player];
      const opp = state.players[otherPlayer(action.player)];
      const creature = p.board.find(u => u.uid === action.creatureUid);
      if (!creature || creature.stressed || creature.location.zone !== 'home') {
        throw new Error('Creature cannot contest');
      }
      const def = cardDef(creature.defId);

      // Drift into Currents (no niche selected yet!)
      if (action.useDrift && def.keywords.includes('Drift')) {
        creature.location = { zone: 'drift' };
        creature.faceDown = false;
        addLog(state, `${p.name} sent ${def.name} into the Currents (Drift — lands at Dusk)!`);
        recordActionEvent(state, {
          player: action.player,
          kind: 'drift',
          defId: creature.defId,
          verb: 'SENT TO CURRENTS',
          title: def.name,
          subtitle: 'Drifting — chooses Niche at Dusk',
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

      // Handle Displacement on Apex Overlook / Dune Crest
      if (check.willDisplace) {
        const openSlot = niche.slots.find(s => s.max > 1) ?? niche.slots[niche.slots.length - 1];
        check.willDisplace.location = { zone: 'niche', nicheId: niche.id, slotId: openSlot.id };
        affectedUids.push(check.willDisplace.uid);
        addLog(state, `${def.name} Displaced ${cardDef(check.willDisplace.defId).name} out of ${slot.label}!`);
      }

      const isLurking = Boolean(action.useLurk && def.keywords.includes('Lurk'));
      const slotWasEmpty = getSlotOccupants(state, niche.id, slot.id).length === 0;

      creature.location = { zone: 'niche', nicheId: niche.id, slotId: slot.id };
      creature.faceDown = isLurking;

      if (isLurking) {
        addLog(state, `${p.name} committed a Lurking Shadow (face-down) into ${niche.name} — ${slot.label}!`);
        recordActionEvent(state, {
          player: action.player,
          kind: 'lurk',
          isHiddenLurk: true,
          verb: 'LURKED FACE-DOWN',
          title: 'Lurking Shadow',
          subtitle: `Hidden in ${niche.name} · ${slot.label}`,
          nicheId: niche.id,
          slotId: slot.id,
          affectedUids,
        });
      } else {
        addLog(state, `${p.name} committed ${def.name} to ${niche.name} (${slot.label}).`);
        let extraNote = '';

        // Desert Ostrich: +1 Forage if first into an empty Named Slot
        if (creature.defId === 'desert_ostrich' && slot.max === 1 && slotWasEmpty) {
          creature.tempForage += 1;
          extraNote = ' · Sprint +1F!';
          addLog(state, `Desert Ostrich sprinted into ${slot.label} first (+1 Forage)!`);
        }

        // Emperor Scorpion: Stress weakest opposing Exposed Prey here with Forage <= 2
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
            if (!wSlot?.protected) {
              if (applyStress(state, weakPrey, 'Emperor Scorpion Sting', true)) {
                stressedUids.push(weakPrey.uid);
                affectedUids.push(weakPrey.uid);
                extraNote = ` · Stung ${cardDef(weakPrey.defId).name}!`;
              }
            }
          }
        }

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
        });
      }

      advanceTurn(state);
      return state;
    }

    case 'HARD_PASS': {
      if (state.phase !== 'daylight' || state.activePlayer !== action.player) throw new Error('Not your turn');
      const p = state.players[action.player];
      p.passed = true;
      const claimedInit = !state.firstPassedThisGen;
      if (claimedInit) {
        state.firstPassedThisGen = action.player;
        addLog(state, `${p.name} passed first (claims Initiative & Niche tiebreaker!).`);
      } else {
        addLog(state, `${p.name} passed.`);
      }
      recordActionEvent(state, {
        player: action.player,
        kind: 'hard_pass',
        verb: 'HARD PASS',
        title: claimedInit ? 'Claimed Initiative' : 'Passed Daylight',
        subtitle: claimedInit ? 'Acts first next Gen & wins exact ties' : 'Both passed — advancing to Dusk!',
      });
      advanceTurn(state);
      return state;
    }

    case 'ASSIGN_DRIFT': {
      if (state.phase !== 'dusk_drift') throw new Error('Not in Dusk Drift phase');
      const p = state.players[action.player];
      const drifters = getDriftingUnits(state, action.player);
      const affectedUids: string[] = [];
      for (const u of drifters) {
        const pick = action.assignments[u.uid];
        const fallbackNicheId = state.activeNiches[0];
        const targetNicheId = pick && state.activeNiches.includes(pick.nicheId) ? pick.nicheId : fallbackNicheId;
        const niche = NICHES[targetNicheId];
        let targetSlot = niche.slots.find(s => s.id === pick?.slotId);
        // Validate chosen slot is still open & legal; otherwise fall back to open slot
        if (
          !targetSlot ||
          (targetSlot.role !== 'Any' && targetSlot.role !== cardDef(u.defId).kind) ||
          getSlotOccupants(state, niche.id, targetSlot.id).length >= targetSlot.max
        ) {
          targetSlot = niche.slots.find(s => s.max > 1) ?? niche.slots[niche.slots.length - 1];
        }
        u.location = { zone: 'niche', nicheId: niche.id, slotId: targetSlot.id };
        u.driftChosenNicheId = niche.id;
        affectedUids.push(u.uid);
        addLog(state, `${cardDef(u.defId).name} dropped from Currents into ${niche.name} (${targetSlot.label})!`);
      }

      recordActionEvent(state, {
        player: action.player,
        kind: 'assign_drift',
        verb: 'DUSK DRIFT DROP',
        title: `${drifters.length} Drifter(s) Landed`,
        subtitle: 'Entering Dusk Resolution',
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
