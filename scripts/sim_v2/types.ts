export type Aspect = 'V' | 'Q' | 'U' | 'A' | 'F';
export type PlayerId = 'p1' | 'p2';
export type PackTier = 1 | 2 | 3;
export type CardKind = 'Flora' | 'Prey' | 'Predator' | 'Event' | 'Weather' | 'Adaptation';

export type Keyword =
  | 'Swift'
  | 'Ambush'
  | 'Drift'
  | 'Braced 1'
  | 'Braced 2'
  | 'Braced 3'
  | 'Weathered'
  | 'Abundant'
  | 'Pack'
  | 'Nomadic'
  | 'Invasive'
  | 'Gorge 1'
  | 'Gorge 2'
  | 'Gorge 3'
  | 'Scavenge'
  | 'Displace'
  | 'Apex Displace'
  | 'Perish'
  | 'Saprophyte'
  | 'entersExerted'
  | 'ShelterOnly';

/**
 * Each required socket is either:
 * - 'ANY' (neutral ◇ — satisfied by any matching-tier socket, including Fodder/1★)
 * - Aspect[] (satisfied if host provides ANY aspect in this array, OR provides omni 'STAR')
 */
export type SocketSlotReq = 'ANY' | Aspect[];

export interface FoodReq {
  hostKind: 'none' | 'Flora' | 'Prey' | 'rival_Flora';
  slots: SocketSlotReq[];
}

export interface CardDef {
  id: string;
  name: string;
  aspects: Aspect[];
  pack: PackTier;
  kind: CardKind;
  cost: number;
  pips: (Aspect | Aspect[])[]; // e.g. ['V', 'A'] or [['V','A']]
  /** Flora energy provided on Exert */
  energyAmount?: number;
  /** Energy aspects provided: Aspect[] (choice of 1 of these), 'STAR' (any aspect), or 'MIX_VC' (1V+1C) */
  energyAspects?: Aspect[] | 'STAR' | 'MIX_VC' | 'MIX_UC';
  /** Sockets provided to next trophic tier */
  socketsProv?: {
    count: number; // 0, 1, or 2 (Abundant)
    aspects: Aspect[] | 'STAR' | 'NEUTRAL';
  };
  foodReq: FoodReq;
  forage?: number;
  threat?: number;
  ward?: number; // Step-2 non-stacking Breakthrough absorption
  keywords: Keyword[];
}

export type UnitZone =
  | { kind: 'home' }
  | { kind: 'currents' }
  | { kind: 'niche'; nicheId: string; namedSlot?: 'forage' | 'threat' | null };

export interface BoardUnit {
  uid: string;
  defId: string;
  owner: PlayerId;
  /** For Invasive Parasites, boardOwner is the victim's board while owner is the caster */
  boardOwner: PlayerId;
  hostUids: string[];
  isPeat?: boolean;
  isFodder?: boolean;
  /** Umbral Spore-Crown Stag flipped as Typed U Flora */
  isUmbralSoil?: boolean;
  /** Verdant Reclaimed V/U Flora */
  reclaimedAspect?: Aspect;
  stressed: boolean;
  duskStressedSkipNextDawn: boolean;
  exerted: boolean;
  parched: boolean;
  frozenThisGen: boolean; // Glacier Seal Mode 2: cannot be Exerted this Gen
  acclimating: boolean;
  hiddenAmbush: boolean;
  /** Temporary Gen buffs */
  tempForage: number;
  tempDoubleForage?: boolean; // Overgrowth Cataclysm
  tempThreat: number;
  tempClashThreat: number; // Step-1 Clash only
  tempBraced: number;
  tempDrift: boolean;
  tempNomadic: boolean;
  tempClashStress: boolean;
  tempSwiftReplay?: boolean;
  migratedThisGen: boolean;
  abilityUsedThisGen: boolean;
  /** Predator recovery tracking: was at least 1 linked Prey Sheltered during the Gen that just ended? */
  nursedByWrasse?: boolean;
  /** v1.4 DL-022 Upwelling Mode 2 temporary Pack until Dusk */
  tempPack?: boolean;
  /** v1.4 DL-022 Reef Sanctuary tracking: did this Creature drop from Currents at Dusk? */
  droppedFromCurrentsThisGen?: boolean;
  /** v1.4 DL-022 Glacial Avalanche: Forage penalty with a floor of 1F prior to Breakthrough */
  tempForageFloorOnePenalty?: number;
  /** DL-024 Sunbreak Surge Mode 3: Forage penalty with a floor of 0F (no Overwhelm Stress!) */
  tempForageFloorZeroPenalty?: number;
  /** DL-024 Death-Cap Hopper: tracks whether it entered play via Ambush this Gen (self-Stresses at Dusk) */
  enteredViaAmbushThisGen?: boolean;
  /** DL-023 Ephemeral 1-Gen Wandering Predator token (0 Sockets, vanishes at Census, cannot be Displaced/Sacrificed/Perish) */
  isWanderingToken?: boolean;
  location: UnitZone;
}

export interface ActiveWeather {
  defId: string;
  owner: PlayerId;
  activeAtDawn: boolean;
  lingering: boolean;
  lingeredTonight: boolean;
}

export interface ActiveAdaptation {
  uid: string;
  defId: string;
  owner: PlayerId;
  usedThisGen: boolean;
}

export type NicheBounty =
  | 'none'
  | 'bank_1c'
  | 'cleanse_1'
  | 'draw_1'
  | 'scout_1'
  | 'rummage_1'
  | 'momentum_boon_g3'
  | 'rummage_1_impulse_g3'
  | 'scout_1_bank_1c'
  | 'cleanse_1_or_scout_1'
  | 'cleanse_1_scout_1'
  | 'gain_fodder'
  | 'wandering_pred_2t'
  | 'seize_initiative_draw_1'
  | 'fodder_or_peat'
  | 'wandering_pred_3t'
  | 'reclaim_discard'
  | 'scout_2_draw_1_trailing_cleanse'
  | 'bank_2c_flush';

export interface NicheInstance {
  id: string;
  defId?: string;
  name: string;
  biomassPool: number;
  bounty: NicheBounty;
  /** Named slot bonus claimed by first Daylight committer */
  forageSlotClaimer: string | null; // unit uid
  threatSlotClaimer: string | null; // unit uid
  forageSlotFrozen: boolean;
  threatSlotFrozen: boolean;
  /** DL-024 Still of Winter Mode 2 temporary pool reduction (min 1B) */
  poolReductionThisGen?: number;
  sealed: boolean;
  constructedOwner?: PlayerId;
  constructedSourceUid?: string;
  temporaryGlade?: boolean;
}

export interface PlayerState {
  id: PlayerId;
  biomeId: string;
  aspects: [Aspect, Aspect];
  biomass: number;
  epoch: 1 | 2 | 3;
  pack2: string[];
  pack3: string[];
  drawPile: string[];
  hand: string[];
  discardPile: string[];
  exilePile: string[];
  board: BoardUnit[];
  plantsPlayedThisGen: number;
  preyPlayedThisGen: number;
  floraExertedCountThisGen: number;
  nonWeatheredCommitsThisGen: number;
  floatingEnergy: Record<Aspect | 'C', number>;
  bankedDawnEnergy: Record<Aspect | 'C', number>;
  pendingBonusDawnDraw: number;
  pendingEvolutionRummage: boolean;
  /** DL-023 Queued 1-Gen Wandering Predator tokens (2T or 3T) arriving next Dawn */
  pendingWanderingPredators: Array<2 | 3>;
  /** DL-024 Sunlit Clearing Momentum Boon (+1F/+1T on first commit next Gen only) */
  pendingMomentumBoonNextGen: boolean;
  momentumBoonAvailableThisGen: boolean;
  /** DL-024 Alkali Mirage Pan Gen 3 Impulse (exile top card playable next Gen only) */
  pendingGen3Impulse: boolean;
  passed: boolean;
  /** Tracking for per-Gen once triggers & Dusk checks */
  gorgeBiomassThisGen: number;
  committedToCurrentsThisGen: boolean;
  nicheWinsThisGen: number;
  nichesContestedThisGen: number;
  glacialDominanceWonThisGen: boolean;
  whalesFallInterceptionPending: boolean;
  /** v1.4 DL-022 Nomad's Instinct & Peat Fog per-Gen flags */
  friendlyFloraStressedThisGen: boolean;
  creatureDiedOrOverwhelmedThisGen: boolean;
  /** Crucible Grit / Scorched Charge exiled top-card playable this Gen */
  impulseCardId: string | null;
  /** Scorched Charge tagged Prey uids this Gen (wins Niche -> +1B) */
  scorchedChargeUids: string[];
  /** Mycorrhizal Bloom Mode 2 tagged Niche ids this Gen (wins Niche with >=2 surviving Prey -> +1B) */
  mycorrhizalBloomNicheIds: string[];
  /** Flash Flood Swift-replayable Prey card id in hand */
  swiftReplayCardId: string | null;
  /** Gemsbok Charger Perish: all friendly Predators +1T this Gen */
  predatorGlobalTempThreat: number;
  /** Wadi Monitor End-of-Dusk optional Recall trigger */
  wadiOverwhelmTriggered: boolean;
  /** Steppe Lammergeier Dusk Stress-draw tracking */
  lammergeierDrewThisGen: boolean;
  /** Altai Ibex Weather-shift trigger tracking */
  altaiTriggeredThisGen: boolean;
  /** Wildebeest Stampede trigger tracking */
  wildebeestTriggeredThisGen: boolean;
  /** Boreal Moose dual-commit tracking */
  mooseUsedThisGen: boolean;
  /** v1.5 Biologist state */
  biologistId: string;
  biologistSingleUseSpent: boolean;
  biologistUnlocked: boolean;
  biologistBaseUsedThisGen: boolean;
  biologistUnlockUsedThisGen: boolean;
  ambushPlayedThisGen: number;
  ambushRevealedThisMatch: number;
  weatherActionsThisMatch: number;
}

export interface SimTelemetry {
  cardsPlayedByPlayer: Record<PlayerId, Record<string, number>>;
  creaturesPlayed: Record<PlayerId, number>;
  phenomenaCast: Record<PlayerId, number>;
  floraPlayed: Record<PlayerId, number>;
  perishTriggers: Record<PlayerId, number>;
  displaceTriggers: Record<PlayerId, number>;
  pruneActions: Record<PlayerId, number>;
  weatherCasts: number;
  evaporateCount: number;
  lingerCount: number;
  flushCount: number;
  firstPredatorActiveGen: Record<PlayerId, number | null>;
  biologistBaseTriggers: Record<PlayerId, number>;
  biologistSingleUseGen: Record<PlayerId, number | null>;
  signatureCardDrawnGen: Record<PlayerId, number | null>;
  signatureCardPlayedGen: Record<PlayerId, number | null>;
  biomassSources: Record<
    PlayerId,
    {
      pool: number;
      huntBounty: number;
      gorge: number;
      scavenge: number;
      aboveCapEngine: number; // Climax, Dominance, Burn, Pelagic Mastery, Scorched Charge
      steal: number;
      interception: number;
    }
  >;
}

export interface SimExperimentConfig {
  /** Override Dawn draw [epoch1Draw, epoch2PlusDraw]; default is [1, 2] */
  dawnDraw?: [number, number];
  /** Override starting hand size; default is 7 */
  startingHandSize?: number;
  /** Use asymmetric King-of-the-Hill Niche pools (5+2, 6+2, 7+2) instead of symmetric (4+3, 4+4, 4+5) */
  asymmetricNiches?: boolean;
  /** Optional Niche ramp schedule experiment */
  nicheSchedule?: 'current' | 'delay_g5' | 'delay_g6' | 'mild_asym' | 'tiered_deck';
  /** Enable Biologist Base Passive + Single-Use Activated Ability (default false for v1.5 baseline compat) */
  enableBiologists?: boolean;
  /** Enable Guaranteed Evolution Draw Signature Card (defaults to match enableBiologists if omitted) */
  enableSignatureCards?: boolean;
}

export interface GameState {
  seed: number;
  generation: number;
  biomassGoal: number;
  initiative: PlayerId;
  /** DL-023 Wind-Scoured Ridge Initiative override for next Gen */
  initiativeSeizedBy: PlayerId | null;
  activePlayer: PlayerId;
  firstPassedThisGen: PlayerId | null;
  players: Record<PlayerId, PlayerState>;
  activeNiches: NicheInstance[];
  /** DL-023 Shuffled sub-decks for the Tiered Niche Deck */
  nicheDecks?: {
    early_g2: string[];
    early_g3: string[];
    early_g4: string[];
    mid_utility: string[];
    climax_utility: string[];
  };
  activeWeather: ActiveWeather | null;
  forecastWeather: ActiveWeather | null;
  adaptations: ActiveAdaptation[];
  nicheSealedThisGen: boolean;
  winner: PlayerId | 'draw' | null;
  telemetry: SimTelemetry;
  experimentConfig?: SimExperimentConfig;
}

export interface BiomeDeckDef {
  id: string;
  name: string;
  aspects: [Aspect, Aspect];
  pack1: string[]; // 12 cards
  pack2: string[]; // 12 cards
  pack3: string[]; // 12 cards
}
