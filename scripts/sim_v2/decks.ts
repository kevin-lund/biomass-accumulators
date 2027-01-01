import { CARDS_V2 } from './cards';
import type { BiomeDeckDef } from './types';

/**
 * 10 Constructed 30-Card Dual-Aspect Biome Decks (12 Pack I / 10 Pack II / 8 Pack III)
 * - No Biologist abilities so the pure 120-card Core Set is tested honestly.
 * - Every single card in the 120-card Core Set appears across these 10 decks.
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
      // 6 Flora
      'sunlit_fern',
      'banyan_sapling',
      'sun_cracked_scrub',
      'saguaro_sentinel',
      'umbrella_acacia',
      'umbrella_acacia',
      // 4 Prey
      'woodland_elk',
      'canopy_finch',
      'dune_jerboa',
      'pronghorn_runner',
      // 2 Events (plus 1 Canyon Jackal? Keep 5 Prey / 1 Event or 4 Prey / 2 Events)
      'canyon_jackal',
      'solar_surge',
    ],
    pack2: [
      // V Pack II (4)
      'dam_building_beaver',
      'canopy_owl',
      'pollen_bloom',
      'understory_canopy',
      // A Pack II (4)
      'alkali_saltpan',
      'collared_peccary',
      'sidewinder_stalker',
      'caracal_striker',
      // V+A Pack II (2)
      'wildebeest_stampede',
      'dry_season_brushfire',
    ],
    pack3: [
      // V Pack III (3)
      'cathedral_redwood',
      'forest_gaur',
      'primeval_climax',
      // A Pack III (3)
      'gemsbok_charger',
      'martial_eagle',
      'red_dust_haboob',
      // V+A Pack III (2)
      'savanna_bull_elephant',
      'savanna_bull_elephant',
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
      // 6 Flora
      'sunlit_fern',
      'banyan_sapling',
      'kelp_bed',
      'tidal_estuary',
      'mangrove_roots',
      'mangrove_roots',
      // 4 Prey
      'woodland_elk',
      'canopy_finch',
      'krill_swarm',
      'reef_manta',
      // 2 Phenomena
      'morning_dew',
      'riptide',
    ],
    pack2: [
      // V Pack II (4)
      'dam_building_beaver',
      'bracken_tapir',
      'timber_wolf',
      'pollen_bloom',
      // Q Pack II (4)
      'giant_kelp',
      'leatherback_voyager',
      'orca_outrider',
      'tidal_surge',
      // V+Q Pack II (2)
      'giant_capybara',
      'floodplain_surge',
    ],
    pack3: [
      // V Pack III (3)
      'cathedral_redwood',
      'forest_gaur',
      'primeval_climax',
      // Q Pack III (3)
      'blue_whale',
      'orca_matriarch',
      'pelagic_mastery',
      // V+Q Pack III (2)
      'giant_river_otter',
      'giant_river_otter',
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
      // 6 Flora
      'sunlit_fern',
      'banyan_sapling',
      'permafrost_lichen',
      'boreal_spruce',
      'taiga_larch',
      'taiga_larch',
      // 4 Prey
      'woodland_elk',
      'canopy_finch',
      'dall_ram',
      'tundra_caribou',
      // 2 Events
      'morning_dew',
      'hoarfrost_shell',
    ],
    pack2: [
      // V Pack II (4)
      'bracken_tapir',
      'canopy_owl',
      'timber_wolf',
      'understory_canopy',
      // F Pack II (4)
      'ancient_permafrost_pine',
      'musk_ox',
      'arctic_wolf',
      'winter_reserve',
      // V+F Pack II (2)
      'boreal_moose',
      'taiga_wolverine',
    ],
    pack3: [
      // V Pack III (3)
      'cathedral_redwood',
      'silverback_guardian',
      'primeval_climax',
      // F Pack III (3)
      'woolly_mammoth',
      'polar_bear',
      'polar_vortex',
      // V+F Pack III (2)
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
      // 6 Flora
      'sunlit_fern',
      'banyan_sapling',
      'shadowcap_mycelium',
      'rot_vein_shelf',
      'nurse_log',
      'nurse_log',
      // 5 Prey
      'woodland_elk',
      'canopy_finch',
      'burying_beetle',
      'marrow_millipede',
      'death_cap_hopper',
      // 1 Event
      'morning_dew',
    ],
    pack2: [
      // V Pack II (4)
      'dam_building_beaver',
      'bracken_tapir',
      'timber_wolf',
      'root_reclamation',
      // U Pack II (4)
      'cordyceps_tendril',
      'marrow_jackal',
      'trapdoor_huntsman',
      'mycelial_network',
      // V+U Pack II (2)
      'truffle_boar',
      'mycorrhizal_bloom',
    ],
    pack3: [
      // V Pack III (3)
      'forest_gaur',
      'silverback_guardian',
      'primeval_climax',
      // U Pack III (3)
      'titan_corpse_flower',
      'spore_crown_stag',
      'reapers_toll',
      // V+U Pack III (2)
      'clouded_leopard',
      'clouded_leopard',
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
      // 6 Flora
      'sun_cracked_scrub',
      'saguaro_sentinel',
      'kelp_bed',
      'tidal_estuary',
      'oasis_date_palm',
      'oasis_date_palm',
      // 5 Prey (includes A+Q P1 Salt-Flat Flamingo!)
      'dune_jerboa',
      'pronghorn_runner',
      'krill_swarm',
      'reef_manta',
      'salt_flat_flamingo',
      // 1 Event
      'solar_surge',
    ],
    pack2: [
      // A Pack II (4)
      'collared_peccary',
      'sidewinder_stalker',
      'caracal_striker',
      'sirocco_break',
      // Q Pack II (4)
      'giant_kelp',
      'cleaner_wrasse',
      'leatherback_voyager',
      'hammerhead_shark',
      // A+Q Pack II (2 — Wadi Monitor is sole A+Q P2)
      'wadi_monitor',
      'wadi_monitor',
    ],
    pack3: [
      // A Pack III (3)
      'gemsbok_charger',
      'martial_eagle',
      'crucible_grit',
      // Q Pack III (3)
      'blue_whale',
      'jet_stream',
      'pelagic_mastery',
      // A+Q Pack III (2)
      'flash_flood',
      'flash_flood',
    ],
  },

  // =========================================================================
  // 6. A+F — ALPINE STEPPE
  // =========================================================================
  {
    id: 'AF_ALPINE_STEPPE',
    name: 'A+F Alpine Steppe',
    aspects: ['A', 'F'],
    pack1: [
      // 6 Flora
      'sun_cracked_scrub',
      'saguaro_sentinel',
      'permafrost_lichen',
      'boreal_spruce',
      'steppe_feathergrass',
      'steppe_feathergrass',
      // 4 Prey
      'pronghorn_runner',
      'canyon_jackal',
      'dall_ram',
      'tundra_caribou',
      // 2 Events
      'solar_surge',
      'hoarfrost_shell',
    ],
    pack2: [
      // A Pack II (4)
      'alkali_saltpan',
      'collared_peccary',
      'sidewinder_stalker',
      'scorching_drought',
      // F Pack II (4)
      'musk_ox',
      'snow_leopard',
      'whiteout_blizzard',
      'winter_reserve',
      // A+F Pack II (2)
      'altai_ibex',
      'chinook_melt',
    ],
    pack3: [
      // A Pack III (3)
      'gemsbok_charger',
      'martial_eagle',
      'red_dust_haboob',
      // F Pack III (3)
      'polar_bear',
      'polar_vortex',
      'permafrost_reign',
      // A+F Pack III (2)
      'steppe_lammergeier',
      'steppe_lammergeier',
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
      // 6 Flora
      'sun_cracked_scrub',
      'saguaro_sentinel',
      'shadowcap_mycelium',
      'rot_vein_shelf',
      'night_blooming_cereus',
      'night_blooming_cereus',
      // 4 Prey
      'dune_jerboa',
      'canyon_jackal',
      'burying_beetle',
      'marrow_millipede',
      // 2 Events
      'solar_surge',
      'festering_wound',
    ],
    pack2: [
      // A Pack II (4)
      'alkali_saltpan',
      'sidewinder_stalker',
      'sirocco_break',
      'scorching_drought',
      // U Pack II (4)
      'cordyceps_tendril',
      'marrow_jackal',
      'new_moon',
      'mycelial_network',
      // A+U Pack II (2)
      'dune_deathstalker',
      'horned_sand_viper',
    ],
    pack3: [
      // A Pack III (3)
      'martial_eagle',
      'red_dust_haboob',
      'crucible_grit',
      // U Pack III (3)
      'spore_crown_stag',
      'nocturne_shrike',
      'reapers_toll',
      // A+U Pack III (2)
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
      // 6 Flora
      'kelp_bed',
      'tidal_estuary',
      'permafrost_lichen',
      'boreal_spruce',
      'glacial_kelp',
      'glacial_kelp',
      // 4 Prey (includes Q+F P1 Harp Seal!)
      'krill_swarm',
      'reef_manta',
      'tundra_caribou',
      'harp_seal',
      // 2 Phenomena
      'high_tide',
      'hoarfrost_shell',
    ],
    pack2: [
      // Q Pack II (4)
      'cleaner_wrasse',
      'leatherback_voyager',
      'orca_outrider',
      'tidal_surge',
      // F Pack II (4)
      'ancient_permafrost_pine',
      'arctic_wolf',
      'glacier_seal',
      'winter_reserve',
      // Q+F Pack II (2 — Leopard Seal is sole Q+F P2)
      'leopard_seal',
      'leopard_seal',
    ],
    pack3: [
      // Q Pack III (3)
      'blue_whale',
      'orca_matriarch',
      'jet_stream',
      // F Pack III (3)
      'woolly_mammoth',
      'polar_bear',
      'permafrost_reign',
      // Q+F Pack III (2)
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
      // 6 Flora
      'kelp_bed',
      'tidal_estuary',
      'shadowcap_mycelium',
      'rot_vein_shelf',
      'hydrothermal_vent',
      'hydrothermal_vent',
      // 4 Prey
      'krill_swarm',
      'burying_beetle',
      'death_cap_hopper',
      'reef_manta',
      // 2 Phenomena
      'riptide',
      'high_tide',
    ],
    pack2: [
      // Q Pack II (4)
      'giant_kelp',
      'cleaner_wrasse',
      'leatherback_voyager',
      'hammerhead_shark',
      // U Pack II (4)
      'dusk_leech_moth',
      'trapdoor_huntsman',
      'new_moon',
      'mycelial_network',
      // Q+U Pack II (2)
      'vampire_squid',
      'abyssal_anglerfish',
    ],
    pack3: [
      // Q Pack III (3)
      'blue_whale',
      'jet_stream',
      'pelagic_mastery',
      // U Pack III (3)
      'titan_corpse_flower',
      'spore_crown_stag',
      'nocturne_shrike',
      // Q+U Pack III (2)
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
      // 6 Flora
      'permafrost_lichen',
      'boreal_spruce',
      'shadowcap_mycelium',
      'rot_vein_shelf',
      'glacier_cave_moss',
      'glacier_cave_moss',
      // 4 Prey
      'dall_ram',
      'tundra_caribou',
      'burying_beetle',
      'death_cap_hopper',
      // 2 Events
      'hoarfrost_shell',
      'festering_wound',
    ],
    pack2: [
      // F Pack II (4)
      'ancient_permafrost_pine',
      'snow_leopard',
      'glacier_seal',
      'whiteout_blizzard',
      // U Pack II (4)
      'dusk_leech_moth',
      'marrow_jackal',
      'trapdoor_huntsman',
      'mycelial_network',
      // F+U Pack II (2)
      'rime_back_badger',
      'hollow_permafrost',
    ],
    pack3: [
      // F Pack III (3)
      'woolly_mammoth',
      'polar_vortex',
      'permafrost_reign',
      // U Pack III (3)
      'titan_corpse_flower',
      'nocturne_shrike',
      'reapers_toll',
      // F+U Pack III (2)
      'permafrost_cave_lion',
      'permafrost_cave_lion',
    ],
  },
];

export function validateDecks(): { ok: boolean; errors: string[]; missingCards: string[] } {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const d of BIOME_DECKS) {
    if (d.pack1.length !== 12) errors.push(`${d.id}: pack1 has ${d.pack1.length} (expected 12)`);
    if (d.pack2.length !== 10) errors.push(`${d.id}: pack2 has ${d.pack2.length} (expected 10)`);
    if (d.pack3.length !== 8) errors.push(`${d.id}: pack3 has ${d.pack3.length} (expected 8)`);
    for (const [tier, list] of [
      [1, d.pack1],
      [2, d.pack2],
      [3, d.pack3],
    ] as const) {
      for (const cid of list) {
        const def = CARDS_V2[cid];
        if (!def) {
          errors.push(`${d.id}: unknown card ${cid}`);
        } else {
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
  return { ok: errors.length === 0, errors, missingCards };
}
