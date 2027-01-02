export type Aspect = 'V' | 'A' | 'Q' | 'F' | 'U';

export type SuccessionTier = 1 | 2 | 3;

export type CardKind = 'Plant' | 'Prey' | 'Predator' | 'Event' | 'Weather' | 'Adaptation';

export type Keyword =
  | 'Symbiosis'
  | 'Fierce'
  | 'Drift'
  | 'Braced 1'
  | 'Braced 2'
  | 'Braced 3'
  | 'Swift'
  | 'Ambush'
  | 'Pack'
  | 'Nomadic'
  | 'Abundant'
  | 'Abundant 2'
  | 'Abundant 3'
  | 'Invasive'
  | 'Weathered'
  | 'Gorge 1'
  | 'Gorge 2'
  | 'Scavenge'
  | 'Displace'
  | 'Apex Displace'
  | 'Lingering'
  | 'Perish'
  | 'Saprophyte'
  | 'Prune'
  | 'ShelterOnly';

export type FoodRequirement =
  | { kind: 'none' }
  | { kind: 'plant'; count: number; aspectChoices: Aspect[]; aspectCount?: number; eachAspect?: Aspect[] }
  | { kind: 'prey'; count: number; aspectChoices: Aspect[]; aspectCount?: number; eachAspect?: Aspect[] }
  | { kind: 'invasive_opponent_prey' }
  | { kind: 'invasive_opponent_plant' };

export type PlayPrereq =
  | { kind: 'none' }
  | { kind: 'min_healthy_plants'; count: number }
  | { kind: 'min_healthy_prey'; count: number }
  | { kind: 'healthy_creature'; creatureKind: 'Prey' | 'Predator' | 'Any'; aspects: Aspect[] };

export interface CardDefinition {
  id: string;
  name: string;
  kind: CardKind;
  aspects: Aspect[];
  tier: SuccessionTier;
  manaCost: number;
  aspectPips: Aspect[];
  anyOfPip?: Aspect[];
  /** Multiple flexible pips (e.g. [['Q','U']]) */
  anyOfPips?: Aspect[][];
  /** Rare direct/engine Biomass indicator (0 for normal Creatures; scoring happens interactively!) */
  biomass: number;
  forage?: number;
  threat?: number;
  /** Defensive Threat / Ward contributed by Verdant guardian predators (e.g. Canopy Owl, Silverback Guardian, Timberline Grizzly) */
  defensiveThreat?: number;
  supportCapacity?: number; // 1 standard, 2 for Abundant
  manaOutput?: number; // Default 1 for Plants
  /** Special Flora Energy aspect mapping ('STAR' = any Aspect, 'MIX_VC' = 1V+1C, 'MIX_UC' = 1U+1C) */
  energyOutputMode?: 'STAR' | 'MIX_VC' | 'MIX_UC';
  /** Special Flora/Prey Socket aspect mapping ('STAR' = any Aspect) */
  socketAspectMode?: 'STAR';
  entersExerted?: boolean; // Tempo cost on Megaflora / Dual Flora / Abundant Flora
  foodReq: FoodRequirement;
  playPrereq: PlayPrereq;
  keywords: Keyword[];
  reqLabel: string;
  rulesText: string;
  canExertAbility?: boolean;
  exertAbilityLabel?: string;
  altExertCost?: { creatureKind: 'Predator' | 'Prey'; aspects: Aspect[]; discount: number; mandatory?: boolean };
  /** Optional modal choices for Events */
  modalLabels?: string[];
  isSignatureFor?: BiologistId;
  isToken?: boolean;
  isWanderingToken?: boolean;
}

export interface BoardOrganism {
  uid: string;
  defId: string;
  owner: PlayerId;
  /** Physical Food-Chain links: board UIDs of host Plant(s)/Prey this organism is docked onto */
  hostUids: string[];
  /** True when any card from hand was played face-down as Peat (+1E, 0 Sockets) or Fodder (0E, 1 Neutral Socket) */
  isWasteland?: boolean;
  /** Distinguishes face-down Pitch Flora: 'peat' (+1E, 0S) vs 'fodder' (0E, 1 Neutral Socket) */
  pitchKind?: 'peat' | 'fodder';
  /** True for Spore-Crown Stag's Perish Umbral Soil (+1U · 1U Socket) */
  isUmbralSoil?: boolean;
  /** Reclaimed Soil aspect from Root Reclamation / Mycorrhizal Bloom (+1 Aspect · 1 Aspect Socket) */
  reclaimedAspect?: Aspect;
  /** True for ephemeral 1-Generation Wandering Predator tokens (0 Sockets, vanishes after Dusk) */
  isWanderingToken?: boolean;
  /** Generation number when this organism entered play (used for Swift +1F entry burst!) */
  enteredGen?: number;
  /** True when an Ambush card was played face-down straight from hand into a Niche */
  ambushedFromHand?: boolean;
  /** Summoning Sickness: Creature cannot Contest, Drift, or use Exert abilities until next Dawn (bypassed by Swift / Ambush / Wandering) */
  acclimating?: boolean;
  /** Temporary Braced X Threat-shield granted for this Generation */
  tempBraced?: number;
  /** Plant Trap: Parched Plant becomes Stressed immediately if Exerted this Generation! */
  parched?: boolean;
  /** Frozen Flora (Glacier Seal): cannot produce Energy this Generation */
  frozenThisGen?: boolean;
  /** Dusk Stress Persistence: skips the immediate Dawn so Creature stays Stressed for 1 full Generation! */
  duskStressedSkipNextDawn?: boolean;
  /** On-Board Invasive Parasite: sits on `owner`'s board clogging a host socket, while curse/drain pays out to `parasiteFor`! */
  parasiteFor?: PlayerId;
  /** Per-Gen once-only trigger guards */
  cuckooTriggeredThisGen?: boolean;
  flytrapTriggeredThisGen?: boolean;
  abilityUsedThisGen?: boolean;
  migratedThisGen?: boolean;
  stressed: boolean;
  exerted: boolean;
  hardyUsedThisGen?: boolean;
  tempForage: number; // Until Dusk
  tempThreat: number; // Until Dusk
  tempClashThreat?: number; // Clash-only Threat bonus
  tempClashStress?: boolean; // Clash-win stresses defeated Predator
  tempDoubleForage?: boolean; // Overgrowth Cataclysm
  tempForageFloorZeroPenalty?: number; // Sunbreak Surge Mode 3 (-2F, min 0)
  tempForageFloorOnePenalty?: number; // Ebb and Flow / Glacial Avalanche (-XF, min 1)
  tempDrift?: boolean; // Granted Drift until Dusk
  tempNomadic?: boolean; // Granted Nomadic until Dusk
  tempPack?: boolean; // Granted Pack until Dusk
  doubleThreatThisDusk?: boolean;
  location: OrganismLocation;
  faceDown?: boolean; // For Ambush in Niche
  driftChosenNicheId?: string | null; // Chosen at Dusk
}

export type OrganismLocation =
  | { zone: 'home' }
  | { zone: 'drift' }
  | { zone: 'niche'; nicheId: string; slotId: string };

export interface NicheSlotDef {
  id: string;
  label: string;
  role: 'Prey' | 'Predator' | 'Any';
  max: number;
  bonusForage?: number;
  bonusThreat?: number;
  /** Home-field bonus Forage for matching Aspects (e.g. The Timber Pond Dam Crest) */
  aspectBonusForage?: { aspects: Aspect[]; bonus: number };
  protected?: boolean;
  hazardLosersStress?: boolean;
  immuneToScare?: boolean;
}

export type NicheTier =
  | 'early_g2'
  | 'early_g3'
  | 'early_g4'
  | 'mid_primary'
  | 'mid_utility'
  | 'climax_primary'
  | 'climax_utility'
  | 'constructed';

export type NicheBountyKey =
  | 'biomass_only'
  | 'bonus_energy_1'
  | 'bonus_draw_1'
  | 'momentum_boon_g3'
  | 'rummage_1_impulse_g3'
  | 'scout_1_bank_1c'
  | 'cleanse_1_or_scout_1'
  | 'draw_1'
  | 'cleanse_1_scout_1'
  | 'gain_fodder'
  | 'wandering_pred_2t'
  | 'seize_initiative_draw_1'
  | 'fodder_or_peat'
  | 'wandering_pred_3t'
  | 'reclaim_discard'
  | 'scout_2_draw_1_trailing_cleanse'
  | 'bank_2c_flush';

export interface NicheDef {
  id: string;
  name: string;
  epoch: 1 | 2 | 3;
  nicheTier: NicheTier;
  biomassPool: number; // Permanent Biomass awarded to Niche Harvester winner!
  bountyLabel: string;
  bountyKey: NicheBountyKey;
  isConstructed?: boolean;
  slots: NicheSlotDef[];
}

export type BiologistId =
  | 'aris_solis'
  | 'mara_vance'
  | 'prof_bramble'
  | 'tariq_al_rifai'
  | 'katya_voronova'
  | 'nadiya_okafor'
  | 'linnea_frost'
  | 'layla_kouri'
  | 'anara_baatar'
  | 'henrik_solberg';

export type BiologistSingleUseShape = 'paid_unlock' | 'pure_burst' | 'zero_cost_prereq' | 'unshackled';

export interface BiologistDef {
  id: BiologistId;
  biomeId: string;
  biomeName: string;
  name: string;
  title: string;
  aspects: [Aspect, Aspect];
  sigil: string;
  portraitSrc: string;
  portraitFocus: string;
  tagline: string;
  /** 1 Permanent Base Passive (strictly static/triggered) */
  basePassive: {
    name: string;
    text: string;
  };
  /** 1 Single-Use Activated Ability (once per match, full Daylight Action) */
  singleUse: {
    name: string;
    shape: BiologistSingleUseShape;
    cost: number;
    pips: (Aspect | Aspect[])[];
    buttonLabel: string;
    prereqLabel: string;
    text: string;
  };
  /** 1 Signature Card (Guaranteed Evolution Draw on Gen 3 or Gen 6 Dawn) */
  signatureCardId: string;
  signaturePack: 2 | 3;
}

export type PlayerId = 'p1' | 'p2';

export interface PlayerState {
  id: PlayerId;
  name: string;
  biologistId: BiologistId;
  /** True once this Biologist's Guaranteed Evolution Signature Card has been delivered */
  signatureDelivered?: boolean;
  /** Permanent accumulated Biomass Victory Points (first to biomassGoal wins at Census!) */
  biomass: number;
  /** Current Evolution Epoch (1 = Pioneer, 2 = Thriving, 3 = Apex; Dawn Draw 1 -> 2 + Guaranteed Evolution Card!) */
  epoch: 1 | 2 | 3;
  pack2: string[];
  pack3: string[];
  drawPile: string[];
  hand: string[];
  discardPile: string[];
  board: BoardOrganism[];
  plantsPlayedThisGen: number;
  maxPlantsThisGen: number;
  /** Bonus cards drawn on top of Dawn Draw (e.g. from winning Dusk Draw Bounties!) */
  pendingBonusDawnDraw: number;
  /** Banked Colorless Energy carried from Dusk rewards into the next Generation's Daylight */
  pendingBonusDawnMana?: number;
  /** Banked Aspect-specific Energy carried into next Dawn (e.g. Pollen Bloom +1V) */
  pendingBonusDawnAspectMana?: Partial<Record<Aspect, number>>;
  /** True right after evolving (Gen 3 & Gen 6) until the player takes or skips their free Evolution Rummage */
  pendingEvolutionRummage?: boolean;
  bonusMana: Record<Aspect | 'C', number>;
  passed: boolean;
  /** DL-026 Biologist state */
  biologistSingleUseSpent: boolean;
  biologistUnlocked: boolean;
  biologistBaseUsedThisGen: boolean;
  friendlyFloraStressedThisGen: boolean;
  ambushRevealedThisMatch: number;
  weatherActionsThisMatch: number;
  ambushDiscountUsedThisGen: boolean;
  nadiyaDoubleDriftUsedThisGen: boolean;
  /** v1.5 Core Set per-Gen / Niche bounty state */
  pendingMomentumBoonGen?: number;
  momentumBoonUsedThisGen?: boolean;
  impulseCardId?: string | null;
  impulseExpiresGen?: number;
  pendingWanderingPredatorThreat?: number;
  pendingSeizeInitiative?: boolean;
  committedToCurrentsThisGen?: boolean;
  creatureDiedOrOverwhelmedThisGen?: boolean;
  predatorGlobalTempThreat?: number;
  scorchedChargeUids?: string[];
  mycorrhizalBloomNicheIds?: string[];
  whalesFallInterceptionPending?: boolean;
  swiftReplayCardId?: string | null;
  springSunshowerDiscountUsed?: boolean;
  altaiTriggeredThisGen?: boolean;
  wildebeestTriggeredThisGen?: boolean;
  mooseUsedThisGen?: boolean;
  duskPeekNote?: string;
  /** Telemetry counters incremented on Discard->Draw reshuffle & card draws for tactile UI animations */
  lastReshuffleSeq?: number;
  lastDrawSeq?: number;
  lastDrawCount?: number;
}

export type Phase = 'daylight' | 'dusk_drift' | 'game_over';

export interface ActiveWeather {
  defId: string;
  owner: PlayerId;
  name: string;
  /** True once this Weather has been active at Dawn (including Forecast rollovers). Fades after Dusk unless made to Linger. */
  activeAtDawn: boolean;
  /** True once extended via Linger (or printed with Lingering). Cannot Linger again; always fades once activeAtDawn (or immediately if native). */
  lingering?: boolean;
  /** True on the Daylight turn Linger was applied so tonight's Dusk fade is skipped (holding back any Forecast) before fading next Dusk. */
  lingeredTonight?: boolean;
  /** UI/legacy convenience mirror: 2 if staying past tonight's Dusk, 1 if fading after tonight's Dusk. */
  turnsRemaining: number;
}

export interface ActiveAdaptation {
  uid: string;
  defId: string;
  owner: PlayerId;
  name: string;
  usedThisGen?: boolean;
}

export interface ConstructedNicheLink {
  nicheId: string;
  owner: PlayerId;
  sourceUid: string;
}

export interface GameLogEntry {
  gen: number;
  phase: string;
  text: string;
}

export type ActionEventKind =
  | 'play_plant'
  | 'play_wasteland'
  | 'play_creature'
  | 'cast_force'
  | 'contest_niche'
  | 'drift'
  | 'ambush'
  | 'migrate'
  | 'ability'
  | 'biologist'
  | 'hard_pass'
  | 'assign_drift'
  | 'rummage';

export interface ActionEvent {
  seq: number;
  gen: number;
  player: PlayerId;
  kind: ActionEventKind;
  defId?: string;
  isHiddenAmbush?: boolean;
  isFaceDownWasteland?: boolean;
  verb: string;
  title: string;
  subtitle: string;
  nicheId?: string;
  slotId?: string;
  affectedUids?: string[];
  stressedUids?: string[];
  biomassDelta?: { player: PlayerId; amount: number; reason: string };
}

export interface DuskRevealEvent {
  owner: PlayerId;
  defId: string;
  kind: 'ambush_flip' | 'drift_drop';
  nicheId: string;
  nicheName: string;
  slotLabel: string;
  note?: string;
}

export interface DuskNicheUnitSummary {
  uid: string;
  defId: string;
  name: string;
  kind: 'Prey' | 'Predator';
  slotId: string;
  slotLabel: string;
  forage: number;
  threat: number;
  initialForage: number;
  initialThreat: number;
  wasFaceDown?: boolean;
  wasDrifting?: boolean;
  immuneToScare?: boolean;
  protectedSlot?: boolean;
  stressedBeforeEval?: boolean;
  stressedAfter: boolean;
  stressReason?: string;
}

export type NicheCombatStep =
  | {
      type: 'ambush_flip';
      owner: PlayerId;
      uid: string;
      defId: string;
      name: string;
      slotLabel: string;
      targetUid?: string;
      targetDefId?: string;
      targetOwner?: PlayerId;
      forageDelta?: number;
      stressedTarget?: boolean;
      hardyBlocked?: boolean;
      bonusDawnDraw?: number;
      note?: string;
    }
  | {
      type: 'drift_drop';
      owner: PlayerId;
      uid: string;
      defId: string;
      name: string;
      slotLabel: string;
      targetUid?: string;
      targetDefId?: string;
      targetOwner?: PlayerId;
      stressedTarget?: boolean;
      hardyBlocked?: boolean;
      note?: string;
    }
  | {
      type: 'weather_hit';
      weatherDefId: string;
      weatherName: string;
      weatherOwner: PlayerId;
      targetUid: string;
      targetDefId: string;
      targetOwner: PlayerId;
      stressed: boolean;
      diedToFodder?: boolean;
      hardyBlocked?: boolean;
      note: string;
    }
  | {
      type: 'prey_forage';
      owner: PlayerId;
      uid: string;
      defId: string;
      name: string;
      slotLabel: string;
      baseForage: number;
      tempForage: number;
      slotBonus: number;
      weatherBonus: number;
      rawForage?: number;
      scarePenalty?: number;
      totalForageAdded: number;
      newSideForage: number;
      immuneToScare: boolean;
    }
  | {
      type: 'predator_threat';
      owner: PlayerId;
      uid: string;
      defId: string;
      name: string;
      slotLabel: string;
      baseThreat: number;
      tempThreat: number;
      slotBonus: number;
      doubled: boolean;
      totalThreatAdded: number;
      newSideThreat: number;
    }
  | {
      type: 'predator_clash';
      p1Threat: number;
      p2Threat: number;
      canceledThreat: number;
      /** P1's breakthrough Threat sweeping across each of P2's Prey */
      p1Unshielded: number;
      /** P2's breakthrough Threat sweeping across each of P1's Prey */
      p2Unshielded: number;
      /** Optional clash-dominance Stress */
      clashStress?: {
        attacker: PlayerId;
        defender: PlayerId;
        targetUid: string;
        targetName: string;
        stressed: boolean;
        diedToFodder?: boolean;
        hardyBlocked?: boolean;
        reason: string;
      };
    }
  | {
      type: 'scare_strike';
      attacker: PlayerId;
      defender: PlayerId;
      scareAmount: number;
      forageBefore: number;
      forageAfter: number;
      immuneForage: number;
      overwhelmed: boolean;
      affectedPrey: Array<{
        uid: string;
        defId: string;
        name: string;
        forageBefore: number;
        forageAfter: number;
        overwhelmed: boolean;
        immune?: boolean;
        bracedBlocked?: number;
      }>;
    }
  | {
      type: 'prey_hunted';
      owner: PlayerId;
      hunter: PlayerId;
      uid: string;
      defId: string;
      name: string;
      stressed: boolean;
      diedToFodder?: boolean;
      hardyBlocked?: boolean;
      jellyShielded?: boolean;
      isHazard?: boolean;
      reason: string;
    }
  | {
      type: 'hunt_bounty';
      owner: PlayerId;
      amount: number;
      overwhelmedCount: number;
      sidewinderBonus: number;
      arisEpoch3Bonus: number;
      polarBearBonus?: number;
      sourceUids: string[];
      reason: string;
    }
  | {
      type: 'niche_verdict';
      winner: PlayerId | null;
      p1EffectiveForage: number;
      p2EffectiveForage: number;
      tiebreakerUsed: boolean;
      biomassAwarded: number;
      biomassPool: number;
      margin: number;
      p1PoolHarvest: number;
      p2PoolHarvest: number;
      p1MarginSweep: number;
      p2MarginSweep: number;
      p1SharedGrazing: number;
      p2SharedGrazing: number;
      unharvestedPool: number;
      utilityNote?: string;
      bonusPayouts: Array<{
        owner: PlayerId;
        label: string;
        amount: number;
        isSiphon?: boolean;
        isGorge?: boolean;
        isScavenge?: boolean;
        sourceUid?: string;
        sourceDefId?: string;
      }>;
      outcomeText: string;
    };

export interface DuskNicheSideReport {
  forage: number;
  threat: number;
  unshieldedThreat: number;
  effectiveForage: number;
  overwhelmed: boolean;
  huntBountyBio: number;
  poolHarvest: number;
  marginSweepBio: number;
  sharedGrazingBio: number;
  gorgeBio: number;
  scavengeBio: number;
  units: DuskNicheUnitSummary[];
}

export interface DuskNicheReport {
  nicheId: string;
  nicheName: string;
  biomassPool: number;
  bountyLabel: string;
  winner: PlayerId | null;
  margin: number;
  unharvestedPool: number;
  outcomeText: string;
  bountySummary?: string;
  p1: DuskNicheSideReport;
  p2: DuskNicheSideReport;
  combatSteps: NicheCombatStep[];
}

export interface DuskBiomassGain {
  player: PlayerId;
  amount: number;
  source: string;
}

export interface DuskDawnEvent {
  owner: PlayerId;
  defId?: string;
  kind: 'evolved' | 'relinked' | 'dormant' | 'regrew';
  text: string;
}

export interface PlayerDawnSummary {
  evolvedToEpoch?: 2 | 3;
  previousAbilityName?: string;
  newAbilityName?: string;
  newAbilityText?: string;
  newRefillCap: number;
  guaranteedPackCardId?: string;
  isSignatureDraw?: boolean;
  packCardIdsAdded: string[];
  cardsDrawnCount: number;
  didReshuffleDiscard: boolean;
  evolutionRummageAvailable?: boolean;
  bankedEnergyArrived: number;
  regrownPlantUids: string[];
  clearedAcclimatingUids: string[];
}

export interface DuskReport {
  generation: number;
  reveals: DuskRevealEvent[];
  weatherEvents: string[];
  niches: DuskNicheReport[];
  biomassGains: DuskBiomassGain[];
  census: {
    p1Biomass: number;
    p2Biomass: number;
    p1Delta: number;
    p2Delta: number;
    biomassGoal: number;
    winner: PlayerId | null;
    winReason: string | null;
    tiedSuddenDeath?: boolean;
  };
  dawnEvents: DuskDawnEvent[];
  dawnByPlayer?: Record<PlayerId, PlayerDawnSummary>;
}

export interface GameHistoryEntry {
  seq: number;
  gen: number;
  epoch: 1 | 2 | 3;
  phaseBefore: Phase;
  phaseAfter: Phase;
  player: PlayerId;
  actorName: string;
  actionType: GameAction['type'];
  cardId?: string;
  cardName?: string;
  nicheId?: string;
  slotId?: string;
  targetName?: string;
  manaPaid?: { plants: string[]; bonus: Array<Aspect | 'C'> };
  rawAction: GameAction;
  verb: string;
  summary: string;
  logLines: string[];
  p1Bio: number;
  p2Bio: number;
  p1BioDelta: number;
  p2BioDelta: number;
  p1HandCount: number;
  p2HandCount: number;
  p1BoardCount: number;
  p2BoardCount: number;
  triggeredDuskGen?: number;
}

export interface GameState {
  version: number;
  seed: number;
  generation: number;
  phase: Phase;
  biomassGoal: number;
  initiative: PlayerId;
  activePlayer: PlayerId;
  firstPassedThisGen: PlayerId | null;
  players: Record<PlayerId, PlayerState>;
  /** DL-023 Core Set Tiered Utility Niche Sub-Decks */
  nicheDecks: {
    early_g2: string[];
    early_g3: string[];
    early_g4: string[];
    mid_utility: string[];
    climax_utility: string[];
  };
  activeNiches: string[];
  /** Ephemeral temporary niches (e.g. Overgrowth Cataclysm's 4B Sunlit Glade) */
  temporaryNiches?: Record<string, NicheDef>;
  /** Temporary per-Niche Biomass pool reductions (e.g. Still of Winter -1B) */
  nichePoolReductions?: Record<string, number>;
  /** Max 1 Active Global Weather (Dawn-Fade + Lingering) */
  activeWeather: ActiveWeather[];
  /** Incoming Weather Front queued when casting Weather into an active storm — rolls in at next Dawn! */
  forecastWeather?: ActiveWeather | null;
  /** Permanent global/board Adaptations */
  activeAdaptations: ActiveAdaptation[];
  /** Ecosystem-engineered Constructed Niches (Dam-Building Beaver / Channel-Carving Hippo -> Timber Pond) */
  constructedNiches: ConstructedNicheLink[];
  /** Niches sealed against further commits this Gen (Glacier Seal / Calving Glacier) */
  lockedNiches: string[];
  /** Individual Named Slots sealed this Gen ("nicheId:slotId") */
  lockedSlots: string[];
  winner: PlayerId | null;
  winReason: string | null;
  log: GameLogEntry[];
  actionSeq?: number;
  actionHistory?: GameHistoryEntry[];
  lastActionEvent?: ActionEvent;
  lastDuskReport?: DuskReport;
}

export interface ExplicitManaPayment {
  plantUids: string[];
  bonusAspects: Array<Aspect | 'C'>;
}

export type GameAction =
  | { type: 'PLAY_PLANT'; player: PlayerId; handIndex: number; manaPayment?: ExplicitManaPayment }
  | { type: 'PLAY_WASTELAND'; player: PlayerId; handIndex: number; pitchKind?: 'peat' | 'fodder' }
  | {
      type: 'PLAY_CREATURE';
      player: PlayerId;
      handIndex: number;
      hostUids?: string[];
      displaceUid?: string;
      outcompeteUid?: string;
      manaPayment?: ExplicitManaPayment;
    }
  | {
      type: 'AMBUSH_FROM_HAND';
      player: PlayerId;
      handIndex: number;
      nicheId: string;
      slotId: string;
      hostUids?: string[];
      manaPayment?: ExplicitManaPayment;
    }
  | { type: 'MIGRATE_CREATURE'; player: PlayerId; creatureUid: string; hostUids?: string[] }
  | {
      type: 'CAST_FORCE';
      player: PlayerId;
      handIndex: number;
      mode?: number;
      mode2?: number;
      targetUid?: string;
      secondTargetUid?: string;
      targetNicheId?: string;
      targetSlotId?: string;
      altExertUid?: string;
      decomposeUid?: string;
      thermalBurstFloraUid?: string;
      manaPayment?: ExplicitManaPayment;
    }
  | { type: 'ACTIVATE_ABILITY'; player: PlayerId; sourceUid: string; targetUid?: string; mode?: number }
  | {
      type: 'BIOLOGIST_ACTION';
      player: PlayerId;
      mode?: number;
      targetUid?: string;
      secondTargetUid?: string;
      floraUid?: string;
      discardHandIndex?: number;
      weatherCardId?: string;
      weatherSource?: 'hand' | 'discard';
      manaPayment?: ExplicitManaPayment;
    }
  | { type: 'PRUNE_INVASIVE'; player: PlayerId; parasiteUid: string; manaPayment?: ExplicitManaPayment }
  | { type: 'CONTEST_NICHE'; player: PlayerId; creatureUid: string; nicheId: string; slotId: string; useDrift?: boolean }
  | { type: 'EVOLUTION_RUMMAGE'; player: PlayerId; discardHandIndex: number | null }
  | { type: 'HARD_PASS'; player: PlayerId }
  | { type: 'ASSIGN_DRIFT'; player: PlayerId; assignments: Record<string, { nicheId: string; slotId: string }> };

export interface NichePreyEval {
  uid: string;
  rawForage: number;
  effectiveForage: number;
  scareApplied: number;
  overwhelmed: boolean;
  immuneToScare: boolean;
  bracedBlocked?: number;
}

export interface NichePlayerScore {
  forage: number;
  threat: number;
  unshieldedThreat: number;
  effectiveForage: number;
  overwhelmed: boolean;
  overwhelmedPreyCount: number;
  preyBreakdowns: Record<string, NichePreyEval>;
  unitUids: string[];
  poolHarvest: number;
  marginSweepBio: number;
  sharedGrazingBio: number;
  gorgeBio: number;
  scavengeBio: number;
}

export interface NicheEvaluation {
  nicheId: string;
  p1: NichePlayerScore;
  p2: NichePlayerScore;
  winner: PlayerId | null;
  margin: number;
  unharvestedPool: number;
}
