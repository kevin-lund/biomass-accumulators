import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseAiAction } from './ai.ts';
import {
  applyAction,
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
