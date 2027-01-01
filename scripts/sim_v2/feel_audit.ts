import { writeFileSync } from 'node:fs';
import { assignDriftHeuristic, chooseHeuristicAction } from './ai';
import { CARDS_V2 } from './cards';
import { BIOME_DECKS } from './decks';
import {
  applyAction,
  canBounceTarget,
  canUnitCommit,
  createSimGame,
  findEnergyPayment,
  findHostAssignment,
  getEffectiveCardCost,
  getUnitKind,
  isCreature,
  isFlora,
  isInvasive,
  otherPlayer,
  resolveDusk,
  type SimAction,
} from './engine';
import type { Aspect, BiomeDeckDef, GameState, PlayerId } from './types';

const GAMES_PER_SIDE = 10; // 45 matchups * 20 games = 900 games!

// Helper to count distinct meaningful legal decision options available to pid right now
function countDecisionBranches(state: GameState, pid: PlayerId): {
  totalOptions: number;
  playableCards: number;
  committableUnits: number;
  distinctTargets: number;
} {
  const p = state.players[pid];
  const unlockedNiches = state.activeNiches.filter(n => !n.sealed);
  let playableCards = 0;
  const seen = new Set<string>();
  const candidates = p.impulseCardId ? [p.impulseCardId, ...p.hand] : p.hand;
  for (const cid of candidates) {
    if (seen.has(cid)) continue;
    seen.add(cid);
    const def = CARDS_V2[cid];
    if (!def) continue;
    if (def.kind === 'Flora') {
      if (p.plantsPlayedThisGen === 0 && findEnergyPayment(state, pid, def.cost, def.pips)) {
        playableCards++;
      }
    } else if (def.kind === 'Prey' || def.kind === 'Predator') {
      const cost = getEffectiveCardCost(state, def, pid);
      if (findEnergyPayment(state, pid, cost, def.pips)) {
        if (findHostAssignment(state, pid, def) !== null) {
          playableCards++;
        } else if (def.keywords.includes('Displace') || def.keywords.includes('Apex Displace')) {
          const canDisp = p.board.some(
            u =>
              u.location.kind === 'home' &&
              getUnitKind(u) === def.kind &&
              !isInvasive(u) &&
              findHostAssignment(state, pid, def, u.uid) !== null
          );
          if (canDisp) playableCards++;
        }
      }
    } else {
      if (findEnergyPayment(state, pid, def.cost, def.pips)) {
        playableCards++;
      }
    }
  }

  let committableUnits = 0;
  let distinctTargets = 0;
  if (unlockedNiches.length > 0) {
    for (const u of p.board) {
      if (canUnitCommit(state, u)) {
        committableUnits++;
        const def = CARDS_V2[u.defId];
        distinctTargets += unlockedNiches.length + (def.keywords.includes('Drift') || u.tempDrift ? 1 : 0);
      }
    }
  }
  const pitchOption = p.plantsPlayedThisGen === 0 && p.hand.length > 0 ? 1 : 0;
  return {
    totalOptions: playableCards + (distinctTargets > 0 ? Math.min(distinctTargets, 6) : 0) + pitchOption,
    playableCards,
    committableUnits,
    distinctTargets,
  };
}

// Categorize an action for interactivity & playstyle telemetry
const HOSTILE_INTERACTION_CARDS = new Set([
  'riptide',
  'maelstrom',
  'flash_flood',
  'calving_glacier',
  'festering_wound',
  'spore_snare',
  'reapers_toll',
  'black_spore_blight',
  'sirocco_break',
  'sunburn_barrage',
  'pyroclastic_surge',
  'glacier_seal',
  'still_of_winter',
  'glacial_avalanche',
  'cordyceps_tendril',
  'chinook_melt',
  'dry_season_brushfire',
]);

const COMBAT_TRICK_CARDS = new Set([
  'sunbreak_surge',
  'scorched_charge',
  'hoarfrost_shell',
  'morning_dew',
  'root_reclamation',
  'upwelling',
  'katabatic_gust',
  'winter_timberline',
  'mycorrhizal_bloom',
  'overgrowth_cataclysm',
  'whale_fall',
]);

interface GenLeadStats {
  gamesReached: number;
  nonTieGames: number;
  leaderWon: number;
  tiedGames: number;
  trailBy3PlusGames: number;
  trailBy3PlusWon: number;
  trailBy5PlusGames: number;
  trailBy5PlusWon: number;
  avgMarginAbs: number;
  boardLeaderNonTie: number;
  boardLeaderWon: number;
}

const genLead: Record<number, GenLeadStats> = {};
for (let g = 2; g <= 8; g++) {
  genLead[g] = {
    gamesReached: 0,
    nonTieGames: 0,
    leaderWon: 0,
    tiedGames: 0,
    trailBy3PlusGames: 0,
    trailBy3PlusWon: 0,
    trailBy5PlusGames: 0,
    trailBy5PlusWon: 0,
    avgMarginAbs: 0,
    boardLeaderNonTie: 0,
    boardLeaderWon: 0,
  };
}

interface BiomeFeelStats {
  id: string;
  name: string;
  aspects: [Aspect, Aspect];
  games: number;
  wins: number;
  draws: number;
  // Curve biomass by gen
  bioAtGen: Record<number, { sum: number; count: number }>;
  // Interaction & decision profile
  hostileCasts: number;
  combatTricks: number;
  weatherCasts: number;
  adaptationCasts: number;
  ambushPlays: number;
  driftCommits: number;
  displacePlays: number;
  peatPitches: number;
  fodderPitches: number;
  handSizeAtDawnSum: number;
  handSizeAtDawnCount: number;
  handSizeAtPassSum: number;
  handSizeAtPassCount: number;
  hellbentPassTurns: number; // hand.length <= 1 at pass
  actionsPerGenSum: number;
  playerGens: number;
  decisionBranchesSum: number;
  decisionTurns: number;
  highChoiceTurns: number; // >=3 distinct options at turn start
  zeroPlayableNonPassGens: number; // Gen 2+ where player took 0 card plays (only commit/pass)
  gen2PlusPlayerGens: number;
  comebackWinsFrom3DownAtGen4: number;
  gamesDown3AtGen4: number;
  closeLossesWithin3B: number;
  losses: number;
  topCards: Record<string, number>;
}

const biomeFeel: Record<string, BiomeFeelStats> = {};
for (const d of BIOME_DECKS) {
  biomeFeel[d.id] = {
    id: d.id,
    name: d.name,
    aspects: d.aspects,
    games: 0,
    wins: 0,
    draws: 0,
    bioAtGen: {
      2: { sum: 0, count: 0 },
      3: { sum: 0, count: 0 },
      4: { sum: 0, count: 0 },
      5: { sum: 0, count: 0 },
      6: { sum: 0, count: 0 },
      7: { sum: 0, count: 0 },
      8: { sum: 0, count: 0 },
    },
    hostileCasts: 0,
    combatTricks: 0,
    weatherCasts: 0,
    adaptationCasts: 0,
    ambushPlays: 0,
    driftCommits: 0,
    displacePlays: 0,
    peatPitches: 0,
    fodderPitches: 0,
    handSizeAtDawnSum: 0,
    handSizeAtDawnCount: 0,
    handSizeAtPassSum: 0,
    handSizeAtPassCount: 0,
    hellbentPassTurns: 0,
    actionsPerGenSum: 0,
    playerGens: 0,
    decisionBranchesSum: 0,
    decisionTurns: 0,
    highChoiceTurns: 0,
    zeroPlayableNonPassGens: 0,
    gen2PlusPlayerGens: 0,
    comebackWinsFrom3DownAtGen4: 0,
    gamesDown3AtGen4: 0,
    closeLossesWithin3B: 0,
    losses: 0,
    topCards: {},
  };
}

// Global tension & interactivity metrics
let totalGames = 0;
let totalLeadChanges = 0;
let gamesWithLeadChange = 0;
let finalMarginBuckets = { m0_2: 0, m3_5: 0, m6_9: 0, m10plus: 0 };
let loserGe20B = 0;
let loserGe22B = 0;
let finalMarginSum = 0;

let totalUnlockedNiches = 0;
let contestedNiches = 0;
let uncontestedNiches = 0;
let emptyNiches = 0;
let nichesWithPredator = 0;
let nichesWithPredClash = 0;
let nichesWithBothPlayersPrey = 0;
let multiNichePlayerGens = 0;
let splitAcrossMultiNiches = 0;
let weatherActivePlayerGens = 0;
let weatherContestedGames = 0; // both players cast at least 1 weather
let gamesWithPredClash = 0;

// Matchup matrix
const h2h: Record<string, Record<string, { wins: number; draws: number; games: number; marginSum: number }>> = {};
for (const a of BIOME_DECKS) {
  h2h[a.id] = {};
  for (const b of BIOME_DECKS) {
    h2h[a.id][b.id] = { wins: 0, draws: 0, games: 0, marginSum: 0 };
  }
}

// Sampled detailed human-readable match logs (5 juicy matchups covering all 10 Biomes!)
const samplePairs: [number, number][] = [
  [0, 1], // V+A Savanna vs V+Q Wetland
  [2, 3], // V+F Boreal Taiga vs V+U Understory
  [4, 5], // A+Q Tidal Oasis vs A+F Alpine Steppe
  [6, 7], // A+U Nocturnal Desert vs Q+F Polar Sea
  [8, 9], // Q+U Abyssal Trench vs F+U Permafrost Cavern
];
const sampleLogs: string[] = [];

function runInstrumentedGame(
  deckA: BiomeDeckDef,
  deckB: BiomeDeckDef,
  seed: number,
  recordTrace = false
): void {
  const state = createSimGame(deckA, deckB, seed);
  const bf1 = biomeFeel[deckA.id];
  const bf2 = biomeFeel[deckB.id];
  const bfByPid: Record<PlayerId, BiomeFeelStats> = { p1: bf1, p2: bf2 };

  const trace: string[] = [];
  if (recordTrace) {
    trace.push(`### Sample Match: **${deckA.name}** (P1) vs. **${deckB.name}** (P2) *(Seed ${seed})*`);
    trace.push('');
  }

  let currentGen = 1;
  let actionsInGen: Record<PlayerId, number> = { p1: 0, p2: 0 };
  let cardPlaysInGen: Record<PlayerId, number> = { p1: 0, p2: 0 };
  let dawnRecordedGen = 0;

  // Track per-gen snapshots AFTER Dusk (end of gen K)
  const bioSnapshotAfterGen: Record<number, { p1: number; p2: number; boardP1: number; boardP2: number }> = {};
  let prevLeader: PlayerId | null = null;
  let leadChanges = 0;
  let weatherCasters = new Set<PlayerId>();
  let hadPredClash = false;

  const recordDawnStats = () => {
    if (dawnRecordedGen === state.generation) return;
    dawnRecordedGen = state.generation;
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      const bf = bfByPid[pid];
      bf.handSizeAtDawnSum += state.players[pid].hand.length;
      bf.handSizeAtDawnCount++;
    }
    if (state.activeWeather !== null) weatherActivePlayerGens++;
    if (recordTrace) {
      const wStr = state.activeWeather ? ` · Weather: **${CARDS_V2[state.activeWeather.defId].name}**` : '';
      const fStr = state.forecastWeather ? ` (Forecast: ${CARDS_V2[state.forecastWeather.defId].name})` : '';
      const nStr =
        state.activeNiches.length > 0
          ? state.activeNiches.map(n => `${n.name} (${n.biomassPool}B)`).join(', ')
          : 'None';
      trace.push(
        `- **Gen ${state.generation}** *(Init: ${state.initiative.toUpperCase()} · Score ${state.players.p1.biomass}–${state.players.p2.biomass}${wStr}${fStr} · Niches: ${nStr})*`
      );
    }
  };

  let safety = 0;
  while (state.winner === null && safety < 4000) {
    safety++;
    recordDawnStats();

    const p1 = state.players.p1;
    const p2 = state.players.p2;

    if (p1.passed && p2.passed) {
      // Inspect board state RIGHT BEFORE Dusk resolves!
      const unlocked = state.activeNiches.filter(n => !n.sealed);
      for (const n of unlocked) {
        totalUnlockedNiches++;
        const p1Prey = p1.board.filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche' && u.location.nicheId === n.id);
        const p2Prey = p2.board.filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && u.location.kind === 'niche' && u.location.nicheId === n.id);
        const p1Pred = p1.board.filter(u => getUnitKind(u) === 'Predator' && u.location.kind === 'niche' && u.location.nicheId === n.id);
        const p2Pred = p2.board.filter(u => getUnitKind(u) === 'Predator' && u.location.kind === 'niche' && u.location.nicheId === n.id);
        const p1Has = p1Prey.length + p1Pred.length > 0;
        const p2Has = p2Prey.length + p2Pred.length > 0;
        if (p1Has && p2Has) contestedNiches++;
        else if (p1Has || p2Has) uncontestedNiches++;
        else emptyNiches++;
        if (p1Prey.length > 0 && p2Prey.length > 0) nichesWithBothPlayersPrey++;
        if (p1Pred.length > 0 || p2Pred.length > 0) nichesWithPredator++;
        if (p1Pred.length > 0 && p2Pred.length > 0) {
          nichesWithPredClash++;
          hadPredClash = true;
        }
      }

      if (unlocked.length >= 2) {
        for (const pid of ['p1', 'p2'] as PlayerId[]) {
          const nSet = new Set<string>();
          for (const u of state.players[pid].board) {
            if (u.location.kind === 'niche') nSet.add(u.location.nicheId);
          }
          if (nSet.size > 0) {
            multiNichePlayerGens++;
            if (nSet.size >= 2) splitAcrossMultiNiches++;
          }
        }
      }

      // Per-gen action & hand-at-pass tallies
      for (const pid of ['p1', 'p2'] as PlayerId[]) {
        const bf = bfByPid[pid];
        bf.actionsPerGenSum += actionsInGen[pid];
        bf.playerGens++;
        bf.handSizeAtPassSum += state.players[pid].hand.length;
        bf.handSizeAtPassCount++;
        if (state.players[pid].hand.length <= 1) bf.hellbentPassTurns++;
        if (currentGen >= 2) {
          bf.gen2PlusPlayerGens++;
          if (cardPlaysInGen[pid] === 0) bf.zeroPlayableNonPassGens++;
        }
      }

      const preBio1 = p1.biomass;
      const preBio2 = p2.biomass;
      const resolvingGen = currentGen;

      resolveDusk(state, assignDriftHeuristic);

      // Snapshot post-Dusk biomass & board strength
      const boardVal = (pid: PlayerId) =>
        state.players[pid].board
          .filter(u => isCreature(u) && !isInvasive(u) && !u.stressed)
          .reduce((s, u) => s + (CARDS_V2[u.defId].forage ?? CARDS_V2[u.defId].threat ?? 1), 0);

      bioSnapshotAfterGen[resolvingGen] = {
        p1: state.players.p1.biomass,
        p2: state.players.p2.biomass,
        boardP1: boardVal('p1'),
        boardP2: boardVal('p2'),
      };

      if (resolvingGen >= 2) {
        const curLeader: PlayerId | null =
          state.players.p1.biomass > state.players.p2.biomass
            ? 'p1'
            : state.players.p2.biomass > state.players.p1.biomass
            ? 'p2'
            : null;
        if (curLeader !== null) {
          if (prevLeader !== null && curLeader !== prevLeader) {
            leadChanges++;
          }
          prevLeader = curLeader;
        }
      }

      if (recordTrace) {
        const d1 = state.players.p1.biomass - preBio1;
        const d2 = state.players.p2.biomass - preBio2;
        trace.push(
          `  - *Dusk Gen ${resolvingGen}*: P1 **+${d1}B** (→ ${state.players.p1.biomass}B) · P2 **+${d2}B** (→ ${state.players.p2.biomass}B)`
        );
      }

      currentGen = state.generation;
      actionsInGen = { p1: 0, p2: 0 };
      cardPlaysInGen = { p1: 0, p2: 0 };
      continue;
    }

    let pid = state.activePlayer;
    if (state.players[pid].passed) {
      pid = otherPlayer(pid);
      state.activePlayer = pid;
    }

    // Measure decision richness at the player's first decision in each turn
    const bf = bfByPid[pid];
    if (actionsInGen[pid] === 0 && currentGen >= 2) {
      const dec = countDecisionBranches(state, pid);
      bf.decisionBranchesSum += dec.totalOptions;
      bf.decisionTurns++;
      if (dec.totalOptions >= 3) bf.highChoiceTurns++;
    }

    const action = chooseHeuristicAction(state, pid);
    const ok = applyAction(state, pid, action);
    if (!ok) {
      applyAction(state, pid, { type: 'pass' });
    } else if (action.type !== 'pass') {
      actionsInGen[pid]++;
      if (
        action.type === 'play_flora' ||
        action.type === 'pitch_flora' ||
        action.type === 'play_creature' ||
        action.type === 'play_phenomenon'
      ) {
        cardPlaysInGen[pid]++;
      }
      if (action.type === 'pitch_flora') {
        if (action.tokenKind === 'peat') bf.peatPitches++;
        else bf.fodderPitches++;
      } else if (action.type === 'play_creature') {
        const def = CARDS_V2[action.cardId];
        bf.topCards[action.cardId] = (bf.topCards[action.cardId] ?? 0) + 1;
        if (action.ambushNicheId) bf.ambushPlays++;
        if (action.displaceUid) bf.displacePlays++;
        if (HOSTILE_INTERACTION_CARDS.has(action.cardId)) bf.hostileCasts++;
        if (recordTrace) {
          const tag = action.ambushNicheId ? ' [Ambush]' : action.displaceUid ? ' [Displace]' : '';
          trace.push(`  - ${pid.toUpperCase()} plays **${def.name}**${tag}`);
        }
      } else if (action.type === 'play_phenomenon') {
        const def = CARDS_V2[action.cardId];
        bf.topCards[action.cardId] = (bf.topCards[action.cardId] ?? 0) + 1;
        if (def.kind === 'Weather') {
          bf.weatherCasts++;
          weatherCasters.add(pid);
        }
        if (def.kind === 'Adaptation') bf.adaptationCasts++;
        if (HOSTILE_INTERACTION_CARDS.has(action.cardId)) bf.hostileCasts++;
        if (COMBAT_TRICK_CARDS.has(action.cardId)) bf.combatTricks++;
        if (recordTrace) {
          trace.push(`  - ${pid.toUpperCase()} casts *${def.name}* (${def.kind})`);
        }
      } else if (action.type === 'commit_unit') {
        if (action.target === 'currents') bf.driftCommits++;
      }
    }

    const nextPid = otherPlayer(pid);
    state.activePlayer = state.players[nextPid].passed ? pid : nextPid;
  }

  const w = state.winner ?? (state.players.p1.biomass > state.players.p2.biomass ? 'p1' : state.players.p2.biomass > state.players.p1.biomass ? 'p2' : 'draw');
  totalGames++;
  if (weatherCasters.size === 2) weatherContestedGames++;
  if (hadPredClash) gamesWithPredClash++;
  totalLeadChanges += leadChanges;
  if (leadChanges > 0) gamesWithLeadChange++;

  const b1 = state.players.p1.biomass;
  const b2 = state.players.p2.biomass;
  const margin = Math.abs(b1 - b2);
  const loserB = Math.min(b1, b2);
  finalMarginSum += margin;
  if (margin <= 2) finalMarginBuckets.m0_2++;
  else if (margin <= 5) finalMarginBuckets.m3_5++;
  else if (margin <= 9) finalMarginBuckets.m6_9++;
  else finalMarginBuckets.m10plus++;
  if (loserB >= 20) loserGe20B++;
  if (loserB >= 22) loserGe22B++;

  // Record per-Biome curve & game results
  bf1.games++;
  bf2.games++;
  h2h[deckA.id][deckB.id].games++;
  h2h[deckB.id][deckA.id].games++;
  h2h[deckA.id][deckB.id].marginSum += b1 - b2;
  h2h[deckB.id][deckA.id].marginSum += b2 - b1;

  if (w === 'p1') {
    bf1.wins++;
    bf2.losses++;
    h2h[deckA.id][deckB.id].wins++;
    if (margin <= 3) bf2.closeLossesWithin3B++;
  } else if (w === 'p2') {
    bf2.wins++;
    bf1.losses++;
    h2h[deckB.id][deckA.id].wins++;
    if (margin <= 3) bf1.closeLossesWithin3B++;
  } else {
    bf1.draws++;
    bf2.draws++;
    h2h[deckA.id][deckB.id].draws++;
    h2h[deckB.id][deckA.id].draws++;
  }

  for (let g = 2; g <= 8; g++) {
    const snap = bioSnapshotAfterGen[g];
    if (!snap) continue;
    bf1.bioAtGen[g].sum += snap.p1;
    bf1.bioAtGen[g].count++;
    bf2.bioAtGen[g].sum += snap.p2;
    bf2.bioAtGen[g].count++;

    const gl = genLead[g];
    gl.gamesReached++;
    gl.avgMarginAbs += Math.abs(snap.p1 - snap.p2);

    if (snap.p1 === snap.p2) {
      gl.tiedGames++;
    } else {
      gl.nonTieGames++;
      const leader: PlayerId = snap.p1 > snap.p2 ? 'p1' : 'p2';
      const trailer: PlayerId = otherPlayer(leader);
      const diff = Math.abs(snap.p1 - snap.p2);
      if (w === leader) gl.leaderWon++;
      if (diff >= 3) {
        gl.trailBy3PlusGames++;
        if (w === trailer) gl.trailBy3PlusWon++;
        if (g === 4) {
          bfByPid[trailer].gamesDown3AtGen4++;
          if (w === trailer) bfByPid[trailer].comebackWinsFrom3DownAtGen4++;
        }
      }
      if (diff >= 5) {
        gl.trailBy5PlusGames++;
        if (w === trailer) gl.trailBy5PlusWon++;
      }
    }

    if (snap.boardP1 !== snap.boardP2) {
      gl.boardLeaderNonTie++;
      const bLeader: PlayerId = snap.boardP1 > snap.boardP2 ? 'p1' : 'p2';
      if (w === bLeader) gl.boardLeaderWon++;
    }
  }

  if (recordTrace) {
    trace.push('');
    trace.push(`**Result:** ${w === 'p1' ? deckA.name : w === 'p2' ? deckB.name : 'Draw'} wins on Gen ${state.generation} (**${b1}B – ${b2}B**, ${leadChanges} lead change${leadChanges === 1 ? '' : 's'}).`);
    trace.push('');
    sampleLogs.push(trace.join('\n'));
  }
}

let seed = 20270501;
for (let i = 0; i < BIOME_DECKS.length; i++) {
  for (let j = i + 1; j < BIOME_DECKS.length; j++) {
    const deckI = BIOME_DECKS[i];
    const deckJ = BIOME_DECKS[j];
    const isSample = samplePairs.some(([a, b]) => a === i && b === j);
    for (let rep = 0; rep < GAMES_PER_SIDE * 2; rep++) {
      const swap = rep >= GAMES_PER_SIDE;
      const p1Deck = swap ? deckJ : deckI;
      const p2Deck = swap ? deckI : deckJ;
      runInstrumentedGame(p1Deck, p2Deck, seed++, isSample && rep === 0);
    }
  }
}

const pct = (a: number, b: number) => (b > 0 ? `${((a / b) * 100).toFixed(1)}%` : '—');
const num = (a: number, b: number) => (b > 0 ? (a / b).toFixed(2) : '—');

const out: string[] = [];
out.push('# Biomass Accumulators `v1.4` — Gameplay Feel, Tension & Interactivity Audit (900 Games)');
out.push('');
out.push('## 1. Snowball vs. Comeback — Is the Game Decided by Turn 4?');
out.push('');
out.push('| End of Gen | Tied % | Bio Leader Win % | Board-Power Leader Win % | Avg Bio Gap | Comeback % (Down ≥3B) | Comeback % (Down ≥5B) |');
out.push('| :-: | :-: | :-: | :-: | :-: | :-: | :-: |');
for (let g = 2; g <= 7; g++) {
  const s = genLead[g];
  out.push(
    `| **Gen ${g}** | ${pct(s.tiedGames, s.gamesReached)} | **${pct(s.leaderWon, s.nonTieGames)}** | ${pct(s.boardLeaderWon, s.boardLeaderNonTie)} | ${(s.avgMarginAbs / s.gamesReached).toFixed(2)}B | ${pct(s.trailBy3PlusWon, s.trailBy3PlusGames)} *(${s.trailBy3PlusWon}/${s.trailBy3PlusGames})* | ${pct(s.trailBy5PlusWon, s.trailBy5PlusGames)} *(${s.trailBy5PlusWon}/${s.trailBy5PlusGames})* |`
  );
}
out.push('');
out.push('### Finish Closeness & Drama (900 Games)');
out.push(`- **Lead Changes:** Avg **${(totalLeadChanges / totalGames).toFixed(2)}** per game; **${pct(gamesWithLeadChange, totalGames)}** of games feature at least 1 lead change after Gen 2.`);
out.push(`- **Avg Final Biomass Margin:** **${(finalMarginSum / totalGames).toFixed(2)}B**`);
out.push(`- **Nail-Biters (\`0–2B\` margin):** **${pct(finalMarginBuckets.m0_2, totalGames)}** (${finalMarginBuckets.m0_2} games)`);
out.push(`- **Close / Competitive (\`3–5B\` margin):** **${pct(finalMarginBuckets.m3_5, totalGames)}** (${finalMarginBuckets.m3_5} games)`);
out.push(`- **Clear Wins (\`6–9B\` margin):** **${pct(finalMarginBuckets.m6_9, totalGames)}** (${finalMarginBuckets.m6_9} games)`);
out.push(`- **Blowouts (\`10+B\` margin):** **${pct(finalMarginBuckets.m10plus, totalGames)}** (${finalMarginBuckets.m10plus} games)`);
out.push(`- **Loser Still Reached \`≥20B\` / \`≥22B\`:** **${pct(loserGe20B, totalGames)}** (` + `${loserGe20B} games) / **${pct(loserGe22B, totalGames)}** (${loserGe22B} games)`);
out.push('');

out.push('## 2. Tabletop Interactivity & Niche Contestation');
out.push('');
out.push(`- **Unlocked Niches Contested by Both Players:** **${pct(contestedNiches, totalUnlockedNiches)}** (${contestedNiches}/${totalUnlockedNiches}) · Uncontested: ${pct(uncontestedNiches, totalUnlockedNiches)} · Empty: ${pct(emptyNiches, totalUnlockedNiches)}`);
out.push(`- **Niches with Both Players Committing Prey:** **${pct(nichesWithBothPlayersPrey, totalUnlockedNiches)}**`);
out.push(`- **Niches with ≥1 Predator Present:** **${pct(nichesWithPredator, totalUnlockedNiches)}** · **Head-to-Head Step-1 Predator Clashes:** **${pct(nichesWithPredClash, totalUnlockedNiches)}** of all Niches (**${pct(gamesWithPredClash, totalGames)}** of games have a Predator Clash!)`);
out.push(`- **Multi-Niche Split Rate (Gen 4+ when ≥2 Niches open):** Players split forces across ≥2 Niches on **${pct(splitAcrossMultiNiches, multiNichePlayerGens)}** of turns!`);
out.push(`- **Sky Contestation:** Weather active on **${pct(weatherActivePlayerGens, totalGames * 8.2)}** of Generations; **${pct(weatherContestedGames, totalGames)}** of games see **both** players casting Weather.`);
out.push('');

out.push('## 3. Matchup Harshness Distribution (All 45 Unique Biome Pairs)');
out.push('');
const pairs: { a: string; b: string; wr: number; avgMargin: number; record: string }[] = [];
for (let i = 0; i < BIOME_DECKS.length; i++) {
  for (let j = i + 1; j < BIOME_DECKS.length; j++) {
    const a = BIOME_DECKS[i];
    const b = BIOME_DECKS[j];
    const m = h2h[a.id][b.id];
    const wrA = ((m.wins + m.draws * 0.5) / m.games) * 100;
    const fav = wrA >= 50 ? a.name : b.name;
    const dog = wrA >= 50 ? b.name : a.name;
    const favWr = wrA >= 50 ? wrA : 100 - wrA;
    const favW = wrA >= 50 ? m.wins : m.games - m.wins - m.draws;
    const dogW = m.games - favW - m.draws;
    pairs.push({
      a: fav,
      b: dog,
      wr: favWr,
      avgMargin: Math.abs(m.marginSum / m.games),
      record: `${favW}-${dogW}-${m.draws}`,
    });
  }
}
pairs.sort((x, y) => y.wr - x.wr);
const b50_59 = pairs.filter(p => p.wr < 60).length;
const b60_69 = pairs.filter(p => p.wr >= 60 && p.wr < 70).length;
const b70_74 = pairs.filter(p => p.wr >= 70 && p.wr < 75).length;
const b75plus = pairs.filter(p => p.wr >= 75).length;
out.push(`- **Close (` + `50%–59%` + `):** **${b50_59} / 45** (${pct(b50_59, 45)})`);
out.push(`- **Favored (` + `60%–69%` + `):** **${b60_69} / 45** (${pct(b60_69, 45)})`);
out.push(`- **Sharp (` + `70%–74%` + `):** **${b70_74} / 45** (${pct(b70_74, 45)})`);
out.push(`- **Harsh (` + `≥75%` + `):** **${b75plus} / 45** (${pct(b75plus, 45)})`);
out.push('');
out.push('### Top 10 Most Lopsided Matchups (Out of 45)');
out.push('| Favorite | Underdog | Record | Fav WR | Avg Margin |');
out.push('| :--- | :--- | :-: | :-: | :-: |');
for (const p of pairs.slice(0, 10)) {
  out.push(`| **${p.a}** | ${p.b} | ${p.record} | **${p.wr.toFixed(0)}%** | +${p.avgMargin.toFixed(1)}B |`);
}
out.push('');

out.push('## 4. Per-Biome Felt Experience & Decision Telemetry (All 10 Biomes)');
out.push('');
out.push('| Biome | WR | Bio G3 / G5 / G7 | Actions/Gen | Options/Turn (`≥3`%) | Hand Dawn / Pass (≤1%) | Hostile / Tricks / Weather | Drift / Ambush / Disp | Peat / Fodder |');
out.push('| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |');
for (const d of BIOME_DECKS) {
  const b = biomeFeel[d.id];
  const wr = ((b.wins + b.draws * 0.5) / b.games) * 100;
  const g3 = num(b.bioAtGen[3].sum, b.bioAtGen[3].count);
  const g5 = num(b.bioAtGen[5].sum, b.bioAtGen[5].count);
  const g7 = num(b.bioAtGen[7].sum, b.bioAtGen[7].count);
  out.push(
    `| **${b.name}** | ${wr.toFixed(1)}% | ${g3} / ${g5} / ${g7} | ${num(b.actionsPerGenSum, b.playerGens)} | ${num(b.decisionBranchesSum, b.decisionTurns)} (${pct(b.highChoiceTurns, b.decisionTurns)}) | ${num(b.handSizeAtDawnSum, b.handSizeAtDawnCount)} / ${num(b.handSizeAtPassSum, b.handSizeAtPassCount)} (${pct(b.hellbentPassTurns, b.handSizeAtPassCount)}) | ${num(b.hostileCasts, b.games)} / ${num(b.combatTricks, b.games)} / ${num(b.weatherCasts, b.games)} | ${num(b.driftCommits, b.games)} / ${num(b.ambushPlays, b.games)} / ${num(b.displacePlays, b.games)} | ${num(b.peatPitches, b.games)} / ${num(b.fodderPitches, b.games)} |`
  );
}
out.push('');

out.push('### Per-Biome Top 6 Most-Played Non-Flora Signature Cards & Comeback / Zero-Play Rates');
out.push('');
for (const d of BIOME_DECKS) {
  const b = biomeFeel[d.id];
  const top = Object.entries(b.topCards)
    .filter(([cid]) => CARDS_V2[cid]?.kind !== 'Flora')
    .sort((a, c) => c[1] - a[1])
    .slice(0, 6)
    .map(([cid, cnt]) => `${CARDS_V2[cid].name} (${(cnt / b.games).toFixed(2)}/g)`)
    .join(', ');
  out.push(
    `- **${b.name}:** Top plays: ${top} · Zero-card-play Gen 2+ turns: **${pct(b.zeroPlayableNonPassGens, b.gen2PlusPlayerGens)}** · Close losses (≤3B): **${pct(b.closeLossesWithin3B, b.losses)}** · Comeback from ≥3B down at Gen 4: **${pct(b.comebackWinsFrom3DownAtGen4, b.gamesDown3AtGen4)}** (${b.comebackWinsFrom3DownAtGen4}/${b.gamesDown3AtGen4})`
  );
}
out.push('');

out.push('## 5. Sample Real Match Transcripts (All 10 Biomes Represented)');
out.push('');
out.push(...sampleLogs);

const reportPath = 'docs/council/CORE_SET_V14_FEEL_AUDIT.md';
writeFileSync(reportPath, out.join('\n'), 'utf-8');
console.log(`Feel audit written to ${reportPath}`);
console.log(out.slice(0, 75).join('\n'));
