export type Aspect = 'V' | 'A' | 'Q' | 'F' | 'U';

export type SuccessionTier = 1 | 2 | 3;

export type CardKind = 'Plant' | 'Prey' | 'Predator' | 'Event' | 'Weather' | 'Adaptation';

export type Keyword =
  | 'Abundant 2'
  | 'Abundant 3'
  | 'Decompose'
  | 'Retain'
  | 'Invasive'
  | 'Drift'
  | 'Lurk'
  | 'Drought-Adapted'
  | 'Hardy';

export type FoodRequirement =
  | { kind: 'none' }
  | { kind: 'plant'; count: number; aspectChoices: Aspect[]; eachAspect?: Aspect[] }
  | { kind: 'prey'; count: number; aspectChoices: Aspect[]; eachAspect?: Aspect[] }
  | { kind: 'invasive_opponent_prey' };

export type PlayPrereq =
  | { kind: 'none' }
  | { kind: 'min_healthy_plants'; count: number }
  | { kind: 'healthy_creature'; creatureKind: 'Prey' | 'Predator' | 'Any'; aspects: Aspect[] };

export interface CardDefinition {
  id: string;
  name: string;
  kind: CardKind;
  aspects: Aspect[];
  tier: SuccessionTier;
  manaCost: number;
  aspectPips: Aspect[]; // Each pip requires 1 mana of that Aspect (or 'any_of' handled by pipChoices)
  anyOfPip?: Aspect[]; // Optional single pip satisfied by any aspect in this list (e.g. Q or U)
  biomass: number;
  forage?: number;
  threat?: number;
  supportCapacity?: number; // Default 1 for Plants & Prey
  manaOutput?: number; // Default 1 for Plants
  foodReq: FoodRequirement;
  playPrereq: PlayPrereq;
  keywords: Keyword[];
  reqLabel: string;
  rulesText: string;
  canExertAbility?: boolean;
  exertAbilityLabel?: string;
  altExertCost?: { creatureKind: 'Predator' | 'Prey'; aspects: Aspect[]; discount: number; mandatory?: boolean };
  isToken?: boolean;
}

export interface BoardOrganism {
  uid: string;
  defId: string;
  owner: PlayerId;
  stressed: boolean;
  exerted: boolean;
  hardyUsedThisGen: boolean;
  bonusBiomass: number; // Permanent evolution counters
  tempBiomass: number; // Until Census
  tempForage: number; // Until Dusk
  tempThreat: number; // Until Dusk
  doubleThreatThisDusk?: boolean;
  location: OrganismLocation;
  faceDown?: boolean; // For Lurk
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
  requiresPreyPresent?: boolean;
  protected?: boolean; // Cannot be Stressed
  hazardLosersStress?: boolean; // Losing creatures here become Stressed at Dusk
  threatCountsAsForage?: boolean;
  immuneToScare?: boolean;
  immuneToEvents?: boolean;
  canDisplaceHigherThreat?: boolean;
}

export interface NicheDef {
  id: string;
  name: string;
  epoch: 1 | 2 | 3;
  bountyLabel: string;
  bountyKey:
    | 'extra_plant_and_draw'
    | 'cleanse_2_refresh_1'
    | 'claim_alpine_refuge'
    | 'evolve_3_and_draw'
    | 'recruit_megafauna_6'
    | 'recruit_leviathan_7';
  slots: NicheSlotDef[];
}

export interface BiologistDef {
  id: 'aris' | 'mara';
  name: string;
  title: string;
  aspects: Aspect[];
  tagline: string;
  stages: [string, string, string];
}

export type PlayerId = 'p1' | 'p2';

export interface PlayerState {
  id: PlayerId;
  name: string;
  biologistId: BiologistDef['id'];
  successionStage: 1 | 2 | 3; // Starts at 1
  pack2: string[]; // Card defIds waiting in Pack II
  pack3: string[]; // Card defIds waiting in Pack III
  drawPile: string[];
  hand: string[];
  discardPile: string[];
  decomposedPile: string[];
  board: BoardOrganism[];
  plantsPlayedThisGen: number;
  maxPlantsThisGen: number;
  bonusMana: Record<Aspect | 'C', number>; // Temporary extra mana this Gen (e.g. Flash Heat / Solis Stage I)
  passed: boolean;
  biologistStage1UsedThisGen: boolean;
  biologistStage2UsedThisGen: boolean;
  duskPeekNote?: string;
}

export type Phase = 'dawn_choice' | 'daylight' | 'dusk_drift' | 'game_over';

export interface ActiveWeather {
  defId: string;
  owner: PlayerId;
  name: string;
}

export interface GameLogEntry {
  gen: number;
  phase: string;
  text: string;
}

export type ActionEventKind =
  | 'play_plant'
  | 'play_barren_soil'
  | 'play_creature'
  | 'cast_force'
  | 'contest_niche'
  | 'drift'
  | 'lurk'
  | 'ability'
  | 'biologist'
  | 'hard_pass'
  | 'dawn_advance'
  | 'assign_drift';

export interface ActionEvent {
  seq: number;
  gen: number;
  player: PlayerId;
  kind: ActionEventKind;
  defId?: string;
  isHiddenLurk?: boolean;
  verb: string;
  title: string;
  subtitle: string;
  nicheId?: string;
  slotId?: string;
  affectedUids?: string[];
  stressedUids?: string[];
}

export interface DuskRevealEvent {
  owner: PlayerId;
  defId: string;
  kind: 'lurk_flip' | 'drift_drop';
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
  slotLabel: string;
  forage: number;
  threat: number;
  stressedAfter: boolean;
  stressReason?: string;
}

export interface DuskNicheSideReport {
  forage: number;
  threat: number;
  unshieldedThreat: number;
  effectiveForage: number;
  overwhelmed: boolean;
  units: DuskNicheUnitSummary[];
}

export interface DuskNicheReport {
  nicheId: string;
  nicheName: string;
  bountyLabel: string;
  winner: PlayerId | null;
  outcomeText: string;
  bountySummary?: string;
  p1: DuskNicheSideReport;
  p2: DuskNicheSideReport;
}

export interface DuskDawnFeedingEvent {
  owner: PlayerId;
  defId: string;
  name: string;
  kind: 'starved' | 'recovered';
  text: string;
}

export interface DuskReport {
  generation: number;
  reveals: DuskRevealEvent[];
  weatherEvents: string[];
  niches: DuskNicheReport[];
  census: {
    p1Biomass: number;
    p2Biomass: number;
    biomassGoal: number;
    winner: PlayerId | null;
    winReason: string | null;
    tiedSuddenDeath?: boolean;
  };
  dawnFeedingEvents: DuskDawnFeedingEvent[];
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
  dawnConfirmed: Record<PlayerId, boolean>;
  nicheDecks: {
    epoch1: string[];
    epoch2: string[];
    epoch3: string[];
  };
  activeNiches: string[]; // NicheDef ids for current Gen
  activeWeather: ActiveWeather[];
  winner: PlayerId | null;
  winReason: string | null;
  log: GameLogEntry[];
  actionSeq?: number;
  lastActionEvent?: ActionEvent;
  lastDuskReport?: DuskReport;
}

export type GameAction =
  | { type: 'DAWN_ADVANCE'; player: PlayerId; advanceSuccession: boolean }
  | { type: 'PLAY_PLANT'; player: PlayerId; handIndex: number }
  | { type: 'PLAY_BARREN_SOIL'; player: PlayerId }
  | { type: 'PLAY_CREATURE'; player: PlayerId; handIndex: number }
  | {
      type: 'CAST_FORCE';
      player: PlayerId;
      handIndex: number;
      targetUid?: string;
      secondTargetUid?: string;
      altExertUid?: string;
      moveToNicheId?: string;
      moveToSlotId?: string;
    }
  | { type: 'ACTIVATE_ABILITY'; player: PlayerId; sourceUid: string; targetUid?: string }
  | { type: 'BIOLOGIST_ACTION'; player: PlayerId; targetUid?: string; moveToNicheId?: string; moveToSlotId?: string }
  | { type: 'CONTEST_NICHE'; player: PlayerId; creatureUid: string; nicheId: string; slotId: string; useDrift?: boolean; useLurk?: boolean }
  | { type: 'HARD_PASS'; player: PlayerId }
  | { type: 'ASSIGN_DRIFT'; player: PlayerId; assignments: Record<string, { nicheId: string; slotId: string }> };

export interface NichePlayerScore {
  forage: number;
  threat: number;
  unshieldedThreat: number;
  effectiveForage: number;
  overwhelmed: boolean;
  unitUids: string[];
}

export interface NicheEvaluation {
  nicheId: string;
  p1: NichePlayerScore;
  p2: NichePlayerScore;
  winner: PlayerId | null;
}
