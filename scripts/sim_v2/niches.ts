import type { NicheBounty } from './types';

export type NicheTier =
  | 'early_g2'
  | 'early_g3'
  | 'early_g4'
  | 'mid_primary'
  | 'mid_utility'
  | 'climax_primary'
  | 'climax_utility';

export interface CoreNicheDef {
  id: string;
  name: string;
  tier: NicheTier;
  biomassPool: number;
  bounty: NicheBounty;
  summary: string;
}

/**
 * DL-023 Core Set Tiered Niche Deck (16 Niches)
 *
 * Schedule:
 * - Gen 1: 0 Niches (Setup)
 * - Gen 2: 1 Niche drawn from early_g2 (3B + light smoothing)
 * - Gen 3: 1 Niche drawn from early_g3 (4B + light tempo/cleanse)
 * - Gen 4: 1 Niche drawn from early_g4 (5B + single-step utility; Dam-Building Beaver shines!)
 * - Gen 5: 1 mid_primary (5B Feast) + 1 drawn from mid_utility (2-3B + tactical bounty)
 * - Gen 6+: 1 climax_primary (6B Feast) + 1 drawn from climax_utility (2-3B + climax bounty, no replacement until empty)
 */
export const CORE_NICHE_LIST: CoreNicheDef[] = [
  // ---- EARLY GEN 2 (3B Pure Momentum Skirmish — Zero Permanent Scaling!) ----
  {
    id: 'sunlit_clearing',
    name: 'Sunlit Clearing',
    tier: 'early_g2',
    biomassPool: 3,
    bounty: 'momentum_boon_g3',
    summary: '3B · Win: On Gen 3 only, your first Creature committed to a Niche gains +1F (Prey) or +1T (Predator) until Dusk.',
  },
  {
    id: 'alkali_mirage_pan',
    name: 'Alkali Mirage Pan',
    tier: 'early_g2',
    biomassPool: 3,
    bounty: 'rummage_1_impulse_g3',
    summary: '3B · Win: Rummage 1 and exile the top card of your Draw Pile (playable during Gen 3 only).',
  },

  // ---- EARLY GEN 3 (4B Transitional) ----
  {
    id: 'tidal_pool',
    name: 'Tidal Pool',
    tier: 'early_g3',
    biomassPool: 4,
    bounty: 'scout_1_bank_1c',
    summary: '4B · Win: Scout 1 and Bank +1C Energy for next Dawn.',
  },
  {
    id: 'blooming_oasis',
    name: 'Blooming Oasis',
    tier: 'early_g3',
    biomassPool: 4,
    bounty: 'cleanse_1_or_scout_1',
    summary: '4B · Win: Cleanse 1 friendly Organism (if none needed, Scout 1).',
  },

  // ---- EARLY GEN 4 (5B Single Centerpiece) ----
  {
    id: 'baobab_watering_hole',
    name: 'Baobab Watering Hole',
    tier: 'early_g4',
    biomassPool: 5,
    bounty: 'draw_1',
    summary: '5B · Win: Draw 1 card.',
  },
  {
    id: 'mangrove_labyrinth',
    name: 'Mangrove Labyrinth',
    tier: 'early_g4',
    biomassPool: 5,
    bounty: 'cleanse_1_scout_1',
    summary: '5B · Win: Cleanse 1 friendly Organism and Scout 1.',
  },
  {
    id: 'bioluminescent_understory',
    name: 'Bioluminescent Understory',
    tier: 'early_g4',
    biomassPool: 5,
    bounty: 'gain_fodder',
    summary: '5B · Win: Put 1 Fodder (0E · 1◇) onto your Flora row.',
  },

  // ---- MID GEN 5 (1 Pure Biomass 5B + 1 Low-Biomass Utility 2B) ----
  {
    id: 'great_stampede',
    name: 'Great Stampede',
    tier: 'mid_primary',
    biomassPool: 5,
    bounty: 'none',
    summary: '5B · Pure Primary Biomass Feast.',
  },
  {
    id: 'carrion_ridge',
    name: 'Carrion Ridge',
    tier: 'mid_utility',
    biomassPool: 2,
    bounty: 'wandering_pred_2t',
    summary: '2B · Win: Next Dawn, summon a 2T Wandering Predator token (0 Sockets, 1 Gen).',
  },
  {
    id: 'wind_scoured_ridge',
    name: 'Wind-Scoured Ridge',
    tier: 'mid_utility',
    biomassPool: 2,
    bounty: 'seize_initiative_draw_1',
    summary: '2B · Win: Seize Initiative next Gen (overrides Hard-Pass) and Draw 1.',
  },
  {
    id: 'flooded_loam_bank',
    name: 'Flooded Loam Bank',
    tier: 'mid_utility',
    biomassPool: 2,
    bounty: 'fodder_or_peat',
    summary: '2B · Win: Put 1 Fodder (0E · 1◇) or 1 Peat (+1C · 0S, entersExerted) onto your Flora row.',
  },

  // ---- CLIMAX GEN 6+ (1 Pure Biomass 6B + 1 Low-Biomass Utility 2B) ----
  {
    id: 'sunken_reef',
    name: 'Sunken Reef',
    tier: 'climax_primary',
    biomassPool: 6,
    bounty: 'none',
    summary: '6B · Pure Climax Primary Biomass Feast.',
  },
  {
    id: 'frozen_pass',
    name: 'Frozen Pass',
    tier: 'climax_utility',
    biomassPool: 2,
    bounty: 'wandering_pred_3t',
    summary: '2B · Win: Next Dawn, summon a 3T Wandering Predator token (0 Sockets, 1 Gen).',
  },
  {
    id: 'moonlit_bone_bed',
    name: 'Moonlit Bone-Bed',
    tier: 'climax_utility',
    biomassPool: 2,
    bounty: 'reclaim_discard',
    summary: '2B · Win: Return 1 non-Invasive card from Discard to hand (if empty, Scout 2 & Draw 1).',
  },
  {
    id: 'abyssal_upwelling',
    name: 'Abyssal Upwelling',
    tier: 'climax_utility',
    biomassPool: 2,
    bounty: 'scout_2_draw_1_trailing_cleanse',
    summary: '2B · Win: Scout 2 & Draw 1 (if trailing in Biomass, also Cleanse 1 friendly Organism).',
  },
  {
    id: 'gale_cut_gorge',
    name: 'Gale-Cut Gorge',
    tier: 'climax_utility',
    biomassPool: 2,
    bounty: 'bank_2c_flush',
    summary: '2B · Win: Bank +2C floating Energy for next Dawn, and you may Flush the queued Forecast.',
  },
];

export const CORE_NICHES: Record<string, CoreNicheDef> = Object.fromEntries(
  CORE_NICHE_LIST.map(n => [n.id, n])
);

export function getCoreNicheIdsByTier(tier: NicheTier): string[] {
  return CORE_NICHE_LIST.filter(n => n.tier === tier).map(n => n.id);
}
