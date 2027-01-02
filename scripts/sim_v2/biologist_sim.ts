import { writeFileSync } from 'fs';
import { assignDriftHeuristic, chooseHeuristicAction } from './ai';
import { BIOLOGISTS_V2, BIOLOGIST_BY_BIOME, BIOLOGIST_LIST, type BiologistId } from './biologists';
import { CARDS_V2 } from './cards';
import { BIOME_DECKS } from './decks';
import { applyAction, createSimGame, getUnitKind, isCreature, isFlora, isInvasive, otherPlayer, resolveDusk } from './engine';
import type { Aspect, BiomeDeckDef, GameState, PlayerId, SimExperimentConfig } from './types';

interface ArmDef {
  id: string;
  label: string;
  config: SimExperimentConfig;
}

const ARMS: ArmDef[] = [
  {
    id: 'A_BASELINE',
    label: 'Arm A: Baseline v1.5 (No Biologists, No Sigs)',
    config: { dawnDraw: [1, 2], nicheSchedule: 'tiered_deck', enableBiologists: false, enableSignatureCards: false },
  },
  {
    id: 'B_BIO_ONLY',
    label: 'Arm B: Biologists Only (Base + Single-Use, No Sigs)',
    config: { dawnDraw: [1, 2], nicheSchedule: 'tiered_deck', enableBiologists: true, enableSignatureCards: false },
  },
  {
    id: 'C_SIG_ONLY',
    label: 'Arm C: Signature Cards Only (Guaranteed Draw, No Base/SU)',
    config: { dawnDraw: [1, 2], nicheSchedule: 'tiered_deck', enableBiologists: false, enableSignatureCards: true },
  },
  {
    id: 'D_FULL',
    label: 'Arm D: Full Biologists (Base + Single-Use + Guaranteed Sig)',
    config: { dawnDraw: [1, 2], nicheSchedule: 'tiered_deck', enableBiologists: true, enableSignatureCards: true },
  },
];

interface BioAgg {
  biomeId: string;
  biologistId: BiologistId;
  games: number;
  wins: number;
  baseTriggers: number;
  singleUseActivated: number;
  singleUseGenSum: number;
  singleUseWins: number;
  singleUseNotActGames: number;
  singleUseNotActWins: number;
  sigDrawnGames: number;
  sigPlayedGames: number;
  sigPlayGenSum: number;
  sigPlayedWins: number;
  sigNotPlayedWins: number;
  sigNotPlayedGames: number;
  totalBiomass: number;
}

interface ArmSummary {
  arm: ArmDef;
  games: number;
  p1Wins: number;
  draws: number;
  genSum: number;
  genDist: Record<number, number>;
  le6: number;
  le7: number;
  g8_9: number;
  ge10: number;
  cap16: number;
  dawnHandSum: number;
  dawnHandSamples: number;
  passHandSum: number;
  passHandSamples: number;
  phenomSum: number;
  creatureSum: number;
  floraSum: number;
  clashGames: number;
  totalNichesResolved: number;
  clashNiches: number;
  structComebackOpp: Record<number, number>;
  structComebackWin: Record<number, number>;
  aspectGames: Record<Aspect, number>;
  aspectWins: Record<Aspect, number>;
  bioStats: Record<string, BioAgg>;
  // Compare Signature Card played WR vs top Core Set Pack II/III staples
  staplePlayedGames: Record<string, number>;
  staplePlayedWins: Record<string, number>;
  stapleNotPlayedGames: Record<string, number>;
  stapleNotPlayedWins: Record<string, number>;
}

const COMPARE_STAPLES = [
  'blue_whale',
  'polar_bear',
  'woolly_mammoth',
  'cathedral_redwood',
  'orca_matriarch',
  'martial_eagle',
  'caracal_striker',
  'dam_building_beaver',
  'canopy_owl',
  'permafrost_reign',
];

function structuralScore(state: GameState, pid: PlayerId): number {
  const p = state.players[pid];
  const healthyFlora = p.board.filter(u => isFlora(u) && !u.stressed && !u.isFodder).length;
  const prey = p.board.filter(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && !u.stressed).length;
  const preds = p.board.filter(u => getUnitKind(u) === 'Predator' && !u.stressed).length;
  return healthyFlora * 2 + prey * 3 + preds * 4;
}

function runTrackedGame(deckA: BiomeDeckDef, deckB: BiomeDeckDef, seed: number, config: SimExperimentConfig) {
  const state = createSimGame(deckA, deckB, seed, config);
  let safetyCounter = 0;
  let dawnHandSum = 0;
  let dawnHandSamples = 0;
  let passHandSum = 0;
  let passHandSamples = 0;
  let lastRecordedDawnGen = 0;
  let clashNiches = 0;
  let totalNichesResolved = 0;
  const structLeadAtGen: Record<number, PlayerId | null> = {};

  while (state.winner === null && safetyCounter < 4000) {
    safetyCounter++;
    const p1 = state.players.p1;
    const p2 = state.players.p2;

    if (state.generation !== lastRecordedDawnGen) {
      lastRecordedDawnGen = state.generation;
      if (state.generation >= 2) {
        dawnHandSum += p1.hand.length + p2.hand.length;
        dawnHandSamples += 2;
      }
      if (state.generation === 4 || state.generation === 5 || state.generation === 6) {
        const s1 = structuralScore(state, 'p1');
        const s2 = structuralScore(state, 'p2');
        if (Math.abs(s1 - s2) >= 3) {
          structLeadAtGen[state.generation] = s1 > s2 ? 'p1' : 'p2';
        }
      }
    }

    if (p1.passed && p2.passed) {
      if (state.generation >= 2) {
        passHandSum += p1.hand.length + p2.hand.length;
        passHandSamples += 2;
        for (const n of state.activeNiches) {
          if (n.sealed) continue;
          totalNichesResolved++;
          const p1Pred = p1.board.some(u => getUnitKind(u) === 'Predator' && u.location.kind === 'niche' && u.location.nicheId === n.id);
          const p2Pred = p2.board.some(u => getUnitKind(u) === 'Predator' && u.location.kind === 'niche' && u.location.nicheId === n.id);
          if (p1Pred && p2Pred) clashNiches++;
        }
      }
      resolveDusk(state, assignDriftHeuristic);
      continue;
    }

    let pid = state.activePlayer;
    if (state.players[pid].passed) {
      pid = otherPlayer(pid);
      state.activePlayer = pid;
    }

    const action = chooseHeuristicAction(state, pid);
    const ok = applyAction(state, pid, action);
    if (!ok) {
      applyAction(state, pid, { type: 'pass' });
    }

    const nextPid = otherPlayer(pid);
    state.activePlayer = state.players[nextPid].passed ? pid : nextPid;
  }

  if (state.winner === null) {
    const b1 = state.players.p1.biomass;
    const b2 = state.players.p2.biomass;
    state.winner = b1 > b2 ? 'p1' : b2 > b1 ? 'p2' : 'draw';
  }

  return {
    state,
    dawnHandSum,
    dawnHandSamples,
    passHandSum,
    passHandSamples,
    clashNiches,
    totalNichesResolved,
    structLeadAtGen,
  };
}

function runArm(arm: ArmDef, gamesPerMatchupSide = 10): ArmSummary {
  const bioStats: Record<string, BioAgg> = {};
  for (const d of BIOME_DECKS) {
    const bio = BIOLOGIST_BY_BIOME[d.id];
    bioStats[d.id] = {
      biomeId: d.id,
      biologistId: bio.id,
      games: 0,
      wins: 0,
      baseTriggers: 0,
      singleUseActivated: 0,
      singleUseGenSum: 0,
      singleUseWins: 0,
      singleUseNotActGames: 0,
      singleUseNotActWins: 0,
      sigDrawnGames: 0,
      sigPlayedGames: 0,
      sigPlayGenSum: 0,
      sigPlayedWins: 0,
      sigNotPlayedWins: 0,
      sigNotPlayedGames: 0,
      totalBiomass: 0,
    };
  }

  const sum: ArmSummary = {
    arm,
    games: 0,
    p1Wins: 0,
    draws: 0,
    genSum: 0,
    genDist: {},
    le6: 0,
    le7: 0,
    g8_9: 0,
    ge10: 0,
    cap16: 0,
    dawnHandSum: 0,
    dawnHandSamples: 0,
    passHandSum: 0,
    passHandSamples: 0,
    phenomSum: 0,
    creatureSum: 0,
    floraSum: 0,
    clashGames: 0,
    totalNichesResolved: 0,
    clashNiches: 0,
    structComebackOpp: { 4: 0, 5: 0, 6: 0 },
    structComebackWin: { 4: 0, 5: 0, 6: 0 },
    aspectGames: { V: 0, Q: 0, U: 0, A: 0, F: 0 },
    aspectWins: { V: 0, Q: 0, U: 0, A: 0, F: 0 },
    bioStats,
    staplePlayedGames: Object.fromEntries(COMPARE_STAPLES.map(s => [s, 0])),
    staplePlayedWins: Object.fromEntries(COMPARE_STAPLES.map(s => [s, 0])),
    stapleNotPlayedGames: Object.fromEntries(COMPARE_STAPLES.map(s => [s, 0])),
    stapleNotPlayedWins: Object.fromEntries(COMPARE_STAPLES.map(s => [s, 0])),
  };

  let seedCounter = 1;
  for (let i = 0; i < BIOME_DECKS.length; i++) {
    for (let j = i + 1; j < BIOME_DECKS.length; j++) {
      const dA = BIOME_DECKS[i];
      const dB = BIOME_DECKS[j];
      for (let rep = 0; rep < gamesPerMatchupSide; rep++) {
        for (const [first, second] of [
          [dA, dB],
          [dB, dA],
        ] as [BiomeDeckDef, BiomeDeckDef][]) {
          const seed = 50000 + seedCounter * 37;
          seedCounter++;
          const res = runTrackedGame(first, second, seed, arm.config);
          const st = res.state;
          sum.games++;
          if (st.winner === 'p1') sum.p1Wins++;
          else if (st.winner === 'draw') sum.draws++;

          const g = st.generation;
          sum.genSum += g;
          sum.genDist[g] = (sum.genDist[g] ?? 0) + 1;
          if (g <= 6) sum.le6++;
          if (g <= 7) sum.le7++;
          if (g >= 8 && g <= 9) sum.g8_9++;
          if (g >= 10) sum.ge10++;
          if (g >= 16) sum.cap16++;

          sum.dawnHandSum += res.dawnHandSum;
          sum.dawnHandSamples += res.dawnHandSamples;
          sum.passHandSum += res.passHandSum;
          sum.passHandSamples += res.passHandSamples;
          sum.phenomSum += st.telemetry.phenomenaCast.p1 + st.telemetry.phenomenaCast.p2;
          sum.creatureSum += st.telemetry.creaturesPlayed.p1 + st.telemetry.creaturesPlayed.p2;
          sum.floraSum += st.telemetry.floraPlayed.p1 + st.telemetry.floraPlayed.p2;
          sum.totalNichesResolved += res.totalNichesResolved;
          sum.clashNiches += res.clashNiches;
          if (res.clashNiches > 0) sum.clashGames++;

          for (const checkGen of [4, 5, 6] as const) {
            const leader = res.structLeadAtGen[checkGen];
            if (leader && st.winner !== 'draw') {
              sum.structComebackOpp[checkGen]++;
              if (st.winner !== leader) sum.structComebackWin[checkGen]++;
            }
          }

          for (const pid of ['p1', 'p2'] as PlayerId[]) {
            const deck = pid === 'p1' ? first : second;
            const won = st.winner === pid;
            const agg = sum.bioStats[deck.id];
            agg.games++;
            if (won) agg.wins++;
            agg.totalBiomass += st.players[pid].biomass;
            agg.baseTriggers += st.telemetry.biologistBaseTriggers[pid];

            const suGen = st.telemetry.biologistSingleUseGen[pid];
            if (suGen !== null) {
              agg.singleUseActivated++;
              agg.singleUseGenSum += suGen;
              if (won) agg.singleUseWins++;
            } else {
              agg.singleUseNotActGames++;
              if (won) agg.singleUseNotActWins++;
            }

            const sigDrawGen = st.telemetry.signatureCardDrawnGen[pid];
            const sigPlayGen = st.telemetry.signatureCardPlayedGen[pid];
            if (sigDrawGen !== null) agg.sigDrawnGames++;
            if (sigPlayGen !== null) {
              agg.sigPlayedGames++;
              agg.sigPlayGenSum += sigPlayGen;
              if (won) agg.sigPlayedWins++;
            } else if (sigDrawGen !== null) {
              agg.sigNotPlayedGames++;
              if (won) agg.sigNotPlayedWins++;
            }

            for (const asp of deck.aspects) {
              sum.aspectGames[asp]++;
              if (won) sum.aspectWins[asp]++;
            }

            // Track staple play WR for decks containing that staple
            const deckCards = new Set([...deck.pack1, ...deck.pack2, ...deck.pack3]);
            for (const stId of COMPARE_STAPLES) {
              if (!deckCards.has(stId)) continue;
              const played = (st.telemetry.cardsPlayedByPlayer[pid][stId] ?? 0) > 0;
              if (played) {
                sum.staplePlayedGames[stId]++;
                if (won) sum.staplePlayedWins[stId]++;
              } else {
                sum.stapleNotPlayedGames[stId]++;
                if (won) sum.stapleNotPlayedWins[stId]++;
              }
            }
          }
        }
      }
    }
  }

  return sum;
}

const pct = (n: number, d: number) => (d === 0 ? '—' : `${((n / d) * 100).toFixed(1)}%`);
const num = (n: number, d: number) => (d === 0 ? '—' : (n / d).toFixed(2));

console.log('Running 4-Arm Controlled Biologist Simulation (4 × 900 = 3,600 games)...');
const t0 = Date.now();
const results = ARMS.map(arm => {
  const s = Date.now();
  const res = runArm(arm, 10);
  console.log(`  Finished ${arm.id} (${res.games} games) in ${((Date.now() - s) / 1000).toFixed(1)}s`);
  return res;
});
console.log(`All 3,600 games finished in ${((Date.now() - t0) / 1000).toFixed(1)}s.\n`);

const [armA, armB, armC, armD] = results;

const aspectSpread = (r: ArmSummary) => {
  const wrs = (['V', 'Q', 'U', 'A', 'F'] as Aspect[]).map(a => (r.aspectWins[a] / r.aspectGames[a]) * 100);
  return Math.max(...wrs) - Math.min(...wrs);
};
const biomeSpread = (r: ArmSummary) => {
  const wrs = Object.values(r.bioStats).map(b => (b.wins / b.games) * 100);
  return Math.max(...wrs) - Math.min(...wrs);
};

// Build markdown report
const lines: string[] = [];
lines.push('# Core Set v1.5 — 3,600-Game 4-Arm Biologist & Signature Card A/B Report');
lines.push('');
lines.push('> **Design:** 4 controlled arms × **900 games each** (`3,600` total games across all `45` Biome pairs × `20` games on identical RNG seeds).');
lines.push('> - **Arm A (Baseline):** `v1.5` locked ruleset (NO Biologists, NO Signature Cards)');
lines.push('> - **Arm B (Biologists Only):** `10` Base Passives + Single-Use Abilities ONLY (NO Signature Cards)');
lines.push('> - **Arm C (Signature Cards Only):** `10` Guaranteed Evolution Draw Signature Cards ONLY (NO Base/Single-Use)');
lines.push('> - **Arm D (Full Biologists):** Complete `Base Passive + Single-Use + Guaranteed Signature Card`');
lines.push('');

lines.push('## 1. Macro Pacing, Speed & Power Creep (4-Arm Comparison)');
lines.push('');
lines.push('| Metric | Arm A: Baseline | Arm B: Bio Only | Arm C: Sig Only | Arm D: Full | Δ (D − A) |');
lines.push('| :--- | :---: | :---: | :---: | :---: | :---: |');
lines.push(
  `| **Avg Finish Gen** | **${num(armA.genSum, armA.games)}** | ${num(armB.genSum, armB.games)} | ${num(armC.genSum, armC.games)} | **${num(armD.genSum, armD.games)}** | **${(armD.genSum / armD.games - armA.genSum / armA.games).toFixed(2)}** |`
);
lines.push(
  `| **Fast Finishes (≤Gen 6)** | ${pct(armA.le6, armA.games)} | ${pct(armB.le6, armB.games)} | ${pct(armC.le6, armC.games)} | ${pct(armD.le6, armD.games)} | ${(((armD.le6 - armA.le6) / armA.games) * 100).toFixed(1)}pp |`
);
lines.push(
  `| **Early Finishes (≤Gen 7)** | ${pct(armA.le7, armA.games)} | ${pct(armB.le7, armB.games)} | ${pct(armC.le7, armC.games)} | ${pct(armD.le7, armD.games)} | ${(((armD.le7 - armA.le7) / armA.games) * 100).toFixed(1)}pp |`
);
lines.push(
  `| **Sweet-Spot Finishes (Gen 8–9)** | ${pct(armA.g8_9, armA.games)} | ${pct(armB.g8_9, armB.games)} | ${pct(armC.g8_9, armC.games)} | ${pct(armD.g8_9, armD.games)} | ${(((armD.g8_9 - armA.g8_9) / armA.games) * 100).toFixed(1)}pp |`
);
lines.push(
  `| **Long Games (Gen 10+)** | ${pct(armA.ge10, armA.games)} | ${pct(armB.ge10, armB.games)} | ${pct(armC.ge10, armC.games)} | ${pct(armD.ge10, armD.games)} | ${(((armD.ge10 - armA.ge10) / armA.games) * 100).toFixed(1)}pp |`
);
lines.push(
  `| **Cap-16 Stalls** | ${pct(armA.cap16, armA.games)} | ${pct(armB.cap16, armB.games)} | ${pct(armC.cap16, armC.games)} | ${pct(armD.cap16, armD.games)} | ${(((armD.cap16 - armA.cap16) / armA.games) * 100).toFixed(1)}pp |`
);
lines.push(
  `| **P1 Win Rate** | ${pct(armA.p1Wins, armA.games)} | ${pct(armB.p1Wins, armB.games)} | ${pct(armC.p1Wins, armC.games)} | ${pct(armD.p1Wins, armD.games)} | ${(((armD.p1Wins - armA.p1Wins) / armA.games) * 100).toFixed(1)}pp |`
);
lines.push(
  `| **5-Aspect Spread** | **${aspectSpread(armA).toFixed(1)}pp** | ${aspectSpread(armB).toFixed(1)}pp | ${aspectSpread(armC).toFixed(1)}pp | **${aspectSpread(armD).toFixed(1)}pp** | **${(aspectSpread(armD) - aspectSpread(armA)).toFixed(1)}pp** |`
);
lines.push(
  `| **10-Biome Spread** | **${biomeSpread(armA).toFixed(1)}pp** | ${biomeSpread(armB).toFixed(1)}pp | ${biomeSpread(armC).toFixed(1)}pp | **${biomeSpread(armD).toFixed(1)}pp** | **${(biomeSpread(armD) - biomeSpread(armA)).toFixed(1)}pp** |`
);
lines.push(
  `| **Avg Dawn / Pass Hand** | ${num(armA.dawnHandSum, armA.dawnHandSamples)} / ${num(armA.passHandSum, armA.passHandSamples)} | ${num(armB.dawnHandSum, armB.dawnHandSamples)} / ${num(armB.passHandSum, armB.passHandSamples)} | ${num(armC.dawnHandSum, armC.dawnHandSamples)} / ${num(armC.passHandSum, armC.passHandSamples)} | ${num(armD.dawnHandSum, armD.dawnHandSamples)} / ${num(armD.passHandSum, armD.passHandSamples)} | — |`
);
lines.push(
  `| **Phenomena / Creatures per Side** | ${num(armA.phenomSum, armA.games * 2)} / ${num(armA.creatureSum, armA.games * 2)} | ${num(armB.phenomSum, armB.games * 2)} / ${num(armB.creatureSum, armB.games * 2)} | ${num(armC.phenomSum, armC.games * 2)} / ${num(armC.creatureSum, armC.games * 2)} | ${num(armD.phenomSum, armD.games * 2)} / ${num(armD.creatureSum, armD.games * 2)} | — |`
);
lines.push(
  `| **Predator Clash Games** | ${pct(armA.clashGames, armA.games)} | ${pct(armB.clashGames, armB.games)} | ${pct(armC.clashGames, armC.games)} | ${pct(armD.clashGames, armD.games)} | ${(((armD.clashGames - armA.clashGames) / armA.games) * 100).toFixed(1)}pp |`
);
lines.push(
  `| **Structural Comebacks (G4 / G5 / G6)** | ${pct(armA.structComebackWin[4], armA.structComebackOpp[4])} / ${pct(armA.structComebackWin[5], armA.structComebackOpp[5])} / ${pct(armA.structComebackWin[6], armA.structComebackOpp[6])} | ${pct(armB.structComebackWin[4], armB.structComebackOpp[4])} / ${pct(armB.structComebackWin[5], armB.structComebackOpp[5])} / ${pct(armB.structComebackWin[6], armB.structComebackOpp[6])} | ${pct(armC.structComebackWin[4], armC.structComebackOpp[4])} / ${pct(armC.structComebackWin[5], armC.structComebackOpp[5])} / ${pct(armC.structComebackWin[6], armC.structComebackOpp[6])} | ${pct(armD.structComebackWin[4], armD.structComebackOpp[4])} / ${pct(armD.structComebackWin[5], armD.structComebackOpp[5])} / ${pct(armD.structComebackWin[6], armD.structComebackOpp[6])} | — |`
);
lines.push('');

lines.push('## 2. 5-Aspect Win Rates Across Arms');
lines.push('');
lines.push('| Aspect | Arm A (Baseline) | Arm B (Bio Only) | Arm C (Sig Only) | Arm D (Full) | Δ (D − A) |');
lines.push('| :---: | :---: | :---: | :---: | :---: | :---: |');
for (const asp of ['V', 'Q', 'U', 'A', 'F'] as Aspect[]) {
  const wa = (armA.aspectWins[asp] / armA.aspectGames[asp]) * 100;
  const wb = (armB.aspectWins[asp] / armB.aspectGames[asp]) * 100;
  const wc = (armC.aspectWins[asp] / armC.aspectGames[asp]) * 100;
  const wd = (armD.aspectWins[asp] / armD.aspectGames[asp]) * 100;
  lines.push(`| **${asp}** | ${wa.toFixed(1)}% | ${wb.toFixed(1)}% | ${wc.toFixed(1)}% | **${wd.toFixed(1)}%** | ${(wd - wa >= 0 ? '+' : '')}${(wd - wa).toFixed(1)}pp |`);
}
lines.push('');

lines.push('## 3. 10-Biome / 10-Biologist Win Rate Shift (Arm A → B → C → D)');
lines.push('');
lines.push('| Biome | Biologist | Sig Pack | Arm A | Arm B (Bio) | Arm C (Sig) | Arm D (Full) | Δ (D − A) |');
lines.push('| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |');
const sortedBiomes = [...BIOME_DECKS].sort((a, b) => armD.bioStats[b.id].wins - armD.bioStats[a.id].wins);
for (const d of sortedBiomes) {
  const bio = BIOLOGIST_BY_BIOME[d.id];
  const wa = (armA.bioStats[d.id].wins / armA.bioStats[d.id].games) * 100;
  const wb = (armB.bioStats[d.id].wins / armB.bioStats[d.id].games) * 100;
  const wc = (armC.bioStats[d.id].wins / armC.bioStats[d.id].games) * 100;
  const wd = (armD.bioStats[d.id].wins / armD.bioStats[d.id].games) * 100;
  lines.push(
    `| **${d.name}** | ${bio.name} | P${bio.signaturePack} | ${wa.toFixed(1)}% | ${wb.toFixed(1)}% | ${wc.toFixed(1)}% | **${wd.toFixed(1)}%** | ${(wd - wa >= 0 ? '+' : '')}${(wd - wa).toFixed(1)}pp |`
  );
}
lines.push('');

lines.push('## 4. Deep Dive (Arm D): Biologist Activity & Signature Card Dominance');
lines.push('');
lines.push('| Biologist (Biome) | Base Trig/G | SU Rate (Avg Gen) | WR w/ SU vs No SU | Sig Card (Pack) | Sig Played % (Avg Gen) | WR Played vs Drawn-Not-Played |');
lines.push('| :--- | :---: | :---: | :---: | :--- | :---: | :---: |');
for (const d of sortedBiomes) {
  const bio = BIOLOGIST_BY_BIOME[d.id];
  const s = armD.bioStats[d.id];
  const sigDef = CARDS_V2[bio.signatureCardId];
  lines.push(
    `| **${bio.name}** (${d.aspects.join('+')}) | ${num(s.baseTriggers, s.games)} | ${pct(s.singleUseActivated, s.games)} (G${num(s.singleUseGenSum, s.singleUseActivated)}) | ${pct(s.singleUseWins, s.singleUseActivated)} vs ${pct(s.singleUseNotActWins, s.singleUseNotActGames)} | ${sigDef.name} (P${bio.signaturePack}) | ${pct(s.sigPlayedGames, s.sigDrawnGames)} (G${num(s.sigPlayGenSum, s.sigPlayedGames)}) | ${pct(s.sigPlayedWins, s.sigPlayedGames)} vs ${pct(s.sigNotPlayedWins, s.sigNotPlayedGames)} |`
  );
}
lines.push('');

lines.push('## 5. Benchmark Check: Signature Cards vs. Top Core Set Staples (Played WR Lift in Arm D)');
lines.push('');
lines.push('| Core Set Staple | Played % (in own decks) | WR When Played | WR When Not Played | Lift |');
lines.push('| :--- | :---: | :---: | :---: | :---: |');
for (const stId of COMPARE_STAPLES) {
  const pG = armD.staplePlayedGames[stId];
  const nG = armD.stapleNotPlayedGames[stId];
  const pWR = pG > 0 ? (armD.staplePlayedWins[stId] / pG) * 100 : 0;
  const nWR = nG > 0 ? (armD.stapleNotPlayedWins[stId] / nG) * 100 : 0;
  lines.push(
    `| **${CARDS_V2[stId].name}** (P${CARDS_V2[stId].pack}) | ${pct(pG, pG + nG)} | ${pWR.toFixed(1)}% | ${nWR.toFixed(1)}% | ${(pWR - nWR >= 0 ? '+' : '')}${(pWR - nWR).toFixed(1)}pp |`
  );
}

const report = lines.join('\n') + '\n';
writeFileSync('docs/council/CORE_SET_V15_BIOLOGIST_SIM_REPORT.md', report);
console.log(report);
