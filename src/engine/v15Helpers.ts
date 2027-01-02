import { BIOLOGISTS, CARDS, NICHES } from './cards';
import type {
  ActionEvent,
  Aspect,
  BoardOrganism,
  CardDefinition,
  GameAction,
  GameState,
  NicheDef,
  PlayerId,
} from './types';

export interface V15Deps {
  otherPlayer: (p: PlayerId) => PlayerId;
  cardDef: (defId: string) => CardDefinition;
  addLog: (state: GameState, text: string) => void;
  drawCards: (state: GameState, pid: PlayerId, count: number) => number;
  makeUid: (prefix: string, state: GameState) => string;
  isFodderUnit: (u: BoardOrganism) => boolean;
  isPeatUnit: (u: BoardOrganism) => boolean;
  isWeatheredDef: (def: CardDefinition) => boolean;
  hasAdaptation: (state: GameState, pid: PlayerId, defId: string) => boolean;
  isOrganismActive: (state: GameState, u: BoardOrganism) => boolean;
  isOrganismDormant: (state: GameState, u: BoardOrganism) => boolean;
  getBracedValue: (u: BoardOrganism) => number;
  canBounceUnit: (state: GameState, owner: PlayerId, uid: string) => boolean;
  countDependentsOnHost: (state: GameState, hostUid: string) => number;
  findValidHostUids: (state: GameState, pid: PlayerId, defId: string, excludeUid?: string) => string[] | null;
  applyStressDetailed: (state: GameState, unit: BoardOrganism, reason: string, isDaylight?: boolean) => { applied: boolean; diedToFodder: boolean };
  parchPlant: (state: GameState, plant: BoardOrganism, reason: string) => { stressedNow: boolean; parchedArmed: boolean; weatheredBlocked: boolean };
  cleanseOneOrganism: (state: GameState, pid: PlayerId) => string | null;
  purgeParasitesOnHost: (state: GameState, hostOwner: PlayerId, hostUid: string, reason: string) => string[];
  killCreature: (state: GameState, boardOwner: PlayerId, uid: string, reason: string, duringDusk?: boolean) => BoardOrganism | null;
  awardBiomass: (state: GameState, pid: PlayerId, amount: number, reason: string) => void;
  canLingerWeather: (state: GameState) => boolean;
  lingerActiveWeather: (state: GameState, actorPid?: PlayerId) => boolean;
  evaporateActiveWeather: (state: GameState, actorPid?: PlayerId) => boolean;
  flushForecastWeather: (state: GameState) => boolean;
  syncConstructedNiches: (state: GameState) => void;
  isNicheLocked: (state: GameState, nicheId: string) => boolean;
  canPayEnergy: (state: GameState, pid: PlayerId, cost: number, pips: Aspect[], anyOfPip?: Aspect[], excludePlantUid?: string) => boolean;
  payEnergy: (state: GameState, pid: PlayerId, cost: number, pips: Aspect[], anyOfPip?: Aspect[], excludePlantUid?: string) => void;
}

export function getNicheDef(state: GameState, nicheId: string): NicheDef | undefined {
  return state.temporaryNiches?.[nicheId] ?? NICHES[nicheId];
}

export function isFloraUnit(u: BoardOrganism): boolean {
  if (u.parasiteFor) return false;
  if (u.isWasteland || u.isUmbralSoil || u.reclaimedAspect) return true;
  return CARDS[u.defId]?.kind === 'Plant';
}

export function isCreatureUnit(u: BoardOrganism): boolean {
  if (u.isWasteland || u.isUmbralSoil || u.reclaimedAspect || u.parasiteFor) return false;
  const k = CARDS[u.defId]?.kind;
  return k === 'Prey' || k === 'Predator';
}

export function countHealthyFlora(state: GameState, pid: PlayerId): number {
  return state.players[pid].board.filter(u => isFloraUnit(u) && !u.stressed).length;
}

export function hasCanopyShelter(state: GameState, pid: PlayerId): boolean {
  return (state.activeAdaptations ?? []).some(a => a.owner === pid && a.defId === 'understory_canopy');
}

export function totalSharedDiscardCount(state: GameState): number {
  return state.players.p1.discardPile.length + state.players.p2.discardPile.length;
}

export function exileFromSharedDiscard(state: GameState, preferredPid: PlayerId, count: number): boolean {
  if (totalSharedDiscardCount(state) < count) return false;
  const oppPid: PlayerId = preferredPid === 'p1' ? 'p2' : 'p1';
  let remaining = count;
  // Prefer exiling from opponent's Discard first, then lowest-pack cards from own Discard
  while (remaining > 0 && state.players[oppPid].discardPile.length > 0) {
    state.players[oppPid].discardPile.pop();
    remaining--;
  }
  while (remaining > 0 && state.players[preferredPid].discardPile.length > 0) {
    state.players[preferredPid].discardPile.shift();
    remaining--;
  }
  return remaining === 0;
}

export function getEffectiveCardCost(
  state: GameState,
  pid: PlayerId,
  def: CardDefinition,
  isAmbushPlay = false
): number {
  let cost = def.manaCost;
  const p = state.players[pid];
  // Spring Sunshower: your first Prey each Gen costs 1 less (min 1)
  if (
    state.activeWeather[0]?.defId === 'spring_sunshower' &&
    def.kind === 'Prey' &&
    !p.springSunshowerDiscountUsed &&
    cost > 1
  ) {
    cost -= 1;
  }
  // Dr. Mara Vance unlocked Chart the Trench: first Ambush Creature each Gen costs 1 less (min 1)
  if (
    p.biologistId === 'mara_vance' &&
    p.biologistUnlocked &&
    !p.ambushDiscountUsedThisGen &&
    (isAmbushPlay || def.keywords.includes('Ambush')) &&
    (def.kind === 'Prey' || def.kind === 'Predator') &&
    cost > 1
  ) {
    cost -= 1;
  }
  return Math.max(0, cost);
}

/** Smart Scout X: inspects top X cards of Draw Pile, keeping the strongest card on top and bottoming excess early Flora. */
export function performScout(
  state: GameState,
  pid: PlayerId,
  count: number,
  addLog: (s: GameState, t: string) => void,
  sendOneToDiscard = false
): string[] {
  const p = state.players[pid];
  if (p.drawPile.length === 0) return [];
  const take = Math.min(count, p.drawPile.length);
  const topCards = p.drawPile.splice(p.drawPile.length - take, take);
  const floraCount = countHealthyFlora(state, pid);
  const scoreCard = (cid: string): number => {
    const d = CARDS[cid];
    if (!d) return 0;
    if (d.kind === 'Plant') {
      if (floraCount < 3) return 22 - (d.entersExerted ? 2 : 0);
      if (floraCount < 5) return 10 + d.tier * 2;
      return 3;
    }
    return d.tier * 8 + d.manaCost * 2 + (d.isSignatureFor ? 6 : 0);
  };
  topCards.sort((a, b) => scoreCard(a) - scoreCard(b)); // highest score last = top of drawPile!
  if (sendOneToDiscard && topCards.length >= 2) {
    const binned = topCards.shift()!;
    p.discardPile.push(binned);
  } else if (topCards.length >= 2 && scoreCard(topCards[0]) <= 5) {
    const bottomed = topCards.shift()!;
    p.drawPile.unshift(bottomed);
  }
  p.drawPile.push(...topCards);
  const names = topCards.map(id => CARDS[id]?.name ?? id);
  p.duskPeekNote = `Scouted top: ${names[names.length - 1] ?? 'empty'}`;
  addLog(state, `${p.name} Scouted ${take} card(s).`);
  return topCards;
}

export function performRummage(
  state: GameState,
  pid: PlayerId,
  drawCards: (s: GameState, p: PlayerId, n: number) => number,
  addLog: (s: GameState, t: string) => void
): void {
  const p = state.players[pid];
  if (p.hand.length === 0) return;
  const floraCount = countHealthyFlora(state, pid);
  let worstIdx = 0;
  let worstScore = 999;
  p.hand.forEach((cid, idx) => {
    const d = CARDS[cid];
    if (!d) return;
    let sc = d.tier * 6 + d.manaCost * 2 + (d.isSignatureFor ? 20 : 0);
    if (d.kind === 'Plant' && floraCount >= 4 && d.tier === 1) sc = 1;
    if (sc < worstScore) {
      worstScore = sc;
      worstIdx = idx;
    }
  });
  const [pitched] = p.hand.splice(worstIdx, 1);
  p.discardPile.push(pitched);
  drawCards(state, pid, 1);
  addLog(state, `${p.name} Rummaged 1 (pitched ${CARDS[pitched]?.name ?? pitched}, drew 1).`);
}

export function notifyFriendlyFloraStressed(
  state: GameState,
  pid: PlayerId,
  addLog: (s: GameState, t: string) => void
): void {
  const p = state.players[pid];
  p.friendlyFloraStressedThisGen = true;
  // Dr. Aris Solis Base Passive (Ash-Fed Momentum): 1/Gen when a friendly Flora becomes Stressed during Daylight, give a friendly Prey +1F!
  if (state.phase === 'daylight' && p.biologistId === 'aris_solis' && !p.biologistBaseUsedThisGen) {
    const prey = p.board
      .filter(u => !u.isWasteland && !u.parasiteFor && !u.stressed && CARDS[u.defId]?.kind === 'Prey')
      .sort((a, b) => {
        const sa = (a.location.zone !== 'home' ? 20 : !a.acclimating ? 10 : 0) + (CARDS[a.defId]?.forage ?? 0);
        const sb = (b.location.zone !== 'home' ? 20 : !b.acclimating ? 10 : 0) + (CARDS[b.defId]?.forage ?? 0);
        return sb - sa;
      })[0];
    if (prey) {
      p.biologistBaseUsedThisGen = true;
      prey.tempForage += 1;
      addLog(state, `🔥 Dr. Aris Solis (Ash-Fed Momentum): ${CARDS[prey.defId].name} gained +1F!`);
    }
  }
}

export function triggerAltaiIbexOnWeatherShift(
  state: GameState,
  deps: Pick<V15Deps, 'isOrganismDormant' | 'findValidHostUids' | 'addLog'>
): void {
  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    if (p.altaiTriggeredThisGen) continue;
    const ibexes = p.board.filter(u => u.defId === 'altai_ibex' && !u.stressed && !deps.isOrganismDormant(state, u));
    if (ibexes.length === 0) continue;
    p.altaiTriggeredThisGen = true;
    for (const ibex of ibexes) {
      ibex.tempBraced = Math.max(ibex.tempBraced ?? 0, 1);
      if (ibex.location.zone === 'home') {
        const needsMove = ibex.hostUids.some(hUid => {
          const h = p.board.find(b => b.uid === hUid);
          return !h || h.stressed || h.parched;
        });
        if (needsMove) {
          const newHosts = deps.findValidHostUids(state, pid, 'altai_ibex', ibex.uid);
          if (newHosts) ibex.hostUids = newHosts;
        }
      }
      deps.addLog(state, `Altai Ibex (${p.name}) adapted to the Weather shift (+Braced 1)!`);
    }
  }
}

export function triggerReefSanctuaryCommit(
  state: GameState,
  pid: PlayerId,
  addLog: (s: GameState, t: string) => void
): void {
  const rs = (state.activeAdaptations ?? []).find(a => a.owner === pid && a.defId === 'reef_sanctuary' && !a.usedThisGen);
  if (rs) {
    rs.usedThisGen = true;
    performScout(state, pid, 1, addLog);
  }
}

export function spawnFodderToken(
  state: GameState,
  owner: PlayerId,
  makeUid: (prefix: string, s: GameState) => string,
  opts?: { isUmbralSoil?: boolean; reclaimedAspect?: Aspect; exerted?: boolean; isPeat?: boolean }
): BoardOrganism {
  const isPeat = Boolean(opts?.isPeat);
  const isUmbralSoil = Boolean(opts?.isUmbralSoil);
  const reclaimed = opts?.reclaimedAspect;
  const token: BoardOrganism = {
    uid: makeUid(isPeat ? 'peat' : isUmbralSoil ? 'umbral_soil' : reclaimed ? 'reclaimed_flora' : 'fodder_patch', state),
    defId: isPeat ? 'barren_soil' : isUmbralSoil ? 'shadowcap_mycelium' : reclaimed ? (reclaimed === 'U' ? 'shadowcap_mycelium' : 'sunlit_fern') : 'fodder_patch',
    owner,
    hostUids: [],
    isWasteland: !isUmbralSoil && !reclaimed,
    pitchKind: !isUmbralSoil && !reclaimed ? (isPeat ? 'peat' : 'fodder') : undefined,
    isUmbralSoil,
    reclaimedAspect: reclaimed,
    stressed: false,
    exerted: opts?.exerted ?? false,
    acclimating: false,
    tempForage: 0,
    tempThreat: 0,
    location: { zone: 'home' },
  };
  state.players[owner].board.push(token);
  return token;
}

export function resolveV15Perish(
  state: GameState,
  dying: BoardOrganism,
  realOwner: PlayerId,
  duringDusk: boolean,
  deps: V15Deps
): { flippedToBoard: boolean } {
  const def = deps.cardDef(dying.defId);
  const p = state.players[realOwner];
  const opp = state.players[deps.otherPlayer(realOwner)];
  const wasExposed = dying.location.zone === 'niche' || dying.location.zone === 'drift';

  const triggerBramblePerish = () => {
    if (p.biologistId === 'prof_bramble' && !p.biologistBaseUsedThisGen) {
      p.biologistBaseUsedThisGen = true;
      performScout(state, realOwner, 1, deps.addLog);
      deps.addLog(state, `🍄 Prof. Bramble (Spore-Line Audit): Scouted 1 on Perish!`);
    }
  };

  // Umbral Flora-flip Perish cards flip onto owner's Flora row instead of entering Discard!
  if (def.id === 'burying_beetle' || def.id === 'truffle_boar' || def.id === 'understory_pangolin') {
    spawnFodderToken(state, realOwner, deps.makeUid);
    deps.addLog(state, `💀 ${def.name} Perished → flipped into Fodder (0E · 1◇) on ${p.name}'s Flora row!`);
    triggerBramblePerish();
    return { flippedToBoard: true };
  }
  if (def.id === 'spore_crown_stag') {
    spawnFodderToken(state, realOwner, deps.makeUid, { isUmbralSoil: true, exerted: true });
    deps.addLog(state, `💀 ${def.name} Perished → flipped into Umbral Soil (+1U · 1U Socket)!`);
    triggerBramblePerish();
    return { flippedToBoard: true };
  }

  if (!def.keywords.includes('Perish')) {
    return { flippedToBoard: false };
  }

  triggerBramblePerish();

  if (def.id === 'krill_swarm') {
    deps.drawCards(state, realOwner, 1);
    deps.addLog(state, `💀 Krill Swarm Perished → ${p.name} drew 1 card!`);
  } else if (def.id === 'giant_siphonophore') {
    const candidates = p.discardPile
      .map((cid, i) => ({ cid, idx: i, def: CARDS[cid] }))
      .filter(x => x.def && (x.def.kind === 'Prey' || x.def.kind === 'Predator') && !x.def.keywords.includes('Invasive'));
    if (candidates.length > 0) {
      candidates.sort((a, b) => (b.def.tier * 10 + b.def.manaCost * 3) - (a.def.tier * 10 + a.def.manaCost * 3));
      const [rec] = p.discardPile.splice(candidates[0].idx, 1);
      p.drawPile.push(rec);
      deps.addLog(state, `💀 Giant Siphonophore Perished → placed ${CARDS[rec].name} on top of ${p.name}'s Draw Pile!`);
    }
  } else if (def.id === 'death_cap_hopper') {
    if (duringDusk || wasExposed) {
      const exposedTargets = opp.board
        .filter(u => isCreatureUnit(u) && (u.location.zone === 'niche' || u.location.zone === 'drift'))
        .sort((a, b) => ((b.stressed ? 20 : 0) + (CARDS[b.defId]?.threat ?? CARDS[b.defId]?.forage ?? 0)) - ((a.stressed ? 20 : 0) + (CARDS[a.defId]?.threat ?? CARDS[a.defId]?.forage ?? 0)));
      if (exposedTargets[0]) {
        deps.applyStressDetailed(state, exposedTargets[0], 'Death-Cap Hopper Perish', !duringDusk);
      }
    }
  } else if (def.id === 'marrow_jackal') {
    if (exileFromSharedDiscard(state, realOwner, 2)) {
      deps.drawCards(state, realOwner, 1);
      deps.addLog(state, `💀 Marrow Jackal Perished → exiled 2 from Discard and drew 1!`);
    }
  } else if (def.id === 'canyon_jackal') {
    if (!duringDusk) {
      p.bonusMana.A += 1;
      deps.addLog(state, `💀 Canyon Jackal Perished → ${p.name} gained +1A Energy!`);
    }
  } else if (def.id === 'sidewinder_stalker') {
    const floraTargets = opp.board
      .filter(u => isFloraUnit(u) && !u.stressed && !deps.isWeatheredDef(deps.cardDef(u.defId)))
      .sort((a, b) => ((b.exerted ? 20 : 0) + deps.countDependentsOnHost(state, b.uid) * 5) - ((a.exerted ? 20 : 0) + deps.countDependentsOnHost(state, a.uid) * 5));
    if (floraTargets[0]) {
      deps.parchPlant(state, floraTargets[0], 'Sidewinder Stalker Perish');
    }
  } else if (def.id === 'gemsbok_charger') {
    p.predatorGlobalTempThreat = (p.predatorGlobalTempThreat ?? 0) + 1;
    deps.addLog(state, `💀 Gemsbok Charger Perished → ${p.name}'s Predators gain +1T this Dusk!`);
  } else if (def.id === 'vampire_squid') {
    performScout(state, realOwner, 2, deps.addLog, true);
  }

  return { flippedToBoard: false };
}

export interface BiologistReadyCheck {
  ok: boolean;
  reason?: string;
  needsTarget?: 'flora' | 'stressed_opp' | 'none';
  hasFlush?: boolean;
  hasLinger?: boolean;
}

export function canActivateBiologistSingleUse(
  state: GameState,
  pid: PlayerId,
  canPayEnergy: V15Deps['canPayEnergy'],
  canLingerWeather: V15Deps['canLingerWeather'],
  findValidHostUids: V15Deps['findValidHostUids']
): BiologistReadyCheck {
  const p = state.players[pid];
  const opp = state.players[pid === 'p1' ? 'p2' : 'p1'];
  if (state.phase !== 'daylight' || state.activePlayer !== pid) {
    return { ok: false, reason: 'Not your turn' };
  }
  if (p.biologistSingleUseSpent) {
    return { ok: false, reason: 'Single-Use ability already spent this match' };
  }
  const bio = BIOLOGISTS[p.biologistId];
  const aspectPips = bio.singleUse.pips.filter((x): x is Aspect => !Array.isArray(x));
  const anyOfPip = bio.singleUse.pips.find((x): x is Aspect[] => Array.isArray(x));

  const checkCost = (excludePlantUid?: string) =>
    canPayEnergy(state, pid, bio.singleUse.cost, aspectPips, anyOfPip, excludePlantUid);

  switch (bio.id) {
    case 'aris_solis': {
      if (p.epoch < 2) return { ok: false, reason: 'Requires Epoch II+' };
      const healthyFloras = p.board.filter(u => isFloraUnit(u) && !u.stressed);
      if (healthyFloras.length === 0) return { ok: false, reason: 'Need a Healthy Flora to Stress' };
      const canPayWithAnyFlora = healthyFloras.some(f => checkCost(f.uid));
      if (!canPayWithAnyFlora) return { ok: false, reason: 'Need 2E (1V+1A) besides Stressed Flora' };
      return { ok: true, needsTarget: 'flora' };
    }
    case 'mara_vance': {
      if (p.epoch < 2) return { ok: false, reason: 'Requires Epoch II+' };
      if (!p.board.some(u => u.location.zone === 'drift')) return { ok: false, reason: 'Need a friendly Creature in Currents (Drift)' };
      if (!checkCost()) return { ok: false, reason: 'Need 1E (1Q or 1U)' };
      return { ok: true, needsTarget: 'none' };
    }
    case 'prof_bramble': {
      if (!p.board.some(u => u.pitchKind === 'fodder' || u.defId === 'fodder_patch')) {
        return { ok: false, reason: 'Requires controlling ≥1 Fodder' };
      }
      if (!checkCost()) return { ok: false, reason: 'Need 1E (1V or 1U)' };
      return { ok: true, needsTarget: 'none' };
    }
    case 'tariq_al_rifai': {
      if (p.epoch < 2) return { ok: false, reason: 'Requires Epoch II+' };
      const migratable = p.board.some(
        u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone === 'home' && !u.stressed && findValidHostUids(state, pid, u.defId, u.uid) !== null
      );
      if (!migratable) return { ok: false, reason: 'Need a Healthy Prey at Home with open matching Flora' };
      if (!checkCost()) return { ok: false, reason: 'Need 2E (1A+1Q)' };
      return { ok: true, needsTarget: 'none' };
    }
    case 'katya_voronova': {
      if (p.epoch < 2) return { ok: false, reason: 'Requires Epoch II+' };
      if (state.activeWeather.length === 0 && state.initiative !== pid) {
        return { ok: false, reason: 'Requires Active Weather or Initiative' };
      }
      const hasTarget = opp.board.some(u => isCreatureUnit(u) && u.stressed);
      if (!hasTarget) return { ok: false, reason: 'Need an already-Stressed opposing Creature' };
      return { ok: true, needsTarget: 'stressed_opp' };
    }
    case 'nadiya_okafor': {
      if (countHealthyFlora(state, pid) < 4) return { ok: false, reason: 'Requires ≥4 Healthy Flora' };
      const hasDriftOrNiche =
        (state.constructedNiches ?? []).some(c => c.owner === pid) ||
        p.board.some(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && (CARDS[u.defId].keywords.includes('Drift') || u.tempDrift));
      if (!hasDriftOrNiche) return { ok: false, reason: 'Need a Drift Prey or Constructed Timber Pond' };
      if (!checkCost()) return { ok: false, reason: 'Need 2E (1V+1Q)' };
      return { ok: true, needsTarget: 'none' };
    }
    case 'linnea_frost': {
      if (p.epoch < 2) return { ok: false, reason: 'Requires Epoch II+' };
      if (state.initiative !== pid) return { ok: false, reason: 'Requires holding Initiative' };
      const hasLinger = canLingerWeather(state);
      const hasFlush = Boolean(state.forecastWeather);
      if (!hasLinger && !hasFlush) return { ok: false, reason: 'Need a fading Active Weather or queued Forecast' };
      if (!checkCost()) return { ok: false, reason: 'Need 1E (1Q or 1F)' };
      return { ok: true, needsTarget: 'none', hasFlush, hasLinger };
    }
    case 'layla_kouri': {
      if (p.ambushRevealedThisMatch < 1) return { ok: false, reason: 'Requires revealing ≥1 Ambush Creature this match' };
      if (!checkCost()) return { ok: false, reason: 'Need 1E (1A or 1U)' };
      return { ok: true, needsTarget: 'none' };
    }
    case 'anara_baatar': {
      if (p.epoch < 3) return { ok: false, reason: 'Requires Epoch III (Gen 6+)' };
      if (state.activeWeather.length === 0) return { ok: false, reason: 'Requires an Active Weather' };
      if (p.weatherActionsThisMatch < 2) return { ok: false, reason: `Requires ≥2 prior Weather actions (${p.weatherActionsThisMatch}/2)` };
      const activeId = state.activeWeather[0].defId;
      const hasSwap =
        p.hand.some(cid => CARDS[cid]?.kind === 'Weather' && cid !== activeId) ||
        p.discardPile.some(cid => CARDS[cid]?.kind === 'Weather' && cid !== activeId);
      if (!hasSwap) return { ok: false, reason: 'Need another Weather card in hand or Discard' };
      if (!checkCost()) return { ok: false, reason: 'Need 2E (1A+1F)' };
      return { ok: true, needsTarget: 'none' };
    }
    case 'henrik_solberg': {
      if (p.epoch < 2) return { ok: false, reason: 'Requires Epoch II+' };
      if (countHealthyFlora(state, pid) < 4) return { ok: false, reason: 'Requires ≥4 Healthy Flora' };
      if (!checkCost()) return { ok: false, reason: 'Need 2E (1V+1F)' };
      return { ok: true, needsTarget: 'none' };
    }
  }
}

export function resolveV15BiologistSingleUse(
  state: GameState,
  action: Extract<GameAction, { type: 'BIOLOGIST_ACTION' }>,
  deps: V15Deps
): { title: string; subtitle: string; affectedUids: string[]; stressedUids: string[] } {
  const pid = action.player;
  const p = state.players[pid];
  const opp = state.players[deps.otherPlayer(pid)];
  const bio = BIOLOGISTS[p.biologistId];
  const check = canActivateBiologistSingleUse(
    state,
    pid,
    deps.canPayEnergy,
    deps.canLingerWeather,
    deps.findValidHostUids
  );
  if (!check.ok) throw new Error(check.reason ?? 'Biologist ability not ready');

  const aspectPips = bio.singleUse.pips.filter((x): x is Aspect => !Array.isArray(x));
  const anyOfPip = bio.singleUse.pips.find((x): x is Aspect[] => Array.isArray(x));
  const affectedUids: string[] = [];
  const stressedUids: string[] = [];

  switch (bio.id) {
    case 'aris_solis': {
      const flora =
        p.board.find(u => u.uid === (action.floraUid ?? action.targetUid) && isFloraUnit(u) && !u.stressed && deps.canPayEnergy(state, pid, bio.singleUse.cost, aspectPips, anyOfPip, u.uid)) ??
        p.board
          .filter(u => isFloraUnit(u) && !u.stressed && deps.canPayEnergy(state, pid, bio.singleUse.cost, aspectPips, anyOfPip, u.uid))
          .sort((a, b) => (deps.countDependentsOnHost(state, a.uid) * 10 + (a.exerted ? 0 : 5)) - (deps.countDependentsOnHost(state, b.uid) * 10 + (b.exerted ? 0 : 5)))[0];
      if (!flora) throw new Error('No Healthy Flora to Stress while paying 2E (1V+1A)');
      deps.payEnergy(state, pid, bio.singleUse.cost, aspectPips, anyOfPip, flora.uid);
      p.biologistSingleUseSpent = true;
      flora.stressed = true;
      flora.parched = false;
      affectedUids.push(flora.uid);
      stressedUids.push(flora.uid);
      notifyFriendlyFloraStressed(state, pid, deps.addLog);
      deps.purgeParasitesOnHost(state, pid, flora.uid, 'Controlled Burn');
      const evap = deps.evaporateActiveWeather(state, pid);
      const prey =
        p.board.find(u => u.uid === action.secondTargetUid && isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && !u.stressed) ??
        p.board
          .filter(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && !u.stressed)
          .sort((a, b) => ((b.location.zone !== 'home' ? 20 : 0) + (CARDS[b.defId]?.forage ?? 0)) - ((a.location.zone !== 'home' ? 20 : 0) + (CARDS[a.defId]?.forage ?? 0)))[0];
      if (prey) {
        prey.tempForage += 1;
        affectedUids.push(prey.uid);
      }
      deps.syncConstructedNiches(state);
      const subtitle = `${evap ? 'Evaporated Weather & ' : ''}Gave ${prey ? CARDS[prey.defId].name : 'Prey'} +1F`;
      deps.addLog(state, `🔥 Dr. Aris Solis unleashed Controlled Burn: ${subtitle}!`);
      return { title: bio.singleUse.name, subtitle, affectedUids, stressedUids };
    }
    case 'mara_vance': {
      deps.payEnergy(state, pid, bio.singleUse.cost, aspectPips, anyOfPip);
      p.biologistSingleUseSpent = true;
      p.biologistUnlocked = true;
      deps.drawCards(state, pid, 1);
      const subtitle = 'Drew 1 & unlocked permanent -1E on first Ambush Creature each Gen!';
      deps.addLog(state, `🌊 Dr. Mara Vance activated Chart the Trench: ${subtitle}`);
      return { title: bio.singleUse.name, subtitle, affectedUids, stressedUids };
    }
    case 'prof_bramble': {
      deps.payEnergy(state, pid, bio.singleUse.cost, aspectPips, anyOfPip);
      p.biologistSingleUseSpent = true;
      p.biologistUnlocked = true;
      const subtitle = 'Unlocked permanent +1F to Fodder-docked Prey in Niches with ≥2 friendly Prey!';
      deps.addLog(state, `🍄 Prof. Bramble activated Awaken the Mycorrhiza: ${subtitle}`);
      return { title: bio.singleUse.name, subtitle, affectedUids, stressedUids };
    }
    case 'tariq_al_rifai': {
      deps.payEnergy(state, pid, bio.singleUse.cost, aspectPips, anyOfPip);
      p.biologistSingleUseSpent = true;
      const candidates = p.board.filter(
        u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone === 'home' && !u.stressed
      );
      let moved = 0;
      for (const pr of candidates) {
        if (moved >= 2) break;
        const newHosts = deps.findValidHostUids(state, pid, pr.defId, pr.uid);
        if (newHosts) {
          pr.hostUids = newHosts;
          pr.migratedThisGen = true;
          pr.tempForage += 1;
          affectedUids.push(pr.uid);
          moved++;
          if (!p.biologistBaseUsedThisGen) {
            p.biologistBaseUsedThisGen = true;
            performScout(state, pid, 1, deps.addLog);
          }
          if (pr.defId === 'salt_flat_flamingo') {
            performScout(state, pid, 1, deps.addLog);
            pr.tempForage += 1;
          }
        }
      }
      const subtitle = `Migrated ${moved} Prey to Healthy Flora (+1F each)!`;
      deps.addLog(state, `🏜️ Dr. Tariq Al-Rifai triggered Ephemeral Surge: ${subtitle}`);
      return { title: bio.singleUse.name, subtitle, affectedUids, stressedUids };
    }
    case 'katya_voronova': {
      const target =
        opp.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && u.stressed) ??
        opp.board
          .filter(u => isCreatureUnit(u) && u.stressed)
          .sort((a, b) => (CARDS[b.defId].manaCost * 5 + (CARDS[b.defId].threat ?? CARDS[b.defId].forage ?? 0)) - (CARDS[a.defId].manaCost * 5 + (CARDS[a.defId].threat ?? CARDS[a.defId].forage ?? 0)))[0];
      if (!target) throw new Error('No already-Stressed opposing Creature to execute');
      p.biologistSingleUseSpent = true;
      const tName = CARDS[target.defId].name;
      deps.applyStressDetailed(state, target, 'Breach the Ice Vault', true);
      deps.drawCards(state, pid, 1);
      affectedUids.push(target.uid);
      stressedUids.push(target.uid);
      const subtitle = `💀 Executed Stressed ${tName} & drew 1 card!`;
      deps.addLog(state, `🧊 Dr. Katya Voronova activated Breach the Ice Vault: ${subtitle}`);
      return { title: bio.singleUse.name, subtitle, affectedUids, stressedUids };
    }
    case 'nadiya_okafor': {
      deps.payEnergy(state, pid, bio.singleUse.cost, aspectPips, anyOfPip);
      p.biologistSingleUseSpent = true;
      p.biologistUnlocked = true;
      const subtitle = 'Unlocked permanent 1/Gen Double-Drift when committing a Prey to Currents!';
      deps.addLog(state, `🌿 Dr. Nadiya Okafor activated Open the Floodgates: ${subtitle}`);
      return { title: bio.singleUse.name, subtitle, affectedUids, stressedUids };
    }
    case 'linnea_frost': {
      const wantFlush = action.mode === 2 || (!deps.canLingerWeather(state) && Boolean(state.forecastWeather));
      deps.payEnergy(state, pid, bio.singleUse.cost, aspectPips, anyOfPip);
      p.biologistSingleUseSpent = true;
      if (wantFlush) {
        deps.flushForecastWeather(state);
        deps.drawCards(state, pid, 1);
        const subtitle = 'Flushed the queued Forecast & drew 1 card!';
        deps.addLog(state, `❄️ Dr. Linnea Frost activated Break the Pack Ice: ${subtitle}`);
        return { title: bio.singleUse.name, subtitle, affectedUids, stressedUids };
      }
      deps.lingerActiveWeather(state, pid);
      const subtitle = `Extended ${state.activeWeather[0]?.name ?? 'Weather'} with Lingering!`;
      deps.addLog(state, `❄️ Dr. Linnea Frost activated Break the Pack Ice: ${subtitle}`);
      return { title: bio.singleUse.name, subtitle, affectedUids, stressedUids };
    }
    case 'layla_kouri': {
      deps.payEnergy(state, pid, bio.singleUse.cost, aspectPips, anyOfPip);
      p.biologistSingleUseSpent = true;
      p.biologistUnlocked = true;
      const subtitle = 'Permanently lifted the -1F Nocturnal Blood downside!';
      deps.addLog(state, `🌙 Dr. Layla Kouri activated Eclipse Unbound: ${subtitle}`);
      return { title: bio.singleUse.name, subtitle, affectedUids, stressedUids };
    }
    case 'anara_baatar': {
      const activeId = state.activeWeather[0]!.defId;
      let src: 'hand' | 'discard' | null = null;
      let idx = -1;
      if (action.weatherCardId && action.weatherSource === 'hand') {
        idx = p.hand.indexOf(action.weatherCardId);
        if (idx !== -1 && CARDS[action.weatherCardId]?.kind === 'Weather') src = 'hand';
      } else if (action.weatherCardId && action.weatherSource === 'discard') {
        idx = p.discardPile.indexOf(action.weatherCardId);
        if (idx !== -1 && CARDS[action.weatherCardId]?.kind === 'Weather') src = 'discard';
      }
      if (src === null) {
        const dIdx = p.discardPile.findIndex(cid => CARDS[cid]?.kind === 'Weather' && cid !== activeId);
        if (dIdx !== -1) {
          src = 'discard';
          idx = dIdx;
        } else {
          const hIdx = p.hand.findIndex(cid => CARDS[cid]?.kind === 'Weather' && cid !== activeId);
          if (hIdx !== -1) {
            src = 'hand';
            idx = hIdx;
          }
        }
      }
      if (src === null || idx === -1) throw new Error('No alternate Weather card found in hand or Discard');
      deps.payEnergy(state, pid, bio.singleUse.cost, aspectPips, anyOfPip);
      p.biologistSingleUseSpent = true;
      const chosenId = src === 'hand' ? p.hand.splice(idx, 1)[0] : p.discardPile.splice(idx, 1)[0];
      const prev = state.activeWeather[0]!;
      state.players[prev.owner].discardPile.push(prev.defId);
      const isSpring = chosenId === 'spring_sunshower';
      state.activeWeather = [
        {
          defId: chosenId,
          owner: pid,
          name: CARDS[chosenId].name,
          activeAtDawn: isSpring,
          lingering: isSpring,
          lingeredTonight: false,
          turnsRemaining: isSpring ? 1 : 2,
        },
      ];
      p.weatherActionsThisMatch++;
      triggerAltaiIbexOnWeatherShift(state, deps);
      const subtitle = `Swapped ${prev.name} → Fresh ${CARDS[chosenId].name} (from ${src})!`;
      deps.addLog(state, `🌪️ Dr. Anara Baatar triggered Solstice Inversion: ${subtitle}`);
      return { title: bio.singleUse.name, subtitle, affectedUids, stressedUids };
    }
    case 'henrik_solberg': {
      deps.payEnergy(state, pid, bio.singleUse.cost, aspectPips, anyOfPip);
      p.biologistSingleUseSpent = true;
      p.biologistUnlocked = true;
      const preyPool = p.board
        .filter(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && !u.stressed)
        .sort((a, b) => ((b.location.zone !== 'home' ? 20 : 0) + (CARDS[b.defId]?.forage ?? 0)) - ((a.location.zone !== 'home' ? 20 : 0) + (CARDS[a.defId]?.forage ?? 0)))
        .slice(0, 2);
      for (const pr of preyPool) {
        pr.tempBraced = (pr.tempBraced ?? 0) + 1;
        affectedUids.push(pr.uid);
      }
      const subtitle = `Lifted 1-Prey cap & granted Braced 1 to ${preyPool.length} Prey!`;
      deps.addLog(state, `🌲 Dr. Henrik Solberg activated Vernal Break: ${subtitle}`);
      return { title: bio.singleUse.name, subtitle, affectedUids, stressedUids };
    }
  }
}

export function resolveV15Event(
  state: GameState,
  action: Extract<GameAction, { type: 'CAST_FORCE' }>,
  def: CardDefinition,
  deps: V15Deps
): { subtitle: string; affectedUids: string[]; stressedUids: string[]; biomassDelta?: ActionEvent['biomassDelta'] } {
  const pid = action.player;
  const oppPid = deps.otherPlayer(pid);
  const p = state.players[pid];
  const opp = state.players[oppPid];
  const affectedUids: string[] = [];
  const stressedUids: string[] = [];
  let subtitle = def.rulesText;
  let biomassDelta: ActionEvent['biomassDelta'];

  const findCleanse = (shelteredOnly = false) =>
    p.board
      .filter(u => !u.parasiteFor && u.stressed && (!shelteredOnly || u.location.zone === 'home'))
      .sort((a, b) => {
        const rk = (u: BoardOrganism) => (CARDS[u.defId]?.kind === 'Predator' ? 0 : CARDS[u.defId]?.kind === 'Prey' ? 1 : 2);
        return rk(a) - rk(b);
      })[0];

  const isNicheEmpty = (nid: string) =>
    ![...p.board, ...opp.board].some(u => !u.stressed && u.location.zone === 'niche' && u.location.nicheId === nid);

  switch (def.id) {
    case 'morning_dew': {
      const t = p.board.find(u => u.uid === action.targetUid && u.stressed) ?? findCleanse();
      if (t) {
        t.stressed = false;
        t.duskStressedSkipNextDawn = false;
        affectedUids.push(t.uid);
        if (state.activeWeather.length === 0 && CARDS[t.defId]?.kind === 'Prey') {
          t.tempForage += 1;
        }
        subtitle = `Cleansed ${CARDS[t.defId].name}${state.activeWeather.length === 0 && CARDS[t.defId]?.kind === 'Prey' ? ' (+1F Clear Skies)' : ''}`;
      } else if (state.activeWeather.length === 0) {
        const prey = p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey');
        if (prey) {
          prey.tempForage += 1;
          affectedUids.push(prey.uid);
          subtitle = `Clear Skies: ${CARDS[prey.defId].name} gained +1F`;
        }
      }
      deps.syncConstructedNiches(state);
      break;
    }

    case 'sunbreak_surge': {
      const mode = action.mode ?? (findCleanse() ? 1 : 2);
      if (mode === 3) {
        const oppPrey =
          opp.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone !== 'home') ??
          opp.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone !== 'home');
        if (oppPrey) {
          oppPrey.tempForageFloorZeroPenalty = (oppPrey.tempForageFloorZeroPenalty ?? 0) + 2;
          affectedUids.push(oppPrey.uid);
          subtitle = `${CARDS[oppPrey.defId].name} got -2F (min 0F) this Dusk`;
        }
        break;
      }
      if (mode === 1) {
        const t = p.board.find(u => u.uid === action.targetUid && u.stressed) ?? findCleanse();
        if (t) {
          t.stressed = false;
          t.duskStressedSkipNextDawn = false;
          affectedUids.push(t.uid);
          subtitle = `Cleansed ${CARDS[t.defId].name}`;
        }
      } else {
        const prey =
          p.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey') ??
          p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone !== 'home') ??
          p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey');
        if (prey) {
          prey.tempForage += 2;
          affectedUids.push(prey.uid);
          subtitle = `${CARDS[prey.defId].name} gained +2F this Dusk`;
        }
      }
      if (state.activeWeather.length === 0) {
        deps.drawCards(state, pid, 1);
        subtitle += ' · Clear Skies: Drew 1!';
      }
      break;
    }

    case 'root_reclamation': {
      const soil = p.board.find(u => (u.uid === action.targetUid || action.mode === 1) && u.isWasteland);
      if (action.mode === 1 && soil) {
        const wasPeat = deps.isPeatUnit(soil);
        soil.isWasteland = false;
        soil.pitchKind = undefined;
        soil.reclaimedAspect = 'V';
        soil.defId = 'sunlit_fern';
        soil.exerted = true;
        affectedUids.push(soil.uid);
        if (wasPeat) p.bonusMana.C += 1;
        subtitle = `Reclaimed ${wasPeat ? 'Peat (+1C)' : 'Fodder'} → Verdant Flora!`;
      } else {
        const cleaned = deps.cleanseOneOrganism(state, pid);
        const buffPrey =
          p.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey') ??
          p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone !== 'home') ??
          p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey');
        if (buffPrey) {
          buffPrey.tempForage += 1;
          affectedUids.push(buffPrey.uid);
        }
        const drew = countHealthyFlora(state, pid) >= 4 ? deps.drawCards(state, pid, 1) : 0;
        subtitle = [cleaned, buffPrey ? `+1F to ${CARDS[buffPrey.defId].name}` : null, drew > 0 ? 'Drew 1 (≥4 Flora)' : null]
          .filter(Boolean)
          .join(' · ') || 'Reclaimed soil';
      }
      break;
    }

    case 'overgrowth_cataclysm': {
      const nid = action.targetNicheId ?? state.activeNiches.find(id => !deps.isNicheLocked(state, id));
      let doubledAny = false;
      if (nid) {
        for (const u of p.board) {
          if (isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone === 'niche' && u.location.nicheId === nid) {
            u.tempDoubleForage = true;
            affectedUids.push(u.uid);
            doubledAny = true;
          }
        }
      }
      if (!doubledAny) {
        let cnt = 0;
        for (const u of p.board) {
          if (cnt >= 2) break;
          if (isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && !u.stressed && !u.acclimating) {
            u.tempDoubleForage = true;
            affectedUids.push(u.uid);
            cnt++;
          }
        }
      }
      const gladeId = `temp_glade_${state.generation}_${pid}`;
      if (!state.activeNiches.includes(gladeId)) {
        if (!state.temporaryNiches) state.temporaryNiches = {};
        state.temporaryNiches[gladeId] = {
          id: gladeId,
          name: 'Sunlit Glade',
          epoch: 3,
          nicheTier: 'constructed',
          biomassPool: 4,
          bountyLabel: '4B · Temporary Cataclysm Glade (this Dusk only)',
          bountyKey: 'biomass_only',
          isConstructed: true,
          slots: [
            { id: 'glade_heart', label: 'Glade Heart', role: 'Prey', max: 1, bonusForage: 1 },
            { id: 'glade_floor', label: 'Open Glade', role: 'Any', max: 99 },
          ],
        };
        state.activeNiches.push(gladeId);
      }
      subtitle = `Doubled Prey Forage & opened temporary 4B Sunlit Glade Niche!`;
      break;
    }

    case 'riptide': {
      const target =
        opp.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && (u.stressed || u.location.zone !== 'home') && deps.canBounceUnit(state, oppPid, u.uid)) ??
        p.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && deps.canBounceUnit(state, pid, u.uid)) ??
        opp.board.find(u => isCreatureUnit(u) && (u.stressed || u.location.zone !== 'home') && deps.canBounceUnit(state, oppPid, u.uid));
      if (target) {
        const ownIt = target.owner === pid;
        const bOwner = state.players[target.owner];
        const idx = bOwner.board.findIndex(u => u.uid === target.uid);
        if (idx !== -1) {
          bOwner.board.splice(idx, 1);
          if (!target.isWanderingToken) {
            if (bOwner.hand.length < 9) bOwner.hand.push(target.defId);
            else bOwner.discardPile.push(target.defId);
          }
          deps.syncConstructedNiches(state);
          if (ownIt) {
            deps.drawCards(state, pid, 1);
            subtitle = `Returned own ${CARDS[target.defId].name} to hand & drew 1`;
          } else {
            performScout(state, pid, 1, deps.addLog);
            subtitle = `Bounced rival ${CARDS[target.defId].name} to hand & Scouted 1`;
          }
        }
      }
      break;
    }

    case 'ebb_and_flow': {
      performScout(state, pid, 1, deps.addLog);
      const mode = action.mode ?? (opp.board.some(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone !== 'home') ? 2 : 1);
      if (mode === 2) {
        const oppPrey =
          opp.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone !== 'home') ??
          opp.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone !== 'home');
        if (oppPrey) {
          oppPrey.tempForageFloorOnePenalty = (oppPrey.tempForageFloorOnePenalty ?? 0) + 1;
          if (oppPrey.location.zone === 'niche') {
            const niche = getNicheDef(state, oppPrey.location.nicheId);
            const openSlot = niche?.slots.find(s => s.max > 1);
            if (openSlot) oppPrey.location = { zone: 'niche', nicheId: oppPrey.location.nicheId, slotId: openSlot.id };
          }
          affectedUids.push(oppPrey.uid);
        }
        deps.drawCards(state, pid, 1);
        subtitle = `Scouted 1, debuffed ${oppPrey ? CARDS[oppPrey.defId].name : 'rival Prey'} (-1F & stripped slot), & drew 1`;
      } else {
        deps.drawCards(state, pid, 1);
        const migPrey =
          p.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone === 'home') ??
          p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone === 'home' && u.hostUids.some(h => {
            const hu = p.board.find(b => b.uid === h);
            return !hu || hu.stressed || hu.parched;
          }));
        if (migPrey) {
          const nh = deps.findValidHostUids(state, pid, migPrey.defId, migPrey.uid);
          if (nh) {
            migPrey.hostUids = nh;
            migPrey.migratedThisGen = true;
            affectedUids.push(migPrey.uid);
          }
        }
        subtitle = `Scouted 1, drew 1${migPrey ? `, & migrated ${CARDS[migPrey.defId].name}` : ''}`;
      }
      break;
    }

    case 'upwelling': {
      performScout(state, pid, 1, deps.addLog);
      if (action.mode === 2) {
        const pred =
          p.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Predator') ??
          p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Predator' && u.location.zone !== 'home') ??
          p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Predator' && !u.stressed);
        if (pred) {
          pred.tempThreat += 1;
          pred.tempPack = true;
          affectedUids.push(pred.uid);
          subtitle = `Scouted 1 · ${CARDS[pred.defId].name} gained +1T & Pack`;
        }
      } else {
        const prey =
          p.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone !== 'home') ??
          p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone !== 'home') ??
          p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && !u.stressed);
        if (prey) {
          prey.tempForage += 2;
          affectedUids.push(prey.uid);
          let solo = false;
          if (prey.location.zone === 'niche') {
            const nid = prey.location.nicheId;
            solo = p.board.filter(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone === 'niche' && u.location.nicheId === nid).length === 1;
          } else if (prey.location.zone === 'drift') {
            solo = p.board.filter(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone === 'drift').length === 1;
          }
          if (solo) deps.drawCards(state, pid, 1);
          subtitle = `Scouted 1 · ${CARDS[prey.defId].name} +2F${solo ? ' & Solo Draw 1!' : ''}`;
        }
      }
      break;
    }

    case 'maelstrom': {
      const bounced: string[] = [];
      const candidates = opp.board
        .filter(u => isCreatureUnit(u) && (u.stressed || u.location.zone !== 'home') && deps.canBounceUnit(state, oppPid, u.uid))
        .sort((a, b) => (CARDS[b.defId].manaCost * 4 + (b.location.zone === 'niche' ? 8 : 0)) - (CARDS[a.defId].manaCost * 4 + (a.location.zone === 'niche' ? 8 : 0)))
        .slice(0, 2);
      for (const t of candidates) {
        const idx = opp.board.findIndex(u => u.uid === t.uid);
        if (idx !== -1) {
          opp.board.splice(idx, 1);
          if (!t.isWanderingToken) {
            if (opp.hand.length < 9) opp.hand.push(t.defId);
            else opp.discardPile.push(t.defId);
          }
          bounced.push(CARDS[t.defId].name);
        }
      }
      const driftPrey = p.board.find(
        u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && deps.isOrganismActive(state, u) && !u.acclimating && u.location.zone === 'home' && !CARDS[u.defId].keywords.includes('Ambush')
      );
      if (driftPrey && state.activeNiches.some(id => !deps.isNicheLocked(state, id))) {
        driftPrey.tempDrift = true;
        driftPrey.location = { zone: 'drift' };
        p.committedToCurrentsThisGen = true;
        triggerReefSanctuaryCommit(state, pid, deps.addLog);
        affectedUids.push(driftPrey.uid);
      }
      performScout(state, pid, 2, deps.addLog);
      deps.syncConstructedNiches(state);
      subtitle = `Bounced ${bounced.length > 0 ? bounced.join(' & ') : '0'} · Scouted 2${driftPrey ? ` · Drifted ${CARDS[driftPrey.defId].name}` : ''}`;
      break;
    }

    case 'tidal_surge': {
      performScout(state, pid, 1, deps.addLog);
      const mode = action.mode ?? (findCleanse() ? 1 : 3);
      if (mode === 1) {
        const cleaned = deps.cleanseOneOrganism(state, pid);
        subtitle = `Scouted 1 · ${cleaned ?? 'No stressed unit'}`;
      } else if (mode === 2) {
        const prey =
          p.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && deps.isOrganismActive(state, u) && !u.acclimating && u.location.zone === 'home') ??
          p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && deps.isOrganismActive(state, u) && !u.acclimating && u.location.zone === 'home');
        if (prey && state.activeNiches.some(id => !deps.isNicheLocked(state, id))) {
          prey.tempDrift = true;
          prey.location = { zone: 'drift' };
          p.committedToCurrentsThisGen = true;
          triggerReefSanctuaryCommit(state, pid, deps.addLog);
          affectedUids.push(prey.uid);
          subtitle = `Scouted 1 · Sent ${CARDS[prey.defId].name} into Currents (Drift)!`;
        }
      } else {
        const flushed = deps.flushForecastWeather(state);
        deps.drawCards(state, pid, 1);
        subtitle = `Scouted 1 · ${flushed ? 'Flushed Forecast & ' : ''}Drew 1`;
      }
      break;
    }

    case 'spore_snare': {
      const target =
        opp.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone !== 'home') ??
        opp.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone !== 'home');
      if (target) {
        const baseF = (CARDS[target.defId].forage ?? 0) + target.tempForage;
        if (baseF <= 2 || exileFromSharedDiscard(state, pid, 2)) {
          const res = deps.applyStressDetailed(state, target, 'Spore Snare', true);
          affectedUids.push(target.uid);
          if (res.applied) stressedUids.push(target.uid);
          subtitle = `Stressed exposed ${CARDS[target.defId].name}${baseF > 2 ? ' (exiled 2 Discard)' : ''}`;
        }
      }
      break;
    }

    case 'festering_wound': {
      const target =
        opp.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && (u.stressed || u.location.zone !== 'home')) ??
        opp.board.find(u => isCreatureUnit(u) && u.stressed) ??
        opp.board.find(u => isCreatureUnit(u) && u.location.zone !== 'home');
      if (target) {
        const tName = CARDS[target.defId].name;
        const res = deps.applyStressDetailed(state, target, 'Festering Wound', true);
        affectedUids.push(target.uid);
        if (res.applied) stressedUids.push(target.uid);
        if (res.diedToFodder) {
          deps.drawCards(state, pid, 1);
          subtitle = `💀 Killed ${tName} & drew 1 card!`;
        } else {
          subtitle = `Stressed ${tName}`;
        }
      }
      break;
    }

    case 'reapers_toll': {
      const target =
        opp.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && u.stressed) ??
        opp.board.find(u => isCreatureUnit(u) && u.stressed) ??
        p.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && u.stressed);
      if (target && exileFromSharedDiscard(state, pid, 2)) {
        const tName = CARDS[target.defId].name;
        const wasOpp = target.owner === oppPid;
        deps.killCreature(state, target.owner, target.uid, "Reaper's Toll", false);
        if (wasOpp) {
          deps.awardBiomass(state, pid, 1, "Reaper's Toll");
          biomassDelta = { player: pid, amount: 1, reason: "Reaper's Toll" };
        }
        subtitle = `💀 Exiled 2 & executed ${tName}${wasOpp ? ' (+1 Biomass!)' : ''}`;
      }
      break;
    }

    case 'compost_necromancy': {
      type Cand = { srcPid: PlayerId; idx: number; cid: string; hosts: string[]; score: number };
      const cands: Cand[] = [];
      for (const srcPid of [pid, oppPid] as PlayerId[]) {
        const pile = state.players[srcPid].discardPile;
        pile.forEach((cid, i) => {
          const d = CARDS[cid];
          if (!d || (d.kind !== 'Prey' && d.kind !== 'Predator')) return;
          if (d.keywords.includes('Invasive') || d.keywords.includes('Apex Displace')) return;
          const hosts = deps.findValidHostUids(state, pid, cid);
          if (!hosts) return;
          cands.push({ srcPid, idx: i, cid, hosts, score: d.manaCost * 5 + (d.forage ?? 0) * 4 + (d.threat ?? 0) * 4 + d.tier * 3 });
        });
      }
      cands.sort((a, b) => b.score - a.score);
      if (cands[0]) {
        const best = cands[0];
        state.players[best.srcPid].discardPile.splice(best.idx, 1);
        const revived: BoardOrganism = {
          uid: deps.makeUid(best.cid, state),
          defId: best.cid,
          owner: pid,
          hostUids: best.hosts,
          enteredGen: state.generation,
          stressed: false,
          exerted: false,
          acclimating: false, // Swift!
          tempForage: 0,
          tempThreat: 0,
          location: { zone: 'home' },
        };
        p.board.push(revived);
        affectedUids.push(revived.uid);
        deps.syncConstructedNiches(state);
        subtitle = `Reanimated ${CARDS[best.cid].name} with Swift!`;
      }
      break;
    }

    case 'black_spore_blight': {
      if (exileFromSharedDiscard(state, pid, 4)) {
        const nid =
          action.targetNicheId ??
          state.activeNiches
            .map(id => ({ id, cnt: opp.board.filter(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone === 'niche' && u.location.nicheId === id).length }))
            .sort((a, b) => b.cnt - a.cnt)[0]?.id;
        if (nid) {
          const targets = opp.board
            .filter(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone === 'niche' && u.location.nicheId === nid)
            .sort((a, b) => ((b.stressed ? 20 : 0) + (CARDS[b.defId].forage ?? 0)) - ((a.stressed ? 20 : 0) + (CARDS[a.defId].forage ?? 0)))
            .slice(0, 2);
          for (const t of targets) {
            const res = deps.applyStressDetailed(state, t, 'Black-Spore Blight', true);
            affectedUids.push(t.uid);
            if (res.applied) stressedUids.push(t.uid);
          }
          subtitle = `Exiled 4 & blighted ${targets.length} opposing Prey in ${getNicheDef(state, nid)?.name ?? nid}!`;
        }
      }
      break;
    }

    case 'solar_surge': {
      const f =
        p.board.find(u => u.uid === (action.thermalBurstFloraUid ?? action.targetUid) && isFloraUnit(u) && !u.stressed) ??
        p.board.find(u => isFloraUnit(u) && !u.stressed);
      if (f) {
        f.stressed = true;
        f.parched = false;
        affectedUids.push(f.uid);
        stressedUids.push(f.uid);
        notifyFriendlyFloraStressed(state, pid, deps.addLog);
        deps.purgeParasitesOnHost(state, pid, f.uid, 'Solar Surge');
        p.bonusMana.A += 2;
        subtitle = `Stressed ${CARDS[f.defId]?.name ?? 'Flora'} → +2A floating Energy!`;
      }
      break;
    }

    case 'scorched_charge': {
      const prey =
        p.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey') ??
        p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone !== 'home') ??
        p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey');
      if (prey) {
        prey.tempForage += 2;
        if (!p.scorchedChargeUids) p.scorchedChargeUids = [];
        if (!p.scorchedChargeUids.includes(prey.uid)) p.scorchedChargeUids.push(prey.uid);
        affectedUids.push(prey.uid);
        subtitle = `${CARDS[prey.defId].name} +2F Dusk (+1B on Niche win!)`;
      }
      break;
    }

    case 'sirocco_break': {
      const mode = action.mode ?? (state.activeWeather.length > 0 && state.activeWeather[0].owner !== pid ? 2 : 1);
      if (mode === 1) {
        const f =
          opp.board.find(u => u.uid === action.targetUid && isFloraUnit(u) && !u.stressed && !deps.isWeatheredDef(deps.cardDef(u.defId))) ??
          opp.board.find(u => isFloraUnit(u) && !u.stressed && !deps.isWeatheredDef(deps.cardDef(u.defId)));
        if (f) {
          deps.parchPlant(state, f, 'Sirocco Break');
          affectedUids.push(f.uid);
          subtitle = `Parched rival ${CARDS[f.defId]?.name ?? 'Flora'}`;
        }
      } else {
        const pred =
          p.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Predator') ??
          p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Predator');
        if (pred) {
          pred.tempThreat += 1;
          affectedUids.push(pred.uid);
        }
        const evap = deps.evaporateActiveWeather(state, pid);
        subtitle = `${pred ? `${CARDS[pred.defId].name} +1T` : 'Sirocco Break'}${evap ? ' & Evaporated Weather!' : ''}`;
      }
      break;
    }

    case 'sunburn_barrage': {
      const f =
        opp.board.find(u => u.uid === action.targetUid && isFloraUnit(u) && !u.stressed && !deps.isWeatheredDef(deps.cardDef(u.defId))) ??
        opp.board.find(u => isFloraUnit(u) && !u.stressed && !deps.isWeatheredDef(deps.cardDef(u.defId)));
      if (f) {
        deps.parchPlant(state, f, 'Sunburn Barrage');
        affectedUids.push(f.uid);
      }
      if (opp.board.some(u => isCreatureUnit(u) && u.stressed)) {
        deps.awardBiomass(state, pid, 1, 'Sunburn Barrage');
        biomassDelta = { player: pid, amount: 1, reason: 'Sunburn Barrage' };
        subtitle = `Parched Flora & burned +1 Biomass (Stressed rival Creature)!`;
      } else {
        subtitle = `Parched rival ${f ? CARDS[f.defId]?.name : 'Flora'}`;
      }
      break;
    }

    case 'pyroclastic_surge': {
      const f = opp.board.find(u => isFloraUnit(u) && !u.stressed && !deps.isWeatheredDef(deps.cardDef(u.defId)));
      if (f) {
        deps.parchPlant(state, f, 'Pyroclastic Surge');
        affectedUids.push(f.uid);
      }
      const burn = Math.min(2, opp.board.filter(u => isCreatureUnit(u) && u.stressed).length);
      if (burn > 0) {
        deps.awardBiomass(state, pid, burn, 'Pyroclastic Surge');
        biomassDelta = { player: pid, amount: burn, reason: 'Pyroclastic Surge' };
      }
      subtitle = `Parched rival Flora${burn > 0 ? ` & seared +${burn} Biomass!` : ''}`;
      break;
    }

    case 'hoarfrost_shell': {
      const mode = action.mode ?? 1;
      if (mode === 1) {
        const prey =
          p.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey') ??
          p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone !== 'home') ??
          p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey');
        if (prey) {
          prey.tempForage += 1;
          prey.tempBraced = (prey.tempBraced ?? 0) + 1;
          affectedUids.push(prey.uid);
          subtitle = `${CARDS[prey.defId].name} gained +1F & Braced 1`;
        }
      } else {
        const t = findCleanse(true);
        if (t) {
          t.stressed = false;
          t.duskStressedSkipNextDawn = false;
          affectedUids.push(t.uid);
          subtitle = `Cleansed Sheltered ${CARDS[t.defId].name}`;
        }
      }
      break;
    }

    case 'glacier_seal': {
      const unlocked = state.activeNiches.filter(id => !deps.isNicheLocked(state, id));
      const emptyNid =
        (action.targetNicheId && unlocked.includes(action.targetNicheId) && isNicheEmpty(action.targetNicheId) ? action.targetNicheId : null) ??
        unlocked.find(id => isNicheEmpty(id));
      if (action.mode === 1 && unlocked.length >= 2 && emptyNid) {
        state.lockedNiches.push(emptyNid);
        subtitle = `Sealed empty ${getNicheDef(state, emptyNid)?.name ?? emptyNid}!`;
      } else {
        const oppFlora =
          opp.board.find(u => u.uid === action.targetUid && isFloraUnit(u) && !u.stressed && !u.exerted) ??
          opp.board.find(u => isFloraUnit(u) && !u.stressed && !u.exerted);
        if (oppFlora) {
          oppFlora.frozenThisGen = true;
          affectedUids.push(oppFlora.uid);
        }
        const lingered = deps.canLingerWeather(state) && state.activeWeather[0]?.owner === pid ? deps.lingerActiveWeather(state, pid) : false;
        subtitle = `${oppFlora ? `Froze rival ${CARDS[oppFlora.defId]?.name}` : 'Chilled the board'}${lingered ? ' & Lingered Weather!' : ''}`;
      }
      break;
    }

    case 'still_of_winter': {
      if (action.mode === 1 && deps.canLingerWeather(state)) {
        deps.lingerActiveWeather(state, pid);
        deps.drawCards(state, pid, 1);
        subtitle = 'Lingered fading Weather & drew 1 card!';
      } else {
        const nid = action.targetNicheId ?? state.activeNiches.find(id => !deps.isNicheLocked(state, id));
        if (nid) {
          if (!state.nichePoolReductions) state.nichePoolReductions = {};
          state.nichePoolReductions[nid] = (state.nichePoolReductions[nid] ?? 0) + 1;
          const niche = getNicheDef(state, nid);
          const namedSlot = niche?.slots.find(s => s.max === 1 && !state.lockedSlots.includes(`${nid}:${s.id}`));
          if (namedSlot) state.lockedSlots.push(`${nid}:${namedSlot.id}`);
        }
        const drew = p.board.some(u => isCreatureUnit(u) && u.location.zone === 'home') ? deps.drawCards(state, pid, 1) : 0;
        subtitle = `Reduced Niche Pool by -1B & froze a Named Slot${drew > 0 ? ' · Drew 1!' : ''}`;
      }
      break;
    }

    case 'katabatic_gust': {
      if (action.mode === 1) {
        const pred =
          p.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Predator' && u.location.zone === 'niche') ??
          p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Predator' && u.location.zone === 'niche');
        if (pred) {
          pred.tempClashThreat = (pred.tempClashThreat ?? 0) + 1;
          pred.tempClashStress = true;
          affectedUids.push(pred.uid);
          subtitle = `${CARDS[pred.defId].name} gained +1 Clash-T & Clash-Stress!`;
        }
      } else {
        const nid =
          action.targetNicheId ??
          state.activeNiches.find(id => p.board.some(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone === 'niche' && u.location.nicheId === id));
        let count = 0;
        if (nid) {
          const preyHere = p.board
            .filter(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone === 'niche' && u.location.nicheId === nid)
            .slice(0, 2);
          for (const pr of preyHere) {
            if (deps.getBracedValue(pr) < 3) pr.tempBraced = (pr.tempBraced ?? 0) + 1;
            affectedUids.push(pr.uid);
            count++;
          }
        }
        const drew = p.board.some(u => isCreatureUnit(u) && deps.isWeatheredDef(deps.cardDef(u.defId))) ? deps.drawCards(state, pid, 1) : 0;
        subtitle = `Granted Braced 1 to ${count} Prey${drew > 0 ? ' · Weathered Draw 1!' : ''}`;
      }
      break;
    }

    case 'glacial_avalanche': {
      const nid =
        action.targetNicheId ??
        state.activeNiches.find(id => opp.board.some(u => isCreatureUnit(u) && u.location.zone === 'niche' && u.location.nicheId === id)) ??
        state.activeNiches[0];
      if (nid) {
        const oppPred = opp.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Predator' && u.location.zone === 'niche' && u.location.nicheId === nid);
        if (oppPred) {
          const res = deps.applyStressDetailed(state, oppPred, 'Glacial Avalanche', true);
          affectedUids.push(oppPred.uid);
          if (res.applied) stressedUids.push(oppPred.uid);
        }
        for (const oppPrey of opp.board) {
          if (isCreatureUnit(oppPrey) && CARDS[oppPrey.defId]?.kind === 'Prey' && oppPrey.location.zone === 'niche' && oppPrey.location.nicheId === nid && !deps.isWeatheredDef(deps.cardDef(oppPrey.defId))) {
            oppPrey.tempForageFloorOnePenalty = (oppPrey.tempForageFloorOnePenalty ?? 0) + 2;
            affectedUids.push(oppPrey.uid);
          }
        }
      }
      if (deps.canLingerWeather(state) && state.activeWeather[0]?.owner === pid) {
        deps.lingerActiveWeather(state, pid);
      }
      subtitle = `Avalanche battered ${nid ? getNicheDef(state, nid)?.name : 'Niche'} (Stressed Pred & -2F non-Weathered Prey)!`;
      break;
    }

    case 'dry_season_brushfire': {
      let didBurst = false;
      if (action.thermalBurstFloraUid) {
        const f = p.board.find(u => u.uid === action.thermalBurstFloraUid && isFloraUnit(u) && !u.stressed);
        if (f) {
          f.stressed = true;
          f.parched = false;
          affectedUids.push(f.uid);
          stressedUids.push(f.uid);
          notifyFriendlyFloraStressed(state, pid, deps.addLog);
          deps.purgeParasitesOnHost(state, pid, f.uid, 'Dry-Season Brushfire');
          didBurst = true;
        }
      }
      const m1 = didBurst || action.mode === 1;
      const m2 = didBurst || action.mode !== 1;
      if (m1) {
        deps.evaporateActiveWeather(state, pid);
        performRummage(state, pid, deps.drawCards, deps.addLog);
      }
      if (m2) {
        const nid = action.targetNicheId ?? state.activeNiches[0];
        if (nid) {
          for (const u of p.board) {
            if (isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone === 'niche' && u.location.nicheId === nid) {
              u.tempForage += 1;
              affectedUids.push(u.uid);
            }
          }
        }
        if (state.activeWeather.length === 0 && countHealthyFlora(state, pid) >= 4) {
          deps.drawCards(state, pid, 1);
        }
      }
      subtitle = didBurst ? 'Thermal Burst: Evaporated, Rummaged, & +1F to Niche Prey!' : m1 ? 'Evaporated Weather & Rummaged 1' : '+1F to Niche Prey!';
      break;
    }

    case 'floodplain_surge': {
      performScout(state, pid, 1, deps.addLog);
      if (action.mode === 1) {
        const readyPrey = p.board
          .filter(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && deps.isOrganismActive(state, u) && !u.acclimating && u.location.zone === 'home' && !CARDS[u.defId].keywords.includes('Ambush'))
          .slice(0, 2);
        for (const pr of readyPrey) {
          pr.tempDrift = true;
          pr.location = { zone: 'drift' };
          p.committedToCurrentsThisGen = true;
          triggerReefSanctuaryCommit(state, pid, deps.addLog);
          affectedUids.push(pr.uid);
        }
        subtitle = `Scouted 1 & Drifted ${readyPrey.length} Prey into Currents!`;
      } else {
        const t = findCleanse();
        if (t) {
          t.stressed = false;
          t.duskStressedSkipNextDawn = false;
          if (CARDS[t.defId]?.kind === 'Prey') t.tempNomadic = true;
          affectedUids.push(t.uid);
          subtitle = `Scouted 1 & Cleansed ${CARDS[t.defId].name}`;
        }
      }
      break;
    }

    case 'winter_timberline': {
      const both = countHealthyFlora(state, pid) >= 4 || state.initiative === pid;
      const m1 = both || action.mode === 1;
      const m2 = both || action.mode !== 1;
      const nid = action.targetNicheId ?? state.activeNiches.find(id => p.board.some(u => isCreatureUnit(u) && u.location.zone === 'niche' && u.location.nicheId === id));
      if (m1 && nid) {
        const preyHere = p.board.filter(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone === 'niche' && u.location.nicheId === nid);
        if (preyHere[0]) {
          const cur = deps.getBracedValue(preyHere[0]);
          if (cur < 2) preyHere[0].tempBraced = (preyHere[0].tempBraced ?? 0) + (2 - cur);
          affectedUids.push(preyHere[0].uid);
          for (const ally of preyHere.slice(1)) {
            ally.tempForage += 1;
            affectedUids.push(ally.uid);
          }
        }
      }
      if (m2) {
        if (nid) {
          for (const pred of p.board) {
            if (isCreatureUnit(pred) && CARDS[pred.defId]?.kind === 'Predator' && pred.location.zone === 'niche' && pred.location.nicheId === nid) {
              pred.tempClashThreat = (pred.tempClashThreat ?? 0) + 1;
              affectedUids.push(pred.uid);
            }
          }
        }
        if (deps.canLingerWeather(state) && state.activeWeather[0]?.owner === pid) {
          deps.lingerActiveWeather(state, pid);
        }
      }
      subtitle = both ? 'Entwined: Braced 2 + Allies +1F + Clash-T & Linger!' : m1 ? 'Braced 2 + Allies +1F' : '+1 Clash-T & Linger!';
      break;
    }

    case 'mycorrhizal_bloom': {
      if (action.mode === 1) {
        const sac =
          p.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey') ??
          p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey');
        if (sac) {
          const asp: Aspect = p.board.filter(u => isFloraUnit(u) && CARDS[u.defId]?.aspects.includes('U')).length < 2 ? 'U' : 'V';
          deps.killCreature(state, pid, sac.uid, 'Mycorrhizal Bloom', false);
          spawnFodderToken(state, pid, deps.makeUid, { reclaimedAspect: asp, exerted: true });
          subtitle = `Sacrificed ${CARDS[sac.defId].name} → Reclaimed ${asp} Flora!`;
        }
      } else {
        const nid = action.targetNicheId ?? state.activeNiches.find(id => p.board.some(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone === 'niche' && u.location.nicheId === id)) ?? state.activeNiches[0];
        if (nid && exileFromSharedDiscard(state, pid, 1)) {
          for (const u of p.board) {
            if (isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && u.location.zone === 'niche' && u.location.nicheId === nid) {
              u.tempForage += 1;
              affectedUids.push(u.uid);
            }
          }
          if (!p.mycorrhizalBloomNicheIds) p.mycorrhizalBloomNicheIds = [];
          if (!p.mycorrhizalBloomNicheIds.includes(nid)) p.mycorrhizalBloomNicheIds.push(nid);
          deps.drawCards(state, pid, 1);
          subtitle = `Exiled 1 · +1F Niche Prey, Drew 1, & +1B on ≥2-Prey win!`;
        }
      }
      break;
    }

    case 'flash_flood': {
      const mode = action.mode ?? 1;
      if (mode === 1) {
        if (state.activeWeather.length > 0 && state.activeWeather[0].owner !== pid) {
          deps.evaporateActiveWeather(state, pid);
          subtitle = 'Evaporated opposing Weather!';
        } else {
          deps.flushForecastWeather(state);
          subtitle = 'Flushed the Forecast!';
        }
      } else if (mode === 2) {
        const t =
          opp.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && deps.canBounceUnit(state, oppPid, u.uid)) ??
          opp.board.find(u => isCreatureUnit(u) && (u.stressed || u.location.zone !== 'home') && deps.canBounceUnit(state, oppPid, u.uid));
        if (t) {
          const idx = opp.board.findIndex(u => u.uid === t.uid);
          if (idx !== -1) {
            opp.board.splice(idx, 1);
            if (!t.isWanderingToken) opp.hand.push(t.defId);
            deps.syncConstructedNiches(state);
            subtitle = `Bounced ${CARDS[t.defId].name} to hand!`;
          }
        }
      } else {
        let moved = 0;
        for (const pr of p.board) {
          if (moved >= 2) break;
          if (!isCreatureUnit(pr) || CARDS[pr.defId]?.kind !== 'Prey' || pr.location.zone !== 'home') continue;
          const nh = deps.findValidHostUids(state, pid, pr.defId, pr.uid);
          if (nh) {
            pr.hostUids = nh;
            pr.migratedThisGen = true;
            affectedUids.push(pr.uid);
            moved++;
          }
        }
        performScout(state, pid, 2, deps.addLog);
        subtitle = `Migrated ${moved} Prey & Scouted 2!`;
      }
      break;
    }

    case 'chinook_melt': {
      const mode = action.mode ?? (state.activeWeather.length > 0 ? 1 : 2);
      if (mode === 1) {
        const evap = deps.evaporateActiveWeather(state, pid);
        if (evap) {
          deps.drawCards(state, pid, 1);
          subtitle = 'Evaporated Weather & drew 1 card!';
        } else {
          performRummage(state, pid, deps.drawCards, deps.addLog);
          subtitle = 'Clear Skies: Rummaged 1!';
        }
      } else {
        if (deps.canLingerWeather(state) && state.activeWeather[0]?.owner === pid) {
          deps.lingerActiveWeather(state, pid);
        } else {
          const t = findCleanse(true);
          if (t) {
            t.stressed = false;
            t.duskStressedSkipNextDawn = false;
          }
        }
        const prey = p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey');
        if (prey) {
          prey.tempBraced = (prey.tempBraced ?? 0) + 1;
          affectedUids.push(prey.uid);
        }
        subtitle = 'Protected weather/Sheltered unit & granted Braced 1!';
      }
      break;
    }

    case 'calving_glacier': {
      const both = state.initiative === pid;
      const m1 = both || action.mode === 1;
      const m2 = both || action.mode !== 1;
      if (m1) {
        const unlocked = state.activeNiches.filter(id => !deps.isNicheLocked(state, id));
        const emptyNid = unlocked.find(id => isNicheEmpty(id));
        if (unlocked.length >= 2 && emptyNid) state.lockedNiches.push(emptyNid);
        const prey = p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && deps.isOrganismActive(state, u) && !u.acclimating && u.location.zone === 'home');
        if (prey && state.activeNiches.some(id => !deps.isNicheLocked(state, id))) {
          prey.tempDrift = true;
          prey.location = { zone: 'drift' };
          p.committedToCurrentsThisGen = true;
          triggerReefSanctuaryCommit(state, pid, deps.addLog);
          affectedUids.push(prey.uid);
        }
      }
      if (m2) {
        const oppPrey = opp.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey' && (u.stressed || u.location.zone !== 'home') && deps.canBounceUnit(state, oppPid, u.uid));
        if (oppPrey) {
          const idx = opp.board.findIndex(u => u.uid === oppPrey.uid);
          if (idx !== -1) {
            opp.board.splice(idx, 1);
            if (opp.hand.length < 9) opp.hand.push(oppPrey.defId);
            else opp.discardPile.push(oppPrey.defId);
          }
        }
        performScout(state, pid, 2, deps.addLog);
      }
      deps.syncConstructedNiches(state);
      subtitle = both ? 'Initiative Entwine: Sealed/Drifted + Bounced & Scouted 2!' : m1 ? 'Sealed empty Niche & Drifted Prey' : 'Bounced rival Prey & Scouted 2';
      break;
    }

    case 'whale_fall': {
      const sac =
        p.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && !u.isWanderingToken) ??
        p.board.filter(u => isCreatureUnit(u) && !u.isWanderingToken).sort((a, b) => CARDS[a.defId].manaCost - CARDS[b.defId].manaCost)[0];
      if (sac) {
        const sName = CARDS[sac.defId].name;
        deps.killCreature(state, pid, sac.uid, 'Whale Fall', false);
        performScout(state, pid, 2, deps.addLog);
        deps.drawCards(state, pid, 2);
        const allyPrey = p.board.find(u => isCreatureUnit(u) && CARDS[u.defId]?.kind === 'Prey');
        if (allyPrey) {
          allyPrey.tempForage += 2;
          affectedUids.push(allyPrey.uid);
        }
        p.whalesFallInterceptionPending = true;
        subtitle = `Sacrificed ${sName} → Scout 2, Draw 2${allyPrey ? `, & +2F to ${CARDS[allyPrey.defId].name}` : ''}!`;
      }
      break;
    }

    case 'permafrost_entombment': {
      if (action.mode === 2) {
        const sac =
          p.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && !u.isWanderingToken) ??
          p.board.filter(u => isCreatureUnit(u) && !u.isWanderingToken).sort((a, b) => CARDS[a.defId].manaCost - CARDS[b.defId].manaCost)[0];
        if (sac) {
          const sName = CARDS[sac.defId].name;
          deps.killCreature(state, pid, sac.uid, 'Permafrost Entombment', false);
          deps.drawCards(state, pid, 2);
          subtitle = `Sacrificed ${sName} → Drew 2 cards!`;
        }
      } else {
        const target =
          opp.board.find(u => u.uid === action.targetUid && isCreatureUnit(u) && (u.stressed || u.location.zone !== 'home')) ??
          opp.board
            .filter(u => isCreatureUnit(u) && (u.stressed || u.location.zone !== 'home'))
            .sort((a, b) => ((b.stressed ? 25 : 0) + (CARDS[b.defId].threat ?? CARDS[b.defId].forage ?? 0)) - ((a.stressed ? 25 : 0) + (CARDS[a.defId].threat ?? CARDS[a.defId].forage ?? 0)))[0];
        if (target) {
          const tName = CARDS[target.defId].name;
          const res = deps.applyStressDetailed(state, target, 'Permafrost Entombment', true);
          affectedUids.push(target.uid);
          if (res.applied) stressedUids.push(target.uid);
          if (res.diedToFodder) {
            deps.drawCards(state, pid, 1);
            subtitle = `💀 Entombed & killed ${tName} → Drew 1 card!`;
          } else {
            subtitle = `Entombed & Stressed ${tName}`;
          }
        }
      }
      break;
    }
  }

  return { subtitle, affectedUids, stressedUids, biomassDelta };
}

export function resolveV15NicheBounty(
  state: GameState,
  winner: PlayerId,
  niche: NicheDef,
  deps: Pick<V15Deps, 'drawCards' | 'addLog' | 'cleanseOneOrganism' | 'makeUid' | 'flushForecastWeather' | 'otherPlayer'>
): string {
  const player = state.players[winner];
  const opp = state.players[deps.otherPlayer(winner)];
  switch (niche.bountyKey) {
    case 'momentum_boon_g3':
      player.pendingMomentumBoonGen = state.generation + 1;
      return 'Gen 3 Momentum Boon (+1F/+1T on first Niche Creature)';
    case 'rummage_1_impulse_g3': {
      performRummage(state, winner, deps.drawCards, deps.addLog);
      if (player.drawPile.length > 0) {
        const imp = player.drawPile.pop()!;
        player.impulseCardId = imp;
        player.impulseExpiresGen = state.generation + 1;
        return `Rummaged 1 · Impulse ${CARDS[imp]?.name ?? imp} (playable Gen ${state.generation + 1})`;
      }
      return 'Rummaged 1';
    }
    case 'scout_1_bank_1c':
      performScout(state, winner, 1, deps.addLog);
      player.pendingBonusDawnMana = (player.pendingBonusDawnMana ?? 0) + 1;
      return 'Scout 1 · Bank +1C next Dawn';
    case 'cleanse_1_or_scout_1': {
      const cleaned = deps.cleanseOneOrganism(state, winner);
      if (cleaned) return cleaned;
      performScout(state, winner, 1, deps.addLog);
      return 'Scout 1 (no stressed unit)';
    }
    case 'draw_1':
    case 'bonus_draw_1':
      player.pendingBonusDawnDraw += 1;
      return '+1 Bonus Dawn Draw';
    case 'cleanse_1_scout_1': {
      const cleaned = deps.cleanseOneOrganism(state, winner);
      performScout(state, winner, 1, deps.addLog);
      return cleaned ? `${cleaned} · Scout 1` : 'Scout 1';
    }
    case 'gain_fodder':
      spawnFodderToken(state, winner, deps.makeUid);
      return '+1 Fodder token (0E · 1◇)';
    case 'wandering_pred_2t':
      player.pendingWanderingPredatorThreat = Math.max(player.pendingWanderingPredatorThreat ?? 0, 2);
      return 'Next Dawn: 2T Wandering Predator token';
    case 'seize_initiative_draw_1':
      player.pendingSeizeInitiative = true;
      player.pendingBonusDawnDraw += 1;
      return 'Seize Initiative next Gen · +1 Bonus Dawn Draw';
    case 'fodder_or_peat': {
      const floraCount = countHealthyFlora(state, winner);
      const wantPeat = floraCount < 4;
      spawnFodderToken(state, winner, deps.makeUid, wantPeat ? { isPeat: true, exerted: true } : undefined);
      return wantPeat ? '+1 Peat token (+1C, enters Exerted)' : '+1 Fodder token (0E · 1◇)';
    }
    case 'wandering_pred_3t':
      player.pendingWanderingPredatorThreat = Math.max(player.pendingWanderingPredatorThreat ?? 0, 3);
      return 'Next Dawn: 3T Apex Wandering Predator token';
    case 'reclaim_discard': {
      const cands = player.discardPile
        .map((cid, i) => ({ cid, i, d: CARDS[cid] }))
        .filter(x => x.d && !x.d.keywords.includes('Invasive'))
        .sort((a, b) => (b.d.tier * 10 + b.d.manaCost * 3) - (a.d.tier * 10 + a.d.manaCost * 3));
      if (cands[0] && player.hand.length < 9) {
        const [rec] = player.discardPile.splice(cands[0].i, 1);
        player.hand.push(rec);
        return `Reclaimed ${CARDS[rec].name} from Discard`;
      }
      performScout(state, winner, 2, deps.addLog);
      player.pendingBonusDawnDraw += 1;
      return 'Scout 2 · +1 Bonus Dawn Draw';
    }
    case 'scout_2_draw_1_trailing_cleanse': {
      performScout(state, winner, 2, deps.addLog);
      player.pendingBonusDawnDraw += 1;
      if (player.biomass < opp.biomass) {
        const cleaned = deps.cleanseOneOrganism(state, winner);
        if (cleaned) return `Scout 2 · +1 Dawn Draw · Trailing ${cleaned}`;
      }
      return 'Scout 2 · +1 Bonus Dawn Draw';
    }
    case 'bank_2c_flush': {
      player.pendingBonusDawnMana = (player.pendingBonusDawnMana ?? 0) + 2;
      const flushed = deps.flushForecastWeather(state);
      return flushed ? 'Bank +2C next Dawn · Flushed Forecast' : 'Bank +2C next Dawn';
    }
    case 'bonus_energy_1':
      player.pendingBonusDawnMana = (player.pendingBonusDawnMana ?? 0) + 1;
      return 'Bank +1C Energy next Dawn';
    case 'biomass_only':
      return '';
  }
}
