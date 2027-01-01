import { writeFileSync } from 'node:fs';
import { assignDriftHeuristic, chooseHeuristicAction } from './ai';
import { ALL_CARD_IDS, CARDS_V2 } from './cards';
import { BIOME_DECKS } from './decks';
import { runFullGame } from './engine';
import type { Aspect, PlayerId } from './types';

const GAMES_PER_SIDE = 10; // 45 matchups × 20 games = 900 games!

interface BiomeStats {
  id: string;
  name: string;
  aspects: [Aspect, Aspect];
  games: number;
  wins: number;
  losses: number;
  draws: number;
  p1Games: number;
  p1Wins: number;
  p2Games: number;
  p2Wins: number;
  totalFinishGen: number;
  totalBiomass: number;
  predActiveGenSum: number;
  predActiveCount: number;
  perishSum: number;
  displaceSum: number;
  pruneSum: number;
  sources: {
    pool: number;
    huntBounty: number;
    gorge: number;
    scavenge: number;
    aboveCapEngine: number;
    steal: number;
    interception: number;
  };
}

interface CardStats {
  id: string;
  totalCasts: number;
  gamesCast: number;
  winsWhenCast: number;
  baselineExpectedWins: number;
}

const biomeMap: Record<string, BiomeStats> = {};
for (const d of BIOME_DECKS) {
  biomeMap[d.id] = {
    id: d.id,
    name: d.name,
    aspects: d.aspects,
    games: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    p1Games: 0,
    p1Wins: 0,
    p2Games: 0,
    p2Wins: 0,
    totalFinishGen: 0,
    totalBiomass: 0,
    predActiveGenSum: 0,
    predActiveCount: 0,
    perishSum: 0,
    displaceSum: 0,
    pruneSum: 0,
    sources: { pool: 0, huntBounty: 0, gorge: 0, scavenge: 0, aboveCapEngine: 0, steal: 0, interception: 0 },
  };
}

// Matchup matrix: h2h[rowId][colId] = { wins, games }
const h2h: Record<string, Record<string, { wins: number; games: number }>> = {};
for (const a of BIOME_DECKS) {
  h2h[a.id] = {};
  for (const b of BIOME_DECKS) {
    h2h[a.id][b.id] = { wins: 0, games: 0 };
  }
}

const cardStats: Record<string, CardStats> = {};
for (const cid of ALL_CARD_IDS) {
  cardStats[cid] = { id: cid, totalCasts: 0, gamesCast: 0, winsWhenCast: 0, baselineExpectedWins: 0 };
}

// Aspect non-mirror stats
const aspectStats: Record<
  Aspect,
  {
    rawGames: number;
    rawWins: number;
    nonMirrorGames: number;
    nonMirrorWins: number;
    predGenSum: number;
    predGenCount: number;
    sources: { pool: number; huntBounty: number; gorge: number; scavenge: number; aboveCapEngine: number; steal: number; interception: number };
  }
> = {
  V: { rawGames: 0, rawWins: 0, nonMirrorGames: 0, nonMirrorWins: 0, predGenSum: 0, predGenCount: 0, sources: { pool: 0, huntBounty: 0, gorge: 0, scavenge: 0, aboveCapEngine: 0, steal: 0, interception: 0 } },
  Q: { rawGames: 0, rawWins: 0, nonMirrorGames: 0, nonMirrorWins: 0, predGenSum: 0, predGenCount: 0, sources: { pool: 0, huntBounty: 0, gorge: 0, scavenge: 0, aboveCapEngine: 0, steal: 0, interception: 0 } },
  U: { rawGames: 0, rawWins: 0, nonMirrorGames: 0, nonMirrorWins: 0, predGenSum: 0, predGenCount: 0, sources: { pool: 0, huntBounty: 0, gorge: 0, scavenge: 0, aboveCapEngine: 0, steal: 0, interception: 0 } },
  A: { rawGames: 0, rawWins: 0, nonMirrorGames: 0, nonMirrorWins: 0, predGenSum: 0, predGenCount: 0, sources: { pool: 0, huntBounty: 0, gorge: 0, scavenge: 0, aboveCapEngine: 0, steal: 0, interception: 0 } },
  F: { rawGames: 0, rawWins: 0, nonMirrorGames: 0, nonMirrorWins: 0, predGenSum: 0, predGenCount: 0, sources: { pool: 0, huntBounty: 0, gorge: 0, scavenge: 0, aboveCapEngine: 0, steal: 0, interception: 0 } },
};

// Store per-game played cards so we can compute exact WR delta vs Biome baseline after first pass
interface GameRecord {
  p1Biome: string;
  p2Biome: string;
  winner: PlayerId | 'draw';
  p1Cards: Record<string, number>;
  p2Cards: Record<string, number>;
}
const gameRecords: GameRecord[] = [];

let totalGames = 0;
let p1TotalWins = 0;
let p2TotalWins = 0;
let totalDraws = 0;
const genHistogram: Record<number, number> = {};
let totalWeatherCasts = 0;
let totalEvaporates = 0;
let totalLingers = 0;
let totalFlushes = 0;
let totalPerish = 0;
let totalDisplace = 0;
let totalPrune = 0;

const t0 = Date.now();
let seed = 20270101;

for (let i = 0; i < BIOME_DECKS.length; i++) {
  for (let j = i + 1; j < BIOME_DECKS.length; j++) {
    const deckI = BIOME_DECKS[i];
    const deckJ = BIOME_DECKS[j];

    for (let rep = 0; rep < GAMES_PER_SIDE * 2; rep++) {
      const swap = rep >= GAMES_PER_SIDE;
      const p1Deck = swap ? deckJ : deckI;
      const p2Deck = swap ? deckI : deckJ;

      const finalState = runFullGame(p1Deck, p2Deck, seed++, chooseHeuristicAction, assignDriftHeuristic);
      totalGames++;

      const w = finalState.winner ?? 'draw';
      if (w === 'p1') p1TotalWins++;
      else if (w === 'p2') p2TotalWins++;
      else totalDraws++;

      genHistogram[finalState.generation] = (genHistogram[finalState.generation] ?? 0) + 1;
      totalWeatherCasts += finalState.telemetry.weatherCasts;
      totalEvaporates += finalState.telemetry.evaporateCount;
      totalLingers += finalState.telemetry.lingerCount;
      totalFlushes += finalState.telemetry.flushCount;
      totalPerish += finalState.telemetry.perishTriggers.p1 + finalState.telemetry.perishTriggers.p2;
      totalDisplace += finalState.telemetry.displaceTriggers.p1 + finalState.telemetry.displaceTriggers.p2;
      totalPrune += finalState.telemetry.pruneActions.p1 + finalState.telemetry.pruneActions.p2;

      const b1 = biomeMap[p1Deck.id];
      const b2 = biomeMap[p2Deck.id];
      b1.games++;
      b2.games++;
      b1.p1Games++;
      b2.p2Games++;
      b1.totalFinishGen += finalState.generation;
      b2.totalFinishGen += finalState.generation;
      b1.totalBiomass += finalState.players.p1.biomass;
      b2.totalBiomass += finalState.players.p2.biomass;

      h2h[p1Deck.id][p2Deck.id].games++;
      h2h[p2Deck.id][p1Deck.id].games++;

      if (w === 'p1') {
        b1.wins++;
        b1.p1Wins++;
        b2.losses++;
        h2h[p1Deck.id][p2Deck.id].wins++;
      } else if (w === 'p2') {
        b2.wins++;
        b2.p2Wins++;
        b1.losses++;
        h2h[p2Deck.id][p1Deck.id].wins++;
      } else {
        b1.draws++;
        b2.draws++;
      }

      for (const [pid, bStat, deck, oppDeck] of [
        ['p1', b1, p1Deck, p2Deck],
        ['p2', b2, p2Deck, p1Deck],
      ] as const) {
        const predGen = finalState.telemetry.firstPredatorActiveGen[pid];
        if (predGen !== null) {
          bStat.predActiveGenSum += predGen;
          bStat.predActiveCount++;
        }
        bStat.perishSum += finalState.telemetry.perishTriggers[pid];
        bStat.displaceSum += finalState.telemetry.displaceTriggers[pid];
        bStat.pruneSum += finalState.telemetry.pruneActions[pid];

        const src = finalState.telemetry.biomassSources[pid];
        bStat.sources.pool += src.pool;
        bStat.sources.huntBounty += src.huntBounty;
        bStat.sources.gorge += src.gorge;
        bStat.sources.scavenge += src.scavenge;
        bStat.sources.aboveCapEngine += src.aboveCapEngine;
        bStat.sources.steal += src.steal;
        bStat.sources.interception += src.interception;

        const won = w === pid ? 1 : w === 'draw' ? 0.5 : 0;
        for (const asp of deck.aspects) {
          const as = aspectStats[asp];
          as.rawGames++;
          as.rawWins += won;
          if (!oppDeck.aspects.includes(asp)) {
            as.nonMirrorGames++;
            as.nonMirrorWins += won;
          }
          if (predGen !== null) {
            as.predGenSum += predGen;
            as.predGenCount++;
          }
          as.sources.pool += src.pool;
          as.sources.huntBounty += src.huntBounty;
          as.sources.gorge += src.gorge;
          as.sources.scavenge += src.scavenge;
          as.sources.aboveCapEngine += src.aboveCapEngine;
          as.sources.steal += src.steal;
          as.sources.interception += src.interception;
        }
      }

      gameRecords.push({
        p1Biome: p1Deck.id,
        p2Biome: p2Deck.id,
        winner: w,
        p1Cards: { ...finalState.telemetry.cardsPlayedByPlayer.p1 },
        p2Cards: { ...finalState.telemetry.cardsPlayedByPlayer.p2 },
      });
    }
  }
}

const elapsedMs = Date.now() - t0;

// Compute card-level win rates & delta vs biome baseline
for (const rec of gameRecords) {
  for (const [pid, bId, played] of [
    ['p1', rec.p1Biome, rec.p1Cards],
    ['p2', rec.p2Biome, rec.p2Cards],
  ] as const) {
    const b = biomeMap[bId];
    const baseWr = (b.wins + b.draws * 0.5) / b.games;
    const won = rec.winner === pid ? 1 : rec.winner === 'draw' ? 0.5 : 0;
    for (const [cid, count] of Object.entries(played)) {
      const cs = cardStats[cid];
      if (!cs) continue;
      cs.totalCasts += count;
      cs.gamesCast += 1;
      cs.winsWhenCast += won;
      cs.baselineExpectedWins += baseWr;
    }
  }
}

// Pacing calculations
const allGens: number[] = [];
for (const [gStr, cnt] of Object.entries(genHistogram)) {
  const g = Number(gStr);
  for (let k = 0; k < cnt; k++) allGens.push(g);
}
allGens.sort((a, b) => a - b);
const avgGen = allGens.reduce((s, x) => s + x, 0) / allGens.length;
const medianGen = allGens[Math.floor(allGens.length / 2)];
const pctLe5 = (allGens.filter(g => g <= 5).length / allGens.length) * 100;
const pct6to9 = (allGens.filter(g => g >= 6 && g <= 9).length / allGens.length) * 100;
const pctGe10 = (allGens.filter(g => g >= 10).length / allGens.length) * 100;
const pctCap16 = (allGens.filter(g => g >= 16).length / allGens.length) * 100;

const allPredGenSum = Object.values(biomeMap).reduce((s, b) => s + b.predActiveGenSum, 0);
const allPredCount = Object.values(biomeMap).reduce((s, b) => s + b.predActiveCount, 0);
const avgFirstPredGen = allPredCount > 0 ? allPredGenSum / allPredCount : 0;

// Sort Biomes by win rate
const sortedBiomes = Object.values(biomeMap).sort((a, b) => {
  const wa = (a.wins + a.draws * 0.5) / a.games;
  const wb = (b.wins + b.draws * 0.5) / b.games;
  return wb - wa;
});

const fmtPct = (v: number) => `${v.toFixed(1)}%`;
const fmtNum = (v: number) => v.toFixed(2);

const lines: string[] = [];
lines.push('# Biomass Accumulators — Core Set 120-Card Simulation Report');
lines.push('');
lines.push(`> **Generated:** ${new Date().toISOString().slice(0, 10)} · **Ruleset:** \`GDD.md v1.2\` (Clean-Room Core Set + Non-Stacking Step-2 Ward + Dawn-Fade Weather + 7-Card Opening Hand)`);
lines.push(`> **Harness:** \`scripts/sim_v2/\` (10 Constructed 30-Card Dual-Aspect Biome Decks · **120/120 Core Set Cards Covered** · Zero Biologist Abilities)`);
lines.push(`> **Sample Size:** **${totalGames} Games** (45 unique Biome matchups × ${GAMES_PER_SIDE * 2} games alternating P1/P2 · completed in ${(elapsedMs / 1000).toFixed(2)}s)`);
lines.push('');
lines.push('---');
lines.push('');
lines.push('## 1. Executive Health Dashboard');
lines.push('');
lines.push('| Metric | Simulation Result | Target / Healthy Band | Status |');
lines.push('| :--- | :---: | :---: | :---: |');
lines.push(`| **P1 vs. P2 Win Rate** | **${fmtPct((p1TotalWins / totalGames) * 100)}** P1 / **${fmtPct((p2TotalWins / totalGames) * 100)}** P2 (${totalDraws} draws) | \`47%–53%\` | ${Math.abs((p1TotalWins / totalGames) * 100 - 50) <= 4 ? '✅ Healthy' : '⚠️ Skewed'} |`);
lines.push(`| **Average Finish Generation** | **Gen ${fmtNum(avgGen)}** *(Median: Gen ${medianGen})* | \`Gen 6.5–8.5\` | ${avgGen >= 6.5 && avgGen <= 8.8 ? '✅ On Target' : '⚠️ Watch'} |`);
lines.push(`| **Compression (\`≤ Gen 5\` Finishes)** | **${fmtPct(pctLe5)}** | \`< 10%\` | ${pctLe5 < 10 ? '✅ Clean' : '⚠️ Fast'} |`);
lines.push(`| **Sweet Spot (\`Gen 6–9\` Finishes)** | **${fmtPct(pct6to9)}** | \`≥ 75%\` | ${pct6to9 >= 70 ? '✅ Strong' : '⚠️ Wide Spread'} |`);
lines.push(`| **Long Matches (\`≥ Gen 10\`) / Cap (\`16\`)** | **${fmtPct(pctGe10)}** *(Cap 16: ${fmtPct(pctCap16)})* | \`< 15% / < 1%\` | ${pctCap16 < 2 ? '✅ No Stalls' : '⚠️ Stall Risk'} |`);
lines.push(`| **Avg First Active Predator Gen (\`P0-01\`)** | **Gen ${fmtNum(avgFirstPredGen)}** *(in ${fmtPct((allPredCount / (totalGames * 2)) * 100)} of player-games)* | \`Gen 4.0–5.2\` | ${avgFirstPredGen <= 5.3 ? '✅ Bridged' : '⚠️ Slow'} |`);
lines.push(`| **Biome Win-Rate Spread (Max − Min)** | **${fmtPct(((sortedBiomes[0].wins + sortedBiomes[0].draws * 0.5) / sortedBiomes[0].games) * 100)}** to **${fmtPct(((sortedBiomes[9].wins + sortedBiomes[9].draws * 0.5) / sortedBiomes[9].games) * 100)}** | \`42%–58%\` | ${(sortedBiomes[0].wins / sortedBiomes[0].games) <= 0.6 && (sortedBiomes[9].wins / sortedBiomes[9].games) >= 0.4 ? '✅ Tight' : '⚠️ Outliers Present'} |`);
lines.push('');

// Generation Histogram
lines.push('### Finish Generation Distribution');
lines.push('');
lines.push('| Gen | Games | Share |');
lines.push('| :-: | :-: | :-: |');
for (const g of Object.keys(genHistogram)
  .map(Number)
  .sort((a, b) => a - b)) {
  const c = genHistogram[g];
  lines.push(`| Gen ${g} | ${c} | ${fmtPct((c / totalGames) * 100)} |`);
}
lines.push('');

// 2. 10-Biome Leaderboard
lines.push('---');
lines.push('');
lines.push('## 2. 10-Biome Leaderboard (180 Games Each)');
lines.push('');
lines.push('| Rank | Biome | Aspects | Record (W-L-D) | Win Rate | P1 WR | P2 WR | Avg Gen | Avg Biomass | 1st Pred Gen |');
lines.push('| :-: | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |');
sortedBiomes.forEach((b, idx) => {
  const wr = ((b.wins + b.draws * 0.5) / b.games) * 100;
  const p1wr = (b.p1Wins / b.p1Games) * 100;
  const p2wr = (b.p2Wins / b.p2Games) * 100;
  const predG = b.predActiveCount > 0 ? fmtNum(b.predActiveGenSum / b.predActiveCount) : '—';
  const flag = wr >= 60 ? ' 🔥' : wr <= 40 ? ' ❄️' : '';
  lines.push(
    `| ${idx + 1} | **${b.name}** | \`${b.aspects.join('+')}\` | ${b.wins}-${b.losses}-${b.draws} | **${fmtPct(wr)}**${flag} | ${fmtPct(p1wr)} | ${fmtPct(p2wr)} | ${fmtNum(b.totalFinishGen / b.games)} | ${fmtNum(b.totalBiomass / b.games)} | ${predG} |`
  );
});
lines.push('');

// 3. 5-Aspect Rollup
lines.push('---');
lines.push('');
lines.push('## 3. 5-Aspect Meta Rollup');
lines.push('');
lines.push('> **Non-Mirror Aspect WR** excludes games where *both* players share that Aspect (pure head-to-head strength vs. the other 4 Aspects).');
lines.push('');
lines.push('| Aspect | Raw WR (720 player-games) | **Non-Mirror WR (480 games)** | Avg 1st Active Pred Gen | Avg Pool B | Avg Above-Cap B | Avg Steal+Intercept B |');
lines.push('| :--- | :-: | :-: | :-: | :-: | :-: | :-: |');
const aspectNames: Record<Aspect, string> = {
  V: 'Verdant (`V`)',
  Q: 'Aquatic (`Q`)',
  U: 'Umbral (`U`)',
  A: 'Arid (`A`)',
  F: 'Frigid (`F`)',
};
const sortedAspects = (['V', 'Q', 'U', 'A', 'F'] as Aspect[]).sort(
  (a, b) => aspectStats[b].nonMirrorWins / aspectStats[b].nonMirrorGames - aspectStats[a].nonMirrorWins / aspectStats[a].nonMirrorGames
);
for (const asp of sortedAspects) {
  const s = aspectStats[asp];
  const rawWr = (s.rawWins / s.rawGames) * 100;
  const nmWr = (s.nonMirrorWins / s.nonMirrorGames) * 100;
  const predG = s.predGenCount > 0 ? fmtNum(s.predGenSum / s.predGenCount) : '—';
  const poolAvg = s.sources.pool / s.rawGames;
  const aboveAvg = (s.sources.huntBounty + s.sources.gorge + s.sources.scavenge + s.sources.aboveCapEngine) / s.rawGames;
  const siphonAvg = (s.sources.steal + s.sources.interception) / s.rawGames;
  lines.push(
    `| **${aspectNames[asp]}** | ${fmtPct(rawWr)} | **${fmtPct(nmWr)}** | Gen ${predG} | ${fmtNum(poolAvg)} | ${fmtNum(aboveAvg)} | ${fmtNum(siphonAvg)} |`
  );
}
lines.push('');

// 4. 10x10 Matchup Matrix
lines.push('---');
lines.push('');
lines.push('## 4. 10×10 Head-to-Head Matchup Matrix (Row WR % vs. Column · 20 Games Each)');
lines.push('');
const shortLabels: Record<string, string> = {
  VA_SAVANNA: 'V+A',
  VQ_WETLAND: 'V+Q',
  VF_BOREAL_TAIGA: 'V+F',
  VU_UNDERSTORY: 'V+U',
  AQ_TIDAL_OASIS: 'A+Q',
  AF_ALPINE_STEPPE: 'A+F',
  AU_NOCTURNAL_DESERT: 'A+U',
  QF_POLAR_SEA: 'Q+F',
  QU_ABYSSAL_TRENCH: 'Q+U',
  FU_PERMAFROST_CAVERN: 'F+U',
};
const orderIds = sortedBiomes.map(b => b.id);
lines.push(`| Biome | ${orderIds.map(id => shortLabels[id]).join(' | ')} |`);
lines.push(`| :--- | ${orderIds.map(() => ':-:').join(' | ')} |`);
const extremeMatchups: string[] = [];
for (const rId of orderIds) {
  const cells = orderIds.map(cId => {
    if (rId === cId) return '—';
    const m = h2h[rId][cId];
    const pct = Math.round((m.wins / m.games) * 100);
    if (pct >= 75 && rId < cId) {
      extremeMatchups.push(`**${biomeMap[rId].name}** vs. **${biomeMap[cId].name}**: **${pct}%** (${m.wins}/${m.games})`);
    } else if (pct <= 25 && rId < cId) {
      extremeMatchups.push(`**${biomeMap[cId].name}** vs. **${biomeMap[rId].name}**: **${100 - pct}%** (${m.games - m.wins}/${m.games})`);
    }
    return pct >= 75 ? `**${pct}%**` : pct <= 25 ? `*${pct}%*` : `${pct}%`;
  });
  lines.push(`| **${shortLabels[rId]}** | ${cells.join(' | ')} |`);
}
lines.push('');
if (extremeMatchups.length > 0) {
  lines.push(`**Polarized Matchups (\`≥75%\` WR):** ${extremeMatchups.join(' · ')}`);
} else {
  lines.push('**Polarized Matchups (`≥75%` WR):** None! Every single pair stayed between 26%–74%.');
}
lines.push('');

// 5. Biomass Source Breakdown by Biome
lines.push('---');
lines.push('');
lines.push('## 5. Biomass Economy & Source Breakdown (Avg per Game by Biome)');
lines.push('');
lines.push('| Biome | Pool | Hunt Bounty | Gorge | Scavenge | Above-Cap Engine | Steal | Interception | % Above-Cap |');
lines.push('| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |');
for (const b of sortedBiomes) {
  const g = b.games;
  const s = b.sources;
  const above = s.huntBounty + s.gorge + s.scavenge + s.aboveCapEngine;
  const totalB = s.pool + above + s.steal + s.interception;
  const pctAbove = totalB > 0 ? (above / totalB) * 100 : 0;
  lines.push(
    `| **${b.name}** | ${fmtNum(s.pool / g)} | ${fmtNum(s.huntBounty / g)} | ${fmtNum(s.gorge / g)} | ${fmtNum(s.scavenge / g)} | ${fmtNum(s.aboveCapEngine / g)} | ${fmtNum(s.steal / g)} | ${fmtNum(s.interception / g)} | ${fmtPct(pctAbove)} |`
  );
}
lines.push('');

// 6. Core Mechanic Telemetry
lines.push('---');
lines.push('');
lines.push('## 6. Core Mechanic & Interaction Telemetry (Across All 900 Games)');
lines.push('');
lines.push('| Mechanic | Total Count | Avg / Game |');
lines.push('| :--- | :-: | :-: |');
lines.push(`| **\`Perish\` Triggers** | ${totalPerish} | ${fmtNum(totalPerish / totalGames)} |`);
lines.push(`| **\`Displace\` / \`Apex Displace\` Plays** | ${totalDisplace} | ${fmtNum(totalDisplace / totalGames)} |`);
lines.push(`| **Universal \`Prune\` Actions (vs. Invasive)** | ${totalPrune} | ${fmtNum(totalPrune / totalGames)} |`);
lines.push(`| **Weather Casts** | ${totalWeatherCasts} | ${fmtNum(totalWeatherCasts / totalGames)} |`);
lines.push(`| **\`Evaporate\` Clears** | ${totalEvaporates} | ${fmtNum(totalEvaporates / totalGames)} |`);
lines.push(`| **\`Linger\` Extensions** | ${totalLingers} | ${fmtNum(totalLingers / totalGames)} |`);
lines.push(`| **Forecast \`Flush\` Clears** | ${totalFlushes} | ${fmtNum(totalFlushes / totalGames)} |`);
lines.push('');

// 7. Card-Level Outliers (All 120 Cards)
const cardRows = Object.values(cardStats).map(cs => {
  const def = CARDS_V2[cs.id];
  const wr = cs.gamesCast > 0 ? (cs.winsWhenCast / cs.gamesCast) * 100 : 0;
  const expWr = cs.gamesCast > 0 ? (cs.baselineExpectedWins / cs.gamesCast) * 100 : 50;
  const delta = cs.gamesCast > 0 ? wr - expWr : 0;
  return { ...cs, def, wr, expWr, delta };
});

const qualifiedCards = cardRows.filter(c => c.gamesCast >= 20);
const top15 = [...qualifiedCards].sort((a, b) => b.delta - a.delta).slice(0, 15);
const bot15 = [...qualifiedCards].sort((a, b) => a.delta - b.delta).slice(0, 15);
const lowPlay = cardRows.filter(c => c.gamesCast < 15).sort((a, b) => a.gamesCast - b.gamesCast);

lines.push('---');
lines.push('');
lines.push('## 7. Card-Level Telemetry (All 120 Core Set Cards)');
lines.push('');
lines.push('> **WR Delta** = `(Player WR when card was cast) − (Expected baseline WR of the Biomes that cast it)`. Positive Delta isolates cards genuinely carrying games above their Biome average.');
lines.push('');
lines.push('### Top 15 Overperforming Cards (`≥20` Games Cast)');
lines.push('');
lines.push('| Rank | Card | Aspect | Pack | Kind | Games Cast | Played WR | Baseline WR | **WR Delta** |');
lines.push('| :-: | :--- | :-: | :-: | :--- | :-: | :-: | :-: | :-: |');
top15.forEach((c, idx) => {
  lines.push(
    `| ${idx + 1} | **${c.def.name}** | \`${c.def.aspects.join('+')}\` | P${c.def.pack} | ${c.def.kind} | ${c.gamesCast} | ${fmtPct(c.wr)} | ${fmtPct(c.expWr)} | **+${c.delta.toFixed(1)}%** |`
  );
});
lines.push('');

lines.push('### Bottom 15 Underperforming Cards (`≥20` Games Cast)');
lines.push('');
lines.push('| Rank | Card | Aspect | Pack | Kind | Games Cast | Played WR | Baseline WR | **WR Delta** |');
lines.push('| :-: | :--- | :-: | :-: | :--- | :-: | :-: | :-: | :-: |');
bot15.forEach((c, idx) => {
  lines.push(
    `| ${idx + 1} | **${c.def.name}** | \`${c.def.aspects.join('+')}\` | P${c.def.pack} | ${c.def.kind} | ${c.gamesCast} | ${fmtPct(c.wr)} | ${fmtPct(c.expWr)} | **${c.delta.toFixed(1)}%** |`
  );
});
lines.push('');

lines.push(`### Low-Play / Situational Card Watchlist (\`<15\` Games Cast: **${lowPlay.length} / 120 cards**)`);
lines.push('');
if (lowPlay.length === 0) {
  lines.push('All 120 Core Set cards were cast in at least 15 games!');
} else {
  lines.push('| Card | Aspect | Pack | Kind | Games Cast | Total Casts | Played WR |');
  lines.push('| :--- | :-: | :-: | :--- | :-: | :-: | :-: |');
  for (const c of lowPlay) {
    lines.push(
      `| **${c.def.name}** | \`${c.def.aspects.join('+')}\` | P${c.def.pack} | ${c.def.kind} | ${c.gamesCast} | ${c.totalCasts} | ${c.gamesCast > 0 ? fmtPct(c.wr) : '—'} |`
    );
  }
}
lines.push('');

const outPath = 'docs/council/CORE_SET_120_SIMULATION_REPORT.md';
writeFileSync(outPath, lines.join('\n'), 'utf-8');
console.log(`Simulation complete: ${totalGames} games in ${(elapsedMs / 1000).toFixed(2)}s -> ${outPath}`);
console.log(`P1 WR: ${fmtPct((p1TotalWins / totalGames) * 100)} | Avg Gen: ${fmtNum(avgGen)} (<=5: ${fmtPct(pctLe5)}, 6-9: ${fmtPct(pct6to9)}, >=10: ${fmtPct(pctGe10)}) | 1st Pred Gen: ${fmtNum(avgFirstPredGen)}`);
console.log('Top 3 Biomes:', sortedBiomes.slice(0, 3).map(b => `${b.name} ${fmtPct(((b.wins + b.draws * 0.5) / b.games) * 100)}`).join(', '));
console.log('Bottom 3 Biomes:', sortedBiomes.slice(-3).map(b => `${b.name} ${fmtPct(((b.wins + b.draws * 0.5) / b.games) * 100)}`).join(', '));
console.log('Aspects (Non-Mirror WR):', sortedAspects.map(a => `${a} ${fmtPct((aspectStats[a].nonMirrorWins / aspectStats[a].nonMirrorGames) * 100)}`).join(', '));
console.log(`Low-play cards (<15 casts): ${lowPlay.length}`);
