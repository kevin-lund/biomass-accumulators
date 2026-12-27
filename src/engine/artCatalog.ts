import type { Aspect, CardKind } from './types';

export interface ArtAssetEntry {
  id: string;
  label: string;
  src: string;
  source: 'playable' | 'vault';
  aspects: Aspect[];
  kindHint: CardKind | 'Biologist';
  behaviorNote: string;
}

export const PLAYABLE_ART_ASSETS: ArtAssetEntry[] = [
  { id: 'desert_scrub', label: 'Desert Scrub', src: '/art/cards/desert_scrub.webp', source: 'playable', aspects: ['A'], kindHint: 'Plant', behaviorNote: 'Hardy arid shrub rooting in sun-baked desert soil.' },
  { id: 'prickly_pear', label: 'Prickly Pear Cluster', src: '/art/cards/prickly_pear.webp', source: 'playable', aspects: ['A'], kindHint: 'Plant', behaviorNote: 'Spined desert cacti blooming bright golden fruit.' },
  { id: 'jerboa', label: 'Jerboa', src: '/art/cards/jerboa.webp', source: 'playable', aspects: ['A'], kindHint: 'Prey', behaviorNote: 'Explosive nocturnal sand-leap evading desert heat.' },
  { id: 'horned_lizard', label: 'Horned Lizard', src: '/art/cards/horned_lizard.webp', source: 'playable', aspects: ['A'], kindHint: 'Prey', behaviorNote: 'Armored desert reptile puffing spikes on red sandstone.' },
  { id: 'sidewinder', label: 'Sidewinder', src: '/art/cards/sidewinder.webp', source: 'playable', aspects: ['A'], kindHint: 'Predator', behaviorNote: 'Lateral J-track ambush gliding across sunlit dunes.' },
  { id: 'flash_heat', label: 'Flash Heat', src: '/art/cards/flash_heat.webp', source: 'playable', aspects: ['A'], kindHint: 'Event', behaviorNote: 'Mirage heatwave shimmering over cracked alkali clay.' },
  { id: 'dromedary_camel', label: 'Dromedary Camel', src: '/art/cards/dromedary_camel.webp', source: 'playable', aspects: ['A'], kindHint: 'Prey', behaviorNote: 'Desert caravan survivor striding through grit winds.' },
  { id: 'desert_ostrich', label: 'Desert Ostrich', src: '/art/cards/desert_ostrich.webp', source: 'playable', aspects: ['A'], kindHint: 'Prey', behaviorNote: 'Sprinting dust-cloud dash across savanna flat.' },
  { id: 'emperor_scorpion', label: 'Emperor Scorpion', src: '/art/cards/emperor_scorpion.webp', source: 'playable', aspects: ['A', 'U'], kindHint: 'Predator', behaviorNote: 'Raised pincers and poised stinger under dusk shadow.' },
  { id: 'scorching_drought', label: 'Scorching Drought', src: '/art/cards/scorching_drought.webp', source: 'playable', aspects: ['A'], kindHint: 'Weather', behaviorNote: 'Parched riverbed splitting under relentless midday glare.' },
  { id: 'sandstorm', label: 'Sandstorm', src: '/art/cards/sandstorm.webp', source: 'playable', aspects: ['A'], kindHint: 'Weather', behaviorNote: 'Towering ochre wall of swirling windborne dune grit.' },
  { id: 'saguaro_sanctuary', label: 'Saguaro Sanctuary', src: '/art/cards/saguaro_sanctuary.webp', source: 'playable', aspects: ['A'], kindHint: 'Plant', behaviorNote: 'Ancient fluted cactus towering with nesting Gila woodpeckers.' },
  { id: 'bactrian_bull', label: 'Bactrian Bull', src: '/art/cards/bactrian_bull.webp', source: 'playable', aspects: ['A', 'F'], kindHint: 'Prey', behaviorNote: 'Shaggy twin-humped giant braving freezing steppe winds.' },
  { id: 'diamondback_matriarch', label: 'Diamondback Matriarch', src: '/art/cards/diamondback_matriarch.webp', source: 'playable', aspects: ['A'], kindHint: 'Predator', behaviorNote: 'Coiled rattlesnake striking from red canyon boulders.' },
  { id: 'sunbaked_frenzy', label: 'Sunbaked Frenzy', src: '/art/cards/sunbaked_frenzy.webp', source: 'playable', aspects: ['A'], kindHint: 'Event', behaviorNote: 'Blazing solar zenith driving desert predators berserk.' },
  { id: 'kelp_bed', label: 'Kelp Bed', src: '/art/cards/kelp_bed.webp', source: 'playable', aspects: ['Q'], kindHint: 'Plant', behaviorNote: 'Swaying underwater amber forest filtering coastal sunbeams.' },
  { id: 'cavern_moss', label: 'Cavern Moss', src: '/art/cards/cavern_moss.webp', source: 'playable', aspects: ['U'], kindHint: 'Plant', behaviorNote: 'Velvet bioluminescent moss carpeting damp limestone.' },
  { id: 'krill_swarm', label: 'Krill Swarm', src: '/art/cards/krill_swarm.webp', source: 'playable', aspects: ['Q'], kindHint: 'Prey', behaviorNote: 'Translucent pink swarm spiraling through cold ocean currents.' },
  { id: 'blind_cave_fish', label: 'Blind Cave Fish', src: '/art/cards/blind_cave_fish.webp', source: 'playable', aspects: ['Q', 'U'], kindHint: 'Prey', behaviorNote: 'Pale lateral-line navigator gliding in subterranean pools.' },
  { id: 'sonar_pulse', label: 'Sonar Pulse', src: '/art/cards/sonar_pulse.webp', source: 'playable', aspects: ['Q', 'U'], kindHint: 'Event', behaviorNote: 'Acoustic ripple rings revealing silhouettes in dark water.' },
  { id: 'flooded_grotto', label: 'Flooded Grotto', src: '/art/cards/flooded_grotto.webp', source: 'playable', aspects: ['Q', 'U'], kindHint: 'Plant', behaviorNote: 'Emerald cenote skylight illuminating submerged stalactites.' },
  { id: 'bioluminescent_jelly', label: 'Bioluminescent Jelly', src: '/art/cards/bioluminescent_jelly.webp', source: 'playable', aspects: ['Q', 'U'], kindHint: 'Prey', behaviorNote: 'Pulsing electric-cyan bell trailing glowing stinging ribbons.' },
  { id: 'sea_lamprey', label: 'Sea Lamprey', src: '/art/cards/sea_lamprey.webp', source: 'playable', aspects: ['Q', 'U'], kindHint: 'Prey', behaviorNote: 'Parasitic jawless hitchhiker latching onto larger ocean prey.' },
  { id: 'abyssal_anglerfish', label: 'Abyssal Anglerfish', src: '/art/cards/abyssal_anglerfish.webp', source: 'playable', aspects: ['Q', 'U'], kindHint: 'Predator', behaviorNote: 'Glowing esca lure tempting prey toward needle-toothed jaws.' },
  { id: 'riptide_shift', label: 'Riptide Shift', src: '/art/cards/riptide_shift.webp', source: 'playable', aspects: ['Q'], kindHint: 'Event', behaviorNote: 'Churning undertow sweeping coastal organisms off course.' },
  { id: 'hydrothermal_vent', label: 'Hydrothermal Vent', src: '/art/cards/hydrothermal_vent.webp', source: 'playable', aspects: ['Q', 'U'], kindHint: 'Plant', behaviorNote: 'Black-smoker chimney sustaining tube worms in the abyss.' },
  { id: 'axolotl_matriarch', label: 'Axolotl Matriarch', src: '/art/cards/axolotl_matriarch.webp', source: 'playable', aspects: ['Q', 'U'], kindHint: 'Prey', behaviorNote: 'Frilled rosy salamander regenerating beneath lotus roots.' },
  { id: 'giant_squid', label: 'Giant Squid', src: '/art/cards/giant_squid.webp', source: 'playable', aspects: ['Q', 'U'], kindHint: 'Predator', behaviorNote: 'Abyssal cephalopod grappling deep-sea rivals in twilight.' },
  { id: 'crushing_depth', label: 'Crushing Depth', src: '/art/cards/crushing_depth.webp', source: 'playable', aspects: ['U'], kindHint: 'Event', behaviorNote: 'Immense abyssal pressure collapsing fragile shelter.' },
  { id: 'abyssal_surge', label: 'Abyssal Surge', src: '/art/cards/abyssal_surge.webp', source: 'playable', aspects: ['Q', 'U'], kindHint: 'Event', behaviorNote: 'Upwelling midnight current empowering lurking organisms.' },
  { id: 'alpine_refuge', label: 'Alpine Refuge', src: '/art/cards/alpine_refuge.webp', source: 'playable', aspects: ['F'], kindHint: 'Plant', behaviorNote: 'Sheltered mountain saddle cradling hardy highland life.' },
  { id: 'ancient_leviathan', label: 'Ancient Leviathan', src: '/art/cards/ancient_leviathan.webp', source: 'playable', aspects: ['Q'], kindHint: 'Predator', behaviorNote: 'Colossal deep-ocean sovereign breaching sunlit swells.' },
  { id: 'migrating_megafauna', label: 'Migrating Megafauna', src: '/art/cards/migrating_megafauna.webp', source: 'playable', aspects: ['V', 'A'], kindHint: 'Prey', behaviorNote: 'Thundering herd crossing dusty seasonal floodplains.' },
  { id: 'barren_soil', label: 'Wasteland / Barren Soil', src: '/art/cards/barren_soil.webp', source: 'playable', aspects: [], kindHint: 'Plant', behaviorNote: 'Sun-bleached mineral crust yielding colorless energy.' },
  { id: 'canopy_fern', label: 'Canopy Fern', src: '/art/cards/canopy_fern.webp', source: 'playable', aspects: ['V'], kindHint: 'Plant', behaviorNote: 'Unfurling sunlit forest fern fronds misted by morning dew.' },
  { id: 'canopy_sprout', label: 'Canopy Sprout', src: '/art/cards/canopy_sprout.webp', source: 'playable', aspects: ['V'], kindHint: 'Plant', behaviorNote: 'Reclaimed emerald shoot breaking through barren crust.' },
  { id: 'mossy_nurse_log', label: 'Mossy Nurse-Log', src: '/art/cards/mossy_nurse_log.webp', source: 'playable', aspects: ['V'], kindHint: 'Plant', behaviorNote: 'Fallen cedar log nurturing double rows of ferns and moss.' },
  { id: 'glacier_shelf', label: 'Glacier Shelf', src: '/art/cards/glacier_shelf.webp', source: 'playable', aspects: ['F'], kindHint: 'Plant', behaviorNote: 'Crystalline sea-ice shelf glowing turquoise over cold water.' },
  { id: 'snap_freeze', label: 'Snap Freeze', src: '/art/cards/snap_freeze.webp', source: 'playable', aspects: ['F'], kindHint: 'Event', behaviorNote: 'Instant hoarfrost wave encasing foliage and terrain in glass ice.' },
  { id: 'glacier_seal', label: 'Glacier Seal', src: '/art/cards/glacier_seal.webp', source: 'playable', aspects: ['F'], kindHint: 'Event', behaviorNote: 'Colossal wall of cerulean glacier ice sealing off a valley niche.' },
];

export const VAULT_ART_ASSETS: ArtAssetEntry[] = [
  { id: 'V_plant_strangler_fig_embrace', label: 'Strangler Fig Embrace', src: '/art/vault/V_plant_strangler_fig_embrace.webp', source: 'vault', aspects: ['V'], kindHint: 'Plant', behaviorNote: 'Braided aerial roots overtaking a host rainforest trunk.' },
  { id: 'V_prey_leafcutter_ant_highway', label: 'Leafcutter Ant Highway', src: '/art/vault/V_prey_leafcutter_ant_highway.webp', source: 'vault', aspects: ['V'], kindHint: 'Prey', behaviorNote: 'Workers hoisting leaf sails with a tiny minim guard ant.' },
  { id: 'V_prey_beaver_dam_engineer', label: 'Beaver Dam Engineer', src: '/art/vault/V_prey_beaver_dam_engineer.webp', source: 'vault', aspects: ['V'], kindHint: 'Prey', behaviorNote: 'Hauling aspen timber into rapids while a mate slaps its tail.' },
  { id: 'V_force_wildfire_regrowth', label: 'Wildfire Regrowth', src: '/art/vault/V_force_wildfire_regrowth.webp', source: 'vault', aspects: ['V'], kindHint: 'Event', behaviorNote: 'Serotinous pine cones sprouting fresh ferns over charred logs.' },
  { id: 'Q_prey_octopus_coral_mimic', label: 'Mimic Octopus', src: '/art/vault/Q_prey_octopus_coral_mimic.webp', source: 'vault', aspects: ['Q'], kindHint: 'Prey', behaviorNote: 'Morphing arms into banded sea-snake stripes to fool a shark.' },
  { id: 'Q_predator_orca_wave_wash_seal', label: 'Orca Wave-Wash', src: '/art/vault/Q_predator_orca_wave_wash_seal.webp', source: 'vault', aspects: ['Q'], kindHint: 'Predator', behaviorNote: 'Synchronized pod pushing a bow wave across pack ice.' },
  { id: 'F_prey_musk_ox_defensive_ring', label: 'Musk Ox Phalanx', src: '/art/vault/F_prey_musk_ox_defensive_ring.webp', source: 'vault', aspects: ['F'], kindHint: 'Prey', behaviorNote: 'Outward-facing circular horn wall shielding calves from wolves.' },
  { id: 'F_predator_snowy_owl_silent_swoop', label: 'Snowy Owl Swoop', src: '/art/vault/F_predator_snowy_owl_silent_swoop.webp', source: 'vault', aspects: ['F'], kindHint: 'Predator', behaviorNote: 'Silent tundra plunge braking inches above an Arctic hare.' },
  { id: 'F_force_polar_blizzard', label: 'Polar Blizzard Huddle', src: '/art/vault/F_force_polar_blizzard.webp', source: 'vault', aspects: ['F'], kindHint: 'Weather', behaviorNote: 'Emperor penguins cycling in a living spiral amid whiteout.' },
  { id: 'U_prey_dung_beetle_milkyway_roll', label: 'Celestial Dung Beetle', src: '/art/vault/U_prey_dung_beetle_milkyway_roll.webp', source: 'vault', aspects: ['U'], kindHint: 'Prey', behaviorNote: 'Orienting atop its sphere by the Milky Way starband.' },
  { id: 'U_prey_naked_mole_rat_tunneling', label: 'Naked Mole-Rat Brigade', src: '/art/vault/U_prey_naked_mole_rat_tunneling.webp', source: 'vault', aspects: ['U'], kindHint: 'Prey', behaviorNote: 'Eusocial burrow diggers passing red clay backward in line.' },
  { id: 'VQ_plant_venus_flytrap_snap', label: 'Venus Flytrap Snap', src: '/art/vault/VQ_plant_venus_flytrap_snap.webp', source: 'vault', aspects: ['V', 'Q'], kindHint: 'Plant', behaviorNote: 'Crimson-lined trap clamping interlocking teeth around a horsefly.' },
  { id: 'VQ_prey_hippo_territorial_yawn', label: 'Hippo Territorial Yawn', src: '/art/vault/VQ_prey_hippo_territorial_yawn.webp', source: 'vault', aspects: ['V', 'Q'], kindHint: 'Prey', behaviorNote: '150-degree bull threat yawn scattering oxpeckers off its back.' },
  { id: 'VQ_predator_archerfish_water_jet', label: 'Archerfish Water-Jet', src: '/art/vault/VQ_predator_archerfish_water_jet.webp', source: 'vault', aspects: ['V', 'Q'], kindHint: 'Predator', behaviorNote: 'Pressurized water stream blasting a jungle beetle off a fern.' },
  { id: 'VQ_force_monsoon_flood', label: 'Monsoon Fire-Ant Raft', src: '/art/vault/VQ_force_monsoon_flood.webp', source: 'vault', aspects: ['V', 'Q'], kindHint: 'Weather', behaviorNote: 'Thousands of linked fire ants rafting larvae down rapids.' },
  { id: 'VA_prey_giraffe_neck_duel', label: 'Giraffe Necking Duel', src: '/art/vault/VA_prey_giraffe_neck_duel.webp', source: 'vault', aspects: ['V', 'A'], kindHint: 'Prey', behaviorNote: 'Two reticulated bulls swinging ossicone necks above acacias.' },
  { id: 'VA_predator_honey_badger_cobra_clash', label: 'Honey Badger vs. Cobra', src: '/art/vault/VA_predator_honey_badger_cobra_clash.webp', source: 'vault', aspects: ['V', 'A'], kindHint: 'Predator', behaviorNote: 'Fearless brawler charging straight into a flared cape cobra.' },
  { id: 'VA_predator_secretary_bird_stomp', label: 'Secretary Bird Stomp', src: '/art/vault/VA_predator_secretary_bird_stomp.webp', source: 'vault', aspects: ['V', 'A'], kindHint: 'Predator', behaviorNote: '15-millisecond strike slamming down on a coiling puff adder.' },
  { id: 'VF_plant_lichen_tundra_mat', label: 'Lichen Tundra Mat', src: '/art/vault/VF_plant_lichen_tundra_mat.webp', source: 'vault', aspects: ['V', 'F'], kindHint: 'Plant', behaviorNote: 'Freeze-thaw reindeer & scarlet lichen carpeting frost rock.' },
  { id: 'VF_prey_moose_diving_lilypads', label: 'Diving Bull Moose', src: '/art/vault/VF_prey_moose_diving_lilypads.webp', source: 'vault', aspects: ['V', 'F'], kindHint: 'Prey', behaviorNote: 'Plunging head-down beneath birch leaves for aquatic pondweed.' },
  { id: 'VF_predator_wolverine_carcass_standoff', label: 'Wolverine Standoff', src: '/art/vault/VF_predator_wolverine_carcass_standoff.webp', source: 'vault', aspects: ['V', 'F'], kindHint: 'Predator', behaviorNote: 'Compact apex defender snarling down a grizzly over a cache.' },
  { id: 'VU_plant_cordyceps_ant_stem', label: 'Cordyceps Death Grip', src: '/art/vault/VU_plant_cordyceps_ant_stem.webp', source: 'vault', aspects: ['V', 'U'], kindHint: 'Plant', behaviorNote: 'Fruiting amber fungal stalks erupting from a clamped ant.' },
  { id: 'VU_prey_cuckoo_nest_usurper', label: 'Cuckoo Nest Usurper', src: '/art/vault/VU_prey_cuckoo_nest_usurper.webp', source: 'vault', aspects: ['V', 'U'], kindHint: 'Prey', behaviorNote: 'Oversized brood parasite shoving rival eggs over the rim.' },
  { id: 'VU_force_mycelial_bloom', label: 'Mycelial Bloom', src: '/art/vault/VU_force_mycelial_bloom.webp', source: 'vault', aspects: ['V', 'U'], kindHint: 'Adaptation', behaviorNote: 'Glowing Wood-Wide-Web pulsing nutrients from oak to sapling.' },
  { id: 'QA_prey_pistol_shrimp_cavitation', label: 'Pistol Shrimp Snap', src: '/art/vault/QA_prey_pistol_shrimp_cavitation.webp', source: 'vault', aspects: ['Q', 'A'], kindHint: 'Prey', behaviorNote: 'Acoustic cavitation shockwave tumbling a blue shore crab.' },
  { id: 'QA_prey_flamingo_filter_dance', label: 'Flamingo Filter Dance', src: '/art/vault/QA_prey_flamingo_filter_dance.webp', source: 'vault', aspects: ['Q', 'A'], kindHint: 'Prey', behaviorNote: 'Stomping spirals in steaming alkali shallows for spirulina.' },
  { id: 'QF_prey_penguin_pebble_thief', label: 'Adélie Pebble Thief', src: '/art/vault/QF_prey_penguin_pebble_thief.webp', source: 'vault', aspects: ['Q', 'F'], kindHint: 'Prey', behaviorNote: 'Shifty penguin tiptoeing off with a neighbor’s nest stone.' },
  { id: 'QF_predator_polar_bear_ice_hole', label: 'Polar Bear Ice-Hole Pounce', src: '/art/vault/QF_predator_polar_bear_ice_hole.webp', source: 'vault', aspects: ['Q', 'F'], kindHint: 'Predator', behaviorNote: 'Slamming forepaws into a seal breathing hole under aurora.' },
  { id: 'QU_prey_vampire_squid_cloak', label: 'Vampire Squid Cloak', src: '/art/vault/QU_prey_vampire_squid_cloak.webp', source: 'vault', aspects: ['Q', 'U'], kindHint: 'Prey', behaviorNote: 'Pineapple posture ejecting ribbons of glowing cyan mucus.' },
  { id: 'AF_prey_mountain_goat_sheer_cliff', label: 'Mountain Goat Salt-Lick', src: '/art/vault/AF_prey_mountain_goat_sheer_cliff.webp', source: 'vault', aspects: ['A', 'F'], kindHint: 'Prey', behaviorNote: 'Clinging to fingernail-wide vertical granite for mineral salt.' },
  { id: 'AF_predator_snow_leopard_cliff_leap', label: 'Snow Leopard Cliff Leap', src: '/art/vault/AF_predator_snow_leopard_cliff_leap.webp', source: 'vault', aspects: ['A', 'F'], kindHint: 'Predator', behaviorNote: 'Airborne scree plunge using its long tail as a gyroscope.' },
  { id: 'AU_prey_bombardier_beetle_spray', label: 'Bombardier Beetle Spray', src: '/art/vault/AU_prey_bombardier_beetle_spray.webp', source: 'vault', aspects: ['A', 'U'], kindHint: 'Prey', behaviorNote: 'Blasting 212°F boiling chemical steam into a desert toad.' },
  { id: 'AU_predator_trapdoor_spider_ambush', label: 'Trapdoor Spider Ambush', src: '/art/vault/AU_predator_trapdoor_spider_ambush.webp', source: 'vault', aspects: ['A', 'U'], kindHint: 'Predator', behaviorNote: 'Silk-tripwire earthen lid flying open under moonlight.' },
  { id: 'FU_prey_hibernating_bear_den', label: 'Hibernating Bear Den', src: '/art/vault/FU_prey_hibernating_bear_den.webp', source: 'vault', aspects: ['F', 'U'], kindHint: 'Prey', behaviorNote: 'Sleeping mother curled in snow-buried roots with newborn cubs.' },
  { id: 'FU_predator_arctic_fox_snow_dive', label: 'Arctic Fox Snow Dive', src: '/art/vault/FU_predator_arctic_fox_snow_dive.webp', source: 'vault', aspects: ['F', 'U'], kindHint: 'Predator', behaviorNote: 'Magnetic headfirst mousing plunge straight into deep snow.' },
  { id: 'V_biologist_prof_bramble', label: 'Prof. Bramble (Biologist)', src: '/art/vault/V_biologist_prof_bramble.webp', source: 'vault', aspects: ['V'], kindHint: 'Biologist', behaviorNote: 'Canopy mycologist suspended in a harness with a tree frog.' },
];

export const ALL_ART_ASSETS: ArtAssetEntry[] = [...PLAYABLE_ART_ASSETS, ...VAULT_ART_ASSETS];
