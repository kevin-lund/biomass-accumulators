import { writeFileSync } from 'node:fs';
import { assignDriftHeuristic, chooseHeuristicAction } from './ai';
import { CARDS_V2 } from './cards';
import { BIOME_DECKS } from './decks';
import {
  applyAction,
  createSimGame,
  getUnitKind,
  isCreature,
  isFlora,
  isInvasive,
  otherPlayer,
  resolveDusk,
} from './engine';
import type { Aspect, GameState, PlayerId, SimExperimentConfig } from './types';

const GAMES_PER_SIDE = 5; // 45 matchups * 10 games = 450 games per arm (1,800 total!)

interface ArmSpec {
  id: string;
  label: string;
  config: SimExperimentConfig;
}

const ARMS: ArmSpec[] = [
  { id: 'A', label: 'A. Baseline v1.4 (2->3 Draw · Sym Niches)', config: { dawnDraw: [2, 3], asymmetricNiches: false } },
  { id: 'B', label: 'B. 1->2 Dawn Draw (Sym Niches)', config: { dawnDraw: [1, 2], asymmetricNiches: false } },
  { id: 'C', label: 'C. Asymmetric Niches (2->3 Draw)', config: { dawnDraw: [2, 3], asymmetricNiches: true } },
  { id: 'D', label: 'D. 1->2 Draw + Asymmetric Niches', config: { dawnDraw: [1, 2], asymmetricNiches: true } },
];

interface StructuralSnapshot {
  bio: number;
  energyCap: number;
  preyCount: number;
  predCount: number;
  orgScore: number; // preyCount + 1.5 * predCount
  boardPower: number; // sum forage + 1.5 * threat
  structScore: number; // energyCap * 2.5 + boardPower + adaptations * 2.5
  adaptations: number;
  hand: number;
}

function measureStructure(state: GameState, pid: PlayerId): StructuralSnapshot {
  const p = state.players[pid];
  let energyCap = p.bankedDawnEnergy.V + p.bankedDawnEnergy.Q + p.bankedDawnEnergy.U + p.bankedDawnEnergy.A + p.bankedDawnEnergy.F + p.bankedDawnEnergy.C;
  let preyCount = 0;
  let predCount = 0;
  let boardPower = 0;
  for (const u of p.board) {
    if (isInvasive(u)) continue;
    if (isFlora(u)) {
      if (u.isFodder) continue;
      if (u.isPeat || u.isUmbralSoil || u.reclaimedAspect) energyCap += 1;
      else energyCap += CARDS_V2[u.defId].energyAmount ?? 0;
    } else if (getUnitKind(u) === 'Prey') {
      preyCount++;
      boardPower += (CARDS_V2[u.defId].forage ?? 0) * (u.stressed ? 0.5 : 1);
    } else if (getUnitKind(u) === 'Predator') {
      predCount++;
      boardPower += (CARDS_V2[u.defId].threat ?? 0) * 1.5 * (u.stressed ? 0.5 : 1);
    }
  }
  const adaptations = state.adaptations.filter(a => a.owner === pid).length;
  const orgScore = preyCount + predCount * 1.5;
  const structScore = energyCap * 2.5 + boardPower + adaptations * 2.5;
  return {
    bio: p.biomass,
    energyCap,
    preyCount,
    predCount,
    orgScore,
    boardPower,
    structScore,
    adaptations,
    hand: p.hand.length,
  };
}

interface GenStructStats {
  reached: number;
  bioNonTie: number;
  bioLeaderWon: number;
  energyNonTie: number;
  energyLeaderWon: number;
  orgNonTie: number;
  orgLeaderWon: number;
  structNonTie: number;
  structLeaderWon: number;
  // Double-advantage lock: same player ahead in Bio (>=2B) AND Struct (>=2)
  doubleLeaderGames: number;
  doubleLeaderWon: number; // inverse = TRUE comeback from double deficit!
  // Split advantage ("Rush vs Eco"): one leads Bio (>=2B) while the OTHER leads Struct (>=2)
  splitGames: number;
  splitBioLeaderWon: number; // Rush held on!
  splitStructLeaderWon: number; // Eco overtook Rush ("fake comeback")!
  // Pure structural deficit comeback (Struct behind by >=4)
  structTrail4Games: number;
  structTrail4Won: number;
}

function makeGenStructStats(): GenStructStats {
  return {
    reached: 0,
    bioNonTie: 0,
    bioLeaderWon: 0,
    energyNonTie: 0,
    energyLeaderWon: 0,
    orgNonTie: 0,
    orgLeaderWon: 0,
    structNonTie: 0,
    structLeaderWon: 0,
    doubleLeaderGames: 0,
    doubleLeaderWon: 0,
    splitGames: 0,
    splitBioLeaderWon: 0,
    splitStructLeaderWon: 0,
    structTrail4Games: 0,
    structTrail4Won: 0,
  };
}

function runArm(arm: ArmSpec) {
  let games = 0;
  let p1Wins = 0;
  let genSum = 0;
  let cap16 = 0;
  let phenomSum = 0;
  let creatureSum = 0;
  let floraSum = 0;
  let peatPitchSum = 0;
  let fodderPitchSum = 0;
  let dawnHandSum = 0;
  let dawnHandCnt = 0;
  let dawnAtCap10 = 0;
  let passHandSum = 0;
  let passHandCnt = 0;
  let passLe2 = 0;
  let passZero = 0;
  let zeroPlayGen2Plus = 0;
  let gen2PlusTurns = 0;
  let firstPredSum = 0;
  let firstPredCnt = 0;

  let g3Niches = 0;
  let g3Contested = 0;
  let g3Uncontested = 0;
  let g3Empty = 0;
  let g3PredClash = 0;
  let gamesWithPredClash = 0;
  let penWithin5 = 0;
  let penBlowout10 = 0;
  let penGapSum = 0;

  const byGen: Record<number, GenStructStats> = {
    3: makeGenStructStats(),
    4: makeGenStructStats(),
    5: makeGenStructStats(),
    6: makeGenStructStats(),
  };

  const biomeWins: Record<string, { w: number; d: number; g: number }> = {};
  for (const b of BIOME_DECKS) biomeWins[b.id] = { w: 0, d: 0, g: 0 };
  const aspectNm: Record<Aspect, { w: number; g: number }> = {
    V: { w: 0, g: 0 },
    Q: { w: 0, g: 0 },
    U: { w: 0, g: 0 },
    A: { w: 0, g: 0 },
    F: { w: 0, g: 0 },
  };
  const h2h: Record<string, Record<string, { w: number; d: number; g: number }>> = {};
  for (const a of BIOME_DECKS) {
    h2h[a.id] = {};
    for (const b of BIOME_DECKS) h2h[a.id][b.id] = { w: 0, d: 0, g: 0 };
  }

  let seed = 20270901;
  for (let i = 0; i < BIOME_DECKS.length; i++) {
    for (let j = i + 1; j < BIOME_DECKS.length; j++) {
      const deckI = BIOME_DECKS[i];
      const deckJ = BIOME_DECKS[j];
      for (let rep = 0; rep < GAMES_PER_SIDE * 2; rep++) {
        const swap = rep >= GAMES_PER_SIDE;
        const p1Deck = swap ? deckJ : deckI;
        const p2Deck = swap ? deckI : deckJ;
        const s = createSimGame(p1Deck, p2Deck, seed++, arm.config);

        const snaps: Record<number, { p1: StructuralSnapshot; p2: StructuralSnapshot }> = {};
        let lastDawnGen = 0;
        let cardPlaysInGen: Record<PlayerId, number> = { p1: 0, p2: 0 };
        let prevB1 = 0;
        let prevB2 = 0;
        let hadClash = false;

        let safety = 0;
        while (s.winner === null && safety < 4000) {
          safety++;
          if (s.generation !== lastDawnGen) {
            lastDawnGen = s.generation;
            for (const pid of ['p1', 'p2'] as PlayerId[]) {
              const hl = s.players[pid].hand.length;
              dawnHandSum += hl;
              dawnHandCnt++;
              if (hl >= 10) dawnAtCap10++;
            }
          }

          if (s.players.p1.passed && s.players.p2.passed) {
            const resolvingGen = s.generation;
            prevB1 = s.players.p1.biomass;
            prevB2 = s.players.p2.biomass;

            for (const pid of ['p1', 'p2'] as PlayerId[]) {
              const hl = s.players[pid].hand.length;
              passHandSum += hl;
              passHandCnt++;
              if (hl <= 2) passLe2++;
              if (hl === 0) passZero++;
              if (resolvingGen >= 2) {
                gen2PlusTurns++;
                if (cardPlaysInGen[pid] === 0) zeroPlayGen2Plus++;
              }
            }

            // Post-Drift contestation check (Gen 3+)
            const unlocked = s.activeNiches.filter(n => !n.sealed);
            if (resolvingGen >= 3 && unlocked.length > 0) {
              const d1 = assignDriftHeuristic(s, 'p1');
              const d2 = assignDriftHeuristic(s, 'p2');
              for (const n of unlocked) {
                g3Niches++;
                const cntSide = (pid: PlayerId, dm: Record<string, string>) => {
                  let prey = 0, pred = 0;
                  for (const u of s.players[pid].board) {
                    if (isInvasive(u)) continue;
                    const inHere =
                      (u.location.kind === 'niche' && u.location.nicheId === n.id) ||
                      (u.location.kind === 'currents' && (dm[u.uid] ?? unlocked[0].id) === n.id);
                    if (!inHere) continue;
                    if (getUnitKind(u) === 'Prey') prey++;
                    else if (getUnitKind(u) === 'Predator') pred++;
                  }
                  return { prey, pred };
                };
                const c1 = cntSide('p1', d1);
                const c2 = cntSide('p2', d2);
                const h1 = c1.prey + c1.pred > 0;
                const h2 = c2.prey + c2.pred > 0;
                if (h1 && h2) g3Contested++;
                else if (h1 || h2) g3Uncontested++;
                else g3Empty++;
                if (c1.pred > 0 && c2.pred > 0) {
                  g3PredClash++;
                  hadClash = true;
                }
              }
            }

            resolveDusk(s, assignDriftHeuristic);

            if (resolvingGen >= 3 && resolvingGen <= 6) {
              snaps[resolvingGen] = {
                p1: measureStructure(s, 'p1'),
                p2: measureStructure(s, 'p2'),
              };
            }
            cardPlaysInGen = { p1: 0, p2: 0 };
            continue;
          }

          let pid = s.activePlayer;
          if (s.players[pid].passed) {
            pid = otherPlayer(pid);
            s.activePlayer = pid;
          }
          const act = chooseHeuristicAction(s, pid);
          const ok = applyAction(s, pid, act);
          if (!ok) {
            applyAction(s, pid, { type: 'pass' });
          } else if (act.type !== 'pass') {
            if (
              act.type === 'play_flora' ||
              act.type === 'pitch_flora' ||
              act.type === 'play_creature' ||
              act.type === 'play_phenomenon'
            ) {
              cardPlaysInGen[pid]++;
            }
            if (act.type === 'pitch_flora') {
              if (act.tokenKind === 'peat') peatPitchSum++;
              else fodderPitchSum++;
            }
          }
          const nextPid = otherPlayer(pid);
          s.activePlayer = s.players[nextPid].passed ? pid : nextPid;
        }

        const w =
          s.winner ??
          (s.players.p1.biomass > s.players.p2.biomass ? 'p1' : s.players.p2.biomass > s.players.p1.biomass ? 'p2' : 'draw');
        games++;
        if (w === 'p1') p1Wins++;
        if (hadClash) gamesWithPredClash++;
        genSum += s.generation;
        if (s.generation >= 16) cap16++;
        phenomSum += s.telemetry.phenomenaCast.p1 + s.telemetry.phenomenaCast.p2;
        creatureSum += s.telemetry.creaturesPlayed.p1 + s.telemetry.creaturesPlayed.p2;
        floraSum += s.telemetry.floraPlayed.p1 + s.telemetry.floraPlayed.p2;
        for (const pid of ['p1', 'p2'] as PlayerId[]) {
          const pg = s.telemetry.firstPredatorActiveGen[pid];
          if (pg !== null) {
            firstPredSum += pg;
            firstPredCnt++;
          }
        }

        const penGap = Math.abs(prevB1 - prevB2);
        penGapSum += penGap;
        if (penGap <= 5) penWithin5++;
        if (penGap >= 10) penBlowout10++;

        // Biome & Aspect stats
        biomeWins[p1Deck.id].g++;
        biomeWins[p2Deck.id].g++;
        h2h[p1Deck.id][p2Deck.id].g++;
        h2h[p2Deck.id][p1Deck.id].g++;
        if (w === 'p1') {
          biomeWins[p1Deck.id].w++;
          h2h[p1Deck.id][p2Deck.id].w++;
        } else if (w === 'p2') {
          biomeWins[p2Deck.id].w++;
          h2h[p2Deck.id][p1Deck.id].w++;
        } else {
          biomeWins[p1Deck.id].d++;
          biomeWins[p2Deck.id].d++;
          h2h[p1Deck.id][p2Deck.id].d++;
          h2h[p2Deck.id][p1Deck.id].d++;
        }

        for (const [pid, dk, oppDk] of [
          ['p1', p1Deck, p2Deck],
          ['p2', p2Deck, p1Deck],
        ] as const) {
          const won = w === pid ? 1 : w === 'draw' ? 0.5 : 0;
          for (const a of dk.aspects) {
            if (!oppDk.aspects.includes(a)) {
              aspectNm[a].g++;
              aspectNm[a].w += won;
            }
          }
        }

        // Structural predictor & true-comeback accounting
        for (const g of [3, 4, 5, 6]) {
          const snap = snaps[g];
          if (!snap) continue;
          const st = byGen[g];
          st.reached++;
          const { p1: s1, p2: s2 } = snap;
          if (s1.bio !== s2.bio) {
            st.bioNonTie++;
            if ((s1.bio > s2.bio && w === 'p1') || (s2.bio > s1.bio && w === 'p2')) st.bioLeaderWon++;
          }
          if (s1.energyCap !== s2.energyCap) {
            st.energyNonTie++;
            if ((s1.energyCap > s2.energyCap && w === 'p1') || (s2.energyCap > s1.energyCap && w === 'p2')) st.energyLeaderWon++;
          }
          if (s1.orgScore !== s2.orgScore) {
            st.orgNonTie++;
            if ((s1.orgScore > s2.orgScore && w === 'p1') || (s2.orgScore > s1.orgScore && w === 'p2')) st.orgLeaderWon++;
          }
          if (Math.abs(s1.structScore - s2.structScore) >= 0.5) {
            st.structNonTie++;
            if ((s1.structScore > s2.structScore && w === 'p1') || (s2.structScore > s1.structScore && w === 'p2')) st.structLeaderWon++;
          }
          const bioDiff = s1.bio - s2.bio;
          const structDiff = s1.structScore - s2.structScore;
          if (Math.abs(bioDiff) >= 2 && Math.abs(structDiff) >= 2) {
            const bioLead: PlayerId = bioDiff > 0 ? 'p1' : 'p2';
            const structLead: PlayerId = structDiff > 0 ? 'p1' : 'p2';
            if (bioLead === structLead) {
              st.doubleLeaderGames++;
              if (w === bioLead) st.doubleLeaderWon++;
            } else {
              st.splitGames++;
              if (w === bioLead) st.splitBioLeaderWon++;
              else if (w === structLead) st.splitStructLeaderWon++;
            }
          }
          if (Math.abs(structDiff) >= 4) {
            const structTrailer: PlayerId = structDiff > 0 ? 'p2' : 'p1';
            st.structTrail4Games++;
            if (w === structTrailer) st.structTrail4Won++;
          }
        }
      }
    }
  }

  const biomeWrs = Object.entries(biomeWins).map(([id, v]) => ({ id, wr: ((v.w + v.d * 0.5) / v.g) * 100 }));
  biomeWrs.sort((a, b) => b.wr - a.wr);
  const aspectWrs = (['V', 'Q', 'U', 'A', 'F'] as Aspect[]).map(a => ({ a, wr: (aspectNm[a].w / aspectNm[a].g) * 100 }));
  aspectWrs.sort((a, b) => b.wr - a.wr);

  let harsh75 = 0;
  for (let i = 0; i < BIOME_DECKS.length; i++) {
    for (let j = i + 1; j < BIOME_DECKS.length; j++) {
      const m = h2h[BIOME_DECKS[i].id][BIOME_DECKS[j].id];
      const wr = ((m.w + m.d * 0.5) / m.g) * 100;
      if (Math.max(wr, 100 - wr) >= 75) harsh75++;
    }
  }

  return {
    arm,
    games,
    p1Wr: (p1Wins / games) * 100,
    avgGen: genSum / games,
    cap16Pct: (cap16 / games) * 100,
    phenomPerP: phenomSum / (games * 2),
    creaturePerP: creatureSum / (games * 2),
    floraPerP: floraSum / (games * 2),
    firstPredGen: firstPredSum / firstPredCnt,
    pitchesPerP: (peatPitchSum + fodderPitchSum) / (games * 2),
    peatPerP: peatPitchSum / (games * 2),
    fodderPerP: fodderPitchSum / (games * 2),
    dawnHandAvg: dawnHandSum / dawnHandCnt,
    dawnCap10Pct: (dawnAtCap10 / dawnHandCnt) * 100,
    passHandAvg: passHandSum / passHandCnt,
    passLe2Pct: (passLe2 / passHandCnt) * 100,
    passZeroPct: (passZero / passHandCnt) * 100,
    zeroPlayPct: (zeroPlayGen2Plus / gen2PlusTurns) * 100,
    g3ContestedPct: (g3Contested / g3Niches) * 100,
    g3UncontestedPct: (g3Uncontested / g3Niches) * 100,
    g3PredClashNichePct: (g3PredClash / g3Niches) * 100,
    gamesWithPredClashPct: (gamesWithPredClash / games) * 100,
    penGapAvg: penGapSum / games,
    penWithin5Pct: (penWithin5 / games) * 100,
    penBlowout10Pct: (penBlowout10 / games) * 100,
    biomeSpread: biomeWrs[0].wr - biomeWrs[biomeWrs.length - 1].wr,
    topBiome: `${biomeWrs[0].id} ${biomeWrs[0].wr.toFixed(1)}%`,
    botBiome: `${biomeWrs[biomeWrs.length - 1].id} ${biomeWrs[biomeWrs.length - 1].wr.toFixed(1)}%`,
    aspectSpread: aspectWrs[0].wr - aspectWrs[aspectWrs.length - 1].wr,
    aspectLine: aspectWrs.map(x => `${x.a}:${x.wr.toFixed(1)}%`).join(' '),
    harsh75,
    byGen,
  };
}

const t0 = Date.now();
const results = ARMS.map(runArm);
const elapsed = ((Date.now() - t0) / 1000).toFixed(2);

const pct = (a: number, b: number) => (b > 0 ? `${((a / b) * 100).toFixed(1)}%` : '—');
const lines: string[] = [];
lines.push(`# Biomass Accumulators v1.4 — 4-Way Feel & Structural Comeback Experiment (${GAMES_PER_SIDE * 2 * 45} games/arm · ${elapsed}s)`);
lines.push('');
lines.push('## 1. Side-by-Side Feel, Tension & Balance Matrix');
lines.push('');
lines.push('| Metric | A. Baseline (`2→3`, Sym) | B. `1→2` Draw | C. Asym Niches (`5/6/7+2`) | D. `1→2` + Asym Niches |');
lines.push('| :--- | :-: | :-: | :-: | :-: |');
const row = (name: string, fn: (r: ReturnType<typeof runArm>) => string) =>
  `| **${name}** | ${results.map(fn).join(' | ')} |`;

lines.push(row('Avg Finish Gen (Cap-16%)', r => `Gen ${r.avgGen.toFixed(2)} (${r.cap16Pct.toFixed(1)}%)`));
lines.push(row('P1 Win Rate', r => `${r.p1Wr.toFixed(1)}%`));
lines.push(row('Phenomena / Creatures / Player', r => `${r.phenomPerP.toFixed(2)} / ${r.creaturePerP.toFixed(2)}`));
lines.push(row('Avg 1st Active Predator Gen', r => `Gen ${r.firstPredGen.toFixed(2)}`));
lines.push(row('Dawn Hand Avg (Hit 10-Cap%)', r => `${r.dawnHandAvg.toFixed(2)} (**${r.dawnCap10Pct.toFixed(1)}%**)`));
lines.push(row('Pass Hand Avg (≤2 Cards% / 0%)', r => `${r.passHandAvg.toFixed(2)} (**${r.passLe2Pct.toFixed(1)}%** / ${r.passZeroPct.toFixed(1)}%)`));
lines.push(row('Peat / Fodder Pitches / Player', r => `${r.peatPerP.toFixed(2)} / ${r.fodderPerP.toFixed(2)} (**${r.pitchesPerP.toFixed(2)}**)`));
lines.push(row('Zero-Card-Play Gen 2+ Turns', r => `${r.zeroPlayPct.toFixed(1)}%`));
lines.push(row('Gen 3+ Contested Niches %', r => `**${r.g3ContestedPct.toFixed(1)}%** *(Uncont: ${r.g3UncontestedPct.toFixed(1)}%)*`));
lines.push(row('Step-1 Predator Clashes (Niches / Games)', r => `**${r.g3PredClashNichePct.toFixed(1)}%** / **${r.gamesWithPredClashPct.toFixed(1)}%**`));
lines.push(row('Penultimate Turn Gap (≤5B% / ≥10B%)', r => `${r.penGapAvg.toFixed(2)}B (${r.penWithin5Pct.toFixed(1)}% / ${r.penBlowout10Pct.toFixed(1)}%)`));
lines.push(row('5-Aspect NM Spread', r => `**${r.aspectSpread.toFixed(1)}pp**`));
lines.push(row('10-Biome WR Spread', r => `${r.biomeSpread.toFixed(1)}pp`));
lines.push(row('Harsh Matchups (≥75% out of 45)', r => `${r.harsh75} / 45`));
lines.push('');

lines.push('## 2. TRUE Structural Snowball vs. Comeback Analysis (Energy + Organisms + Adaptations)');
lines.push('');
lines.push('> Separates **Double-Advantage Locks** (same player ahead in *both* Biomass AND Structure) from **Split States** (Rush ahead in Biomass while Eco leads in Energy/Organisms/Adaptations — exposing "fake comebacks" where Rush simply ran out of gas!).');
lines.push('');

for (const r of results) {
  lines.push(`### ${r.arm.label}`);
  lines.push(`*Aspects:* \`${r.aspectLine}\` · *Top/Bot Biome:* ${r.topBiome} / ${r.botBiome}`);
  lines.push('');
  lines.push('| End of Gen | Bio Leader Win% | Energy Leader Win% | Organism-Count Leader Win% | Composite Struct Leader Win% | **Double-Leader Lock%** *(True Comeback%)* | Split "Rush Bio vs Eco Struct": Eco Wins% *(Rush Holds%)* | Trailing ≥4 Struct Comeback% |');
  lines.push('| :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |');
  for (const g of [3, 4, 5, 6]) {
    const s = r.byGen[g];
    const dblWinPct = s.doubleLeaderGames > 0 ? (s.doubleLeaderWon / s.doubleLeaderGames) * 100 : 0;
    const trueComebackPct = 100 - dblWinPct;
    lines.push(
      `| **Gen ${g}** | ${pct(s.bioLeaderWon, s.bioNonTie)} | ${pct(s.energyLeaderWon, s.energyNonTie)} | ${pct(s.orgLeaderWon, s.orgNonTie)} | **${pct(s.structLeaderWon, s.structNonTie)}** | **${dblWinPct.toFixed(1)}%** *(CB: **${trueComebackPct.toFixed(1)}%**, n=${s.doubleLeaderGames})* | **${pct(s.splitStructLeaderWon, s.splitGames)}** *(${pct(s.splitBioLeaderWon, s.splitGames)}, n=${s.splitGames})* | **${pct(s.structTrail4Won, s.structTrail4Games)}** *(n=${s.structTrail4Games})* |`
    );
  }
  lines.push('');
}

const outPath = 'docs/council/CORE_SET_V14_FEEL_EXPERIMENT.md';
writeFileSync(outPath, lines.join('\n'), 'utf-8');
console.log(lines.join('\n'));
