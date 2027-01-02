import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseAiAction } from './ai';
import { BIOLOGIST_IDS, BIOLOGISTS, CARDS, getCoreNicheIdsByTier, NICHES, STARTER_DECKS } from './cards';
import {
  applyAction,
  canPlayCard,
  checkBiologistSingleUse,
  createGame,
  DEFAULT_BIOMASS_GOAL,
  evaluateNiche,
  getHandRefillTarget,
  getPlayerBiomass,
  isOrganismActive,
  isOrganismDormant,
} from './engine';
import { TUTORIAL_CHAPTERS, TUTORIAL_STEPS } from './tutorialScript';
import type { BiologistId, GameState } from './types';

function passFullGen(state: GameState): GameState {
  let s = state;
  let guard = 0;
  const startGen = s.generation;
  while (s.generation === startGen && s.phase !== 'game_over' && guard < 20) {
    if (s.phase === 'dusk_drift') {
      s = applyAction(s, { type: 'ASSIGN_DRIFT', player: s.activePlayer, assignments: {} });
    } else {
      const p = s.players[s.activePlayer];
      if (p.pendingEvolutionRummage) {
        s = applyAction(s, { type: 'EVOLUTION_RUMMAGE', player: s.activePlayer, discardHandIndex: null });
      } else {
        s = applyAction(s, { type: 'HARD_PASS', player: s.activePlayer });
      }
    }
    guard += 1;
  }
  return s;
}

test('all 10 DL-026 Biologists have valid 36-card decks (12/12/12) and Signature Cards', () => {
  assert.equal(BIOLOGIST_IDS.length, 10);
  for (const bid of BIOLOGIST_IDS) {
    const bio = BIOLOGISTS[bid];
    assert.ok(bio, `missing biologist ${bid}`);
    assert.ok(CARDS[bio.signatureCardId], `missing signature card ${bio.signatureCardId}`);
    assert.ok(bio.signaturePack === 2 || bio.signaturePack === 3);
    const deck = STARTER_DECKS[bid];
    assert.equal(deck.pack1.length, 12);
    assert.equal(deck.pack2.length, 12);
    assert.equal(deck.pack3.length, 12);
    for (const cid of [...deck.pack1, ...deck.pack2, ...deck.pack3]) {
      assert.ok(CARDS[cid], `missing card ${cid} in ${bid} deck`);
    }
  }
});

test('DL-023 Tiered Utility Niche Deck has all 16 core Niches + Timber Pond', () => {
  assert.equal(Object.keys(NICHES).length, 17);
  assert.equal(getCoreNicheIdsByTier('early_g2').length, 2);
  assert.equal(getCoreNicheIdsByTier('early_g3').length, 2);
  assert.equal(getCoreNicheIdsByTier('early_g4').length, 3);
  assert.equal(getCoreNicheIdsByTier('mid_utility').length, 3);
  assert.equal(getCoreNicheIdsByTier('climax_utility').length, 4);
  assert.ok(NICHES.great_stampede);
  assert.ok(NICHES.sunken_reef);
  assert.ok(NICHES.timber_pond);
});

test('creates game with 26B goal, 7-card opening hands, 1->2 Dawn Draw, Guaranteed Signatures & DL-023 Niche ramp', () => {
  const pack2BioId = BIOLOGIST_IDS.find(id => BIOLOGISTS[id].signaturePack === 2)!;
  const pack3BioId = BIOLOGIST_IDS.find(id => BIOLOGISTS[id].signaturePack === 3)!;

  let s = createGame({
    p1Name: BIOLOGISTS[pack2BioId].name,
    p2Name: BIOLOGISTS[pack3BioId].name,
    p1Biologist: pack2BioId,
    p2Biologist: pack3BioId,
    seed: 101,
  });
  assert.equal(DEFAULT_BIOMASS_GOAL, 26);
  assert.equal(s.biomassGoal, 26);
  assert.equal(s.players.p1.hand.length, 7);
  assert.equal(s.players.p2.hand.length, 7);
  assert.equal(getHandRefillTarget(1), 1);
  assert.equal(getHandRefillTarget(2), 2);
  assert.equal(getHandRefillTarget(3), 2);
  assert.equal(s.activeNiches.length, 0);

  // Gen 2: 1 early_g2 Niche
  s = passFullGen(s);
  assert.equal(s.generation, 2);
  assert.equal(s.activeNiches.length, 1);
  assert.equal(NICHES[s.activeNiches[0]].nicheTier, 'early_g2');

  // Gen 3: Epoch II Evolution + Guaranteed Pack II Signature Card for p1
  s.players.p1.hand = s.players.p1.hand.slice(0, 4);
  s = passFullGen(s);
  assert.equal(s.generation, 3);
  assert.equal(s.players.p1.epoch, 2);
  assert.ok(s.players.p1.hand.includes(BIOLOGISTS[pack2BioId].signatureCardId));
  assert.equal(s.players.p1.signatureDelivered, true);
  assert.ok(!s.players.p2.signatureDelivered);
  assert.equal(s.activeNiches.length, 1);
  assert.equal(NICHES[s.activeNiches[0]].nicheTier, 'early_g3');

  // Gen 4: 1 early_g4 Niche
  s = passFullGen(s);
  assert.equal(s.generation, 4);
  assert.equal(s.activeNiches.length, 1);
  assert.equal(NICHES[s.activeNiches[0]].nicheTier, 'early_g4');

  // Gen 5: Great Stampede + 1 mid_utility Niche
  s = passFullGen(s);
  assert.equal(s.generation, 5);
  assert.equal(s.activeNiches.length, 2);
  assert.equal(s.activeNiches[0], 'great_stampede');
  assert.equal(NICHES[s.activeNiches[1]].nicheTier, 'mid_utility');

  // Gen 6: Epoch III Evolution + Sunken Reef + 1 climax_utility + Pack III Signature for p2!
  s.players.p2.hand = s.players.p2.hand.slice(0, 4);
  s = passFullGen(s);
  assert.equal(s.generation, 6);
  assert.equal(s.players.p2.epoch, 3);
  assert.ok(s.players.p2.hand.includes(BIOLOGISTS[pack3BioId].signatureCardId));
  assert.equal(s.players.p2.signatureDelivered, true);
  assert.equal(s.activeNiches.length, 2);
  assert.equal(s.activeNiches[0], 'sunken_reef');
  assert.equal(NICHES[s.activeNiches[1]].nicheTier, 'climax_utility');
});

test('Swift Prey receives +1F entry burst on the Generation it enters play', () => {
  let s = createGame({
    p1Name: 'Aris',
    p2Name: 'Henrik',
    p1Biologist: 'aris_solis',
    p2Biologist: 'henrik_solberg',
    seed: 202,
  });
  s = passFullGen(s); // Gen 2
  const nid = s.activeNiches[0];
  const openSlot = NICHES[nid].slots.find(sl => sl.max > 1)!;

  s.players.p1.board = [
    { uid: 'f1', defId: 'sun_cracked_scrub', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'f2', defId: 'sun_cracked_scrub', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];
  s.players.p1.hand = ['pronghorn_runner'];
  s.activePlayer = 'p1';

  s = applyAction(s, { type: 'PLAY_CREATURE', player: 'p1', handIndex: 0 });
  const runner = s.players.p1.board.find(u => u.defId === 'pronghorn_runner')!;
  assert.ok(runner);
  assert.equal(runner.acclimating, false);
  assert.equal(runner.enteredGen, 2);

  s = applyAction(s, { type: 'HARD_PASS', player: 'p2' });
  s = applyAction(s, { type: 'CONTEST_NICHE', player: 'p1', creatureUid: runner.uid, nicheId: nid, slotId: openSlot.id });

  const ev = evaluateNiche(s, nid, false);
  assert.equal(ev.p1.forage, (CARDS.pronghorn_runner.forage ?? 0) + 1);
});

test('Saprophyte stays Active when anchored on Stressed Flora', () => {
  const s = createGame({
    p1Name: 'Bramble',
    p2Name: 'Aris',
    p1Biologist: 'prof_bramble',
    p2Biologist: 'aris_solis',
    seed: 303,
  });
  s.players.p1.board = [
    { uid: 'u1', defId: 'shadowcap_mycelium', owner: 'p1', hostUids: [], stressed: true, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'u2', defId: 'shadowcap_mycelium', owner: 'p1', hostUids: [], stressed: true, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];
  s.players.p1.bonusMana.U = 2;
  s.players.p1.hand = ['marrow_millipede'];
  s.activePlayer = 'p1';

  assert.equal(canPlayCard(s, 'p1', 0).ok, true);
  const next = applyAction(s, { type: 'PLAY_CREATURE', player: 'p1', handIndex: 0 });
  const milli = next.players.p1.board.find(u => u.defId === 'marrow_millipede')!;
  assert.ok(milli);
  assert.equal(isOrganismDormant(next, milli), false);
  assert.equal(isOrganismActive(next, milli), true);
});

test('Perish triggers on Displace (Burying Beetle -> Fodder) and Prof. Bramble Base Passive triggers', () => {
  const s = createGame({
    p1Name: 'Bramble',
    p2Name: 'Linnea',
    p1Biologist: 'prof_bramble',
    p2Biologist: 'linnea_frost',
    seed: 404,
  });
  s.players.p1.board = [
    { uid: 'f1', defId: 'sunlit_fern', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'f2', defId: 'shadowcap_mycelium', owner: 'p1', hostUids: [], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
    { uid: 'p_old', defId: 'burying_beetle', owner: 'p1', hostUids: ['f1', 'f2'], stressed: false, exerted: false, hardyUsedThisGen: false, tempForage: 0, tempThreat: 0, location: { zone: 'home' } },
  ];
  s.players.p1.bonusMana.V = 2;
  s.players.p1.bonusMana.U = 2;
  s.players.p1.hand = ['truffle_boar'];
  s.activePlayer = 'p1';

  const next = applyAction(s, {
    type: 'PLAY_CREATURE',
    player: 'p1',
    handIndex: 0,
    displaceUid: 'p_old',
  });
  assert.ok(next.players.p1.board.some(u => u.defId === 'truffle_boar'));
  assert.ok(!next.players.p1.board.some(u => u.uid === 'p_old'));
  assert.ok(next.players.p1.board.some(u => u.defId === 'fodder_patch' && u.pitchKind === 'fodder'));
  assert.equal(next.players.p1.biologistBaseUsedThisGen, true);
});

test('DL-026 Biologist Single-Use Activated Ability fires once per match and unlocks cleanly', () => {
  const s = createGame({
    p1Name: 'Layla',
    p2Name: 'Henrik',
    p1Biologist: 'layla_kouri',
    p2Biologist: 'henrik_solberg',
    seed: 505,
  });
  // Layla's Single-Use (Eclipse Unbound): 1E (1A or 1U), prereq revealed >=1 Ambush Creature this match
  s.players.p1.ambushRevealedThisMatch = 1;
  s.players.p1.bonusMana.A = 1;
  s.activePlayer = 'p1';

  assert.equal(checkBiologistSingleUse(s, 'p1').ok, true);
  const next = applyAction(s, { type: 'BIOLOGIST_ACTION', player: 'p1' });
  assert.equal(next.players.p1.biologistSingleUseSpent, true);
  assert.equal(next.players.p1.biologistUnlocked, true);
  assert.equal(checkBiologistSingleUse(next, 'p1').ok, false);
});

const AI_PAIRINGS: Array<[BiologistId, BiologistId, number]> = [
  ['aris_solis', 'mara_vance', 1001],
  ['prof_bramble', 'tariq_al_rifai', 1002],
  ['katya_voronova', 'nadiya_okafor', 1003],
  ['linnea_frost', 'layla_kouri', 1004],
  ['anara_baatar', 'henrik_solberg', 1005],
];

for (const [b1, b2, seed] of AI_PAIRINGS) {
  test(`AI match smoke: ${b1} vs ${b2} runs cleanly without errors`, () => {
    let s = createGame({
      p1Name: BIOLOGISTS[b1].name,
      p2Name: BIOLOGISTS[b2].name,
      p1Biologist: b1,
      p2Biologist: b2,
      seed,
    });

    let steps = 0;
    while (s.phase !== 'game_over' && steps < 450 && s.generation <= 16) {
      const act = chooseAiAction(s, s.activePlayer);
      s = applyAction(s, act);
      steps += 1;
    }

    assert.ok(s.generation >= 4, `expected >= 4 gens, got ${s.generation}`);
    assert.ok(getPlayerBiomass(s, 'p1') + getPlayerBiomass(s, 'p2') > 0);
  });
}

test('Interactive Field Tutorial: all 6 chapters and 4 interactive/demo moves execute cleanly on real engine', () => {
  assert.equal(TUTORIAL_CHAPTERS.length, 6);
  assert.ok(TUTORIAL_STEPS.length >= 10);

  for (const step of TUTORIAL_STEPS) {
    assert.ok(step.buildState, `step ${step.id} missing buildState`);
    const s = step.buildState!();
    assert.equal(s.activePlayer, 'p1', `step ${step.id} should be p1 active`);

    if (step.autoDemoAction) {
      const demo = step.autoDemoAction(s);
      assert.ok(demo, `step ${step.id} autoDemoAction returned null`);
      if (step.matchesAction) {
        assert.equal(step.matchesAction(demo!, s), true, `step ${step.id} demo failed matchesAction`);
      }
      let next = applyAction(s, demo!);
      if (step.afterAction) next = step.afterAction(next);

      if (step.id === 'ch1_play_flora') {
        const runner = next.players.p1.board.find(u => u.defId === 'pronghorn_runner');
        assert.ok(runner, 'Ch1 auto-dock should put Pronghorn Runner on board');
        assert.equal(runner!.hostUids.length, 2, 'Pronghorn Runner should tether to 2 Flora');
      } else if (step.id === 'ch2_parch_flora') {
        const kelp = next.players.p2.board.find(u => u.uid === 'tut_p2_kelp');
        const manta = next.players.p2.board.find(u => u.uid === 'tut_p2_manta');
        assert.equal(kelp?.stressed, true, 'Ch2 Sunburn Barrage should Stress Exerted Kelp Bed');
        assert.equal(isOrganismDormant(next, manta!), true, 'Ch2 Reef Manta should become Dormant');
        assert.equal(next.players.p1.biomass, s.players.p1.biomass + 1, 'Ch2 Sunburn Barrage should award +1B');
      } else if (step.id === 'ch3_commit_niche') {
        const ev = evaluateNiche(next, 'sunlit_clearing', false);
        assert.equal(ev.winner, 'p1', 'Ch3 Pronghorn Runner in Lush Patch should flip Sunlit Clearing to p1');
        assert.equal(ev.p1.forage, 4);
      } else if (step.id === 'ch3_dusk_math') {
        assert.ok(next.lastDuskReport, 'Ch3 Resolve Dusk should generate lastDuskReport');
        assert.ok(next.players.p1.biomass > s.players.p1.biomass, 'Ch3 Dusk should award p1 Biomass');
      } else if (step.id === 'ch5_biologist_epochs') {
        assert.equal(next.players.p1.biologistSingleUseSpent, true);
        assert.equal(next.activeWeather.length, 0, 'Ch5 Controlled Burn should Evaporate Peat Fog');
        const buffed = next.players.p1.board.some(u => u.tempForage >= 2);
        assert.equal(buffed, true, 'Ch5 Controlled Burn + Ash-Fed Momentum should grant +2F to a friendly Prey');
        const prong = next.players.p1.board.find(u => u.uid === 'tut_p1_prong')!;
        const elk = next.players.p1.board.find(u => u.uid === 'tut_p1_elk')!;
        assert.equal(isOrganismDormant(next, prong), false, 'Ch5 Pronghorn Runner should stay fed');
        assert.equal(isOrganismDormant(next, elk), false, 'Ch5 Woodland Elk should stay fed');
      }
    }
  }
});
