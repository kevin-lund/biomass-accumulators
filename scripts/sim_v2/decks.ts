import { CARDS_V2 } from './cards';
import type { BiomeDeckDef } from './types';

/**
 * v1.3 Constructed 36-Card Dual-Aspect Biome Decks (12 Pack I / 12 Pack II / 12 Pack III)
 * - ~40%–45% Phenomena share across every deck so Spells drive turn-to-turn play around durable Creature anchors.
 * - Standardized 2x Pack II 1-Socket Predators per Biome so Epoch II combat arrives reliably on Gen 4–5.
 * - 100% coverage of all v1.3 Core Set cards across the 10 Biomes.
 */
export const BIOME_DECKS: BiomeDeckDef[] = [
  // =========================================================================
  // 1. V+A — SAVANNA (The Sunlit Stampede)
  // =========================================================================
  {
    id: 'VA_SAVANNA',
    name: 'V+A Savanna',
    aspects: ['V', 'A'],
    pack1: [
      // 5 Flora (0 Pack I Abundant!)
      'sunlit_fern',
      'mossy_fern_glade',
      'sun_cracked_scrub',
      'saguaro_sentinel',
      'umbrella_acacia',
      // 4 Prey
      'woodland_elk',
      'dune_jerboa',
      'pronghorn_runner',
      'canyon_jackal',
      // 3 Phenomena
      'sunbreak_surge',
      'scorched_charge',
      'solar_surge',
    ],
    pack2: [
      // 2 Flora
      'banyan_grove',
      'alkali_saltpan',
      // 2x 1-Socket Predators + 3 Creatures
      'canopy_owl',
      'sidewinder_stalker',
      'dam_building_beaver',
      'caracal_striker',
      'wildebeest_stampede',
      // 5 Phenomena
      'pollen_bloom',
      'understory_canopy',
      'sirocco_break',
      'sunburn_barrage',
      'dry_season_brushfire',
    ],
    pack3: [
      // 1 Flora + 5 Creatures
      'cathedral_redwood',
      'forest_gaur',
      'gemsbok_charger',
      'martial_eagle',
      'savanna_bull_elephant',
      'savanna_bull_elephant',
      // 6 Phenomena
      'primeval_climax',
      'overgrowth_cataclysm',
      'overgrowth_cataclysm',
      'red_dust_haboob',
      'pyroclastic_surge',
      'pyroclastic_surge',
    ],
  },

  // =========================================================================
  // 2. V+Q — WETLAND / DELTA
  // =========================================================================
  {
    id: 'VQ_WETLAND',
    name: 'V+Q Wetland',
    aspects: ['V', 'Q'],
    pack1: [
      // 5 Flora
      'sunlit_fern',
      'mossy_fern_glade',
      'kelp_bed',
      'tidal_estuary',
      'mangrove_roots',
      // 3 Prey
      'woodland_elk',
      'canopy_finch',
      'krill_swarm',
      // 4 Phenomena
      'morning_dew',
      'sunbreak_surge',
      'riptide',
      'high_tide',
    ],
    pack2: [
      // 2 Flora
      'banyan_grove',
      'giant_kelp',
      // 2x 1-Socket Predators + 3 Creatures
      'canopy_owl',
      'orca_outrider',
      'dam_building_beaver',
      'leatherback_voyager',
      'giant_capybara',
      // 5 Phenomena
      'pollen_bloom',
      'root_reclamation',
      'tidal_surge',
      'floodplain_surge',
      'floodplain_surge',
    ],
    pack3: [
      // 1 Flora + 5 Creatures
      'cathedral_redwood',
      'forest_gaur',
      'blue_whale',
      'orca_matriarch',
      'giant_river_otter',
      'giant_river_otter',
      // 6 Phenomena
      'primeval_climax',
      'overgrowth_cataclysm',
      'overgrowth_cataclysm',
      'jet_stream',
      'pelagic_mastery',
      'pelagic_mastery',
    ],
  },

  // =========================================================================
  // 3. V+F — BOREAL TAIGA
  // =========================================================================
  {
    id: 'VF_BOREAL_TAIGA',
    name: 'V+F Boreal Taiga',
    aspects: ['V', 'F'],
    pack1: [
      // 5 Flora
      'sunlit_fern',
      'mossy_fern_glade',
      'permafrost_lichen',
      'boreal_spruce',
      'taiga_larch',
      // 3 Prey
      'woodland_elk',
      'dall_ram',
      'tundra_caribou',
      // 4 Phenomena
      'morning_dew',
      'sunbreak_surge',
      'hoarfrost_shell',
      'rime_squall',
    ],
    pack2: [
      // 2 Flora
      'banyan_grove',
      'ancient_permafrost_pine',
      // 2x 1-Socket Predators + 4 Creatures
      'canopy_owl',
      'arctic_wolf',
      'bracken_tapir',
      'timber_wolf',
      'boreal_moose',
      'taiga_wolverine',
      // 4 Phenomena
      'pollen_bloom',
      'understory_canopy',
      'glacier_seal',
      'winter_reserve',
    ],
    pack3: [
      // 1 Flora + 5 Creatures
      'cathedral_redwood',
      'silverback_guardian',
      'woolly_mammoth',
      'polar_bear',
      'forest_gaur',
      'silverback_guardian',
      // 6 Phenomena
      'primeval_climax',
      'overgrowth_cataclysm',
      'polar_vortex',
      'permafrost_reign',
      'winter_timberline',
      'winter_timberline',
    ],
  },

  // =========================================================================
  // 4. V+U — MYCELIAL UNDERSTORY
  // =========================================================================
  {
    id: 'VU_UNDERSTORY',
    name: 'V+U Understory',
    aspects: ['V', 'U'],
    pack1: [
      // 5 Flora
      'sunlit_fern',
      'mossy_fern_glade',
      'shadowcap_mycelium',
      'rot_vein_shelf',
      'nurse_log',
      // 4 Prey
      'canopy_finch',
      'burying_beetle',
      'marrow_millipede',
      'death_cap_hopper',
      // 3 Phenomena
      'sunbreak_surge',
      'festering_wound',
      'spore_snare',
    ],
    pack2: [
      // 1 Flora
      'banyan_grove',
      // 2x 1-Socket Predators + 4 Creatures
      'canopy_owl',
      'marrow_jackal',
      'dam_building_beaver',
      'bracken_tapir',
      'cordyceps_tendril',
      'truffle_boar',
      // 5 Phenomena
      'root_reclamation',
      'new_moon',
      'mycelial_network',
      'mycorrhizal_bloom',
      'mycorrhizal_bloom',
    ],
    pack3: [
      // 1 Flora + 5 Creatures
      'titan_corpse_flower',
      'forest_gaur',
      'silverback_guardian',
      'spore_crown_stag',
      'clouded_leopard',
      'clouded_leopard',
      // 6 Phenomena
      'primeval_climax',
      'overgrowth_cataclysm',
      'reapers_toll',
      'compost_necromancy',
      'compost_necromancy',
      'black_spore_blight',
    ],
  },

  // =========================================================================
  // 5. A+Q — TIDAL OASIS
  // =========================================================================
  {
    id: 'AQ_TIDAL_OASIS',
    name: 'A+Q Tidal Oasis',
    aspects: ['A', 'Q'],
    pack1: [
      // 5 Flora
      'sun_cracked_scrub',
      'saguaro_sentinel',
      'kelp_bed',
      'tidal_estuary',
      'oasis_date_palm',
      // 4 Prey
      'dune_jerboa',
      'pronghorn_runner',
      'krill_swarm',
      'salt_flat_flamingo',
      // 3 Phenomena
      'scorched_charge',
      'solar_surge',
      'riptide',
    ],
    pack2: [
      // 1 Flora
      'giant_kelp',
      // 2x 1-Socket Predators + 5 Creatures
      'sidewinder_stalker',
      'orca_outrider',
      'collared_peccary',
      'caracal_striker',
      'leatherback_voyager',
      'hammerhead_shark',
      'wadi_monitor',
      // 4 Phenomena
      'sirocco_break',
      'sunburn_barrage',
      'tidal_surge',
      'scorching_drought',
    ],
    pack3: [
      // 5 Creatures
      'gemsbok_charger',
      'martial_eagle',
      'blue_whale',
      'orca_matriarch',
      'martial_eagle',
      // 7 Phenomena
      'crucible_grit',
      'pyroclastic_surge',
      'jet_stream',
      'pelagic_mastery',
      'red_dust_haboob',
      'flash_flood',
      'flash_flood',
    ],
  },

  // =========================================================================
  // 6. A+F — ALPINE STEPPE (De-Cluttered Weather + Dune Jerboa + Scorched Charge!)
  // =========================================================================
  {
    id: 'AF_ALPINE_STEPPE',
    name: 'A+F Alpine Steppe',
    aspects: ['A', 'F'],
    pack1: [
      // 5 Flora
      'sun_cracked_scrub',
      'saguaro_sentinel',
      'permafrost_lichen',
      'boreal_spruce',
      'steppe_feathergrass',
      // 4 Prey
      'dune_jerboa',
      'pronghorn_runner',
      'canyon_jackal',
      'tundra_caribou',
      // 3 Phenomena
      'scorched_charge',
      'hoarfrost_shell',
      'rime_squall',
    ],
    pack2: [
      // 1 Flora
      'alkali_saltpan',
      // 2x 1-Socket Predators + 4 Creatures
      'sidewinder_stalker',
      'arctic_wolf',
      'collared_peccary',
      'musk_ox',
      'caracal_striker',
      'altai_ibex',
      // 5 Phenomena (clean 2-Weather discipline!)
      'sirocco_break',
      'sunburn_barrage',
      'scorching_drought',
      'chinook_melt',
      'chinook_melt',
    ],
    pack3: [
      // 6 Creatures
      'gemsbok_charger',
      'martial_eagle',
      'woolly_mammoth',
      'polar_bear',
      'steppe_lammergeier',
      'steppe_lammergeier',
      // 6 Phenomena
      'pyroclastic_surge',
      'pyroclastic_surge',
      'crucible_grit',
      'polar_vortex',
      'permafrost_reign',
      'red_dust_haboob',
    ],
  },

  // =========================================================================
  // 7. A+U — NOCTURNAL DESERT
  // =========================================================================
  {
    id: 'AU_NOCTURNAL_DESERT',
    name: 'A+U Nocturnal Desert',
    aspects: ['A', 'U'],
    pack1: [
      // 5 Flora
      'sun_cracked_scrub',
      'saguaro_sentinel',
      'shadowcap_mycelium',
      'rot_vein_shelf',
      'night_blooming_cereus',
      // 3 Prey
      'dune_jerboa',
      'canyon_jackal',
      'burying_beetle',
      // 4 Phenomena
      'scorched_charge',
      'solar_surge',
      'festering_wound',
      'spore_snare',
    ],
    pack2: [
      // 1 Flora
      'alkali_saltpan',
      // 2x 1-Socket Predators + 4 Creatures
      'sidewinder_stalker',
      'marrow_jackal',
      'cordyceps_tendril',
      'dune_deathstalker',
      'horned_sand_viper',
      'trapdoor_huntsman',
      // 5 Phenomena
      'sirocco_break',
      'sunburn_barrage',
      'scorching_drought',
      'new_moon',
      'mycelial_network',
    ],
    pack3: [
      // 5 Creatures
      'martial_eagle',
      'gemsbok_charger',
      'spore_crown_stag',
      'nocturne_shrike',
      'nocturne_shrike',
      // 7 Phenomena
      'red_dust_haboob',
      'pyroclastic_surge',
      'crucible_grit',
      'reapers_toll',
      'black_spore_blight',
      'scorched_mycelium',
      'scorched_mycelium',
    ],
  },

  // =========================================================================
  // 8. Q+F — POLAR SEA
  // =========================================================================
  {
    id: 'QF_POLAR_SEA',
    name: 'Q+F Polar Sea',
    aspects: ['Q', 'F'],
    pack1: [
      // 5 Flora
      'kelp_bed',
      'tidal_estuary',
      'permafrost_lichen',
      'boreal_spruce',
      'glacial_kelp',
      // 4 Prey
      'krill_swarm',
      'reef_manta',
      'tundra_caribou',
      'harp_seal',
      // 3 Phenomena
      'riptide',
      'hoarfrost_shell',
      'rime_squall',
    ],
    pack2: [
      // 1 Flora
      'ancient_permafrost_pine',
      // 2x 1-Socket Predators + 5 Creatures
      'orca_outrider',
      'arctic_wolf',
      'cleaner_wrasse',
      'leatherback_voyager',
      'hammerhead_shark',
      'musk_ox',
      'leopard_seal',
      // 4 Phenomena
      'tidal_surge',
      'glacier_seal',
      'whiteout_blizzard',
      'winter_reserve',
    ],
    pack3: [
      // 5 Creatures
      'blue_whale',
      'orca_matriarch',
      'woolly_mammoth',
      'polar_bear',
      'blue_whale',
      // 7 Phenomena
      'jet_stream',
      'pelagic_mastery',
      'polar_vortex',
      'permafrost_reign',
      'permafrost_reign',
      'calving_glacier',
      'calving_glacier',
    ],
  },

  // =========================================================================
  // 9. Q+U — ABYSSAL TRENCH
  // =========================================================================
  {
    id: 'QU_ABYSSAL_TRENCH',
    name: 'Q+U Abyssal Trench',
    aspects: ['Q', 'U'],
    pack1: [
      // 5 Flora
      'kelp_bed',
      'tidal_estuary',
      'shadowcap_mycelium',
      'rot_vein_shelf',
      'hydrothermal_vent',
      // 4 Prey
      'krill_swarm',
      'reef_manta',
      'burying_beetle',
      'death_cap_hopper',
      // 3 Phenomena
      'riptide',
      'high_tide',
      'spore_snare',
    ],
    pack2: [
      // 1 Flora
      'giant_kelp',
      // 2x 1-Socket Predators + 5 Creatures
      'orca_outrider',
      'marrow_jackal',
      'leatherback_voyager',
      'hammerhead_shark',
      'dusk_leech_moth',
      'vampire_squid',
      'abyssal_anglerfish',
      // 4 Phenomena
      'tidal_surge',
      'new_moon',
      'mycelial_network',
      'tidal_surge',
    ],
    pack3: [
      // 1 Flora + 4 Creatures
      'titan_corpse_flower',
      'blue_whale',
      'spore_crown_stag',
      'nocturne_shrike',
      'blue_whale',
      // 7 Phenomena
      'jet_stream',
      'pelagic_mastery',
      'reapers_toll',
      'compost_necromancy',
      'black_spore_blight',
      'whale_fall',
      'whale_fall',
    ],
  },

  // =========================================================================
  // 10. F+U — PERMAFROST CAVERN
  // =========================================================================
  {
    id: 'FU_PERMAFROST_CAVERN',
    name: 'F+U Permafrost Cavern',
    aspects: ['F', 'U'],
    pack1: [
      // 5 Flora
      'permafrost_lichen',
      'boreal_spruce',
      'shadowcap_mycelium',
      'rot_vein_shelf',
      'glacier_cave_moss',
      // 3 Prey
      'dall_ram',
      'burying_beetle',
      'death_cap_hopper',
      // 4 Phenomena
      'hoarfrost_shell',
      'rime_squall',
      'festering_wound',
      'spore_snare',
    ],
    pack2: [
      // 1 Flora
      'ancient_permafrost_pine',
      // 2x 1-Socket Predators + 4 Creatures
      'arctic_wolf',
      'marrow_jackal',
      'snow_leopard',
      'dusk_leech_moth',
      'trapdoor_huntsman',
      'rime_back_badger',
      // 5 Phenomena
      'glacier_seal',
      'whiteout_blizzard',
      'mycelial_network',
      'hollow_permafrost',
      'hollow_permafrost',
    ],
    pack3: [
      // 1 Flora + 5 Creatures
      'titan_corpse_flower',
      'woolly_mammoth',
      'polar_bear',
      'nocturne_shrike',
      'permafrost_cave_lion',
      'permafrost_cave_lion',
      // 6 Phenomena
      'polar_vortex',
      'permafrost_reign',
      'reapers_toll',
      'compost_necromancy',
      'black_spore_blight',
      'black_spore_blight',
    ],
  },
];

export function validateDecks(): { ok: boolean; errors: string[]; missingCards: string[]; phenomPct: number } {
  const errors: string[] = [];
  const seen = new Set<string>();
  let totalSlots = 0;
  let totalPhenom = 0;

  for (const d of BIOME_DECKS) {
    if (d.pack1.length !== 12) errors.push(`${d.id}: pack1 has ${d.pack1.length} (expected 12)`);
    if (d.pack2.length !== 12) errors.push(`${d.id}: pack2 has ${d.pack2.length} (expected 12)`);
    if (d.pack3.length !== 12) errors.push(`${d.id}: pack3 has ${d.pack3.length} (expected 12)`);
    for (const [tier, list] of [
      [1, d.pack1],
      [2, d.pack2],
      [3, d.pack3],
    ] as const) {
      for (const cid of list) {
        totalSlots++;
        const def = CARDS_V2[cid];
        if (!def) {
          errors.push(`${d.id}: unknown card ${cid}`);
        } else {
          if (def.kind === 'Event' || def.kind === 'Weather' || def.kind === 'Adaptation') totalPhenom++;
          if (def.pack !== tier) {
            errors.push(`${d.id}: card ${cid} is Pack ${def.pack}, placed in Pack ${tier}`);
          }
          for (const a of def.aspects) {
            if (!d.aspects.includes(a)) {
              errors.push(`${d.id}: card ${cid} has aspect ${a} outside ${d.aspects.join('+')}`);
            }
          }
          seen.add(cid);
        }
      }
    }
  }
  const missingCards = Object.keys(CARDS_V2).filter(id => !seen.has(id));
  if (missingCards.length > 0) {
    errors.push(`Missing ${missingCards.length} cards from Biome decks: ${missingCards.join(', ')}`);
  }
  return { ok: errors.length === 0, errors, missingCards, phenomPct: (totalPhenom / totalSlots) * 100 };
}
