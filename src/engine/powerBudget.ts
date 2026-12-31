import { CARDS, STARTER_DECKS } from './cards';
import type { CardDefinition } from './types';

/**
 * 4-Track Fluid Power Budget Dictionary for Biomass Accumulators (v0.13).
 *
 * Each major card type has its own dedicated, purpose-built balance model:
 *  1. FLORA      — Zero-based deviation from a Ready +1E / 1-Socket Plant (no Energy curve,
 *                  explicit Pack I/II/III allowances, shallower Enters-Exerted credit that
 *                  gives 0 credit on 0-Energy plants, hard guardrail against active removal).
 *  2. PREY       — 2-Socket (1 Aspect + 1◇) & 1 Predator-Socket baseline, heavy 1-Socket
 *                  surcharge, 0-Predator-Socket (Burrower) downside credit, and curve-breaker
 *                  stacking penalty.
 *  3. PREDATOR   — 2-Prey Territorial baseline, heavy 1-Socket Predator surcharge, super-linear
 *                  Apex Threat clash scaling, curve-breaker stacking penalty, and 1.6×
 *                  repeatable Exert combat multiplier (never discounted).
 *  4. PHENOMENON — Dedicated One-Shot (Event / 1-Gen Weather) vs. Permanent (Adaptation) curves
 *                  with explicit Pack I -> II -> III scaling.
 */

export type BudgetTrack = 'flora' | 'prey' | 'predator' | 'phenomenon';

export const TRACK_LABELS: Record<BudgetTrack, string> = {
  flora: 'Flora Track (Zero-Based Deviation)',
  prey: 'Prey Track (2-Plant Pyramid Baseline)',
  predator: 'Predator Track (2-Prey Territorial Baseline)',
  phenomenon: 'Phenomenon Track (Spell / Adaptation Curve)',
};

export const POWER_BUDGET_CONFIG = {
  /** Tolerance bands (% delta = (value - budget) / budget) */
  bands: {
    healthyMaxPct: 12,
    outlierPct: 20,
  },

  /** TRACK 1: FLORA (Plant / Megaflora — Baseline = Ready +1E (1 color) + 1 Socket (1 color)) */
  flora: {
    baselineEnergy: 1.1,
    baselineSocket: 0.9,
    /** Explicit Pack allowances (Pack I = 2.25 lets basic 2.00 sit at -11% OK & +0.50 minor upside sit at +11% OK!) */
    packAllowance: {
      1: 2.25,
      2: 3.25,
      3: 5.05,
    } as Record<1 | 2 | 3, number>,
    /** Enters Exerted credit scales with manaOutput on a shallower curve (0E -> 0.00! 1E -> 0.85, 2E -> 1.25) */
    entersExertedBase: 0.85,
    entersExertedExtraPerE: 0.4,
    prereqPerHealthyPlant: 0.35,
    /** Upsides above Standard Plant Baseline */
    extraEnergyPerE: 2.5, // +1E -> +2E is a HUGE permanent ramp upside
    abundantSecondSocket: 2.0, // 1 -> 2 sockets is a HUGE pyramid upside
    dualAspectEnergy: 0.45, // Produces 2 colors of Energy
    dualAspectSocket: 0.4, // Flexible 2-color Food Socket
    weatheredValue: 0.7, // Immune to Parch & Weather!
    /** Active combat/removal Exert abilities on Plants are banned by design — heavily penalized */
    activeAbilityMultiplier: 2.2,
  },

  /** TRACK 2: PREY (2-Plant 1+◇ & 1 Predator-Socket Baseline) */
  prey: {
    baseFloor: 2.25,
    invasiveFloor: 1.55,
    manaLinear: 1.05,
    manaQuad: 0.12,
    manaConvexStart: 2,
    packTierBonus: {
      1: 0.0,
      2: 0.9,
      3: 1.8,
    } as Record<1 | 2 | 3, number>,
    strictTwoAspectBonus: 0.55,
    eachAspectExtra: 0.3,
    invasivePlantCredit: 0.55,
    /** Surcharges / Credits relative to 2-Plant, 1-Predator-Socket baseline */
    oneSocketSurcharge: 2.1, // Massive tempo acceleration — requires real downside!
    zeroPredatorSocketsCredit: 1.05, // Burrower / Tiny: cannot host Predators!
    abundantSecondSocket: 1.35, // 1 -> 2 Predator Sockets
    foragePoint: 1.0,
    forageAbove3Bonus: 0.3,
    defensiveThreatPoint: 1.5,
    stackedCurveBreakerPenalty: 1.25, // Stacking 2+ of [1-Socket, Swift, Ambush, 0E]
    repeatableExertMultiplier: 1.6,
  },

  /** TRACK 3: PREDATOR (2-Prey 1+◇ Territorial Baseline) */
  predator: {
    baseFloor: 3.55,
    invasiveFloor: 1.85,
    manaLinear: 1.05,
    manaQuad: 0.13,
    manaConvexStart: 2,
    packTierBonus: {
      1: 0.0,
      2: 1.15,
      3: 2.3,
    } as Record<1 | 2 | 3, number>,
    strictTwoAspectBonus: 0.7,
    eachAspectExtra: 0.35,
    invasivePreyCredit: 0.8,
    apexDisplaceMandatory: 1.0, // Mandatory friendly Predator sacrifice to enter play
    /** Surcharges relative to 2-Prey baseline */
    oneSocketSurcharge: 3.2, // Skips an entire 2nd Prey + 2 Plants (2-3 Gens early!)
    threatPoint: 2.05,
    apexThreatAbove2Bonus: 0.45, // Super-linear 1v1 Territorial Standoff dominance
    stackedCurveBreakerPenalty: 1.5, // Stacking 2+ of [1-Socket, Swift, Ambush, Pack, <=1E]
    repeatableExertMultiplier: 1.6,
  },

  /** TRACK 4: PHENOMENA (Events vs. 2-Gen Forecast Weather vs. Permanent Adaptations) */
  phenomenon: {
    oneShotFloor: 0.85,
    oneShotManaLinear: 0.8,
    oneShotManaQuad: 0.11,
    oneShotConvexStart: 2,
    oneShotPackTierBonus: {
      1: 0.0,
      2: 0.45,
      3: 0.95,
    } as Record<1 | 2 | 3, number>,
    /** 2-Gen Weather + Forecast gets ~1.5x per-Gen juice over Adaptations to justify fragility/delay */
    weatherFloor: 1.35,
    weatherManaLinear: 1.0,
    weatherManaQuad: 0.13,
    weatherConvexStart: 2,
    weatherPackTierBonus: {
      1: 0.0,
      2: 0.65,
      3: 1.3,
    } as Record<1 | 2 | 3, number>,
    adaptationFloor: 1.35,
    adaptationManaLinear: 0.85,
    adaptationManaQuad: 0.12,
    adaptationConvexStart: 2,
    adaptationPackTierBonus: {
      1: 0.0,
      2: 0.55,
      3: 1.1,
    } as Record<1 | 2 | 3, number>,
  },

  /** Shared Pip, Prerequisite & Extra-Cost Credits */
  shared: {
    extraStrictPip: 0.35,
    multiAspectPipBonus: 0.25,
    optionalAltDiscountPerMana: 0.4,
    playPrereq: {
      perHealthyPlant: 0.35,
      perHealthyPrey: 0.65,
      healthyPrey: 0.85,
      healthyPredator: 1.5,
      healthyAnyCreature: 0.65,
    },
    extraCosts: {
      mandatoryExertPredator: 1.25,
      mandatoryExertPrey: 0.9,
      stressOwnPlant: 1.25,
      entersExerted: 0.85,
    },
  },

  /** Shared Keywords (used by Prey & Predator tracks; Flora Weathered is on flora.weatheredValue) */
  keywords: {
    Swift: 1.05, // Bypasses Acclimating, visible on board
    Ambush: 2.0, // Bypasses Acclimating + hidden from hand + hosts visible
    Drift: 1.0, // Deferred Niche commitment at Dusk
    'Braced 1': 0.75, // Reduces incoming Predator Threat by 1 at Dusk
    'Braced 2': 1.45, // Reduces incoming Predator Threat by 2 at Dusk
    'Braced 3': 2.15, // Reduces incoming Predator Threat by 3 at Dusk
    Pack: 1.5, // Breaks 1-Predator-per-Niche territorial limit
    Nomadic: 0.65, // Can Migrate between open Healthy Food Sockets in Daylight
    Weathered: 0.6, // Immune to Weather & Parch; endures Stressed A/F host Plants
    Invasive: 0.85, // Enters on rival board clogging a Food Socket (cannot Contest)
    'Gorge 1': 1.45, // Capitalizer: +1 bonus Biomass above Pool cap on Niche win (>0F)
    'Gorge 2': 3.0, // Apex Capitalizer: +2 bonus Biomass above Pool cap on Niche win (>0F)
    Scavenge: 1.15, // Opportunist: +1 bonus Biomass above Pool cap on Niche loss (>0F)
    Displace: 0.55, // Optional: Decompose friendly same-kind creature to free sockets
    'Apex Displace': 0.0, // Mandatory sacrifice credited on Predator Cost side
    Fierce: 0.0,
    Symbiosis: 0.0,
    Abundant: 0.0,
    'Abundant 2': 0.0,
    'Abundant 3': 0.0,
  } as Record<string, number>,

  /** Reusable structured effect valuation dictionary (tune anytime!) */
  effects: {
    // Card Advantage & Intel
    draw_1: 1.55,
    draw_2: 3.1,
    bonus_dawn_draw_1: 1.35,
    scout_ambush: 0.4,

    // Energy & Refresh
    temp_mana_2: 1.7,
    stress_plant_bonus_mana_1: 0.5,
    plant_passive_stress_mana_1: 0.9, // Passive: +1C Energy when a rival creature is Stressed in Daylight
    refresh_plant_1: 0.9,
    refresh_plants_2: 1.7,
    refresh_plants_3: 2.45,
    refresh_all_other_plants: 2.65,

    // Biomass Levers
    direct_bio_1: 2.15,
    siphon_bio_1: 3.0,
    conditional_win_bio_1: 1.7,
    conditional_siphon_win_bio_1: 2.3,
    hunt_bonus_bio_1: 1.25,
    hunt_bonus_bio_2: 2.25,
    climax_symbiosis_bio_1: 1.85,
    fierce_first_slot_bio_1_and_1f: 2.1,

    // Niche Combat, Parasites & Disruption
    immune_hazard_stress: 0.45,
    immune_scare_stress: 1.2,
    shield_allies_scare_stress: 1.1,
    reduce_incoming_scare_2: 1.5,
    symbiosis_pair_plus_1f: 0.75,
    steal_forage_1_on_contest: 1.1,
    cancel_rival_slot_bonus: 1.25,
    pierce_protected_slots: 0.7,
    wave_wash_drag_prey: 2.3,
    snap_trap_minus_2f_or_stress: 2.35, // Base 1-shot spell equivalent (multiplied 2.2× if put on a Plant!)
    home_exert_rally_threat_1: 1.15,
    home_exert_snipe_forage_1: 1.1,
    clash_stress_defeated_predator: 1.15,
    cuckoo_stress_draw: 0.85,
    parasite_cuckoo_exert_tax: 2.8,
    parasite_lamprey_curse: 4.5,
    parch_rival_plant: 1.75,
    stress_rival_plant: 2.1,
    stress_rival_exposed_small_prey: 1.15,
    stress_rival_exposed_any: 2.35,
    stress_rival_sheltered_any: 2.65,
    outcompete_friendly_predator: 0.75,
    bounce_friendly_socket_modal: 0.45,
    aristocrats_decompose_discount: 0.7,
    weather_arid_prey_plus_1f: 2.3,
    weather_sandstorm_sweep: 5.2,
    weather_monsoon_flood: 5.6,
    weather_polar_blizzard: 5.8,
    ambush_minus_2f_prey: 1.5,
    ambush_or_drift_stress_predator: 2.65,
    displace_slot_or_retreat: 2.0,
    double_predator_threat_dusk: 2.6,
    buff_drift_ambush_plus_2: 3.1,

    // Parity-Break Mechanics
    construct_special_niche: 2.8,
    lock_single_slot_modal: 1.0,
    lock_niche_slots_gen: 3.8,
    global_adaptation_minor: 4.4,
    global_adaptation_major: 5.8,
    early_evolution_1_gen: 3.5,
  } as const,
};

export type EffectTag = keyof typeof POWER_BUDGET_CONFIG.effects;

export type PowerBudgetConfig = {
  bands: { healthyMaxPct: number; outlierPct: number };
  flora: {
    baselineEnergy: number;
    baselineSocket: number;
    packAllowance: Record<1 | 2 | 3, number>;
    entersExertedBase: number;
    entersExertedExtraPerE: number;
    prereqPerHealthyPlant: number;
    extraEnergyPerE: number;
    abundantSecondSocket: number;
    dualAspectEnergy: number;
    dualAspectSocket: number;
    weatheredValue: number;
    activeAbilityMultiplier: number;
  };
  prey: {
    baseFloor: number;
    invasiveFloor: number;
    manaLinear: number;
    manaQuad: number;
    manaConvexStart: number;
    packTierBonus: Record<1 | 2 | 3, number>;
    strictTwoAspectBonus: number;
    eachAspectExtra: number;
    invasivePlantCredit: number;
    oneSocketSurcharge: number;
    zeroPredatorSocketsCredit: number;
    abundantSecondSocket: number;
    foragePoint: number;
    forageAbove3Bonus: number;
    defensiveThreatPoint: number;
    stackedCurveBreakerPenalty: number;
    repeatableExertMultiplier: number;
  };
  predator: {
    baseFloor: number;
    invasiveFloor: number;
    manaLinear: number;
    manaQuad: number;
    manaConvexStart: number;
    packTierBonus: Record<1 | 2 | 3, number>;
    strictTwoAspectBonus: number;
    eachAspectExtra: number;
    invasivePreyCredit: number;
    apexDisplaceMandatory: number;
    oneSocketSurcharge: number;
    threatPoint: number;
    apexThreatAbove2Bonus: number;
    stackedCurveBreakerPenalty: number;
    repeatableExertMultiplier: number;
  };
  phenomenon: {
    oneShotFloor: number;
    oneShotManaLinear: number;
    oneShotManaQuad: number;
    oneShotConvexStart: number;
    oneShotPackTierBonus: Record<1 | 2 | 3, number>;
    weatherFloor: number;
    weatherManaLinear: number;
    weatherManaQuad: number;
    weatherConvexStart: number;
    weatherPackTierBonus: Record<1 | 2 | 3, number>;
    adaptationFloor: number;
    adaptationManaLinear: number;
    adaptationManaQuad: number;
    adaptationConvexStart: number;
    adaptationPackTierBonus: Record<1 | 2 | 3, number>;
  };
  shared: {
    extraStrictPip: number;
    multiAspectPipBonus: number;
    optionalAltDiscountPerMana: number;
    playPrereq: {
      perHealthyPlant: number;
      perHealthyPrey: number;
      healthyPrey: number;
      healthyPredator: number;
      healthyAnyCreature: number;
    };
    extraCosts: {
      mandatoryExertPredator: number;
      mandatoryExertPrey: number;
      stressOwnPlant: number;
      entersExerted: number;
    };
  };
  keywords: Record<string, number>;
  effects: Record<EffectTag, number>;
};

export function cloneDefaultBudgetConfig(): PowerBudgetConfig {
  return JSON.parse(JSON.stringify(POWER_BUDGET_CONFIG)) as PowerBudgetConfig;
}

export function getBudgetTrack(kind: CardDefinition['kind']): BudgetTrack {
  if (kind === 'Plant') return 'flora';
  if (kind === 'Prey') return 'prey';
  if (kind === 'Predator') return 'predator';
  return 'phenomenon';
}

export const EFFECT_TAG_LABELS: Record<EffectTag, string> = {
  draw_1: 'Draw 1 card',
  draw_2: 'Draw 2 cards',
  bonus_dawn_draw_1: '+1 Bonus Dawn Draw',
  scout_ambush: 'Scout hidden Ambush',
  temp_mana_2: '+2 Temporary Energy',
  stress_plant_bonus_mana_1: '+1 Energy when Stressed',
  plant_passive_stress_mana_1: 'Passive: +1C Energy when Rival Creature Stressed',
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
  snap_trap_minus_2f_or_stress: 'Snap-Trap: -2F Rival Prey (Stress if ≤1F)',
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
  /** Repeatable active Exert ability tags (priced at track repeatable multiplier — never discounted!) */
  exertEffectTags?: EffectTag[];
  extraCostTags?: Array<keyof typeof POWER_BUDGET_CONFIG.shared.extraCosts>;
  /** Legacy field preserved for backward compatibility; repeatable combat abilities are NEVER discounted! */
  exertAbilityDiscount?: number;
  /** Live sandbox override for prototyping custom abilities in Card Forge */
  customEffectBP?: number;
  customEffectNote?: string;
  notes?: string;
}

/**
 * Structured ability annotations for every non-token card in CARDS.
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
    effectTags: ['outcompete_friendly_predator'],
    exertEffectTags: ['stress_rival_exposed_any', 'direct_bio_1'],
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
  venus_flytrap: { effectTags: ['plant_passive_stress_mana_1'] },
  beaver_dam_engineer: { effectTags: ['construct_special_niche'] },
  archerfish: {
    effectTags: ['cancel_rival_slot_bonus'],
    exertEffectTags: ['home_exert_snipe_forage_1'],
  },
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
  track: BudgetTrack;
  trackLabel: string;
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

export function evaluateTrackManaBudget(
  manaCost: number,
  track: Exclude<BudgetTrack, 'flora'>,
  config: PowerBudgetConfig = POWER_BUDGET_CONFIG,
  phenomenonSubtype: 'event' | 'weather' | 'adaptation' | boolean = 'event'
): number {
  if (manaCost <= 0) return 0;
  let linear: number;
  let quad: number;
  let convexStart: number;
  const sub =
    phenomenonSubtype === true ? 'adaptation' : phenomenonSubtype === false ? 'event' : phenomenonSubtype;
  if (track === 'prey') {
    linear = config.prey.manaLinear;
    quad = config.prey.manaQuad;
    convexStart = config.prey.manaConvexStart;
  } else if (track === 'predator') {
    linear = config.predator.manaLinear;
    quad = config.predator.manaQuad;
    convexStart = config.predator.manaConvexStart;
  } else if (sub === 'adaptation') {
    linear = config.phenomenon.adaptationManaLinear;
    quad = config.phenomenon.adaptationManaQuad;
    convexStart = config.phenomenon.adaptationConvexStart;
  } else if (sub === 'weather') {
    linear = config.phenomenon.weatherManaLinear;
    quad = config.phenomenon.weatherManaQuad;
    convexStart = config.phenomenon.weatherConvexStart;
  } else {
    linear = config.phenomenon.oneShotManaLinear;
    quad = config.phenomenon.oneShotManaQuad;
    convexStart = config.phenomenon.oneShotConvexStart;
  }
  const excess = Math.max(0, manaCost - convexStart);
  return linear * manaCost + quad * excess * excess;
}

/** Backwards-compatible helper defaulting to Prey energy curve for scatter plot baselines */
export function evaluateManaBudget(
  manaCost: number,
  config: PowerBudgetConfig = POWER_BUDGET_CONFIG,
  track: Exclude<BudgetTrack, 'flora'> = 'prey'
): number {
  return evaluateTrackManaBudget(manaCost, track, config);
}

/**
 * Flora enters-exerted downside credit:
 *  - 0 Energy plant (e.g. Fodder): 0.00 BP (cannot farm discount on a plant that never exerts!)
 *  - 1 Energy plant: 0.85 BP
 *  - 2 Energy plant: 1.25 BP (shallower curve than linear doubling!)
 */
export function evaluateFloraEntersExertedCredit(
  manaOutput: number,
  config: PowerBudgetConfig = POWER_BUDGET_CONFIG
): number {
  if (manaOutput <= 0) return 0;
  return round2(
    config.flora.entersExertedBase + Math.max(0, manaOutput - 1) * config.flora.entersExertedExtraPerE
  );
}

function appendPlayPrereqCost(
  def: CardDefinition,
  costLines: BudgetBreakdownLine[],
  cfg: PowerBudgetConfig,
  floraPerPlant?: number
) {
  if (def.playPrereq.kind === 'min_healthy_plants') {
    const rate = floraPerPlant ?? cfg.shared.playPrereq.perHealthyPlant;
    costLines.push({
      label: `Prereq: ≥${def.playPrereq.count} Healthy Plants`,
      bp: round2(def.playPrereq.count * rate),
    });
  } else if (def.playPrereq.kind === 'min_healthy_prey') {
    costLines.push({
      label: `Prereq: ≥${def.playPrereq.count} Healthy Prey`,
      bp: round2(def.playPrereq.count * cfg.shared.playPrereq.perHealthyPrey),
    });
  } else if (def.playPrereq.kind === 'healthy_creature') {
    const bp =
      def.playPrereq.creatureKind === 'Predator'
        ? cfg.shared.playPrereq.healthyPredator
        : def.playPrereq.creatureKind === 'Prey'
          ? cfg.shared.playPrereq.healthyPrey
          : cfg.shared.playPrereq.healthyAnyCreature;
    costLines.push({ label: `Prereq: Healthy ${def.playPrereq.creatureKind}`, bp });
  }
}

function appendStrictPipCosts(def: CardDefinition, costLines: BudgetBreakdownLine[], cfg: PowerBudgetConfig) {
  const extraPips = Math.max(0, def.aspectPips.length - 1);
  if (extraPips > 0) {
    costLines.push({
      label: `${extraPips} extra strict pip(s)`,
      bp: round2(extraPips * cfg.shared.extraStrictPip),
    });
  }
  const distinctStrict = new Set(def.aspectPips).size;
  if (distinctStrict >= 2) {
    costLines.push({ label: 'Multi-aspect strict pips', bp: cfg.shared.multiAspectPipBonus });
  }
}

function appendEffectLines(
  annotation: CardBudgetAnnotation,
  valueLines: BudgetBreakdownLine[],
  cfg: PowerBudgetConfig,
  repeatableMultiplier = 1,
  repeatableLabel?: string
) {
  const hasExplicitExertTags = Boolean(annotation.exertEffectTags && annotation.exertEffectTags.length > 0);
  for (const tag of annotation.effectTags) {
    const raw = cfg.effects[tag];
    if (typeof raw !== 'number') continue;
    const mult = !hasExplicitExertTags ? repeatableMultiplier : 1;
    const bp = round2(raw * mult);
    const baseLabel = EFFECT_TAG_LABELS[tag] ?? `Effect: ${tag}`;
    valueLines.push({
      label: mult > 1 && repeatableLabel ? `${baseLabel} (${repeatableLabel})` : baseLabel,
      bp,
    });
  }
  for (const tag of annotation.exertEffectTags ?? []) {
    const raw = cfg.effects[tag];
    if (typeof raw !== 'number') continue;
    const mult = Math.max(1, repeatableMultiplier);
    const bp = round2(raw * mult);
    const baseLabel = EFFECT_TAG_LABELS[tag] ?? `Effect: ${tag}`;
    valueLines.push({
      label: mult > 1 && repeatableLabel ? `${baseLabel} (${repeatableLabel})` : baseLabel,
      bp,
    });
  }
  if (annotation.customEffectBP && annotation.customEffectBP !== 0) {
    valueLines.push({
      label: annotation.customEffectNote?.trim()
        ? `Custom: ${annotation.customEffectNote.trim()}`
        : 'Custom Effect Valuation',
      bp: round2(annotation.customEffectBP),
    });
  }
}

export function evaluateCardBudget(
  def: CardDefinition,
  annotation: CardBudgetAnnotation = CARD_BUDGET_ANNOTATIONS[def.id] ?? { effectTags: [] },
  config: PowerBudgetConfig = POWER_BUDGET_CONFIG
): CardBudgetAudit {
  const cfg = config;
  const track = getBudgetTrack(def.kind);
  const costLines: BudgetBreakdownLine[] = [];
  const valueLines: BudgetBreakdownLine[] = [];
  const flags: string[] = [];

  if (track === 'flora') {
    // =========================================================================
    // TRACK 1: FLORA — ZERO-BASED DEVIATION FROM STANDARD PLANT (+1E, 1 SOCKET)
    // =========================================================================
    const manaOut = def.manaOutput ?? 1;
    const cap = def.supportCapacity ?? 1;

    costLines.push({
      label: `Pack ${def.tier} Flora allowance`,
      bp: cfg.flora.packAllowance[def.tier],
    });
    appendPlayPrereqCost(def, costLines, cfg, cfg.flora.prereqPerHealthyPlant);

    if (def.entersExerted || (annotation.extraCostTags ?? []).includes('entersExerted')) {
      const credit = evaluateFloraEntersExertedCredit(manaOut, cfg);
      if (credit > 0) {
        costLines.push({
          label: `Downside: Enters Exerted (${manaOut}E)`,
          bp: credit,
        });
      } else {
        flags.push('ZERO_ENERGY_EXERT_NO_CREDIT');
      }
    }
    for (const tag of annotation.extraCostTags ?? []) {
      if (tag === 'entersExerted') continue;
      costLines.push({ label: `Cost: ${tag}`, bp: cfg.shared.extraCosts[tag] });
    }

    // Value side: Baseline + deviations
    if (manaOut >= 1) {
      valueLines.push({ label: 'Baseline +1 Energy', bp: cfg.flora.baselineEnergy });
    }
    if (manaOut >= 2) {
      valueLines.push({
        label: `Extra +${manaOut - 1} Energy ramp`,
        bp: round2((manaOut - 1) * cfg.flora.extraEnergyPerE),
      });
    }
    if (cap >= 1) {
      valueLines.push({ label: 'Baseline 1 Food Socket', bp: cfg.flora.baselineSocket });
    }
    if (cap >= 2) {
      valueLines.push({ label: 'Abundant (2nd Socket)', bp: cfg.flora.abundantSecondSocket });
    }
    if (cap >= 3) {
      flags.push('LEGACY_ABUNDANT_3');
    }
    if (def.aspects.length >= 2) {
      if (manaOut >= 1) {
        valueLines.push({ label: 'Dual-aspect Energy fixing', bp: cfg.flora.dualAspectEnergy });
      }
      if (cap >= 1) {
        valueLines.push({ label: 'Flexible dual-aspect Socket', bp: cfg.flora.dualAspectSocket });
      }
    }
    if (def.keywords.includes('Weathered')) {
      valueLines.push({ label: 'Keyword: Weathered', bp: cfg.flora.weatheredValue });
    }

    // Hard design guardrail: Plants should NOT have active combat/removal Exert abilities!
    const hasActivePlantAbility = Boolean(def.canExertAbility);
    if (hasActivePlantAbility) {
      flags.push('PLANT_ACTIVE_ABILITY');
    }
    appendEffectLines(
      annotation,
      valueLines,
      cfg,
      hasActivePlantAbility ? cfg.flora.activeAbilityMultiplier : 1,
      hasActivePlantAbility ? `Repeatable Plant Exert ${cfg.flora.activeAbilityMultiplier}×` : undefined
    );
  } else if (track === 'prey') {
    // =========================================================================
    // TRACK 2: PREY — 2-PLANT (1 ASPECT + 1◇) & 1 PREDATOR-SOCKET BASELINE
    // =========================================================================
    const isInvasivePrey = def.foodReq.kind === 'invasive_opponent_plant';
    costLines.push({
      label: isInvasivePrey ? 'Invasive Parasite floor' : 'Prey 2-Plant baseline',
      bp: isInvasivePrey ? cfg.prey.invasiveFloor : cfg.prey.baseFloor,
    });
    if (def.manaCost > 0) {
      costLines.push({
        label: `Energy ${def.manaCost}E (convex)`,
        bp: round2(evaluateTrackManaBudget(def.manaCost, 'prey', cfg)),
      });
    }
    const tierBonus = cfg.prey.packTierBonus[def.tier];
    if (tierBonus > 0) {
      costLines.push({ label: `Pack ${def.tier} Prey tier`, bp: tierBonus });
    }
    appendStrictPipCosts(def, costLines, cfg);

    // Socket strictness credits (above 1+◇ baseline)
    let isOneSocket = false;
    if (def.foodReq.kind === 'plant') {
      if (def.foodReq.count <= 1) {
        isOneSocket = true;
      } else {
        const aspectReqCount = def.foodReq.aspectCount ?? def.foodReq.count;
        if (aspectReqCount >= 2) {
          costLines.push({ label: 'Strict 2-Aspect Plant hosts', bp: cfg.prey.strictTwoAspectBonus });
        }
        if (def.foodReq.eachAspect && def.foodReq.eachAspect.length >= 2) {
          costLines.push({ label: 'Strict dual-aspect hosts', bp: cfg.prey.eachAspectExtra });
        }
      }
    } else if (isInvasivePrey) {
      costLines.push({ label: 'Requires rival Plant socket', bp: cfg.prey.invasivePlantCredit });
    }

    appendPlayPrereqCost(def, costLines, cfg);
    if (def.entersExerted || (annotation.extraCostTags ?? []).includes('entersExerted')) {
      costLines.push({ label: 'Downside: Enters Exerted', bp: cfg.shared.extraCosts.entersExerted });
    }
    for (const tag of annotation.extraCostTags ?? []) {
      if (tag === 'entersExerted') continue;
      costLines.push({ label: `Cost: ${tag}`, bp: cfg.shared.extraCosts[tag] });
    }

    // Value side
    const f = def.forage ?? 0;
    if (f > 0) {
      valueLines.push({ label: `${f} Forage`, bp: round2(f * cfg.prey.foragePoint) });
      if (f > 3 && cfg.prey.forageAbove3Bonus > 0) {
        valueLines.push({
          label: `Heavy Forager (F>3)`,
          bp: round2((f - 3) * cfg.prey.forageAbove3Bonus),
        });
      }
    }
    if ((def.defensiveThreat ?? 0) > 0) {
      valueLines.push({
        label: `${def.defensiveThreat} Defensive Threat`,
        bp: round2((def.defensiveThreat ?? 0) * cfg.prey.defensiveThreatPoint),
      });
    }

    // 1-Socket acceleration surcharge!
    if (isOneSocket) {
      valueLines.push({
        label: '1-Socket Rush Acceleration',
        bp: cfg.prey.oneSocketSurcharge,
      });
    }

    // Predator socket offered (1 = baseline 0.00; 0 = Burrower downside credit; 2 = Abundant upside)
    const cap = isInvasivePrey ? 1 : (def.supportCapacity ?? 1);
    if (cap === 0) {
      valueLines.push({
        label: 'Downside: 0 Predator Sockets (Cannot Host)',
        bp: -cfg.prey.zeroPredatorSocketsCredit,
      });
    } else if (cap >= 2) {
      valueLines.push({ label: 'Abundant (2nd Predator Socket)', bp: cfg.prey.abundantSecondSocket });
    }

    // Keywords
    for (const kw of def.keywords) {
      const bp = cfg.keywords[kw] ?? 0;
      if (bp > 0) valueLines.push({ label: `Keyword: ${kw}`, bp });
    }

    // Curve-breaker stacking audit
    const breakers: string[] = [];
    if (isOneSocket) breakers.push('1-Socket');
    if (def.keywords.includes('Swift')) breakers.push('Swift');
    if (def.keywords.includes('Ambush')) breakers.push('Ambush');
    if (def.manaCost === 0) breakers.push('0E');
    if (breakers.length >= 2) {
      const penalty = round2((breakers.length - 1) * cfg.prey.stackedCurveBreakerPenalty);
      valueLines.push({
        label: `Stacked Curve-Breakers (${breakers.join(' + ')})`,
        bp: penalty,
      });
      flags.push(`STACKED_CURVE_BREAKERS:${breakers.join('+')}`);
    }

    const hasRepeatableExert = Boolean(def.canExertAbility);
    appendEffectLines(
      annotation,
      valueLines,
      cfg,
      hasRepeatableExert ? cfg.prey.repeatableExertMultiplier : 1,
      hasRepeatableExert ? `Repeatable Exert ${cfg.prey.repeatableExertMultiplier}×` : undefined
    );
  } else if (track === 'predator') {
    // =========================================================================
    // TRACK 3: PREDATOR — 2-PREY (1 ASPECT + 1◇) TERRITORIAL BASELINE
    // =========================================================================
    const isInvasivePred = def.foodReq.kind === 'invasive_opponent_prey';
    costLines.push({
      label: isInvasivePred ? 'Invasive Parasite floor' : 'Predator 2-Prey baseline',
      bp: isInvasivePred ? cfg.predator.invasiveFloor : cfg.predator.baseFloor,
    });
    if (def.manaCost > 0) {
      costLines.push({
        label: `Energy ${def.manaCost}E (convex)`,
        bp: round2(evaluateTrackManaBudget(def.manaCost, 'predator', cfg)),
      });
    }
    const tierBonus = cfg.predator.packTierBonus[def.tier];
    if (tierBonus > 0) {
      costLines.push({ label: `Pack ${def.tier} Predator tier`, bp: tierBonus });
    }
    appendStrictPipCosts(def, costLines, cfg);

    let isOneSocket = false;
    if (def.foodReq.kind === 'prey') {
      if (def.foodReq.count <= 1) {
        isOneSocket = true;
      } else {
        const aspectReqCount = def.foodReq.aspectCount ?? def.foodReq.count;
        if (aspectReqCount >= 2) {
          costLines.push({ label: 'Strict 2-Aspect Prey hosts', bp: cfg.predator.strictTwoAspectBonus });
        }
        if (def.foodReq.eachAspect && def.foodReq.eachAspect.length >= 2) {
          costLines.push({ label: 'Strict dual-aspect prey hosts', bp: cfg.predator.eachAspectExtra });
        }
      }
    } else if (def.foodReq.kind === 'invasive_opponent_prey') {
      costLines.push({ label: 'Requires rival Prey socket', bp: cfg.predator.invasivePreyCredit });
    }

    if (def.keywords.includes('Apex Displace')) {
      costLines.push({
        label: 'Mandatory Apex Displace',
        bp: cfg.predator.apexDisplaceMandatory,
      });
    }

    appendPlayPrereqCost(def, costLines, cfg);
    if (def.entersExerted || (annotation.extraCostTags ?? []).includes('entersExerted')) {
      costLines.push({ label: 'Downside: Enters Exerted', bp: cfg.shared.extraCosts.entersExerted });
    }
    for (const tag of annotation.extraCostTags ?? []) {
      if (tag === 'entersExerted') continue;
      costLines.push({ label: `Cost: ${tag}`, bp: cfg.shared.extraCosts[tag] });
    }

    // Value side
    const t = def.threat ?? 0;
    if (t > 0) {
      valueLines.push({ label: `${t} AoE Threat`, bp: round2(t * cfg.predator.threatPoint) });
      if (t > 2 && cfg.predator.apexThreatAbove2Bonus > 0) {
        valueLines.push({
          label: `Apex Standoff Dominance (T>2)`,
          bp: round2((t - 2) * cfg.predator.apexThreatAbove2Bonus),
        });
      }
    }

    if (isOneSocket) {
      valueLines.push({
        label: '1-Socket Predator Acceleration',
        bp: cfg.predator.oneSocketSurcharge,
      });
    }

    for (const kw of def.keywords) {
      const bp = cfg.keywords[kw] ?? 0;
      if (bp > 0) valueLines.push({ label: `Keyword: ${kw}`, bp });
    }

    const breakers: string[] = [];
    if (isOneSocket) breakers.push('1-Socket');
    if (def.keywords.includes('Swift')) breakers.push('Swift');
    if (def.keywords.includes('Ambush')) breakers.push('Ambush');
    if (def.keywords.includes('Pack')) breakers.push('Pack');
    if (def.manaCost <= 1 && !def.keywords.includes('Invasive')) breakers.push('≤1E');
    if (breakers.length >= 2) {
      const penalty = round2((breakers.length - 1) * cfg.predator.stackedCurveBreakerPenalty);
      valueLines.push({
        label: `Stacked Curve-Breakers (${breakers.join(' + ')})`,
        bp: penalty,
      });
      flags.push(`STACKED_CURVE_BREAKERS:${breakers.join('+')}`);
    }

    // Active combat Exert abilities on permanent Predators generate virtual cards every turn!
    const hasRepeatableExert = Boolean(def.canExertAbility);
    appendEffectLines(
      annotation,
      valueLines,
      cfg,
      hasRepeatableExert ? cfg.predator.repeatableExertMultiplier : 1,
      hasRepeatableExert ? `Repeatable Exert ${cfg.predator.repeatableExertMultiplier}×` : undefined
    );
  } else {
    // =========================================================================
    // TRACK 4: PHENOMENA (Events vs. 2-Gen Forecast Weather vs. Permanent Adaptations)
    // =========================================================================
    const isAdaptation = def.kind === 'Adaptation';
    const isWeather = def.kind === 'Weather';
    const subtype: 'event' | 'weather' | 'adaptation' = isAdaptation ? 'adaptation' : isWeather ? 'weather' : 'event';
    costLines.push({
      label: isAdaptation
        ? 'Permanent Adaptation floor'
        : isWeather
          ? '2-Gen Climate Weather floor'
          : 'One-shot Event floor',
      bp: isAdaptation
        ? cfg.phenomenon.adaptationFloor
        : isWeather
          ? cfg.phenomenon.weatherFloor
          : cfg.phenomenon.oneShotFloor,
    });
    if (def.manaCost > 0) {
      costLines.push({
        label: `Energy ${def.manaCost}E (convex)`,
        bp: round2(evaluateTrackManaBudget(def.manaCost, 'phenomenon', cfg, subtype)),
      });
    }
    const tierBonus = isAdaptation
      ? cfg.phenomenon.adaptationPackTierBonus[def.tier]
      : isWeather
        ? cfg.phenomenon.weatherPackTierBonus[def.tier]
        : cfg.phenomenon.oneShotPackTierBonus[def.tier];
    if (tierBonus > 0) {
      costLines.push({ label: `Pack ${def.tier} Phenomenon tier`, bp: tierBonus });
    }
    appendStrictPipCosts(def, costLines, cfg);
    appendPlayPrereqCost(def, costLines, cfg);

    for (const tag of annotation.extraCostTags ?? []) {
      costLines.push({ label: `Cost: ${tag}`, bp: cfg.shared.extraCosts[tag] });
    }

    // Adaptation Hard Guardrails (ASPECT_PIE.md):
    // Adaptations are personal evolved biology — ban repeatable removal, hard lockouts, and unconditional Biomass printing!
    if (isAdaptation) {
      const bannedAdaptationTags = new Set<EffectTag>([
        'stress_rival_plant',
        'parch_rival_plant',
        'stress_rival_exposed_small_prey',
        'stress_rival_exposed_any',
        'stress_rival_sheltered_any',
        'snap_trap_minus_2f_or_stress',
        'lock_niche_slots_gen',
        'direct_bio_1',
      ]);
      if (annotation.effectTags.some(t => bannedAdaptationTags.has(t))) {
        flags.push('ADAPTATION_BANNED_EFFECT');
      }
    }

    // Value side
    if (def.altExertCost && !def.altExertCost.mandatory && def.altExertCost.discount > 0) {
      valueLines.push({
        label: `Optional -${def.altExertCost.discount}E alt exert`,
        bp: round2(def.altExertCost.discount * cfg.shared.optionalAltDiscountPerMana),
      });
    }
    appendEffectLines(annotation, valueLines, cfg, 1);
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

  if (def.tier === 3 && track !== 'flora' && def.manaCost <= 2 && def.playPrereq.kind === 'none') {
    flags.push('CHEAP_EPOCH3_CURVE');
  }
  if (annotation.notes) flags.push(annotation.notes);

  return {
    id: def.id,
    name: def.name,
    kind: def.kind,
    track,
    trackLabel: TRACK_LABELS[track],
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
