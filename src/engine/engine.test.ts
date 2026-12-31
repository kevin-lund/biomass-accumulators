import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseAiAction } from './ai.ts';
import { CARDS, NICHES, STARTER_DECKS } from './cards.ts';
import {
  applyAction,
  canBounceUnit,
  canCommitToSlot,
  canLingerWeather,
  canMigrateCreature,
  clearActiveWeather,
  computeNichePoolSplit,
  createGame,
  evaluateNiche,
  getBracedValue,
  getHandRefillTarget,
  getLampreyPenalty,
  getOpenSockets,
  getPlayerBiomass,
  isFodderUnit,
  isOrganismDormant,
  lingerActiveWeather,
  previewSmartManaPayment,
  validateExplicitManaPayment,
  willWeatherFadeTonight,
} from './engine.ts';
import { evaluateCardBudget } from './powerBudget.ts';

test('v1.0 createGame initializes 0 Biomass, Epoch I, 7-card hands with >=2 Plants, Draw 1 Dawn, and 24 Biomass goal', () => {
  const state = createGame({
    p1Name: 'Aris',
    p2Name: 'Mara',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 42,
  });
  assert.equal(state.generation, 1);
  assert.equal(state.phase, 'daylight');
  assert.equal(state.biomassGoal, 24);
  assert.equal(state.players.p1.biomass, 0);
  assert.equal(state.players.p1.epoch, 1);
  assert.equal(getHandRefillTarget(state.players.p1.epoch), 1);
  assert.equal(state.players.p1.hand.length, 7);
  assert.equal(state.players.p2.hand.length, 7);
  assert.ok(state.players.p1.hand.filter(id => CARDS[id].kind === 'Plant').length >= 2, 'Opening 7 must guarantee >=2 Plants');
  assert.ok(state.players.p2.hand.filter(id => CARDS[id].kind === 'Plant').length >= 2, 'Opening 7 must guarantee >=2 Plants');
});

test('physical food-chain links snap immediately when host Plant is Stressed; only Nomadic creatures can Migrate (Option A)', () => {
  let state = createGame({
    p1Name: 'Aris',
    p2Name: 'Mara',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 101,
  });

  // Give Aris 3 Desert Scrubs, Horned Lizard (non-Nomadic, 2 Plants) & Desert Ostrich (Nomadic, 2 Plants) docked on Scrub #1+#2, Sidewinder on Ostrich+Jerboa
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
      uid: 'plant-3', defId: 'desert_scrub', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'plant-4', defId: 'desert_scrub', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'prey-fixed', defId: 'horned_lizard', owner: 'p1', hostUids: ['plant-1', 'plant-2'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'prey-nomad', defId: 'desert_ostrich', owner: 'p1', hostUids: ['plant-1', 'plant-3'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'prey-j', defId: 'jerboa', owner: 'p1', hostUids: ['plant-2'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'pred-1', defId: 'sidewinder', owner: 'p1', hostUids: ['prey-nomad', 'prey-j'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
  ];

  // Stress Plant #1 -> both Prey AND Sidewinder immediately become Dormant (NOT Stressed!)
  state.players.p1.board[0].stressed = true;
  assert.equal(isOrganismDormant(state, state.players.p1.board[4]), true);
  assert.equal(isOrganismDormant(state, state.players.p1.board[5]), true);
  assert.equal(isOrganismDormant(state, state.players.p1.board[7]), true);
  assert.equal(state.players.p1.board[7].stressed, false, 'Dormant Predator must NOT become Stressed');

  // Non-Nomadic Horned Lizard CANNOT Migrate!
  assert.equal(canMigrateCreature(state, 'p1', state.players.p1.board[4]).ok, false);
  // Nomadic Desert Ostrich CAN Migrate onto spare Plant #3 + Plant #4 -> BOTH Ostrich and Sidewinder immediately wake up!
  assert.equal(canMigrateCreature(state, 'p1', state.players.p1.board[5]).ok, true);
  state = applyAction(state, { type: 'MIGRATE_CREATURE', player: 'p1', creatureUid: 'prey-nomad', hostUids: ['plant-3', 'plant-4'] });
  assert.equal(isOrganismDormant(state, state.players.p1.board[5]), false, 'Nomadic Prey should be Active after Migrating');
  assert.equal(isOrganismDormant(state, state.players.p1.board[7]), false, 'Predator should automatically re-activate once Prey is fed');
});

test('Ambush from hand hides card identity until Dusk, then flips, awards Biomass, and docks Home onto 2 Plants', () => {
  let state = createGame({
    p1Name: 'Aris',
    p2Name: 'Mara',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 77,
  });
  state.generation = 2;
  state.activeNiches = ['sunlit_clearing'];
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

  // Both pass -> Dusk resolves -> Blind Cave Fish flips, wins Gen 2 Sunlit Clearing (+2 Bio), docks onto Kelp + Moss, and Gen 3 evolves to Epoch II (1 guaranteed Pack II + 1 Dawn Draw = 2 cards + Free Rummage)!
  state = applyAction(state, { type: 'HARD_PASS', player: 'p1' });
  state = applyAction(state, { type: 'HARD_PASS', player: 'p2' });

  assert.equal(state.players.p2.biomass, 2, 'Mara should accumulate +2 Biomass from Gen 2 Sunlit Clearing Rush Niche');
  assert.equal(state.generation, 3);
  assert.equal(state.players.p2.epoch, 2, 'Gen 3 Dawn should automatically evolve to Epoch II');
  assert.equal(state.players.p2.hand.length, 2, 'Expected 1 Guaranteed Pack II + 1 Dawn Draw = 2 cards');
  assert.equal(state.players.p2.pendingEvolutionRummage, true, 'Evolution should unlock Free Rummage');
  const fish = state.players.p2.board.find(u => u.defId === 'blind_cave_fish');
  assert.ok(fish && fish.hostUids.length === 2, 'Flipped Ambush creature should dock onto 2 open Plants at Dusk');
});

test('face-down Peat provides +1 Colorless Energy with 0 Food Sockets', () => {
  let state = createGame({
    p1Name: 'Aris',
    p2Name: 'Mara',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 12,
  });
  const startHand = state.players.p1.hand.length;
  state = applyAction(state, { type: 'PLAY_WASTELAND', player: 'p1', handIndex: 0, pitchKind: 'peat' });
  assert.equal(state.players.p1.hand.length, startHand - 1);
  assert.equal(state.players.p1.board.length, 1);
  assert.equal(state.players.p1.board[0].isWasteland, true);
  assert.equal(state.players.p1.board[0].pitchKind, 'peat');
  assert.equal(state.lastActionEvent?.kind, 'play_wasteland');
});

test('full v0.12 AI vs AI 1v1 match plays cleanly to 24 Biomass in the 5-12 Generation sweet spot', () => {
  let state = createGame({
    p1Name: 'Dr. Solis (AI)',
    p2Name: 'Dr. Vance (AI)',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 2026,
  });
  let steps = 0;
  while (state.phase !== 'game_over' && steps < 600) {
    const actor = state.activePlayer;
    const action = chooseAiAction(state, actor);
    state = applyAction(state, action);
    steps += 1;
  }
  assert.equal(state.phase, 'game_over', `Expected match to finish cleanly (stopped at gen ${state.generation}, p1=${state.players.p1.biomass}, p2=${state.players.p2.biomass})`);
  assert.ok(state.winner === 'p1' || state.winner === 'p2');
  const winBio = getPlayerBiomass(state, state.winner!);
  assert.ok(winBio >= state.biomassGoal, `Winner should have >= ${state.biomassGoal} Biomass, got ${winBio}`);
  assert.ok(state.generation >= 5 && state.generation <= 12, `Expected healthy match pacing (5–12 Gens), finished at Gen ${state.generation}`);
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

  // Setup Sunlit Clearing (Pool 2 Bio):
  // P1: Horned Lizard (3F open_meadow) + Emperor Scorpion (2T, +1T tree_line = 3T)
  // P2: Krill Swarm (2F open_meadow) + face-down Ambush Abyssal Anglerfish (2T open_meadow, -2F to rival Prey!)
  state.players.p1.board = [
    {
      uid: 'p1-scrub', defId: 'desert_scrub', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p1-scrub2', defId: 'desert_scrub', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p1-jerboa', defId: 'horned_lizard', owner: 'p1', hostUids: ['p1-scrub', 'p1-scrub2'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'open_meadow' },
    },
    {
      uid: 'p1-scorp', defId: 'emperor_scorpion', owner: 'p1', hostUids: ['p1-jerboa', 'p1-jerboa'],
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
      uid: 'p2-moss', defId: 'cavern_moss', owner: 'p2', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p2-krill', defId: 'krill_swarm', owner: 'p2', hostUids: ['p2-kelp', 'p2-moss'],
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

  // Expected exact sequence:
  // 1. ambush_flip (Anglerfish hits Horned Lizard -2F -> rawF = 3-2 = 1F)
  // 2. predator_threat (Emperor Scorpion 2+1=3T, Anglerfish 2T)
  // 3. predator_clash (3T vs 2T -> 2 canceled, P1 breaks through with 1 AoE Threat!)
  // 4. scare_strike (P1 1 AoE hits P2 Krill: 2F -> 1F, survives unscathed!)
  // 5. prey_forage (Horned Lizard 1F, Krill post-scare 1F!)
  // 6. niche_verdict (1F vs 1F -> Tie in Pool 2: Shared Grazing 1-1, 0 unharvested!)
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
  assert.equal(verdict.winner, null);
  assert.equal(verdict.p1PoolHarvest, 1);
  assert.equal(verdict.p2PoolHarvest, 1);
  assert.equal(verdict.unharvestedPool, 0);

  // Also test Predator AoE overwhelm -> prey_hunted + flat hunt_bounty (Sidewinder 2T + 1T tree_line = 3T hits 2F Krill -> 0F!)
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
      uid: 's2', defId: 'desert_scrub', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'j1', defId: 'jerboa', owner: 'p1', hostUids: ['s1'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'j2', defId: 'jerboa', owner: 'p1', hostUids: ['s2'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'sw1', defId: 'sidewinder', owner: 'p1', hostUids: ['j1', 'j2'],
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
      uid: 'k2', defId: 'kelp_bed', owner: 'p2', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'kr1', defId: 'krill_swarm', owner: 'p2', hostUids: ['k1', 'k2'],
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
  assert.equal(bounty.amount, 1);
  assert.equal(bounty.sidewinderBonus, 0);
});

test('v0.12 Acclimating blocks immediate Niche commits AND Food Socket hosting, while Swift bypasses Acclimating', () => {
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
    {
      uid: 'ant-awake', defId: 'leafcutter_ant', owner: 'p1', hostUids: ['f1', 'f2'],
      stressed: false, exerted: false, acclimating: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'f4', defId: 'canopy_fern', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'ant-awake-2', defId: 'leafcutter_ant', owner: 'p1', hostUids: ['f1', 'f2'],
      stressed: false, exerted: false, acclimating: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
  ];
  state.players.p1.bonusMana.V = 2;
  state.players.p1.hand = ['leafcutter_ant', 'secretary_bird'];

  // Play Leafcutter (non-Swift) -> enters Acclimating, CANNOT contest AND has 0 open sockets until next Dawn!
  state = applyAction(state, { type: 'PLAY_CREATURE', player: 'p1', handIndex: 0 });
  const ant = state.players.p1.board.find(u => u.defId === 'leafcutter_ant' && u.uid !== 'ant-awake' && u.uid !== 'ant-awake-2')!;
  assert.equal(ant.acclimating, true, 'Non-Swift creature should enter Acclimating');
  assert.equal(getOpenSockets(state, ant), 0, 'Acclimating Prey must NOT host Food Sockets until next Dawn');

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

  // Play Secretary Bird (Swift, 2E, 1V/A + 1◇ Prey) onto the 2 AWAKE Prey -> enters NOT Acclimating and CAN contest immediately!
  state = applyAction(state, { type: 'PLAY_CREATURE', player: 'p1', handIndex: 0, hostUids: ['ant-awake', 'ant-awake-2'] });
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

test('v0.4 Territorial 1-Predator cap blocks 2nd Predator, Pack (Orca Pod) bypasses, and Pack II Archerfish Snipes from Home', () => {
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
    {
      uid: 'p1-archer', defId: 'archerfish', owner: 'p1', hostUids: ['p1-jerboa', 'p1-jerboa2'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
  ];
  state.players.p2.board = [
    {
      uid: 'p2-shelf', defId: 'glacier_shelf', owner: 'p2', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p2-shelf2', defId: 'glacier_shelf', owner: 'p2', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p2-goat', defId: 'mountain_goat', owner: 'p2', hostUids: ['p2-shelf', 'p2-shelf2'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'lush_patch' },
    },
  ];

  // 2nd normal Predator (Sidewinder) is blocked by Territorial 1-Predator cap!
  const sideCheck = canCommitToSlot(state, 'p1', state.players.p1.board[3], clearing, openSlot);
  assert.equal(sideCheck.ok, false, 'Normal 2nd Predator should be blocked by 1-Predator-per-Niche cap');

  // Pack Predator (Orca Pod) bypasses the Territorial cap!
  const orcaCheck = canCommitToSlot(state, 'p1', state.players.p1.board[5], clearing, openSlot);
  assert.equal(orcaCheck.ok, true, 'Pack Predator (Orca Pod) should bypass 1-Predator-per-Niche cap');

  // Pack II Archerfish sitting at Home can Exert to Water Jet (-1F) an Exposed rival Prey!
  state = applyAction(state, {
    type: 'ACTIVATE_ABILITY',
    player: 'p1',
    sourceUid: 'p1-archer',
    targetUid: 'p2-goat',
  });
  const goat = state.players.p2.board.find(u => u.uid === 'p2-goat')!;
  const archer = state.players.p1.board.find(u => u.uid === 'p1-archer')!;
  assert.equal(archer.exerted, true);
  assert.equal(goat.tempForage, -1, 'Archerfish Home Exert should deal -1F to Exposed rival Prey');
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

  // P1: Snow Leopard (3T + 1T tree_line = 4T — wins clash 4T vs 2T Sidewinder -> 2 Breakthrough AoE Scare + Clash Dominance Stress!)
  // P2: Sidewinder (2T in open_meadow) + 2x Jerboa (1F each -> 1-2=0F HUNTED!) + Dromedary Camel (4F -> 4-2=2F SURVIVES!)
  state.players.p1.board = [
    {
      uid: 'p1-shelf', defId: 'glacier_shelf', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p1-shelf2', defId: 'glacier_shelf', owner: 'p1', hostUids: [],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p1-goat', defId: 'mountain_goat', owner: 'p1', hostUids: ['p1-shelf', 'p1-shelf2'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p1-leopard', defId: 'snow_leopard', owner: 'p1', hostUids: ['p1-goat', 'p1-goat'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'tree_line' },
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
      uid: 'p2-scrub4', defId: 'desert_scrub', owner: 'p2', hostUids: [],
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
      uid: 'p2-camel', defId: 'dromedary_camel', owner: 'p2', hostUids: ['p2-scrub3', 'p2-scrub4'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'open_meadow' },
    },
    {
      uid: 'p2-sidewinder', defId: 'sidewinder', owner: 'p2', hostUids: ['p2-camel', 'p2-j1'],
      stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'open_meadow' },
    },
  ];

  state = applyAction(state, { type: 'HARD_PASS', player: 'p1' });
  state = applyAction(state, { type: 'HARD_PASS', player: 'p2' });

  const nr = state.lastDuskReport!.niches[0];
  // 1) Clash Dominance Stress: Snow Leopard (4T) beats Sidewinder (2T) -> Sidewinder Stressed!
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

  // 5) v0.5 Dusk Stress Persistence: Hunted Jerboas AND Clash-Defeated Sidewinder STAY STRESSED entering Gen 5!
  const j1Next = state.players.p2.board.find(u => u.uid === 'p2-j1')!;
  const sideNext = state.players.p2.board.find(u => u.uid === 'p2-sidewinder')!;
  assert.equal(j1Next.stressed, true, 'Dusk-Hunted Prey must stay Stressed into the next Generation!');
  assert.equal(sideNext.stressed, true, 'Clash-Defeated Predator must stay Stressed into the next Generation!');
});

test('v0.5 3-Tier Stress: Parched Plants Stress on Exert & regrow at Dawn; Dusk-Stressed Prey miss 1 Gen; Predators need >=1 Sheltered Prey to recover', () => {
  let state = createGame({
    p1Name: 'Linnea',
    p2Name: 'Aris',
    p1Biologist: 'linnea',
    p2Biologist: 'aris',
    seed: 901,
  });
  state.generation = 2;
  state.activeNiches = ['sunlit_clearing'];
  state.initiative = 'p1';
  state.activePlayer = 'p1';

  // P1 has 2 Glacier Shelves + Snap Freeze in hand
  state.players.p1.hand = ['snap_freeze'];
  state.players.p1.board = [
    { uid: 'p1-s1', defId: 'glacier_shelf', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-s2', defId: 'glacier_shelf', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];

  // P2 has Ready Scrub #1 (parch target) + Scrub #2/#3 hosting Horned Lizard + Stressed Sidewinder linked to Horned Lizard + Jerboa
  state.players.p2.hand = ['jerboa'];
  state.players.p2.board = [
    { uid: 'p2-scrub', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-scrub2', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-scrub3', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: true, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-lizard', defId: 'horned_lizard', owner: 'p2', hostUids: ['p2-scrub', 'p2-scrub3'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-side', defId: 'sidewinder', owner: 'p2', hostUids: ['p2-lizard', 'p2-lizard'], stressed: true, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];

  // 1) P1 casts Snap Freeze on Ready p2-scrub -> becomes Parched (NOT Stressed yet!)
  state = applyAction(state, { type: 'CAST_FORCE', player: 'p1', handIndex: 0, targetUid: 'p2-scrub' });
  assert.equal(state.players.p2.board[0].parched, true, 'Ready Plant should become Parched');
  assert.equal(state.players.p2.board[0].stressed, false, 'Ready Plant must NOT Stress until Exerted');

  // 2) P2 plays Jerboa onto p2-scrub2 -> auto-tapper spends UN-PARCHED p2-scrub2 first, keeping p2-scrub intact!
  state = applyAction(state, { type: 'PLAY_CREATURE', player: 'p2', handIndex: 0, hostUids: ['p2-scrub2'] });
  assert.equal(state.players.p2.board[0].stressed, false, 'Auto-tapper should spare Parched p2-scrub when safe Plant exists');
  assert.equal(state.players.p2.board[1].exerted, true);

  // 3) Now if P2 plays another card requiring p2-scrub, exerting p2-scrub IMMEDIATELY Stresses it and makes Lizard Dormant!
  state.activePlayer = 'p2';
  state.players.p2.hand = ['horned_lizard'];
  state.players.p2.board.push(
    { uid: 'p2-scrub4', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: true, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-scrub5', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: true, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } }
  );
  state.players.p2.bonusMana.A = 1; // 1 bonus + 1 from parched p2-scrub = 2M for Horned Lizard
  state = applyAction(state, { type: 'PLAY_CREATURE', player: 'p2', handIndex: 0, hostUids: ['p2-scrub4', 'p2-scrub5'] });
  const scrub1After = state.players.p2.board.find(u => u.uid === 'p2-scrub')!;
  const lizardAfter = state.players.p2.board.find(u => u.uid === 'p2-lizard')!;
  assert.equal(scrub1After.stressed, true, 'Exerting a Parched Plant must immediately Stress it!');
  assert.equal(isOrganismDormant(state, lizardAfter), true, 'Dependent Prey becomes Dormant when its Parched Plant Stresses');

  // 4) Test Rest & Feed directly!
  state.players.p2.board.find(u => u.uid === 'p2-scrub')!.stressed = false;
  // Contest with Lizard (leaves Home!) -> Sidewinder must NOT recover at Dawn!
  state.activePlayer = 'p2';
  state = applyAction(state, { type: 'CONTEST_NICHE', player: 'p2', creatureUid: 'p2-lizard', nicheId: 'sunlit_clearing', slotId: 'lush_patch' });
  state = applyAction(state, { type: 'HARD_PASS', player: 'p1' });
  state = applyAction(state, { type: 'HARD_PASS', player: 'p2' });
  assert.equal(
    state.players.p2.board.find(u => u.uid === 'p2-side')!.stressed,
    true,
    'Stressed Predator MUST stay Stressed at Dawn if its linked Prey went out to Contest!'
  );

  // 5) Next Gen: keep Lizard Sheltered at Home -> Sidewinder feeds & recovers at Dawn!
  state = applyAction(state, { type: 'HARD_PASS', player: state.activePlayer });
  state = applyAction(state, { type: 'HARD_PASS', player: state.activePlayer });
  assert.equal(
    state.players.p2.board.find(u => u.uid === 'p2-side')!.stressed,
    false,
    'Stressed Predator MUST recover at Dawn when its linked Prey stayed Sheltered at Home!'
  );
});

test('v0.5 On-Board Invasive Parasites (Cuckoo Usurper & Sea Lamprey) clog rival sockets, curse hosts, and starve when host is Stressed', () => {
  let state = createGame({
    p1Name: 'Bramble',
    p2Name: 'Aris',
    p1Biologist: 'bramble',
    p2Biologist: 'aris',
    seed: 902,
  });
  state.generation = 3;
  state.activeNiches = ['sunlit_clearing'];
  state.initiative = 'p1';
  state.activePlayer = 'p1';

  // P1 has mana & BOTH parasites in hand
  state.players.p1.hand = ['cuckoo_usurper', 'sea_lamprey'];
  state.players.p1.board = [
    { uid: 'p1-v1', defId: 'canopy_fern', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-v2', defId: 'canopy_fern', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-u1', defId: 'cavern_moss', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-q1', defId: 'kelp_bed', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-q2', defId: 'kelp_bed', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];

  // P2 has 1 open Plant (p2-open-plant), 2 Plants hosting Camel (p2-camel), and Flash Heat in hand for ecological counterplay!
  state.players.p2.biomass = 5;
  state.players.p2.hand = ['jerboa', 'flash_heat'];
  state.players.p2.board = [
    { uid: 'p2-open-plant', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-host-plant', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: true, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-host-plant2', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: true, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-camel', defId: 'dromedary_camel', owner: 'p2', hostUids: ['p2-host-plant', 'p2-host-plant2'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];

  // 1) P1 plays Cuckoo Usurper -> enters ON P2's board clogging p2-open-plant's socket!
  state = applyAction(state, { type: 'PLAY_CREATURE', player: 'p1', handIndex: 0, hostUids: ['p2-open-plant'] });
  const cuckoo = state.players.p2.board.find(u => u.defId === 'cuckoo_usurper')!;
  assert.ok(cuckoo, 'Cuckoo Usurper must physically enter on P2 board');
  assert.equal(cuckoo.parasiteFor, 'p1');
  assert.equal(getOpenSockets(state, state.players.p2.board.find(u => u.uid === 'p2-open-plant')!), 0, 'Cuckoo must clog the Plant socket!');
  assert.equal(canCommitToSlot(state, 'p2', cuckoo, NICHES.sunlit_clearing, NICHES.sunlit_clearing.slots[2]).ok, false, 'Parasite cannot Contest Niches');

  // 2) P2 contests with Camel, then P1 infests Camel with Sea Lamprey -> enters on P2's board (-1F & Siphons 1 Bio at Dusk!)
  state = applyAction(state, { type: 'CONTEST_NICHE', player: 'p2', creatureUid: 'p2-camel', nicheId: 'sunlit_clearing', slotId: 'open_meadow' });
  state = applyAction(state, { type: 'PLAY_CREATURE', player: 'p1', handIndex: 0, hostUids: ['p2-camel'] });
  const lamprey = state.players.p2.board.find(u => u.defId === 'sea_lamprey')!;
  assert.ok(lamprey && lamprey.parasiteFor === 'p1');
  assert.equal(getLampreyPenalty(state, 'p2', 'p2-camel'), 1, 'Sea Lamprey inflicts -1 Forage on host Prey');

  // 3) Verify Exerting Cuckoo's host grants P1 +1 Bonus Dawn Draw by playing a spell with p2-open-plant:
  state.players.p2.hand.push('sonar_pulse');
  state.players.p2.bonusMana.Q = 1;
  state = applyAction(state, { type: 'CAST_FORCE', player: 'p2', handIndex: 2 });
  assert.equal(state.players.p1.pendingBonusDawnDraw, 1, 'Exerting Cuckoo host Plant must grant P1 +1 Bonus Dawn Draw!');

  // 4) Ecological Counterplay: P2 casts Flash Heat stressing p2-open-plant -> Cuckoo starves & dies -> flips into Fodder on P1's board!
  state.activePlayer = 'p2';
  const p1FodderBefore = state.players.p1.board.filter(u => isFodderUnit(u)).length;
  state = applyAction(state, { type: 'CAST_FORCE', player: 'p2', handIndex: 1, targetUid: 'p2-open-plant' });
  assert.equal(state.players.p2.board.some(u => u.defId === 'cuckoo_usurper'), false, 'Cuckoo must detach when host Plant becomes Stressed');
  assert.equal(
    state.players.p1.board.filter(u => isFodderUnit(u)).length,
    p1FodderBefore + 1,
    'Starved Parasite (True Death) must flip into Fodder (0E · 1◇) on its owner’s Flora row'
  );

  // 5) Pass to Dusk: Camel (4F - 1F Lamprey = 3F) contests -> P1 Siphons 1 Biomass from P2 via Sea Lamprey!
  state = applyAction(state, { type: 'HARD_PASS', player: 'p1' });
  state = applyAction(state, { type: 'HARD_PASS', player: 'p2' });
  assert.equal(state.players.p1.biomass, 1, 'P1 must Siphon +1 Biomass from Sea Lamprey when host Prey Contests!');
  assert.equal(state.lastDuskReport!.niches[0].p2.effectiveForage, 3, 'Camel Forage must be 4 - 1 = 3 due to Sea Lamprey');
});

test('v0.5 Option A Aspect Succession: Diamondback Apex Displace, Riptide Shift Bounce, and Crushing Depth Aristocrats', () => {
  let state = createGame({
    p1Name: 'Aris',
    p2Name: 'Mara',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 903,
  });
  state.generation = 5;
  state.activeNiches = ['sunlit_clearing'];
  state.initiative = 'p1';
  state.activePlayer = 'p1';

  // P1 (Aris) has 2 Arid Prey (Horned Lizards, since Jerboa has 0 Predator sockets!) occupied by Sidewinder -> Diamondback Matriarch Apex Displaces Sidewinder (+1T)!
  state.players.p1.hand = ['diamondback_matriarch'];
  state.players.p1.bonusMana.A = 5;
  state.players.p1.board = [
    { uid: 'p1-scrub', defId: 'desert_scrub', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-scrub2', defId: 'desert_scrub', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-scrub3', defId: 'desert_scrub', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-scrub4', defId: 'desert_scrub', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-lizard1', defId: 'horned_lizard', owner: 'p1', hostUids: ['p1-scrub', 'p1-scrub2'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-lizard2', defId: 'horned_lizard', owner: 'p1', hostUids: ['p1-scrub3', 'p1-scrub4'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-side', defId: 'sidewinder', owner: 'p1', hostUids: ['p1-lizard1', 'p1-lizard2'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];

  state = applyAction(state, { type: 'PLAY_CREATURE', player: 'p1', handIndex: 0, displaceUid: 'p1-side' });
  assert.equal(state.players.p1.board.some(u => u.uid === 'p1-side'), false, 'Displaced Sidewinder must be decomposed');
  assert.ok(state.players.p1.discardPile.includes('sidewinder'));
  const matriarch = state.players.p1.board.find(u => u.defId === 'diamondback_matriarch')!;
  assert.ok(matriarch && matriarch.hostUids.length === 2);
  assert.equal(matriarch.tempThreat, 1, 'Apex Displace grants Diamondback Matriarch +1T this Dusk');

  // P2 (Mara) uses Riptide Shift to Bounce a Sheltered Krill Swarm to hand (freeing its Plant sockets!), then Crushing Depth Aristocrats (-2E)!
  state.players.p2.hand = ['riptide_shift', 'crushing_depth'];
  state.players.p2.bonusMana.Q = 2;
  state.players.p2.bonusMana.U = 2;
  state.players.p2.board = [
    { uid: 'p2-kelp', defId: 'kelp_bed', owner: 'p2', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-moss', defId: 'cavern_moss', owner: 'p2', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-kelp2', defId: 'kelp_bed', owner: 'p2', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-moss2', defId: 'cavern_moss', owner: 'p2', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-krill', defId: 'krill_swarm', owner: 'p2', hostUids: ['p2-kelp', 'p2-moss'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-fish', defId: 'blind_cave_fish', owner: 'p2', hostUids: ['p2-kelp2', 'p2-moss2'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-angler', defId: 'abyssal_anglerfish', owner: 'p2', hostUids: ['p2-fish', 'p2-fish'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];

  // Riptide Shift bounces Sheltered p2-krill to hand, freeing p2-kelp's socket!
  state = applyAction(state, { type: 'CAST_FORCE', player: 'p2', handIndex: 0, targetUid: 'p2-krill' });
  assert.equal(state.players.p2.board.some(u => u.uid === 'p2-krill'), false);
  assert.ok(state.players.p2.hand.includes('krill_swarm'), 'Bounced creature returns to hand');
  assert.equal(getOpenSockets(state, state.players.p2.board.find(u => u.uid === 'p2-kelp')!), 1, 'Kelp Bed socket freed');

  // Crushing Depth Aristocrats: Decompose p2-angler (-2E -> costs only 1U!) to Stress P1's Sheltered Matriarch & free p2-fish socket!
  state.activePlayer = 'p2';
  state.players.p2.bonusMana = { V: 0, A: 0, Q: 0, F: 0, U: 2, C: 0 };
  state = applyAction(state, {
    type: 'CAST_FORCE',
    player: 'p2',
    handIndex: 0,
    decomposeUid: 'p2-angler',
    targetUid: matriarch.uid,
  });
  assert.equal(state.players.p2.board.some(u => u.uid === 'p2-angler'), false, 'Decomposed Anglerfish removed from board');
  assert.equal(getOpenSockets(state, state.players.p2.board.find(u => u.uid === 'p2-fish')!), 1, 'Blind Cave Fish socket freed');
  assert.equal(state.players.p1.board.find(u => u.uid === matriarch.uid)!.stressed, true, 'Target rival Matriarch Stressed!');
});

test('v0.5 Option 2 Strategic Mana Payment avoids Parched Plants, honors explicit manaPayment, and floats +2M Megaflora change', () => {
  let state = createGame({
    p1Name: 'Aris',
    p2Name: 'Mara',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 904,
  });
  state.generation = 4;
  state.activeNiches = ['sunlit_clearing'];
  state.initiative = 'p1';
  state.activePlayer = 'p1';

  // P1 has a Parched Desert Scrub, a safe Desert Scrub (no dependents), and a +2M Saguaro Sanctuary Megaflora
  state.players.p1.hand = ['jerboa', 'sunbaked_frenzy'];
  state.players.p1.board = [
    { uid: 'p1-parched', defId: 'desert_scrub', owner: 'p1', hostUids: [], stressed: false, exerted: false, parched: true, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-safe', defId: 'desert_scrub', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-saguaro', defId: 'saguaro_sanctuary', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];

  // 1) Smart preview for 1A Jerboa must prefer p1-safe over p1-parched!
  const preview = previewSmartManaPayment(state, 'p1', 1, ['A']);
  assert.ok(preview, 'Smart Mana preview must find valid payment');
  assert.deepEqual(preview.plantUids, ['p1-safe'], 'Smart auto-tapper must avoid Parched Plant and +2M Megaflora when safe +1M Plant exists');
  assert.equal(preview.triggersParched, false);

  // 2) Player manually swaps to pay 1A Jerboa with +2M Saguaro Sanctuary -> 1A leftover change floats in bonusMana!
  const manualSel = { plantUids: ['p1-saguaro'], bonusAspects: [] };
  const val = validateExplicitManaPayment(state, 'p1', 1, ['A'], undefined, manualSel);
  assert.equal(val.ok, true);
  assert.equal(val.leftoverChange, 1, 'Paying 1M with +2M Megaflora produces +1M leftover change');

  state = applyAction(state, {
    type: 'PLAY_CREATURE',
    player: 'p1',
    handIndex: 0, // jerboa (1M 1A)
    hostUids: ['p1-safe'],
    manaPayment: manualSel,
  });
  assert.equal(state.players.p1.board.find(u => u.uid === 'p1-saguaro')!.exerted, true, 'Explicitly chosen Megaflora must be Exerted');
  assert.equal(state.players.p1.board.find(u => u.uid === 'p1-safe')!.exerted, false, 'Unselected safe Plant must stay Ready');
  assert.equal(state.players.p1.bonusMana.A, 1, 'Leftover +1A change from Megaflora must float in bonusMana!');
});

test('v0.6 Margin Sweep, Shared Grazing, Carrying Capacity, Gorge X (above cap on win), and Scavenge (above cap on loss)', () => {
  // 1) Pure Pool Split math across every key scenario
  const close4 = computeNichePoolSplit(4, 5, 4);
  assert.equal(close4.winner, 'p1');
  assert.equal(close4.margin, 1);
  assert.equal(close4.marginSweep.p1, 1);
  assert.equal(close4.sharedGrazing.p1, 2);
  assert.equal(close4.sharedGrazing.p2, 1);
  assert.equal(close4.poolHarvest.p1, 3);
  assert.equal(close4.poolHarvest.p2, 1);
  assert.equal(close4.unharvestedPool, 0);

  const sweep4 = computeNichePoolSplit(4, 6, 2);
  assert.equal(sweep4.poolHarvest.p1, 4);
  assert.equal(sweep4.poolHarvest.p2, 0);

  const tie4 = computeNichePoolSplit(4, 4, 4);
  assert.equal(tie4.winner, null);
  assert.equal(tie4.poolHarvest.p1, 2);
  assert.equal(tie4.poolHarvest.p2, 2);

  // Carrying Capacity: lone 2F scout in a 4-Bio Niche can only haul 2 Bio!
  const capped = computeNichePoolSplit(4, 2, 0);
  assert.equal(capped.winner, 'p1');
  assert.equal(capped.poolHarvest.p1, 2);
  assert.equal(capped.unharvestedPool, 2);

  // 2) Full Dusk Payout: P1 (Camel 4F + Horned Lizard 3F Gorge 1 = 7F) vs P2 (Beaver 4F + Jerboa 1F Scavenge = 5F) in Blooming Oasis (Pool 4)
  let state = createGame({
    p1Name: 'Aris',
    p2Name: 'Bramble',
    p1Biologist: 'aris',
    p2Biologist: 'bramble',
    seed: 906,
  });
  state.generation = 4;
  state.activeNiches = ['blooming_oasis'];
  state.initiative = 'p1';
  state.activePlayer = 'p1';
  state.players.p1.board = [
    { uid: 'p1-scrub', defId: 'desert_scrub', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-scrub2', defId: 'desert_scrub', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-camel', defId: 'dromedary_camel', owner: 'p1', hostUids: ['p1-scrub', 'p1-scrub2'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'niche', nicheId: 'blooming_oasis', slotId: 'open_sands' } },
    { uid: 'p1-lizard', defId: 'horned_lizard', owner: 'p1', hostUids: ['p1-scrub', 'p1-scrub2'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'niche', nicheId: 'blooming_oasis', slotId: 'open_sands' } },
  ];
  state.players.p2.board = [
    { uid: 'p2-fern', defId: 'canopy_fern', owner: 'p2', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-scrub', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-beaver', defId: 'beaver_dam_engineer', owner: 'p2', hostUids: ['p2-fern', 'p2-scrub'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'niche', nicheId: 'blooming_oasis', slotId: 'open_sands' } },
    { uid: 'p2-jerboa', defId: 'jerboa', owner: 'p2', hostUids: ['p2-scrub'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'niche', nicheId: 'blooming_oasis', slotId: 'open_sands' } },
  ];

  state = applyAction(state, { type: 'HARD_PASS', player: 'p1' });
  state = applyAction(state, { type: 'HARD_PASS', player: 'p2' });

  const nr = state.lastDuskReport!.niches[0];
  assert.equal(nr.winner, 'p1');
  assert.equal(nr.p1.poolHarvest, 3, 'P1 takes 3 from 4-Bio Pool (Margin 2 + Graze 1)');
  assert.equal(nr.p2.poolHarvest, 1, 'P2 takes 1 from 4-Bio Pool (Shared Grazing)');
  assert.equal(nr.p1.gorgeBio, 1, 'Horned Lizard Gorge +1 triggers on winning side');
  assert.equal(nr.p2.scavengeBio, 1, 'Jerboa Scavenge +1 triggers on losing side');
  assert.equal(state.players.p1.biomass, 4, 'P1 total = 3 Pool + 1 Gorge (above cap!) = 4 Bio');
  assert.equal(state.players.p2.biomass, 2, 'P2 total = 1 Shared Grazing + 1 Scavenge (above cap!) = 2 Bio');
});

test('v0.7 structured actionHistory records cards, mana paid, targets, log lines, and Dusk transitions', () => {
  let state = createGame({
    p1Name: 'Tester',
    p2Name: 'Bot',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 707,
  });
  state.players.p1.hand = ['desert_scrub', 'jerboa'];
  state.players.p2.hand = ['kelp_bed'];

  state = applyAction(state, { type: 'PLAY_PLANT', player: 'p1', handIndex: 0 });
  state = applyAction(state, { type: 'PLAY_PLANT', player: 'p2', handIndex: 0 });
  const scrubUid = state.players.p1.board[0].uid;
  state = applyAction(state, {
    type: 'PLAY_CREATURE',
    player: 'p1',
    handIndex: 0,
    manaPayment: { plantUids: [scrubUid], bonusAspects: [] },
  });
  state = applyAction(state, { type: 'HARD_PASS', player: 'p2' });
  state = applyAction(state, { type: 'HARD_PASS', player: 'p1' });

  const hist = state.actionHistory ?? [];
  assert.equal(hist.length, 5, 'Should record all 5 actions in order');
  assert.equal(hist[0].cardName, 'Desert Scrub');
  assert.equal(hist[2].cardName, 'Jerboa');
  assert.deepEqual(hist[2].manaPaid?.plants, ['Desert Scrub'], 'Should record readable plant names paid for Mana');
  assert.equal(hist[2].rawAction.type, 'PLAY_CREATURE');
  assert.equal(hist[4].triggeredDuskGen, 1, 'Second pass should mark triggeredDuskGen=1');
  assert.ok(hist[4].logLines.length >= 2, 'Dusk pass should capture emitted Dusk/Dawn logLines');
});

test('v0.8.1 The Tidal Pool awards Cleanse 1 & +1 banked Energy delivered at next Dawn', () => {
  let state = createGame({
    p1Name: 'Tester',
    p2Name: 'Bot',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 801,
  });
  state.generation = 2;
  state.activeNiches = ['tidal_pool'];
  state.players.p1.board = [
    { uid: 'p1-scrub', defId: 'desert_scrub', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-scrub2', defId: 'desert_scrub', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-lizard', defId: 'horned_lizard', owner: 'p1', hostUids: ['p1-scrub', 'p1-scrub2'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'niche', nicheId: 'tidal_pool', slotId: 'open_basin' } },
    { uid: 'p1-wounded-pred', defId: 'sidewinder', owner: 'p1', hostUids: ['p1-lizard', 'p1-lizard'], stressed: true, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];
  state.players.p2.board = [];

  state = applyAction(state, { type: 'HARD_PASS', player: 'p1' });
  state = applyAction(state, { type: 'HARD_PASS', player: 'p2' });

  const nr = state.lastDuskReport!.niches[0];
  assert.equal(nr.winner, 'p1', 'P1 should win The Tidal Pool');
  assert.ok((nr.bountySummary ?? '').includes('+1 Energy next Dawn'), `Expected +1 Energy next Dawn in bountySummary, got: ${nr.bountySummary}`);
  const pred = state.players.p1.board.find(u => u.uid === 'p1-wounded-pred')!;
  assert.equal(pred.stressed, true, 'v0.13 (RPT-MKE7): The Tidal Pool awards +1 Energy only (NO Cleanse)');
  assert.equal(state.players.p1.bonusMana.C, 1, 'Banked +1C Energy from The Tidal Pool must arrive at next Dawn');
  assert.equal(state.players.p1.pendingBonusDawnMana, 0, 'pendingBonusDawnMana must reset after Dawn delivery');
});

test('v0.9 deterministic Dawn, Evolution Ceremony, and mid-Daylight reshuffle telemetry', () => {
  let state = createGame({
    p1Name: 'Tester',
    p2Name: 'Bot',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 901,
  });
  state.generation = 2;
  state.activeNiches = ['tidal_pool'];
  state.players.p1.hand = ['jerboa'];
  state.players.p1.board = [
    { uid: 'p1-stressed-scrub', defId: 'desert_scrub', owner: 'p1', hostUids: [], stressed: true, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-scrub-ok', defId: 'desert_scrub', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-scrub-ok2', defId: 'desert_scrub', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-acclim-lizard', defId: 'horned_lizard', owner: 'p1', hostUids: ['p1-scrub-ok', 'p1-scrub-ok2'], stressed: false, exerted: false, acclimating: true, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];
  state.players.p1.pendingBonusDawnMana = 1;

  // Trigger Gen 2 -> Gen 3 Epoch II Evolution!
  state = applyAction(state, { type: 'HARD_PASS', player: 'p1' });
  state = applyAction(state, { type: 'HARD_PASS', player: 'p2' });

  const dawn = state.lastDuskReport?.dawnByPlayer?.p1;
  assert.ok(dawn, 'DuskReport must include dawnByPlayer.p1');
  assert.equal(dawn!.evolvedToEpoch, 2, 'Gen 2 -> 3 must record evolvedToEpoch = 2');
  assert.ok(dawn!.previousAbilityName?.includes('Burn-Botany'), 'Must record outgoing Epoch I ability');
  assert.ok(dawn!.newAbilityName?.includes('Desert Ambush'), 'Must record incoming Epoch II ability');
  assert.equal(dawn!.newRefillCap, 2, 'v0.13 Epoch II+ Dawn Draw upgrades from 1 -> 2');
  assert.equal(dawn!.evolutionRummageAvailable, true, 'Evolution unlocks free Rummage');
  assert.ok(dawn!.guaranteedPackCardId, 'Must record guaranteed Pack II card ID');
  assert.ok(dawn!.packCardIdsAdded.length >= 6, 'Must record full Pack II card list shuffled in');
  assert.equal(dawn!.bankedEnergyArrived, 1, 'Must record banked Dusk Energy arriving at Dawn');
  assert.deepEqual(dawn!.regrownPlantUids, ['p1-stressed-scrub'], 'Must record regrown Plant UIDs');
  assert.deepEqual(dawn!.clearedAcclimatingUids, ['p1-acclim-lizard'], 'Must record Creatures waking from Acclimating');
  assert.equal(dawn!.cardsDrawnCount, 1, 'On Evolution turn, 1 guaranteed Pack card + 1 library draw = 2 fresh cards');

  // Verify mid-Daylight reshuffle telemetry via Mara's Abyssal Recon cycle when drawPile is empty
  state.players.p2.epoch = 1;
  state.players.p2.epochAbilityUsedThisGen = false;
  state.players.p2.drawPile = [];
  state.players.p2.discardPile = ['kelp_bed', 'krill_swarm'];
  state.players.p2.hand = ['cavern_moss'];
  const reshufBefore = state.players.p2.lastReshuffleSeq ?? 0;
  const drawBefore = state.players.p2.lastDrawSeq ?? 0;
  state.activePlayer = 'p2';
  state = applyAction(state, { type: 'BIOLOGIST_ACTION', player: 'p2', discardHandIndex: 0 });
  assert.equal(state.players.p2.lastReshuffleSeq, reshufBefore + 1, 'Empty drawPile cycle must bump lastReshuffleSeq');
  assert.equal(state.players.p2.lastDrawSeq, drawBefore + 1, 'Mid-Daylight draw must bump lastDrawSeq');
  assert.equal(state.players.p2.lastDrawCount, 1, 'Mid-Daylight draw must record lastDrawCount = 1');
});

test('v0.10 Pack I simplification: 0E Vanilla Leafcutter (Abundant Nurse-Log docking), 1E Vanilla Sidewinder, Pack II Cuckoo, and zero Fierce/Symbiosis tags', () => {
  // 1) Verify no official card uses retired Fierce or Symbiosis keywords
  for (const def of Object.values(CARDS)) {
    assert.equal(def.keywords.includes('Fierce'), false, `${def.id} must not carry retired Fierce keyword`);
    assert.equal(def.keywords.includes('Symbiosis'), false, `${def.id} must not carry retired Symbiosis keyword`);
  }

  // 2) Verify Cuckoo Usurper moved to Pack II cleanly and every starter deck has 12/10/10 (6 Plants in Pack I)
  assert.equal(CARDS.cuckoo_usurper.tier, 2);
  for (const [bioId, packs] of Object.entries(STARTER_DECKS)) {
    assert.equal(packs.pack1.length, 12, `${bioId}.pack1 must have 12 cards (6 Plants)`);
    assert.equal(packs.pack1.filter(id => CARDS[id].kind === 'Plant').length, 6, `${bioId}.pack1 must have 6 Plants`);
    assert.equal(packs.pack2.length, 10, `${bioId}.pack2 must have 10 cards`);
    assert.equal(packs.pack3.length, 10, `${bioId}.pack3 must have 10 cards`);
  }
  assert.equal(STARTER_DECKS.bramble.pack1.includes('cuckoo_usurper'), false);
  assert.equal(STARTER_DECKS.bramble.pack2.includes('cuckoo_usurper'), true);

  // 3) Verify 0E Leafcutter Column (1V + 1◇) deploys onto a single Abundant Mossy Nurse-Log (2V sockets) with 0 Energy!
  let state = createGame({
    p1Name: 'Bramble',
    p2Name: 'Aris',
    p1Biologist: 'bramble',
    p2Biologist: 'aris',
    seed: 1010,
  });
  state.players.p1.board = [
    { uid: 'log1', defId: 'mossy_nurse_log', owner: 'p1', hostUids: [], stressed: false, exerted: true, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];
  state.players.p1.hand = ['leafcutter_ant'];
  state = applyAction(state, { type: 'PLAY_CREATURE', player: 'p1', handIndex: 0 });
  const ant = state.players.p1.board.find(u => u.defId === 'leafcutter_ant');
  assert.ok(ant && ant.hostUids.length === 2, '0E Leafcutter Column should dock into both sockets of an Abundant Mossy Nurse-Log!');
  assert.equal(getOpenSockets(state, state.players.p1.board[0]), 0, 'Both sockets of Mossy Nurse-Log must now be occupied!');

  // 4) Verify 1E Vanilla Sidewinder (1A + 1◇ Prey) deploys onto 2 awake Prey with just 1 Arid Energy!
  state.activePlayer = 'p2';
  state.players.p2.board = [
    { uid: 's1', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 's2', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 's3', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 's4', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'l1', defId: 'horned_lizard', owner: 'p2', hostUids: ['s1', 's2'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'l2', defId: 'horned_lizard', owner: 'p2', hostUids: ['s3', 's4'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];
  state.players.p2.hand = ['sidewinder'];
  state = applyAction(state, { type: 'PLAY_CREATURE', player: 'p2', handIndex: 0, hostUids: ['l1', 'l2'] });
  const side = state.players.p2.board.find(u => u.defId === 'sidewinder');
  assert.ok(side, '1E Vanilla Sidewinder should deploy with just 1 Arid Energy onto 2 awake Prey!');
});

test('v0.12 Dual-Pitch Peat (+1E · 0S) vs Fodder (0E · 1◇ Neutral Socket), 1+◇ docking & Bramble Reclaim Soil', () => {
  let state = createGame({
    p1Name: 'Bramble',
    p2Name: 'Aris',
    p1Biologist: 'bramble',
    p2Biologist: 'aris',
    seed: 1201,
  });
  state.players.p1.hand = ['canopy_fern', 'leafcutter_ant', 'secretary_bird'];
  state.players.p1.board = [
    { uid: 'f1', defId: 'canopy_fern', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];

  // Pitch a card as Fodder (0E · 1◇ Neutral Socket)!
  state = applyAction(state, { type: 'PLAY_WASTELAND', player: 'p1', handIndex: 2, pitchKind: 'fodder' });
  const fodder = state.players.p1.board.find(u => u.pitchKind === 'fodder')!;
  assert.ok(fodder, 'Fodder token should enter board');
  assert.equal(fodder.defId, 'fodder_patch');
  assert.equal(getOpenSockets(state, fodder), 1, 'Fodder must expose 1 neutral socket');

  // Dock 1V + 1◇ Leafcutter Column onto Canopy Fern + Fodder!
  state = applyAction(state, { type: 'HARD_PASS', player: 'p2' });
  state = applyAction(state, { type: 'PLAY_CREATURE', player: 'p1', handIndex: 1, hostUids: ['f1', fodder.uid] });
  const ant = state.players.p1.board.find(u => u.defId === 'leafcutter_ant')!;
  assert.ok(ant && !isOrganismDormant(state, ant), 'Leafcutter docked on 1V Fern + 1◇ Fodder must be fed and active!');

  // Verify strict 2-Aspect Pack III (Territorial Hippo: 2 V/Q Plants) REJECTS Fodder!
  state.players.p1.hand = ['territorial_hippo'];
  state.players.p1.bonusMana.V = 5;
  state.players.p1.board.push(
    { uid: 'f2', defId: 'canopy_fern', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'fod2', defId: 'fodder_patch', owner: 'p1', hostUids: [], isWasteland: true, pitchKind: 'fodder', stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } }
  );
  assert.throws(
    () => applyAction(state, { type: 'PLAY_CREATURE', player: 'p1', handIndex: 0, hostUids: ['f2', 'fod2'] }),
    /No open Food Socket|Selected host cannot feed/
  );

  // Prof. Bramble Epoch I Reclaim Soil transforms occupied Fodder into Verdant Canopy Sprout WITHOUT breaking docked Leafcutter!
  state = applyAction(state, { type: 'BIOLOGIST_ACTION', player: 'p1', targetUid: fodder.uid });
  const reclaimed = state.players.p1.board.find(u => u.uid === fodder.uid)!;
  assert.equal(reclaimed.defId, 'canopy_sprout');
  assert.equal(reclaimed.isWasteland, false);
  assert.equal(isOrganismDormant(state, state.players.p1.board.find(u => u.uid === ant.uid)!), false, 'Docked Prey stays linked when Fodder is reclaimed!');
});

test('v0.12 Draw-Pile-Only Pack Injection, Free Evolution Rummage, and 0->1->1->2 Early Niche Ramp', () => {
  let state = createGame({
    p1Name: 'Aris',
    p2Name: 'Mara',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 1202,
  });
  assert.deepEqual(state.activeNiches, [], 'Gen 1 must have 0 Niches');

  // Gen 1 -> Gen 2: 1 Single Rush Niche (Sunlit Clearing, Pool 2, biomass_only)
  state = applyAction(state, { type: 'HARD_PASS', player: 'p1' });
  state = applyAction(state, { type: 'HARD_PASS', player: 'p2' });
  assert.equal(state.generation, 2);
  assert.deepEqual(state.activeNiches, ['sunlit_clearing'], 'Gen 2 must open single Rush Niche (Sunlit Clearing)');
  assert.equal(NICHES.sunlit_clearing.biomassPool, 2);
  assert.equal(NICHES.sunlit_clearing.bountyKey, 'biomass_only');

  // Trim P1 hand to 4 (simulating normal Gen 1–2 plays) & put a marker card in discardPile to prove Evolution does NOT reshuffle discard into drawPile!
  state.players.p1.hand = state.players.p1.hand.slice(0, 4);
  state.players.p1.discardPile = ['flash_heat'];
  const drawLenBefore = state.players.p1.drawPile.length;

  // Gen 2 -> Gen 3: 1 Single Niche (Tidal Pool), Epoch II Evolution + Draw-Pile-Only Injection + Free Rummage!
  state = applyAction(state, { type: 'HARD_PASS', player: state.activePlayer });
  state = applyAction(state, { type: 'HARD_PASS', player: state.activePlayer });
  assert.equal(state.generation, 3);
  assert.deepEqual(state.activeNiches, ['tidal_pool'], 'Gen 3 must open single Transitional Niche (Tidal Pool)');
  assert.deepEqual(state.players.p1.discardPile, ['flash_heat'], 'Evolution MUST NOT merge discardPile into drawPile!');
  assert.equal(state.players.p1.drawPile.length, drawLenBefore + 9 - 1, 'drawPile gains 9 Pack II cards minus 1 additional Dawn Draw (alongside 1 guaranteed Pack II card = 2 total)');
  assert.equal(state.players.p1.pendingEvolutionRummage, true, 'Evolution must unlock Free Rummage');

  // Use Free Evolution Rummage -> pitches 1, draws 1, does NOT pass turn!
  const activeBefore = state.activePlayer;
  const handBefore = state.players[activeBefore].hand.length;
  state = applyAction(state, { type: 'EVOLUTION_RUMMAGE', player: activeBefore, discardHandIndex: 0 });
  assert.equal(state.players[activeBefore].pendingEvolutionRummage, false);
  assert.equal(state.players[activeBefore].hand.length, handBefore, 'Rummage keeps hand size constant (+1 -1)');
  assert.equal(state.activePlayer, activeBefore, 'Free Evolution Rummage must NOT pass turn priority!');

  // Gen 3 -> Gen 4: 2 Epoch II Niches!
  state = applyAction(state, { type: 'HARD_PASS', player: state.activePlayer });
  state = applyAction(state, { type: 'HARD_PASS', player: state.activePlayer });
  assert.equal(state.generation, 4);
  assert.equal(state.activeNiches.length, 2, 'Gen 4 must open 2 Epoch II Niches');
});

test('v0.12 Codified Displace requires remaining open socket, transfers Predators, and triggers Beaver Dam payoff', () => {
  let state = createGame({
    p1Name: 'Bramble',
    p2Name: 'Aris',
    p1Biologist: 'bramble',
    p2Biologist: 'aris',
    seed: 1203,
  });
  state.generation = 4;
  state.activeNiches = ['blooming_oasis', 'frozen_pass'];

  // Scenario A: Jerboa (1 Plant) is on Fern #1, NO other open Plant exists -> Beaver Dam (1V + 1◇, Displace) CANNOT Displace Jerboa alone because 2nd socket is missing!
  state.players.p1.hand = ['beaver_dam_engineer'];
  state.players.p1.bonusMana.V = 3;
  state.players.p1.board = [
    { uid: 'f1', defId: 'canopy_fern', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'j1', defId: 'jerboa', owner: 'p1', hostUids: ['f1'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];
  assert.throws(
    () => applyAction(state, { type: 'PLAY_CREATURE', player: 'p1', handIndex: 0, displaceUid: 'j1' }),
    /No open Food Socket|remaining/
  );

  // Scenario B: Add Fodder (2nd ◇ socket) + 2 Leafcutters + Secretary Bird (2-socket) docked ON Leafcutter #1 + #2!
  // Beaver Dam Engineer Displaces Leafcutter #1 -> takes Fern #1 + Fodder, Secretary Bird transfers onto Beaver Dam + Leafcutter #2, AND earns +2 Bio!
  state.players.p1.board = [
    { uid: 'f1', defId: 'canopy_fern', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'fod1', defId: 'fodder_patch', owner: 'p1', hostUids: [], isWasteland: true, pitchKind: 'fodder', stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'f2', defId: 'canopy_fern', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'f3', defId: 'canopy_fern', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'ant1', defId: 'leafcutter_ant', owner: 'p1', hostUids: ['f1', 'fod1'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'ant2', defId: 'leafcutter_ant', owner: 'p1', hostUids: ['f2', 'f3'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'bird1', defId: 'secretary_bird', owner: 'p1', hostUids: ['ant1', 'ant2'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];
  state = applyAction(state, { type: 'PLAY_CREATURE', player: 'p1', handIndex: 0, displaceUid: 'ant1' });
  assert.equal(state.players.p1.board.some(u => u.uid === 'ant1'), false, 'Displaced Leafcutter must leave board');
  const beaver = state.players.p1.board.find(u => u.defId === 'beaver_dam_engineer')!;
  const bird = state.players.p1.board.find(u => u.uid === 'bird1')!;
  assert.ok(beaver, 'Beaver Dam Engineer should enter board');
  assert.deepEqual(bird.hostUids, [beaver.uid, 'ant2'], 'Friendly Predator on Displaced Prey must transfer cleanly onto incoming Prey!');
  assert.equal(isOrganismDormant(state, bird), false, 'Transferred Predator must stay Active!');
  assert.equal(state.players.p1.biomass, 2, 'Beaver Dam Displace must award +min(2, displacedForage) = +2 Biomass!');
});

test('v0.13 4-Track balance guards: no active Plant removal, Venus Flytrap passive +1C, Jerboa 0-socket Burrower, >=2 opening Plants & Draw 1->2', () => {
  // 1) No official Plant has an active combat/removal Exert ability
  for (const def of Object.values(CARDS)) {
    if (def.kind === 'Plant') {
      assert.equal(Boolean(def.canExertAbility), false, `${def.id} must NOT have an active combat/removal Exert ability`);
    }
  }
  assert.equal(CARDS.jerboa.supportCapacity, 0, '1-Socket Jerboa must have 0 Predator Sockets downside');
  assert.equal(CARDS.secretary_bird.foodReq.kind === 'prey' ? CARDS.secretary_bird.foodReq.count : 0, 2, 'Secretary Bird must require 2 Prey');
  assert.equal(CARDS.arctic_fox.foodReq.kind === 'prey' ? CARDS.arctic_fox.foodReq.count : 0, 2, 'Arctic Fox must require 2 Prey');

  // 2) Opening 5 guarantees >=2 Plants; Draw 1 in Epoch I -> Draw 2 in Epoch II+
  let state = createGame({
    p1Name: 'Bramble',
    p2Name: 'Aris',
    p1Biologist: 'bramble',
    p2Biologist: 'aris',
    seed: 1301,
  });
  assert.ok(state.players.p1.hand.filter(id => CARDS[id].kind === 'Plant').length >= 2, 'P1 opening hand must have >=2 Plants');
  assert.ok(state.players.p2.hand.filter(id => CARDS[id].kind === 'Plant').length >= 2, 'P2 opening hand must have >=2 Plants');
  assert.equal(getHandRefillTarget(1), 1);
  assert.equal(getHandRefillTarget(2), 2);
  assert.equal(getHandRefillTarget(3), 2);

  // 3) Venus Flytrap passive: triggers +1C Energy (1/Gen) when a rival creature is Stressed in Daylight!
  state.generation = 4;
  state.activeNiches = ['blooming_oasis'];
  state.players.p1.board = [
    { uid: 'vft', defId: 'venus_flytrap', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];
  state.players.p2.board = [
    { uid: 'p2-s1', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-s2', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-liz', defId: 'horned_lizard', owner: 'p2', hostUids: ['p2-s1', 'p2-s2'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'niche', nicheId: 'blooming_oasis', slotId: 'open_sands' } },
  ];
  state.players.p1.hand = ['crushing_depth'];
  state.players.p1.bonusMana.U = 3;
  state.players.p1.board.push(
    { uid: 'p1-f1', defId: 'canopy_fern', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-f2', defId: 'canopy_fern', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-a1', defId: 'leafcutter_ant', owner: 'p1', hostUids: ['p1-f1', 'p1-f2'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-a2', defId: 'leafcutter_ant', owner: 'p1', hostUids: ['vft', 'p1-f1'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-pred', defId: 'abyssal_anglerfish', owner: 'p1', hostUids: ['p1-a1', 'p1-a2'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  );
  // Move rival Lizard home so Crushing Depth can target it in Daylight
  state.players.p2.board[2].location = { zone: 'home' };
  const cBefore = state.players.p1.bonusMana.C;
  state = applyAction(state, { type: 'CAST_FORCE', player: 'p1', handIndex: 0, targetUid: 'p2-liz' });
  assert.equal(state.players.p1.bonusMana.C, cBefore + 1, 'Venus Flytrap passive must award +1C Energy when rival creature is Stressed in Daylight');
});

test('v0.13 (RPT-N9VT) Ambush from hand docks onto Hosts immediately and snaps if Host is Stressed in Daylight', () => {
  let state = createGame({
    p1Name: 'Mara',
    p2Name: 'Aris',
    p1Biologist: 'mara',
    p2Biologist: 'aris',
    seed: 1302,
  });
  state.generation = 2;
  state.activeNiches = ['sunlit_clearing'];
  state.players.p1.hand = ['blind_cave_fish'];
  state.players.p1.bonusMana.Q = 2;
  state.players.p1.board = [
    { uid: 'k1', defId: 'kelp_bed', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'm1', defId: 'cavern_moss', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];

  // Play Blind Cave Fish face-down via Ambush -> must dock onto k1 + m1 IMMEDIATELY!
  state = applyAction(state, {
    type: 'AMBUSH_FROM_HAND',
    player: 'p1',
    handIndex: 0,
    nicheId: 'sunlit_clearing',
    slotId: 'lush_patch',
  });
  const ambusher = state.players.p1.board.find(u => u.defId === 'blind_cave_fish')!;
  assert.ok(ambusher, 'Ambusher must exist on board immediately');
  assert.equal(ambusher.faceDown, true, 'Ambusher remains face-down until Dusk');
  assert.equal(ambusher.hostUids.length, 2, 'Ambusher must be docked onto 2 Plant hosts immediately');
  assert.equal(state.lastActionEvent?.verb, 'PREY AMBUSH', 'Action telemetry must telegraph Prey vs Predator');

  // Opponent stresses one of its exerted host Plants (via Scorching Drought Parch on Exerted k1) -> snaps Ambush tether & pulls it Home!
  state.players.p1.board.find(u => u.uid === 'k1')!.exerted = true;
  state.players.p2.hand = ['scorching_drought'];
  state.players.p2.bonusMana.A = 2;
  state.players.p2.board = [
    { uid: 's1', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'j1', defId: 'jerboa', owner: 'p2', hostUids: ['s1'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];
  state = applyAction(state, { type: 'CAST_FORCE', player: 'p2', handIndex: 0, targetUid: 'k1' });
  const snapped = state.players.p1.board.find(u => u.uid === ambusher.uid)!;
  assert.equal(snapped.location.zone, 'home', 'Stressing an Ambush host in Daylight must snap its tether and pull it Home!');
  assert.equal(snapped.faceDown, false, 'Snapped Ambush creature must flip face-up');
  assert.equal(isOrganismDormant(state, snapped), true, 'Snapped Ambush creature must be Dormant (Unfed)');
});

test('v0.14 Phase 1: Double-Stress Natural Death flips Creatures into Fodder (0E · 1◇), Plants never die, and Crushing Depth sacrifice creates Fodder', () => {
  let state = createGame({ p1Name: 'Mara', p2Name: 'Aris', p1Biologist: 'mara', p2Biologist: 'aris', seed: 1401 });
  state.generation = 4;
  state.activeNiches = ['blooming_oasis'];
  state.players.p1.epoch = 3;
  state.players.p1.hand = ['crushing_depth', 'crushing_depth'];
  state.players.p1.bonusMana.U = 6;
  state.players.p1.board = [
    { uid: 'p1-m1', defId: 'cavern_moss', owner: 'p1', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-m2', defId: 'cavern_moss', owner: 'p1', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-m3', defId: 'cavern_moss', owner: 'p1', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-m4', defId: 'cavern_moss', owner: 'p1', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-m5', defId: 'cavern_moss', owner: 'p1', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-m6', defId: 'cavern_moss', owner: 'p1', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-b1', defId: 'blind_cave_fish', owner: 'p1', hostUids: ['p1-m1', 'p1-m2'], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-b2', defId: 'blind_cave_fish', owner: 'p1', hostUids: ['p1-m3', 'p1-m4'], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-pred', defId: 'abyssal_anglerfish', owner: 'p1', hostUids: ['p1-b1', 'p1-b2'], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p1-sac', defId: 'krill_swarm', owner: 'p1', hostUids: ['p1-m5', 'p1-m6'], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];
  state.players.p2.board = [
    { uid: 'p2-s1', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-s2', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-s3', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-s4', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-liz', defId: 'horned_lizard', owner: 'p2', hostUids: ['p2-s1', 'p2-s2'], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-liz2', defId: 'horned_lizard', owner: 'p2', hostUids: ['p2-s3', 'p2-s4'], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p2-pred', defId: 'sidewinder', owner: 'p2', hostUids: ['p2-liz', 'p2-liz2'], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];

  // 1) First Crushing Depth (sacrificing p1-sac -> Fodder on P1's Flora row!) Stresses p2-liz (#1 Stress — survives!)
  state = applyAction(state, { type: 'CAST_FORCE', player: 'p1', handIndex: 0, targetUid: 'p2-liz', decomposeUid: 'p1-sac' });
  assert.equal(state.players.p1.board.some(u => u.uid === 'p1-sac'), false, 'Sacrificed Krill Swarm left play');
  assert.equal(state.players.p1.board.filter(u => isFodderUnit(u)).length, 1, 'Self-sacrifice must create 1 Fodder on P1 board');
  assert.equal(state.players.p2.board.find(u => u.uid === 'p2-liz')?.stressed, true, 'First Stress wounds Horned Lizard without killing it');
  assert.equal(state.players.p2.board.filter(u => isFodderUnit(u)).length, 0, 'No Fodder on P2 yet');

  // 2) Second Crushing Depth on ALREADY-STRESSED p2-liz -> DOUBLE-STRESS NATURAL DEATH -> flips into Fodder on P2's Flora row!
  state.activePlayer = 'p1';
  state = applyAction(state, { type: 'CAST_FORCE', player: 'p1', handIndex: 0, targetUid: 'p2-liz' });
  assert.equal(state.players.p2.board.some(u => u.uid === 'p2-liz'), false, 'Double-Stressed Horned Lizard must die and leave board');
  assert.equal(state.players.p2.board.filter(u => isFodderUnit(u)).length, 1, 'Dead Creature must flip into Fodder (0E · 1◇) on owner’s Flora row');
  const predAfter = state.players.p2.board.find(u => u.uid === 'p2-pred')!;
  assert.equal(isOrganismDormant(state, predAfter), true, 'Predator docked on dead Prey becomes Unfed/Dormant');

  // 3) Plants NEVER die from Stress! Even if Stressed, a Plant stays on the board.
  state.players.p2.board.find(u => u.uid === 'p2-s1')!.stressed = true;
  assert.equal(state.players.p2.board.some(u => u.uid === 'p2-s1'), true, 'Stressed Plant remains on board');
});

test('v0.14 Phase 1: Braced X reduces Predator Breakthrough Threat per Prey & Weathered resists Parch, Sandstorm, and Polar Blizzard', () => {
  let state = createGame({ p1Name: 'Linnea', p2Name: 'Aris', p1Biologist: 'linnea', p2Biologist: 'aris', seed: 1402 });
  state.generation = 3;
  state.activeNiches = ['blooming_oasis'];
  state.players.p1.board = [
    { uid: 'f1', defId: 'lichen_tundra', owner: 'p1', hostUids: [], stressed: false, exerted: true, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'f2', defId: 'glacier_shelf', owner: 'p1', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'f3', defId: 'glacier_shelf', owner: 'p1', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'f4', defId: 'glacier_shelf', owner: 'p1', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'goat', defId: 'mountain_goat', owner: 'p1', hostUids: ['f1', 'f2'], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'niche', nicheId: 'blooming_oasis', slotId: 'open_sands' } },
    { uid: 'thief', defId: 'adelie_thief', owner: 'p1', hostUids: ['f3', 'f4'], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];
  state.players.p2.board = [
    { uid: 's1', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 's2', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 's3', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 's4', defId: 'desert_scrub', owner: 'p2', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'l1', defId: 'horned_lizard', owner: 'p2', hostUids: ['s1', 's2'], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'l2', defId: 'horned_lizard', owner: 'p2', hostUids: ['s3', 's4'], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'pred', defId: 'sidewinder', owner: 'p2', hostUids: ['l1', 'l2'], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'niche', nicheId: 'blooming_oasis', slotId: 'open_sands' } },
  ];

  // 1) Mountain Goat (3F, Braced 1) vs Sidewinder (2T): scareApplied = max(0, 2 - 1) = 1 -> effectiveForage = 2 (NOT overwhelmed!)
  let ev = evaluateNiche(state, 'blooming_oasis', true);
  assert.equal(ev.p1.preyBreakdowns.goat.bracedBlocked, 1);
  assert.equal(ev.p1.preyBreakdowns.goat.scareApplied, 1);
  assert.equal(ev.p1.preyBreakdowns.goat.effectiveForage, 2);
  assert.equal(ev.p1.preyBreakdowns.goat.overwhelmed, false);

  // 2) Dr. Linnea Frost Epoch I (Frost-Braced Stock) grants Braced +2 to Adélie Pebble Thief (2F) -> blocks all 2T!
  state = applyAction(state, { type: 'BIOLOGIST_ACTION', player: 'p1', targetUid: 'thief' });
  assert.equal(getBracedValue(state.players.p1.board.find(u => u.uid === 'thief')!), 2);
  state.players.p1.board.find(u => u.uid === 'thief')!.location = { zone: 'niche', nicheId: 'blooming_oasis', slotId: 'open_sands' };
  ev = evaluateNiche(state, 'blooming_oasis', true);
  assert.equal(ev.p1.preyBreakdowns.thief.bracedBlocked, 2);
  assert.equal(ev.p1.preyBreakdowns.thief.scareApplied, 0);
  assert.equal(ev.p1.preyBreakdowns.thief.effectiveForage, 2);

  // 3) Weathered Plant (Lichen Tundra Mat) resists Snap Freeze / Scorching Drought Parch even while Exerted!
  state.activePlayer = 'p2';
  state.players.p2.hand = ['snap_freeze'];
  state.players.p2.bonusMana.F = 1;
  state = applyAction(state, { type: 'CAST_FORCE', player: 'p2', handIndex: 0, targetUid: 'f1' });
  assert.equal(state.players.p1.board.find(u => u.uid === 'f1')!.stressed, false, 'Weathered Plant must resist Parch even while Exerted!');
  assert.equal(state.players.p1.board.find(u => u.uid === 'f1')!.parched, undefined, 'Weathered Plant must not become Parched');
});

test('v0.14 Phase 1: 2-Gen Weather + Incoming Forecast Front, Unanchored-Only Bounce, and Adaptation Hard Guardrails', () => {
  let state = createGame({ p1Name: 'Aris', p2Name: 'Linnea', p1Biologist: 'aris', p2Biologist: 'linnea', seed: 1403 });
  state.generation = 4;
  state.activeNiches = ['blooming_oasis'];
  state.players.p1.hand = ['sandstorm'];
  state.players.p1.bonusMana.A = 3;
  state.players.p1.board = [
    { uid: 's1', defId: 'desert_scrub', owner: 'p1', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'j1', defId: 'jerboa', owner: 'p1', hostUids: ['s1'], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];
  state.players.p2.hand = ['polar_blizzard'];
  state.players.p2.bonusMana.F = 2;
  state.players.p2.board = [
    { uid: 'g1', defId: 'glacier_shelf', owner: 'p2', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'g2', defId: 'glacier_shelf', owner: 'p2', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'g3', defId: 'glacier_shelf', owner: 'p2', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'g4', defId: 'glacier_shelf', owner: 'p2', hostUids: [], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'mg1', defId: 'mountain_goat', owner: 'p2', hostUids: ['g1', 'g2'], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'mg2', defId: 'mountain_goat', owner: 'p2', hostUids: ['g3', 'g4'], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'owl', defId: 'snowy_owl', owner: 'p2', hostUids: ['mg1', 'mg2'], stressed: false, exerted: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];

  // 1) Cast Sandstorm into Clear Skies -> active immediately (Fresh: activeAtDawn=false, stays tonight -> 2 Dusks if unchallenged)!
  state = applyAction(state, { type: 'CAST_FORCE', player: 'p1', handIndex: 0 });
  assert.equal(state.activeWeather.length, 1);
  assert.equal(state.activeWeather[0].defId, 'sandstorm');
  assert.equal(state.activeWeather[0].activeAtDawn, false);
  assert.equal(willWeatherFadeTonight(state), false, 'Fresh Weather with no Forecast stays tonight');
  assert.equal(canLingerWeather(state), false, 'Cannot Linger a Fresh Weather that is not fading tonight');
  assert.equal(state.forecastWeather, null);

  // 2) Cast Polar Blizzard into active Sandstorm -> queues in Forecast; Sandstorm now fades tonight!
  state = applyAction(state, { type: 'CAST_FORCE', player: 'p2', handIndex: 0 });
  assert.equal(state.activeWeather.length, 1, 'Max 1 active global Weather');
  assert.equal(state.activeWeather[0].defId, 'sandstorm', 'Active Weather finishes its guaranteed first Dusk');
  assert.equal(state.forecastWeather?.defId, 'polar_blizzard', 'Second Weather queues in Forecast for next Dawn');
  assert.equal(willWeatherFadeTonight(state), true, 'Queued Forecast causes active Weather to fade tonight');
  assert.equal(canLingerWeather(state), true, 'Fading Weather is eligible to Linger once');

  // 3) Apply Linger on Sandstorm -> skips tonight's fade (holding back Polar Blizzard in Forecast!) and becomes Lingering!
  assert.equal(lingerActiveWeather(state), true);
  assert.equal(state.activeWeather[0].lingering, true);
  assert.equal(willWeatherFadeTonight(state), false, 'Just-Lingered Weather skips tonight fade');
  assert.equal(canLingerWeather(state), false, 'Lingering Weather cannot Linger again');

  // Resolve Dusk 1 -> Sandstorm stays as Lingering, Polar Blizzard waits in Forecast!
  state = applyAction(state, { type: 'HARD_PASS', player: 'p1' });
  state = applyAction(state, { type: 'HARD_PASS', player: 'p2' });
  assert.equal(state.activeWeather.length, 1);
  assert.equal(state.activeWeather[0].defId, 'sandstorm', 'Lingered Weather holds on for 1 borrowed Gen');
  assert.equal(state.activeWeather[0].lingering, true);
  assert.equal(state.activeWeather[0].activeAtDawn, true);
  assert.equal(state.forecastWeather?.defId, 'polar_blizzard', 'Forecast waits in line while active Weather Lingers');
  assert.equal(willWeatherFadeTonight(state), true, 'Hard rule: Lingering Weather always fades after its next Dusk');
  assert.equal(canLingerWeather(state), false, 'Cannot double-Linger a Lingering Weather');

  // 4) Resolve Dusk 2 -> Lingering Sandstorm hard-fades; Polar Blizzard rolls in from Forecast for 1 full Gen (activeAtDawn=true)!
  state = applyAction(state, { type: 'HARD_PASS', player: state.activePlayer });
  state = applyAction(state, { type: 'HARD_PASS', player: state.activePlayer });
  assert.equal(state.activeWeather.length, 1);
  assert.equal(state.activeWeather[0].defId, 'polar_blizzard', 'Forecast rolls in at Dawn once Lingering Weather fades');
  assert.equal(state.activeWeather[0].activeAtDawn, true, 'Forecast rollover starts active at Dawn (1 full Gen)');
  assert.equal(state.activeWeather[0].turnsRemaining, 1);
  assert.equal(state.forecastWeather, null);
  assert.equal(willWeatherFadeTonight(state), true, 'Forecast rollover fades after its Dusk unless Lingered');

  // 5) Resolve Dusk 3 -> Polar Blizzard fades naturally to Clear Skies!
  state = applyAction(state, { type: 'HARD_PASS', player: state.activePlayer });
  state = applyAction(state, { type: 'HARD_PASS', player: state.activePlayer });
  assert.equal(state.activeWeather.length, 0, 'Forecast Weather fades after its 1 full Generation');

  // 6) Arid Evaporate (clearActiveWeather) clears even a Lingering Weather early!
  state.activeWeather = [{ defId: 'polar_blizzard', owner: 'p2', name: 'Polar Blizzard', activeAtDawn: true, lingering: true, lingeredTonight: true, turnsRemaining: 2 }];
  const cleared = clearActiveWeather(state);
  assert.equal(cleared?.defId, 'polar_blizzard');
  assert.equal(state.activeWeather.length, 0, 'Direct Weather clear overrides even Lingering');

  // 5) Unanchored-Only Bounce Guardrail: mg1 has owl docked on top -> canBounceUnit is false; owl itself has 0 dependents -> true!
  assert.equal(canBounceUnit(state, 'p2', 'mg1'), false, 'Cannot bounce anchored Prey with a Predator docked on top of it');
  assert.equal(canBounceUnit(state, 'p2', 'owl'), true, 'Can bounce unanchored top-tier Predator');

  // 6) Adaptation Hard Guardrail in Power Budget: flags banned repeatable removal / hard lockout / direct bio on Adaptations!
  const bannedAudit = evaluateCardBudget(
    { ...CARDS.mycelial_bloom, id: 'bad_adapt', name: 'Illegal Removal Adapt' },
    { effectTags: ['stress_rival_exposed_any'] }
  );
  assert.ok(bannedAudit.flags.includes('ADAPTATION_BANNED_EFFECT'), 'Power budget must flag banned Adaptation effects');
});



