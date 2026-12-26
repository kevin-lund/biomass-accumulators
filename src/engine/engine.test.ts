import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseAiAction } from './ai.ts';
import { applyAction, createGame, evaluateNiche, getPlayerBiomass, runDawnTopDownFeeding } from './engine.ts';

test('createGame initializes 10/10/10 packs and 5-card opening hands with no Gen 1 Niches', () => {
  const state = createGame({
    p1Name: 'Aris',
    p2Name: 'Mara',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 42,
  });
  assert.equal(state.generation, 1);
  assert.equal(state.phase, 'daylight');
  assert.equal(state.activeNiches.length, 0);
  assert.equal(state.players.p1.hand.length, 5);
  assert.equal(state.players.p2.hand.length, 5);
  assert.equal(state.players.p1.drawPile.length, 5);
  assert.equal(state.players.p1.pack2.length, 10);
  assert.equal(state.players.p1.pack3.length, 10);
});

test('stateless top-down Dawn feeding ripples Plant Stress -> Prey -> Predator cleanly', () => {
  const state = createGame({
    p1Name: 'Aris',
    p2Name: 'Mara',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 101,
  });
  // Give Mara a tight 1-to-1-to-1 chain: Kelp Bed -> Krill Swarm -> Abyssal Anglerfish
  state.players.p2.board = [
    {
      uid: 'p-1', defId: 'kelp_bed', owner: 'p2', stressed: true, exerted: false,
      hardyUsedThisGen: false, bonusBiomass: 0, tempBiomass: 0, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'r-1', defId: 'krill_swarm', owner: 'p2', stressed: false, exerted: false,
      hardyUsedThisGen: false, bonusBiomass: 0, tempBiomass: 0, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'd-1', defId: 'abyssal_anglerfish', owner: 'p2', stressed: false, exerted: false,
      hardyUsedThisGen: false, bonusBiomass: 0, tempBiomass: 0, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
  ];

  // Gen N Dawn: Predator eats Healthy Prey (stays Healthy), Prey can't eat Stressed Plant (Stressed), Plant regrows (Healthy)!
  runDawnTopDownFeeding(state);
  assert.equal(state.players.p2.board[0].stressed, false, 'Kelp Bed regrew to Healthy');
  assert.equal(state.players.p2.board[1].stressed, true, 'Krill Swarm starved from Stressed Kelp');
  assert.equal(state.players.p2.board[2].stressed, false, 'Anglerfish ate before Krill starved');

  // Gen N+1 Dawn: Predator sees Stressed Prey (Stressed!), Prey eats Healthy Plant (recovers!), Plant Healthy!
  runDawnTopDownFeeding(state);
  assert.equal(state.players.p2.board[0].stressed, false, 'Kelp Bed Healthy');
  assert.equal(state.players.p2.board[1].stressed, false, 'Krill Swarm recovered on Healthy Kelp');
  assert.equal(state.players.p2.board[2].stressed, true, 'Anglerfish starved from Stressed Krill');
});

test('Forage vs Threat formula shields allied Prey and suppresses unshielded opposing Prey', () => {
  const state = createGame({
    p1Name: 'Aris',
    p2Name: 'Mara',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 7,
  });
  state.activeNiches = ['sunlit_clearing'];
  state.players.p1.board = [
    {
      uid: 'p1-camel', defId: 'dromedary_camel', owner: 'p1', stressed: false, exerted: false,
      hardyUsedThisGen: false, bonusBiomass: 0, tempBiomass: 0, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'lush_1' }, // Forage 4 + 1 = 5
    },
  ];
  state.players.p2.board = [
    {
      uid: 'p2-fish', defId: 'blind_cave_fish', owner: 'p2', stressed: false, exerted: false,
      hardyUsedThisGen: false, bonusBiomass: 0, tempBiomass: 0, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'open_meadow' }, // Forage 2
    },
    {
      uid: 'p2-angler', defId: 'abyssal_anglerfish', owner: 'p2', stressed: false, exerted: false,
      hardyUsedThisGen: false, bonusBiomass: 0, tempBiomass: 0, tempForage: 0, tempThreat: 0,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'tree_line' }, // Threat 4 + 2 = 6
    },
  ];

  const ev = evaluateNiche(state, 'sunlit_clearing', true);
  assert.equal(ev.p1.forage, 5);
  assert.equal(ev.p1.unshieldedThreat, 6);
  assert.equal(ev.p1.effectiveForage, 0);
  assert.equal(ev.p1.overwhelmed, true);
  assert.equal(ev.p2.effectiveForage, 2);
  assert.equal(ev.winner, 'p2');
});

test('full AI vs AI 1v1 simulation completes cleanly within reasonable Generations', () => {
  let state = createGame({
    p1Name: 'Dr. Solis (AI)',
    p2Name: 'Dr. Vance (AI)',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 2026,
  });
  let steps = 0;
  while (state.phase !== 'game_over' && steps < 400) {
    const actor = state.activePlayer;
    const action = chooseAiAction(state, actor);
    state = applyAction(state, action);
    steps += 1;
  }
  assert.equal(state.phase, 'game_over', `Expected match to conclude cleanly (stopped at gen ${state.generation})`);
  assert.ok(state.winner === 'p1' || state.winner === 'p2');
  const winBio = getPlayerBiomass(state, state.winner!);
  assert.ok(winBio >= state.biomassGoal, `Winner should have >= ${state.biomassGoal} Biomass, got ${winBio}`);
  assert.ok(state.lastActionEvent, 'Expected lastActionEvent to be recorded');
  assert.ok(state.lastDuskReport, 'Expected lastDuskReport to be populated at Census');
  assert.equal(state.lastDuskReport?.census.winner, state.winner);
});

test('DuskReport captures Lurker flips, Niche showdowns, and hides Lurk defId in ActionEvent', () => {
  let state = createGame({
    p1Name: 'Aris',
    p2Name: 'Mara',
    p1Biologist: 'aris',
    p2Biologist: 'mara',
    seed: 99,
  });
  state.generation = 2;
  state.activeNiches = ['sunlit_clearing', 'tidal_pool'];
  state.players.p1.board = [
    {
      uid: 'p1-plant', defId: 'desert_scrub', owner: 'p1', stressed: false, exerted: false,
      hardyUsedThisGen: false, bonusBiomass: 0, tempBiomass: 0, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p1-camel', defId: 'dromedary_camel', owner: 'p1', stressed: false, exerted: false,
      hardyUsedThisGen: false, bonusBiomass: 0, tempBiomass: 0, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
  ];
  state.players.p2.board = [
    {
      uid: 'p2-plant', defId: 'cavern_moss', owner: 'p2', stressed: false, exerted: false,
      hardyUsedThisGen: false, bonusBiomass: 0, tempBiomass: 0, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
    {
      uid: 'p2-fish', defId: 'blind_cave_fish', owner: 'p2', stressed: false, exerted: false,
      hardyUsedThisGen: false, bonusBiomass: 0, tempBiomass: 0, tempForage: 0, tempThreat: 0,
      location: { zone: 'home' },
    },
  ];

  // p1 contests sunlit_clearing
  state = applyAction(state, {
    type: 'CONTEST_NICHE',
    player: 'p1',
    creatureUid: 'p1-camel',
    nicheId: 'sunlit_clearing',
    slotId: 'lush_1',
  });
  assert.equal(state.lastActionEvent?.kind, 'contest_niche');
  assert.equal(state.lastActionEvent?.defId, 'dromedary_camel');

  // p2 lurks face-down in tidal_pool — defId MUST NOT leak!
  state = applyAction(state, {
    type: 'CONTEST_NICHE',
    player: 'p2',
    creatureUid: 'p2-fish',
    nicheId: 'tidal_pool',
    slotId: 'shallow_rim',
    useLurk: true,
  });
  assert.equal(state.lastActionEvent?.kind, 'lurk');
  assert.equal(state.lastActionEvent?.isHiddenLurk, true);
  assert.equal(state.lastActionEvent?.defId, undefined);

  // Both pass -> Dusk resolves!
  state = applyAction(state, { type: 'HARD_PASS', player: 'p1' });
  state = applyAction(state, { type: 'HARD_PASS', player: 'p2' });

  const rep = state.lastDuskReport;
  assert.ok(rep, 'DuskReport should be created');
  assert.equal(rep?.generation, 2);
  assert.equal(rep?.reveals.length, 1);
  assert.equal(rep?.reveals[0].defId, 'blind_cave_fish');
  assert.equal(rep?.reveals[0].kind, 'lurk_flip');
  assert.equal(rep?.niches.length, 2);
  const clearing = rep?.niches.find(n => n.nicheId === 'sunlit_clearing');
  const pool = rep?.niches.find(n => n.nicheId === 'tidal_pool');
  assert.equal(clearing?.winner, 'p1');
  assert.equal(pool?.winner, 'p2');
});
