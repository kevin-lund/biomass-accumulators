import { describe, expect, test } from 'bun:test';
import { assignDriftHeuristic, chooseHeuristicAction } from './ai';
import { ALL_CARD_IDS, CARDS_V2 } from './cards';
import { BIOLOGIST_BY_BIOME, BIOLOGIST_LIST } from './biologists';
import { BIOME_DECKS, validateDecks } from './decks';
import { CORE_NICHE_LIST } from './niches';
import {
  applyAction,
  canBounceTarget,
  computeNichePoolSplit,
  createSimGame,
  findHostAssignment,
  isUnitUnfed,
  parchFlora,
  resolveDusk,
  runFullGame,
  stressCreature,
} from './engine';

describe('Core Set 140-Card v1.4 Simulation Sanity Suite', () => {
  test('140 unique Core Set cards exist and all 10 Biome decks cover 140/140 cards', () => {
    expect(ALL_CARD_IDS.length).toBe(140);
    expect(BIOME_DECKS.length).toBe(10);
    const v = validateDecks();
    expect(v.errors).toEqual([]);
    expect(v.missingCards).toEqual([]);
    expect(v.ok).toBe(true);
  });

  test('Opening hand has 7 cards and at least 2 Flora', () => {
    const g = createSimGame(BIOME_DECKS[0], BIOME_DECKS[1], 42);
    expect(g.players.p1.hand.length).toBe(7);
    expect(g.players.p2.hand.length).toBe(7);
    expect(g.players.p1.hand.filter(c => CARDS_V2[c].kind === 'Flora').length).toBeGreaterThanOrEqual(2);
    expect(g.players.p2.hand.filter(c => CARDS_V2[c].kind === 'Flora').length).toBeGreaterThanOrEqual(2);
    expect(g.activeNiches.length).toBe(0); // Gen 1 = 0 Niches
  });

  test('Post-Dock Displace + Perish timing (Burying Beetle flips to Fodder AFTER incoming docks)', () => {
    const g = createSimGame(BIOME_DECKS[3], BIOME_DECKS[0], 101); // V+U vs V+A
    const p1 = g.players.p1;
    p1.hand = ['sunlit_fern', 'shadowcap_mycelium', 'burying_beetle', 'truffle_boar'];
    p1.floatingEnergy = { V: 5, Q: 0, U: 5, A: 0, F: 0, C: 0 };

    // Play 2 Flora (simulating Gen 1 + Gen 2)
    expect(applyAction(g, 'p1', { type: 'play_flora', cardId: 'sunlit_fern' })).toBe(true);
    p1.plantsPlayedThisGen = 0;
    expect(applyAction(g, 'p1', { type: 'play_flora', cardId: 'shadowcap_mycelium' })).toBe(true);

    // Dock Burying Beetle onto both Flora
    const bHosts = findHostAssignment(g, 'p1', CARDS_V2['burying_beetle'])!;
    expect(bHosts).not.toBeNull();
    expect(applyAction(g, 'p1', { type: 'play_creature', cardId: 'burying_beetle', hostUids: bHosts })).toBe(true);
    const beetle = p1.board.find(u => u.defId === 'burying_beetle')!;
    expect(beetle).toBeDefined();

    // Displace Burying Beetle with Truffle Boar
    const tHosts = findHostAssignment(g, 'p1', CARDS_V2['truffle_boar'], beetle.uid)!;
    expect(tHosts).not.toBeNull();
    expect(
      applyAction(g, 'p1', {
        type: 'play_creature',
        cardId: 'truffle_boar',
        hostUids: tHosts,
        displaceUid: beetle.uid,
      })
    ).toBe(true);

    // Burying Beetle is gone, did NOT enter Discard, flipped onto Flora row as Fodder, Truffle Boar is Healthy & Fed!
    expect(p1.board.some(u => u.defId === 'burying_beetle' && !u.isFodder)).toBe(false);
    expect(p1.discardPile.includes('burying_beetle')).toBe(false);
    expect(p1.board.some(u => u.defId === 'burying_beetle' && u.isFodder)).toBe(true);
    const boar = p1.board.find(u => u.defId === 'truffle_boar')!;
    expect(boar).toBeDefined();
    expect(isUnitUnfed(g, boar)).toBe(false);
    expect(g.telemetry.perishTriggers.p1).toBe(1);
    expect(g.telemetry.displaceTriggers.p1).toBe(1);
  });

  test('Global Non-Stacking Step-2 Ward: Taiga Wolverine (1) + Silverback Guardian (3) caps at Ward 3', () => {
    const g = createSimGame(BIOME_DECKS[2], BIOME_DECKS[1], 77); // V+F vs V+Q
    g.generation = 6;
    g.activeNiches = [
      {
        id: 'n_test',
        name: 'Test Niche',
        biomassPool: 5,
        bounty: 'none',
        forageSlotClaimer: null,
        threatSlotClaimer: null,
        forageSlotFrozen: false,
        threatSlotFrozen: false,
        sealed: false,
      },
    ];

    // P1: Woodland Elk (3F) + Taiga Wolverine (2T, Ward 1) + Silverback Guardian (1T, Ward 3) => 3T total, maxWard = 3
    // P2: Polar Bear (4T) + Red-Dust Haboob (+1T) + Martial Eagle (4T + 1T = 5T)... let's give P2 8T total (5 Breakthrough!)
    // With Ward 3 (non-stacking!), Net Breakthrough = 5 - 3 = 2 -> Elk drops 3F -> 1F (survives!)
    // Wait: let's test 7T vs 3T = 4 Breakthrough -> Ward 3 leaves 1 Net Breakthrough -> Elk drops 3F -> 2F (NOT 3F as Ward 4 would!)
    const p1 = g.players.p1;
    const p2 = g.players.p2;
    p1.board = [
      {
        uid: 'p1_elk',
        defId: 'woodland_elk',
        owner: 'p1',
        boardOwner: 'p1',
        hostUids: [],
        stressed: false,
        duskStressedSkipNextDawn: false,
        exerted: false,
        parched: false,
        frozenThisGen: false,
        acclimating: false,
        hiddenAmbush: false,
        tempForage: 0,
        tempThreat: 0,
        tempClashThreat: 0,
        tempBraced: 0,
        tempDrift: false,
        tempNomadic: false,
        tempClashStress: false,
        migratedThisGen: false,
        abilityUsedThisGen: false,
        location: { kind: 'niche', nicheId: 'n_test' },
      },
      {
        uid: 'p1_wolv',
        defId: 'taiga_wolverine',
        owner: 'p1',
        boardOwner: 'p1',
        hostUids: [],
        stressed: false,
        duskStressedSkipNextDawn: false,
        exerted: false,
        parched: false,
        frozenThisGen: false,
        acclimating: false,
        hiddenAmbush: false,
        tempForage: 0,
        tempThreat: 0,
        tempClashThreat: 0,
        tempBraced: 0,
        tempDrift: false,
        tempNomadic: false,
        tempClashStress: false,
        migratedThisGen: false,
        abilityUsedThisGen: false,
        location: { kind: 'niche', nicheId: 'n_test' },
      },
      {
        uid: 'p1_silv',
        defId: 'silverback_guardian',
        owner: 'p1',
        boardOwner: 'p1',
        hostUids: [],
        stressed: false,
        duskStressedSkipNextDawn: false,
        exerted: false,
        parched: false,
        frozenThisGen: false,
        acclimating: false,
        hiddenAmbush: false,
        tempForage: 0,
        tempThreat: 0,
        tempClashThreat: 0,
        tempBraced: 0,
        tempDrift: false,
        tempNomadic: false,
        tempClashStress: false,
        migratedThisGen: false,
        abilityUsedThisGen: false,
        location: { kind: 'niche', nicheId: 'n_test' },
      },
    ];
    // P2: Orca Matriarch (4T, Pack) + Orca Outrider (1T + 1T Pack = 2T) + Timber Wolf (2T) = 8T vs P1's 3T => 5 Breakthrough!
    // Ward 3 -> Net Breakthrough = 2 -> Elk goes 3F -> 1F (harvests 1B). If Ward had stacked to 4, Net BT = 1 -> Elk would be 2F (harvest 2B)!
    p2.board = [
      {
        uid: 'p2_om',
        defId: 'orca_matriarch',
        owner: 'p2',
        boardOwner: 'p2',
        hostUids: [],
        stressed: false,
        duskStressedSkipNextDawn: false,
        exerted: false,
        parched: false,
        frozenThisGen: false,
        acclimating: false,
        hiddenAmbush: false,
        tempForage: 0,
        tempThreat: 0,
        tempClashThreat: 0,
        tempBraced: 0,
        tempDrift: false,
        tempNomadic: false,
        tempClashStress: false,
        migratedThisGen: false,
        abilityUsedThisGen: false,
        location: { kind: 'niche', nicheId: 'n_test' },
      },
      {
        uid: 'p2_oo',
        defId: 'orca_outrider',
        owner: 'p2',
        boardOwner: 'p2',
        hostUids: [],
        stressed: false,
        duskStressedSkipNextDawn: false,
        exerted: false,
        parched: false,
        frozenThisGen: false,
        acclimating: false,
        hiddenAmbush: false,
        tempForage: 0,
        tempThreat: 0,
        tempClashThreat: 0,
        tempBraced: 0,
        tempDrift: false,
        tempNomadic: false,
        tempClashStress: false,
        migratedThisGen: false,
        abilityUsedThisGen: false,
        location: { kind: 'niche', nicheId: 'n_test' },
      },
      {
        uid: 'p2_tw',
        defId: 'timber_wolf',
        owner: 'p2',
        boardOwner: 'p2',
        hostUids: [],
        stressed: false,
        duskStressedSkipNextDawn: false,
        exerted: false,
        parched: false,
        frozenThisGen: false,
        acclimating: false,
        hiddenAmbush: false,
        tempForage: 0,
        tempThreat: 0,
        tempClashThreat: 0,
        tempBraced: 0,
        tempDrift: false,
        tempNomadic: false,
        tempClashStress: false,
        migratedThisGen: false,
        abilityUsedThisGen: false,
        location: { kind: 'niche', nicheId: 'n_test' },
      },
    ];

    resolveDusk(g, assignDriftHeuristic);
    // Non-stacking Ward 3 -> 5 - 3 = 2 Net BT -> Elk 3F - 2 = 1F -> P1 harvests exactly 1 Biomass!
    expect(g.players.p1.biomass).toBe(1);
  });

  test('Polar Vortex grants Weathered Predators +1T in Step-1 Clashes ONLY (not Step-2 Breakthrough)', () => {
    const g = createSimGame(BIOME_DECKS[5], BIOME_DECKS[0], 88);
    g.generation = 6;
    g.activeWeather = {
      defId: 'polar_vortex',
      owner: 'p1',
      activeAtDawn: false,
      lingering: false,
      lingeredTonight: false,
    };
    g.activeNiches = [
      {
        id: 'n_pv',
        name: 'Vortex Niche',
        biomassPool: 5,
        bounty: 'none',
        forageSlotClaimer: null,
        threatSlotClaimer: null,
        forageSlotFrozen: false,
        threatSlotFrozen: false,
        sealed: false,
      },
    ];
    // P1: Steppe Lammergeier (4T, Weathered -> 5T in Step-1 Clash, 4T Breakthrough!)
    // P2: Nocturne Shrike (4T, non-Weathered) + Woodland Elk (3F)
    // Clash: 5 vs 4 -> P1 wins Clash and Clash-Stresses Shrike via Polar Vortex!
    // Breakthrough: 4 - 4 = 0 (NOT 1!) -> Elk stays 3F!
    g.players.p1.board = [
      {
        uid: 'p1_lam',
        defId: 'steppe_lammergeier',
        owner: 'p1',
        boardOwner: 'p1',
        hostUids: [],
        stressed: false,
        duskStressedSkipNextDawn: false,
        exerted: false,
        parched: false,
        frozenThisGen: false,
        acclimating: false,
        hiddenAmbush: false,
        tempForage: 0,
        tempThreat: 0,
        tempClashThreat: 0,
        tempBraced: 0,
        tempDrift: false,
        tempNomadic: false,
        tempClashStress: false,
        migratedThisGen: false,
        abilityUsedThisGen: false,
        location: { kind: 'niche', nicheId: 'n_pv' },
      },
    ];
    g.players.p2.board = [
      {
        uid: 'p2_shrike',
        defId: 'nocturne_shrike',
        owner: 'p2',
        boardOwner: 'p2',
        hostUids: [],
        stressed: false,
        duskStressedSkipNextDawn: false,
        exerted: false,
        parched: false,
        frozenThisGen: false,
        acclimating: false,
        hiddenAmbush: false,
        tempForage: 0,
        tempThreat: 0,
        tempClashThreat: 0,
        tempBraced: 0,
        tempDrift: false,
        tempNomadic: false,
        tempClashStress: false,
        migratedThisGen: false,
        abilityUsedThisGen: false,
        location: { kind: 'niche', nicheId: 'n_pv' },
      },
      {
        uid: 'p2_elk',
        defId: 'woodland_elk',
        owner: 'p2',
        boardOwner: 'p2',
        hostUids: [],
        stressed: false,
        duskStressedSkipNextDawn: false,
        exerted: false,
        parched: false,
        frozenThisGen: false,
        acclimating: false,
        hiddenAmbush: false,
        tempForage: 0,
        tempThreat: 0,
        tempClashThreat: 0,
        tempBraced: 0,
        tempDrift: false,
        tempNomadic: false,
        tempClashStress: false,
        migratedThisGen: false,
        abilityUsedThisGen: false,
        location: { kind: 'niche', nicheId: 'n_pv' },
      },
    ];

    resolveDusk(g, assignDriftHeuristic);
    // Shrike was Clash-Stressed by Polar Vortex!
    expect(g.players.p2.board.find(u => u.uid === 'p2_shrike')?.stressed).toBe(true);
    // Elk took 0 Breakthrough and harvested full 3F!
    expect(g.players.p2.biomass).toBe(3);
  });

  test('Dam-Building Beaver Constructed Niche collapses immediately when Stressed', () => {
    const g = createSimGame(BIOME_DECKS[0], BIOME_DECKS[1], 55);
    g.generation = 3;
    const p1 = g.players.p1;
    p1.hand = ['sunlit_fern', 'banyan_grove', 'dam_building_beaver'];
    p1.floatingEnergy = { V: 4, Q: 0, U: 0, A: 0, F: 0, C: 0 };

    expect(applyAction(g, 'p1', { type: 'play_flora', cardId: 'banyan_grove' })).toBe(true);
    const hosts = findHostAssignment(g, 'p1', CARDS_V2['dam_building_beaver'])!;
    expect(applyAction(g, 'p1', { type: 'play_creature', cardId: 'dam_building_beaver', hostUids: hosts })).toBe(true);
    expect(g.activeNiches.some(n => n.constructedOwner === 'p1')).toBe(true);

    // Stress Beaver -> Timber Pond collapses immediately!
    const beaver = p1.board.find(u => u.defId === 'dam_building_beaver')!;
    stressCreature(g, beaver, false);
    expect(g.activeNiches.some(n => n.constructedOwner === 'p1')).toBe(false);
  });

  test('Invasive Prune sends Cordyceps Tendril to owner Discard and Stresses Host Flora', () => {
    const g = createSimGame(BIOME_DECKS[3], BIOME_DECKS[0], 66);
    g.players.p2.hand = ['sunlit_fern'];
    applyAction(g, 'p2', { type: 'play_flora', cardId: 'sunlit_fern' });
    g.players.p1.hand = ['cordyceps_tendril'];
    g.players.p1.floatingEnergy.U = 3;

    const hosts = findHostAssignment(g, 'p1', CARDS_V2['cordyceps_tendril'])!;
    expect(hosts.length).toBe(1);
    expect(applyAction(g, 'p1', { type: 'play_creature', cardId: 'cordyceps_tendril', hostUids: hosts })).toBe(true);
    const tendril = g.players.p2.board.find(u => u.defId === 'cordyceps_tendril')!;
    expect(tendril).toBeDefined();
    expect(tendril.owner).toBe('p1');

    // P2 Prunes it (1E + Stress Host)
    g.players.p2.floatingEnergy.C = 1;
    expect(applyAction(g, 'p2', { type: 'prune_invasive', parasiteUid: tendril.uid })).toBe(true);
    expect(g.players.p2.board.some(u => u.defId === 'cordyceps_tendril')).toBe(false);
    expect(g.players.p1.discardPile.includes('cordyceps_tendril')).toBe(true);
    expect(g.players.p2.board[0].stressed).toBe(true);
    expect(g.telemetry.pruneActions.p2).toBe(1);
  });

  test('computeNichePoolSplit matches Margin Sweep + Shared Grazing', () => {
    // 5B pool, 4F vs 2F -> margin 2 -> W takes 2, rem 3 -> W+1(3), L+1(1), W+1(4) => W:4, L:1
    const s = computeNichePoolSplit(5, 4, 2);
    expect(s.winner).toBe('p1');
    expect(s.harvest).toEqual({ p1: 4, p2: 1 });
    // Exact tie: 5B pool, 3F vs 3F -> 2 each, no winner
    const t = computeNichePoolSplit(5, 3, 3);
    expect(t.winner).toBeNull();
    expect(t.harvest).toEqual({ p1: 2, p2: 2 });
  });

  test('v1.5 rules: 26B goal, 1->2 Dawn Draw, Scorched Charge beats vanilla 3F Prey & triggers +1B', () => {
    const g = createSimGame(BIOME_DECKS[0], BIOME_DECKS[2], 123);
    expect(g.biomassGoal).toBe(26);

    // Gen 1 -> Gen 2 Dawn draws 1 card (DL-023 1->2 Dawn Draw)
    const p1 = g.players.p1;
    p1.hand = ['sunlit_fern', 'desert_scrub'];
    resolveDusk(g, assignDriftHeuristic);
    expect(g.generation).toBe(2);
    expect(p1.hand.length).toBe(3); // 2 + 1 Dawn draw in Epoch I!
    expect(g.activeNiches.length).toBe(1);
    expect(g.activeNiches[0].biomassPool).toBe(3); // Gen 2 = 1 Niche @ 3B

    // Gen 2: Dune Jerboa (2F) + Scorched Charge (+2F = 4F) vs Woodland Elk (3F) -> Jerboa wins Niche (+2B pool + 1B Scorched Charge!)
    const nicheId = g.activeNiches[0].id;
    p1.hand = ['scorched_charge'];
    p1.floatingEnergy = { V: 0, Q: 0, U: 0, A: 2, F: 0, C: 0 };
    p1.board = [
      {
        uid: 'p1_jerboa',
        defId: 'dune_jerboa',
        owner: 'p1',
        boardOwner: 'p1',
        hostUids: [],
        stressed: false,
        duskStressedSkipNextDawn: false,
        exerted: false,
        parched: false,
        frozenThisGen: false,
        acclimating: false,
        hiddenAmbush: false,
        tempForage: 0,
        tempThreat: 0,
        tempClashThreat: 0,
        tempBraced: 0,
        tempDrift: false,
        tempNomadic: false,
        tempClashStress: false,
        migratedThisGen: false,
        abilityUsedThisGen: false,
        location: { kind: 'niche', nicheId },
      },
    ];
    g.players.p2.board = [
      {
        uid: 'p2_elk',
        defId: 'woodland_elk',
        owner: 'p2',
        boardOwner: 'p2',
        hostUids: [],
        stressed: false,
        duskStressedSkipNextDawn: false,
        exerted: false,
        parched: false,
        frozenThisGen: false,
        acclimating: false,
        hiddenAmbush: false,
        tempForage: 0,
        tempThreat: 0,
        tempClashThreat: 0,
        tempBraced: 0,
        tempDrift: false,
        tempNomadic: false,
        tempClashStress: false,
        migratedThisGen: false,
        abilityUsedThisGen: false,
        location: { kind: 'niche', nicheId },
      },
    ];

    expect(applyAction(g, 'p1', { type: 'play_phenomenon', cardId: 'scorched_charge', targetUid: 'p1_jerboa' })).toBe(true);
    resolveDusk(g, assignDriftHeuristic);
    // 3B pool, 4F vs 3F -> margin 1 (p1:1), rem 2 -> p1+1 (2), p2+1 (1). Plus +1B Scorched Charge = 3B total for p1!
    expect(p1.biomass).toBe(3);
    expect(g.players.p2.biomass).toBe(1);
    // Gen 3 Evolution Dawn Draw: base 2 (1 guaranteed + 1 draw under DL-023 1->2 Dawn Draw); DL-020 removed Scorched Charge's free Impulse draw!
    expect(g.generation).toBe(3);
    expect(p1.epoch).toBe(2);
    expect(p1.hand.length).toBe(2);
  });

  test('v1.3 Pack III Haymakers: Blue Whale Tidal Wave, Compost Necromancy, and Overgrowth Cataclysm', () => {
    const g = createSimGame(BIOME_DECKS[1], BIOME_DECKS[3], 456);
    g.generation = 6;
    g.activeNiches = [
      {
        id: 'n_hay',
        name: 'Central Niche',
        biomassPool: 5,
        bounty: 'none',
        forageSlotClaimer: null,
        threatSlotClaimer: null,
        forageSlotFrozen: false,
        threatSlotFrozen: false,
        sealed: false,
      },
    ];
    const p1 = g.players.p1;
    const p2 = g.players.p2;

    // 1. Overgrowth Cataclysm doubles Forage + creates 4B Sunlit Glade!
    p1.hand = ['overgrowth_cataclysm'];
    p1.floatingEnergy = { V: 5, Q: 0, U: 0, A: 0, F: 0, C: 0 };
    p1.board = [
      {
        uid: 'p1_elk',
        defId: 'woodland_elk',
        owner: 'p1',
        boardOwner: 'p1',
        hostUids: [],
        stressed: false,
        duskStressedSkipNextDawn: false,
        exerted: false,
        parched: false,
        frozenThisGen: false,
        acclimating: false,
        hiddenAmbush: false,
        tempForage: 0,
        tempThreat: 0,
        tempClashThreat: 0,
        tempBraced: 0,
        tempDrift: false,
        tempNomadic: false,
        tempClashStress: false,
        migratedThisGen: false,
        abilityUsedThisGen: false,
        location: { kind: 'niche', nicheId: 'n_hay' },
      },
    ];
    expect(applyAction(g, 'p1', { type: 'play_phenomenon', cardId: 'overgrowth_cataclysm', nicheId: 'n_hay' })).toBe(true);
    expect(p1.board[0].tempDoubleForage).toBe(true);
    expect(g.activeNiches.some(n => n.temporaryGlade && n.biomassPool === 4)).toBe(true);

    // 2. Blue Whale Tidal Wave bounces up to 2 unanchored opposing Prey in 1 Niche!
    p2.hand = [];
    p2.board = [
      {
        uid: 'p2_elk1',
        defId: 'woodland_elk',
        owner: 'p2',
        boardOwner: 'p2',
        hostUids: [],
        stressed: false,
        duskStressedSkipNextDawn: false,
        exerted: false,
        parched: false,
        frozenThisGen: false,
        acclimating: false,
        hiddenAmbush: false,
        tempForage: 0,
        tempThreat: 0,
        tempClashThreat: 0,
        tempBraced: 0,
        tempDrift: false,
        tempNomadic: false,
        tempClashStress: false,
        migratedThisGen: false,
        abilityUsedThisGen: false,
        location: { kind: 'niche', nicheId: 'n_hay' },
      },
      {
        uid: 'p2_elk2',
        defId: 'canopy_finch',
        owner: 'p2',
        boardOwner: 'p2',
        hostUids: [],
        stressed: false,
        duskStressedSkipNextDawn: false,
        exerted: false,
        parched: false,
        frozenThisGen: false,
        acclimating: false,
        hiddenAmbush: false,
        tempForage: 0,
        tempThreat: 0,
        tempClashThreat: 0,
        tempBraced: 0,
        tempDrift: false,
        tempNomadic: false,
        tempClashStress: false,
        migratedThisGen: false,
        abilityUsedThisGen: false,
        location: { kind: 'niche', nicheId: 'n_hay' },
      },
    ];
    p1.hand = ['kelp_bed', 'kelp_bed', 'kelp_bed', 'blue_whale'];
    p1.floatingEnergy = { V: 0, Q: 6, U: 0, A: 0, F: 0, C: 0 };
    applyAction(g, 'p1', { type: 'play_flora', cardId: 'kelp_bed' });
    p1.plantsPlayedThisGen = 0;
    applyAction(g, 'p1', { type: 'play_flora', cardId: 'kelp_bed' });
    p1.plantsPlayedThisGen = 0;
    applyAction(g, 'p1', { type: 'play_flora', cardId: 'kelp_bed' });
    // Put a Home prey to displace
    p1.board.push({
      uid: 'p1_krill',
      defId: 'krill_swarm',
      owner: 'p1',
      boardOwner: 'p1',
      hostUids: [],
      stressed: false,
      duskStressedSkipNextDawn: false,
      exerted: false,
      parched: false,
      frozenThisGen: false,
      acclimating: false,
      hiddenAmbush: false,
      tempForage: 0,
      tempThreat: 0,
      tempClashThreat: 0,
      tempBraced: 0,
      tempDrift: false,
      tempNomadic: false,
      tempClashStress: false,
      migratedThisGen: false,
      abilityUsedThisGen: false,
      location: { kind: 'home' },
    });
    const whaleHosts = findHostAssignment(g, 'p1', CARDS_V2['blue_whale'], 'p1_krill')!;
    expect(whaleHosts).not.toBeNull();
    expect(applyAction(g, 'p1', { type: 'play_creature', cardId: 'blue_whale', hostUids: whaleHosts, displaceUid: 'p1_krill' })).toBe(true);
    // v1.3.1 DL-019: Blue Whale bounces exactly 1 unanchored opposing Prey (highest Forage: woodland_elk)!
    expect(p2.board.length).toBe(1);
    expect(p2.hand.includes('woodland_elk')).toBe(true);
    expect(p2.board.some(u => u.defId === 'canopy_finch')).toBe(true);

    // 3. Compost Necromancy reanimates a Creature from OPPONENT's Discard into open friendly sockets with Swift (acclimating === false)!
    p2.discardPile.push('forest_gaur');
    p2.hand = ['sunlit_fern', 'sunlit_fern', 'compost_necromancy'];
    p2.floatingEnergy = { V: 0, Q: 0, U: 4, A: 0, F: 0, C: 0 };
    p2.plantsPlayedThisGen = 0;
    applyAction(g, 'p2', { type: 'play_flora', cardId: 'sunlit_fern' });
    p2.plantsPlayedThisGen = 0;
    applyAction(g, 'p2', { type: 'play_flora', cardId: 'sunlit_fern' });
    expect(applyAction(g, 'p2', { type: 'play_phenomenon', cardId: 'compost_necromancy' })).toBe(true);
    expect(p2.board.some(u => u.defId === 'forest_gaur' && !u.acclimating)).toBe(true);
  });

  test('v1.3.1 DL-019 interactive levers: Sunburn Barrage ignores Flora Stress, Reaper Toll requires 2 Discard exiles', () => {
    const g = createSimGame(BIOME_DECKS[0], BIOME_DECKS[3], 789);
    const p1 = g.players.p1;
    const p2 = g.players.p2;
    p1.discardPile = [];
    p2.discardPile = [];

    // P2 has an Exerted Sunlit Fern (no Stressed Creatures). Sunburn Barrage Parches -> Stresses Fern, grants 0 Burn!
    p2.board = [
      {
        uid: 'p2_fern',
        defId: 'sunlit_fern',
        owner: 'p2',
        boardOwner: 'p2',
        hostUids: [],
        stressed: false,
        duskStressedSkipNextDawn: false,
        exerted: true,
        parched: false,
        frozenThisGen: false,
        acclimating: false,
        hiddenAmbush: false,
        tempForage: 0,
        tempThreat: 0,
        tempClashThreat: 0,
        tempBraced: 0,
        tempDrift: false,
        tempNomadic: false,
        tempClashStress: false,
        migratedThisGen: false,
        abilityUsedThisGen: false,
        location: { kind: 'home' },
      },
    ];
    p1.hand = ['sunburn_barrage', 'reapers_toll'];
    p1.floatingEnergy = { V: 0, Q: 0, U: 4, A: 4, F: 0, C: 0 };
    expect(applyAction(g, 'p1', { type: 'play_phenomenon', cardId: 'sunburn_barrage', targetUid: 'p2_fern' })).toBe(true);
    expect(p2.board[0].stressed).toBe(true);
    expect(p1.biomass).toBe(0); // Zero Burn from self-Stressed Flora!

    // Reaper's Toll with only 1 Discard card (sunburn_barrage just went to p1.discardPile): cannot execute/steal!
    p2.biomass = 5;
    p2.board.push({
      uid: 'p2_elk',
      defId: 'woodland_elk',
      owner: 'p2',
      boardOwner: 'p2',
      hostUids: [],
      stressed: true,
      duskStressedSkipNextDawn: false,
      exerted: false,
      parched: false,
      frozenThisGen: false,
      acclimating: false,
      hiddenAmbush: false,
      tempForage: 0,
      tempThreat: 0,
      tempClashThreat: 0,
      tempBraced: 0,
      tempDrift: false,
      tempNomadic: false,
      tempClashStress: false,
      migratedThisGen: false,
      abilityUsedThisGen: false,
      location: { kind: 'home' },
    });
    expect(applyAction(g, 'p1', { type: 'play_phenomenon', cardId: 'reapers_toll', targetUid: 'p2_elk' })).toBe(true);
    expect(p2.board.some(u => u.uid === 'p2_elk')).toBe(true); // Survived because shared discard had <2 cards!
    expect(p1.biomass).toBe(0);
  });

  test('v1.3.2 DL-020 precision levers: Exposed/Stressed bounce gate, Friendly Recall, and Mycorrhizal Bloom Mode 2 +1B', () => {
    const g = createSimGame(BIOME_DECKS[1], BIOME_DECKS[3], 901);
    const p1 = g.players.p1;
    const p2 = g.players.p2;
    const nicheId = 'n_dl20';
    g.activeNiches = [
      {
        id: nicheId,
        name: 'Test Niche',
        biomassPool: 4,
        bounty: 'none',
        forageSlotClaimer: null,
        threatSlotClaimer: null,
        forageSlotFrozen: false,
        threatSlotFrozen: false,
        sealed: false,
      },
    ];

    const mkUnit = (uid: string, defId: string, owner: 'p1' | 'p2', loc: { kind: 'home' } | { kind: 'niche'; nicheId: string }) => ({
      uid,
      defId,
      owner,
      boardOwner: owner,
      hostUids: [],
      stressed: false,
      duskStressedSkipNextDawn: false,
      exerted: false,
      parched: false,
      frozenThisGen: false,
      acclimating: false,
      hiddenAmbush: false,
      tempForage: 0,
      tempThreat: 0,
      tempClashThreat: 0,
      tempBraced: 0,
      tempDrift: false,
      tempNomadic: false,
      tempClashStress: false,
      migratedThisGen: false,
      abilityUsedThisGen: false,
      location: loc,
    });

    const p2Home = mkUnit('p2_home_elk', 'woodland_elk', 'p2', { kind: 'home' });
    const p2Exposed = mkUnit('p2_niche_elk', 'woodland_elk', 'p2', { kind: 'niche', nicheId });
    const p1Home = mkUnit('p1_home_elk', 'woodland_elk', 'p1', { kind: 'home' });
    p1.board = [p1Home];
    p2.board = [p2Home, p2Exposed];

    // 1. Sheltered Healthy opposing Prey at Home cannot be bounced; Exposed opposing Prey & Friendly Home Recall are legal!
    expect(canBounceTarget(g, p2Home, 'p1')).toBe(false);
    expect(canBounceTarget(g, p2Exposed, 'p1')).toBe(true);
    expect(canBounceTarget(g, p1Home, 'p1')).toBe(true);

    p1.hand = ['riptide', 'riptide', 'riptide'];
    p1.floatingEnergy = { V: 0, Q: 9, U: 0, A: 0, F: 0, C: 0 };
    // Casting Riptide on Sheltered Healthy Home opponent leaves it untouched on board!
    expect(applyAction(g, 'p1', { type: 'play_phenomenon', cardId: 'riptide', targetUid: 'p2_home_elk' })).toBe(true);
    expect(p2.board.some(u => u.uid === 'p2_home_elk')).toBe(true);
    // Casting Riptide on Exposed opposing Prey succeeds!
    expect(applyAction(g, 'p1', { type: 'play_phenomenon', cardId: 'riptide', targetUid: 'p2_niche_elk' })).toBe(true);
    expect(p2.board.some(u => u.uid === 'p2_niche_elk')).toBe(false);
    // Friendly Recall at Home still succeeds!
    expect(applyAction(g, 'p1', { type: 'play_phenomenon', cardId: 'riptide', targetUid: 'p1_home_elk' })).toBe(true);
    expect(p1.board.some(u => u.uid === 'p1_home_elk')).toBe(false);

    // 2. Mycorrhizal Bloom Mode 2 (+1B if you win that Niche with >=2 surviving Prey)
    p1.board = [
      mkUnit('p1_f1', 'canopy_finch', 'p1', { kind: 'niche', nicheId }),
      mkUnit('p1_f2', 'canopy_finch', 'p1', { kind: 'niche', nicheId }),
    ];
    p2.board = [];
    p1.hand = ['mycorrhizal_bloom'];
    p1.floatingEnergy = { V: 2, Q: 0, U: 2, A: 0, F: 0, C: 0 };
    p1.biomass = 0;
    expect(applyAction(g, 'p1', { type: 'play_phenomenon', cardId: 'mycorrhizal_bloom', nicheId, mode: 2 })).toBe(true);
    resolveDusk(g, assignDriftHeuristic);
    // Uncontested 4B pool + 1B Mycorrhizal Bloom Mode 2 bonus = 5B!
    expect(p1.biomass).toBe(5);
  });

  test('v1.4 DL-022 Phenomena mechanics: Spring Sunshower Lingering/discount/+1 Pool, Upwelling solo draw, Glacial Avalanche min-1F floor, Peat Fog Dusk draw', () => {
    const g = createSimGame(BIOME_DECKS[1], BIOME_DECKS[7], 1401); // V+Q vs Q+F
    g.generation = 4;
    const nicheId = 'n_v14';
    g.activeNiches = [
      {
        id: nicheId,
        name: 'Test V14 Niche',
        biomassPool: 3,
        bounty: 'none',
        forageSlotClaimer: null,
        threatSlotClaimer: null,
        forageSlotFrozen: false,
        threatSlotFrozen: false,
        sealed: false,
      },
    ];
    const p1 = g.players.p1;
    const p2 = g.players.p2;
    p1.board = [];
    p2.board = [];
    p1.hand = ['sunlit_fern', 'mossy_fern_glade', 'spring_sunshower', 'woodland_elk'];
    p1.floatingEnergy = { V: 2, Q: 0, U: 0, A: 0, F: 0, C: 0 };

    // Play 2 Flora so Woodland Elk has sockets
    expect(applyAction(g, 'p1', { type: 'play_flora', cardId: 'sunlit_fern' })).toBe(true);
    p1.plantsPlayedThisGen = 0;
    expect(applyAction(g, 'p1', { type: 'play_flora', cardId: 'mossy_fern_glade' })).toBe(true);

    // 1. Cast Spring Sunshower into Clear Skies -> enters Lingering (activeAtDawn: true, lingering: true) & cannot be Lingered!
    expect(applyAction(g, 'p1', { type: 'play_phenomenon', cardId: 'spring_sunshower' })).toBe(true);
    expect(g.activeWeather?.defId).toBe('spring_sunshower');
    expect(g.activeWeather?.lingering).toBe(true);
    expect(g.activeWeather?.activeAtDawn).toBe(true);

    // First Prey (Woodland Elk, 2E) costs only 1E under Spring Sunshower!
    p1.floatingEnergy = { V: 1, Q: 0, U: 0, A: 0, F: 0, C: 0 };
    for (const f of p1.board) f.exerted = true;
    const hosts = findHostAssignment(g, 'p1', CARDS_V2['woodland_elk'])!;
    expect(applyAction(g, 'p1', { type: 'play_creature', cardId: 'woodland_elk', hostUids: hosts })).toBe(true);
    expect(p1.preyPlayedThisGen).toBe(1);

    // 2. Test Glacial Avalanche -2F (min 1F floor) & Upwelling solo draw!
    const elk = p1.board.find(u => u.defId === 'woodland_elk')!;
    elk.acclimating = false;
    elk.location = { kind: 'niche', nicheId };
    p1.hand = ['upwelling'];
    p1.drawPile = ['kelp_bed', 'sunlit_fern', 'canopy_finch'];
    p1.floatingEnergy = { V: 0, Q: 2, U: 0, A: 0, F: 0, C: 0 };
    expect(applyAction(g, 'p1', { type: 'play_phenomenon', cardId: 'upwelling', mode: 1, targetUid: elk.uid })).toBe(true);
    // Solo Prey -> drew 1 card! (hand had 1 -> cast 0 -> drew 1 = 1)
    expect(p1.hand.length).toBe(1);
    expect(elk.tempForage).toBe(2);

    // Now P2 drops a 2F non-Weathered Prey and P1 casts Glacial Avalanche on P2's Niche!
    p2.board = [
      {
        uid: 'p2_canopy_finch',
        defId: 'canopy_finch',
        owner: 'p2',
        boardOwner: 'p2',
        hostUids: [],
        stressed: false,
        duskStressedSkipNextDawn: false,
        exerted: false,
        parched: false,
        frozenThisGen: false,
        acclimating: false,
        hiddenAmbush: false,
        tempForage: 0,
        tempThreat: 0,
        tempClashThreat: 0,
        tempBraced: 0,
        tempDrift: false,
        tempNomadic: false,
        tempClashStress: false,
        migratedThisGen: false,
        abilityUsedThisGen: false,
        location: { kind: 'niche', nicheId },
      },
    ];
    p1.hand.push('glacial_avalanche');
    p1.floatingEnergy = { V: 0, Q: 0, U: 0, A: 0, F: 5, C: 0 };
    expect(applyAction(g, 'p1', { type: 'play_phenomenon', cardId: 'glacial_avalanche', nicheId })).toBe(true);
    expect(p2.board[0].tempForageFloorOnePenalty).toBe(2);

    // Resolve Dusk: Spring Sunshower adds +1 to Niche Pool (3 -> 4)!
    // Elk = 5F vs Finch = max(1, 2 - 2) = 1F (NOT 0F/Stressed!). Margin = 4 -> P1 sweeps full 4B pool, P2 Finch survives healthy (not Stressed)!
    p1.biomass = 0;
    p2.biomass = 0;
    resolveDusk(g, assignDriftHeuristic);
    expect(p1.biomass).toBe(4);
    expect(p2.board[0].stressed).toBe(false);
    // Spring Sunshower faded immediately at Dawn because it entered Lingering!
    expect(g.activeWeather).toBeNull();
  });

  test('DL-023 Core Set Tiered Niche Deck: 16 Niches, Gen 2-6 schedule, Wandering Predator guardrails & Seize Initiative', () => {
    expect(CORE_NICHE_LIST.length).toBe(16);

    const g = createSimGame(BIOME_DECKS[0], BIOME_DECKS[5], 2027, {
      dawnDraw: [1, 2],
      nicheSchedule: 'tiered_deck',
    });
    expect(g.activeNiches.length).toBe(0); // Gen 1

    // Advance Gen 1 -> Gen 2 (1 early_g2 Niche, 3B pure Momentum)
    resolveDusk(g, assignDriftHeuristic);
    expect(g.generation).toBe(2);
    expect(g.activeNiches.length).toBe(1);
    expect(g.activeNiches[0].biomassPool).toBe(3);

    // Advance Gen 2 -> Gen 3 (1 early_g3 Niche, 4B)
    resolveDusk(g, assignDriftHeuristic);
    expect(g.generation).toBe(3);
    expect(g.activeNiches.length).toBe(1);
    expect(g.activeNiches[0].biomassPool).toBe(4);

    // Advance Gen 3 -> Gen 4 (1 early_g4 Niche, 5B)
    resolveDusk(g, assignDriftHeuristic);
    expect(g.generation).toBe(4);
    expect(g.activeNiches.length).toBe(1);
    expect(g.activeNiches[0].biomassPool).toBe(5);

    // Advance Gen 4 -> Gen 5 (1 mid_primary 5B + 1 mid_utility 2B)
    resolveDusk(g, assignDriftHeuristic);
    expect(g.generation).toBe(5);
    expect(g.activeNiches.length).toBe(2);
    expect(g.activeNiches[0].defId).toBe('great_stampede');
    expect(g.activeNiches[0].biomassPool).toBe(5);
    expect(g.activeNiches[1].biomassPool).toBe(2);

    // Force Carrion Ridge (2T Wandering Predator) + Wind-Scoured Ridge (Seize Initiative) win by P2 even though P1 passed first!
    g.firstPassedThisGen = 'p1';
    g.activeNiches = [
      {
        id: 'test_carrion',
        defId: 'carrion_ridge',
        name: 'Carrion Ridge',
        biomassPool: 2,
        bounty: 'wandering_pred_2t',
        forageSlotClaimer: null,
        threatSlotClaimer: null,
        forageSlotFrozen: false,
        threatSlotFrozen: false,
        sealed: false,
      },
      {
        id: 'test_wind',
        defId: 'wind_scoured_ridge',
        name: 'Wind-Scoured Ridge',
        biomassPool: 2,
        bounty: 'seize_initiative_draw_1',
        forageSlotClaimer: null,
        threatSlotClaimer: null,
        forageSlotFrozen: false,
        threatSlotFrozen: false,
        sealed: false,
      },
    ];
    const mkTestPrey = (uid: string, nicheId: string) => ({
      uid,
      defId: 'woodland_elk',
      owner: 'p2' as const,
      boardOwner: 'p2' as const,
      hostUids: [],
      stressed: false,
      duskStressedSkipNextDawn: false,
      exerted: false,
      parched: false,
      frozenThisGen: false,
      acclimating: false,
      hiddenAmbush: false,
      tempForage: 0,
      tempThreat: 0,
      tempClashThreat: 0,
      tempBraced: 0,
      tempDrift: false,
      tempNomadic: false,
      tempClashStress: false,
      migratedThisGen: false,
      abilityUsedThisGen: false,
      location: { kind: 'niche' as const, nicheId },
    });
    g.players.p2.board.push(mkTestPrey('t_elk1', 'test_carrion'), mkTestPrey('t_elk2', 'test_wind'));

    resolveDusk(g, assignDriftHeuristic);
    // Gen 6: P2 seized Initiative despite P1 passing first!
    expect(g.generation).toBe(6);
    expect(g.initiative).toBe('p2');
    expect(g.activeNiches[0].defId).toBe('sunken_reef');
    expect(g.activeNiches[0].biomassPool).toBe(6);

    // P2 spawned a Ready 2T Wandering Predator token with 0 Sockets (always fed!)
    const wp = g.players.p2.board.find(u => u.isWanderingToken);
    expect(wp).toBeDefined();
    expect(wp!.defId).toBe('wandering_predator_2t');
    expect(wp!.acclimating).toBe(false);
    expect(isUnitUnfed(g, wp!)).toBe(false);

    // Guardrails: CANNOT be Displaced or Sacrificed!
    g.players.p2.hand.push('martial_eagle', 'whale_fall');
    g.players.p2.floatingEnergy = { V: 5, Q: 5, U: 5, A: 5, F: 5, C: 5 };
    expect(applyAction(g, 'p2', { type: 'play_creature', cardId: 'martial_eagle', displaceUid: wp!.uid })).toBe(false);
    expect(applyAction(g, 'p2', { type: 'play_phenomenon', cardId: 'whale_fall', targetUid: wp!.uid })).toBe(false);

    // Vanishes cleanly at next Census (Gen 7 Dawn) without entering Discard or firing Perish!
    const discBefore = g.players.p2.discardPile.length;
    const perishBefore = g.telemetry.perishTriggers.p2;
    resolveDusk(g, assignDriftHeuristic);
    expect(g.generation).toBe(7);
    expect(g.players.p2.board.some(u => u.isWanderingToken)).toBe(false);
    expect(g.players.p2.discardPile.includes('wandering_predator_2t')).toBe(false);
    expect(g.players.p2.discardPile.length).toBe(discBefore);
    expect(g.telemetry.perishTriggers.p2).toBe(perishBefore);
  });

  test('DL-024 Rush separation, Swift entry burst, Hopper Ambush self-Stress, Gen 2 Phenomena & Momentum Boon', () => {
    expect(CARDS_V2['krill_swarm'].forage).toBe(1);
    expect(CARDS_V2['burying_beetle'].forage).toBe(2);
    expect(CARDS_V2['tundra_caribou'].forage).toBe(2);
    expect(CARDS_V2['death_cap_hopper'].cost).toBe(2);
    expect(CARDS_V2['death_cap_hopper'].forage).toBe(2);

    const g = createSimGame(BIOME_DECKS[0], BIOME_DECKS[5], 2028, {
      dawnDraw: [1, 2],
      nicheSchedule: 'tiered_deck',
    });
    // Advance to Gen 2 with Sunlit Clearing (3B + momentum_boon_g3)
    resolveDusk(g, assignDriftHeuristic);
    g.activeNiches = [
      {
        id: 'n_g2_test',
        defId: 'sunlit_clearing',
        name: 'Sunlit Clearing',
        biomassPool: 3,
        bounty: 'momentum_boon_g3',
        forageSlotClaimer: null,
        threatSlotClaimer: null,
        forageSlotFrozen: false,
        threatSlotFrozen: false,
        sealed: false,
      },
    ];
    // Give P1 2 A Flora + Pronghorn Runner, and P2 2 U Flora + Death-Cap Hopper + Still of Winter + Sunbreak Surge
    const mkFlora = (uid: string, defId: string, owner: 'p1' | 'p2') => ({
      uid,
      defId,
      owner,
      boardOwner: owner,
      hostUids: [],
      stressed: false,
      duskStressedSkipNextDawn: false,
      exerted: false,
      parched: false,
      frozenThisGen: false,
      acclimating: false,
      hiddenAmbush: false,
      tempForage: 0,
      tempThreat: 0,
      tempClashThreat: 0,
      tempBraced: 0,
      tempDrift: false,
      tempNomadic: false,
      tempClashStress: false,
      migratedThisGen: false,
      abilityUsedThisGen: false,
      location: { kind: 'home' as const },
    });
    g.players.p1.board = [mkFlora('f1', 'sun_cracked_scrub', 'p1'), mkFlora('f2', 'sun_cracked_scrub', 'p1')];
    g.players.p2.board = [mkFlora('f3', 'shadowcap_mycelium', 'p2'), mkFlora('f4', 'shadowcap_mycelium', 'p2')];
    g.players.p1.hand.push('pronghorn_runner');
    g.players.p2.hand.push('death_cap_hopper', 'still_of_winter', 'sunbreak_surge');
    g.players.p1.floatingEnergy = { V: 0, Q: 0, U: 0, A: 2, F: 0, C: 0 };
    g.players.p2.floatingEnergy = { V: 2, Q: 0, U: 2, A: 0, F: 2, C: 0 };

    // P1 plays Pronghorn Runner (Swift -> +1F entry burst = 3F total!) and commits to Gen 2 Niche (claims +1F Named Slot -> 4F!)
    expect(applyAction(g, 'p1', { type: 'play_creature', cardId: 'pronghorn_runner', hostUids: ['f1', 'f2'] })).toBe(true);
    const prong = g.players.p1.board.find(u => u.defId === 'pronghorn_runner')!;
    expect(prong.tempForage).toBe(1);
    expect(applyAction(g, 'p1', { type: 'commit_unit', unitUid: prong.uid, target: 'n_g2_test' })).toBe(true);

    // P2 Ambushes Death-Cap Hopper (2E, 2F) + casts Still of Winter Mode 2 (-1B pool: 3B -> 2B) + Sunbreak Surge Mode 3 (-2F min 0F zero Stress on Pronghorn: 4F -> 2F!)
    expect(
      applyAction(g, 'p2', { type: 'play_creature', cardId: 'death_cap_hopper', hostUids: ['f3', 'f4'], ambushNicheId: 'n_g2_test' })
    ).toBe(true);
    const hopper = g.players.p2.board.find(u => u.defId === 'death_cap_hopper')!;
    expect(hopper.enteredViaAmbushThisGen).toBe(true);
    expect(applyAction(g, 'p2', { type: 'play_phenomenon', cardId: 'still_of_winter', mode: 2, nicheId: 'n_g2_test' })).toBe(true);
    expect(g.activeNiches[0].poolReductionThisGen).toBe(1);
    expect(applyAction(g, 'p2', { type: 'play_phenomenon', cardId: 'sunbreak_surge', mode: 3, targetUid: prong.uid })).toBe(true);

    // Resolve Dusk: Pool is 2B (3-1). Pronghorn = 2+1(Swift)+1(Slot)-2(Tangle) = 2F vs Hopper = 2F -> Tie! Each gets 1B, Pronghorn is NOT Stressed, and Hopper self-Stresses at Dusk (stays Stressed on Gen 3 Dawn)!
    resolveDusk(g, assignDriftHeuristic);
    expect(g.players.p1.biomass).toBe(1);
    expect(g.players.p2.biomass).toBe(1);
    expect(prong.stressed).toBe(false);
    expect(hopper.stressed).toBe(true); // Dusk-Stressed -> still Stressed on Gen 3 Dawn!
  });

  test('10 full smoke games across all 10 Biomes complete cleanly without errors', () => {
    for (let i = 0; i < 10; i++) {
      const a = BIOME_DECKS[i];
      const b = BIOME_DECKS[(i + 3) % 10];
      const finalState = runFullGame(a, b, 1000 + i * 17, chooseHeuristicAction, assignDriftHeuristic);
      expect(finalState.winner).not.toBeNull();
      expect(finalState.generation).toBeGreaterThanOrEqual(4);
      expect(finalState.generation).toBeLessThanOrEqual(16);
    }
  });

  test('v1.5 Biologists: 10 unique Biologists, Guaranteed Evolution Draw, Henrik Unshackled cap, Katya 0E execute & 10-Biome Biologist smoke', () => {
    expect(BIOLOGIST_LIST.length).toBe(10);
    for (const d of BIOME_DECKS) {
      const b = BIOLOGIST_BY_BIOME[d.id];
      expect(b).toBeDefined();
      expect(CARDS_V2[b.signatureCardId]).toBeDefined();
    }

    // 1. Guaranteed Evolution Draw: V+A Aris (Pack II Sig on Gen 3 Dawn) vs V+F Henrik (Pack III Sig on Gen 6 Dawn)
    const vaDeck = BIOME_DECKS.find(d => d.id === 'VA_SAVANNA')!;
    const vfDeck = BIOME_DECKS.find(d => d.id === 'VF_BOREAL_TAIGA')!;
    const g = createSimGame(vaDeck, vfDeck, 777, { enableBiologists: true, enableSignatureCards: true });
    expect(g.players.p1.biologistId).toBe('aris_solis');
    expect(g.players.p2.biologistId).toBe('henrik_solberg');

    // Advance Gen 1 -> Gen 2 -> Gen 3 Dawn
    resolveDusk(g, assignDriftHeuristic);
    resolveDusk(g, assignDriftHeuristic);
    expect(g.generation).toBe(3);
    expect(g.players.p1.hand).toContain('ash_stride_secretarybird');
    expect(g.telemetry.signatureCardDrawnGen.p1).toBe(3);
    expect(g.players.p2.hand).not.toContain('timberline_grizzly'); // Pack III arrives on Gen 6!

    // 2. Henrik Deep Dormancy cap: cannot commit 2nd Prey to same Niche before Vernal Break, CAN after Vernal Break!
    g.players.p2.board = [
      { uid: 'hf1', defId: 'sunlit_fern', owner: 'p2', boardOwner: 'p2', hostUids: [], stressed: false, duskStressedSkipNextDawn: false, exerted: false, parched: false, frozenThisGen: false, acclimating: false, hiddenAmbush: false, tempForage: 0, tempThreat: 0, tempClashThreat: 0, tempBraced: 0, tempDrift: false, tempNomadic: false, tempClashStress: false, migratedThisGen: false, abilityUsedThisGen: false, location: { kind: 'home' } },
      { uid: 'hf2', defId: 'boreal_spruce', owner: 'p2', boardOwner: 'p2', hostUids: [], stressed: false, duskStressedSkipNextDawn: false, exerted: false, parched: false, frozenThisGen: false, acclimating: false, hiddenAmbush: false, tempForage: 0, tempThreat: 0, tempClashThreat: 0, tempBraced: 0, tempDrift: false, tempNomadic: false, tempClashStress: false, migratedThisGen: false, abilityUsedThisGen: false, location: { kind: 'home' } },
      { uid: 'hf3', defId: 'taiga_larch', owner: 'p2', boardOwner: 'p2', hostUids: [], stressed: false, duskStressedSkipNextDawn: false, exerted: false, parched: false, frozenThisGen: false, acclimating: false, hiddenAmbush: false, tempForage: 0, tempThreat: 0, tempClashThreat: 0, tempBraced: 0, tempDrift: false, tempNomadic: false, tempClashStress: false, migratedThisGen: false, abilityUsedThisGen: false, location: { kind: 'home' } },
      { uid: 'hf4', defId: 'permafrost_lichen', owner: 'p2', boardOwner: 'p2', hostUids: [], stressed: false, duskStressedSkipNextDawn: false, exerted: false, parched: false, frozenThisGen: false, acclimating: false, hiddenAmbush: false, tempForage: 0, tempThreat: 0, tempClashThreat: 0, tempBraced: 0, tempDrift: false, tempNomadic: false, tempClashStress: false, migratedThisGen: false, abilityUsedThisGen: false, location: { kind: 'home' } },
      { uid: 'hp1', defId: 'woodland_elk', owner: 'p2', boardOwner: 'p2', hostUids: ['hf1', 'hf2'], stressed: false, duskStressedSkipNextDawn: false, exerted: false, parched: false, frozenThisGen: false, acclimating: false, hiddenAmbush: false, tempForage: 0, tempThreat: 0, tempClashThreat: 0, tempBraced: 0, tempDrift: false, tempNomadic: false, tempClashStress: false, migratedThisGen: false, abilityUsedThisGen: false, location: { kind: 'home' } },
      { uid: 'hp2', defId: 'dall_ram', owner: 'p2', boardOwner: 'p2', hostUids: ['hf3', 'hf4'], stressed: false, duskStressedSkipNextDawn: false, exerted: false, parched: false, frozenThisGen: false, acclimating: false, hiddenAmbush: false, tempForage: 0, tempThreat: 0, tempClashThreat: 0, tempBraced: 0, tempDrift: false, tempNomadic: false, tempClashStress: false, migratedThisGen: false, abilityUsedThisGen: false, location: { kind: 'home' } },
    ];
    const nid = g.activeNiches[0].id;
    expect(applyAction(g, 'p2', { type: 'commit_unit', unitUid: 'hp1', target: nid })).toBe(true);
    expect(applyAction(g, 'p2', { type: 'commit_unit', unitUid: 'hp2', target: nid })).toBe(false); // Blocked by Deep Dormancy!
    expect(applyAction(g, 'p2', { type: 'activate_biologist' })).toBe(true); // Vernal Break (2E [1V+1F], >=4 Healthy Flora)!
    expect(g.players.p2.biologistUnlocked).toBe(true);
    expect(applyAction(g, 'p2', { type: 'commit_unit', unitUid: 'hp2', target: nid })).toBe(true); // Unlocked!

    // 3. DL-026 Katya Voronova 0E Breach the Ice Vault: board-visible prereq (Epoch II+, opp Stressed, Weather or Initiative — zero graveyard count!)
    const fuDeck = BIOME_DECKS.find(d => d.id === 'FU_PERMAFROST_CAVERN')!;
    const g2 = createSimGame(fuDeck, vaDeck, 888, { enableBiologists: true, enableSignatureCards: true });
    g2.players.p1.epoch = 2;
    g2.initiative = 'p1';
    const handBefore = g2.players.p1.hand.length;
    g2.players.p2.board = [
      { uid: 'opp_st', defId: 'woodland_elk', owner: 'p2', boardOwner: 'p2', hostUids: [], stressed: true, duskStressedSkipNextDawn: false, exerted: false, parched: false, frozenThisGen: false, acclimating: false, hiddenAmbush: false, tempForage: 0, tempThreat: 0, tempClashThreat: 0, tempBraced: 0, tempDrift: false, tempNomadic: false, tempClashStress: false, migratedThisGen: false, abilityUsedThisGen: false, location: { kind: 'home' } },
    ];
    expect(applyAction(g2, 'p1', { type: 'activate_biologist', targetUid: 'opp_st' })).toBe(true);
    expect(g2.players.p2.board.length).toBe(0); // Killed by Double-Stress!
    expect(g2.players.p1.hand.length).toBe(handBefore + 1); // Draws 1 card!
    expect(g2.players.p1.biologistSingleUseSpent).toBe(true);

    // 4. 10 full Biologist-enabled smoke games across all 10 Biomes complete cleanly!
    for (let i = 0; i < 10; i++) {
      const a = BIOME_DECKS[i];
      const b = BIOME_DECKS[(i + 3) % 10];
      const fs = runFullGame(a, b, 2000 + i * 29, chooseHeuristicAction, assignDriftHeuristic, {
        enableBiologists: true,
        enableSignatureCards: true,
      });
      expect(fs.winner).not.toBeNull();
      expect(fs.generation).toBeGreaterThanOrEqual(4);
      expect(fs.generation).toBeLessThanOrEqual(16);
    }
  });
});
