import { applyAction, createGame } from './engine';
import type { BoardOrganism, GameAction, GameState, PlayerId } from './types';

export type TutorialCardAnchor =
  | 'top-right'
  | 'bottom-right'
  | 'top-center'
  | 'bottom-left'
  | 'center-right';

export interface TutorialLegendChip {
  icon: string;
  label: string;
  tone?: 'gold' | 'emerald' | 'crimson' | 'cyan';
}

export interface TutorialStep {
  id: string;
  chapter: 1 | 2 | 3 | 4 | 5 | 6;
  chapterTitle: string;
  title: string;
  /** Optional "VS. CLASSIC TCGS" callout highlighting how Biomass Accumulators differs from Magic/Hearthstone */
  contrastTag?: string;
  body: string;
  bullets?: string[];
  chips?: TutorialLegendChip[];
  /** CSS selector(s) to spotlight on the live ArenaView */
  spotlightSelector?: string;
  /** Preferred placement of the compact coach card so it stays out of the spotlight's way */
  cardAnchor: TutorialCardAnchor;
  /** If true, waiting for the player to perform a specific real tabletop action (with a "Show Me →" escape hatch) */
  interactivePrompt?: string;
  /** Validates whether a dispatched GameAction satisfies this interactive step */
  matchesAction?: (action: GameAction, state: GameState) => boolean;
  /** Gentle coach hint if the player clicks a different action during an interactive step */
  wrongActionHint?: string;
  /** Runs when the player clicks "Show Me →" (or auto-advances a step) */
  autoDemoAction?: (state: GameState) => GameAction | null;
  /** Optional post-action transformation (e.g., auto-docking a follow-up creature so the player doesn't grind routine clicks) */
  afterAction?: (nextState: GameState) => GameState;
  /** If true, clicking the primary CTA executes `autoDemoAction` to resolve Dusk Theatre cleanly */
  primaryActionLabel?: string;
  /** Builds the deterministic, engine-valid snapshot state when entering/jumping to this step */
  buildState?: () => GameState;
}

export const TUTORIAL_CHAPTERS: Array<{ chapter: 1 | 2 | 3 | 4 | 5 | 6; shortLabel: string; stepIndex: number }> = [
  { chapter: 1, shortLabel: 'Food Chain', stepIndex: 0 },
  { chapter: 2, shortLabel: 'Stress & Dormancy', stepIndex: 3 },
  { chapter: 3, shortLabel: 'Niches & Dusk', stepIndex: 5 },
  { chapter: 4, shortLabel: 'Drift, Ambush & Sky', stepIndex: 7 },
  { chapter: 5, shortLabel: 'Epochs & Biologist', stepIndex: 9 },
  { chapter: 6, shortLabel: 'Board Scan', stepIndex: 10 },
];

function unit(
  uid: string,
  owner: PlayerId,
  defId: string,
  opts: Partial<BoardOrganism> = {}
): BoardOrganism {
  return {
    uid,
    owner,
    defId,
    hostUids: [],
    stressed: false,
    exerted: false,
    hardyUsedThisGen: false,
    tempForage: 0,
    tempThreat: 0,
    location: { zone: 'home' },
    acclimating: false,
    ...opts,
  };
}

function baseTutorialGame(seed: number): GameState {
  const s = createGame({
    p1Name: 'You',
    p2Name: 'Dr. Mara Vance',
    p1Biologist: 'aris_solis',
    p2Biologist: 'mara_vance',
    seed,
  });
  s.players.p1.pendingEvolutionRummage = false;
  s.players.p2.pendingEvolutionRummage = false;
  return s;
}

/** Chapter 1 state: Gen 1 Foundation — 1 Flora in play, Sun-Cracked Scrub + Pronghorn Runner in hand */
export function buildChapter1StartState(): GameState {
  const s = baseTutorialGame(701);
  s.generation = 1;
  s.activeNiches = [];
  s.activePlayer = 'p1';
  s.initiative = 'p1';

  s.players.p1.board = [
    unit('tut_p1_fern', 'p1', 'sunlit_fern', { enteredGen: 1 }),
  ];
  s.players.p1.hand = ['sun_cracked_scrub', 'pronghorn_runner', 'woodland_elk', 'scorching_drought'];
  s.players.p1.plantsPlayedThisGen = 0;

  s.players.p2.board = [
    unit('tut_p2_kelp', 'p2', 'kelp_bed', { enteredGen: 1 }),
    unit('tut_p2_moss', 'p2', 'shadowcap_mycelium', { enteredGen: 1 }),
  ];
  s.players.p2.hand = ['reef_manta', 'burying_beetle', 'riptide', 'kelp_bed'];
  return s;
}

/** Chapter 1.3 state: After cultivating Sun-Cracked Scrub & auto-docking Pronghorn Runner (live SVG tethers!) */
export function buildChapter1AfterDockState(): GameState {
  let s = buildChapter1StartState();
  s = applyAction(s, { type: 'PLAY_PLANT', player: 'p1', handIndex: 0 });
  s.activePlayer = 'p1';
  s = applyAction(s, { type: 'PLAY_CREATURE', player: 'p1', handIndex: 0 });
  s.activePlayer = 'p1';
  return s;
}

/** Chapter 2 state: Gen 2 — Mara has an Exerted Kelp Bed feeding Reef Manta + a Stressed Burying Beetle */
export function buildChapter2StartState(): GameState {
  const s = baseTutorialGame(702);
  s.generation = 2;
  s.activeNiches = ['sunlit_clearing'];
  s.activePlayer = 'p1';
  s.initiative = 'p1';
  s.players.p1.biomass = 2;
  s.players.p2.biomass = 2;

  s.players.p1.board = [
    unit('tut_p1_fern', 'p1', 'sunlit_fern', { enteredGen: 1 }),
    unit('tut_p1_scrub', 'p1', 'sun_cracked_scrub', { enteredGen: 1 }),
    unit('tut_p1_scrub2', 'p1', 'sun_cracked_scrub', { enteredGen: 2 }),
    unit('tut_p1_prong', 'p1', 'pronghorn_runner', {
      hostUids: ['tut_p1_scrub', 'tut_p1_fern'],
      enteredGen: 1,
    }),
  ];
  s.players.p1.hand = ['sunburn_barrage', 'woodland_elk', 'caracal_striker'];
  s.players.p1.plantsPlayedThisGen = 1;

  s.players.p2.board = [
    unit('tut_p2_kelp', 'p2', 'kelp_bed', { enteredGen: 1, exerted: true }),
    unit('tut_p2_moss', 'p2', 'shadowcap_mycelium', { enteredGen: 1 }),
    unit('tut_p2_moss2', 'p2', 'shadowcap_mycelium', { enteredGen: 2 }),
    unit('tut_p2_manta', 'p2', 'reef_manta', {
      hostUids: ['tut_p2_kelp', 'tut_p2_moss'],
      enteredGen: 1,
    }),
    unit('tut_p2_beetle', 'p2', 'burying_beetle', {
      hostUids: ['tut_p2_moss2', 'tut_p2_kelp'],
      enteredGen: 1,
      stressed: true,
    }),
  ];
  s.players.p2.hand = ['riptide', 'leatherback_voyager', 'kelp_bed'];
  return s;
}

export function buildChapter2AfterParchState(): GameState {
  let s = buildChapter2StartState();
  s = applyAction(s, {
    type: 'CAST_FORCE',
    player: 'p1',
    handIndex: 0,
    targetUid: 'tut_p2_kelp',
  });
  s.activePlayer = 'p1';
  return s;
}

/** Chapter 3 state: Gen 2 Niche Contest — Mara already committed Reef Manta (2F) to Sunlit Clearing; your Swift Pronghorn Runner (3F) is ready! */
export function buildChapter3StartState(): GameState {
  const s = baseTutorialGame(703);
  s.generation = 2;
  s.activeNiches = ['sunlit_clearing'];
  s.activePlayer = 'p1';
  s.initiative = 'p1';
  s.players.p1.biomass = 3;
  s.players.p2.biomass = 2;
  s.players.p1.plantsPlayedThisGen = 1;
  s.players.p2.passed = true; // Mara already passed after committing Reef Manta so Hard Pass immediately resolves Dusk!
  s.firstPassedThisGen = 'p2';

  s.players.p1.board = [
    unit('tut_p1_fern', 'p1', 'sunlit_fern', { enteredGen: 1 }),
    unit('tut_p1_scrub', 'p1', 'sun_cracked_scrub', { enteredGen: 1 }),
    unit('tut_p1_prong', 'p1', 'pronghorn_runner', {
      hostUids: ['tut_p1_scrub', 'tut_p1_fern'],
      enteredGen: 2, // Swift +1F entry burst active! (2F + 1F = 3F)
    }),
  ];
  s.players.p1.hand = ['woodland_elk', 'scorching_drought'];

  s.players.p2.board = [
    unit('tut_p2_kelp', 'p2', 'kelp_bed', { enteredGen: 1 }),
    unit('tut_p2_moss', 'p2', 'shadowcap_mycelium', { enteredGen: 1 }),
    unit('tut_p2_manta', 'p2', 'reef_manta', {
      hostUids: ['tut_p2_kelp', 'tut_p2_moss'],
      enteredGen: 1,
      location: { zone: 'niche', nicheId: 'sunlit_clearing', slotId: 'open_meadow' },
    }),
  ];
  s.players.p2.hand = ['riptide', 'kelp_bed'];
  return s;
}

export function buildChapter3AfterCommitState(): GameState {
  let s = buildChapter3StartState();
  s = applyAction(s, {
    type: 'CONTEST_NICHE',
    player: 'p1',
    creatureUid: 'tut_p1_prong',
    nicheId: 'sunlit_clearing',
    slotId: 'lush_patch',
  });
  s.activePlayer = 'p1';
  return s;
}

/** Chapter 4 & 5 state: Gen 5 (Epoch II) — 2 Niches, Drift in Currents, Face-Down Ambush with visible Host tether, Active Weather + Forecast, & Controlled Burn Ready! */
export function buildChapter4State(): GameState {
  const s = baseTutorialGame(704);
  s.generation = 5;
  s.activeNiches = ['great_stampede', 'wind_scoured_ridge'];
  s.activePlayer = 'p1';
  s.initiative = 'p1';

  s.players.p1.epoch = 2;
  s.players.p1.biomass = 13;
  s.players.p1.signatureDelivered = true;
  s.players.p1.plantsPlayedThisGen = 1;
  s.players.p1.board = [
    unit('tut_p1_fern', 'p1', 'sunlit_fern', { enteredGen: 1 }),
    unit('tut_p1_scrub', 'p1', 'sun_cracked_scrub', { enteredGen: 1 }),
    unit('tut_p1_acacia', 'p1', 'umbrella_acacia', { enteredGen: 2 }),
    unit('tut_p1_fern2', 'p1', 'mossy_fern_glade', { enteredGen: 3 }),
    unit('tut_p1_spare_fern', 'p1', 'sunlit_fern', { enteredGen: 4 }),
    unit('tut_p1_prong', 'p1', 'pronghorn_runner', {
      hostUids: ['tut_p1_scrub', 'tut_p1_fern'],
      enteredGen: 2,
      location: { zone: 'niche', nicheId: 'great_stampede', slotId: 'stampede_path' },
    }),
    unit('tut_p1_elk', 'p1', 'woodland_elk', {
      hostUids: ['tut_p1_fern2', 'tut_p1_acacia'],
      enteredGen: 3,
      location: { zone: 'niche', nicheId: 'wind_scoured_ridge', slotId: 'leeward_shelf' },
    }),
  ];
  s.players.p1.hand = ['ash_stride_secretarybird', 'caracal_striker', 'spring_sunshower'];

  s.players.p2.epoch = 2;
  s.players.p2.biomass = 11;
  s.players.p2.signatureDelivered = true;
  s.players.p2.board = [
    unit('tut_p2_kelp1', 'p2', 'kelp_bed', { enteredGen: 1 }),
    unit('tut_p2_moss1', 'p2', 'shadowcap_mycelium', { enteredGen: 1 }),
    unit('tut_p2_kelp2', 'p2', 'kelp_bed', { enteredGen: 2 }),
    unit('tut_p2_moss2', 'p2', 'shadowcap_mycelium', { enteredGen: 3 }),
    unit('tut_p2_voyager', 'p2', 'leatherback_voyager', {
      hostUids: ['tut_p2_kelp1', 'tut_p2_moss1'],
      enteredGen: 3,
      location: { zone: 'drift' }, // Visible in Currents!
    }),
    unit('tut_p2_beetle', 'p2', 'burying_beetle', {
      hostUids: ['tut_p2_moss2', 'tut_p2_kelp2'],
      enteredGen: 3,
    }),
    unit('tut_p2_shrike', 'p2', 'nocturne_shrike', {
      hostUids: ['tut_p2_voyager', 'tut_p2_beetle'], // Visible Prey hosts -> signals a hidden Predator Ambush!
      enteredGen: 5,
      faceDown: true,
      ambushedFromHand: true,
      location: { zone: 'niche', nicheId: 'great_stampede', slotId: 'apex_overlook' },
    }),
  ];
  s.players.p2.hand = ['riptide', 'festering_wound', 'giant_siphonophore'];

  // Sky: Mara's Active Umbral Weather (Peat Fog) + Your Queued Forecast (Spring Sunshower)
  s.activeWeather = [
    {
      defId: 'peat_fog',
      owner: 'p2',
      name: 'Peat Fog',
      turnsRemaining: 1,
      activeAtDawn: true,
      lingering: false,
      lingeredTonight: false,
    },
  ];
  s.forecastWeather = {
    defId: 'spring_sunshower',
    owner: 'p1',
    name: 'Spring Sunshower',
    turnsRemaining: 1,
    activeAtDawn: false,
    lingering: true,
    lingeredTonight: false,
  };
  return s;
}

export function buildChapter5AfterBurnState(): GameState {
  let s = buildChapter4State();
  s = applyAction(s, {
    type: 'BIOLOGIST_ACTION',
    player: 'p1',
    floraUid: 'tut_p1_spare_fern',
    targetUid: 'tut_p1_spare_fern',
  });
  s.activePlayer = 'p1';
  return s;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  // ===== CHAPTER 1: THE LIVING PYRAMID =====
  {
    id: 'ch1_overview',
    chapter: 1,
    chapterTitle: 'The Living Food Chain',
    title: 'First to 26 Biomass — No Life Totals',
    contrastTag: 'VS. MAGIC & CLASSIC TCGS',
    body: 'You never attack your opponent directly. Both Biologists race to accumulate 26 Biomass by contesting shared ecological Niches at Dusk.',
    bullets: [
      'Your board is a 3-tier pyramid: Flora (bottom) → Prey (middle) → Predators (top).',
      'Flora are NOT just mana lands—they produce Energy AND open physical Food Sockets that feed the creatures above them.',
    ],
    chips: [
      { icon: '◎', label: 'Biomass Ring (0/26)', tone: 'gold' },
      { icon: '◆', label: 'Ready Flora Energy', tone: 'emerald' },
    ],
    spotlightSelector: '.bio-medallion.is-local',
    cardAnchor: 'top-right',
    buildState: buildChapter1StartState,
  },
  {
    id: 'ch1_play_flora',
    chapter: 1,
    chapterTitle: 'The Living Food Chain',
    title: 'Cultivate Flora to Open a 2nd Socket',
    body: 'Most Prey need 2 Flora sockets (1 matching Aspect + 1 ◇ Any) to enter play. Right now you only have Sunlit Fern (1V), so Pronghorn Runner (1A + 1◇) is locked.',
    chips: [
      { icon: '🌱', label: '1 Flora per Generation', tone: 'emerald' },
      { icon: '◇', label: 'Need 1A + 1◇ to dock Pronghorn', tone: 'gold' },
    ],
    spotlightSelector: '.hand-fan-dock',
    cardAnchor: 'top-right',
    interactivePrompt: 'Click Sun-Cracked Scrub in your hand to cultivate it (0 Energy).',
    matchesAction: (action, state) =>
      action.type === 'PLAY_PLANT' && state.players.p1.hand[action.handIndex] === 'sun_cracked_scrub',
    wrongActionHint: 'Click Sun-Cracked Scrub (the Arid Flora on the left of your hand) to open your 1A Food Socket.',
    autoDemoAction: state => {
      const idx = state.players.p1.hand.indexOf('sun_cracked_scrub');
      return idx >= 0 ? { type: 'PLAY_PLANT', player: 'p1', handIndex: idx } : null;
    },
    afterAction: nextState => {
      // Auto-dock Pronghorn Runner immediately so the player watches the SVG tethers snap in without grinding clicks!
      const s = { ...nextState, activePlayer: 'p1' as PlayerId };
      const runnerIdx = s.players.p1.hand.indexOf('pronghorn_runner');
      if (runnerIdx >= 0) {
        const docked = applyAction(s, { type: 'PLAY_CREATURE', player: 'p1', handIndex: runnerIdx });
        docked.activePlayer = 'p1';
        return docked;
      }
      return s;
    },
    buildState: buildChapter1StartState,
  },
  {
    id: 'ch1_read_tethers',
    chapter: 1,
    chapterTitle: 'The Living Food Chain',
    title: 'Reading Tethers, Swift & Pitching',
    contrastTag: 'BOARD PARSING KEY',
    body: 'We auto-docked Pronghorn Runner onto your two Flora—hover any creature to trace its glowing Food-Chain Tethers down to its hosts.',
    bullets: [
      'Acclimating vs. Swift: Most creatures rest on their entry Gen. Swift enters ready immediately AND gains +1 Forage on its entry Gen.',
      'Never mana-screwed: Once per Gen instead of Flora, pitch ANY card face-down as Peat (+1E, 0 sockets) or Fodder (0E, 1◇ socket).',
    ],
    chips: [
      { icon: '⚡', label: 'Swift: Ready + +1F Entry', tone: 'gold' },
      { icon: '◆', label: 'Peat (+1E) / ◇ Fodder (1◇)', tone: 'cyan' },
    ],
    spotlightSelector: '.zone-my-prey',
    cardAnchor: 'top-right',
    buildState: buildChapter1AfterDockState,
  },

  // ===== CHAPTER 2: STRESS, DORMANCY & PERISH =====
  {
    id: 'ch2_parch_flora',
    chapter: 2,
    chapterTitle: 'Stress ≠ Destruction',
    title: 'Cut the Chain Instead of Dealing Damage',
    contrastTag: 'VS. MAGIC & CLASSIC TCGS',
    body: 'There is no HP and almost no hard removal. Instead, disruption applies Stress—turning cards sideways and starving the tier above them.',
    bullets: [
      'Fast-forwarded to Gen 2: Look at Mara’s Exerted Kelp Bed feeding her Reef Manta.',
      'Parching an already-Exerted Flora immediately Stresses it—snapping its tether!',
    ],
    spotlightSelector: '.zone-opp-flora',
    cardAnchor: 'bottom-right',
    interactivePrompt: 'Cast Sunburn Barrage from your hand and target Mara’s Exerted Kelp Bed.',
    matchesAction: (action, state) =>
      action.type === 'CAST_FORCE' && state.players.p1.hand[action.handIndex] === 'sunburn_barrage',
    wrongActionHint: 'Click Sunburn Barrage in your hand, pay 2E (confirm), then click Mara’s Exerted Kelp Bed.',
    autoDemoAction: state => {
      const idx = state.players.p1.hand.indexOf('sunburn_barrage');
      if (idx < 0) return null;
      return { type: 'CAST_FORCE', player: 'p1', handIndex: idx, targetUid: 'tut_p2_kelp' };
    },
    afterAction: nextState => ({ ...nextState, activePlayer: 'p1' }),
    buildState: buildChapter2StartState,
  },
  {
    id: 'ch2_dormancy_perish',
    chapter: 2,
    chapterTitle: 'Stress ≠ Destruction',
    title: 'Dormancy (UNFED), Regrowth & Perish',
    contrastTag: 'BOARD PARSING KEY',
    body: 'See the snapped red tether? Reef Manta didn’t die—it turned Dormant (UNFED badge) until its Flora regrows. Notice the 3 recovery speeds:',
    bullets: [
      'Flora always regrow free at Dawn (automatically waking UNFED/Dormant dependents).',
      'Stressed Prey sit out 1 full Gen; Stressed Predators only recover if a linked Prey stays Sheltered at Home.',
      'Double-Stressing an already-Stressed Creature (like Mara’s Burying Beetle) kills it and triggers Perish—just like upgrading via Displace!',
    ],
    chips: [
      { icon: '💤', label: 'UNFED = Dormant (Not Dead)', tone: 'crimson' },
      { icon: '💀', label: '2× Stress or Displace → Perish', tone: 'gold' },
    ],
    spotlightSelector: '.zone-opp-prey',
    cardAnchor: 'bottom-right',
    buildState: buildChapter2AfterParchState,
  },

  // ===== CHAPTER 3: NICHES, SLOTS & DUSK SHOWDOWN =====
  {
    id: 'ch3_commit_niche',
    chapter: 3,
    chapterTitle: 'Niches & Dusk Showdown',
    title: 'Contest Shared Niches & Named Slots',
    contrastTag: 'VS. MAGIC & CLASSIC TCGS',
    body: 'Niches open on Gen 2+. Mara committed Reef Manta (2F) to Open Meadow on Sunlit Clearing (3B Pool), so the forecast bar currently favors Rival.',
    bullets: [
      'Named Slots (like Lush Patch +1F) give free stat bonuses to the first creature that claims them.',
      'Your Swift Pronghorn Runner has 3F right now—commit it to Lush Patch for 4F and flip the Niche!',
    ],
    spotlightSelector: '.horizon-niches-pair',
    cardAnchor: 'top-right',
    interactivePrompt: 'Click your ready Pronghorn Runner at Home, then click Lush Patch (+1F) on Sunlit Clearing.',
    matchesAction: action =>
      action.type === 'CONTEST_NICHE' && action.creatureUid === 'tut_p1_prong' && action.nicheId === 'sunlit_clearing',
    wrongActionHint: 'Click your ready Pronghorn Runner in your Prey row, then click the pulsing Lush Patch (+1F) slot.',
    autoDemoAction: () => ({
      type: 'CONTEST_NICHE',
      player: 'p1',
      creatureUid: 'tut_p1_prong',
      nicheId: 'sunlit_clearing',
      slotId: 'lush_patch',
    }),
    afterAction: nextState => ({ ...nextState, activePlayer: 'p1' }),
    buildState: buildChapter3StartState,
  },
  {
    id: 'ch3_dusk_math',
    chapter: 3,
    chapterTitle: 'Niches & Dusk Showdown',
    title: 'Reading Dusk: Clash → Scare → Margin Sweep',
    contrastTag: 'BOARD PARSING KEY',
    body: 'The live forecast flipped in your favor (4F vs 2F)! Every Dusk resolves each Niche in 3 crisp steps—no hidden math:',
    bullets: [
      '1. Predator Clash: Highest Threat wins and Stresses the rival Predator (Pack allows 2+ Predators).',
      '2. Scare & Overwhelm: Unshielded Threat subtracts from rival Prey Forage (Braced X blocks Threat). Prey dropped to 0F are Overwhelmed!',
      '3. Margin Sweep + Grazing: Winner sweeps Biomass up to their Forage margin; runner-up grazes leftovers + winner takes the Utility Bounty!',
    ],
    chips: [
      { icon: '⚔', label: 'Predator Threat Scares Prey', tone: 'crimson' },
      { icon: '🛡', label: 'Braced X Shields Threat', tone: 'cyan' },
      { icon: '★', label: 'Winner Claims Utility Bounty', tone: 'gold' },
    ],
    spotlightSelector: '.horizon-niches-pair',
    cardAnchor: 'top-right',
    primaryActionLabel: 'Resolve Dusk →',
    autoDemoAction: () => ({ type: 'HARD_PASS', player: 'p1' }),
    buildState: buildChapter3AfterCommitState,
  },

  // ===== CHAPTER 4: HIDDEN INFO, WEATHER & INITIATIVE =====
  {
    id: 'ch4_drift_ambush',
    chapter: 4,
    chapterTitle: 'Drift, Ambush & The Sky',
    title: 'Reading Currents (Drift) & Face-Down Ambush',
    contrastTag: 'BOARD PARSING KEY',
    body: 'Fast-forwarded to Gen 5—now TWO Niches are active! Look at the two hidden-info signals Mara just put on the table:',
    bullets: [
      'Currents (Drift): Leatherback Voyager (3F) sits face-up in the Currents strip—you know WHAT it is, not WHICH Niche it will drop into at Dusk.',
      'Face-Down Ambush: Mara’s hidden card sits in Apex Overlook—trace its tether to her board! Anchored to 2 Prey means it MUST be a Predator Ambush.',
    ],
    chips: [
      { icon: '🌊', label: 'Drift = Known Card, Hidden Niche', tone: 'cyan' },
      { icon: '👁', label: 'Ambush = Trace Host Tethers!', tone: 'crimson' },
    ],
    spotlightSelector: '.currents-floating-strip',
    cardAnchor: 'top-right',
    buildState: buildChapter4State,
  },
  {
    id: 'ch4_weather_initiative',
    chapter: 4,
    chapterTitle: 'Drift, Ambush & The Sky',
    title: 'The Sky (Weather + Forecast) & ★ Initiative',
    contrastTag: 'VS. MAGIC & CLASSIC TCGS',
    body: 'Check the Left Rail Sky emblems and the Right Rail PASS orb—two tempo levers that decide close games:',
    bullets: [
      '1 Active Weather + Forecast Queue: Mara’s Peat Fog fades after Dusk, and your queued Spring Sunshower rolls in automatically at Dawn.',
      'Linger delays a fade by 1 Gen (once max, holding back Forecasts); Evaporate clears the sky immediately.',
      'Hard Pass First = ★ Initiative: Claiming Initiative means you act first next Gen AND win exact Dusk ties!',
    ],
    chips: [
      { icon: '☁', label: '1 Active Weather + Forecast', tone: 'cyan' },
      { icon: '★', label: 'Pass First → Initiative & Ties', tone: 'gold' },
    ],
    spotlightSelector: '.rail-mid-badges',
    cardAnchor: 'top-right',
    buildState: buildChapter4State,
  },

  // ===== CHAPTER 5: EPOCHS & BIOLOGIST IDENTITY =====
  {
    id: 'ch5_biologist_epochs',
    chapter: 5,
    chapterTitle: 'Evolution & Biologist Kit',
    title: 'Epochs, Signature Cards & Your 1× Power',
    body: 'At Gen 3 (Epoch II) & Gen 6 (Epoch III), your deck unseals Pack II/III, Dawn Draw jumps 1 → 2/Gen, and you draw your ★ Guaranteed Signature Card (Ash-Stride Secretarybird is in your hand!).',
    bullets: [
      'Every Biologist has 1 permanent Base Passive + 1 once-per-match Single-Use Activated Ability.',
      'Your Controlled Burn (2E) is glowing ready! Stress your spare Sunlit Fern on the right to Evaporate Mara’s Peat Fog and surge a friendly Prey +2F!',
    ],
    spotlightSelector: '#btn-bio-single-use',
    cardAnchor: 'top-right',
    interactivePrompt: 'Click Controlled Burn (2E) on your Biologist crest, then click your spare right-most Sunlit Fern!',
    matchesAction: action => action.type === 'BIOLOGIST_ACTION',
    wrongActionHint: 'Click the glowing Controlled Burn (2E) button on your bottom-left Biologist crest, then click your spare Sunlit Fern.',
    autoDemoAction: () => ({
      type: 'BIOLOGIST_ACTION',
      player: 'p1',
      floraUid: 'tut_p1_spare_fern',
      targetUid: 'tut_p1_spare_fern',
    }),
    afterAction: nextState => ({ ...nextState, activePlayer: 'p1' }),
    buildState: buildChapter4State,
  },

  // ===== CHAPTER 6: 3-SECOND BOARD SCAN =====
  {
    id: 'ch6_ready',
    chapter: 6,
    chapterTitle: 'Ready for the Field',
    title: 'Your 3-Second Board Scan',
    body: 'Peat Fog evaporated and your Prey surged +2F while your food chain stayed intact! Here is your 3-second scan for any live match:',
    bullets: [
      '1. Left Rail: Biomass race (0 → 26), ready Energy, Active/Forecast Weather, and Biologist 1× status.',
      '2. Center Pyramid: Trace tethers (open sockets, UNFED/Dormancy traps, Ambush hosts) → read live Niche forecast bars → check Currents (Drift).',
      '3. Hover Anything: Every card, Niche slot, Weather badge, and Biologist crest shows instant rules tooltips.',
    ],
    chips: [
      { icon: '✦', label: '10 Dual-Aspect Biologists', tone: 'gold' },
      { icon: '🌿', label: '150 Core & Signature Cards', tone: 'emerald' },
      { icon: '🧭', label: '16 Tiered Utility Niches', tone: 'cyan' },
    ],
    cardAnchor: 'top-right',
    buildState: buildChapter5AfterBurnState,
  },
];
