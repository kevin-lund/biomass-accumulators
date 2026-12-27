import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseAiAction } from './ai.ts';
import { NICHES } from './cards.ts';
import {
  applyAction,
  canCommitToSlot,
  createGame,
  getHandRefillTarget,
  getPlayerBiomass,
  isOrganismDormant,
} from './engine.ts';

test('v0.2 createGame initializes 0 Biomass, Epoch I, 5-card hands, and 20 Biomass goal', () => {
  const state = createGame({
    p1Name: 'Aris',
    p2Name: 'Mara',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 42,
  });
  assert.equal(state.generation, 1);
  assert.equal(state.phase, 'daylight');
  assert.equal(state.biomassGoal, 20);
  assert.equal(state.players.p1.biomass, 0);
  assert.equal(state.players.p1.epoch, 1);
  assert.equal(getHandRefillTarget(state.players.p1.epoch), 5);
  assert.equal(state.players.p1.hand.length, 5);
  assert.equal(state.players.p2.hand.length, 5);
});

test('physical food-chain links snap immediately when host Plant is Stressed and recover via Migration', () => {
  let state = createGame({
    p1Name: 'Aris',
    p2Name: 'Mara',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 101,
  });

  // Give Aris 2 Desert Scrubs, Horned Lizard docked on Scrub #1, Sidewinder docked on Horned Lizard
  state.players.p1.board = [
    {
      uid: 'plant-1', defId: 'desert_scrub', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'plant-2', defId: 'desert_scrub', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'prey-1', defId: 'horned_lizard', owner: 'p1', hostUids: ['plant-1'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'pred-1', defId: 'sidewinder', owner: 'p1', hostUids: ['prey-1'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
  ];

  assert.equal(isOrganismDormant(state, state.players.p1.board[2]), false);
  assert.equal(isOrganismDormant(state, state.players.p1.board[3]), false);

  // Stress Plant #1 -> Horned Lizard AND Sidewinder both immediately become Dormant!
  state.players.p1.board[0].stressed = true;
  assert.equal(isOrganismDormant(state, state.players.p1.board[2]), true, 'Prey should be Dormant when its Plant is Stressed');
  assert.equal(isOrganismDormant(state, state.players.p1.board[3]), true, 'Predator should cascade Dormant when its Prey is Dormant');

  // Migrate Horned Lizard onto spare Plant #2 -> BOTH Horned Lizard and Sidewinder immediately re-activate!
  state = applyAction(state, { type: 'MIGRATE_CREATURE', player: 'p1', creatureUid: 'prey-1', hostUids: ['plant-2'] });
  assert.equal(isOrganismDormant(state, state.players.p1.board[2]), false, 'Prey should be Active after Migrating');
  assert.equal(isOrganismDormant(state, state.players.p1.board[3]), false, 'Predator should automatically re-activate once Prey is fed');
});

test('Ambush from hand hides card identity until Dusk, then flips, awards Biomass, and docks Home', () => {
  let state = createGame({
    p1Name: 'Aris',
    p2Name: 'Mara',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 77,
  });
  state.generation = 2;
  state.activeNiches = ['sunlit_clearing', 'tidal_pool'];
  state.activePlayer = 'p2';
  state.players.p2.hand = ['blind_cave_fish'];
  state.players.p2.board = [
    {
      uid: 'q1', defId: 'kelp_bed', owner: 'p2', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'u1', defId: 'cavern_moss', owner: 'p2', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
  ];

  // Mara plays Blind Cave Fish face-down straight from hand into Sunlit Clearing!
  state = applyAction(state, {
    type: 'AMBUSH_FROM_HAND',
    player: 'p2',
    handIndex: 0,
    nicheId: 'sunlit_clearing',
    slotId: 'lush_patch',
  });
  assert.equal(state.lastActionEvent?.kind, 'ambush');
  assert.equal(state.lastActionEvent?.isHiddenAmbush, true);
  assert.equal(state.lastActionEvent?.defId, undefined, 'Ambush from hand MUST NEVER leak defId!');

  // Both pass -> Dusk resolves -> Blind Cave Fish flips, wins Sunlit Clearing (+2 Bio + Bonus Dawn Draw), docks onto Kelp/Moss, and Gen 3 evolves to Epoch II (Refill 6)!
  state = applyAction(state, { type: 'HARD_PASS', player: 'p1' });
  state = applyAction(state, { type: 'HARD_PASS', player: 'p2' });

  assert.equal(state.players.p2.biomass, 2, 'Mara should have permanently accumulated +2 Biomass from Sunlit Clearing');
  assert.equal(state.generation, 3);
  assert.equal(state.players.p2.epoch, 2, 'Gen 3 Dawn should automatically evolve to Epoch II');
  assert.ok(state.players.p2.hand.length >= 7, `Expected Refill 6 + Bonus Dawn Draws (>=7), got ${state.players.p2.hand.length}`);
  const fish = state.players.p2.board.find(u => u.defId === 'blind_cave_fish');
  assert.ok(fish && fish.hostUids.length === 1, 'Flipped Ambush creature should dock onto an open matching Plant at Dusk');
});

test('face-down Wasteland provides +1 Colorless Mana with 0 Food Sockets', () => {
  let state = createGame({
    p1Name: 'Aris',
    p2Name: 'Mara',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 12,
  });
  const startHand = state.players.p1.hand.length;
  state = applyAction(state, { type: 'PLAY_WASTELAND', player: 'p1', handIndex: 0 });
  assert.equal(state.players.p1.hand.length, startHand - 1);
  assert.equal(state.players.p1.board.length, 1);
  assert.equal(state.players.p1.board[0].isWasteland, true);
  assert.equal(state.lastActionEvent?.kind, 'play_wasteland');
});

test('full v0.2 AI vs AI 1v1 match plays cleanly to 15 Biomass in the 5-10 Generation sweet spot', () => {
  let state = createGame({
    p1Name: 'Dr. Solis (AI)',
    p2Name: 'Dr. Vance (AI)',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 2026,
  });
  let steps = 0;
  while (state.phase !== 'game_over' && steps < 500) {
    const actor = state.activePlayer;
    const action = chooseAiAction(state, actor);
    state = applyAction(state, action);
    steps += 1;
  }
  assert.equal(state.phase, 'game_over', `Expected match to finish cleanly (stopped at gen ${state.generation}, p1=${state.players.p1.biomass}, p2=${state.players.p2.biomass})`);
  assert.ok(state.winner === 'p1' || state.winner === 'p2');
  const winBio = getPlayerBiomass(state, state.winner!);
  assert.ok(winBio >= state.biomassGoal, `Winner should have >= ${state.biomassGoal} Biomass, got ${winBio}`);
  assert.ok(state.generation >= 4 && state.generation <= 12, `Expected healthy match pacing (4–12 Gens), finished at Gen ${state.generation}`);
  assert.ok(state.lastDuskReport, 'Expected lastDuskReport populated at final Census');
});

test('Dusk Niche combatSteps emits deterministic v0.4 Apex Standoff -> AoE Scare -> Surviving Prey Harvest math', () => {
  let state = createGame({
    p1Name: 'Aris',
    p2Name: 'Mara',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 314,
  });
  state.generation = 2;
  state.activeNiches = ['sunlit_clearing'];
  state.initiative = 'p1';
  state.activePlayer = 'p1';

  // Setup Sunlit Clearing (v0.4 compressed Threat):
  // P1: Jerboa (2F, +1F lush_patch = 3F) + Emperor Scorpion (2T, +1T tree_line = 3T)
  // P2: Krill Swarm (2F open_meadow) + face-down Ambush Abyssal Anglerfish (2T open_meadow, -2F to rival Prey!)
  state.players.p1.board = [
    {
      uid: 'p1-scrub', defId: 'desert_scrub', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p1-jerboa', defId: 'jerboa', owner: 'p1', hostUids: ['p1-scrub'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'lush_patch' },
    },
    {
      uid: 'p1-scorp', defId: 'emperor_scorpion', owner: 'p1', hostUids: ['p1-jerboa'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'tree_line' },
    },
  ];
  state.players.p2.board = [
    {
      uid: 'p2-kelp', defId: 'kelp_bed', owner: 'p2', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p2-krill', defId: 'krill_swarm', owner: 'p2', hostUids: ['p2-kelp'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'open_meadow' },
    },
    {
      uid: 'p2-angler', defId: 'abyssal_anglerfish', owner: 'p2', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      faceDown: true, ambushedFromHand: true,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'open_meadow' },
    },
  ];

  // Both pass -> Dusk resolves!
  state = applyAction(state, { type: 'HARD_PASS', player: 'p1' });
  state = applyAction(state, { type: 'HARD_PASS', player: 'p2' });

  const report = state.lastDuskReport;
  assert.ok(report, 'Expected lastDuskReport');
  assert.equal(report.niches.length, 1);
  const nr = report.niches[0];
  const types = nr.combatSteps.map(s => s.type);

  // Expected exact v0.4 sequence:
  // 1. ambush_flip (Anglerfish hits Jerboa -2F -> Jerboa rawF = 2-2+1 = 1F)
  // 2. predator_threat (Emperor Scorpion 2+1=3T, Anglerfish 2T)
  // 3. predator_clash (3T vs 2T -> 2 canceled, P1 breaks through with 1 AoE Threat!)
  // 4. scare_strike (P1 1 AoE hits P2 Krill: 2F -> 1F, survives unscathed!)
  // 5. prey_forage (Jerboa 1F, Krill post-scare 1F!)
  // 6. niche_verdict (1F vs 1F -> P1 wins on Initiative tiebreaker!)
  assert.deepEqual(types, [
    'ambush_flip',
    'predator_threat',
    'predator_threat',
    'predator_clash',
    'scare_strike',
    'prey_forage',
    'prey_forage',
    'niche_verdict',
  ]);

  const ambush = nr.combatSteps[0];
  assert.equal(ambush.type, 'ambush_flip');
  assert.equal(ambush.targetUid, 'p1-jerboa');
  assert.equal(ambush.forageDelta, -2);

  const clash = nr.combatSteps[3];
  assert.equal(clash.type, 'predator_clash');
  assert.equal(clash.p1Threat, 3);
  assert.equal(clash.p2Threat, 2);
  assert.equal(clash.canceledThreat, 2);
  assert.equal(clash.p1Unshielded, 1);
  assert.equal(clash.p2Unshielded, 0);

  const scare = nr.combatSteps[4];
  assert.equal(scare.type, 'scare_strike');
  assert.equal(scare.attacker, 'p1');
  assert.equal(scare.defender, 'p2');
  assert.equal(scare.scareAmount, 1);
  assert.equal(scare.affectedPrey.length, 1);
  assert.equal(scare.affectedPrey[0].forageBefore, 2);
  assert.equal(scare.affectedPrey[0].forageAfter, 1);
  assert.equal(scare.affectedPrey[0].overwhelmed, false);

  const verdict = nr.combatSteps[7];
  assert.equal(verdict.type, 'niche_verdict');
  assert.equal(verdict.winner, 'p1');
  assert.equal(verdict.tiebreakerUsed, true);
  assert.equal(verdict.biomassAwarded, 2);

  // Also test Predator AoE overwhelm -> prey_hunted + flat hunt_bounty (Sidewinder 1T + 1T tree_line = 2T hits 2F Krill -> 0F!)
  let state2 = createGame({
    p1Name: 'Aris',
    p2Name: 'Mara',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 315,
  });
  state2.generation = 2;
  state2.activeNiches = ['sunlit_clearing'];
  state2.initiative = 'p1';
  state2.activePlayer = 'p1';
  state2.players.p1.board = [
    {
      uid: 's1', defId: 'desert_scrub', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'j1', defId: 'jerboa', owner: 'p1', hostUids: ['s1'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'sw1', defId: 'sidewinder', owner: 'p1', hostUids: ['j1'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'tree_line' },
    },
  ];
  state2.players.p2.board = [
    {
      uid: 'k1', defId: 'kelp_bed', owner: 'p2', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'kr1', defId: 'krill_swarm', owner: 'p2', hostUids: ['k1'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'open_meadow' },
    },
  ];
  state2 = applyAction(state2, { type: 'HARD_PASS', player: 'p1' });
  state2 = applyAction(state2, { type: 'HARD_PASS', player: 'p2' });
  const nr2 = state2.lastDuskReport!.niches[0];
  assert.deepEqual(
    nr2.combatSteps.map(s => s.type),
    ['predator_threat', 'predator_clash', 'scare_strike', 'prey_hunted', 'hunt_bounty', 'niche_verdict']
  );
  const hunted = nr2.combatSteps[3];
  assert.equal(hunted.type, 'prey_hunted');
  assert.equal(hunted.uid, 'kr1');
  assert.equal(hunted.stressed, true);
  const bounty = nr2.combatSteps[4];
  assert.equal(bounty.type, 'hunt_bounty');
  assert.equal(bounty.owner, 'p1');
  assert.equal(bounty.amount, 2); // Flat +1 Predator Hunt + 1 Sidewinder Fierce bonus
  assert.equal(bounty.sidewinderBonus, 1);
});

test('v0.3 Acclimating blocks immediate Niche commits while Swift bypasses Acclimating', () => {
  let state = createGame({
    p1Name: 'Bramble',
    p2Name: 'Linnea',
    p1Biologist: 'bramble',
    p2Biologist: 'linnea',
    seed: 555,
  });
  state.generation = 2;
  state.activeNiches = ['sunlit_clearing'];
  state.players.p1.board = [
    {
      uid: 'f1', defId: 'canopy_fern', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'f2', defId: 'canopy_fern', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'f3', defId: 'canopy_fern', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
  ];
  state.players.p1.hand = ['leafcutter_ant', 'secretary_bird'];

  // Play Leafcutter (non-Swift) -> enters Acclimating, CANNOT contest, CAN host Secretary Bird!
  state = applyAction(state, { type: 'PLAY_CREATURE', player: 'p1', handIndex: 0 });
  const ant = state.players.p1.board.find(u => u.defId === 'leafcutter_ant')!;
  assert.equal(ant.acclimating, true, 'Non-Swift creature should enter Acclimating');

  state = applyAction(state, { type: 'HARD_PASS', player: 'p2' });
  assert.throws(
    () =>
      applyAction(state, {
        type: 'CONTEST_NICHE',
        player: 'p1',
        creatureUid: ant.uid,
        nicheId: 'sunlit_clearing',
        slotId: 'lush_patch',
      }),
    /Acclimating/
  );

  // Play Secretary Bird (Swift!) onto the Acclimating Leafcutter -> enters NOT Acclimating and CAN contest immediately!
  state = applyAction(state, { type: 'PLAY_CREATURE', player: 'p1', handIndex: 0 });
  const bird = state.players.p1.board.find(u => u.defId === 'secretary_bird')!;
  assert.equal(bird.acclimating, false, 'Swift creature should bypass Acclimating');
  state = applyAction(state, {
    type: 'CONTEST_NICHE',
    player: 'p1',
    creatureUid: bird.uid,
    nicheId: 'sunlit_clearing',
    slotId: 'tree_line',
  });
  const movedBird = state.players.p1.board.find(u => u.uid === bird.uid)!;
  assert.equal(movedBird.location.zone, 'niche');
});

test('v0.3 Prof. Bramble Reclaim Soil transforms Wasteland into Canopy Sprout & Beaver Dam constructs/collapses Timber Pond', () => {
  let state = createGame({
    p1Name: 'Bramble',
    p2Name: 'Linnea',
    p1Biologist: 'bramble',
    p2Biologist: 'linnea',
    seed: 808,
  });
  state.generation = 2;
  state.activeNiches = ['sunlit_clearing', 'tidal_pool'];
  state.players.p1.board = [
    {
      uid: 'w1', defId: 'barren_soil', owner: 'p1', hostUids: [], isWasteland: true,
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'f1', defId: 'canopy_fern', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'f2', defId: 'canopy_fern', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'f3', defId: 'canopy_fern', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
  ];
  state.players.p1.hand = ['beaver_dam_engineer'];

  // Reclaim Soil: pays 1M, transforms w1 Wasteland into Verdant Canopy Sprout!
  state = applyAction(state, { type: 'BIOLOGIST_ACTION', player: 'p1', targetUid: 'w1' });
  const sprout = state.players.p1.board.find(u => u.uid === 'w1')!;
  assert.equal(sprout.isWasteland, false);
  assert.equal(sprout.defId, 'canopy_sprout');

  state = applyAction(state, { type: 'HARD_PASS', player: 'p2' });

  // Play Beaver Dam Engineer -> immediately spawns The Timber Pond as 3rd Niche!
  state = applyAction(state, { type: 'PLAY_CREATURE', player: 'p1', handIndex: 0 });
  assert.ok(state.activeNiches.includes('timber_pond'), 'Beaver Dam Engineer should construct The Timber Pond');
  assert.equal(state.activeNiches.length, 3);
});

test('v0.3 permanent Adaptations (Mycelial Bloom) stay on board and prevent Prey Dormancy', () => {
  let state = createGame({
    p1Name: 'Bramble',
    p2Name: 'Aris',
    p1Biologist: 'bramble',
    p2Biologist: 'aris',
    seed: 909,
  });
  state.players.p1.board = [
    {
      uid: 'f1', defId: 'canopy_fern', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'f2', defId: 'canopy_fern', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'f3', defId: 'canopy_fern', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'ant1', defId: 'leafcutter_ant', owner: 'p1', hostUids: ['f1'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
  ];
  state.players.p1.hand = ['mycelial_bloom'];
  state = applyAction(state, { type: 'CAST_FORCE', player: 'p1', handIndex: 0 });
  assert.equal(state.activeAdaptations.length, 1);
  assert.equal(state.activeAdaptations[0].defId, 'mycelial_bloom');
  assert.equal(state.players.p1.discardPile.includes('mycelial_bloom'), false, 'Adaptation stays on board, not discard');

  // Stress f1 -> ant1 stays NOT Dormant because f2 is still a Healthy Plant!
  state.players.p1.board[0].stressed = true;
  assert.equal(isOrganismDormant(state, state.players.p1.board[3]), false, 'Mycelial Bloom prevents Prey Dormancy');
});

test('v0.3 6-matchup AI-vs-AI round-robin across all 4 Biologists completes cleanly with healthy pacing', () => {
  const bios = ['aris', 'mara', 'bramble', 'linnea'] as const;
  const pairs: Array<[typeof bios[number], typeof bios[number]]> = [];
  for (let i = 0; i < bios.length; i++) {
    for (let j = i + 1; j < bios.length; j++) {
      pairs.push([bios[i], bios[j]]);
    }
  }
  assert.equal(pairs.length, 6);

  const wins: Record<string, number> = { aris: 0, mara: 0, bramble: 0, linnea: 0 };
  let totalGens = 0;
  let totalGames = 0;

  for (const [b1, b2] of pairs) {
    for (let run = 0; run < 2; run++) {
      const p1Bio = run === 0 ? b1 : b2;
      const p2Bio = run === 0 ? b2 : b1;
      let state = createGame({
        p1Name: p1Bio,
        p2Name: p2Bio,
        p1Biologist: p1Bio,
        p2Biologist: p2Bio,
        seed: 1000 + totalGames * 37,
      });
      let steps = 0;
      while (state.phase !== 'game_over' && steps < 600) {
        const action = chooseAiAction(state, state.activePlayer);
        state = applyAction(state, action);
        steps += 1;
      }
      assert.equal(
        state.phase,
        'game_over',
        `Match ${p1Bio} vs ${p2Bio} (seed ${1000 + totalGames * 37}) stalled at Gen ${state.generation} (${state.players.p1.biomass} vs ${state.players.p2.biomass})`
      );
      assert.ok(state.generation >= 4 && state.generation <= 14, `Match ${p1Bio} vs ${p2Bio} finished at Gen ${state.generation}`);
      const winBio = state.players[state.winner!].biologistId;
      wins[winBio] += 1;
      totalGens += state.generation;
      totalGames += 1;
    }
  }
  const avgGen = +(totalGens / totalGames).toFixed(2);
  console.log(`v0.4 Round-Robin (${totalGames} games): avgGen=${avgGen}, wins=${JSON.stringify(wins)}`);
  assert.ok(avgGen >= 5 && avgGen <= 11, `Expected avg pacing 5–11 Gens, got ${avgGen}`);
});

test('v0.4 Territorial 1-Predator cap blocks 2nd Predator, Pack (Orca Pod) bypasses, and Sidewinder Rallies from Home', () => {
  let state = createGame({
    p1Name: 'Aris',
    p2Name: 'Linnea',
    p1Biologist: 'aris',
    p2Biologist: 'linnea',
    seed: 707,
  });
  state.generation = 3;
  state.activeNiches = ['sunlit_clearing'];
  state.initiative = 'p1';
  state.activePlayer = 'p1';

  const clearing = NICHES.sunlit_clearing;
  const openSlot = clearing.slots.find(s => s.id === 'open_meadow')!;

  state.players.p1.board = [
    {
      uid: 'p1-scrub', defId: 'desert_scrub', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p1-jerboa', defId: 'jerboa', owner: 'p1', hostUids: ['p1-scrub'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p1-scorp', defId: 'emperor_scorpion', owner: 'p1', hostUids: ['p1-jerboa'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'tree_line' },
    },
    {
      uid: 'p1-sidewinder', defId: 'sidewinder', owner: 'p1', hostUids: ['p1-jerboa'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p1-jerboa2', defId: 'jerboa', owner: 'p1', hostUids: ['p1-scrub'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p1-orca', defId: 'orca_pod', owner: 'p1', hostUids: ['p1-jerboa', 'p1-jerboa2'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
  ];

  // 2nd normal Predator (Sidewinder) is blocked by Territorial 1-Predator cap!
  const sideCheck = canCommitToSlot(state, 'p1', state.players.p1.board[3], clearing, openSlot);
  assert.equal(sideCheck.ok, false, 'Normal 2nd Predator should be blocked by 1-Predator-per-Niche cap');

  // Pack Predator (Orca Pod) bypasses the Territorial cap!
  const orcaCheck = canCommitToSlot(state, 'p1', state.players.p1.board[5], clearing, openSlot);
  assert.equal(orcaCheck.ok, true, 'Pack Predator (Orca Pod) should bypass 1-Predator-per-Niche cap');

  // Sidewinder sitting at Home can Exert to Rally (+1T) the contesting Emperor Scorpion!
  state = applyAction(state, {
    type: 'ACTIVATE_ABILITY',
    player: 'p1',
    sourceUid: 'p1-sidewinder',
    targetUid: 'p1-scorp',
  });
  const scorp = state.players.p1.board.find(u => u.uid === 'p1-scorp')!;
  const side = state.players.p1.board.find(u => u.uid === 'p1-sidewinder')!;
  assert.equal(side.exerted, true);
  assert.equal(scorp.tempThreat, 1, 'Sidewinder Home Exert should grant +1T to contesting Predator');
});

test('v0.4 Per-Prey AoE Scare stresses only overwhelmed Prey, pays flat +1 Bounty, keeps normal loser unscathed, and Snow Leopard Stresses defeated Predator', () => {
  let state = createGame({
    p1Name: 'Linnea',
    p2Name: 'Aris',
    p1Biologist: 'linnea',
    p2Biologist: 'aris',
    seed: 808,
  });
  state.generation = 4;
  state.activeNiches = ['sunlit_clearing'];
  state.initiative = 'p1';
  state.activePlayer = 'p1';

  // P1: Snow Leopard (3T in open_meadow — wins clash 3T vs 1T -> 2 Breakthrough AoE Scare + Clash Dominance Stress!)
  // P2: Sidewinder (1T in open_meadow) + 2x Jerboa (2F each -> 2-2=0F HUNTED!) + Dromedary Camel (4F -> 4-2=2F SURVIVES!)
  state.players.p1.board = [
    {
      uid: 'p1-shelf', defId: 'glacier_shelf', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p1-goat', defId: 'mountain_goat', owner: 'p1', hostUids: ['p1-shelf'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p1-leopard', defId: 'snow_leopard', owner: 'p1', hostUids: ['p1-goat'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'open_meadow' },
    },
  ];
  state.players.p2.board = [
    {
      uid: 'p2-scrub1', defId: 'desert_scrub', owner: 'p2', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p2-scrub2', defId: 'desert_scrub', owner: 'p2', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p2-scrub3', defId: 'desert_scrub', owner: 'p2', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p2-j1', defId: 'jerboa', owner: 'p2', hostUids: ['p2-scrub1'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'open_meadow' },
    },
    {
      uid: 'p2-j2', defId: 'jerboa', owner: 'p2', hostUids: ['p2-scrub2'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'open_meadow' },
    },
    {
      uid: 'p2-camel', defId: 'dromedary_camel', owner: 'p2', hostUids: ['p2-scrub3'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'open_meadow' },
    },
    {
      uid: 'p2-sidewinder', defId: 'sidewinder', owner: 'p2', hostUids: ['p2-camel'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'open_meadow' },
    },
  ];

  state = applyAction(state, { type: 'HARD_PASS', player: 'p1' });
  state = applyAction(state, { type: 'HARD_PASS', player: 'p2' });

  const nr = state.lastDuskReport!.niches[0];
  // 1) Clash Dominance Stress: Snow Leopard (3T) beats Sidewinder (1T) -> Sidewinder Stressed!
  const clash = nr.combatSteps.find(s => s.type === 'predator_clash');
  assert.ok(clash && clash.type === 'predator_clash');
  assert.equal(clash.p1Unshielded, 2);
  assert.equal(clash.clashStress?.targetUid, 'p2-sidewinder');
  assert.equal(clash.clashStress?.stressed, true);

  // 2) AoE Scare Sweep: 2 Breakthrough hits ALL 3 opposing Prey individually!
  const scare = nr.combatSteps.find(s => s.type === 'scare_strike');
  assert.ok(scare && scare.type === 'scare_strike');
  assert.equal(scare.affectedPrey.length, 3);
  const camelRow = scare.affectedPrey.find(x => x.uid === 'p2-camel')!;
  const j1Row = scare.affectedPrey.find(x => x.uid === 'p2-j1')!;
  const j2Row = scare.affectedPrey.find(x => x.uid === 'p2-j2')!;
  assert.equal(j1Row.forageAfter, 0);
  assert.equal(j1Row.overwhelmed, true);
  assert.equal(j2Row.forageAfter, 0);
  assert.equal(j2Row.overwhelmed, true);
  assert.equal(camelRow.forageBefore, 4);
  assert.equal(camelRow.forageAfter, 2);
  assert.equal(camelRow.overwhelmed, false);

  // 3) Flat +1 Predator Hunt Bounty (even though 2 Jerboas were overwhelmed!)
  const bounty = nr.combatSteps.find(s => s.type === 'hunt_bounty');
  assert.ok(bounty && bounty.type === 'hunt_bounty');
  assert.equal(bounty.overwhelmedCount, 2);
  assert.equal(bounty.amount, 1, 'Predator Hunt Bounty must be flat +1 Bio even when scaring 2 Prey!');

  // 4) Surviving Camel harvests 2F -> P2 STILL wins Sunlit Clearing (2F vs 0F)!
  assert.equal(nr.winner, 'p2');
  assert.equal(nr.p2.effectiveForage, 2);
  assert.equal(state.players.p1.biomass, 1, 'P1 earned +1 flat Hunt Bounty');
  assert.equal(state.players.p2.biomass, 2, 'P2 harvested Sunlit Clearing with surviving Camel');
});

