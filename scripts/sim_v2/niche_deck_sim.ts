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
import { CORE_NICHE_LIST } from './niches';
import type { Aspect, GameState, PlayerId, SimExperimentConfig } from './types';

const GAMES_PER_SIDE = 5; // 45 matchups * 10 = 450 games per arm (900 total)

interface ArmSpec {
  id: string;
  label: string;
  config: SimExperimentConfig;
}

const ARMS: ArmSpec[] = [
  {
    id: 'CTRL',
    label: 'Control: 1->2 Dawn Draw · Static Current Niches',
    config: { dawnDraw: [1, 2], nicheSchedule: 'current' },
  },
  {
    id: 'DL023',
    label: 'DL-023: 1->2 Dawn Draw · 16-Card Tiered Utility Niche Deck',
    config: { dawnDraw: [1, 2], nicheSchedule: 'tiered_deck' },
  },
];

interface StructSnap {
  bio: number;
  orgScore: number;
  structScore: number;
}

function measureStructure(state: GameState, pid: PlayerId): StructSnap {
  const p = state.players[pid];
  let energyCap = 0;
  let preyCount = 0;
  let predCount = 0;
  let boardPower = 0;
  for (const u of p.board) {
    if (isInvasive(u) || u.isWanderingToken) continue;
    if (isFlora(u)) {
      if (u.isPeat) energyCap += 1;
      else if (u.isFodder) energyCap += 0;
      else if (u.isUmbralSoil || u.reclaimedAspect) energyCap += 1;
      else energyCap += CARDS_V2[u.defId]?.energyAmount ?? 0;
    } else if (getUnitKind(u) === 'Prey') {
      preyCount++;
      boardPower += CARDS_V2[u.defId]?.forage ?? 0;
    } else if (getUnitKind(u) === 'Predator') {
      predCount++;
      boardPower += (CARDS_V2[u.defId]?.threat ?? 0) * 1.5;
    }
  }
  const adapts = state.adaptations.filter(a => a.owner === pid).length;
  return {
    bio: p.biomass,
    orgScore: preyCount + predCount * 1.5,
    structScore: energyCap * 2.5 + boardPower + adapts * 2.5,
  };
}

function runArm(arm: ArmSpec) {
  let games = 0;
  let p1Wins = 0;
  let draws = 0;
  let genSum = 0;
  let cap16 = 0;
  let dawnHandSum = 0;
  let dawnHandCnt = 0;
  let dawnCap10 = 0;
  let passHandSum = 0;
  let passHandCnt = 0;
  let pitches = 0;
  let phenomTotal = 0;
  let crTotal = 0;
  let g3Niches = 0;
  let g3Cont = 0;
  let g3Uncont = 0;
  let g3Empty = 0;
  let g3PredClash = 0;
  let gamesWithClash = 0;
  let wpSpawned = 0;
  let wpCommitted = 0;
  let wpClashes = 0;

  const byGen = new Map<
    number,
    { stdC: number; stdU: number; stdE: number; priC: number; priU: number; priE: number; secC: number; secU: number; secE: number; handshake: number; gens: number }
  >();
  const nicheStats = new Map<string, { shown: number; cont: number; uncont: number; empty: number; won: number; winnerWonGame: number }>();

  const structGen: Record<number, { dblN: number; dblW: number; splitN: number; ecoW: number; rushW: number }> = {
    4: { dblN: 0, dblW: 0, splitN: 0, ecoW: 0, rushW: 0 },
    5: { dblN: 0, dblW: 0, splitN: 0, ecoW: 0, rushW: 0 },
    6: { dblN: 0, dblW: 0, splitN: 0, ecoW: 0, rushW: 0 },
  };

  const aspectNm: Record<Aspect, { w: number; g: number }> = {
    V: { w: 0, g: 0 },
    Q: { w: 0, g: 0 },
    U: { w: 0, g: 0 },
    A: { w: 0, g: 0 },
    F: { w: 0, g: 0 },
  };
  const biomeW: Record<string, { w: number; g: number }> = {};
  for (const b of BIOME_DECKS) biomeW[b.id] = { w: 0, g: 0 };

  let seed = 20271101;
  for (let i = 0; i < BIOME_DECKS.length; i++) {
    for (let j = i + 1; j < BIOME_DECKS.length; j++) {
      for (let rep = 0; rep < GAMES_PER_SIDE * 2; rep++) {
        const swap = rep >= GAMES_PER_SIDE;
        const d1 = swap ? BIOME_DECKS[j] : BIOME_DECKS[i];
        const d2 = swap ? BIOME_DECKS[i] : BIOME_DECKS[j];
        const s = createSimGame(d1, d2, seed++, arm.config);

        const snaps: Record<number, { p1: StructSnap; p2: StructSnap }> = {};
        const wonNichesThisGame: Array<{ defId: string; winner: PlayerId }> = [];
        let lastGen = 0;
        let hadClash = false;

        let safety = 0;
        while (s.winner === null && safety < 4000) {
          safety++;
          if (s.generation !== lastGen) {
            lastGen = s.generation;
            for (const pid of ['p1', 'p2'] as PlayerId[]) {
              const hl = s.players[pid].hand.length;
              dawnHandSum += hl;
              dawnHandCnt++;
              if (hl >= 10) dawnCap10++;
              wpSpawned += s.players[pid].board.filter(u => u.isWanderingToken).length;
            }
          }

          if (s.players.p1.passed && s.players.p2.passed) {
            const gen = s.generation;
            for (const pid of ['p1', 'p2'] as PlayerId[]) {
              passHandSum += s.players[pid].hand.length;
              passHandCnt++;
              wpCommitted += s.players[pid].board.filter(u => u.isWanderingToken && u.location.kind === 'niche').length;
            }

            const unlocked = s.activeNiches.filter(n => !n.sealed);
            const d1m = assignDriftHeuristic(s, 'p1');
            const d2m = assignDriftHeuristic(s, 'p2');

            const gr = byGen.get(gen) ?? { stdC: 0, stdU: 0, stdE: 0, priC: 0, priU: 0, priE: 0, secC: 0, secU: 0, secE: 0, handshake: 0, gens: 0 };
            gr.gens++;
            const stdOwners: Array<'AB' | 'A' | 'B' | 'E'> = [];

            for (const n of unlocked) {
              const isPond = Boolean(n.constructedOwner || n.temporaryGlade);
              const cntSide = (pid: PlayerId, dm: Record<string, string>) => {
                let prey = 0, pred = 0, wp = 0;
                for (const u of s.players[pid].board) {
                  if (isInvasive(u)) continue;
                  const inHere =
                    (u.location.kind === 'niche' && u.location.nicheId === n.id) ||
                    (u.location.kind === 'currents' && (dm[u.uid] ?? unlocked[0].id) === n.id);
                  if (!inHere) continue;
                  if (getUnitKind(u) === 'Prey') prey++;
                  else if (getUnitKind(u) === 'Predator') {
                    pred++;
                    if (u.isWanderingToken) wp++;
                  }
                }
                return { prey, pred, wp };
              };
              const c1 = cntSide('p1', d1m);
              const c2 = cntSide('p2', d2m);
              const h1 = c1.prey + c1.pred > 0;
              const h2 = c2.prey + c2.pred > 0;
              const st: 'AB' | 'A' | 'B' | 'E' = h1 && h2 ? 'AB' : h1 ? 'A' : h2 ? 'B' : 'E';

              if (gen >= 3) {
                g3Niches++;
                if (st === 'AB') g3Cont++;
                else if (st === 'E') g3Empty++;
                else g3Uncont++;
                if (c1.pred > 0 && c2.pred > 0) {
                  g3PredClash++;
                  hadClash = true;
                  if (c1.wp > 0 || c2.wp > 0) wpClashes++;
                }
              }

              if (!isPond) {
                stdOwners.push(st);
                if (st === 'AB') gr.stdC++;
                else if (st === 'E') gr.stdE++;
                else gr.stdU++;

                const isPrimary = n.defId === 'great_stampede' || n.defId === 'sunken_reef';
                const isSecondary = gen >= 5 && !isPrimary;
                if (isPrimary) {
                  if (st === 'AB') gr.priC++;
                  else if (st === 'E') gr.priE++;
                  else gr.priU++;
                } else if (isSecondary) {
                  if (st === 'AB') gr.secC++;
                  else if (st === 'E') gr.secE++;
                  else gr.secU++;
                }
              }

              if (n.defId) {
                const ns = nicheStats.get(n.defId) ?? { shown: 0, cont: 0, uncont: 0, empty: 0, won: 0, winnerWonGame: 0 };
                ns.shown++;
                if (st === 'AB') ns.cont++;
                else if (st === 'E') ns.empty++;
                else ns.uncont++;
                nicheStats.set(n.defId, ns);
              }
            }
            if (stdOwners.length === 2 && ((stdOwners[0] === 'A' && stdOwners[1] === 'B') || (stdOwners[0] === 'B' && stdOwners[1] === 'A'))) {
              gr.handshake++;
            }
            byGen.set(gen, gr);

            // Track Niche winners via biomass/nicheWins delta for per-Niche win-rate analysis (single standard utility wins)
            const prevWins1 = s.players.p1.nicheWinsThisGen;
            const prevWins2 = s.players.p2.nicheWinsThisGen;
            const preNiches = unlocked.map(n => ({ id: n.id, defId: n.defId, p1Has: s.players.p1.board.some(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && ((u.location.kind === 'niche' && u.location.nicheId === n.id) || (u.location.kind === 'currents' && (d1m[u.uid] ?? unlocked[0].id) === n.id))), p2Has: s.players.p2.board.some(u => getUnitKind(u) === 'Prey' && !isInvasive(u) && ((u.location.kind === 'niche' && u.location.nicheId === n.id) || (u.location.kind === 'currents' && (d2m[u.uid] ?? unlocked[0].id) === n.id))) }));
            void prevWins1;
            void prevWins2;

            // Snapshot who clearly wins each uncontested defId niche before Dusk
            for (const pn of preNiches) {
              if (!pn.defId) continue;
              if (pn.p1Has && !pn.p2Has) wonNichesThisGame.push({ defId: pn.defId, winner: 'p1' });
              else if (pn.p2Has && !pn.p1Has) wonNichesThisGame.push({ defId: pn.defId, winner: 'p2' });
            }

            resolveDusk(s, assignDriftHeuristic);

            if (gen >= 4 && gen <= 6) {
              snaps[gen] = { p1: measureStructure(s, 'p1'), p2: measureStructure(s, 'p2') };
            }
            continue;
          }

          let pid = s.activePlayer;
          if (s.players[pid].passed) {
            pid = otherPlayer(pid);
            s.activePlayer = pid;
          }
          const act = chooseHeuristicAction(s, pid);
          if (act.type === 'pitch_flora') pitches++;
          if (!applyAction(s, pid, act)) {
            applyAction(s, pid, { type: 'pass' });
          }
          const nextPid = otherPlayer(pid);
          s.activePlayer = s.players[nextPid].passed ? pid : nextPid;
        }

        games++;
        genSum += s.generation;
        if (s.generation >= 16) cap16++;
        if (s.winner === 'p1') p1Wins++;
        else if (s.winner === 'draw') draws++;
        if (hadClash) gamesWithClash++;

        phenomTotal += s.telemetry.phenomenaCast.p1 + s.telemetry.phenomenaCast.p2;
        crTotal += s.telemetry.creaturesPlayed.p1 + s.telemetry.creaturesPlayed.p2;

        biomeW[d1.id].g++;
        biomeW[d2.id].g++;
        if (s.winner === 'p1') biomeW[d1.id].w++;
        else if (s.winner === 'p2') biomeW[d2.id].w++;
        else {
          biomeW[d1.id].w += 0.5;
          biomeW[d2.id].w += 0.5;
        }

        for (const a of ['V', 'Q', 'U', 'A', 'F'] as Aspect[]) {
          const in1 = d1.aspects.includes(a);
          const in2 = d2.aspects.includes(a);
          if (in1 === in2) continue;
          aspectNm[a].g++;
          if ((in1 && s.winner === 'p1') || (in2 && s.winner === 'p2')) aspectNm[a].w++;
          else if (s.winner === 'draw') aspectNm[a].w += 0.5;
        }

        for (const wn of wonNichesThisGame) {
          const ns = nicheStats.get(wn.defId);
          if (ns) {
            ns.won++;
            if (s.winner === wn.winner) ns.winnerWonGame++;
          }
        }

        for (const gKey of [4, 5, 6] as const) {
          const sn = snaps[gKey];
          if (!sn || s.winner === 'draw' || !s.winner) continue;
          const bDiff = sn.p1.bio - sn.p2.bio;
          const sDiff = sn.p1.structScore - sn.p2.structScore;
          if (bDiff !== 0 && Math.abs(sDiff) >= 1.5) {
            const bioLeader: PlayerId = bDiff > 0 ? 'p1' : 'p2';
            const structLeader: PlayerId = sDiff > 0 ? 'p1' : 'p2';
            if (bioLeader === structLeader) {
              structGen[gKey].dblN++;
              if (s.winner === bioLeader) structGen[gKey].dblW++;
            } else {
              structGen[gKey].splitN++;
              if (s.winner === structLeader) structGen[gKey].ecoW++;
              else structGen[gKey].rushW++;
            }
          }
        }
      }
    }
  }

  const pct = (a: number, b: number) => (b ? ((a / b) * 100).toFixed(1) + '%' : '-');
  const aspectRates = (['V', 'Q', 'U', 'A', 'F'] as Aspect[]).map(a => ({
    a,
    wr: (aspectNm[a].w / Math.max(1, aspectNm[a].g)) * 100,
  }));
  aspectRates.sort((x, y) => y.wr - x.wr);
  const aspectSpread = aspectRates[0].wr - aspectRates[aspectRates.length - 1].wr;

  const biomeRates = BIOME_DECKS.map(b => ({
    id: b.id,
    name: b.name,
    wr: (biomeW[b.id].w / Math.max(1, biomeW[b.id].g)) * 100,
  })).sort((x, y) => y.wr - x.wr);
  const biomeSpread = biomeRates[0].wr - biomeRates[biomeRates.length - 1].wr;

  return {
    arm,
    games,
    avgGen: (genSum / games).toFixed(2),
    cap16Pct: pct(cap16, games),
    p1Wr: pct(p1Wins, games - draws),
    dawnHand: (dawnHandSum / dawnHandCnt).toFixed(2),
    dawnCap10Pct: pct(dawnCap10, dawnHandCnt),
    passHand: (passHandSum / passHandCnt).toFixed(2),
    pitchesPerPlayer: (pitches / (games * 2)).toFixed(2),
    phenomPerPlayer: (phenomTotal / (games * 2)).toFixed(2),
    crPerPlayer: (crTotal / (games * 2)).toFixed(2),
    g3ContPct: pct(g3Cont, g3Niches),
    g3UncontPct: pct(g3Uncont, g3Niches),
    g3EmptyPct: pct(g3Empty, g3Niches),
    g3PredClashPct: pct(g3PredClash, g3Niches),
    gamesWithClashPct: pct(gamesWithClash, games),
    wpSpawned,
    wpCommitted,
    wpClashes,
    byGen,
    nicheStats,
    structGen,
    aspectRates,
    aspectSpread,
    biomeRates,
    biomeSpread,
  };
}

const results = ARMS.map(runArm);

for (const r of results) {
  console.log(`\n================================================================`);
  console.log(`${r.arm.label} (${r.games} games)`);
  console.log(
    `AvgGen: ${r.avgGen} | Cap16: ${r.cap16Pct} | P1: ${r.p1Wr} | Dawn/PassHand: ${r.dawnHand}/${r.passHand} (10-cap ${r.dawnCap10Pct}) | Pitches/p: ${r.pitchesPerPlayer}`
  );
  console.log(
    `Phenom/Cr per p: ${r.phenomPerPlayer} / ${r.crPerPlayer} | G3+ Cont/Uncont/Empty: ${r.g3ContPct} / ${r.g3UncontPct} / ${r.g3EmptyPct} | PredClash(Niche/Game): ${r.g3PredClashPct} / ${r.gamesWithClashPct}`
  );
  console.log(
    `Wandering Predators: spawned=${r.wpSpawned} (${(r.wpSpawned / r.games).toFixed(2)}/game) | committed=${r.wpCommitted} | clashes=${r.wpClashes}`
  );
  console.log(
    `5-Aspect Spread: ${r.aspectSpread.toFixed(1)}pp | ` + r.aspectRates.map(x => `${x.a}:${x.wr.toFixed(1)}%`).join(' ')
  );
  console.log(
    `10-Biome Spread: ${r.biomeSpread.toFixed(1)}pp | Top: ${r.biomeRates[0].id} ${r.biomeRates[0].wr.toFixed(1)}% | Bot: ${r.biomeRates[9].id} ${r.biomeRates[9].wr.toFixed(1)}%`
  );
  for (const g of [4, 5, 6] as const) {
    const sg = r.structGen[g];
    const dbl = sg.dblN ? ((sg.dblW / sg.dblN) * 100).toFixed(1) + '%' : '-';
    const eco = sg.splitN ? ((sg.ecoW / sg.splitN) * 100).toFixed(1) + '%' : '-';
    const rush = sg.splitN ? ((sg.rushW / sg.splitN) * 100).toFixed(1) + '%' : '-';
    console.log(`  Structure Gen ${g}: Double-Leader Win=${dbl} (n=${sg.dblN}) | Split(Eco ${eco} vs Rush ${rush}, n=${sg.splitN})`);
  }
  const pct = (a: number, b: number) => (b ? ((a / b) * 100).toFixed(1) + '%' : '-');
  for (const gen of [2, 3, 4, 5, 6, 7, 8]) {
    const gr = r.byGen.get(gen);
    if (!gr) continue;
    const stT = gr.stdC + gr.stdU + gr.stdE;
    const pT = gr.priC + gr.priU + gr.priE;
    const sT = gr.secC + gr.secU + gr.secE;
    const extra = pT > 0 ? ` | PRI[C=${pct(gr.priC, pT)} U=${pct(gr.priU, pT)} E=${pct(gr.priE, pT)}] SEC[C=${pct(gr.secC, sT)} U=${pct(gr.secU, sT)} E=${pct(gr.secE, sT)}]` : '';
    console.log(
      `  Gen ${gen}: Std[C=${pct(gr.stdC, stT)} U=${pct(gr.stdU, stT)} E=${pct(gr.stdE, stT)}] Handshake=${pct(gr.handshake, gr.gens)}${extra}`
    );
  }
  if (r.nicheStats.size > 0) {
    console.log(`  Per-Niche Telemetry (DL-023):`);
    for (const def of CORE_NICHE_LIST) {
      const ns = r.nicheStats.get(def.id);
      if (!ns) continue;
      console.log(
        `    ${def.name.padEnd(26)} (${def.tier.padEnd(14)}, ${def.biomassPool}B): shown=${String(ns.shown).padStart(4)} C=${pct(ns.cont, ns.shown).padStart(5)} U=${pct(ns.uncont, ns.shown).padStart(5)} E=${pct(ns.empty, ns.shown).padStart(5)}`
      );
    }
  }
}

// Write concise markdown report
const dl = results[1];
const ctrl = results[0];
const pct = (a: number, b: number) => (b ? ((a / b) * 100).toFixed(1) + '%' : '-');
let md = `# Core Set DL-023 — Tiered Utility Niche Deck Simulation Report\n\n`;
md += `**Sample:** 900 full games (450 Control vs. 450 \`DL-023\` Tiered Utility Niche Deck, both under \`1 → 2\` Dawn Draw across all 45 non-mirror Biome pairs).\n\n`;
md += `## Headline Comparison\n\n`;
md += `| Metric | Control (\`1→2\` Draw, Static Niches) | \`DL-023\` (\`1→2\` Draw + 16-Card Niche Deck) |\n`;
md += `| :--- | :---: | :---: |\n`;
md += `| Avg Finish Gen / Cap-16 | \`${ctrl.avgGen}\` / \`${ctrl.cap16Pct}\` | \`${dl.avgGen}\` / \`${dl.cap16Pct}\` |\n`;
md += `| P1 Win Rate | \`${ctrl.p1Wr}\` | \`${dl.p1Wr}\` |\n`;
md += `| Dawn / Pass Hand (10-Cap %) | \`${ctrl.dawnHand}\` / \`${ctrl.passHand}\` (\`${ctrl.dawnCap10Pct}\`) | \`${dl.dawnHand}\` / \`${dl.passHand}\` (\`${dl.dawnCap10Pct}\`) |\n`;
md += `| Phenomena / Creatures per Player | \`${ctrl.phenomPerPlayer}\` / \`${ctrl.crPerPlayer}\` | \`${dl.phenomPerPlayer}\` / \`${dl.crPerPlayer}\` |\n`;
md += `| G3+ Contested / Uncontested / Empty | \`${ctrl.g3ContPct}\` / \`${ctrl.g3UncontPct}\` / \`${ctrl.g3EmptyPct}\` | \`${dl.g3ContPct}\` / \`${dl.g3UncontPct}\` / \`${dl.g3EmptyPct}\` |\n`;
md += `| Predator Clash (Niche / Game) | \`${ctrl.g3PredClashPct}\` / \`${ctrl.gamesWithClashPct}\` | \`${dl.g3PredClashPct}\` / \`${dl.gamesWithClashPct}\` |\n`;
md += `| Wandering Predators Spawned / Committed / Clashes | \`0\` | \`${dl.wpSpawned}\` (\`${(dl.wpSpawned / dl.games).toFixed(2)}/g\`) / \`${dl.wpCommitted}\` / \`${dl.wpClashes}\` |\n`;
md += `| 5-Aspect Non-Mirror Spread | \`${ctrl.aspectSpread.toFixed(1)}pp\` | \`${dl.aspectSpread.toFixed(1)}pp\` |\n`;
md += `| 10-Biome Spread | \`${ctrl.biomeSpread.toFixed(1)}pp\` | \`${dl.biomeSpread.toFixed(1)}pp\` |\n\n`;
md += `## All 16 Niches (DL-023 Telemetry)\n\n`;
md += `| Niche | Tier | Pool | Bounty | Shown | Contested | Uncontested | Empty |\n`;
md += `| :--- | :---: | :---: | :--- | :---: | :---: | :---: | :---: |\n`;
for (const def of CORE_NICHE_LIST) {
  const ns = dl.nicheStats.get(def.id);
  if (!ns) continue;
  md += `| **${def.name}** | \`${def.tier}\` | \`${def.biomassPool}B\` | ${def.summary} | \`${ns.shown}\` | \`${pct(ns.cont, ns.shown)}\` | \`${pct(ns.uncont, ns.shown)}\` | \`${pct(ns.empty, ns.shown)}\` |\n`;
}
writeFileSync('docs/council/CORE_SET_V15_NICHE_DECK_REPORT.md', md);
console.log('\nWrote docs/council/CORE_SET_V15_NICHE_DECK_REPORT.md');
