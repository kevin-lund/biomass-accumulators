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

export interface NicheInstance {
  id: string;
  name: string;
  biomassPool: number;
  bounty: 'none' | 'bank_1c' | 'cleanse_1' | 'draw_1';
  /** Named slot bonus claimed by first Daylight committer */
  forageSlotClaimer: string | null; // unit uid
  threatSlotClaimer: string | null; // unit uid
  forageSlotFrozen: boolean;
  threatSlotFrozen: boolean;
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

export interface GameState {
  seed: number;
  generation: number;
  biomassGoal: number;
  initiative: PlayerId;
  activePlayer: PlayerId;
  firstPassedThisGen: PlayerId | null;
  players: Record<PlayerId, PlayerState>;
  activeNiches: NicheInstance[];
  activeWeather: ActiveWeather | null;
  forecastWeather: ActiveWeather | null;
  adaptations: ActiveAdaptation[];
  nicheSealedThisGen: boolean;
  winner: PlayerId | 'draw' | null;
  telemetry: SimTelemetry;
}

export interface BiomeDeckDef {
  id: string;
  name: string;
  aspects: [Aspect, Aspect];
  pack1: string[]; // 12 cards
  pack2: string[]; // 12 cards
  pack3: string[]; // 12 cards
}
