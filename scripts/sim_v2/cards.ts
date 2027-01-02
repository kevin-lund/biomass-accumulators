import type { Aspect, CardDef, Keyword, PackTier } from './types';

function flora(
  id: string,
  name: string,
  aspects: Aspect[],
  pack: PackTier,
  cost: number,
  pips: (Aspect | Aspect[])[],
  energyAmount: number,
  energyAspects: Aspect[] | 'STAR' | 'MIX_VC' | 'MIX_UC',
  socketCount: number,
  socketAspects: Aspect[] | 'STAR',
  keywords: Keyword[] = []
): CardDef {
  return {
    id,
    name,
    aspects,
    pack,
    kind: 'Flora',
    cost,
    pips,
    energyAmount,
    energyAspects,
    socketsProv: { count: socketCount, aspects: socketAspects },
    foodReq: { hostKind: 'none', slots: [] },
    keywords,
  };
}

function prey(
  id: string,
  name: string,
  aspects: Aspect[],
  pack: PackTier,
  cost: number,
  pips: (Aspect | Aspect[])[],
  reqSlots: ('ANY' | Aspect[])[],
  provCount: number,
  provAspects: Aspect[] | 'STAR',
  forage: number,
  keywords: Keyword[] = [],
  hostKind: 'Flora' | 'rival_Flora' = 'Flora'
): CardDef {
  return {
    id,
    name,
    aspects,
    pack,
    kind: 'Prey',
    cost,
    pips,
    socketsProv: { count: provCount, aspects: provAspects },
    foodReq: { hostKind, slots: reqSlots },
    forage,
    keywords,
  };
}

function predator(
  id: string,
  name: string,
  aspects: Aspect[],
  pack: PackTier,
  cost: number,
  pips: (Aspect | Aspect[])[],
  reqSlots: ('ANY' | Aspect[])[],
  threat: number,
  keywords: Keyword[] = [],
  ward = 0
): CardDef {
  return {
    id,
    name,
    aspects,
    pack,
    kind: 'Predator',
    cost,
    pips,
    socketsProv: { count: 0, aspects: [] },
    foodReq: { hostKind: 'Prey', slots: reqSlots },
    threat,
    ward,
    keywords,
  };
}

function phenom(
  id: string,
  name: string,
  kind: 'Event' | 'Weather' | 'Adaptation',
  aspects: Aspect[],
  pack: PackTier,
  cost: number,
  pips: (Aspect | Aspect[])[],
  keywords: Keyword[] = []
): CardDef {
  return {
    id,
    name,
    aspects,
    pack,
    kind,
    cost,
    pips,
    foodReq: { hostKind: 'none', slots: [] },
    keywords,
  };
}

/**
 * v1.4 Core Set (DL-022 Phenomena Expansion — 140 Cards: 100 Mono [20/Aspect] + 40 Dual)
 * - 54 / 140 Phenomena (38.6%); Pack I Phenomena 10 -> 15 (31%)
 * - Adds 10 Executive-ratified Phenomena: Spring Sunshower (V), Ebb and Flow / Upwelling / Reef Sanctuary /
 *   Maelstrom (Q), Peat Fog (U), Nomad's Instinct (A), Still of Winter / Katabatic Gust / Glacial Avalanche (F).
 */
const ALL_CARDS_LIST: CardDef[] = [
  // =========================================================================
  // 1. MONO VERDANT (V) — 20 Cards
  // =========================================================================
  flora('sunlit_fern', 'Sunlit Fern', ['V'], 1, 0, [], 1, ['V'], 1, ['V']),
  flora('mossy_fern_glade', 'Mossy Glade', ['V'], 1, 0, [], 1, ['V'], 1, ['V']), // Clean 2nd Ready V Flora replacing Pack I Abundant
  prey('woodland_elk', 'Woodland Elk', ['V'], 1, 2, ['V'], [['V'], 'ANY'], 1, ['V'], 3),
  prey('canopy_finch', 'Canopy Finch', ['V'], 1, 1, ['V'], [['V'], 'ANY'], 1, ['V'], 2),
  phenom('morning_dew', 'Morning Dew', 'Event', ['V'], 1, 1, ['V']),
  phenom('sunbreak_surge', 'Sunbreak Surge', 'Event', ['V'], 1, 1, ['V']), // v1.3 Pack I: Cleanse 1 OR +2F Dusk; Clear Skies -> Draw 1
  phenom('spring_sunshower', 'Spring Sunshower', 'Weather', ['V'], 1, 1, ['V']), // v1.4 DL-022: Lingering 1-Dusk Weather; Clear Skies ETB +1F; 1st Prey -1E (min 1); Niche Pools +1
  flora('banyan_grove', 'Banyan Grove', ['V'], 2, 1, ['V'], 1, ['V'], 2, ['V'], ['Abundant', 'entersExerted']), // v1.3.1 DL-019: 1V, entersExerted, +1V Exert · 2V sockets!
  prey('dam_building_beaver', 'Dam-Building Beaver', ['V'], 2, 2, ['V'], [['V'], 'ANY'], 1, ['V'], 2, ['Displace']),
  prey('bracken_tapir', 'Bracken Tapir', ['V'], 2, 2, ['V'], [['V'], 'ANY'], 1, ['V'], 3),
  predator('canopy_owl', 'Canopy Owl', ['V'], 2, 1, ['V'], [['V']], 0, [], 1),
  predator('timber_wolf', 'Timber Wolf', ['V'], 2, 2, ['V'], [['V'], 'ANY'], 2, ['Pack']),
  phenom('root_reclamation', 'Root Reclamation', 'Event', ['V'], 2, 2, ['V']), // v1.3 Mode 2 adds +1F Dusk
  phenom('pollen_bloom', 'Pollen Bloom', 'Weather', ['V'], 2, 2, ['V']),
  phenom('understory_canopy', 'Understory Canopy', 'Adaptation', ['V'], 2, 2, ['V']),
  flora('cathedral_redwood', 'Cathedral Redwood', ['V'], 3, 2, ['V'], 2, 'MIX_VC', 2, ['V'], ['Abundant', 'entersExerted']), // 2E + entersExerted
  prey('forest_gaur', 'Forest Gaur', ['V'], 3, 3, ['V', 'V'], [['V'], 'ANY'], 1, ['V'], 4, ['Displace']), // v1.3.1 ETB +1F to other friendly Prey unconditionally!
  predator('silverback_guardian', 'Silverback Guardian', ['V'], 3, 3, ['V', 'V'], [['V'], 'ANY'], 1, ['Displace'], 3),
  phenom('primeval_climax', 'Primeval Climax', 'Adaptation', ['V'], 3, 4, ['V', 'V']), // v1.3.1 >=4 Healthy Flora + contest >=2 Niches -> +1B/win (up to +3B)
  phenom('overgrowth_cataclysm', 'Overgrowth Cataclysm', 'Event', ['V'], 3, 5, ['V', 'V']), // v1.3 5E: double Prey Forage in 1 Niche + temp 4B Sunlit Glade!

  // =========================================================================
  // 2. MONO AQUATIC (Q) — 20 Cards
  // =========================================================================
  flora('kelp_bed', 'Kelp Bed', ['Q'], 1, 0, [], 1, ['Q'], 1, 'STAR'),
  flora('tidal_estuary', 'Tidal Estuary', ['Q'], 1, 0, [], 1, 'STAR', 1, ['Q'], ['entersExerted']),
  prey('krill_swarm', 'Krill Swarm', ['Q'], 1, 1, ['Q'], [['Q'], 'ANY'], 1, 'STAR', 1, ['Perish']), // DL-024 Pivot Tax: 2F -> 1F; ETB Scout 1
  prey('reef_manta', 'Reef Manta', ['Q'], 1, 2, ['Q'], [['Q'], 'ANY'], 1, ['Q'], 2, ['Nomadic']), // DL-024 solo +1F gated to controlling Sheltered Prey at Home
  phenom('ebb_and_flow', 'Ebb and Flow', 'Event', ['Q'], 1, 1, ['Q']), // DL-024 Mode 1 Scout 1 + draw 1 + Migrate; Mode 2 Exposed opp Prey -1F (min 1) & lose Named Slot + draw 1
  phenom('riptide', 'Riptide', 'Event', ['Q'], 1, 2, ['Q']), // v1.3 opposing bounce -> Scout 1; own -> Draw 1
  phenom('high_tide', 'High Tide', 'Weather', ['Q'], 1, 2, ['Q']),
  flora('giant_kelp', 'Giant Kelp', ['Q'], 2, 1, ['Q'], 2, ['Q'], 1, 'STAR', ['entersExerted']),
  prey('cleaner_wrasse', 'Cleaner Wrasse', ['Q'], 2, 1, ['Q'], [['Q']], 0, ['Q'], 0, ['ShelterOnly']),
  prey('leatherback_voyager', 'Leatherback Voyager', ['Q'], 2, 2, ['Q'], [['Q'], 'ANY'], 1, ['Q'], 3, ['Drift']), // DL-025: 2F -> 3F base (4F + Gorge 1 solo)!
  predator('orca_outrider', 'Orca Outrider', ['Q'], 2, 1, ['Q'], [['Q']], 1, ['Pack']),
  predator('hammerhead_shark', 'Hammerhead Shark', ['Q'], 2, 2, ['Q'], [['Q'], 'ANY'], 2, ['Drift', 'Nomadic', 'Pack']), // DL-025: +Pack at honest 2T!
  phenom('tidal_surge', 'Tidal Surge', 'Event', ['Q'], 2, 2, ['Q']), // v1.3 Mode 3 always Draw 1 + Flush!
  phenom('upwelling', 'Upwelling', 'Event', ['Q'], 2, 2, ['Q']), // v1.4 DL-022: Scout 1; Mode 1 Niche/Currents Prey +2F (solo -> draw 1); Mode 2 Pred +1T & Pack
  phenom('reef_sanctuary', 'Reef Sanctuary', 'Adaptation', ['Q'], 2, 2, ['Q']), // DL-025: 1/Gen Currents commit -> Scout 1; Dusk Drift win -> draw 1 (dropped double-gate!)
  prey('blue_whale', 'Blue Whale', ['Q'], 3, 4, ['Q', 'Q'], [['Q'], ['Q'], 'ANY'], 0, ['Q'], 7, ['Drift', 'Gorge 2', 'Displace']), // DL-025: 6F -> 7F (keep Gorge 2 & Exposed/Stressed bounce!)
  predator('orca_matriarch', 'Orca Matriarch', ['Q'], 3, 4, ['Q', 'Q'], [['Q'], 'ANY'], 4, ['Pack']),
  phenom('jet_stream', 'Jet Stream', 'Weather', ['Q'], 3, 3, ['Q', 'Q']), // v1.3 immediate sky authority + Scout 3 + Draw 1!
  phenom('pelagic_mastery', 'Pelagic Mastery', 'Adaptation', ['Q'], 3, 3, ['Q', 'Q']), // v1.3.1 DL-019: Sheltered Prey + solo win -> +1B!
  phenom('maelstrom', 'Maelstrom', 'Event', ['Q'], 3, 4, ['Q', 'Q']), // v1.4 DL-022: 4E (2Q+2) Bounce up to 2 Exposed/Stressed unanchored opp Creatures + Drift 1 Prey + Scout 2

  // =========================================================================
  // 3. MONO UMBRAL (U) — 20 Cards
  // =========================================================================
  flora('shadowcap_mycelium', 'Shadowcap Mycelium', ['U'], 1, 0, [], 1, ['U'], 1, ['U']),
  flora('rot_vein_shelf', 'Rot-Vein Shelf', ['U'], 1, 0, [], 1, ['U'], 1, ['U']),
  prey('burying_beetle', 'Burying Beetle', ['U'], 1, 2, ['U'], [['U'], 'ANY'], 1, ['U'], 2, ['Perish']), // DL-024 Pivot Tax: 3F -> 2F!
  prey('marrow_millipede', 'Marrow Millipede', ['U'], 1, 1, ['U'], [['U'], 'ANY'], 1, ['U'], 2, ['Saprophyte']),
  prey('death_cap_hopper', 'Death-Cap Hopper', ['U'], 1, 2, ['U'], [['U'], 'ANY'], 1, ['U'], 2, ['Ambush', 'Perish']), // DL-024 Secondary Rush: 2E 2F Ambush (self-Stresses at Dusk if Ambushed!)
  phenom('festering_wound', 'Festering Wound', 'Event', ['U'], 1, 2, ['U']), // v1.3 Draw 1 if it kills!
  phenom('spore_snare', 'Spore Snare', 'Event', ['U'], 1, 1, ['U']), // v1.3 Pack I: Stress Exposed Prey <=2F (or exile 2 to Stress any Exposed Prey!)
  phenom('peat_fog', 'Peat Fog', 'Weather', ['U'], 1, 1, ['U']), // v1.4 DL-022: Flora count as Stressed for Saprophytes; Dusk death/Overwhelm -> draw 1
  prey('cordyceps_tendril', 'Cordyceps Tendril', ['U'], 2, 2, ['U'], ['ANY'], 0, ['U'], 0, ['Invasive'], 'rival_Flora'),
  prey('dusk_leech_moth', 'Dusk-Leech Moth', ['U'], 2, 3, ['U'], [['U'], 'ANY'], 1, ['U'], 2, ['Ambush']),
  predator('marrow_jackal', 'Marrow Jackal', ['U'], 2, 1, ['U'], [['U']], 1, ['Saprophyte', 'Perish']),
  predator('trapdoor_huntsman', 'Trapdoor Huntsman', ['U'], 2, 3, ['U'], [['U'], 'ANY'], 3, ['Ambush']),
  phenom('new_moon', 'New Moon', 'Weather', ['U'], 2, 2, ['U']),
  phenom('mycelial_network', 'Mycelial Network', 'Adaptation', ['U'], 2, 2, ['U']),
  flora('titan_corpse_flower', 'Titan Corpse-Flower', ['U'], 3, 2, ['U'], 2, 'MIX_UC', 1, ['U'], ['entersExerted']),
  prey('spore_crown_stag', 'Spore-Crown Stag', ['U'], 3, 3, ['U'], [['U'], 'ANY'], 1, ['U'], 4, ['Perish']), // v1.3.2 DL-020: 3F -> 4F, Exile 1 for +2F!
  predator('nocturne_shrike', 'Nocturne Shrike', ['U'], 3, 4, ['U', 'U'], [['U'], 'ANY'], 4, ['Ambush']),
  phenom('reapers_toll', "Reaper's Toll", 'Event', ['U'], 3, 3, ['U', 'U']), // v1.3.3 DL-021: 3E (2U+1), exile 2 Discard, execute Stressed Creature + gain +1B!
  phenom('compost_necromancy', 'Compost Necromancy', 'Event', ['U'], 3, 4, ['U', 'U']), // v1.3 4E: reanimate Creature from EITHER Discard into open sockets (Swift)!
  phenom('black_spore_blight', 'Black-Spore Blight', 'Event', ['U'], 3, 5, ['U', 'U']), // v1.3 5E: exile 4 Discard -> Stress up to 2 opposing Prey in 1 Niche!

  // =========================================================================
  // 4. MONO ARID (A) — 20 Cards
  // =========================================================================
  flora('sun_cracked_scrub', 'Sun-Cracked Scrub', ['A'], 1, 0, [], 1, ['A'], 1, ['A']),
  flora('saguaro_sentinel', 'Saguaro Sentinel', ['A'], 1, 0, [], 1, ['A'], 1, ['A'], ['Weathered']),
  prey('dune_jerboa', 'Dune Jerboa', ['A'], 1, 1, ['A'], [['A']], 0, ['A'], 2),
  prey('pronghorn_runner', 'Pronghorn Runner', ['A'], 1, 2, ['A'], [['A'], 'ANY'], 1, ['A'], 2, ['Swift']), // DL-024 Swift Prey +1F on entry Gen!
  prey('canyon_jackal', 'Canyon Jackal', ['A'], 1, 2, ['A'], [['A'], 'ANY'], 1, ['A'], 3, ['Scavenge', 'Perish']), // v1.3 2F -> 3F!
  phenom('solar_surge', 'Solar Surge', 'Event', ['A'], 1, 0, []),
  phenom('scorched_charge', 'Scorched Charge', 'Event', ['A'], 1, 1, ['A']), // v1.3.2 DL-020: +2F Dusk; if wins Niche -> +1B!
  phenom('nomads_instinct', "Nomad's Instinct", 'Adaptation', ['A'], 1, 1, ['A']), // v1.4 DL-022: 1/Gen Migrate Prey OR (if friendly Flora Stressed this Gen) Rummage 1
  flora('alkali_saltpan', 'Alkali Saltpan', ['A'], 2, 1, ['A'], 2, ['A'], 1, ['A'], ['entersExerted', 'Weathered']),
  prey('collared_peccary', 'Collared Peccary', ['A'], 2, 2, ['A'], [['A'], 'ANY'], 1, ['A'], 3, ['Weathered', 'Displace']),
  predator('sidewinder_stalker', 'Sidewinder Stalker', ['A'], 2, 2, ['A', 'A'], [['A']], 2, ['Perish']), // v1.3.3 DL-021: 2E (2A)!
  predator('caracal_striker', 'Caracal Striker', ['A'], 2, 3, ['A', 'A'], [['A'], 'ANY'], 3, ['Swift']), // v1.3 restores +1B flat on Overwhelm!
  phenom('sirocco_break', 'Sirocco Break', 'Event', ['A'], 2, 2, ['A']),
  phenom('sunburn_barrage', 'Sunburn Barrage', 'Event', ['A'], 2, 2, ['A']), // v1.3.1 DL-019: Parch Flora; if opp has Stressed Creature -> +1B!
  phenom('scorching_drought', 'Scorching Drought', 'Weather', ['A'], 2, 2, ['A']),
  prey('gemsbok_charger', 'Gemsbok Charger', ['A'], 3, 3, ['A'], [['A'], 'ANY'], 1, ['A'], 4, ['Nomadic', 'Gorge 1', 'Perish']),
  predator('martial_eagle', 'Martial Eagle', ['A'], 3, 4, ['A', 'A'], [['A'], 'ANY'], 4, ['Swift', 'Apex Displace']), // v1.3 restores +2B flat on Overwhelm!
  phenom('red_dust_haboob', 'Red-Dust Haboob', 'Weather', ['A'], 3, 3, ['A', 'A']),
  phenom('crucible_grit', 'Crucible Grit', 'Adaptation', ['A'], 3, 2, ['A']),
  phenom('pyroclastic_surge', 'Pyroclastic Surge', 'Event', ['A'], 3, 5, ['A', 'A']), // v1.3.3 DL-021: Parch 1 Flora + +1B per Stressed enemy Creature (max +2B)!

  // =========================================================================
  // 5. MONO FRIGID (F) — 20 Cards
  // =========================================================================
  flora('permafrost_lichen', 'Permafrost Lichen', ['F'], 1, 0, [], 1, ['F'], 1, ['F'], ['Weathered']),
  flora('boreal_spruce', 'Boreal Spruce', ['F'], 1, 0, [], 1, ['F'], 1, ['F']),
  prey('dall_ram', 'Dall Ram', ['F'], 1, 1, ['F'], [['F'], 'ANY'], 1, ['F'], 2, ['Braced 1']),
  prey('tundra_caribou', 'Tundra Caribou', ['F'], 1, 2, ['F'], [['F'], 'ANY'], 1, ['F'], 2, ['Weathered']), // DL-024 Pivot Tax: 3F -> 2F (+1F while any Weather Active!)
  phenom('hoarfrost_shell', 'Hoarfrost Shell', 'Event', ['F'], 1, 1, ['F']), // v1.3 Mode 1: +1F AND Braced 1 Dusk!
  phenom('rime_squall', 'Rime Squall', 'Weather', ['F'], 1, 1, ['F']), // v1.3 Pack I Weather: blanks non-Weathered Named Slots & opposing Swift Prey -1F!
  phenom('still_of_winter', 'Still of Winter', 'Event', ['F'], 1, 1, ['F']), // DL-024 Mode 1 Linger + draw 1; Mode 2 Niche Pool -1B (min 1B) & Freeze unoccupied Named Slot (+draw 1 if Sheltered Cr)
  flora('ancient_permafrost_pine', 'Ancient Permafrost Pine', ['F'], 2, 1, ['F'], 2, ['F'], 1, ['F'], ['entersExerted', 'Weathered']),
  prey('musk_ox', 'Musk Ox', ['F'], 2, 2, ['F'], [['F'], 'ANY'], 1, ['F'], 3, ['Braced 2']),
  predator('arctic_wolf', 'Arctic Wolf', ['F'], 2, 1, ['F'], [['F']], 1, ['Pack']),
  predator('snow_leopard', 'Snow Leopard', ['F'], 2, 2, ['F'], [['F'], 'ANY'], 3), // v1.3.1 DL-019: 3E (2F) -> 2E (1F+1)!
  phenom('glacier_seal', 'Glacier Seal', 'Event', ['F'], 2, 2, ['F']),
  phenom('katabatic_gust', 'Katabatic Gust', 'Event', ['F'], 2, 2, ['F']), // v1.4 DL-022: Mode 1 Niche Pred +2 Clash-T & Clash-Stress; Mode 2 up to 2 Niche Prey Braced 1 (cap 3; Weathered -> draw 1)
  phenom('whiteout_blizzard', 'Whiteout Blizzard', 'Weather', ['F'], 2, 2, ['F']),
  phenom('winter_reserve', 'Winter Reserve', 'Adaptation', ['F'], 2, 2, ['F']),
  prey('woolly_mammoth', 'Woolly Mammoth', ['F'], 3, 4, ['F', 'F'], [['F'], 'ANY'], 1, ['F'], 5, ['Braced 3', 'Displace']), // v1.3 4E, 5F/B3, Displace ally +1F & B2!
  predator('polar_bear', 'Polar Bear', ['F'], 3, 5, ['F', 'F'], [['F'], 'ANY'], 5, ['Weathered', 'Displace']), // v1.3 5E, 5T (6T Init), Clash-Stress ALL defeated Preds + clean-sweep draw 1!
  phenom('polar_vortex', 'Polar Vortex', 'Weather', ['F'], 3, 3, ['F', 'F']),
  phenom('permafrost_reign', 'Permafrost Reign', 'Adaptation', ['F'], 3, 4, ['F', 'F']), // v1.3 4E: +3B Glacial Dominance!
  phenom('glacial_avalanche', 'Glacial Avalanche', 'Event', ['F'], 3, 5, ['F', 'F']), // v1.4 DL-022: 5E (2F+3) Target 1 Niche: Stress up to 1 Exposed opp Pred, non-Weathered opp Prey -2F (min 1F), optional Linger

  // =========================================================================
  // 6. DUAL-ASPECT BIOMES — 40 Cards (10 Biomes × 4 Cards)
  // =========================================================================
  // V+A Savanna
  flora('umbrella_acacia', 'Umbrella Acacia', ['V', 'A'], 1, 0, [], 1, ['V', 'A'], 1, ['V', 'A'], ['entersExerted']),
  prey('wildebeest_stampede', 'Wildebeest Stampede', ['V', 'A'], 2, 2, ['V', 'A'], [['V'], ['A']], 1, ['V', 'A'], 3, ['Nomadic', 'Displace']),
  phenom('dry_season_brushfire', 'Dry-Season Brushfire', 'Event', ['V', 'A'], 2, 2, ['V', 'A']),
  prey('savanna_bull_elephant', 'Savanna Bull Elephant', ['V', 'A'], 3, 4, ['V', 'V', 'A', 'A'], [['V'], ['A']], 1, ['V', 'A'], 4, ['Weathered', 'Displace']),

  // V+Q Wetland / Delta
  flora('mangrove_roots', 'Mangrove Roots', ['V', 'Q'], 1, 0, [], 1, ['V', 'Q'], 1, ['V', 'Q'], ['entersExerted']),
  prey('giant_capybara', 'Giant Capybara', ['V', 'Q'], 2, 2, ['V', 'Q'], [['V'], ['Q']], 1, 'STAR', 3, ['Drift']),
  phenom('floodplain_surge', 'Floodplain Surge', 'Event', ['V', 'Q'], 2, 2, ['V', 'Q']), // v1.3 adds Scout 1!
  predator('giant_river_otter', 'Giant River Otter', ['V', 'Q'], 3, 4, ['V', 'Q'], [['V'], ['Q']], 3, ['Pack', 'Displace']),

  // V+F Boreal Taiga
  flora('taiga_larch', 'Taiga Larch', ['V', 'F'], 1, 0, [], 1, ['V', 'F'], 1, ['V', 'F'], ['entersExerted']),
  prey('boreal_moose', 'Boreal Moose', ['V', 'F'], 2, 2, ['V', 'F'], [['V', 'F'], 'ANY'], 1, ['V', 'F'], 3, ['Braced 1']), // v1.3.1 DL-019: relaxed 1(V/F)+1◇!
  predator('taiga_wolverine', 'Taiga Wolverine', ['V', 'F'], 2, 2, ['V', 'F'], [['V', 'F'], 'ANY'], 2, ['Pack'], 1), // v1.3.1 DL-019: 3E->2E & 1(V/F)+1◇!
  phenom('winter_timberline', 'Winter Timberline', 'Event', ['V', 'F'], 3, 2, ['V', 'F']), // v1.3.2 DL-020: 3E->2E & Entwine >=4 Flora OR Init!

  // V+U Mycelial Understory
  flora('nurse_log', 'Nurse Log', ['V', 'U'], 1, 0, [], 1, ['V', 'U'], 1, ['V', 'U'], ['entersExerted']), // v1.3.2 DL-020: Saprophytes treat as Stressed!
  prey('truffle_boar', 'Truffle Boar', ['V', 'U'], 2, 2, ['V', 'U'], [['V'], ['U']], 1, ['V', 'U'], 3, ['Displace', 'Perish']),
  phenom('mycorrhizal_bloom', 'Mycorrhizal Bloom', 'Event', ['V', 'U'], 2, 2, ['V', 'U']), // v1.3.2 DL-020: Mode 2 adds +1B on Niche win w/ >=2 surviving Prey!
  predator('clouded_leopard', 'Clouded Leopard', ['V', 'U'], 3, 3, ['V', 'U'], [['V', 'U'], 'ANY'], 3, ['Ambush', 'Pack']), // v1.3.3 DL-021: 2T->3T & relaxed 1(V/U)+1◇!

  // A+Q Tidal Oasis
  flora('oasis_date_palm', 'Oasis Date Palm', ['A', 'Q'], 1, 0, [], 1, ['A', 'Q'], 1, ['A', 'Q'], ['entersExerted']),
  prey('salt_flat_flamingo', 'Salt-Flat Flamingo', ['A', 'Q'], 1, 2, ['A', 'Q'], [['A', 'Q'], 'ANY'], 1, ['A', 'Q'], 2, ['Nomadic']),
  predator('wadi_monitor', 'Wadi Monitor', ['A', 'Q'], 2, 3, ['A', 'Q'], [['A'], ['Q']], 3, ['Weathered', 'Displace']),
  phenom('flash_flood', 'Flash Flood', 'Event', ['A', 'Q'], 3, 3, ['A', 'Q']),

  // A+F Alpine Steppe
  flora('steppe_feathergrass', 'Steppe Feathergrass', ['A', 'F'], 1, 0, [], 1, ['A', 'F'], 1, ['A', 'F'], ['entersExerted']),
  prey('altai_ibex', 'Altai Ibex', ['A', 'F'], 2, 2, ['A', 'F'], [['A'], ['F']], 1, ['A', 'F'], 3, ['Nomadic', 'Braced 1']),
  phenom('chinook_melt', 'Chinook Melt', 'Event', ['A', 'F'], 2, 2, ['A', 'F']), // v1.3 Mode 1 always Draw 1 on Evaporate!
  predator('steppe_lammergeier', 'Steppe Lammergeier', ['A', 'F'], 3, 4, ['A', 'A', 'F', 'F'], [['A'], ['F']], 4, ['Weathered', 'Displace']),

  // A+U Nocturnal Desert
  flora('night_blooming_cereus', 'Night-Blooming Cereus', ['A', 'U'], 1, 0, [], 1, ['A', 'U'], 1, ['A', 'U'], ['entersExerted']),
  prey('dune_deathstalker', 'Dune Deathstalker', ['A', 'U'], 2, 2, ['A', 'U'], [['A'], ['U']], 1, ['A', 'U'], 2, ['Displace', 'Saprophyte']),
  predator('horned_sand_viper', 'Horned Sand-Viper', ['A', 'U'], 2, 3, ['A', 'U'], [['A'], ['U']], 2, ['Ambush', 'Weathered']),
  phenom('scorched_mycelium', 'Scorched Mycelium', 'Adaptation', ['A', 'U'], 3, 3, ['A', 'U']),

  // Q+F Polar Sea
  flora('glacial_kelp', 'Glacial Kelp', ['Q', 'F'], 1, 0, [], 1, ['Q', 'F'], 1, ['Q', 'F'], ['entersExerted']),
  prey('harp_seal', 'Harp Seal', ['Q', 'F'], 1, 2, ['Q', 'F'], [['Q'], ['F']], 1, ['Q', 'F'], 2, ['Braced 1', 'Drift']), // v1.3 +1F while solo in Niche!
  predator('leopard_seal', 'Leopard Seal', ['Q', 'F'], 2, 2, ['Q', 'F'], [['Q', 'F'], 'ANY'], 2, ['Pack']), // DL-025: 3E -> 2E (1Q+1F)!
  phenom('calving_glacier', 'Calving Glacier', 'Event', ['Q', 'F'], 3, 3, ['Q', 'F']),

  // Q+U Abyssal Trench
  flora('hydrothermal_vent', 'Hydrothermal Vent', ['Q', 'U'], 1, 0, [], 1, ['Q', 'U'], 1, ['Q', 'U'], ['entersExerted']),
  prey('vampire_squid', 'Vampire Squid', ['Q', 'U'], 2, 2, ['Q', 'U'], [['Q', 'U'], 'ANY'], 1, 'STAR', 3, ['Drift', 'Perish']), // v1.3.3 DL-021: relaxed 1(Q/U)+1◇!
  predator('abyssal_anglerfish', 'Abyssal Anglerfish', ['Q', 'U'], 2, 3, ['Q', 'U'], [['Q', 'U'], 'ANY'], 2, ['Ambush']), // v1.3 relaxed sockets 1(Q/U)+1◇!
  phenom('whale_fall', 'Whale Fall', 'Event', ['Q', 'U'], 3, 2, ['Q', 'U']), // v1.3 3E -> 2E + +2F Dusk swing!

  // F+U Permafrost Cavern
  flora('glacier_cave_moss', 'Glacier-Cave Moss', ['F', 'U'], 1, 0, [], 1, ['F', 'U'], 1, ['F', 'U'], ['entersExerted']),
  prey('rime_back_badger', 'Rime-Back Badger', ['F', 'U'], 2, 2, ['F', 'U'], [['F', 'U'], 'ANY'], 1, ['F', 'U'], 3, ['Braced 2', 'Displace', 'Saprophyte']), // v1.3.2 DL-020: Braced 1->2!
  phenom('hollow_permafrost', 'Hollow Permafrost', 'Adaptation', ['F', 'U'], 2, 2, ['F', 'U']),
  predator('permafrost_cave_lion', 'Permafrost Cave-Lion', ['F', 'U'], 3, 3, ['F', 'U'], [['F', 'U'], 'ANY'], 4, ['Ambush', 'Saprophyte']), // v1.3.1 DL-019: 4E->3E (1F+1U+1) & 1(F/U)+1◇!
];

export const WANDERING_PREDATOR_TOKEN_DEFS: Record<string, CardDef> = {
  wandering_predator_2t: predator('wandering_predator_2t', 'Wandering Predator (2T)', [], 2, 0, [], [], 2, []),
  wandering_predator_3t: predator('wandering_predator_3t', 'Wandering Predator (3T)', [], 3, 0, [], [], 3, []),
};

/**
 * v1.5 Biologist Guaranteed Evolution Signature Cards (10 cards: 5 Pack II / 5 Pack III)
 * Kept separate from ALL_CARD_IDS (140 Core Set cards) while resolvable natively via CARDS_V2.
 */
export const SIGNATURE_CARDS_LIST: CardDef[] = [
  // Pack II Signature Cards (Gen 3 Dawn Guaranteed Draw)
  predator('ash_stride_secretarybird', 'Ash-Stride Secretarybird', ['V', 'A'], 2, 2, ['V', 'A'], [['V', 'A']], 1, ['Weathered']),
  prey('giant_siphonophore', 'Giant Siphonophore', ['Q', 'U'], 2, 2, ['Q', 'U'], [['Q', 'U'], 'ANY'], 1, 'STAR', 3, ['Drift', 'Perish']),
  prey('understory_pangolin', 'Understory Pangolin', ['V', 'U'], 2, 2, ['V', 'U'], [['V'], 'ANY'], 1, ['V', 'U'], 3, ['Displace', 'Perish']),
  prey('alkali_avocet', 'Alkali Avocet', ['A', 'Q'], 2, 2, ['A', 'Q'], [['A', 'Q'], 'ANY'], 1, ['A', 'Q'], 2, ['Nomadic', 'Drift']),
  phenom('permafrost_entombment', 'Permafrost Entombment', 'Event', ['F', 'U'], 2, 2, ['F', 'U']),

  // Pack III Signature Cards (Gen 6 Dawn Guaranteed Draw)
  prey('channel_carving_hippo', 'Channel-Carving Hippo', ['V', 'Q'], 3, 3, ['V', 'Q'], [['V'], ['Q']], 1, 'STAR', 4, ['Drift']),
  predator('tusked_narwhal', 'Tusked Narwhal', ['Q', 'F'], 3, 3, ['Q', 'F'], [['Q', 'F'], 'ANY'], 3, ['Pack', 'Drift', 'Displace']),
  prey('pallid_fennec', 'Pallid Fennec', ['A', 'U'], 3, 3, ['A', 'U'], [['A'], ['U']], 1, ['A', 'U'], 3, ['Ambush', 'Weathered']),
  phenom('altai_monsoonal_front', 'Altai Monsoonal Front', 'Weather', ['A', 'F'], 3, 3, ['A', 'F']),
  predator('timberline_grizzly', 'Timberline Grizzly', ['V', 'F'], 3, 4, ['V', 'F'], [['V', 'F'], 'ANY'], 4, ['Displace'], 2),
];

export const SIGNATURE_CARD_DEFS: Record<string, CardDef> = Object.fromEntries(
  SIGNATURE_CARDS_LIST.map(c => [c.id, c])
);

export const CARDS_V2: Record<string, CardDef> = {
  ...Object.fromEntries(ALL_CARDS_LIST.map(c => [c.id, c])),
  ...WANDERING_PREDATOR_TOKEN_DEFS,
  ...SIGNATURE_CARD_DEFS,
};
export const ALL_CARD_IDS = ALL_CARDS_LIST.map(c => c.id);
