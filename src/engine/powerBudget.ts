import { CARDS, STARTER_DECKS } from './cards';
import type { CardDefinition } from './types';

/**
 * Fluid Power Budget Dictionary for Biomass Accumulators.
 *
 * Philosophy:
 * - Use as an outlier detector and shared conversion table across our multi-axis
 *   cost system (Non-Linear Mana, Aspect Pips, Food Sockets, Play Prereqs, Pack Tier).
 * - Healthy cards live within roughly ±15% of 0% delta; synergy/combo cards can
 *   sit further out intentionally, as long as we know *why*.
 * - All weights live in POWER_BUDGET_CONFIG so we can tune them empirically as
 *   playtesting and AI-vs-AI winrate data evolve.
 */

export const POWER_BUDGET_CONFIG = {
  /** Tolerance bands (% delta = (value - budget) / budget) */
  bands: {
    healthyMaxPct: 12,
    outlierPct: 20,
  },

  /** Cost Side: what a card EARNS to spend based on what the player pays */
  cost: {
    /** Playing any non-Flora card costs 1 card in hand + 1 Daylight action beat */
    cardActionFloor: 1.4,
    /**
     * Non-linear mana curve: linear * M + quad * max(0, M - convexStart)^2.
     * Linear through 2M so early staples stay tight, then ramps super-linearly for 4M–7M titans!
     */
    manaLinear: 1.05,
    manaQuad: 0.11,
    manaConvexStart: 2,

    /** One-shot Events & 1-Gen Weather don't leave a permanent body on board */
    oneShotBudgetMultiplier: 0.76,

    /** Extra strict aspect pips beyond the first (e.g., AA = +1 extra, QQU = +2 extra) */
    extraStrictPip: 0.35,
    /** Requiring 2+ distinct strict aspects (e.g., Q + U) */
    multiAspectPipBonus: 0.25,

    /** Food-chain tether & socket requirements (Creatures — v0.12 2-Socket Pyramid Default!) */
    foodReq: {
      plant1: 0.25, // Rare 1-socket Rush upside
      plant2Mixed: 0.95, // Standard 1 Aspect + 1◇ Plant (can use Fodder)
      plant2: 1.35, // Strict 2 Aspect Plants (Pack III)
      prey1: 0.95, // Rare 1-Prey curve-breaker Predator
      prey2Mixed: 2.05, // Standard 1 Aspect + 1◇ Prey
      prey2: 2.6, // Strict 2 Aspect Prey (Pack III)
      eachAspectExtra: 0.3,
      invasiveOpponentPrey: 0.7,
      invasiveOpponentPlant: 0.45,
      apexDisplaceMandatory: 0.85, // Mandatory Predator sacrifice to enter play
    },

    /** Board prerequisites (Forces & Megaflora) */
    playPrereq: {
      perHealthyPlant: 0.35,
      perHealthyPrey: 0.6,
      healthyPrey: 0.85,
      healthyPredator: 1.5,
      healthyAnyCreature: 0.65,
    },

    /** Epoch Pack delay gate (unavailable in earlier Generations) */
    packTierGate: {
      1: 0.0,
      2: 0.35,
      3: 0.75,
    } as Record<1 | 2 | 3, number>,

    /** Flora (Plant / Megaflora) uses the 1/Gen Flora drop instead of Mana */
    floraBaseDrop: 1.9,
    floraPackGate: {
      1: 0.0,
      2: 0.55,
      3: 1.25,
    } as Record<1 | 2 | 3, number>,

    /** Extra mandatory activation/play costs */
    extraCosts: {
      mandatoryExertPredator: 1.25,
      mandatoryExertPrey: 0.9,
      stressOwnPlant: 1.25,
      entersExerted: 0.8,
    },
  },

  /** Value Side: what stats, keywords, and abilities SPEND from the budget */
  value: {
    foragePoint: 1.0,
    /** v0.4 AoE Threat (1T-4T scale): each Threat point both contests 1v1 Standoff AND AoE-scares every opposing Prey! */
    threatPoint: 2.05,
    /** Super-linear Apex Dominance bonus per Threat point above 2 (3T = +0.35, 4T = +0.70) */
    apexThreatBonus: 0.35,
    /** Shield-only AoE Threat defense (e.g. Territorial Hippo shields -1 AoE Scare for every friendly Prey!) */
    defensiveThreatPoint: 1.5,

    /** Creature sockets (Prey hosting Predators) */
    creatureBaseSocket: 0.35,
    /** Abundant: upgrading from 1 socket -> 2 sockets (non-stacking) */
    abundantSecondSocket: 1.1,
    /** Legacy 3rd socket penalty note (v0.3+ uses Abundant max 2) */
    legacyThirdSocket: 0.95,

    /** Plant output values */
    plantBaseMana: 1.0,
    plantExtraMana: 2.25, // Going from +1M -> +2M is huge permanent ramp
    plantBaseSocket: 0.8,
    plantDualAspectFlexibility: 0.45,

    /** Optional discount flexibility (e.g., Crushing Depth optional Exert -1M) */
    optionalAltDiscountPerMana: 0.4,

    /** Keywords (calibrated for Acclimating + Territorial 1-Predator + v0.12 2-Socket Pyramid) */
    keywords: {
      Swift: 1.05, // Bypasses Acclimating, visible on board
      Ambush: 2.0, // Bypasses Acclimating + hidden from hand + deferred docking
      Drift: 1.0, // Deferred Niche commitment at Dusk
      Hardy: 1.05, // Shrugs off first Stress each Generation
      Pack: 1.5, // Breaks 1-Predator-per-Niche territorial limit!
      Nomadic: 0.65, // Can Migrate between open Healthy Food Sockets in Daylight!
      'Drought-Hardy': 0.55, // Immune to Stressed host Plant
      Invasive: 0.85, // Enters on rival board clogging a Food Socket (cannot Contest)
      'Gorge 1': 1.45, // Capitalizer: +1 bonus Biomass above Pool cap if winning Niche & surviving (>0F)
      'Gorge 2': 3.0, // Apex Capitalizer: +2 bonus Biomass above Pool cap if winning Niche & surviving (>0F)
      Scavenge: 1.15, // Opportunist: +1 bonus Biomass above Pool cap if NOT winning Niche & surviving (>0F)
      Displace: 0.55, // Optional: Decompose friendly same-kind creature to free its sockets
      'Apex Displace': 0.0, // Mandatory Apex replacement cost credited on the Cost side
      // Flavor/structural keywords whose exact mechanical effects are valued via effect tags/sockets:
      Fierce: 0.0,
      Symbiosis: 0.0,
      Abundant: 0.0,
      'Abundant 2': 0.0,
      'Abundant 3': 0.0,
    } as Record<string, number>,
  },

  /** Reusable structured effect valuation dictionary (tune anytime!) */
  effects: {
    // Card Advantage & Intel
    draw_1: 1.55,
    draw_2: 3.25,
    bonus_dawn_draw_1: 1.35,
    scout_ambush: 0.4,

    // Mana & Refresh
    temp_mana_2: 1.7,
    stress_plant_bonus_mana_1: 0.5,
    refresh_plant_1: 0.9,
    refresh_plants_2: 1.7,
    refresh_plants_3: 2.45,
    refresh_all_other_plants: 2.65,

    // Biomass Levers (interactive scoring is the win condition!)
    direct_bio_1: 2.15,
    siphon_bio_1: 3.0, // 2-point swing (you +1, rival -1)
    conditional_win_bio_1: 1.7, // e.g., Axolotl +1 Bio when winning Niche
    conditional_siphon_win_bio_1: 2.3, // Legacy Siphon on Niche win
    hunt_bonus_bio_1: 1.25, // e.g., Sidewinder +1 extra Hunt Bio (on top of flat +1)
    hunt_bonus_bio_2: 2.25, // e.g., Polar Bear +2 extra Hunt Bio (on top of flat +1)
    climax_symbiosis_bio_1: 1.85, // Recurring +1 Bio at Dusk if feeding >=2 Prey
    fierce_first_slot_bio_1_and_1f: 2.1, // Desert Ostrich first into empty slot (+1F & +1 Bio)

    // Niche Combat, Parasites & Disruption
    immune_hazard_stress: 0.45,
    immune_scare_stress: 1.2,
    shield_allies_scare_stress: 1.1,
    reduce_incoming_scare_2: 1.5, // Musk Ox Phalanx Defensive Ring (-1 AoE Breakthrough)
    symbiosis_pair_plus_1f: 0.75, // Leafcutter Column +1F with allied Prey
    steal_forage_1_on_contest: 1.1, // Adélie Pebble Thief
    cancel_rival_slot_bonus: 1.25, // Archerfish Marksman
    pierce_protected_slots: 0.7, // Arctic Fox
    wave_wash_drag_prey: 2.3, // Orca Pod drags Sheltered rival Prey into open floor
    snap_trap_minus_2f_or_stress: 1.4, // Venus Flytrap Exert ability
    home_exert_rally_threat_1: 1.15, // Sidewinder Exert at Home: +1T to contesting Predator
    home_exert_snipe_forage_1: 1.05, // Secretary Bird / Archerfish Exert at Home: -1F rival Prey
    clash_stress_defeated_predator: 1.15, // Snow Leopard / Orca Pod Stresses defeated rival Predator
    cuckoo_stress_draw: 0.85, // Legacy Cuckoo tag
    parasite_cuckoo_exert_tax: 2.9, // On-board Parasite: clogs Plant socket + Exerting Plant gives caster +1 Dawn Draw!
    parasite_lamprey_curse: 4.5, // On-board Parasite: clogs Prey socket, -1F host Prey, +1 Siphon Bio when host Contests!
    parch_rival_plant: 1.75, // Parch rival Plant (Stresses now if Exerted, or whenever Exerted this Gen!)
    stress_rival_plant: 2.1, // Direct Stress rival Plant
    stress_rival_exposed_small_prey: 1.15, // Emperor Scorpion Fierce sting (-1F to weakest Exposed rival Prey)
    stress_rival_exposed_any: 2.35, // Diamondback active Venom Strike
    stress_rival_sheltered_any: 2.65, // Crushing Depth snaps any Sheltered organism
    outcompete_friendly_predator: 0.75, // Arid Succession: Decompose friendly Pack I-II Predator for its socket +1T
    bounce_friendly_socket_modal: 0.45, // Aquatic Succession: Riptide Shift modal bounce friendly Creature to hand
    aristocrats_decompose_discount: 0.7, // Umbral Succession: Crushing Depth optional Decompose friendly Creature (-2M)
    weather_arid_prey_plus_1f: 1.3,
    weather_sandstorm_sweep: 2.95, // Stresses all unprotected non-Arid Prey <= 2F
    weather_monsoon_flood: 3.6, // Shield >=3F Prey (-1 AoE Scare & no Hunt) + +1 Dawn Draw on win
    weather_polar_blizzard: 4.5, // Global slot bonus disable + Drift/Ambush block
    ambush_minus_2f_prey: 1.5, // Anglerfish flip trigger
    ambush_or_drift_stress_predator: 2.65, // Giant Squid Dusk trigger (Threat <= 3)
    displace_slot_or_retreat: 2.0, // Riptide Shift
    double_predator_threat_dusk: 2.6, // Sunbaked Frenzy +2 AoE Threat this Dusk
    buff_drift_ambush_plus_2: 3.1, // Abyssal Surge teamwide +2F/+1T

    // v0.3+ Parity-Break Mechanics
    construct_special_niche: 2.8, // Beaver Dam Engineer -> The Timber Pond
    lock_single_slot_modal: 1.0, // Modal bonus on Snap Freeze (Plant Parch OR Slot Freeze)
    lock_niche_slots_gen: 3.8, // Glacier Seal locks entire Niche for Gen
    global_adaptation_minor: 4.4, // Permanent Adaptation (e.g., Mycelial Bloom, Hibernation Den)
    global_adaptation_major: 5.8, // High-impact Pack III Adaptation (e.g., Cordyceps Bloom)
    early_evolution_1_gen: 3.5,
  } as const,
};

export type EffectTag = keyof typeof POWER_BUDGET_CONFIG.effects;

export type PowerBudgetConfig = {
  bands: { healthyMaxPct: number; outlierPct: number };
  cost: {
    cardActionFloor: number;
    manaLinear: number;
    manaQuad: number;
    manaConvexStart: number;
    oneShotBudgetMultiplier: number;
    extraStrictPip: number;
    multiAspectPipBonus: number;
    foodReq: {
      plant1: number;
      plant2Mixed: number;
      plant2: number;
      prey1: number;
      prey2Mixed: number;
      prey2: number;
      eachAspectExtra: number;
      invasiveOpponentPrey: number;
      invasiveOpponentPlant: number;
      apexDisplaceMandatory: number;
    };
    playPrereq: {
      perHealthyPlant: number;
      perHealthyPrey: number;
      healthyPrey: number;
      healthyPredator: number;
      healthyAnyCreature: number;
    };
    packTierGate: Record<1 | 2 | 3, number>;
    floraBaseDrop: number;
    floraPackGate: Record<1 | 2 | 3, number>;
    extraCosts: {
      mandatoryExertPredator: number;
      mandatoryExertPrey: number;
      stressOwnPlant: number;
      entersExerted: number;
    };
  };
  value: {
    foragePoint: number;
    threatPoint: number;
    apexThreatBonus: number;
    defensiveThreatPoint: number;
    creatureBaseSocket: number;
    abundantSecondSocket: number;
    legacyThirdSocket: number;
    plantBaseMana: number;
    plantExtraMana: number;
    plantBaseSocket: number;
    plantDualAspectFlexibility: number;
    optionalAltDiscountPerMana: number;
    keywords: Record<string, number>;
  };
  effects: Record<EffectTag, number>;
};

export function cloneDefaultBudgetConfig(): PowerBudgetConfig {
  return JSON.parse(JSON.stringify(POWER_BUDGET_CONFIG)) as PowerBudgetConfig;
}

export const EFFECT_TAG_LABELS: Record<EffectTag, string> = {
  draw_1: 'Draw 1 card',
  draw_2: 'Draw 2 cards',
  bonus_dawn_draw_1: '+1 Bonus Dawn Draw',
  scout_ambush: 'Scout hidden Ambush',
  temp_mana_2: '+2 Temporary Energy',
  stress_plant_bonus_mana_1: '+1 Energy when Stressed',
  refresh_plant_1: 'Refresh 1 Plant',
  refresh_plants_2: 'Refresh 2 Plants',
  refresh_plants_3: 'Refresh 3 Plants',
  refresh_all_other_plants: 'Refresh ALL Other Plants',
  direct_bio_1: '+1 Direct Biomass',
  siphon_bio_1: '+1 Siphon Biomass (Steal 1)',
  conditional_win_bio_1: '+1 Bonus Bio on Niche Win',
  conditional_siphon_win_bio_1: '+1 Siphon Bio on Niche Win',
  hunt_bonus_bio_1: '+1 Bonus Hunt Bounty Bio',
  hunt_bonus_bio_2: '+2 Bonus Hunt Bounty Bio',
  climax_symbiosis_bio_1: '+1 Dusk Symbiosis Climax Bio',
  fierce_first_slot_bio_1_and_1f: 'First into Empty Slot (+1F & +1 Bio)',
  immune_hazard_stress: 'Immune to Niche Hazard Stress',
  immune_scare_stress: 'Immune to Scare Stress',
  shield_allies_scare_stress: 'Shield Allied Prey from Scare Stress',
  reduce_incoming_scare_2: 'Reduce Incoming AoE Scare by 1',
  symbiosis_pair_plus_1f: '+1F with Allied Prey in Niche',
  steal_forage_1_on_contest: 'Steal +1F from Rival Prey on Contest',
  cancel_rival_slot_bonus: 'Cancel Rival Named Slot Forage Bonus',
  pierce_protected_slots: 'Hunts Pierce Protected Slots',
  wave_wash_drag_prey: 'Drag Sheltered Rival Prey into Niche',
  snap_trap_minus_2f_or_stress: 'Exert: -2F Rival Prey (Stress if ≤1F)',
  home_exert_rally_threat_1: 'Exert at Home: +1T to Allied Predator',
  home_exert_snipe_forage_1: 'Exert at Home: -1F to Exposed Rival Prey',
  clash_stress_defeated_predator: 'Clash Win: Stress Defeated Rival Predator',
  cuckoo_stress_draw: '+1 Dawn Draw if Host Plant Stressed',
  parasite_cuckoo_exert_tax: 'Parasite: Exerting Host Plant → +1 Dawn Draw',
  parasite_lamprey_curse: 'Parasite: Host Prey -1F & Siphon 1 Bio on Contest',
  parch_rival_plant: 'Parch Rival Plant (Exert → Stress)',
  stress_rival_plant: 'Stress Rival Plant (Snap Tether)',
  stress_rival_exposed_small_prey: 'Stress Exposed Rival Prey (≤2F)',
  stress_rival_exposed_any: 'Stress Exposed Rival Creature',
  stress_rival_sheltered_any: 'Stress Sheltered Rival Organism',
  outcompete_friendly_predator: 'Outcompete Friendly Pack I–II Predator (+1T)',
  bounce_friendly_socket_modal: 'Modal: Bounce Sheltered Ally to Hand',
  aristocrats_decompose_discount: 'Optional: Decompose Friendly Creature (-2E)',
  weather_arid_prey_plus_1f: 'Weather: Friendly Prey +1F',
  weather_sandstorm_sweep: 'Weather: Stress Weak Exposed Prey',
  weather_monsoon_flood: 'Weather: Shield ≥3F Prey & +1 Draw on Win',
  weather_polar_blizzard: 'Weather: No Slot Bonuses & No Drift/Ambush',
  ambush_minus_2f_prey: 'Ambush Flip: -2F to Rival Prey',
  ambush_or_drift_stress_predator: 'Ambush/Drift: Stress Rival Predator',
  displace_slot_or_retreat: 'Displace Named Slot / Retreat Home',
  double_predator_threat_dusk: 'Grant +2 AoE Threat at Dusk',
  buff_drift_ambush_plus_2: 'Teamwide +2F/+1T to Drift/Ambush',
  construct_special_niche: 'Construct Special Niche on Horizon',
  lock_single_slot_modal: 'Modal: Or Freeze Empty Named Slot',
  lock_niche_slots_gen: 'Seal Entire Niche for Generation',
  global_adaptation_minor: 'Permanent Adaptation (Mid-Game Rule)',
  global_adaptation_major: 'Permanent Adaptation (Apex Engine)',
  early_evolution_1_gen: 'Evolve 1 Generation Early',
};

export interface CardBudgetAnnotation {
  effectTags: EffectTag[];
  extraCostTags?: Array<keyof typeof POWER_BUDGET_CONFIG.cost.extraCosts>;
  /** Discount applied when an ability requires Exerting the creature instead of firing passively/on-ETB */
  exertAbilityDiscount?: number;
  /** Live sandbox override for prototyping custom abilities in Card Forge */
  customEffectBP?: number;
  customEffectNote?: string;
  notes?: string;
}

/**
 * Structured ability annotations for every non-token card in CARDS.
 * Keeping these centralized lets us audit every card's rules text cleanly without bloating runtime game state.
 */
export const CARD_BUDGET_ANNOTATIONS: Record<string, CardBudgetAnnotation> = {
  // === DECK A: DR. ARIS SOLIS (ARID) ===
  desert_scrub: { effectTags: [] },
  prickly_pear: { effectTags: ['stress_plant_bonus_mana_1'] },
  jerboa: { effectTags: [] },
  horned_lizard: { effectTags: [] },
  sidewinder: { effectTags: [] },
  flash_heat: {
    effectTags: ['temp_mana_2'],
    extraCostTags: ['stressOwnPlant'],
  },
  dromedary_camel: { effectTags: [] },
  desert_ostrich: { effectTags: ['fierce_first_slot_bio_1_and_1f'] },
  emperor_scorpion: { effectTags: ['stress_rival_exposed_small_prey'] },
  scorching_drought: { effectTags: ['parch_rival_plant', 'weather_arid_prey_plus_1f'] },
  sandstorm: { effectTags: ['weather_sandstorm_sweep'] },
  saguaro_sanctuary: { effectTags: ['climax_symbiosis_bio_1'] },
  bactrian_bull: { effectTags: [] },
  diamondback_matriarch: {
    effectTags: ['stress_rival_exposed_any', 'direct_bio_1', 'outcompete_friendly_predator'],
    exertAbilityDiscount: 0.75,
  },
  sunbaked_frenzy: {
    effectTags: ['double_predator_threat_dusk', 'direct_bio_1'],
    extraCostTags: ['mandatoryExertPredator'],
  },

  // === DECK B: DR. MARA VANCE (AQUATIC + UMBRAL) ===
  kelp_bed: { effectTags: [] },
  cavern_moss: { effectTags: [] },
  krill_swarm: { effectTags: [] },
  blind_cave_fish: { effectTags: [] },
  sonar_pulse: { effectTags: ['draw_2'] },
  flooded_grotto: { effectTags: [] },
  bioluminescent_jelly: { effectTags: ['shield_allies_scare_stress'] },
  sea_lamprey: { effectTags: ['parasite_lamprey_curse'] },
  abyssal_anglerfish: { effectTags: ['ambush_minus_2f_prey'] },
  riptide_shift: { effectTags: ['displace_slot_or_retreat', 'bounce_friendly_socket_modal'] },
  hydrothermal_vent: { effectTags: ['climax_symbiosis_bio_1'] },
  axolotl_matriarch: {
    effectTags: ['immune_scare_stress', 'refresh_plants_2'],
  },
  giant_squid: { effectTags: ['ambush_or_drift_stress_predator'] },
  crushing_depth: { effectTags: ['stress_rival_sheltered_any', 'siphon_bio_1', 'aristocrats_decompose_discount'] },
  abyssal_surge: { effectTags: ['refresh_plants_3', 'buff_drift_ambush_plus_2'] },

  // === DECK C: PROF. BRAMBLE (VERDANT + VQ/VU) ===
  canopy_fern: { effectTags: [] },
  mossy_nurse_log: { effectTags: [] },
  leafcutter_ant: { effectTags: [] },
  cuckoo_usurper: { effectTags: ['parasite_cuckoo_exert_tax'] },
  secretary_bird: { effectTags: [] },
  venus_flytrap: {
    effectTags: ['snap_trap_minus_2f_or_stress'],
    exertAbilityDiscount: 0.6,
  },
  beaver_dam_engineer: { effectTags: ['construct_special_niche'] },
  archerfish: { effectTags: ['cancel_rival_slot_bonus', 'home_exert_snipe_forage_1'] },
  mycelial_bloom: { effectTags: ['global_adaptation_minor'] },
  wildfire_regrowth: {
    effectTags: ['refresh_all_other_plants', 'draw_1'],
    extraCostTags: ['stressOwnPlant'],
  },
  monsoon_flood: { effectTags: ['weather_monsoon_flood'] },
  strangler_fig: { effectTags: ['climax_symbiosis_bio_1'] },
  territorial_hippo: { effectTags: [] },
  cordyceps_bloom: { effectTags: ['global_adaptation_major'] },

  // === DECK D: DR. LINNEA FROST (FRIGID + QF/VF) ===
  glacier_shelf: { effectTags: [] },
  lichen_tundra: { effectTags: [] },
  adelie_thief: { effectTags: [] },
  mountain_goat: { effectTags: [] },
  snap_freeze: { effectTags: ['parch_rival_plant'] },
  musk_ox_phalanx: { effectTags: ['reduce_incoming_scare_2', 'shield_allies_scare_stress'] },
  snowy_owl: { effectTags: [] },
  arctic_fox: { effectTags: ['pierce_protected_slots'] },
  hibernation_den: { effectTags: ['global_adaptation_minor'] },
  glacier_seal: { effectTags: ['lock_niche_slots_gen'] },
  alpine_refuge: { effectTags: [] },
  polar_blizzard: { effectTags: ['weather_polar_blizzard'] },
  snow_leopard: { effectTags: ['clash_stress_defeated_predator'] },
  polar_bear: { effectTags: ['hunt_bonus_bio_2'] },
  orca_pod: { effectTags: ['wave_wash_drag_prey', 'clash_stress_defeated_predator'] },
};

export interface BudgetBreakdownLine {
  label: string;
  bp: number;
}

export type BudgetVerdict = 'OVER' | 'HIGH' | 'OK' | 'LOW' | 'UNDER';

export interface CardBudgetAudit {
  id: string;
  name: string;
  kind: CardDefinition['kind'];
  tier: 1 | 2 | 3;
  manaCost: number;
  budgetBP: number;
  valueBP: number;
  deltaBP: number;
  deltaPct: number;
  verdict: BudgetVerdict;
  costLines: BudgetBreakdownLine[];
  valueLines: BudgetBreakdownLine[];
  flags: string[];
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function evaluateManaBudget(
  manaCost: number,
  config: PowerBudgetConfig = POWER_BUDGET_CONFIG
): number {
  const { manaLinear, manaQuad, manaConvexStart } = config.cost;
  const excess = Math.max(0, manaCost - manaConvexStart);
  return manaLinear * manaCost + manaQuad * excess * excess;
}

export function evaluateCardBudget(
  def: CardDefinition,
  annotation: CardBudgetAnnotation = CARD_BUDGET_ANNOTATIONS[def.id] ?? { effectTags: [] },
  config: PowerBudgetConfig = POWER_BUDGET_CONFIG
): CardBudgetAudit {
  const cfg = config;
  const costLines: BudgetBreakdownLine[] = [];
  const valueLines: BudgetBreakdownLine[] = [];
  const flags: string[] = [];

  const isPlant = def.kind === 'Plant';
  const isOneShot = def.kind === 'Event' || def.kind === 'Weather';

  // ===== 1. COST BUDGET (WHAT THE CARD EARNS) =====
  if (isPlant) {
    costLines.push({ label: '1/Gen Flora drop', bp: cfg.cost.floraBaseDrop });
    const tierGate = cfg.cost.floraPackGate[def.tier];
    if (tierGate > 0) costLines.push({ label: `Pack ${def.tier} Flora gate`, bp: tierGate });
  } else {
    costLines.push({ label: 'Card + Action floor', bp: cfg.cost.cardActionFloor });
    if (def.manaCost > 0) {
      costLines.push({
        label: `Energy ${def.manaCost}E (convex)`,
        bp: round2(evaluateManaBudget(def.manaCost, cfg)),
      });
    }
    const extraPips = Math.max(0, def.aspectPips.length - 1);
    if (extraPips > 0) {
      costLines.push({
        label: `${extraPips} extra strict pip(s)`,
        bp: round2(extraPips * cfg.cost.extraStrictPip),
      });
    }
    const distinctStrict = new Set(def.aspectPips).size;
    if (distinctStrict >= 2) {
      costLines.push({ label: 'Multi-aspect strict pips', bp: cfg.cost.multiAspectPipBonus });
    }
    const tierGate = cfg.cost.packTierGate[def.tier];
    if (tierGate > 0) costLines.push({ label: `Pack ${def.tier} gate`, bp: tierGate });
  }

  // Food-chain tether cost (v0.12: distinguishes 1-Socket upside, 1+◇ mixed, and strict 2-Aspect!)
  if (def.foodReq.kind === 'plant') {
    const isMixed2 = def.foodReq.count >= 2 && (def.foodReq.aspectCount ?? def.foodReq.count) < def.foodReq.count;
    const base =
      def.foodReq.count >= 2
        ? isMixed2
          ? (cfg.cost.foodReq.plant2Mixed ?? 0.95)
          : cfg.cost.foodReq.plant2
        : cfg.cost.foodReq.plant1;
    costLines.push({
      label: isMixed2 ? 'Docks on 1+◇ Plants' : `Docks on ${def.foodReq.count} Plant(s)`,
      bp: base,
    });
    if (def.foodReq.eachAspect && def.foodReq.eachAspect.length >= 2) {
      costLines.push({ label: 'Strict dual-aspect hosts', bp: cfg.cost.foodReq.eachAspectExtra });
    }
  } else if (def.foodReq.kind === 'prey') {
    const isMixed2 = def.foodReq.count >= 2 && (def.foodReq.aspectCount ?? def.foodReq.count) < def.foodReq.count;
    const base =
      def.foodReq.count >= 2
        ? isMixed2
          ? (cfg.cost.foodReq.prey2Mixed ?? 2.05)
          : cfg.cost.foodReq.prey2
        : cfg.cost.foodReq.prey1;
    costLines.push({
      label: isMixed2 ? 'Docks on 1+◇ Prey' : `Docks on ${def.foodReq.count} Prey`,
      bp: base,
    });
    if (def.foodReq.eachAspect && def.foodReq.eachAspect.length >= 2) {
      costLines.push({ label: 'Strict dual-aspect prey host', bp: cfg.cost.foodReq.eachAspectExtra });
    }
  } else if (def.foodReq.kind === 'invasive_opponent_prey') {
    costLines.push({ label: 'Requires rival Prey host', bp: cfg.cost.foodReq.invasiveOpponentPrey });
  } else if (def.foodReq.kind === 'invasive_opponent_plant') {
    costLines.push({ label: 'Requires rival Plant Socket', bp: cfg.cost.foodReq.invasiveOpponentPlant });
  }

  if (def.keywords.includes('Apex Displace')) {
    costLines.push({
      label: 'Mandatory Apex Displace',
      bp: cfg.cost.foodReq.apexDisplaceMandatory ?? 0.85,
    });
  }

  // Board prerequisites
  if (def.playPrereq.kind === 'min_healthy_plants') {
    costLines.push({
      label: `Prereq: ≥${def.playPrereq.count} Plants`,
      bp: round2(def.playPrereq.count * cfg.cost.playPrereq.perHealthyPlant),
    });
  } else if (def.playPrereq.kind === 'min_healthy_prey') {
    costLines.push({
      label: `Prereq: ≥${def.playPrereq.count} Healthy Prey`,
      bp: round2(def.playPrereq.count * cfg.cost.playPrereq.perHealthyPrey),
    });
  } else if (def.playPrereq.kind === 'healthy_creature') {
    const bp =
      def.playPrereq.creatureKind === 'Predator'
        ? cfg.cost.playPrereq.healthyPredator
        : def.playPrereq.creatureKind === 'Prey'
          ? cfg.cost.playPrereq.healthyPrey
          : cfg.cost.playPrereq.healthyAnyCreature;
    costLines.push({ label: `Prereq: Healthy ${def.playPrereq.creatureKind}`, bp });
  }

  // Enters Exerted tempo cost (automatically derived from CardDefinition!)
  if (def.entersExerted && !(annotation.extraCostTags ?? []).includes('entersExerted')) {
    costLines.push({ label: 'Cost: entersExerted', bp: cfg.cost.extraCosts.entersExerted });
  }

  // Extra mandatory costs
  for (const tag of annotation.extraCostTags ?? []) {
    costLines.push({ label: `Cost: ${tag}`, bp: cfg.cost.extraCosts[tag] });
  }

  // One-shot Forces (Event / Weather) don't leave a permanent body across future Generations
  if (isOneShot) {
    const rawCost = costLines.reduce((acc, l) => acc + l.bp, 0);
    const adj = round2(rawCost * (cfg.cost.oneShotBudgetMultiplier - 1));
    costLines.push({ label: 'One-shot Force scaling (0.76×)', bp: adj });
  }

  // ===== 2. VALUE OUTPUT (WHAT THE CARD SPENDS) =====
  if (isPlant) {
    const manaOut = def.manaOutput ?? 1;
    if (manaOut >= 1) valueLines.push({ label: 'Base +1 Energy', bp: cfg.value.plantBaseMana });
    if (manaOut >= 2) {
      valueLines.push({
        label: `Extra +${manaOut - 1} Energy ramp`,
        bp: round2((manaOut - 1) * cfg.value.plantExtraMana),
      });
    }
    const cap = def.supportCapacity ?? 1;
    if (cap >= 1) valueLines.push({ label: '1 Food Socket', bp: cfg.value.plantBaseSocket });
    if (cap >= 2) valueLines.push({ label: 'Abundant (2nd Socket)', bp: cfg.value.abundantSecondSocket });
    if (cap >= 3) {
      valueLines.push({
        label: `Legacy 3rd+ Socket (x${cap - 2})`,
        bp: round2((cap - 2) * cfg.value.legacyThirdSocket),
      });
      flags.push('LEGACY_ABUNDANT_3');
    }
    if (def.aspects.length >= 2) {
      valueLines.push({ label: 'Dual-aspect fixing', bp: cfg.value.plantDualAspectFlexibility });
    }
  } else {
    if ((def.forage ?? 0) > 0) {
      valueLines.push({
        label: `${def.forage} Forage`,
        bp: round2((def.forage ?? 0) * cfg.value.foragePoint),
      });
    }
    if ((def.threat ?? 0) > 0) {
      const t = def.threat ?? 0;
      valueLines.push({
        label: `${t} AoE Threat`,
        bp: round2(t * cfg.value.threatPoint),
      });
      if (t > 2 && cfg.value.apexThreatBonus > 0) {
        valueLines.push({
          label: `Apex Standoff Dominance (T>${2})`,
          bp: round2((t - 2) * cfg.value.apexThreatBonus),
        });
      }
    }
    if ((def.defensiveThreat ?? 0) > 0) {
      valueLines.push({
        label: `${def.defensiveThreat} Defensive Threat`,
        bp: round2((def.defensiveThreat ?? 0) * cfg.value.defensiveThreatPoint),
      });
    }
    if (def.kind === 'Prey') {
      const cap = def.supportCapacity ?? 1;
      if (cap >= 1) valueLines.push({ label: '1 Predator Socket', bp: cfg.value.creatureBaseSocket });
      if (cap >= 2) valueLines.push({ label: 'Abundant (2nd Socket)', bp: cfg.value.abundantSecondSocket });
      if (cap >= 3) {
        valueLines.push({ label: 'Legacy 3rd Socket', bp: cfg.value.legacyThirdSocket });
        flags.push('LEGACY_ABUNDANT_3');
      }
    }
  }

  // Keywords
  for (const kw of def.keywords) {
    const bp = cfg.value.keywords[kw] ?? 0;
    if (bp > 0) valueLines.push({ label: `Keyword: ${kw}`, bp });
  }

  // Optional alt exert discount value
  if (def.altExertCost && !def.altExertCost.mandatory && def.altExertCost.discount > 0) {
    valueLines.push({
      label: `Optional -${def.altExertCost.discount}E alt exert`,
      bp: round2(def.altExertCost.discount * cfg.value.optionalAltDiscountPerMana),
    });
  }

  // Effect tags
  for (const tag of annotation.effectTags) {
    const bp = cfg.effects[tag];
    if (typeof bp === 'number') {
      valueLines.push({ label: EFFECT_TAG_LABELS[tag] ?? `Effect: ${tag}`, bp });
    }
  }

  // Custom experimental effect valuation (Card Forge sandbox slider)
  if (annotation.customEffectBP && annotation.customEffectBP !== 0) {
    valueLines.push({
      label: annotation.customEffectNote?.trim()
        ? `Custom: ${annotation.customEffectNote.trim()}`
        : 'Custom Effect Valuation',
      bp: round2(annotation.customEffectBP),
    });
  }

  if (annotation.exertAbilityDiscount && annotation.exertAbilityDiscount > 0) {
    valueLines.push({
      label: 'Requires Exert (forgoes Niche/Energy)',
      bp: -annotation.exertAbilityDiscount,
    });
  }

  const budgetBP = round2(costLines.reduce((acc, l) => acc + l.bp, 0));
  const valueBP = round2(valueLines.reduce((acc, l) => acc + l.bp, 0));
  const deltaBP = round2(valueBP - budgetBP);
  const deltaPct = budgetBP > 0 ? Math.round((deltaBP / budgetBP) * 100) : 0;

  let verdict: BudgetVerdict = 'OK';
  if (deltaPct > cfg.bands.outlierPct) verdict = 'OVER';
  else if (deltaPct > cfg.bands.healthyMaxPct) verdict = 'HIGH';
  else if (deltaPct < -cfg.bands.outlierPct) verdict = 'UNDER';
  else if (deltaPct < -cfg.bands.healthyMaxPct) verdict = 'LOW';

  if (def.tier === 3 && !isPlant && def.manaCost <= 3 && def.playPrereq.kind === 'none') {
    flags.push('CHEAP_EPOCH3_CURVE');
  }
  if (annotation.notes) flags.push(annotation.notes);

  return {
    id: def.id,
    name: def.name,
    kind: def.kind,
    tier: def.tier,
    manaCost: def.manaCost,
    budgetBP,
    valueBP,
    deltaBP,
    deltaPct,
    verdict,
    costLines,
    valueLines,
    flags,
  };
}

export function auditAllCards(
  config: PowerBudgetConfig = POWER_BUDGET_CONFIG,
  cardsMap: Record<string, CardDefinition> = CARDS,
  annotationsMap: Record<string, CardBudgetAnnotation> = CARD_BUDGET_ANNOTATIONS
): CardBudgetAudit[] {
  return Object.values(cardsMap)
    .filter(c => !c.isToken)
    .map(c => evaluateCardBudget(c, annotationsMap[c.id] ?? { effectTags: [] }, config));
}

export interface DeckAuditSummary {
  biologistId: string;
  avgDeltaPct: number;
  avgManaByTier: Record<1 | 2 | 3, number>;
  maxMana: number;
  overCount: number;
  underCount: number;
}

export function auditStarterDecks(
  config: PowerBudgetConfig = POWER_BUDGET_CONFIG,
  cardsMap: Record<string, CardDefinition> = CARDS,
  annotationsMap: Record<string, CardBudgetAnnotation> = CARD_BUDGET_ANNOTATIONS
): DeckAuditSummary[] {
  const byId = new Map(auditAllCards(config, cardsMap, annotationsMap).map(a => [a.id, a]));
  return Object.entries(STARTER_DECKS).map(([bioId, deck]) => {
    const allIds = [...deck.pack1, ...deck.pack2, ...deck.pack3];
    const audits = allIds.map(id => byId.get(id)!).filter(Boolean);
    const avgDeltaPct = Math.round(audits.reduce((s, a) => s + a.deltaPct, 0) / Math.max(1, audits.length));
    const avgMana = (ids: string[]) => {
      const nonPlants = ids.map(id => cardsMap[id] ?? CARDS[id]).filter(c => c && c.kind !== 'Plant');
      if (nonPlants.length === 0) return 0;
      return round2(nonPlants.reduce((s, c) => s + c.manaCost, 0) / nonPlants.length);
    };
    const maxMana = Math.max(...allIds.map(id => (cardsMap[id] ?? CARDS[id])?.manaCost ?? 0));
    return {
      biologistId: bioId,
      avgDeltaPct,
      avgManaByTier: {
        1: avgMana(deck.pack1),
        2: avgMana(deck.pack2),
        3: avgMana(deck.pack3),
      },
      maxMana,
      overCount: audits.filter(a => a.verdict === 'OVER').length,
      underCount: audits.filter(a => a.verdict === 'UNDER').length,
    };
  });
}
