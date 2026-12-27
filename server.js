// src/server.ts
import express from "express";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// src/engine/cards.ts
var BIOLOGISTS = {
  aris: {
    id: "aris",
    name: "Dr. Aris Solis",
    title: "The Scorched-Earth Ecologist",
    aspects: ["A"],
    tagline: "Lean desert food chains, Fierce first-mover grabs, and Predation Burn Biomass.",
    epochAbilities: [
      {
        name: "Burn-Botany (Epoch I)",
        text: "1/Gen: Stress one of your Healthy Plants to gain +1 Arid Mana this Generation.",
        isActiveButton: true,
        buttonLabel: "Burn Plant (+1A)"
      },
      {
        name: "Desert Ambush (Epoch II)",
        text: "Passive: Your first Predator to Contest a Niche each Generation gains +1 Threat."
      },
      {
        name: "Apex Trophy (Epoch III)",
        text: "Passive: Whenever your Predator overwhelms rival Prey at Dusk, gain +1 extra Hunt Bounty Biomass!"
      }
    ]
  },
  mara: {
    id: "mara",
    name: "Dr. Mara Vance",
    title: "The Abyssal Cartographer",
    aspects: ["Q", "U"],
    tagline: "Hidden Ambush plays straight from hand, Drifting Currents, and Twilight Siphon.",
    epochAbilities: [
      {
        name: "Abyssal Recon (Epoch I)",
        text: "1/Gen: Cycle 1 card from hand (pitch 1, draw 1) & scout the next Epoch Niche.",
        isActiveButton: true,
        buttonLabel: "Cycle 1 Card"
      },
      {
        name: "Current Shift (Epoch II)",
        text: "1/Gen: Recall a Drifting/Ambushing Creature safely Home, or move it into Currents.",
        isActiveButton: true,
        buttonLabel: "Shift Drift/Ambush"
      },
      {
        name: "Twilight Siphon (Epoch III)",
        text: "Passive: Whenever your Ambush or Drift Creature helps win a Niche, steal +1 Siphon Biomass from the rival!"
      }
    ]
  }
};
var CARDS = {
  // ===== WASTELAND TOKEN (FOR ANY FACE-DOWN CARD PLAYED AS COLORLESS FLORA) =====
  barren_soil: {
    id: "barren_soil",
    name: "Wasteland",
    kind: "Plant",
    aspects: [],
    tier: 1,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    supportCapacity: 0,
    manaOutput: 1,
    foodReq: { kind: "none" },
    playPrereq: { kind: "none" },
    keywords: [],
    reqLabel: "Any card face-down (1/Gen)",
    rulesText: "Exert: +1 Colorless Mana. 0 Aspect Fixing, 0 Food Sockets.",
    isToken: true
  },
  // ===== DECK A: DR. ARIS SOLIS (PURE ARID — FIERCE AGGRO & PREDATION BURN) =====
  desert_scrub: {
    id: "desert_scrub",
    name: "Desert Scrub",
    kind: "Plant",
    aspects: ["A"],
    tier: 1,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    supportCapacity: 1,
    manaOutput: 1,
    foodReq: { kind: "none" },
    playPrereq: { kind: "none" },
    keywords: [],
    reqLabel: "Pioneer Flora (1/Gen)",
    rulesText: "Exert: +1 Arid Mana. Opens 1 Arid Food Socket for Prey."
  },
  prickly_pear: {
    id: "prickly_pear",
    name: "Prickly Pear Cluster",
    kind: "Plant",
    aspects: ["A"],
    tier: 1,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    supportCapacity: 1,
    manaOutput: 1,
    foodReq: { kind: "none" },
    playPrereq: { kind: "none" },
    keywords: ["Symbiosis"],
    reqLabel: "Pioneer Flora (1/Gen)",
    rulesText: "Exert: +1 Arid Mana. When Stressed during Daylight, gain +1 bonus Arid Mana!"
  },
  jerboa: {
    id: "jerboa",
    name: "Jerboa",
    kind: "Prey",
    aspects: ["A"],
    tier: 1,
    manaCost: 1,
    aspectPips: ["A"],
    biomass: 0,
    forage: 2,
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 1, aspectChoices: ["A"] },
    playPrereq: { kind: "none" },
    keywords: ["Drought-Hardy"],
    reqLabel: "Docks on: 1A Plant",
    rulesText: "Drought-Hardy: stays active even if its linked Arid Plant is Stressed!"
  },
  horned_lizard: {
    id: "horned_lizard",
    name: "Horned Lizard",
    kind: "Prey",
    aspects: ["A"],
    tier: 1,
    manaCost: 2,
    aspectPips: ["A"],
    biomass: 0,
    forage: 3,
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 1, aspectChoices: ["A"] },
    playPrereq: { kind: "none" },
    keywords: ["Hardy"],
    reqLabel: "Docks on: 1A Plant",
    rulesText: "Hardy: shrugs off the first Stress it would receive each Generation."
  },
  sidewinder: {
    id: "sidewinder",
    name: "Sidewinder",
    kind: "Predator",
    aspects: ["A"],
    tier: 1,
    manaCost: 2,
    aspectPips: ["A"],
    biomass: 0,
    threat: 3,
    foodReq: { kind: "prey", count: 1, aspectChoices: ["A"] },
    playPrereq: { kind: "none" },
    keywords: ["Fierce"],
    reqLabel: "Docks on: 1A Prey",
    rulesText: "Fierce: earns +1 bonus Hunt Bounty Biomass when overwhelming rival Prey at Dusk!"
  },
  flash_heat: {
    id: "flash_heat",
    name: "Flash Heat",
    kind: "Event",
    aspects: ["A"],
    tier: 1,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    foodReq: { kind: "none" },
    playPrereq: { kind: "none" },
    keywords: [],
    reqLabel: "Stress 1 Healthy Plant",
    rulesText: "Stress one of your Healthy Plants: gain +2 Arid Mana this Generation and Draw 1 card."
  },
  // Arid Pack II (Epoch II — Thriving)
  dromedary_camel: {
    id: "dromedary_camel",
    name: "Dromedary Camel",
    kind: "Prey",
    aspects: ["A"],
    tier: 2,
    manaCost: 3,
    aspectPips: ["A", "A"],
    biomass: 0,
    forage: 4,
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 1, aspectChoices: ["A"] },
    playPrereq: { kind: "none" },
    keywords: ["Drought-Hardy"],
    reqLabel: "Docks on: 1A Plant",
    rulesText: "Drought-Hardy (feeds on Stressed Arid Plants). Immune to Niche Hazard Stress."
  },
  desert_ostrich: {
    id: "desert_ostrich",
    name: "Desert Ostrich",
    kind: "Prey",
    aspects: ["A"],
    tier: 2,
    manaCost: 2,
    aspectPips: ["A"],
    biomass: 0,
    forage: 3,
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 1, aspectChoices: ["A"] },
    playPrereq: { kind: "none" },
    keywords: ["Fierce"],
    reqLabel: "Docks on: 1A Plant",
    rulesText: "Fierce: first into an empty Named Slot gains +1 Forage & +1 direct Biomass!"
  },
  emperor_scorpion: {
    id: "emperor_scorpion",
    name: "Emperor Scorpion",
    kind: "Predator",
    aspects: ["A", "U"],
    tier: 2,
    manaCost: 3,
    aspectPips: ["A"],
    biomass: 0,
    threat: 4,
    foodReq: { kind: "prey", count: 1, aspectChoices: ["A", "U"] },
    playPrereq: { kind: "none" },
    keywords: ["Fierce"],
    reqLabel: "Docks on: 1A or 1U Prey",
    rulesText: "Fierce: when Contesting a Niche, Stress the weakest Exposed rival Prey there (Forage \u2264 2)."
  },
  scorching_drought: {
    id: "scorching_drought",
    name: "Scorching Drought",
    kind: "Weather",
    aspects: ["A"],
    tier: 2,
    manaCost: 2,
    aspectPips: ["A"],
    biomass: 0,
    foodReq: { kind: "none" },
    playPrereq: { kind: "healthy_creature", creatureKind: "Prey", aspects: ["A"] },
    keywords: [],
    reqLabel: "Requires: Healthy A Prey",
    rulesText: "Weather. Stress target rival Plant (snapping its food-chain link!). Your Arid Prey gain +1 Forage."
  },
  sandstorm: {
    id: "sandstorm",
    name: "Sandstorm",
    kind: "Weather",
    aspects: ["A"],
    tier: 2,
    manaCost: 2,
    aspectPips: ["A", "A"],
    biomass: 0,
    foodReq: { kind: "none" },
    playPrereq: { kind: "healthy_creature", creatureKind: "Prey", aspects: ["A"] },
    keywords: [],
    reqLabel: "Requires: Healthy A Prey",
    rulesText: "Weather. At Dusk, all Exposed non-Arid Prey with Forage \u2264 3 become Stressed!"
  },
  // Arid Pack III (Epoch III — Apex)
  saguaro_sanctuary: {
    id: "saguaro_sanctuary",
    name: "Saguaro Sanctuary",
    kind: "Plant",
    aspects: ["A"],
    tier: 3,
    manaCost: 0,
    aspectPips: [],
    biomass: 1,
    supportCapacity: 3,
    manaOutput: 2,
    foodReq: { kind: "none" },
    playPrereq: { kind: "min_healthy_plants", count: 2 },
    keywords: ["Symbiosis", "Abundant 3"],
    reqLabel: "Requires: \u22652 Healthy Plants",
    rulesText: "Megaflora. Abundant 3. Exert: +2 Arid Mana. Symbiosis: +1 Climax Biomass at Dusk if feeding \u22652 Healthy Prey!"
  },
  bactrian_bull: {
    id: "bactrian_bull",
    name: "Bactrian Bull",
    kind: "Prey",
    aspects: ["A", "F"],
    tier: 3,
    manaCost: 4,
    aspectPips: ["A", "A"],
    biomass: 0,
    forage: 5,
    supportCapacity: 2,
    foodReq: { kind: "plant", count: 2, aspectChoices: ["A", "F"] },
    playPrereq: { kind: "none" },
    keywords: ["Hardy", "Abundant 2"],
    reqLabel: "Docks on: 2A Plants",
    rulesText: "Hardy. Abundant 2 (opens 2 Predator Sockets above it!). Massive Forage anchor."
  },
  diamondback_matriarch: {
    id: "diamondback_matriarch",
    name: "Diamondback Matriarch",
    kind: "Predator",
    aspects: ["A"],
    tier: 3,
    manaCost: 4,
    aspectPips: ["A", "A"],
    biomass: 1,
    threat: 5,
    foodReq: { kind: "prey", count: 1, aspectChoices: ["A"] },
    playPrereq: { kind: "none" },
    keywords: ["Fierce"],
    reqLabel: "Docks on: 1A Prey",
    rulesText: "Fierce. Exert (Venom Strike): Stress target Exposed rival Creature & gain +1 direct Biomass!",
    canExertAbility: true,
    exertAbilityLabel: "Venom (+1 Bio)"
  },
  sunbaked_frenzy: {
    id: "sunbaked_frenzy",
    name: "Sunbaked Frenzy",
    kind: "Event",
    aspects: ["A"],
    tier: 3,
    manaCost: 2,
    aspectPips: ["A"],
    biomass: 1,
    foodReq: { kind: "none" },
    playPrereq: { kind: "healthy_creature", creatureKind: "Predator", aspects: ["A"] },
    keywords: [],
    reqLabel: "Requires: Healthy A Predator",
    rulesText: "Exert a Healthy Arid Predator: double its Threat this Dusk & gain +1 direct Biomass immediately!",
    altExertCost: { creatureKind: "Predator", aspects: ["A"], discount: 0, mandatory: true }
  },
  // ===== DECK B: DR. MARA VANCE (AQUATIC + UMBRAL — DRIFT, AMBUSH FROM HAND & SIPHON) =====
  kelp_bed: {
    id: "kelp_bed",
    name: "Kelp Bed",
    kind: "Plant",
    aspects: ["Q"],
    tier: 1,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    supportCapacity: 1,
    manaOutput: 1,
    foodReq: { kind: "none" },
    playPrereq: { kind: "none" },
    keywords: [],
    reqLabel: "Pioneer Flora (1/Gen)",
    rulesText: "Exert: +1 Aquatic Mana. Opens 1 Aquatic Food Socket for Prey."
  },
  cavern_moss: {
    id: "cavern_moss",
    name: "Cavern Moss",
    kind: "Plant",
    aspects: ["U"],
    tier: 1,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    supportCapacity: 1,
    manaOutput: 1,
    foodReq: { kind: "none" },
    playPrereq: { kind: "none" },
    keywords: [],
    reqLabel: "Pioneer Flora (1/Gen)",
    rulesText: "Exert: +1 Umbral Mana. Opens 1 Umbral Food Socket for Prey."
  },
  krill_swarm: {
    id: "krill_swarm",
    name: "Krill Swarm",
    kind: "Prey",
    aspects: ["Q"],
    tier: 1,
    manaCost: 1,
    aspectPips: ["Q"],
    biomass: 0,
    forage: 2,
    supportCapacity: 2,
    foodReq: { kind: "plant", count: 1, aspectChoices: ["Q"] },
    playPrereq: { kind: "none" },
    keywords: ["Drift", "Abundant 2"],
    reqLabel: "Docks on: 1Q Plant",
    rulesText: "Drift (hovers in Currents until Dusk). Abundant 2 (opens 2 Predator Sockets!)."
  },
  blind_cave_fish: {
    id: "blind_cave_fish",
    name: "Blind Cave Fish",
    kind: "Prey",
    aspects: ["Q", "U"],
    tier: 1,
    manaCost: 2,
    aspectPips: [],
    anyOfPip: ["Q", "U"],
    biomass: 0,
    forage: 3,
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 1, aspectChoices: ["Q", "U"] },
    playPrereq: { kind: "none" },
    keywords: ["Ambush"],
    reqLabel: "Docks on: 1Q or 1U Plant",
    rulesText: "Ambush: play face-down straight from hand into a Niche! Flip at Dusk: +1 Bonus Dawn Draw!"
  },
  sonar_pulse: {
    id: "sonar_pulse",
    name: "Sonar Pulse",
    kind: "Event",
    aspects: ["Q", "U"],
    tier: 1,
    manaCost: 1,
    aspectPips: [],
    anyOfPip: ["Q", "U"],
    biomass: 0,
    foodReq: { kind: "none" },
    playPrereq: { kind: "none" },
    keywords: [],
    reqLabel: "No prerequisite",
    rulesText: "Draw 2 cards immediately and scout any hidden Ambush in play."
  },
  // Aquatic/Umbral Pack II (Epoch II — Thriving)
  flooded_grotto: {
    id: "flooded_grotto",
    name: "Flooded Grotto",
    kind: "Plant",
    aspects: ["Q", "U"],
    tier: 2,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    supportCapacity: 2,
    manaOutput: 1,
    foodReq: { kind: "none" },
    playPrereq: { kind: "min_healthy_plants", count: 2 },
    keywords: ["Abundant 2"],
    reqLabel: "Requires: \u22652 Healthy Plants",
    rulesText: "Abundant 2 (2 Q/U Food Sockets). Exert: +1 Aquatic or Umbral Mana."
  },
  bioluminescent_jelly: {
    id: "bioluminescent_jelly",
    name: "Bioluminescent Jelly",
    kind: "Prey",
    aspects: ["Q", "U"],
    tier: 2,
    manaCost: 2,
    aspectPips: ["Q"],
    biomass: 0,
    forage: 3,
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 1, aspectChoices: ["Q", "U"] },
    playPrereq: { kind: "none" },
    keywords: ["Drift"],
    reqLabel: "Docks on: 1Q or 1U Plant",
    rulesText: "Drift. Protects your other Prey in the same Niche from Scare-Overwhelm Stress."
  },
  sea_lamprey: {
    id: "sea_lamprey",
    name: "Sea Lamprey",
    kind: "Prey",
    aspects: ["Q", "U"],
    tier: 2,
    manaCost: 2,
    aspectPips: ["U"],
    biomass: 1,
    forage: 3,
    supportCapacity: 1,
    foodReq: { kind: "invasive_opponent_prey" },
    playPrereq: { kind: "none" },
    keywords: ["Invasive"],
    reqLabel: "Invasive: Docks on Rival Prey!",
    rulesText: "Invasive: tethers across the board onto a Healthy rival Prey! Siphons +1 Biomass if it helps win a Niche!"
  },
  abyssal_anglerfish: {
    id: "abyssal_anglerfish",
    name: "Abyssal Anglerfish",
    kind: "Predator",
    aspects: ["Q", "U"],
    tier: 2,
    manaCost: 3,
    aspectPips: ["U"],
    biomass: 0,
    threat: 4,
    foodReq: { kind: "prey", count: 1, aspectChoices: ["Q", "U"] },
    playPrereq: { kind: "none" },
    keywords: ["Ambush"],
    reqLabel: "Docks on: 1Q or 1U Prey",
    rulesText: "Ambush: play face-down straight from hand into a Niche! Flip: -2 Forage to strongest rival Prey here!"
  },
  riptide_shift: {
    id: "riptide_shift",
    name: "Riptide Shift",
    kind: "Event",
    aspects: ["Q"],
    tier: 2,
    manaCost: 2,
    aspectPips: ["Q"],
    biomass: 0,
    foodReq: { kind: "none" },
    playPrereq: { kind: "healthy_creature", creatureKind: "Prey", aspects: ["Q"] },
    keywords: [],
    reqLabel: "Requires: Healthy Q Prey",
    rulesText: "Displace a rival Creature out of a Named Slot into Open space, or retreat yours safely Home."
  },
  // Aquatic/Umbral Pack III (Epoch III — Apex)
  hydrothermal_vent: {
    id: "hydrothermal_vent",
    name: "Hydrothermal Vent",
    kind: "Plant",
    aspects: ["Q", "U"],
    tier: 3,
    manaCost: 0,
    aspectPips: [],
    biomass: 1,
    supportCapacity: 3,
    manaOutput: 2,
    foodReq: { kind: "none" },
    playPrereq: { kind: "healthy_creature", creatureKind: "Predator", aspects: ["Q", "U"] },
    keywords: ["Symbiosis", "Abundant 3"],
    reqLabel: "Requires: Healthy Q/U Predator",
    rulesText: "Megaflora. Abundant 3. Exert: +2 Mana (Q/U). Symbiosis: +1 Climax Biomass at Dusk if feeding \u22652 Healthy Prey!"
  },
  axolotl_matriarch: {
    id: "axolotl_matriarch",
    name: "Axolotl Matriarch",
    kind: "Prey",
    aspects: ["Q", "U"],
    tier: 3,
    manaCost: 4,
    aspectPips: ["Q", "U"],
    biomass: 1,
    forage: 5,
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 2, aspectChoices: ["Q", "U"], eachAspect: ["Q", "U"] },
    playPrereq: { kind: "none" },
    keywords: ["Drift"],
    reqLabel: "Docks on: 1Q + 1U Plants",
    rulesText: "Drift. Immune to Scare Stress. Winning a Niche with this grants +1 Bonus Biomass & Refreshes 2 Plants!"
  },
  giant_squid: {
    id: "giant_squid",
    name: "Giant Squid",
    kind: "Predator",
    aspects: ["Q", "U"],
    tier: 3,
    manaCost: 5,
    aspectPips: ["Q", "Q", "U"],
    biomass: 0,
    threat: 6,
    foodReq: { kind: "prey", count: 1, aspectChoices: ["Q", "U"], eachAspect: ["Q", "U"] },
    playPrereq: { kind: "none" },
    keywords: ["Drift", "Ambush"],
    reqLabel: "Docks on: 1Q + 1U Prey (or 1 QU)",
    rulesText: "Drift or Ambush from hand! When revealed/dropped at Dusk, Stresses an opposing Exposed Predator (Threat < 6)!"
  },
  crushing_depth: {
    id: "crushing_depth",
    name: "Crushing Depth",
    kind: "Event",
    aspects: ["U"],
    tier: 3,
    manaCost: 3,
    aspectPips: ["U", "U"],
    biomass: 1,
    foodReq: { kind: "none" },
    playPrereq: { kind: "healthy_creature", creatureKind: "Predator", aspects: ["U"] },
    keywords: [],
    reqLabel: "Requires: Healthy U Predator",
    rulesText: "Optional: Exert U Predator (-1M). Stress target Sheltered Organism (snapping its chain!) & steal 1 Siphon Biomass!",
    altExertCost: { creatureKind: "Predator", aspects: ["U"], discount: 1, mandatory: false }
  },
  abyssal_surge: {
    id: "abyssal_surge",
    name: "Abyssal Surge",
    kind: "Event",
    aspects: ["Q", "U"],
    tier: 3,
    manaCost: 3,
    aspectPips: ["Q", "U"],
    biomass: 0,
    foodReq: { kind: "none" },
    playPrereq: { kind: "healthy_creature", creatureKind: "Predator", aspects: ["Q", "U"] },
    keywords: [],
    reqLabel: "Requires: Healthy Q/U Predator",
    rulesText: "Refresh up to 3 Plants. Your Drifting & Ambushing Creatures gain +2 Forage / +2 Threat this Dusk!"
  }
};
var STARTER_DECKS = {
  aris: {
    pack1: [
      "desert_scrub",
      "desert_scrub",
      "desert_scrub",
      "prickly_pear",
      "jerboa",
      "jerboa",
      "horned_lizard",
      "horned_lizard",
      "sidewinder",
      "flash_heat"
    ],
    pack2: [
      "prickly_pear",
      "desert_scrub",
      "dromedary_camel",
      "dromedary_camel",
      "desert_ostrich",
      "desert_ostrich",
      "emperor_scorpion",
      "emperor_scorpion",
      "scorching_drought",
      "sandstorm"
    ],
    pack3: [
      "saguaro_sanctuary",
      "saguaro_sanctuary",
      "bactrian_bull",
      "bactrian_bull",
      "diamondback_matriarch",
      "diamondback_matriarch",
      "sunbaked_frenzy",
      "sunbaked_frenzy",
      "emperor_scorpion",
      "scorching_drought"
    ]
  },
  mara: {
    pack1: [
      "kelp_bed",
      "kelp_bed",
      "cavern_moss",
      "cavern_moss",
      "krill_swarm",
      "krill_swarm",
      "blind_cave_fish",
      "blind_cave_fish",
      "sonar_pulse",
      "sonar_pulse"
    ],
    pack2: [
      "flooded_grotto",
      "flooded_grotto",
      "bioluminescent_jelly",
      "bioluminescent_jelly",
      "sea_lamprey",
      "sea_lamprey",
      "abyssal_anglerfish",
      "abyssal_anglerfish",
      "riptide_shift",
      "riptide_shift"
    ],
    pack3: [
      "hydrothermal_vent",
      "hydrothermal_vent",
      "axolotl_matriarch",
      "axolotl_matriarch",
      "giant_squid",
      "giant_squid",
      "crushing_depth",
      "crushing_depth",
      "abyssal_surge",
      "abyssal_surge"
    ]
  }
};
var NICHES = {
  sunlit_clearing: {
    id: "sunlit_clearing",
    name: "The Sunlit Clearing",
    epoch: 1,
    biomassPool: 2,
    bountyLabel: "+2 Biomass & +1 Bonus Dawn Draw",
    bountyKey: "bonus_draw_1",
    slots: [
      { id: "lush_patch", label: "Lush Patch", role: "Prey", max: 1, bonusForage: 1 },
      { id: "tree_line", label: "Tree Line", role: "Predator", max: 1, bonusThreat: 2 },
      { id: "open_meadow", label: "Open Meadow", role: "Any", max: 99 }
    ]
  },
  tidal_pool: {
    id: "tidal_pool",
    name: "The Tidal Pool",
    epoch: 1,
    biomassPool: 2,
    bountyLabel: "+2 Biomass \xB7 Cleanse 1 & Refresh 1 Plant",
    bountyKey: "cleanse_1_refresh_1",
    slots: [
      { id: "shallow_rim", label: "Shallow Rim", role: "Any", max: 1, bonusForage: 1, bonusThreat: 1 },
      { id: "open_basin", label: "Open Basin", role: "Any", max: 99 }
    ]
  },
  blooming_oasis: {
    id: "blooming_oasis",
    name: "The Blooming Oasis",
    epoch: 2,
    biomassPool: 3,
    bountyLabel: "+3 Biomass & +1 Bonus Dawn Draw",
    bountyKey: "bonus_draw_1",
    slots: [
      { id: "waters_edge", label: "Water's Edge", role: "Prey", max: 1, bonusForage: 2 },
      { id: "dune_crest", label: "Dune Crest", role: "Predator", max: 1, bonusThreat: 2 },
      { id: "open_sands", label: "Open Sands", role: "Any", max: 99 }
    ]
  },
  frozen_pass: {
    id: "frozen_pass",
    name: "The Frozen Pass",
    epoch: 2,
    biomassPool: 4,
    bountyLabel: "+4 Biomass (Hazard Trail)",
    bountyKey: "biomass_only",
    slots: [
      { id: "sheltered_ledge", label: "Sheltered Ledge", role: "Any", max: 1, protected: true },
      { id: "open_trail", label: "Open Trail (Losers Stress)", role: "Any", max: 99, hazardLosersStress: true }
    ]
  },
  great_stampede: {
    id: "great_stampede",
    name: "The Great Stampede",
    epoch: 3,
    biomassPool: 5,
    bountyLabel: "+5 Biomass \xB7 Bold Stampede",
    bountyKey: "biomass_only",
    slots: [
      { id: "stampede_path", label: "Stampede Path", role: "Prey", max: 1, immuneToScare: true },
      { id: "apex_overlook", label: "Apex Overlook", role: "Predator", max: 1, bonusThreat: 3 },
      { id: "open_plains", label: "Open Plains", role: "Any", max: 99 }
    ]
  },
  sunken_reef: {
    id: "sunken_reef",
    name: "The Sunken Reef",
    epoch: 3,
    biomassPool: 6,
    bountyLabel: "+6 Biomass \xB7 Apex Reef",
    bountyKey: "biomass_only",
    slots: [
      { id: "crown_spire", label: "Crown Spire", role: "Any", max: 1, bonusForage: 2, bonusThreat: 2 },
      { id: "shadow_trench", label: "Shadow Trench", role: "Predator", max: 1, bonusThreat: 3 },
      { id: "open_waters", label: "Open Waters", role: "Any", max: 99 }
    ]
  }
};

// src/engine/engine.ts
var DEFAULT_BIOMASS_GOAL = 20;
var MAX_HAND_LIMIT = 9;
function nextRand(state) {
  state.seed = state.seed + 1831565813 | 0;
  let t = Math.imul(state.seed ^ state.seed >>> 15, 1 | state.seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
function shuffleInPlace(arr, state) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand(state) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
var uidCounter = 1;
function makeUid(prefix, state) {
  uidCounter += 1;
  return `${prefix}-${state.generation}-${uidCounter}-${Math.floor(nextRand(state) * 1e5)}`;
}
function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}
function otherPlayer(p) {
  return p === "p1" ? "p2" : "p1";
}
function cardDef(defId) {
  const def = CARDS[defId];
  if (!def) throw new Error(`Unknown card definition: ${defId}`);
  return def;
}
function getHandRefillTarget(epoch) {
  return epoch === 1 ? 5 : epoch === 2 ? 6 : 7;
}
function addLog(state, text) {
  state.log.push({ gen: state.generation, phase: state.phase, text });
  if (state.log.length > 90) {
    state.log = state.log.slice(-90);
  }
}
function recordActionEvent(state, event) {
  const nextSeq = (state.actionSeq ?? 0) + 1;
  state.actionSeq = nextSeq;
  state.lastActionEvent = {
    seq: nextSeq,
    gen: state.generation,
    ...event
  };
}
function emptyBonusMana() {
  return { V: 0, A: 0, Q: 0, F: 0, U: 0, C: 0 };
}
function drawCards(state, player, count) {
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    if (player.hand.length >= MAX_HAND_LIMIT) break;
    if (player.drawPile.length === 0) {
      if (player.discardPile.length === 0) break;
      player.drawPile = shuffleInPlace([...player.discardPile], state);
      player.discardPile = [];
    }
    const card = player.drawPile.pop();
    if (card) {
      player.hand.push(card);
      drawn += 1;
    }
  }
  return drawn;
}
function createGame(opts) {
  const seed = opts.seed ?? Math.floor(Date.now() % 1e6);
  const d1 = STARTER_DECKS[opts.p1Biologist];
  const d2 = STARTER_DECKS[opts.p2Biologist];
  const makePlayer = (id, name, biologistId, deck) => ({
    id,
    name,
    biologistId,
    biomass: 0,
    epoch: 1,
    pack2: [...deck.pack2],
    pack3: [...deck.pack3],
    drawPile: [...deck.pack1],
    hand: [],
    discardPile: [],
    board: [],
    plantsPlayedThisGen: 0,
    maxPlantsThisGen: 1,
    pendingBonusDawnDraw: 0,
    bonusMana: emptyBonusMana(),
    passed: false,
    epochAbilityUsedThisGen: false,
    firstPredatorContestedThisGen: false
  });
  const state = {
    version: 2,
    seed,
    generation: 1,
    phase: "daylight",
    biomassGoal: opts.biomassGoal ?? DEFAULT_BIOMASS_GOAL,
    initiative: "p1",
    activePlayer: "p1",
    firstPassedThisGen: null,
    players: {
      p1: makePlayer("p1", opts.p1Name, opts.p1Biologist, d1),
      p2: makePlayer("p2", opts.p2Name, opts.p2Biologist, d2)
    },
    nicheDecks: {
      epoch1: ["sunlit_clearing", "tidal_pool"],
      epoch2: ["blooming_oasis", "frozen_pass"],
      epoch3: ["great_stampede", "sunken_reef"]
    },
    activeNiches: [],
    activeWeather: [],
    winner: null,
    winReason: null,
    log: []
  };
  shuffleInPlace(state.players.p1.drawPile, state);
  shuffleInPlace(state.players.p2.drawPile, state);
  shuffleInPlace(state.nicheDecks.epoch1, state);
  shuffleInPlace(state.nicheDecks.epoch2, state);
  shuffleInPlace(state.nicheDecks.epoch3, state);
  drawCards(state, state.players.p1, 5);
  drawCards(state, state.players.p2, 5);
  addLog(state, `Generation 1 begins! Cultivate Flora or pitch a card face-down as Wasteland. Niches open in Gen 2.`);
  return state;
}
function findBoardUnit(state, uid) {
  return state.players.p1.board.find((u) => u.uid === uid) ?? state.players.p2.board.find((u) => u.uid === uid);
}
function countDependentsOnHost(state, hostUid, excludeChildUid) {
  let count = 0;
  for (const pid of ["p1", "p2"]) {
    for (const u of state.players[pid].board) {
      if (u.uid === excludeChildUid) continue;
      if (u.hostUids.includes(hostUid)) count += 1;
    }
  }
  return count;
}
function getOpenSockets(state, host2, excludeChildUid) {
  if (host2.isWasteland) return 0;
  const def = cardDef(host2.defId);
  if (def.kind !== "Plant" && def.kind !== "Prey") return 0;
  const cap = def.supportCapacity ?? 1;
  const used = countDependentsOnHost(state, host2.uid, excludeChildUid);
  return Math.max(0, cap - used);
}
function isHostFeedingUnit(state, host2, dependent, visited = /* @__PURE__ */ new Set()) {
  if (!host2 || host2.isWasteland) return false;
  const hostDef = cardDef(host2.defId);
  const depDef = cardDef(dependent.defId);
  if (host2.stressed) {
    if (depDef.keywords.includes("Drought-Hardy") && hostDef.kind === "Plant" && hostDef.aspects.includes("A")) {
      return true;
    }
    return false;
  }
  if (isOrganismDormant(state, host2, visited)) {
    return false;
  }
  return true;
}
function isOrganismDormant(state, unit, visited = /* @__PURE__ */ new Set()) {
  if (unit.isWasteland) return false;
  const def = cardDef(unit.defId);
  if (def.kind === "Plant") return false;
  if (def.foodReq.kind === "none") return false;
  if (unit.ambushedFromHand && unit.faceDown) return false;
  if (visited.has(unit.uid)) return false;
  const nextVisited = new Set(visited);
  nextVisited.add(unit.uid);
  const requiredCount = def.foodReq.kind === "invasive_opponent_prey" ? 1 : def.foodReq.eachAspect && def.foodReq.eachAspect.length > 0 ? 1 : def.foodReq.count;
  if (unit.hostUids.length < requiredCount) return true;
  for (const hUid of unit.hostUids) {
    const host2 = findBoardUnit(state, hUid);
    if (!isHostFeedingUnit(state, host2, unit, nextVisited)) {
      return true;
    }
  }
  return false;
}
function isOrganismActive(state, unit) {
  return !unit.stressed && !isOrganismDormant(state, unit);
}
function getPlayerBiomass(state, pid) {
  return state.players[pid].biomass;
}
function findValidHostUids(state, pid, defId, excludeChildUid) {
  const def = cardDef(defId);
  const req = def.foodReq;
  if (req.kind === "none") return [];
  const me = state.players[pid];
  const opp = state.players[otherPlayer(pid)];
  const droughtHardy = def.keywords.includes("Drought-Hardy");
  if (req.kind === "invasive_opponent_prey") {
    const oppPrey = opp.board.filter((u) => cardDef(u.defId).kind === "Prey" && isOrganismActive(state, u)).sort((a, b) => getOpenSockets(state, b, excludeChildUid) - getOpenSockets(state, a, excludeChildUid));
    return oppPrey[0] ? [oppPrey[0].uid] : null;
  }
  const targetKind = req.kind === "plant" ? "Plant" : "Prey";
  const isCandidate = (u, aspectChoices) => {
    if (u.isWasteland) return false;
    const ud = cardDef(u.defId);
    if (ud.kind !== targetKind) return false;
    if (getOpenSockets(state, u, excludeChildUid) <= 0) return false;
    if (u.stressed) {
      if (!(droughtHardy && targetKind === "Plant" && ud.aspects.includes("A"))) return false;
    } else if (isOrganismDormant(state, u)) {
      return false;
    }
    return ud.aspects.some((a) => aspectChoices.includes(a));
  };
  if (req.eachAspect && req.eachAspect.length > 0) {
    if (req.count === 1) {
      const dual = me.board.find(
        (u) => isCandidate(u, req.eachAspect) && req.eachAspect.every((a) => cardDef(u.defId).aspects.includes(a))
      );
      if (dual) return [dual.uid];
    }
    const chosen2 = [];
    for (const asp of req.eachAspect) {
      const match = me.board.find((u) => !chosen2.includes(u.uid) && isCandidate(u, [asp]));
      if (!match) return null;
      chosen2.push(match.uid);
    }
    return chosen2;
  }
  const chosen = [];
  const pool = [...me.board].sort((a, b) => Number(a.stressed) - Number(b.stressed));
  for (const u of pool) {
    if (chosen.length >= req.count) break;
    if (!isCandidate(u, req.aspectChoices)) continue;
    chosen.push(u.uid);
  }
  if (chosen.length < req.count) {
    for (const u of pool) {
      if (chosen.length >= req.count) break;
      const alreadyPicked = chosen.filter((id) => id === u.uid).length;
      if (isCandidate(u, req.aspectChoices) && getOpenSockets(state, u, excludeChildUid) - alreadyPicked > 0) {
        chosen.push(u.uid);
      }
    }
  }
  return chosen.length >= req.count ? chosen.slice(0, req.count) : null;
}
function validateExplicitHostUids(state, pid, defId, hostUids, excludeChildUid) {
  const def = cardDef(defId);
  const req = def.foodReq;
  if (req.kind === "none") return hostUids.length === 0;
  const oppId = otherPlayer(pid);
  const droughtHardy = def.keywords.includes("Drought-Hardy");
  if (req.kind === "invasive_opponent_prey") {
    if (hostUids.length !== 1) return false;
    const h = state.players[oppId].board.find((u) => u.uid === hostUids[0]);
    return Boolean(h && cardDef(h.defId).kind === "Prey" && isOrganismActive(state, h));
  }
  const targetKind = req.kind === "plant" ? "Plant" : "Prey";
  const hosts = hostUids.map((id) => state.players[pid].board.find((u) => u.uid === id));
  if (hosts.some((h) => !h)) return false;
  const counts = /* @__PURE__ */ new Map();
  for (const h of hosts) {
    if (h.isWasteland) return false;
    const hd = cardDef(h.defId);
    if (hd.kind !== targetKind) return false;
    if (h.stressed && !(droughtHardy && targetKind === "Plant" && hd.aspects.includes("A"))) return false;
    if (!h.stressed && isOrganismDormant(state, h)) return false;
    const used = (counts.get(h.uid) ?? 0) + 1;
    if (used > getOpenSockets(state, h, excludeChildUid)) return false;
    counts.set(h.uid, used);
  }
  if (req.eachAspect && req.eachAspect.length > 0) {
    if (req.count === 1 && hosts.length === 1) {
      return req.eachAspect.every((a) => cardDef(hosts[0].defId).aspects.includes(a));
    }
    if (hosts.length < req.eachAspect.length) return false;
    const usedIdx = /* @__PURE__ */ new Set();
    for (const asp of req.eachAspect) {
      const idx = hosts.findIndex((h, i) => !usedIdx.has(i) && cardDef(h.defId).aspects.includes(asp));
      if (idx === -1) return false;
      usedIdx.add(idx);
    }
    return true;
  }
  if (hosts.length !== req.count) return false;
  return hosts.every((h) => cardDef(h.defId).aspects.some((a) => req.aspectChoices.includes(a)));
}
function getReadyManaSources(player) {
  const sources = [];
  for (const a of ["V", "A", "Q", "F", "U", "C"]) {
    const qty = player.bonusMana[a] || 0;
    for (let i = 0; i < qty; i++) {
      sources.push({ kind: "bonus", aspect: a, aspects: a === "C" ? [] : [a], amount: 1 });
    }
  }
  for (const u of player.board) {
    if (u.stressed || u.exerted) continue;
    if (u.isWasteland) {
      sources.push({ kind: "plant", uid: u.uid, aspects: [], amount: 1 });
      continue;
    }
    const def = cardDef(u.defId);
    if (def.kind !== "Plant") continue;
    sources.push({
      kind: "plant",
      uid: u.uid,
      aspects: def.aspects,
      amount: def.manaOutput ?? 1
    });
  }
  return sources;
}
function findManaPayment(player, manaCost, aspectPips, anyOfPip) {
  if (manaCost <= 0 && aspectPips.length === 0 && !anyOfPip) return [];
  const sources = getReadyManaSources(player);
  const units = [];
  sources.forEach((s, idx) => {
    for (let k = 0; k < s.amount; k++) {
      units.push({ sourceIdx: idx, aspects: s.aspects, isBonus: s.kind === "bonus" });
    }
  });
  if (units.length < manaCost) return null;
  const requirements = aspectPips.map((a) => [a]);
  if (anyOfPip && anyOfPip.length > 0) requirements.push(anyOfPip);
  const usedUnitIdx = /* @__PURE__ */ new Set();
  function assignReq(reqIdx) {
    if (reqIdx === requirements.length) return true;
    const allowed = requirements[reqIdx];
    const order = units.map((u, i) => ({ u, i })).filter(({ u, i }) => !usedUnitIdx.has(i) && u.aspects.some((a) => allowed.includes(a))).sort((a, b) => Number(b.u.isBonus) - Number(a.u.isBonus) || a.u.aspects.length - b.u.aspects.length);
    for (const { i } of order) {
      usedUnitIdx.add(i);
      if (assignReq(reqIdx + 1)) return true;
      usedUnitIdx.delete(i);
    }
    return false;
  }
  if (!assignReq(0)) return null;
  const chosenSourceIndices = /* @__PURE__ */ new Set();
  for (const ui of usedUnitIdx) chosenSourceIndices.add(units[ui].sourceIdx);
  let paidMana = 0;
  for (const si of chosenSourceIndices) paidMana += sources[si].amount;
  const remainingSources = sources.map((s, idx) => ({ s, idx })).filter(({ idx }) => !chosenSourceIndices.has(idx)).sort((a, b) => {
    const aScore = a.s.kind === "bonus" ? 0 : a.s.aspects.length === 0 ? 1 : 2 + a.s.aspects.length;
    const bScore = b.s.kind === "bonus" ? 0 : b.s.aspects.length === 0 ? 1 : 2 + b.s.aspects.length;
    return aScore - bScore || a.s.amount - b.s.amount;
  });
  for (const { s, idx } of remainingSources) {
    if (paidMana >= manaCost) break;
    chosenSourceIndices.add(idx);
    paidMana += s.amount;
  }
  if (paidMana < manaCost) return null;
  return Array.from(chosenSourceIndices).map((idx) => sources[idx]);
}
function spendManaPayment(player, payment) {
  for (const src of payment) {
    if (src.kind === "bonus" && src.aspect) {
      player.bonusMana[src.aspect] = Math.max(0, (player.bonusMana[src.aspect] || 0) - 1);
    } else if (src.kind === "plant" && src.uid) {
      const unit = player.board.find((u) => u.uid === src.uid);
      if (unit) unit.exerted = true;
    }
  }
}
function canSatisfyPlayPrereq(state, pid, def) {
  const player = state.players[pid];
  const prereq = def.playPrereq;
  if (prereq.kind === "none") return true;
  if (prereq.kind === "min_healthy_plants") {
    const count = player.board.filter((u) => !u.isWasteland && cardDef(u.defId).kind === "Plant" && !u.stressed).length;
    return count >= prereq.count;
  }
  if (prereq.kind === "healthy_creature") {
    return player.board.some((u) => {
      if (u.isWasteland || !isOrganismActive(state, u)) return false;
      const d = cardDef(u.defId);
      const kindMatch = prereq.creatureKind === "Any" ? d.kind === "Prey" || d.kind === "Predator" : d.kind === prereq.creatureKind;
      return kindMatch && d.aspects.some((a) => prereq.aspects.includes(a));
    });
  }
  return true;
}
function canPlayCard(state, pid, handIndex, altExertUid) {
  if (state.phase !== "daylight") return { ok: false, reason: "Not Daylight phase" };
  if (state.activePlayer !== pid) return { ok: false, reason: "Wait for your turn" };
  const player = state.players[pid];
  const defId = player.hand[handIndex];
  if (!defId) return { ok: false, reason: "Invalid card" };
  const def = cardDef(defId);
  if (!canSatisfyPlayPrereq(state, pid, def)) {
    return { ok: false, reason: def.reqLabel };
  }
  if (def.kind === "Plant") {
    if (player.plantsPlayedThisGen >= player.maxPlantsThisGen) {
      return { ok: false, reason: "Already cultivated Flora this Gen" };
    }
    return { ok: true };
  }
  let effectiveManaCost = def.manaCost;
  if (def.altExertCost) {
    const hasEligible = player.board.some(
      (u) => !u.isWasteland && isOrganismActive(state, u) && !u.exerted && cardDef(u.defId).kind === def.altExertCost.creatureKind && cardDef(u.defId).aspects.some((a) => def.altExertCost.aspects.includes(a)) && (!altExertUid || u.uid === altExertUid)
    );
    if (def.altExertCost.mandatory && !hasEligible) {
      return { ok: false, reason: `Needs Ready ${def.altExertCost.aspects.join("/")} ${def.altExertCost.creatureKind}` };
    }
    if (altExertUid && hasEligible) {
      effectiveManaCost = Math.max(0, effectiveManaCost - def.altExertCost.discount);
    }
  }
  const payment = findManaPayment(player, effectiveManaCost, def.aspectPips, def.anyOfPip);
  if (!payment) return { ok: false, reason: `Need ${effectiveManaCost} Mana (${def.aspectPips.join("") || "any"})` };
  if (def.kind === "Prey" || def.kind === "Predator") {
    const hosts = findValidHostUids(state, pid, defId);
    if (!hosts) {
      return { ok: false, reason: `No open Food Socket (${def.reqLabel})` };
    }
  }
  if (def.id === "flash_heat") {
    const healthyPlants = player.board.filter((u) => !u.isWasteland && cardDef(u.defId).kind === "Plant" && !u.stressed);
    if (healthyPlants.length === 0) return { ok: false, reason: "Need a Healthy Plant to Stress" };
  }
  return { ok: true };
}
function canAmbushFromHand(state, pid, handIndex) {
  if (state.phase !== "daylight") return { ok: false, reason: "Not Daylight" };
  if (state.activePlayer !== pid) return { ok: false, reason: "Not your turn" };
  if (state.activeNiches.length === 0) return { ok: false, reason: "No active Niches this Gen" };
  const player = state.players[pid];
  const defId = player.hand[handIndex];
  if (!defId) return { ok: false, reason: "Invalid card" };
  const def = cardDef(defId);
  if (!def.keywords.includes("Ambush")) return { ok: false, reason: "Card does not have Ambush" };
  const payment = findManaPayment(player, def.manaCost, def.aspectPips, def.anyOfPip);
  if (!payment) return { ok: false, reason: `Need ${def.manaCost} Mana` };
  return { ok: true };
}
function awardBiomass(state, pid, amount, reason, sink) {
  if (amount <= 0) return;
  state.players[pid].biomass += amount;
  sink?.push({ player: pid, amount, source: reason });
  addLog(state, `${state.players[pid].name} gained +${amount} Biomass (${reason}) \u2192 ${state.players[pid].biomass}/${state.biomassGoal}!`);
}
function siphonBiomass(state, thief, amount, reason, sink) {
  const victim = otherPlayer(thief);
  const stolen = Math.min(amount, state.players[victim].biomass);
  state.players[victim].biomass = Math.max(0, state.players[victim].biomass - stolen);
  state.players[thief].biomass += amount;
  sink?.push({ player: thief, amount, source: stolen > 0 ? `${reason} (stole ${stolen})` : reason });
  addLog(state, `${state.players[thief].name} siphoned +${amount} Biomass (${reason})!`);
}
function applyStress(state, unit, reason, isDaylight = true) {
  if (unit.stressed || unit.isWasteland) return false;
  const def = cardDef(unit.defId);
  if (def.keywords.includes("Hardy") && !unit.hardyUsedThisGen) {
    unit.hardyUsedThisGen = true;
    addLog(state, `${def.name} shrugged off Stress with Hardy (${reason}).`);
    return false;
  }
  unit.stressed = true;
  unit.exerted = false;
  if (isDaylight && unit.location.zone !== "home") {
    unit.location = { zone: "home" };
    unit.faceDown = false;
  }
  if (isDaylight) {
    for (const pid of ["p1", "p2"]) {
      for (const dep of state.players[pid].board) {
        if (dep.location.zone !== "home" && isOrganismDormant(state, dep)) {
          dep.location = { zone: "home" };
          dep.faceDown = false;
          addLog(state, `${cardDef(dep.defId).name} lost its Food Link and became Dormant!`);
        }
      }
    }
  }
  if (isDaylight && unit.defId === "prickly_pear") {
    state.players[unit.owner].bonusMana.A += 1;
    addLog(state, `Prickly Pear Cluster triggered (+1 Arid Mana) when Stressed!`);
  }
  addLog(state, `${def.name} (${state.players[unit.owner].name}) became Stressed (${reason}).`);
  return true;
}
function getSlotOccupants(state, nicheId, slotId) {
  const all = [...state.players.p1.board, ...state.players.p2.board];
  return all.filter(
    (u) => !u.stressed && u.location.zone === "niche" && u.location.nicheId === nicheId && u.location.slotId === slotId
  );
}
function canCommitToSlot(state, _pid, creature, niche, slot) {
  if (creature.isWasteland) return { ok: false, reason: "Wastelands cannot Contest" };
  const def = cardDef(creature.defId);
  if (creature.stressed) return { ok: false, reason: "Creature is Stressed" };
  if (isOrganismDormant(state, creature)) return { ok: false, reason: "Food Link snapped (Dormant \u2014 Migrate first!)" };
  if (def.kind !== "Prey" && def.kind !== "Predator") return { ok: false, reason: "Only Creatures can Contest" };
  if (creature.location.zone !== "home") return { ok: false, reason: "Already Committed" };
  if (slot.role !== "Any" && slot.role !== def.kind) {
    return { ok: false, reason: `Slot requires ${slot.role}` };
  }
  const occupants = getSlotOccupants(state, niche.id, slot.id);
  if (occupants.length >= slot.max) {
    return { ok: false, reason: "Named Slot is locked" };
  }
  return { ok: true };
}
function canAmbushIntoSlot(state, defId, niche, slot) {
  const def = cardDef(defId);
  if (slot.role !== "Any" && slot.role !== def.kind) {
    return { ok: false, reason: `Slot requires ${slot.role}` };
  }
  const occupants = getSlotOccupants(state, niche.id, slot.id);
  if (occupants.length >= slot.max) {
    return { ok: false, reason: "Named Slot is locked" };
  }
  return { ok: true };
}
function evaluateNiche(state, nicheId, revealHidden) {
  const niche = NICHES[nicheId];
  const scores = {
    p1: { forage: 0, threat: 0, unshieldedThreat: 0, effectiveForage: 0, overwhelmed: false, unitUids: [] },
    p2: { forage: 0, threat: 0, unshieldedThreat: 0, effectiveForage: 0, overwhelmed: false, unitUids: [] }
  };
  const droughtActiveBy = {
    p1: state.activeWeather.some((w) => w.defId === "scorching_drought" && w.owner === "p1"),
    p2: state.activeWeather.some((w) => w.defId === "scorching_drought" && w.owner === "p2")
  };
  const immuneForage = { p1: 0, p2: 0 };
  const vulnerableForage = { p1: 0, p2: 0 };
  for (const pid of ["p1", "p2"]) {
    for (const u of state.players[pid].board) {
      if (u.stressed || u.location.zone !== "niche" || u.location.nicheId !== nicheId) continue;
      if (u.faceDown && !revealHidden) {
        scores[pid].unitUids.push(u.uid);
        continue;
      }
      const def = cardDef(u.defId);
      const slot = niche.slots.find((s) => s.id === u.location.slotId);
      scores[pid].unitUids.push(u.uid);
      let f = (def.forage ?? 0) + u.tempForage;
      let t = (def.threat ?? 0) + u.tempThreat;
      if (slot?.bonusForage && def.kind === "Prey") f += slot.bonusForage;
      if (slot?.bonusThreat && def.kind === "Predator") t += slot.bonusThreat;
      if (droughtActiveBy[pid] && def.kind === "Prey" && def.aspects.includes("A")) f += 1;
      if (u.doubleThreatThisDusk) t *= 2;
      if (def.kind === "Prey") {
        if (slot?.immuneToScare || u.defId === "axolotl_matriarch") {
          immuneForage[pid] += Math.max(0, f);
        } else {
          vulnerableForage[pid] += Math.max(0, f);
        }
      }
      scores[pid].threat += Math.max(0, t);
    }
    scores[pid].forage = immuneForage[pid] + vulnerableForage[pid];
  }
  for (const pid of ["p1", "p2"]) {
    const opp = otherPlayer(pid);
    const unshielded = Math.max(0, scores[opp].threat - scores[pid].threat);
    scores[pid].unshieldedThreat = unshielded;
    const effVuln = Math.max(0, vulnerableForage[pid] - unshielded);
    scores[pid].effectiveForage = immuneForage[pid] + effVuln;
    scores[pid].overwhelmed = vulnerableForage[pid] > 0 && effVuln === 0;
  }
  let winner = null;
  if (scores.p1.effectiveForage > scores.p2.effectiveForage) winner = "p1";
  else if (scores.p2.effectiveForage > scores.p1.effectiveForage) winner = "p2";
  else if (scores.p1.effectiveForage > 0 && scores.p1.effectiveForage === scores.p2.effectiveForage) {
    winner = state.firstPassedThisGen ?? state.initiative;
  }
  return { nicheId, p1: scores.p1, p2: scores.p2, winner };
}
function advanceTurn(state) {
  const cur = state.activePlayer;
  const opp = otherPlayer(cur);
  if (state.players.p1.passed && state.players.p2.passed) {
    beginDuskOrResolve(state);
    return;
  }
  if (!state.players[opp].passed) {
    state.activePlayer = opp;
  } else {
    state.activePlayer = cur;
  }
}
function getDriftingUnits(state, pid) {
  return state.players[pid].board.filter((u) => !u.stressed && u.location.zone === "drift");
}
function beginDuskOrResolve(state) {
  if (state.activeNiches.length === 0) {
    const startP1 = state.players.p1.biomass;
    const startP2 = state.players.p2.biomass;
    const report = {
      generation: state.generation,
      reveals: [],
      weatherEvents: [],
      niches: [],
      biomassGains: [],
      census: {
        p1Biomass: startP1,
        p2Biomass: startP2,
        p1Delta: 0,
        p2Delta: 0,
        biomassGoal: state.biomassGoal,
        winner: null,
        winReason: null
      },
      dawnEvents: []
    };
    runCensusAndAdvanceDawn(state, report, startP1, startP2);
    return;
  }
  const p1Drift = getDriftingUnits(state, "p1");
  const p2Drift = getDriftingUnits(state, "p2");
  if (p1Drift.length > 0 || p2Drift.length > 0) {
    state.phase = "dusk_drift";
    state.activePlayer = p1Drift.length > 0 ? "p1" : "p2";
    addLog(state, `Dusk begins \u2014 assign Drifting Creatures from Currents to Niches!`);
    return;
  }
  resolveDuskAndCensus(state);
}
function resolveDuskAndCensus(state) {
  const startP1 = state.players.p1.biomass;
  const startP2 = state.players.p2.biomass;
  const reveals = [];
  const weatherEvents = [];
  const nicheReports = [];
  const biomassGains = [];
  const droughtActiveBy = {
    p1: state.activeWeather.some((w) => w.defId === "scorching_drought" && w.owner === "p1"),
    p2: state.activeWeather.some((w) => w.defId === "scorching_drought" && w.owner === "p2")
  };
  const nichePreSteps = {};
  const nicheUnitsMap = {};
  for (const nicheId of state.activeNiches) {
    const niche = NICHES[nicheId];
    nichePreSteps[nicheId] = [];
    nicheUnitsMap[nicheId] = { p1: [], p2: [] };
    for (const pid of ["p1", "p2"]) {
      for (const u of state.players[pid].board) {
        if (u.stressed || u.location.zone !== "niche" || u.location.nicheId !== nicheId) continue;
        const def = cardDef(u.defId);
        if (def.kind !== "Prey" && def.kind !== "Predator") continue;
        const slot = niche.slots.find((s) => s.id === u.location.slotId);
        const weatherF = droughtActiveBy[pid] && def.kind === "Prey" && def.aspects.includes("A") ? 1 : 0;
        const initF = def.kind === "Prey" ? Math.max(0, (def.forage ?? 0) + u.tempForage + (slot?.bonusForage ?? 0) + weatherF) : 0;
        const initT = def.kind === "Predator" ? Math.max(0, ((def.threat ?? 0) + u.tempThreat + (slot?.bonusThreat ?? 0)) * (u.doubleThreatThisDusk ? 2 : 1)) : 0;
        nicheUnitsMap[nicheId][pid].push({
          uid: u.uid,
          defId: u.defId,
          name: def.name,
          kind: def.kind,
          slotId: slot?.id ?? "open",
          slotLabel: slot?.label ?? "Open",
          forage: initF,
          threat: initT,
          initialForage: initF,
          initialThreat: initT,
          wasFaceDown: Boolean(u.faceDown),
          wasDrifting: u.driftChosenNicheId === nicheId,
          immuneToScare: Boolean(slot?.immuneToScare || u.defId === "axolotl_matriarch"),
          protectedSlot: Boolean(slot?.protected),
          stressedBeforeEval: false,
          stressedAfter: false
        });
      }
    }
  }
  for (const pid of ["p1", "p2"]) {
    const opp = otherPlayer(pid);
    for (const u of state.players[pid].board) {
      if (u.stressed || u.location.zone !== "niche") continue;
      const nicheId = u.location.nicheId;
      const niche = NICHES[nicheId];
      const slot = niche.slots.find((s) => s.id === u.location.slotId);
      const slotLabel = slot?.label ?? "Open Slot";
      const wasAmbush = Boolean(u.faceDown);
      const wasDrifting = u.driftChosenNicheId === nicheId;
      let revealNote;
      let targetUid;
      let targetDefId;
      let targetOwner;
      let forageDelta;
      let stressedTarget;
      let hardyBlocked;
      let bonusDawnDraw;
      if (wasAmbush) {
        u.faceDown = false;
        addLog(state, `${cardDef(u.defId).name} (${state.players[pid].name}) sprung its Ambush in ${niche.name}!`);
      }
      if (wasAmbush && u.defId === "blind_cave_fish") {
        state.players[pid].pendingBonusDawnDraw += 1;
        bonusDawnDraw = 1;
        revealNote = "+1 Bonus Dawn Draw!";
        addLog(state, `Blind Cave Fish ambushed & granted +1 Bonus Dawn Draw!`);
      }
      if (wasAmbush && u.defId === "abyssal_anglerfish") {
        const oppPrey = state.players[opp].board.filter((x) => !x.stressed && x.location.zone === "niche" && x.location.nicheId === nicheId && cardDef(x.defId).kind === "Prey").sort((a, b) => (cardDef(b.defId).forage ?? 0) - (cardDef(a.defId).forage ?? 0));
        if (oppPrey[0]) {
          oppPrey[0].tempForage -= 2;
          targetUid = oppPrey[0].uid;
          targetDefId = oppPrey[0].defId;
          targetOwner = opp;
          forageDelta = -2;
          revealNote = `Ambushed ${cardDef(oppPrey[0].defId).name} (-2 Forage)`;
          addLog(state, `Abyssal Anglerfish ambushed ${cardDef(oppPrey[0].defId).name} (-2 Forage)!`);
        }
      }
      if (u.defId === "giant_squid" && (wasAmbush || wasDrifting)) {
        const oppPreds = state.players[opp].board.filter(
          (x) => !x.stressed && x.location.zone === "niche" && x.location.nicheId === nicheId && cardDef(x.defId).kind === "Predator" && (cardDef(x.defId).threat ?? 0) + x.tempThreat < 6
        );
        if (oppPreds[0]) {
          targetUid = oppPreds[0].uid;
          targetDefId = oppPreds[0].defId;
          targetOwner = opp;
          if (applyStress(state, oppPreds[0], "Giant Squid Dusk Ambush", false)) {
            stressedTarget = true;
            revealNote = `Ambushed & Stressed ${cardDef(oppPreds[0].defId).name}!`;
            const targetSummary = nicheUnitsMap[nicheId]?.[opp].find((s) => s.uid === oppPreds[0].uid);
            if (targetSummary) {
              targetSummary.stressedBeforeEval = true;
              targetSummary.stressedAfter = true;
              targetSummary.stressReason = "Giant Squid Ambush!";
              targetSummary.forage = 0;
              targetSummary.threat = 0;
            }
          } else {
            hardyBlocked = true;
            revealNote = `${cardDef(oppPreds[0].defId).name} shrugged off Giant Squid with Hardy!`;
          }
        }
      }
      if (wasAmbush) {
        reveals.push({
          owner: pid,
          defId: u.defId,
          kind: "ambush_flip",
          nicheId,
          nicheName: niche.name,
          slotLabel,
          note: revealNote
        });
        nichePreSteps[nicheId]?.push({
          type: "ambush_flip",
          owner: pid,
          uid: u.uid,
          defId: u.defId,
          name: cardDef(u.defId).name,
          slotLabel,
          targetUid,
          targetDefId,
          targetOwner,
          forageDelta,
          stressedTarget,
          hardyBlocked,
          bonusDawnDraw,
          note: revealNote
        });
      } else if (wasDrifting) {
        reveals.push({
          owner: pid,
          defId: u.defId,
          kind: "drift_drop",
          nicheId,
          nicheName: niche.name,
          slotLabel,
          note: revealNote
        });
        nichePreSteps[nicheId]?.push({
          type: "drift_drop",
          owner: pid,
          uid: u.uid,
          defId: u.defId,
          name: cardDef(u.defId).name,
          slotLabel,
          targetUid,
          targetDefId,
          targetOwner,
          stressedTarget,
          hardyBlocked,
          note: revealNote
        });
      }
    }
  }
  for (const w of state.activeWeather) {
    if (w.defId === "sandstorm") {
      for (const pid of ["p1", "p2"]) {
        for (const u of state.players[pid].board) {
          if (u.stressed || u.location.zone !== "niche") continue;
          const def = cardDef(u.defId);
          if (def.kind !== "Prey" || def.aspects.includes("A")) continue;
          const nicheId = u.location.nicheId;
          const slot = NICHES[nicheId].slots.find((s) => s.id === u.location.slotId);
          if (slot?.protected) continue;
          if ((def.forage ?? 0) + u.tempForage <= 3) {
            if (applyStress(state, u, "Sandstorm", false)) {
              const note = `Sandstorm Stressed ${def.name} (${state.players[pid].name}) in ${NICHES[nicheId].name}.`;
              weatherEvents.push(note);
              const targetSummary = nicheUnitsMap[nicheId]?.[pid].find((s) => s.uid === u.uid);
              if (targetSummary) {
                targetSummary.stressedBeforeEval = true;
                targetSummary.stressedAfter = true;
                targetSummary.stressReason = "Sandstorm!";
                targetSummary.forage = 0;
              }
              nichePreSteps[nicheId]?.push({
                type: "weather_hit",
                weatherDefId: w.defId,
                weatherName: w.name,
                weatherOwner: w.owner,
                targetUid: u.uid,
                targetDefId: u.defId,
                targetOwner: pid,
                stressed: true,
                note
              });
            } else {
              nichePreSteps[nicheId]?.push({
                type: "weather_hit",
                weatherDefId: w.defId,
                weatherName: w.name,
                weatherOwner: w.owner,
                targetUid: u.uid,
                targetDefId: u.defId,
                targetOwner: pid,
                stressed: false,
                hardyBlocked: true,
                note: `${def.name} shrugged off Sandstorm with Hardy!`
              });
            }
          }
        }
      }
    }
  }
  const turnOrder = [state.initiative, otherPlayer(state.initiative)];
  for (const nicheId of state.activeNiches) {
    const niche = NICHES[nicheId];
    const evalRes = evaluateNiche(state, nicheId, true);
    const combatSteps = [...nichePreSteps[nicheId] ?? []];
    const sideUnits = nicheUnitsMap[nicheId] ?? { p1: [], p2: [] };
    const activePreyBySide = { p1: [], p2: [] };
    const activePredsBySide = { p1: [], p2: [] };
    const immuneForageBySide = { p1: 0, p2: 0 };
    for (const pid of ["p1", "p2"]) {
      for (const u of state.players[pid].board) {
        if (u.stressed || u.location.zone !== "niche" || u.location.nicheId !== nicheId) continue;
        const def = cardDef(u.defId);
        if (def.kind !== "Prey" && def.kind !== "Predator") continue;
        const slot = niche.slots.find((s) => s.id === u.location.slotId);
        const weatherF = droughtActiveBy[pid] && def.kind === "Prey" && def.aspects.includes("A") ? 1 : 0;
        const f = def.kind === "Prey" ? Math.max(0, (def.forage ?? 0) + u.tempForage + (slot?.bonusForage ?? 0) + weatherF) : 0;
        const t = def.kind === "Predator" ? Math.max(0, ((def.threat ?? 0) + u.tempThreat + (slot?.bonusThreat ?? 0)) * (u.doubleThreatThisDusk ? 2 : 1)) : 0;
        const existing = sideUnits[pid].find((s) => s.uid === u.uid);
        if (existing) {
          existing.forage = f;
          existing.threat = t;
        }
        if (def.kind === "Prey") {
          activePreyBySide[pid].push(u);
          if (slot?.immuneToScare || u.defId === "axolotl_matriarch") {
            immuneForageBySide[pid] += f;
          }
        } else {
          activePredsBySide[pid].push(u);
        }
      }
    }
    const runningForage = { p1: 0, p2: 0 };
    const maxPrey = Math.max(activePreyBySide.p1.length, activePreyBySide.p2.length);
    for (let i = 0; i < maxPrey; i++) {
      for (const pid of turnOrder) {
        const u = activePreyBySide[pid][i];
        if (!u) continue;
        const def = cardDef(u.defId);
        const slot = niche.slots.find((s) => s.id === u.location.slotId);
        const baseForage = def.forage ?? 0;
        const slotBonus = slot?.bonusForage ?? 0;
        const weatherBonus = droughtActiveBy[pid] && def.aspects.includes("A") ? 1 : 0;
        const totalForageAdded = Math.max(0, baseForage + u.tempForage + slotBonus + weatherBonus);
        runningForage[pid] += totalForageAdded;
        combatSteps.push({
          type: "prey_forage",
          owner: pid,
          uid: u.uid,
          defId: u.defId,
          name: def.name,
          slotLabel: slot?.label ?? "Open",
          baseForage,
          tempForage: u.tempForage,
          slotBonus,
          weatherBonus,
          totalForageAdded,
          newSideForage: runningForage[pid],
          immuneToScare: Boolean(slot?.immuneToScare || u.defId === "axolotl_matriarch")
        });
      }
    }
    const runningThreat = { p1: 0, p2: 0 };
    const maxPreds = Math.max(activePredsBySide.p1.length, activePredsBySide.p2.length);
    for (let i = 0; i < maxPreds; i++) {
      for (const pid of turnOrder) {
        const u = activePredsBySide[pid][i];
        if (!u) continue;
        const def = cardDef(u.defId);
        const slot = niche.slots.find((s) => s.id === u.location.slotId);
        const baseThreat = def.threat ?? 0;
        const slotBonus = slot?.bonusThreat ?? 0;
        const rawT = baseThreat + u.tempThreat + slotBonus;
        const doubled = Boolean(u.doubleThreatThisDusk);
        const totalThreatAdded = Math.max(0, doubled ? rawT * 2 : rawT);
        runningThreat[pid] += totalThreatAdded;
        combatSteps.push({
          type: "predator_threat",
          owner: pid,
          uid: u.uid,
          defId: u.defId,
          name: def.name,
          slotLabel: slot?.label ?? "Open",
          baseThreat,
          tempThreat: u.tempThreat,
          slotBonus,
          doubled,
          totalThreatAdded,
          newSideThreat: runningThreat[pid]
        });
      }
    }
    if (evalRes.p1.threat > 0 || evalRes.p2.threat > 0) {
      combatSteps.push({
        type: "predator_clash",
        p1Threat: evalRes.p1.threat,
        p2Threat: evalRes.p2.threat,
        canceledThreat: Math.min(evalRes.p1.threat, evalRes.p2.threat),
        p1Unshielded: evalRes.p2.unshieldedThreat,
        p2Unshielded: evalRes.p1.unshieldedThreat
      });
    }
    const bountyNotes = [];
    const huntBioEarned = { p1: 0, p2: 0 };
    for (const attacker of turnOrder) {
      const defender = otherPlayer(attacker);
      const scareAmount = evalRes[defender].unshieldedThreat;
      if (scareAmount > 0 && evalRes[defender].forage > 0) {
        combatSteps.push({
          type: "scare_strike",
          attacker,
          defender,
          scareAmount,
          forageBefore: evalRes[defender].forage,
          forageAfter: evalRes[defender].effectiveForage,
          immuneForage: immuneForageBySide[defender],
          overwhelmed: evalRes[defender].overwhelmed
        });
      }
      const hasJellyShield = state.players[defender].board.some(
        (u) => !u.stressed && u.defId === "bioluminescent_jelly" && u.location.zone === "niche" && u.location.nicheId === nicheId
      );
      let overwhelmedCount = 0;
      if (evalRes[defender].overwhelmed) {
        for (const u of state.players[defender].board) {
          if (u.stressed || u.location.zone !== "niche" || u.location.nicheId !== nicheId) continue;
          const def = cardDef(u.defId);
          if (def.kind !== "Prey") continue;
          const slot = niche.slots.find((s) => s.id === u.location.slotId);
          if (slot?.protected || slot?.immuneToScare || u.defId === "axolotl_matriarch") continue;
          if (hasJellyShield && u.defId !== "bioluminescent_jelly") {
            combatSteps.push({
              type: "prey_hunted",
              owner: defender,
              hunter: attacker,
              uid: u.uid,
              defId: u.defId,
              name: def.name,
              stressed: false,
              jellyShielded: true,
              reason: "Shielded by Bioluminescent Jelly!"
            });
            continue;
          }
          overwhelmedCount += 1;
          if (applyStress(state, u, `Hunted in ${niche.name}`, false)) {
            const summary = sideUnits[defender].find((s) => s.uid === u.uid);
            if (summary) {
              summary.stressedAfter = true;
              summary.stressReason = "Hunted!";
            }
            combatSteps.push({
              type: "prey_hunted",
              owner: defender,
              hunter: attacker,
              uid: u.uid,
              defId: u.defId,
              name: def.name,
              stressed: true,
              reason: "Hunted!"
            });
          } else {
            combatSteps.push({
              type: "prey_hunted",
              owner: defender,
              hunter: attacker,
              uid: u.uid,
              defId: u.defId,
              name: def.name,
              stressed: false,
              hardyBlocked: true,
              reason: "Shrugged off Hunt (Hardy)!"
            });
          }
        }
      }
      if (overwhelmedCount > 0 && evalRes[attacker].threat > 0) {
        const hunter = state.players[attacker];
        const hasSidewinder = hunter.board.some(
          (x) => !x.stressed && x.defId === "sidewinder" && x.location.zone === "niche" && x.location.nicheId === nicheId
        );
        const sidewinderBonus = hasSidewinder ? 1 : 0;
        const arisEpoch3Bonus = hunter.biologistId === "aris" && hunter.epoch === 3 ? 1 : 0;
        const huntTotal = overwhelmedCount + sidewinderBonus + arisEpoch3Bonus;
        huntBioEarned[attacker] += huntTotal;
        awardBiomass(state, attacker, huntTotal, `Predator Hunt in ${niche.name}`, biomassGains);
        const parts = [`${overwhelmedCount} Prey Hunted`];
        if (sidewinderBonus > 0) parts.push("+1 Sidewinder");
        if (arisEpoch3Bonus > 0) parts.push("+1 Apex Trophy");
        const reason = parts.join(" \xB7 ");
        bountyNotes.push(`${hunter.name} Hunt Bounty: +${huntTotal} Bio!`);
        combatSteps.push({
          type: "hunt_bounty",
          owner: attacker,
          amount: huntTotal,
          overwhelmedCount,
          sidewinderBonus,
          arisEpoch3Bonus,
          sourceUids: activePredsBySide[attacker].map((p) => p.uid),
          reason
        });
      }
    }
    let outcomeText = `${niche.name} went unharvested.`;
    let utilityNote;
    const bonusPayouts = [];
    if (evalRes.winner) {
      const wPid = evalRes.winner;
      const lPid = otherPlayer(wPid);
      const winnerPlayer = state.players[wPid];
      outcomeText = `${winnerPlayer.name} harvested ${niche.name} (${evalRes[wPid].effectiveForage}F vs ${evalRes[lPid].effectiveForage}F)!`;
      awardBiomass(state, wPid, niche.biomassPool, `${niche.name} Harvest`, biomassGains);
      bountyNotes.unshift(`+${niche.biomassPool} Biomass`);
      const utilNote = grantNicheUtility(state, wPid, niche);
      if (utilNote) {
        utilityNote = utilNote;
        bountyNotes.push(utilNote);
      }
      const axolotlUnit = winnerPlayer.board.find(
        (u) => !u.stressed && u.defId === "axolotl_matriarch" && u.location.zone === "niche" && u.location.nicheId === nicheId
      );
      if (axolotlUnit) {
        awardBiomass(state, wPid, 1, "Axolotl Matriarch Multiplier", biomassGains);
        let refreshed = 0;
        for (const p of winnerPlayer.board) {
          if (!p.stressed && p.exerted && (p.isWasteland || cardDef(p.defId).kind === "Plant") && refreshed < 2) {
            p.exerted = false;
            refreshed += 1;
          }
        }
        const axLabel = `Axolotl: +1 Bio${refreshed > 0 ? ` & Refreshed ${refreshed} Plants` : ""}`;
        bountyNotes.push(axLabel);
        bonusPayouts.push({
          label: axLabel,
          amount: 1,
          sourceUid: axolotlUnit.uid,
          sourceDefId: axolotlUnit.defId
        });
      }
      const lampreyUnit = winnerPlayer.board.find(
        (u) => !u.stressed && u.defId === "sea_lamprey" && u.location.zone === "niche" && u.location.nicheId === nicheId
      );
      if (lampreyUnit) {
        siphonBiomass(state, wPid, 1, "Sea Lamprey Siphon", biomassGains);
        bountyNotes.push("Lamprey Siphon +1 Bio");
        bonusPayouts.push({
          label: "Lamprey Siphon +1 Bio",
          amount: 1,
          isSiphon: true,
          sourceUid: lampreyUnit.uid,
          sourceDefId: lampreyUnit.defId
        });
      }
      if (winnerPlayer.biologistId === "mara" && winnerPlayer.epoch === 3) {
        const sneakUnit = winnerPlayer.board.find(
          (u) => !u.stressed && u.location.zone === "niche" && u.location.nicheId === nicheId && (u.ambushedFromHand || u.driftChosenNicheId === nicheId)
        );
        if (sneakUnit) {
          siphonBiomass(state, wPid, 1, "Dr. Vance Twilight Siphon", biomassGains);
          bountyNotes.push("Twilight Siphon +1 Bio");
          bonusPayouts.push({
            label: "Twilight Siphon +1 Bio",
            amount: 1,
            isSiphon: true,
            sourceUid: sneakUnit.uid,
            sourceDefId: sneakUnit.defId
          });
        }
      }
    } else {
      addLog(state, `Dusk \u2014 ${niche.name} went unharvested.`);
    }
    if (evalRes.winner) {
      const loserPid = otherPlayer(evalRes.winner);
      for (const u of state.players[loserPid].board) {
        if (u.stressed || u.location.zone !== "niche" || u.location.nicheId !== nicheId) continue;
        const slot = niche.slots.find((s) => s.id === u.location.slotId);
        if (slot?.protected || !slot?.hazardLosersStress || u.defId === "dromedary_camel") continue;
        const def = cardDef(u.defId);
        if (applyStress(state, u, `Frozen Pass Hazard`, false)) {
          const summary = sideUnits[loserPid].find((s) => s.uid === u.uid);
          if (summary) {
            summary.stressedAfter = true;
            summary.stressReason = "Hazard";
          }
          combatSteps.push({
            type: "prey_hunted",
            owner: loserPid,
            hunter: evalRes.winner,
            uid: u.uid,
            defId: u.defId,
            name: def.name,
            stressed: true,
            isHazard: true,
            reason: "Frozen Pass Hazard"
          });
        }
      }
    }
    const tiebreakerUsed = evalRes.winner !== null && evalRes.p1.effectiveForage > 0 && evalRes.p1.effectiveForage === evalRes.p2.effectiveForage;
    combatSteps.push({
      type: "niche_verdict",
      winner: evalRes.winner,
      p1EffectiveForage: evalRes.p1.effectiveForage,
      p2EffectiveForage: evalRes.p2.effectiveForage,
      tiebreakerUsed,
      biomassAwarded: evalRes.winner ? niche.biomassPool : 0,
      utilityNote,
      bonusPayouts,
      outcomeText
    });
    nicheReports.push({
      nicheId,
      nicheName: niche.name,
      biomassPool: niche.biomassPool,
      bountyLabel: niche.bountyLabel,
      winner: evalRes.winner,
      outcomeText,
      bountySummary: bountyNotes.filter(Boolean).join(" \xB7 ") || void 0,
      p1: {
        forage: evalRes.p1.forage,
        threat: evalRes.p1.threat,
        unshieldedThreat: evalRes.p1.unshieldedThreat,
        effectiveForage: evalRes.p1.effectiveForage,
        overwhelmed: evalRes.p1.overwhelmed,
        huntBountyBio: huntBioEarned.p1,
        units: sideUnits.p1
      },
      p2: {
        forage: evalRes.p2.forage,
        threat: evalRes.p2.threat,
        unshieldedThreat: evalRes.p2.unshieldedThreat,
        effectiveForage: evalRes.p2.effectiveForage,
        overwhelmed: evalRes.p2.overwhelmed,
        huntBountyBio: huntBioEarned.p2,
        units: sideUnits.p2
      },
      combatSteps
    });
  }
  for (const pid of ["p1", "p2"]) {
    for (const u of state.players[pid].board) {
      if (u.stressed || u.isWasteland) continue;
      if (u.defId === "saguaro_sanctuary" || u.defId === "hydrothermal_vent") {
        const healthyFed = state.players[pid].board.filter(
          (dep) => dep.hostUids.includes(u.uid) && !dep.stressed
        ).length;
        if (healthyFed >= 2) {
          awardBiomass(state, pid, 1, `${cardDef(u.defId).name} Symbiosis Climax`, biomassGains);
        }
      }
    }
  }
  for (const pid of ["p1", "p2"]) {
    for (const u of state.players[pid].board) {
      u.location = { zone: "home" };
      u.faceDown = false;
      u.driftChosenNicheId = null;
      if (u.ambushedFromHand) {
        u.ambushedFromHand = false;
        const hosts = findValidHostUids(state, pid, u.defId, u.uid);
        if (hosts) {
          u.hostUids = hosts;
          addLog(state, `${cardDef(u.defId).name} returned Home and docked onto your food chain.`);
        } else {
          u.hostUids = [];
          addLog(state, `${cardDef(u.defId).name} returned Home without an open Food Socket (Dormant).`);
        }
      }
    }
  }
  const report = {
    generation: state.generation,
    reveals,
    weatherEvents,
    niches: nicheReports,
    biomassGains,
    census: {
      p1Biomass: state.players.p1.biomass,
      p2Biomass: state.players.p2.biomass,
      p1Delta: state.players.p1.biomass - startP1,
      p2Delta: state.players.p2.biomass - startP2,
      biomassGoal: state.biomassGoal,
      winner: null,
      winReason: null
    },
    dawnEvents: []
  };
  runCensusAndAdvanceDawn(state, report, startP1, startP2);
}
function grantNicheUtility(state, winner, niche) {
  const player = state.players[winner];
  switch (niche.bountyKey) {
    case "bonus_draw_1":
      player.pendingBonusDawnDraw += 1;
      return "+1 Bonus Dawn Draw";
    case "bonus_draw_2":
      player.pendingBonusDawnDraw += 2;
      return "+2 Bonus Dawn Draw";
    case "cleanse_1_refresh_1": {
      const st = player.board.find((u) => u.stressed);
      if (st) st.stressed = false;
      const exPlant = player.board.find((u) => !u.stressed && u.exerted && (u.isWasteland || cardDef(u.defId).kind === "Plant"));
      if (exPlant) exPlant.exerted = false;
      return st ? `Cleansed ${cardDef(st.defId).name}` : "Refreshed 1 Plant";
    }
    case "cleanse_2_refresh_1": {
      let cleansed = 0;
      for (const u of player.board) {
        if (u.stressed && cleansed < 2) {
          u.stressed = false;
          cleansed += 1;
        }
      }
      const exPlant = player.board.find((u) => !u.stressed && u.exerted && (u.isWasteland || cardDef(u.defId).kind === "Plant"));
      if (exPlant) exPlant.exerted = false;
      return `Cleansed ${cleansed} Organism(s)`;
    }
    case "biomass_only":
      return "";
  }
}
function runCensusAndAdvanceDawn(state, report, startP1, startP2) {
  const b1 = state.players.p1.biomass;
  const b2 = state.players.p2.biomass;
  report.census.p1Biomass = b1;
  report.census.p2Biomass = b2;
  report.census.p1Delta = b1 - startP1;
  report.census.p2Delta = b2 - startP2;
  addLog(state, `Census (Gen ${state.generation}): ${state.players.p1.name} ${b1} vs. ${state.players.p2.name} ${b2} Biomass (Goal: ${state.biomassGoal}).`);
  const p1Wins = b1 >= state.biomassGoal;
  const p2Wins = b2 >= state.biomassGoal;
  if (p1Wins || p2Wins) {
    if (p1Wins && (!p2Wins || b1 > b2)) {
      state.winner = "p1";
      state.winReason = `${state.players.p1.name} accumulated ${b1} Biomass at Census!`;
      state.phase = "game_over";
      report.census.winner = "p1";
      report.census.winReason = state.winReason;
      state.lastDuskReport = report;
      addLog(state, `\u{1F3C6} ${state.winReason}`);
      return;
    }
    if (p2Wins && (!p1Wins || b2 > b1)) {
      state.winner = "p2";
      state.winReason = `${state.players.p2.name} accumulated ${b2} Biomass at Census!`;
      state.phase = "game_over";
      report.census.winner = "p2";
      report.census.winReason = state.winReason;
      state.lastDuskReport = report;
      addLog(state, `\u{1F3C6} ${state.winReason}`);
      return;
    }
    report.census.tiedSuddenDeath = true;
    addLog(state, `Tied at ${b1} Biomass \u2014 Sudden Death Generation begins!`);
  }
  for (const pid of ["p1", "p2"]) {
    const p = state.players[pid];
    p.bonusMana = emptyBonusMana();
    p.passed = false;
    p.plantsPlayedThisGen = 0;
    p.maxPlantsThisGen = 1;
    p.epochAbilityUsedThisGen = false;
    p.firstPredatorContestedThisGen = false;
    for (const u of p.board) {
      u.tempForage = 0;
      u.tempThreat = 0;
      u.doubleThreatThisDusk = false;
      u.hardyUsedThisGen = false;
    }
  }
  state.activeWeather = [];
  if (state.firstPassedThisGen) {
    state.initiative = state.firstPassedThisGen;
  }
  state.firstPassedThisGen = null;
  state.generation += 1;
  const dawnEvents = runAutomaticDawn(state);
  report.dawnEvents = dawnEvents;
  state.lastDuskReport = report;
  dealNichesForGeneration(state);
  state.phase = "daylight";
  state.activePlayer = state.initiative;
  const nicheNames = state.activeNiches.map((id) => NICHES[id].name).join(" & ");
  addLog(state, `Generation ${state.generation} Daylight begins! ${nicheNames ? `Active Niches: ${nicheNames}.` : ""}`);
}
function runAutomaticDawn(state) {
  const events = [];
  for (const pid of ["p1", "p2"]) {
    const p = state.players[pid];
    for (const u of p.board) {
      if (!u.isWasteland && cardDef(u.defId).kind === "Plant" && u.stressed) {
        u.stressed = false;
        events.push({
          owner: pid,
          defId: u.defId,
          kind: "regrew",
          text: `${cardDef(u.defId).name} (${p.name}) regrew at Dawn`
        });
      }
    }
    const preyUnits = p.board.filter((u) => !u.isWasteland && cardDef(u.defId).kind === "Prey");
    const predUnits = p.board.filter((u) => !u.isWasteland && cardDef(u.defId).kind === "Predator");
    for (const u of [...preyUnits, ...predUnits]) {
      const hadBrokenLink = isOrganismDormant(state, u);
      if (hadBrokenLink) {
        const spareHosts = findValidHostUids(state, pid, u.defId, u.uid);
        if (spareHosts) {
          u.hostUids = spareHosts;
          u.stressed = false;
          events.push({
            owner: pid,
            defId: u.defId,
            kind: "relinked",
            text: `${cardDef(u.defId).name} (${p.name}) migrated onto an open Food Socket!`
          });
        } else {
          events.push({
            owner: pid,
            defId: u.defId,
            kind: "dormant",
            text: `${cardDef(u.defId).name} (${p.name}) remains Dormant (needs Food Socket)`
          });
        }
      } else if (u.stressed) {
        u.stressed = false;
        events.push({
          owner: pid,
          defId: u.defId,
          kind: "regrew",
          text: `${cardDef(u.defId).name} (${p.name}) fed and recovered`
        });
      }
    }
    for (const u of p.board) {
      if (!u.stressed) u.exerted = false;
    }
    if (state.generation >= 3 && p.epoch < 2) {
      p.epoch = 2;
      if (p.pack2.length > 0) {
        shuffleInPlace(p.pack2, state);
        const guaranteed = p.pack2.pop();
        if (p.hand.length < MAX_HAND_LIMIT) p.hand.push(guaranteed);
        else p.drawPile.push(guaranteed);
        p.drawPile.push(...p.pack2);
        p.pack2 = [];
        shuffleInPlace(p.drawPile, state);
      }
      const bioAb = BIOLOGISTS[p.biologistId].epochAbilities[1].name;
      const msg = `${p.name} evolved to Epoch II! (Refill \u2192 6 \xB7 Active: ${bioAb})`;
      addLog(state, msg);
      events.push({ owner: pid, kind: "evolved", text: msg });
    } else if (state.generation >= 6 && p.epoch < 3) {
      p.epoch = 3;
      if (p.pack3.length > 0) {
        shuffleInPlace(p.pack3, state);
        const guaranteed = p.pack3.pop();
        if (p.hand.length < MAX_HAND_LIMIT) p.hand.push(guaranteed);
        else p.drawPile.push(guaranteed);
        p.drawPile.push(...p.pack3);
        p.pack3 = [];
        shuffleInPlace(p.drawPile, state);
      }
      const bioAb = BIOLOGISTS[p.biologistId].epochAbilities[2].name;
      const msg = `${p.name} evolved to Epoch III! (Refill \u2192 7 \xB7 Active: ${bioAb})`;
      addLog(state, msg);
      events.push({ owner: pid, kind: "evolved", text: msg });
    }
    const refillTarget = getHandRefillTarget(p.epoch);
    const neededForRefill = Math.max(0, refillTarget - p.hand.length);
    const totalToDraw = neededForRefill + p.pendingBonusDawnDraw;
    p.pendingBonusDawnDraw = 0;
    if (totalToDraw > 0) {
      drawCards(state, p, totalToDraw);
    }
  }
  return events;
}
function dealNichesForGeneration(state) {
  if (state.generation === 1) {
    state.activeNiches = [];
    return;
  }
  const pickTwo = (arr, fallback) => {
    const pool = arr.length >= 2 ? arr : [...arr, ...fallback];
    return pool.slice(0, 2);
  };
  if (state.generation === 2) {
    state.activeNiches = pickTwo(state.nicheDecks.epoch1, ["sunlit_clearing", "tidal_pool"]);
  } else if (state.generation <= 5) {
    state.activeNiches = pickTwo(state.nicheDecks.epoch2, ["blooming_oasis", "frozen_pass"]);
  } else {
    state.activeNiches = pickTwo(state.nicheDecks.epoch3, ["great_stampede", "sunken_reef"]);
  }
}
function makeBoardUnit(state, owner, defId, hostUids = []) {
  return {
    uid: makeUid(defId, state),
    defId,
    owner,
    hostUids,
    stressed: false,
    exerted: false,
    hardyUsedThisGen: false,
    tempForage: 0,
    tempThreat: 0,
    location: { zone: "home" }
  };
}
function applyAction(prevState, action) {
  const state = cloneState(prevState);
  if (state.phase === "game_over") return state;
  switch (action.type) {
    case "PLAY_PLANT": {
      const check = canPlayCard(state, action.player, action.handIndex);
      if (!check.ok) throw new Error(check.reason);
      const p = state.players[action.player];
      const [defId] = p.hand.splice(action.handIndex, 1);
      const def = cardDef(defId);
      const unit = makeBoardUnit(state, action.player, defId, []);
      p.board.push(unit);
      p.plantsPlayedThisGen += 1;
      addLog(state, `${p.name} cultivated ${def.name}.`);
      recordActionEvent(state, {
        player: action.player,
        kind: "play_plant",
        defId,
        verb: def.tier === 3 ? "CULTIVATED MEGAFLORA" : "CULTIVATED FLORA",
        title: def.name,
        subtitle: `+${def.manaOutput ?? 1} Mana \xB7 Opens ${def.supportCapacity ?? 1} Socket(s)`,
        affectedUids: [unit.uid]
      });
      advanceTurn(state);
      return state;
    }
    case "PLAY_WASTELAND": {
      if (state.phase !== "daylight" || state.activePlayer !== action.player) throw new Error("Not your turn");
      const p = state.players[action.player];
      if (p.plantsPlayedThisGen >= p.maxPlantsThisGen) throw new Error("Already cultivated Flora this Generation");
      if (action.handIndex < 0 || action.handIndex >= p.hand.length) throw new Error("Invalid hand card");
      p.hand.splice(action.handIndex, 1);
      const unit = makeBoardUnit(state, action.player, "barren_soil", []);
      unit.isWasteland = true;
      p.board.push(unit);
      p.plantsPlayedThisGen += 1;
      addLog(state, `${p.name} pitched a card face-down as a Wasteland (+1 Colorless Mana, 0 Food Sockets).`);
      recordActionEvent(state, {
        player: action.player,
        kind: "play_wasteland",
        isFaceDownWasteland: true,
        verb: "PLAYED WASTELAND",
        title: "Face-Down Wasteland",
        subtitle: "+1 Colorless Mana \xB7 0 Aspect Fixing \xB7 0 Food Sockets",
        affectedUids: [unit.uid]
      });
      advanceTurn(state);
      return state;
    }
    case "PLAY_CREATURE": {
      const check = canPlayCard(state, action.player, action.handIndex);
      if (!check.ok) throw new Error(check.reason);
      const p = state.players[action.player];
      const defId = p.hand[action.handIndex];
      const def = cardDef(defId);
      let chosenHosts = null;
      if (action.hostUids && action.hostUids.length > 0) {
        if (!validateExplicitHostUids(state, action.player, defId, action.hostUids)) {
          throw new Error("Selected host cannot feed this creature");
        }
        chosenHosts = [...action.hostUids];
      } else {
        chosenHosts = findValidHostUids(state, action.player, defId);
      }
      if (!chosenHosts) throw new Error(`No open Food Socket (${def.reqLabel})`);
      const payment = findManaPayment(p, def.manaCost, def.aspectPips, def.anyOfPip);
      if (!payment) throw new Error("Insufficient mana");
      spendManaPayment(p, payment);
      p.hand.splice(action.handIndex, 1);
      const unit = makeBoardUnit(state, action.player, defId, chosenHosts);
      p.board.push(unit);
      const hostNames = chosenHosts.map((id) => cardDef(findBoardUnit(state, id).defId).name).join(" + ");
      addLog(state, `${p.name} docked ${def.name} onto ${hostNames}!`);
      recordActionEvent(state, {
        player: action.player,
        kind: "play_creature",
        defId,
        verb: def.kind === "Predator" ? "DOCKED PREDATOR" : "DOCKED PREY",
        title: def.name,
        subtitle: `Linked to ${hostNames} \xB7 ${def.kind === "Prey" ? `Forage ${def.forage ?? 0}` : `Threat ${def.threat ?? 0}`}`,
        affectedUids: [unit.uid, ...chosenHosts]
      });
      advanceTurn(state);
      return state;
    }
    case "AMBUSH_FROM_HAND": {
      const check = canAmbushFromHand(state, action.player, action.handIndex);
      if (!check.ok) throw new Error(check.reason);
      const p = state.players[action.player];
      const defId = p.hand[action.handIndex];
      const def = cardDef(defId);
      const niche = NICHES[action.nicheId];
      if (!niche || !state.activeNiches.includes(niche.id)) throw new Error("Invalid Niche");
      const slot = niche.slots.find((s) => s.id === action.slotId);
      if (!slot) throw new Error("Invalid Slot");
      const slotCheck = canAmbushIntoSlot(state, defId, niche, slot);
      if (!slotCheck.ok) throw new Error(slotCheck.reason);
      const payment = findManaPayment(p, def.manaCost, def.aspectPips, def.anyOfPip);
      if (!payment) throw new Error("Insufficient mana");
      spendManaPayment(p, payment);
      p.hand.splice(action.handIndex, 1);
      const unit = makeBoardUnit(state, action.player, defId, []);
      unit.ambushedFromHand = true;
      unit.faceDown = true;
      unit.location = { zone: "niche", nicheId: niche.id, slotId: slot.id };
      p.board.push(unit);
      addLog(state, `${p.name} played an Ambush face-down from hand into ${niche.name} (${slot.label})!`);
      recordActionEvent(state, {
        player: action.player,
        kind: "ambush",
        isHiddenAmbush: true,
        verb: "AMBUSH FROM HAND",
        title: "Hidden Ambush",
        subtitle: `Played face-down into ${niche.name} \xB7 ${slot.label}`,
        nicheId: niche.id,
        slotId: slot.id,
        affectedUids: [unit.uid]
      });
      advanceTurn(state);
      return state;
    }
    case "MIGRATE_CREATURE": {
      if (state.phase !== "daylight" || state.activePlayer !== action.player) throw new Error("Not your turn");
      const p = state.players[action.player];
      const creature = p.board.find((u) => u.uid === action.creatureUid);
      if (!creature || creature.stressed || creature.location.zone !== "home") {
        throw new Error("Creature cannot Migrate right now");
      }
      let newHosts = null;
      if (action.hostUids && action.hostUids.length > 0) {
        if (!validateExplicitHostUids(state, action.player, creature.defId, action.hostUids, creature.uid)) {
          throw new Error("Selected host cannot feed this creature");
        }
        newHosts = [...action.hostUids];
      } else {
        newHosts = findValidHostUids(state, action.player, creature.defId, creature.uid);
      }
      if (!newHosts) throw new Error("No open Healthy Food Socket to Migrate to");
      creature.hostUids = newHosts;
      const hostNames = newHosts.map((id) => cardDef(findBoardUnit(state, id).defId).name).join(" + ");
      addLog(state, `${p.name} migrated ${cardDef(creature.defId).name} onto ${hostNames}!`);
      recordActionEvent(state, {
        player: action.player,
        kind: "migrate",
        defId: creature.defId,
        verb: "MIGRATED LINK",
        title: cardDef(creature.defId).name,
        subtitle: `Re-tethered onto ${hostNames}`,
        affectedUids: [creature.uid, ...newHosts]
      });
      advanceTurn(state);
      return state;
    }
    case "CAST_FORCE": {
      const check = canPlayCard(state, action.player, action.handIndex, action.altExertUid);
      if (!check.ok) throw new Error(check.reason);
      const p = state.players[action.player];
      const opp = state.players[otherPlayer(action.player)];
      const [defId] = p.hand.splice(action.handIndex, 1);
      const def = cardDef(defId);
      let discount = 0;
      let exertedAlly;
      if (def.altExertCost) {
        if (def.altExertCost.mandatory || action.altExertUid) {
          exertedAlly = action.altExertUid ? p.board.find((u) => u.uid === action.altExertUid && isOrganismActive(state, u) && !u.exerted) : p.board.find(
            (u) => !u.isWasteland && isOrganismActive(state, u) && !u.exerted && cardDef(u.defId).kind === def.altExertCost.creatureKind && cardDef(u.defId).aspects.some((a) => def.altExertCost.aspects.includes(a))
          );
          if (exertedAlly) {
            exertedAlly.exerted = true;
            discount = def.altExertCost.discount;
          }
        }
      }
      const payment = findManaPayment(p, Math.max(0, def.manaCost - discount), def.aspectPips, def.anyOfPip);
      if (!payment) throw new Error("Insufficient mana");
      spendManaPayment(p, payment);
      const affectedUids = [];
      const stressedUids = [];
      let subtitle = def.rulesText;
      let biomassDelta;
      switch (def.id) {
        case "flash_heat": {
          const targetPlant = p.board.find((u) => u.uid === action.targetUid && !u.isWasteland && cardDef(u.defId).kind === "Plant" && !u.stressed) ?? p.board.find((u) => !u.isWasteland && cardDef(u.defId).kind === "Plant" && !u.stressed);
          if (targetPlant) {
            affectedUids.push(targetPlant.uid);
            if (applyStress(state, targetPlant, "Flash Heat", true)) stressedUids.push(targetPlant.uid);
          }
          p.bonusMana.A += 2;
          drawCards(state, p, 1);
          subtitle = "+2 Arid Mana & drew 1 card";
          addLog(state, `${p.name} cast Flash Heat (+2 Arid Mana, drew 1 card)!`);
          break;
        }
        case "scorching_drought": {
          const oppPlant = opp.board.find((u) => u.uid === action.targetUid && !u.isWasteland && cardDef(u.defId).kind === "Plant" && !u.stressed) ?? opp.board.find((u) => !u.isWasteland && cardDef(u.defId).kind === "Plant" && !u.stressed);
          if (oppPlant) {
            affectedUids.push(oppPlant.uid);
            if (applyStress(state, oppPlant, "Scorching Drought", true)) stressedUids.push(oppPlant.uid);
          }
          state.activeWeather.push({ defId: def.id, owner: action.player, name: def.name });
          subtitle = oppPlant ? `Stressed ${cardDef(oppPlant.defId).name} & snapped its links!` : "Weather active (+1F Arid Prey)";
          addLog(state, `${p.name} unleashed Scorching Drought!`);
          break;
        }
        case "sandstorm": {
          state.activeWeather.push({ defId: def.id, owner: action.player, name: def.name });
          subtitle = "Weather: weak non-Arid Exposed Prey Stress at Dusk";
          addLog(state, `${p.name} summoned Sandstorm!`);
          break;
        }
        case "sunbaked_frenzy": {
          if (exertedAlly) {
            exertedAlly.doubleThreatThisDusk = true;
            affectedUids.push(exertedAlly.uid);
          }
          awardBiomass(state, action.player, 1, "Sunbaked Frenzy");
          biomassDelta = { player: action.player, amount: 1, reason: "Sunbaked Frenzy" };
          subtitle = "2\xD7 Predator Threat this Dusk & +1 direct Biomass!";
          break;
        }
        case "sonar_pulse": {
          const got = drawCards(state, p, 2);
          const ambusher = opp.board.find((u) => u.faceDown);
          if (ambusher) {
            p.duskPeekNote = `Sonar detected: ${cardDef(ambusher.defId).name} hidden in Ambush!`;
          }
          subtitle = `Drew ${got} card(s)${ambusher ? " & revealed hidden Ambush!" : ""}`;
          addLog(state, `${p.name} cast Sonar Pulse (drew ${got} card(s)).`);
          break;
        }
        case "riptide_shift": {
          const target = [...p.board, ...opp.board].find((u) => u.uid === action.targetUid && u.location.zone === "niche") ?? opp.board.find((u) => u.location.zone === "niche");
          if (target && target.location.zone === "niche") {
            affectedUids.push(target.uid);
            const niche = NICHES[target.location.nicheId];
            if (target.owner === action.player) {
              target.location = { zone: "home" };
              target.faceDown = false;
              subtitle = `Retreated ${cardDef(target.defId).name} safely Home`;
              addLog(state, `${p.name} retreated ${cardDef(target.defId).name} safely Home!`);
            } else {
              const openSlot = niche.slots.find((s) => s.max > 1) ?? niche.slots[niche.slots.length - 1];
              target.location = { zone: "niche", nicheId: niche.id, slotId: openSlot.id };
              subtitle = `Displaced rival out of Named Slot into ${openSlot.label}`;
              addLog(state, `${p.name} cast Riptide Shift \u2014 displaced rival into ${openSlot.label}!`);
            }
          }
          break;
        }
        case "crushing_depth": {
          const target = opp.board.find((u) => u.uid === action.targetUid && !u.isWasteland && !u.stressed && u.location.zone === "home") ?? opp.board.find((u) => !u.isWasteland && !u.stressed && u.location.zone === "home");
          if (target) {
            affectedUids.push(target.uid);
            const hit = applyStress(state, target, "Crushing Depth", true);
            if (hit) stressedUids.push(target.uid);
            siphonBiomass(state, action.player, 1, "Crushing Depth Siphon");
            biomassDelta = { player: action.player, amount: 1, reason: "Crushing Depth Siphon" };
            subtitle = hit ? `Stressed ${cardDef(target.defId).name} & siphoned +1 Biomass!` : `Resisted Stress \xB7 Siphoned +1 Biomass!`;
          }
          break;
        }
        case "abyssal_surge": {
          let refreshed = 0;
          for (const pl of p.board) {
            if (!pl.stressed && pl.exerted && (pl.isWasteland || cardDef(pl.defId).kind === "Plant") && refreshed < 3) {
              pl.exerted = false;
              refreshed += 1;
              affectedUids.push(pl.uid);
            }
          }
          for (const u of p.board) {
            if (!u.stressed && (u.location.zone === "drift" || u.faceDown)) {
              const ud = cardDef(u.defId);
              if (ud.kind === "Prey") u.tempForage += 2;
              if (ud.kind === "Predator") u.tempThreat += 2;
              affectedUids.push(u.uid);
            }
          }
          subtitle = `Refreshed ${refreshed} Plants & boosted Drift/Ambush +2!`;
          addLog(state, `${p.name} cast Abyssal Surge!`);
          break;
        }
      }
      p.discardPile.push(defId);
      recordActionEvent(state, {
        player: action.player,
        kind: "cast_force",
        defId,
        verb: def.kind === "Weather" ? "UNLEASHED WEATHER" : "CAST FORCE",
        title: def.name,
        subtitle,
        affectedUids,
        stressedUids,
        biomassDelta
      });
      advanceTurn(state);
      return state;
    }
    case "ACTIVATE_ABILITY": {
      if (state.phase !== "daylight" || state.activePlayer !== action.player) throw new Error("Not your turn");
      const p = state.players[action.player];
      const opp = state.players[otherPlayer(action.player)];
      const src = p.board.find((u) => u.uid === action.sourceUid);
      if (!src || !isOrganismActive(state, src) || src.exerted) throw new Error("Creature cannot activate ability");
      const def = cardDef(src.defId);
      if (!def.canExertAbility) throw new Error("No exert ability");
      src.exerted = true;
      const affectedUids = [src.uid];
      const stressedUids = [];
      let subtitle = def.exertAbilityLabel || "Activated ability";
      let biomassDelta;
      if (src.defId === "diamondback_matriarch") {
        const target = opp.board.find((u) => u.uid === action.targetUid && !u.stressed && u.location.zone !== "home") ?? opp.board.find((u) => !u.stressed && u.location.zone !== "home");
        if (target) {
          affectedUids.push(target.uid);
          const hit = applyStress(state, target, "Diamondback Venom Strike", true);
          if (hit) stressedUids.push(target.uid);
          awardBiomass(state, action.player, 1, "Venom Strike Burn");
          biomassDelta = { player: action.player, amount: 1, reason: "Venom Strike" };
          subtitle = hit ? `Stressed ${cardDef(target.defId).name} & gained +1 Biomass!` : `Hardy blocked Stress \xB7 +1 Biomass!`;
        } else {
          addLog(state, `${p.name} exerted Diamondback Matriarch (no Exposed target).`);
        }
      }
      recordActionEvent(state, {
        player: action.player,
        kind: "ability",
        defId: src.defId,
        verb: "CREATURE ABILITY",
        title: def.name,
        subtitle,
        affectedUids,
        stressedUids,
        biomassDelta
      });
      advanceTurn(state);
      return state;
    }
    case "BIOLOGIST_ACTION": {
      if (state.phase !== "daylight" || state.activePlayer !== action.player) throw new Error("Not your turn");
      const p = state.players[action.player];
      if (p.epochAbilityUsedThisGen) throw new Error("Already used Epoch Biologist ability this Gen");
      if (p.biologistId === "aris" && p.epoch === 1) {
        const targetPlant = p.board.find((u) => u.uid === action.targetUid && !u.isWasteland && cardDef(u.defId).kind === "Plant" && !u.stressed) ?? p.board.find((u) => !u.isWasteland && cardDef(u.defId).kind === "Plant" && !u.stressed);
        if (!targetPlant) throw new Error("No Healthy Plant to Stress");
        p.epochAbilityUsedThisGen = true;
        const hit = applyStress(state, targetPlant, "Dr. Solis Burn-Botany", true);
        p.bonusMana.A += 1;
        addLog(state, `Dr. Aris Solis burned ${cardDef(targetPlant.defId).name} for +1 Arid Mana!`);
        recordActionEvent(state, {
          player: action.player,
          kind: "biologist",
          verb: "EPOCH I ABILITY",
          title: "Burn-Botany",
          subtitle: `Stressed ${cardDef(targetPlant.defId).name} for +1 Arid Mana`,
          affectedUids: [targetPlant.uid],
          stressedUids: hit ? [targetPlant.uid] : []
        });
        advanceTurn(state);
        return state;
      }
      if (p.biologistId === "mara" && p.epoch === 1) {
        if (p.hand.length === 0) throw new Error("No card in hand to cycle");
        const idx = action.discardHandIndex ?? 0;
        const [pitched] = p.hand.splice(Math.min(idx, p.hand.length - 1), 1);
        p.discardPile.push(pitched);
        drawCards(state, p, 1);
        const nextPreview = state.nicheDecks.epoch1[0] ?? state.nicheDecks.epoch2[0];
        if (nextPreview) {
          p.duskPeekNote = `Scouted: ${NICHES[nextPreview].name} (${NICHES[nextPreview].bountyLabel})`;
        }
        p.epochAbilityUsedThisGen = true;
        addLog(state, `Dr. Mara Vance cycled a card & scouted upcoming Niches!`);
        recordActionEvent(state, {
          player: action.player,
          kind: "biologist",
          verb: "EPOCH I ABILITY",
          title: "Abyssal Recon",
          subtitle: "Cycled 1 card & scouted upcoming Niche"
        });
        advanceTurn(state);
        return state;
      }
      if (p.biologistId === "mara" && p.epoch === 2) {
        const target = p.board.find((u) => u.uid === action.targetUid && !u.stressed && (u.location.zone === "drift" || u.faceDown));
        if (!target) throw new Error("Select a Drifting or Ambushing Creature");
        const wasHidden = Boolean(target.faceDown);
        p.epochAbilityUsedThisGen = true;
        let subtitle = "Repositioned organism";
        if (!action.moveToNicheId) {
          target.location = { zone: "home" };
          target.faceDown = false;
          subtitle = `Recalled ${cardDef(target.defId).name} safely Home`;
          addLog(state, `Dr. Mara Vance recalled ${cardDef(target.defId).name} Home.`);
        } else if (action.moveToNicheId === "drift") {
          target.location = { zone: "drift" };
          target.faceDown = false;
          subtitle = `Shifted ${cardDef(target.defId).name} into Currents (Drift)`;
          addLog(state, `Dr. Mara Vance shifted ${cardDef(target.defId).name} into Currents.`);
        }
        recordActionEvent(state, {
          player: action.player,
          kind: "biologist",
          isHiddenAmbush: wasHidden && Boolean(target.faceDown),
          verb: "EPOCH II ABILITY",
          title: "Current Shift",
          subtitle,
          affectedUids: [target.uid]
        });
        advanceTurn(state);
        return state;
      }
      throw new Error("No active Biologist button ability in this Epoch");
    }
    case "CONTEST_NICHE": {
      if (state.phase !== "daylight" || state.activePlayer !== action.player) throw new Error("Not your turn");
      if (state.activeNiches.length === 0) throw new Error("No active Niches this Generation");
      const p = state.players[action.player];
      const opp = state.players[otherPlayer(action.player)];
      const creature = p.board.find((u) => u.uid === action.creatureUid);
      if (!creature || !isOrganismActive(state, creature) || creature.location.zone !== "home") {
        throw new Error("Creature cannot contest (Stressed or Dormant)");
      }
      const def = cardDef(creature.defId);
      if (action.useDrift && def.keywords.includes("Drift")) {
        creature.location = { zone: "drift" };
        creature.faceDown = false;
        addLog(state, `${p.name} sent ${def.name} into Currents (Drift \u2014 picks Niche at Dusk)!`);
        recordActionEvent(state, {
          player: action.player,
          kind: "drift",
          defId: creature.defId,
          verb: "SENT TO CURRENTS",
          title: def.name,
          subtitle: "Drifting \u2014 hides destination until Dusk",
          affectedUids: [creature.uid]
        });
        advanceTurn(state);
        return state;
      }
      const niche = NICHES[action.nicheId];
      if (!niche || !state.activeNiches.includes(niche.id)) throw new Error("Invalid Niche");
      const slot = niche.slots.find((s) => s.id === action.slotId);
      if (!slot) throw new Error("Invalid Slot");
      const check = canCommitToSlot(state, action.player, creature, niche, slot);
      if (!check.ok) throw new Error(check.reason);
      const affectedUids = [creature.uid];
      const stressedUids = [];
      const slotWasEmpty = getSlotOccupants(state, niche.id, slot.id).length === 0;
      creature.location = { zone: "niche", nicheId: niche.id, slotId: slot.id };
      creature.faceDown = false;
      let extraNote = "";
      let biomassDelta;
      if (p.biologistId === "aris" && p.epoch === 2 && def.kind === "Predator" && !p.firstPredatorContestedThisGen) {
        p.firstPredatorContestedThisGen = true;
        creature.tempThreat += 1;
        extraNote += " \xB7 +1T (Epoch II)";
      }
      if (creature.defId === "desert_ostrich" && slot.max === 1 && slotWasEmpty) {
        creature.tempForage += 1;
        awardBiomass(state, action.player, 1, "Desert Ostrich Fierce Sprint");
        biomassDelta = { player: action.player, amount: 1, reason: "Fierce Sprint" };
        extraNote += " \xB7 Fierce +1F & +1 Bio!";
      }
      if (creature.defId === "emperor_scorpion") {
        const weakPrey = opp.board.filter(
          (u) => !u.stressed && !u.faceDown && u.location.zone === "niche" && u.location.nicheId === niche.id && cardDef(u.defId).kind === "Prey" && (cardDef(u.defId).forage ?? 0) + u.tempForage <= 2
        ).sort((a, b) => (cardDef(a.defId).forage ?? 0) - (cardDef(b.defId).forage ?? 0))[0];
        if (weakPrey) {
          const wSlot = niche.slots.find((s) => s.id === weakPrey.location.slotId);
          if (!wSlot?.protected && applyStress(state, weakPrey, "Emperor Scorpion Sting", true)) {
            stressedUids.push(weakPrey.uid);
            affectedUids.push(weakPrey.uid);
            extraNote += ` \xB7 Stung ${cardDef(weakPrey.defId).name}!`;
          }
        }
      }
      addLog(state, `${p.name} committed ${def.name} to ${niche.name} (${slot.label}).`);
      recordActionEvent(state, {
        player: action.player,
        kind: "contest_niche",
        defId: creature.defId,
        verb: "CONTESTED NICHE",
        title: def.name,
        subtitle: `${niche.name} \xB7 ${slot.label}${extraNote}`,
        nicheId: niche.id,
        slotId: slot.id,
        affectedUids,
        stressedUids,
        biomassDelta
      });
      advanceTurn(state);
      return state;
    }
    case "HARD_PASS": {
      if (state.phase !== "daylight" || state.activePlayer !== action.player) throw new Error("Not your turn");
      const p = state.players[action.player];
      p.passed = true;
      const claimedInit = !state.firstPassedThisGen;
      if (claimedInit) {
        state.firstPassedThisGen = action.player;
        addLog(state, `${p.name} passed first (claims Initiative & Niche tiebreaker!).`);
      } else {
        addLog(state, `${p.name} passed.`);
      }
      recordActionEvent(state, {
        player: action.player,
        kind: "hard_pass",
        verb: "HARD PASS",
        title: claimedInit ? "Claimed Initiative" : "Passed Daylight",
        subtitle: claimedInit ? "Acts first next Gen & wins ties" : "Resolving Dusk!"
      });
      advanceTurn(state);
      return state;
    }
    case "ASSIGN_DRIFT": {
      if (state.phase !== "dusk_drift") throw new Error("Not in Dusk Drift phase");
      const drifters = getDriftingUnits(state, action.player);
      const affectedUids = [];
      for (const u of drifters) {
        const pick = action.assignments[u.uid];
        const fallbackNicheId = state.activeNiches[0];
        const targetNicheId = pick && state.activeNiches.includes(pick.nicheId) ? pick.nicheId : fallbackNicheId;
        const niche = NICHES[targetNicheId];
        let targetSlot = niche.slots.find((s) => s.id === pick?.slotId);
        if (!targetSlot || targetSlot.role !== "Any" && targetSlot.role !== cardDef(u.defId).kind || getSlotOccupants(state, niche.id, targetSlot.id).length >= targetSlot.max) {
          targetSlot = niche.slots.find((s) => s.max > 1) ?? niche.slots[niche.slots.length - 1];
        }
        u.location = { zone: "niche", nicheId: niche.id, slotId: targetSlot.id };
        u.driftChosenNicheId = niche.id;
        affectedUids.push(u.uid);
        addLog(state, `${cardDef(u.defId).name} dropped from Currents into ${niche.name} (${targetSlot.label})!`);
      }
      recordActionEvent(state, {
        player: action.player,
        kind: "assign_drift",
        verb: "DUSK DRIFT DROP",
        title: `${drifters.length} Drifter(s) Landed`,
        subtitle: "Entering Dusk Showdown",
        affectedUids
      });
      const opp = otherPlayer(action.player);
      if (getDriftingUnits(state, opp).length > 0) {
        state.activePlayer = opp;
      } else {
        resolveDuskAndCensus(state);
      }
      return state;
    }
  }
}

// src/server.ts
var __dirname = path.dirname(fileURLToPath(import.meta.url));
var distDir = path.join(__dirname, "dist");
var configPath = path.join(__dirname, "firebase-applet-config.json");
var firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
var adminApp = getApps().length ? getApps()[0] : initializeApp({ projectId: firebaseConfig.projectId });
var adminAuth = getAuth(adminApp);
var adminDb = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);
var ROOM_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var VALID_BIOS = /* @__PURE__ */ new Set(["aris", "mara"]);
function generateRoomCode() {
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  }
  return code;
}
function sanitizeName(raw, fallback) {
  const s = (raw || fallback).trim().slice(0, 50);
  return s.length > 0 ? s : fallback;
}
function computeActiveTurnUid(state, hostId, guestId) {
  if (state.phase === "game_over") return "";
  return state.activePlayer === "p1" ? hostId : guestId;
}
async function verifyCaller(req) {
  const authHeader = req.header("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    return await adminAuth.verifyIdToken(token);
  } catch {
    return null;
  }
}
var app = express();
var port = Number(process.env.PORT || 8080);
var host = process.env.K_SERVICE ? "0.0.0.0" : "127.0.0.1";
app.disable("x-powered-by");
app.use(express.json({ limit: "256kb" }));
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "biomass-accumulators" });
});
app.post("/api/matches", async (req, res) => {
  const caller = await verifyCaller(req);
  if (!caller) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  const biologist = String(req.body?.biologist || "");
  if (!VALID_BIOS.has(biologist)) {
    res.status(400).json({ error: "Invalid Biologist selection." });
    return;
  }
  const hostName = sanitizeName(
    (typeof caller.name === "string" ? caller.name : void 0) || caller.email?.split("@")[0],
    "Field Host"
  );
  for (let attempt = 0; attempt < 6; attempt++) {
    const roomCode = generateRoomCode();
    const ref = adminDb.collection("matches").doc(roomCode);
    try {
      const created = await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists) return null;
        const payload = {
          roomCode,
          hostId: caller.uid,
          hostName,
          hostBiologist: biologist,
          guestId: "",
          guestName: "",
          guestBiologist: "",
          participantIds: [caller.uid],
          status: "waiting",
          revision: 0,
          activeTurnUid: "",
          stateJson: "",
          winnerUid: "",
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp()
        };
        tx.set(ref, payload);
        return roomCode;
      });
      if (created) {
        res.status(201).json({ roomCode: created });
        return;
      }
    } catch (err) {
      console.error("Create room error:", err);
      res.status(500).json({ error: "Failed to create room." });
      return;
    }
  }
  res.status(503).json({ error: "Could not allocate unique room code, please retry." });
});
app.post("/api/matches/:roomCode/join", async (req, res) => {
  const caller = await verifyCaller(req);
  if (!caller) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  const roomCode = String(req.params.roomCode || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(roomCode)) {
    res.status(400).json({ error: "Room code must be 6 letters/digits." });
    return;
  }
  const biologist = String(req.body?.biologist || "");
  if (!VALID_BIOS.has(biologist)) {
    res.status(400).json({ error: "Invalid Biologist selection." });
    return;
  }
  const guestName = sanitizeName(
    (typeof caller.name === "string" ? caller.name : void 0) || caller.email?.split("@")[0],
    "Challenger"
  );
  const ref = adminDb.collection("matches").doc(roomCode);
  try {
    const result = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return { status: 404, error: `No room found with code ${roomCode}.` };
      const data = snap.data();
      if (data.hostId === caller.uid || data.guestId === caller.uid) {
        return { status: 200, roomCode };
      }
      if (data.status !== "waiting" || data.guestId !== "") {
        return { status: 409, error: `Room ${roomCode} is already full or finished.` };
      }
      const initialState = createGame({
        p1Name: String(data.hostName || "Host"),
        p2Name: guestName,
        p1Biologist: data.hostBiologist,
        p2Biologist: biologist,
        seed: Date.now() % 1e6
      });
      tx.update(ref, {
        guestId: caller.uid,
        guestName,
        guestBiologist: biologist,
        participantIds: [data.hostId, caller.uid],
        status: "active",
        revision: 1,
        activeTurnUid: computeActiveTurnUid(initialState, data.hostId, caller.uid),
        stateJson: JSON.stringify(initialState),
        updatedAt: FieldValue.serverTimestamp()
      });
      return { status: 200, roomCode };
    });
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ roomCode: result.roomCode });
  } catch (err) {
    console.error("Join room error:", err);
    res.status(500).json({ error: "Failed to join room." });
  }
});
app.post("/api/matches/:roomCode/action", async (req, res) => {
  const caller = await verifyCaller(req);
  if (!caller) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  const roomCode = String(req.params.roomCode || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(roomCode)) {
    res.status(400).json({ error: "Invalid room code." });
    return;
  }
  const rawAction = req.body?.action;
  if (!rawAction || typeof rawAction !== "object" || typeof rawAction.type !== "string") {
    res.status(400).json({ error: "Invalid action payload." });
    return;
  }
  const ref = adminDb.collection("matches").doc(roomCode);
  try {
    const result = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return { status: 404, error: "Room not found." };
      const data = snap.data();
      if (data.status !== "active") return { status: 409, error: "Match is not active." };
      let playerRole = null;
      if (data.hostId === caller.uid) playerRole = "p1";
      else if (data.guestId === caller.uid) playerRole = "p2";
      if (!playerRole) return { status: 403, error: "You are not a participant in this match." };
      const currentState = JSON.parse(String(data.stateJson));
      if (currentState.activePlayer !== playerRole) {
        return { status: 409, error: "It is not your turn." };
      }
      const boundAction = { ...rawAction, player: playerRole };
      let nextState;
      try {
        nextState = applyAction(currentState, boundAction);
      } catch (engineErr) {
        return {
          status: 400,
          error: engineErr instanceof Error ? engineErr.message : "Illegal game action."
        };
      }
      const isFinished = nextState.phase === "game_over";
      const winnerUid = isFinished ? nextState.winner === "p1" ? String(data.hostId) : nextState.winner === "p2" ? String(data.guestId) : "" : "";
      tx.update(ref, {
        revision: Number(data.revision || 0) + 1,
        activeTurnUid: computeActiveTurnUid(nextState, String(data.hostId), String(data.guestId)),
        status: isFinished ? "finished" : "active",
        winnerUid,
        stateJson: JSON.stringify(nextState),
        updatedAt: FieldValue.serverTimestamp()
      });
      if (isFinished && (nextState.winner === "p1" || nextState.winner === "p2")) {
        const p1Bio = Math.trunc(getPlayerBiomass(nextState, "p1"));
        const p2Bio = Math.trunc(getPlayerBiomass(nextState, "p2"));
        const gens = Math.trunc(nextState.generation);
        const rec1Ref = adminDb.collection("matchRecords").doc();
        tx.set(rec1Ref, {
          ownerId: String(data.hostId),
          mode: "online",
          playerBiologist: nextState.players.p1.biologistId,
          opponentBiologist: nextState.players.p2.biologistId,
          opponentName: sanitizeName(String(data.guestName || "Opponent"), "Opponent"),
          result: nextState.winner === "p1" ? "win" : "loss",
          generations: gens,
          finalBiomass: p1Bio,
          opponentBiomass: p2Bio,
          createdAt: FieldValue.serverTimestamp()
        });
        const rec2Ref = adminDb.collection("matchRecords").doc();
        tx.set(rec2Ref, {
          ownerId: String(data.guestId),
          mode: "online",
          playerBiologist: nextState.players.p2.biologistId,
          opponentBiologist: nextState.players.p1.biologistId,
          opponentName: sanitizeName(String(data.hostName || "Host"), "Host"),
          result: nextState.winner === "p2" ? "win" : "loss",
          generations: gens,
          finalBiomass: p2Bio,
          opponentBiomass: p1Bio,
          createdAt: FieldValue.serverTimestamp()
        });
      }
      return { status: 200, ok: true };
    });
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error("Action adjudication error:", err);
    res.status(500).json({ error: "Failed to adjudicate turn." });
  }
});
app.delete("/api/matches/:roomCode", async (req, res) => {
  const caller = await verifyCaller(req);
  if (!caller) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  const roomCode = String(req.params.roomCode || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(roomCode)) {
    res.status(400).json({ error: "Invalid room code." });
    return;
  }
  const ref = adminDb.collection("matches").doc(roomCode);
  try {
    const result = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return { status: 404, error: "Room not found." };
      const data = snap.data();
      if (data.hostId !== caller.uid) return { status: 403, error: "Only the host can cancel this room." };
      if (data.status !== "waiting") return { status: 409, error: "Cannot cancel an active or finished match." };
      tx.delete(ref);
      return { status: 200, ok: true };
    });
    if ("error" in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error("Cancel room error:", err);
    res.status(500).json({ error: "Failed to cancel room." });
  }
});
app.use(express.static(distDir, { index: false, maxAge: "1h" }));
app.get("/{*splat}", (_req, res) => {
  res.sendFile(path.join(distDir, "index.html"));
});
app.listen(port, host, () => {
  console.log(`Biomass Accumulators listening on http://localhost:${port}`);
});
