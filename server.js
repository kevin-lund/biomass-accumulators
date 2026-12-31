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
    tagline: "Lean desert food chains, Swift first-mover grabs, and Predation Burn Biomass.",
    epochAbilities: [
      {
        name: "Burn-Botany (Epoch I)",
        text: "1/Gen: Stress one of your Healthy Plants to gain +1 Arid Energy this Generation.",
        isActiveButton: true,
        buttonLabel: "Burn Plant (+1A)"
      },
      {
        name: "Desert Ambush (Epoch II)",
        text: "Passive: Your first Predator to claim an empty Named Slot each Generation gains +1 Threat."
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
  },
  bramble: {
    id: "bramble",
    name: "Prof. Bramble",
    title: "The Canopy Engineer",
    aspects: ["V", "Q", "U"],
    tagline: "Reclaims Peat & Fodder, constructs The Timber Pond Niche, and weaves permanent Symbiosis Adaptations.",
    epochAbilities: [
      {
        name: "Reclaim Soil (Epoch I)",
        text: "1/Gen: Transform one of your face-down Peat or Fodder into a Verdant Canopy Sprout (+1V, 1V Socket).",
        isActiveButton: true,
        buttonLabel: "Reclaim Soil"
      },
      {
        name: "Root Network (Epoch II)",
        text: "Passive: Your first Prey to Contest a Niche each Generation gains +1 Forage (+2F if docked onto an Abundant Plant)!"
      },
      {
        name: "Climax Bloom (Epoch III)",
        text: "Passive: At Dusk, gain +1 Biomass if you control an unbroken 3-tier chain (Plant \u2192 Prey \u2192 Predator)!"
      }
    ]
  },
  linnea: {
    id: "linnea",
    name: "Dr. Linnea Frost",
    title: "The Glacial Tactician",
    aspects: ["F", "Q"],
    tagline: "Braced Prey phalanxes, surgical Frost-Lockouts, Initiative rewards, and towering Polar Apexes.",
    epochAbilities: [
      {
        name: "Frost-Braced Stock (Epoch I)",
        text: "1/Gen: Give a Healthy Prey you control Braced 2 this Generation (reduces incoming Threat by 2).",
        isActiveButton: true,
        buttonLabel: "Grant Braced 2"
      },
      {
        name: "Winter Reserve (Epoch II)",
        text: "Passive: Whenever you Hard Pass first, recover 1 Stressed organism & gain +1 Bonus Dawn Draw."
      },
      {
        name: "Glacial Dominance (Epoch III)",
        text: "Passive: Uncontested Niches you win (rival has 0 Effective Forage) award +2 extra Biomass!"
      }
    ]
  }
};
var CARDS = {
  // ===== TOKENS (PEAT, FODDER & RECLAIMED CANOPY SPROUT) =====
  barren_soil: {
    id: "barren_soil",
    name: "Peat",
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
    reqLabel: "Pitch card face-down (1/Gen)",
    rulesText: "+1 Colorless Energy. 0 Food Sockets.",
    isToken: true
  },
  fodder_patch: {
    id: "fodder_patch",
    name: "Fodder",
    kind: "Plant",
    aspects: [],
    tier: 1,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    supportCapacity: 1,
    manaOutput: 0,
    foodReq: { kind: "none" },
    playPrereq: { kind: "none" },
    keywords: [],
    reqLabel: "Pitch card face-down (1/Gen)",
    rulesText: "0 Energy. 1 Neutral \u25C7 Food Socket (fills 2nd slot).",
    isToken: true
  },
  canopy_sprout: {
    id: "canopy_sprout",
    name: "Canopy Sprout",
    kind: "Plant",
    aspects: ["V"],
    tier: 1,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    supportCapacity: 1,
    manaOutput: 1,
    foodReq: { kind: "none" },
    playPrereq: { kind: "none" },
    keywords: [],
    reqLabel: "Reclaimed Flora Token",
    rulesText: "",
    isToken: true
  },
  // ===== DECK A: DR. ARIS SOLIS (PURE ARID — SWIFT AGGRO & PREDATION BURN) =====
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
    rulesText: ""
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
    keywords: [],
    reqLabel: "Pioneer Flora (1/Gen)",
    rulesText: "When Stressed in Daylight: +1A Energy."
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
    forage: 1,
    supportCapacity: 0,
    foodReq: { kind: "plant", count: 1, aspectChoices: ["A"] },
    playPrereq: { kind: "none" },
    keywords: ["Scavenge"],
    reqLabel: "Docks on: 1A Plant",
    rulesText: "Cannot host Predators."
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
    foodReq: { kind: "plant", count: 2, aspectCount: 1, aspectChoices: ["A"] },
    playPrereq: { kind: "none" },
    keywords: ["Gorge 1"],
    reqLabel: "Docks on: 1A + 1\u25C7 Plants",
    rulesText: ""
  },
  sidewinder: {
    id: "sidewinder",
    name: "Sidewinder",
    kind: "Predator",
    aspects: ["A"],
    tier: 1,
    manaCost: 1,
    aspectPips: ["A"],
    biomass: 0,
    threat: 2,
    foodReq: { kind: "prey", count: 2, aspectCount: 1, aspectChoices: ["A"] },
    playPrereq: { kind: "none" },
    keywords: [],
    reqLabel: "Docks on: 1A + 1\u25C7 Prey",
    rulesText: ""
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
    rulesText: "Stress 1 of your Healthy Plants: +2A Energy this Gen."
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
    foodReq: { kind: "plant", count: 2, aspectCount: 1, aspectChoices: ["A"] },
    playPrereq: { kind: "none" },
    keywords: ["Weathered", "Nomadic"],
    reqLabel: "Docks on: 1A + 1\u25C7 Plants",
    rulesText: ""
  },
  desert_ostrich: {
    id: "desert_ostrich",
    name: "Desert Ostrich",
    kind: "Prey",
    aspects: ["A"],
    tier: 2,
    manaCost: 3,
    aspectPips: ["A"],
    biomass: 0,
    forage: 2,
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 2, aspectCount: 1, aspectChoices: ["A"] },
    playPrereq: { kind: "none" },
    keywords: ["Swift", "Nomadic", "Displace"],
    reqLabel: "Docks on: 1A + 1\u25C7 Plants",
    rulesText: "First into an empty Named Slot: +1 Forage & +1 Biomass."
  },
  emperor_scorpion: {
    id: "emperor_scorpion",
    name: "Emperor Scorpion",
    kind: "Predator",
    aspects: ["A", "U"],
    tier: 2,
    manaCost: 2,
    aspectPips: ["A"],
    biomass: 0,
    threat: 2,
    foodReq: { kind: "prey", count: 2, aspectCount: 1, aspectChoices: ["A", "U"] },
    playPrereq: { kind: "none" },
    keywords: [],
    reqLabel: "Docks on: 1A/U + 1\u25C7 Prey",
    rulesText: "On Contest: -1 Forage to weakest Exposed rival Prey here."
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
    rulesText: "2-Gen Weather. Parch target rival Plant. Your Arid Prey gain +1 Forage."
  },
  sandstorm: {
    id: "sandstorm",
    name: "Sandstorm",
    kind: "Weather",
    aspects: ["A"],
    tier: 2,
    manaCost: 3,
    aspectPips: ["A", "A"],
    biomass: 0,
    foodReq: { kind: "none" },
    playPrereq: { kind: "healthy_creature", creatureKind: "Prey", aspects: ["A"] },
    keywords: [],
    reqLabel: "Requires: Healthy A Prey",
    rulesText: "2-Gen Weather. At Dusk, Stress Exposed non-Arid, non-Weathered Prey with Forage \u2264 2."
  },
  // Arid Pack III (Epoch III — Apex, stretched 5M curve!)
  saguaro_sanctuary: {
    id: "saguaro_sanctuary",
    name: "Saguaro Sanctuary",
    kind: "Plant",
    aspects: ["A"],
    tier: 3,
    manaCost: 0,
    aspectPips: [],
    biomass: 1,
    supportCapacity: 2,
    manaOutput: 2,
    entersExerted: true,
    foodReq: { kind: "none" },
    playPrereq: { kind: "min_healthy_plants", count: 2 },
    keywords: ["Abundant"],
    reqLabel: "Requires: \u22652 Healthy Plants",
    rulesText: "Megaflora. Enters Exerted. Dusk: +1 Biomass if feeding 2 Healthy Prey."
  },
  bactrian_bull: {
    id: "bactrian_bull",
    name: "Bactrian Bull",
    kind: "Prey",
    aspects: ["A", "F"],
    tier: 3,
    manaCost: 5,
    aspectPips: ["A", "A"],
    biomass: 0,
    forage: 6,
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 2, aspectCount: 2, aspectChoices: ["A", "F"] },
    playPrereq: { kind: "none" },
    keywords: ["Braced 2", "Weathered"],
    reqLabel: "Docks on: 2 A/F Plants",
    rulesText: ""
  },
  diamondback_matriarch: {
    id: "diamondback_matriarch",
    name: "Diamondback Matriarch",
    kind: "Predator",
    aspects: ["A"],
    tier: 3,
    manaCost: 5,
    aspectPips: ["A", "A"],
    biomass: 1,
    threat: 3,
    foodReq: { kind: "prey", count: 2, aspectCount: 1, aspectChoices: ["A"] },
    playPrereq: { kind: "none" },
    keywords: ["Swift", "Apex Displace"],
    reqLabel: "Apex Displace \xB7 1A + 1\u25C7 Prey",
    rulesText: "Enters with +1 Threat. Exert at Home: Stress Exposed rival & +1 Bio.",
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
    rulesText: "Exert a Healthy Arid Predator: +2 Threat this Dusk & +1 Biomass.",
    altExertCost: { creatureKind: "Predator", aspects: ["A"], discount: 0, mandatory: true }
  },
  // ===== DECK B: DR. MARA VANCE (AQUATIC + UMBRAL — DRIFT, AMBUSH & SIPHON) =====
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
    rulesText: ""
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
    rulesText: ""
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
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 2, aspectCount: 1, aspectChoices: ["Q"] },
    playPrereq: { kind: "none" },
    keywords: ["Drift"],
    reqLabel: "Docks on: 1Q + 1\u25C7 Plants",
    rulesText: ""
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
    forage: 2,
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 2, aspectCount: 1, aspectChoices: ["Q", "U"] },
    playPrereq: { kind: "none" },
    keywords: ["Ambush"],
    reqLabel: "Docks on: 1Q/U + 1\u25C7 Plants",
    rulesText: ""
  },
  sonar_pulse: {
    id: "sonar_pulse",
    name: "Sonar Pulse",
    kind: "Event",
    aspects: ["Q", "U"],
    tier: 1,
    manaCost: 2,
    aspectPips: [],
    anyOfPip: ["Q", "U"],
    biomass: 0,
    foodReq: { kind: "none" },
    playPrereq: { kind: "none" },
    keywords: [],
    reqLabel: "No prerequisite",
    rulesText: "Draw 2 cards."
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
    entersExerted: true,
    foodReq: { kind: "none" },
    playPrereq: { kind: "min_healthy_plants", count: 2 },
    keywords: ["Abundant"],
    reqLabel: "Requires: \u22652 Healthy Plants",
    rulesText: "Enters Exerted."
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
    foodReq: { kind: "plant", count: 2, aspectCount: 1, aspectChoices: ["Q", "U"] },
    playPrereq: { kind: "none" },
    keywords: ["Drift", "Displace"],
    reqLabel: "Docks on: 1Q/U + 1\u25C7 Plants",
    rulesText: "Shields your other Prey in its Niche from Hunt Stress."
  },
  sea_lamprey: {
    id: "sea_lamprey",
    name: "Sea Lamprey",
    kind: "Predator",
    aspects: ["Q", "U"],
    tier: 2,
    manaCost: 3,
    aspectPips: ["U"],
    biomass: 1,
    threat: 0,
    supportCapacity: 0,
    foodReq: { kind: "invasive_opponent_prey" },
    playPrereq: { kind: "none" },
    keywords: ["Invasive"],
    reqLabel: "Parasite: Docks on Rival Prey!",
    rulesText: "Host Prey gets -1 Forage & Siphons 1 Biomass when it Contests."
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
    threat: 2,
    foodReq: { kind: "prey", count: 2, aspectCount: 1, aspectChoices: ["Q", "U"] },
    playPrereq: { kind: "none" },
    keywords: ["Ambush"],
    reqLabel: "Docks on: 1Q/U + 1\u25C7 Prey",
    rulesText: "Ambush Flip: -2 Forage to strongest rival Prey here."
  },
  riptide_shift: {
    id: "riptide_shift",
    name: "Riptide Shift",
    kind: "Event",
    aspects: ["Q"],
    tier: 2,
    manaCost: 1,
    aspectPips: ["Q"],
    biomass: 0,
    foodReq: { kind: "none" },
    playPrereq: { kind: "healthy_creature", creatureKind: "Prey", aspects: ["Q"] },
    keywords: [],
    reqLabel: "Requires: Healthy Q Prey",
    rulesText: "Push a contesting rival Home, retreat yours Home, or bounce an unanchored Sheltered ally to hand."
  },
  // Aquatic/Umbral Pack III (Epoch III — Apex, stretched 5–6M curve!)
  hydrothermal_vent: {
    id: "hydrothermal_vent",
    name: "Hydrothermal Vent",
    kind: "Plant",
    aspects: ["Q", "U"],
    tier: 3,
    manaCost: 0,
    aspectPips: [],
    biomass: 1,
    supportCapacity: 2,
    manaOutput: 2,
    entersExerted: true,
    foodReq: { kind: "none" },
    playPrereq: { kind: "healthy_creature", creatureKind: "Predator", aspects: ["Q", "U"] },
    keywords: ["Abundant"],
    reqLabel: "Requires: Healthy Q/U Predator",
    rulesText: "Megaflora. Enters Exerted. Dusk: +1 Biomass if feeding 2 Healthy Prey."
  },
  axolotl_matriarch: {
    id: "axolotl_matriarch",
    name: "Axolotl Matriarch",
    kind: "Prey",
    aspects: ["Q", "U"],
    tier: 3,
    manaCost: 5,
    aspectPips: ["Q", "U"],
    biomass: 2,
    forage: 4,
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 2, aspectCount: 2, aspectChoices: ["Q", "U"], eachAspect: ["Q", "U"] },
    playPrereq: { kind: "none" },
    keywords: ["Drift", "Gorge 2"],
    reqLabel: "Docks on: 1Q + 1U Plants",
    rulesText: "Immune to Scare Stress. Dusk Win: +1 Energy next Dawn."
  },
  giant_squid: {
    id: "giant_squid",
    name: "Giant Squid",
    kind: "Predator",
    aspects: ["Q", "U"],
    tier: 3,
    manaCost: 6,
    aspectPips: ["Q", "Q", "U"],
    biomass: 0,
    threat: 3,
    foodReq: { kind: "prey", count: 2, aspectCount: 2, aspectChoices: ["Q", "U"], eachAspect: ["Q", "U"] },
    playPrereq: { kind: "none" },
    keywords: ["Drift", "Ambush", "Displace"],
    reqLabel: "Docks on: 1Q + 1U Prey",
    rulesText: "Displace: +2 Biomass. On Reveal or Drift drop: Stress opposing Exposed Predator (T \u2264 3)."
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
    rulesText: "Optional: Decompose ally (-2E) or Exert U Predator (-1E). Stress a Sheltered rival & Siphon 1 Biomass.",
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
    rulesText: "Refresh up to 3 Plants. Your Drift & Ambush creatures gain +2F / +1T this Dusk."
  },
  // ===== DECK C: PROF. BRAMBLE (VERDANT + VQ/VU — CONSTRUCTED NICHE & SYMBIOSIS ADAPTATIONS) =====
  canopy_fern: {
    id: "canopy_fern",
    name: "Canopy Fern",
    kind: "Plant",
    aspects: ["V"],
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
    rulesText: ""
  },
  mossy_nurse_log: {
    id: "mossy_nurse_log",
    name: "Mossy Nurse-Log",
    kind: "Plant",
    aspects: ["V"],
    tier: 1,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    supportCapacity: 2,
    manaOutput: 1,
    entersExerted: true,
    foodReq: { kind: "none" },
    playPrereq: { kind: "min_healthy_plants", count: 1 },
    keywords: ["Abundant"],
    reqLabel: "Requires: \u22651 Healthy Plant",
    rulesText: "Enters Exerted."
  },
  leafcutter_ant: {
    id: "leafcutter_ant",
    name: "Leafcutter Column",
    kind: "Prey",
    aspects: ["V"],
    tier: 1,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    forage: 2,
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 2, aspectCount: 1, aspectChoices: ["V"] },
    playPrereq: { kind: "none" },
    keywords: [],
    reqLabel: "Docks on: 1V + 1\u25C7 Plants",
    rulesText: ""
  },
  cuckoo_usurper: {
    id: "cuckoo_usurper",
    name: "Cuckoo Usurper",
    kind: "Prey",
    aspects: ["V", "U"],
    tier: 2,
    manaCost: 1,
    aspectPips: ["V"],
    biomass: 0,
    forage: 0,
    supportCapacity: 0,
    foodReq: { kind: "invasive_opponent_plant" },
    playPrereq: { kind: "none" },
    keywords: ["Invasive"],
    reqLabel: "Parasite: Docks on Rival Plant!",
    rulesText: "When rival Exerts host Plant: +1 Bonus Dawn Draw (1/Gen)."
  },
  secretary_bird: {
    id: "secretary_bird",
    name: "Secretary Bird",
    kind: "Predator",
    aspects: ["V", "A"],
    tier: 1,
    manaCost: 2,
    aspectPips: ["V"],
    biomass: 0,
    threat: 2,
    foodReq: { kind: "prey", count: 2, aspectCount: 1, aspectChoices: ["V", "A"] },
    playPrereq: { kind: "none" },
    keywords: ["Swift"],
    reqLabel: "Docks on: 1V/A + 1\u25C7 Prey",
    rulesText: ""
  },
  // Verdant Pack II (Epoch II — Thriving)
  venus_flytrap: {
    id: "venus_flytrap",
    name: "Venus Flytrap",
    kind: "Plant",
    aspects: ["V", "Q"],
    tier: 2,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    supportCapacity: 1,
    manaOutput: 1,
    entersExerted: true,
    foodReq: { kind: "none" },
    playPrereq: { kind: "none" },
    keywords: [],
    reqLabel: "Epoch II Flora (Enters Exerted)",
    rulesText: "Enters Exerted. Passive (1/Gen): When a rival creature is Stressed in Daylight, +1C Energy."
  },
  beaver_dam_engineer: {
    id: "beaver_dam_engineer",
    name: "Beaver Dam Engineer",
    kind: "Prey",
    aspects: ["V"],
    tier: 2,
    manaCost: 3,
    aspectPips: ["V"],
    biomass: 0,
    forage: 4,
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 2, aspectCount: 1, aspectChoices: ["V"] },
    playPrereq: { kind: "none" },
    keywords: ["Displace"],
    reqLabel: "Docks on: 1V + 1\u25C7 Plants",
    rulesText: 'Displace: +Bio equal to displaced Forage (max 2). While Healthy, opens "The Timber Pond" Niche.'
  },
  archerfish: {
    id: "archerfish",
    name: "Archerfish Marksman",
    kind: "Predator",
    aspects: ["V", "Q"],
    tier: 2,
    manaCost: 2,
    aspectPips: ["V"],
    biomass: 0,
    threat: 2,
    foodReq: { kind: "prey", count: 2, aspectCount: 1, aspectChoices: ["V", "Q"] },
    playPrereq: { kind: "min_healthy_plants", count: 2 },
    keywords: [],
    reqLabel: "Prereq: \u22652 Plants \xB7 Docks: 1V/Q + 1\u25C7 Prey",
    rulesText: "Cancels rival Named Slot Forage bonuses here. Exert at Home: -1F to Exposed rival Prey.",
    canExertAbility: true,
    exertAbilityLabel: "Water Jet (-1F)"
  },
  mycelial_bloom: {
    id: "mycelial_bloom",
    name: "Mycelial Bloom",
    kind: "Adaptation",
    aspects: ["V", "U"],
    tier: 2,
    manaCost: 2,
    aspectPips: ["V"],
    biomass: 0,
    foodReq: { kind: "none" },
    playPrereq: { kind: "min_healthy_plants", count: 2 },
    keywords: [],
    reqLabel: "Requires: \u22652 Healthy Plants",
    rulesText: "Your Healthy Plants share all Aspects; your Prey never go Unfed while you have a Healthy Plant."
  },
  wildfire_regrowth: {
    id: "wildfire_regrowth",
    name: "Wildfire Regrowth",
    kind: "Event",
    aspects: ["V"],
    tier: 2,
    manaCost: 2,
    aspectPips: ["V"],
    biomass: 0,
    foodReq: { kind: "none" },
    playPrereq: { kind: "none" },
    keywords: [],
    reqLabel: "Stress 1 Healthy Plant",
    rulesText: "Stress 1 of your Healthy Plants: Refresh all other Plants & Draw 1 card."
  },
  monsoon_flood: {
    id: "monsoon_flood",
    name: "Monsoon Flood",
    kind: "Weather",
    aspects: ["V", "Q"],
    tier: 2,
    manaCost: 3,
    aspectPips: ["V"],
    biomass: 0,
    foodReq: { kind: "none" },
    playPrereq: { kind: "healthy_creature", creatureKind: "Prey", aspects: ["V", "Q"] },
    keywords: [],
    reqLabel: "Requires: Healthy V/Q Prey",
    rulesText: "2-Gen Weather. Your \u22653F Prey take -1 Scare & resist Hunt Stress. Niche Win: +1 Dawn Draw."
  },
  // Verdant Pack III (Epoch III — Apex, stretched 5M Titan & 3M Strict-Req Adaptation!)
  strangler_fig: {
    id: "strangler_fig",
    name: "Strangler Fig",
    kind: "Plant",
    aspects: ["V"],
    tier: 3,
    manaCost: 0,
    aspectPips: [],
    biomass: 1,
    supportCapacity: 2,
    manaOutput: 2,
    entersExerted: true,
    foodReq: { kind: "none" },
    playPrereq: { kind: "min_healthy_plants", count: 2 },
    keywords: ["Abundant"],
    reqLabel: "Requires: \u22652 Healthy Plants",
    rulesText: "Megaflora. Enters Exerted. Dusk: +1 Biomass if feeding 2 Healthy Prey."
  },
  territorial_hippo: {
    id: "territorial_hippo",
    name: "Territorial Hippo",
    kind: "Prey",
    aspects: ["V", "Q"],
    tier: 3,
    manaCost: 5,
    aspectPips: ["V", "V"],
    biomass: 0,
    forage: 6,
    defensiveThreat: 2,
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 2, aspectCount: 2, aspectChoices: ["V", "Q"] },
    playPrereq: { kind: "none" },
    keywords: ["Displace"],
    reqLabel: "Docks on: 2 V/Q Plants",
    rulesText: "Shields -2 Breakthrough AoE Threat at its Niche."
  },
  cordyceps_bloom: {
    id: "cordyceps_bloom",
    name: "Cordyceps Bloom",
    kind: "Adaptation",
    aspects: ["V", "U"],
    tier: 3,
    manaCost: 2,
    aspectPips: ["V"],
    biomass: 1,
    foodReq: { kind: "none" },
    playPrereq: { kind: "healthy_creature", creatureKind: "Predator", aspects: ["V", "U", "A", "Q"] },
    keywords: [],
    reqLabel: "Requires: Healthy Predator",
    rulesText: "Whenever a rival Creature becomes Stressed at Dusk: +1 Biomass & +1 Energy next Dawn."
  },
  // ===== DECK D: DR. LINNEA FROST (FRIGID + QF/VF — BRACED PHALANX, FROST LOCKOUT & POLAR APEX) =====
  glacier_shelf: {
    id: "glacier_shelf",
    name: "Glacier Shelf",
    kind: "Plant",
    aspects: ["F"],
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
    rulesText: ""
  },
  lichen_tundra: {
    id: "lichen_tundra",
    name: "Lichen Tundra Mat",
    kind: "Plant",
    aspects: ["F"],
    tier: 1,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    supportCapacity: 1,
    manaOutput: 1,
    entersExerted: true,
    foodReq: { kind: "none" },
    playPrereq: { kind: "none" },
    keywords: ["Weathered"],
    reqLabel: "Pioneer Flora (Enters Exerted)",
    rulesText: "Enters Exerted."
  },
  adelie_thief: {
    id: "adelie_thief",
    name: "Ad\xE9lie Pebble Thief",
    kind: "Prey",
    aspects: ["Q", "F"],
    tier: 1,
    manaCost: 1,
    aspectPips: ["F"],
    biomass: 0,
    forage: 2,
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 2, aspectCount: 1, aspectChoices: ["Q", "F"] },
    playPrereq: { kind: "none" },
    keywords: ["Scavenge"],
    reqLabel: "Docks on: 1Q/F + 1\u25C7 Plants",
    rulesText: ""
  },
  mountain_goat: {
    id: "mountain_goat",
    name: "Mountain Goat",
    kind: "Prey",
    aspects: ["A", "F"],
    tier: 1,
    manaCost: 2,
    aspectPips: ["F"],
    biomass: 0,
    forage: 3,
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 2, aspectCount: 1, aspectChoices: ["A", "F"] },
    playPrereq: { kind: "none" },
    keywords: ["Braced 1"],
    reqLabel: "Docks on: 1A/F + 1\u25C7 Plants",
    rulesText: ""
  },
  snap_freeze: {
    id: "snap_freeze",
    name: "Snap Freeze",
    kind: "Event",
    aspects: ["F"],
    tier: 1,
    manaCost: 1,
    aspectPips: ["F"],
    biomass: 0,
    foodReq: { kind: "none" },
    playPrereq: { kind: "none" },
    keywords: [],
    reqLabel: "Target Rival Plant",
    rulesText: "Parch target rival Plant."
  },
  // Frigid Pack II (Epoch II — Thriving)
  musk_ox_phalanx: {
    id: "musk_ox_phalanx",
    name: "Musk Ox Phalanx",
    kind: "Prey",
    aspects: ["F"],
    tier: 2,
    manaCost: 4,
    aspectPips: ["F", "F"],
    biomass: 0,
    forage: 4,
    supportCapacity: 1,
    foodReq: { kind: "plant", count: 2, aspectCount: 1, aspectChoices: ["F"] },
    playPrereq: { kind: "none" },
    keywords: ["Braced 2"],
    reqLabel: "Docks on: 1F + 1\u25C7 Plants",
    rulesText: "Reduces incoming AoE Scare here by 1 & shields allied Prey from Hunt Stress."
  },
  snowy_owl: {
    id: "snowy_owl",
    name: "Snowy Owl",
    kind: "Predator",
    aspects: ["F"],
    tier: 2,
    manaCost: 2,
    aspectPips: ["F"],
    biomass: 0,
    threat: 2,
    foodReq: { kind: "prey", count: 2, aspectCount: 1, aspectChoices: ["F"] },
    playPrereq: { kind: "none" },
    keywords: ["Swift", "Weathered"],
    reqLabel: "Docks on: 1F + 1\u25C7 Prey",
    rulesText: ""
  },
  arctic_fox: {
    id: "arctic_fox",
    name: "Arctic Fox",
    kind: "Predator",
    aspects: ["F", "U"],
    tier: 2,
    manaCost: 3,
    aspectPips: ["F"],
    biomass: 0,
    threat: 2,
    foodReq: { kind: "prey", count: 2, aspectCount: 1, aspectChoices: ["F", "U"] },
    playPrereq: { kind: "none" },
    keywords: ["Ambush", "Displace"],
    reqLabel: "Docks on: 1F/U + 1\u25C7 Prey",
    rulesText: "Hunts pierce Protected slots."
  },
  hibernation_den: {
    id: "hibernation_den",
    name: "Hibernation Den",
    kind: "Adaptation",
    aspects: ["F", "U"],
    tier: 2,
    manaCost: 3,
    aspectPips: ["F"],
    biomass: 0,
    foodReq: { kind: "none" },
    playPrereq: { kind: "none" },
    keywords: [],
    reqLabel: "Permanent Adaptation",
    rulesText: "Dawn: Cleanse 1 organism & gain +1C Energy per Sheltered Creature (max +2E)."
  },
  glacier_seal: {
    id: "glacier_seal",
    name: "Glacier Seal",
    kind: "Event",
    aspects: ["F"],
    tier: 2,
    manaCost: 2,
    aspectPips: ["F", "F"],
    biomass: 0,
    foodReq: { kind: "none" },
    playPrereq: { kind: "healthy_creature", creatureKind: "Prey", aspects: ["F"] },
    keywords: [],
    reqLabel: "Requires: Healthy F Prey",
    rulesText: "Seal target Niche \u2014 no more Commits or Ambushes there this Gen."
  },
  // Frigid Pack III (Epoch III — Apex, 5M–7M Titans!)
  alpine_refuge: {
    id: "alpine_refuge",
    name: "Alpine Refuge",
    kind: "Plant",
    aspects: ["F"],
    tier: 3,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    supportCapacity: 2,
    manaOutput: 2,
    entersExerted: true,
    foodReq: { kind: "none" },
    playPrereq: { kind: "min_healthy_plants", count: 2 },
    keywords: ["Weathered", "Abundant"],
    reqLabel: "Requires: \u22652 Healthy Plants",
    rulesText: "Megaflora. Enters Exerted."
  },
  polar_blizzard: {
    id: "polar_blizzard",
    name: "Polar Blizzard",
    kind: "Weather",
    aspects: ["F"],
    tier: 3,
    manaCost: 2,
    aspectPips: ["F", "F"],
    biomass: 0,
    foodReq: { kind: "none" },
    playPrereq: { kind: "healthy_creature", creatureKind: "Prey", aspects: ["F"] },
    keywords: [],
    reqLabel: "Requires: Healthy F Prey",
    rulesText: "2-Gen Weather. Disables Named Slot bonuses & blocks non-Weathered Drift and Ambush."
  },
  snow_leopard: {
    id: "snow_leopard",
    name: "Snow Leopard",
    kind: "Predator",
    aspects: ["A", "F"],
    tier: 3,
    manaCost: 4,
    aspectPips: ["F"],
    biomass: 0,
    threat: 3,
    foodReq: { kind: "prey", count: 2, aspectCount: 1, aspectChoices: ["A", "F"] },
    playPrereq: { kind: "none" },
    keywords: ["Swift"],
    reqLabel: "Docks on: 1A/F + 1\u25C7 Prey",
    rulesText: "Winning a Predator Clash Stresses the losing rival Predator."
  },
  polar_bear: {
    id: "polar_bear",
    name: "Polar Bear",
    kind: "Predator",
    aspects: ["Q", "F"],
    tier: 3,
    manaCost: 5,
    aspectPips: ["F", "F"],
    biomass: 1,
    threat: 4,
    foodReq: { kind: "prey", count: 2, aspectCount: 2, aspectChoices: ["Q", "F"] },
    playPrereq: { kind: "none" },
    keywords: ["Weathered", "Apex Displace"],
    reqLabel: "Apex Displace \xB7 2 Q/F Prey",
    rulesText: "When Polar Bear hunts rival Prey at Dusk: +2 extra Hunt Bounty Biomass."
  },
  orca_pod: {
    id: "orca_pod",
    name: "Orca Pod",
    kind: "Predator",
    aspects: ["Q", "F"],
    tier: 3,
    manaCost: 7,
    aspectPips: ["F", "F"],
    biomass: 0,
    threat: 4,
    foodReq: { kind: "prey", count: 2, aspectCount: 2, aspectChoices: ["Q", "F"] },
    playPrereq: { kind: "none" },
    keywords: ["Swift", "Pack", "Nomadic"],
    reqLabel: "Docks on: 2 Q/F Prey",
    rulesText: "Drags 1 Sheltered rival Prey into its Niche; Clash win by 2+T Stresses rival Predator."
  }
};
var STARTER_DECKS = {
  aris: {
    pack1: [
      "desert_scrub",
      "desert_scrub",
      "desert_scrub",
      "desert_scrub",
      "prickly_pear",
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
      "kelp_bed",
      "cavern_moss",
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
  },
  bramble: {
    pack1: [
      "canopy_fern",
      "canopy_fern",
      "canopy_fern",
      "canopy_fern",
      "mossy_nurse_log",
      "mossy_nurse_log",
      "leafcutter_ant",
      "leafcutter_ant",
      "leafcutter_ant",
      "leafcutter_ant",
      "secretary_bird",
      "secretary_bird"
    ],
    pack2: [
      "venus_flytrap",
      "venus_flytrap",
      "beaver_dam_engineer",
      "beaver_dam_engineer",
      "archerfish",
      "archerfish",
      "cuckoo_usurper",
      "mycelial_bloom",
      "wildfire_regrowth",
      "monsoon_flood"
    ],
    pack3: [
      "strangler_fig",
      "strangler_fig",
      "territorial_hippo",
      "territorial_hippo",
      "cordyceps_bloom",
      "cordyceps_bloom",
      "beaver_dam_engineer",
      "archerfish",
      "secretary_bird",
      "monsoon_flood"
    ]
  },
  linnea: {
    pack1: [
      "glacier_shelf",
      "glacier_shelf",
      "glacier_shelf",
      "glacier_shelf",
      "lichen_tundra",
      "lichen_tundra",
      "adelie_thief",
      "adelie_thief",
      "adelie_thief",
      "mountain_goat",
      "mountain_goat",
      "snap_freeze"
    ],
    pack2: [
      "musk_ox_phalanx",
      "musk_ox_phalanx",
      "snowy_owl",
      "snowy_owl",
      "arctic_fox",
      "arctic_fox",
      "hibernation_den",
      "hibernation_den",
      "glacier_seal",
      "glacier_seal"
    ],
    pack3: [
      "alpine_refuge",
      "alpine_refuge",
      "polar_blizzard",
      "polar_blizzard",
      "snow_leopard",
      "snow_leopard",
      "polar_bear",
      "polar_bear",
      "orca_pod",
      "orca_pod"
    ]
  }
};
var NICHES = {
  sunlit_clearing: {
    id: "sunlit_clearing",
    name: "The Sunlit Clearing",
    epoch: 1,
    biomassPool: 2,
    bountyLabel: "Pool: 2 Bio \xB7 Early Rush Skirmish",
    bountyKey: "biomass_only",
    slots: [
      { id: "lush_patch", label: "Lush Patch", role: "Prey", max: 1, bonusForage: 1 },
      { id: "tree_line", label: "Tree Line", role: "Predator", max: 1, bonusThreat: 1 },
      { id: "open_meadow", label: "Open Meadow", role: "Any", max: 99 }
    ]
  },
  tidal_pool: {
    id: "tidal_pool",
    name: "The Tidal Pool",
    epoch: 1,
    biomassPool: 3,
    bountyLabel: "Pool: 3 Bio \xB7 Win: +1 Energy next Dawn",
    bountyKey: "bonus_energy_1",
    slots: [
      { id: "shallow_rim", label: "Shallow Rim", role: "Any", max: 1, bonusForage: 1, bonusThreat: 1 },
      { id: "open_basin", label: "Open Basin", role: "Any", max: 99 }
    ]
  },
  blooming_oasis: {
    id: "blooming_oasis",
    name: "The Blooming Oasis",
    epoch: 2,
    biomassPool: 4,
    bountyLabel: "Pool: 4 Bio \xB7 Win: +1 Bonus Dawn Draw",
    bountyKey: "bonus_draw_1",
    slots: [
      { id: "waters_edge", label: "Water's Edge", role: "Prey", max: 1, bonusForage: 2 },
      { id: "dune_crest", label: "Dune Crest", role: "Predator", max: 1, bonusThreat: 1 },
      { id: "open_sands", label: "Open Sands", role: "Any", max: 99 }
    ]
  },
  frozen_pass: {
    id: "frozen_pass",
    name: "The Frozen Pass",
    epoch: 2,
    biomassPool: 4,
    bountyLabel: "Pool: 4 Bio (Hazard Trail)",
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
    bountyLabel: "Pool: 5 Bio \xB7 Bold Stampede",
    bountyKey: "biomass_only",
    slots: [
      { id: "stampede_path", label: "Stampede Path", role: "Prey", max: 1, immuneToScare: true },
      { id: "apex_overlook", label: "Apex Overlook", role: "Predator", max: 1, bonusThreat: 1 },
      { id: "open_plains", label: "Open Plains", role: "Any", max: 99 }
    ]
  },
  sunken_reef: {
    id: "sunken_reef",
    name: "The Sunken Reef",
    epoch: 3,
    biomassPool: 6,
    bountyLabel: "Pool: 6 Bio \xB7 Apex Reef",
    bountyKey: "biomass_only",
    slots: [
      { id: "crown_spire", label: "Crown Spire", role: "Any", max: 1, bonusForage: 2, bonusThreat: 1 },
      { id: "shadow_trench", label: "Shadow Trench", role: "Predator", max: 1, bonusThreat: 2 },
      { id: "open_waters", label: "Open Waters", role: "Any", max: 99 }
    ]
  },
  // CONSTRUCTED NICHE (Spawned by Beaver Dam Engineer while Healthy!)
  timber_pond: {
    id: "timber_pond",
    name: "The Timber Pond",
    epoch: 2,
    biomassPool: 2,
    bountyLabel: "Pool: 2 Bio \xB7 Win: +1 Energy next Dawn (Beaver Dam)",
    bountyKey: "bonus_energy_1",
    isConstructed: true,
    slots: [
      {
        id: "dam_crest",
        label: "Dam Crest (+2F V/Q)",
        role: "Prey",
        max: 1,
        aspectBonusForage: { aspects: ["V", "Q"], bonus: 2 }
      },
      { id: "pond_shallows", label: "Pond Shallows", role: "Any", max: 99 }
    ]
  }
};

// src/engine/engine.ts
var DEFAULT_BIOMASS_GOAL = 24;
var DAWN_DRAW_COUNT = 1;
var MAX_HAND_LIMIT = 8;
var activeActionLogSink = null;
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
  return epoch === 1 ? DAWN_DRAW_COUNT : 2;
}
function isFodderUnit(unit) {
  return unit.pitchKind === "fodder" || unit.defId === "fodder_patch";
}
function isPeatUnit(unit) {
  return Boolean(unit.isWasteland && !isFodderUnit(unit));
}
function addLog(state, text) {
  if (activeActionLogSink) activeActionLogSink.push(text);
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
  let reshuffled = false;
  for (let i = 0; i < count; i++) {
    if (player.hand.length >= MAX_HAND_LIMIT) break;
    if (player.drawPile.length === 0) {
      if (player.discardPile.length === 0) break;
      player.drawPile = shuffleInPlace([...player.discardPile], state);
      player.discardPile = [];
      reshuffled = true;
    }
    const card = player.drawPile.pop();
    if (card) {
      player.hand.push(card);
      drawn += 1;
    }
  }
  if (reshuffled) {
    player.lastReshuffleSeq = (player.lastReshuffleSeq ?? 0) + 1;
  }
  if (drawn > 0) {
    player.lastDrawSeq = (player.lastDrawSeq ?? 0) + 1;
    player.lastDrawCount = drawn;
  }
  return drawn;
}
function ensureOpeningPlant(state, player) {
  const minOpeningPlants = 2;
  let plantCount = player.hand.filter((id) => cardDef(id).kind === "Plant").length;
  let swapped = false;
  while (plantCount < minOpeningPlants) {
    const plantIdx = player.drawPile.findIndex((id) => cardDef(id).kind === "Plant");
    const nonPlantHandIdx = player.hand.findIndex((id) => cardDef(id).kind !== "Plant");
    if (plantIdx === -1 || nonPlantHandIdx === -1) break;
    const [plant] = player.drawPile.splice(plantIdx, 1);
    const [swappedOut] = player.hand.splice(nonPlantHandIdx, 1);
    player.hand.push(plant);
    player.drawPile.push(swappedOut);
    plantCount += 1;
    swapped = true;
  }
  if (swapped) shuffleInPlace(player.drawPile, state);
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
    pendingBonusDawnMana: 0,
    pendingEvolutionRummage: false,
    bonusMana: emptyBonusMana(),
    passed: false,
    epochAbilityUsedThisGen: false,
    firstPredatorContestedThisGen: false,
    lastReshuffleSeq: 0,
    lastDrawSeq: 0,
    lastDrawCount: 0
  });
  const state = {
    version: 4,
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
      // Fixed Epoch 1 ramp: Gen 2 = Sunlit Clearing (Rush Skirmish), Gen 3 = Tidal Pool!
      epoch1: ["sunlit_clearing", "tidal_pool"],
      epoch2: ["blooming_oasis", "frozen_pass"],
      epoch3: ["great_stampede", "sunken_reef"]
    },
    activeNiches: [],
    activeWeather: [],
    forecastWeather: null,
    activeAdaptations: [],
    constructedNiches: [],
    lockedNiches: [],
    lockedSlots: [],
    winner: null,
    winReason: null,
    log: [],
    actionHistory: []
  };
  shuffleInPlace(state.players.p1.drawPile, state);
  shuffleInPlace(state.players.p2.drawPile, state);
  shuffleInPlace(state.nicheDecks.epoch2, state);
  shuffleInPlace(state.nicheDecks.epoch3, state);
  drawCards(state, state.players.p1, 5);
  drawCards(state, state.players.p2, 5);
  ensureOpeningPlant(state, state.players.p1);
  ensureOpeningPlant(state, state.players.p2);
  addLog(state, `Generation 1 begins! Cultivate Flora or pitch a card face-down as Peat (+1E) or Fodder (1\u25C7 Socket). Gen 2 opens a Rush Niche.`);
  return state;
}
function getBracedValue(unit) {
  const def = cardDef(unit.defId);
  let base = 0;
  if (def.keywords.includes("Braced 3")) base = 3;
  else if (def.keywords.includes("Braced 2")) base = 2;
  else if (def.keywords.includes("Braced 1")) base = 1;
  return base + (unit.tempBraced ?? 0);
}
function isWeatheredDef(def) {
  return def.keywords.includes("Weathered");
}
function hasDockedDependents(state, owner, uid) {
  return state.players[owner].board.some((u) => !u.parasiteFor && u.hostUids.includes(uid));
}
function canBounceUnit(state, owner, uid) {
  const unit = state.players[owner].board.find((u) => u.uid === uid);
  if (!unit || unit.isWasteland || unit.parasiteFor) return false;
  return !hasDockedDependents(state, owner, uid);
}
function castWeatherFront(state, def, owner) {
  const entry = { defId: def.id, owner, name: def.name, turnsRemaining: 2 };
  if (state.activeWeather.length === 0) {
    state.activeWeather = [entry];
    return { mode: "active" };
  }
  const replacedForecastName = state.forecastWeather?.name;
  state.forecastWeather = entry;
  return { mode: "forecast", replacedForecastName };
}
function hasAdaptation(state, pid, defId) {
  return (state.activeAdaptations ?? []).some((a) => a.owner === pid && a.defId === defId);
}
function isPolarBlizzardActive(state) {
  return state.activeWeather.some((w) => w.defId === "polar_blizzard");
}
function isNicheLocked(state, nicheId) {
  return (state.lockedNiches ?? []).includes(nicheId);
}
function isSlotLocked(state, nicheId, slotId) {
  return (state.lockedSlots ?? []).includes(`${nicheId}:${slotId}`);
}
function getEffectivePlantAspects(state, pid, plant) {
  if (plant.isWasteland) return [];
  const base = cardDef(plant.defId).aspects;
  if (!state || plant.stressed || !hasAdaptation(state, pid, "mycelial_bloom")) {
    return base;
  }
  const shared = new Set(base);
  for (const u of state.players[pid].board) {
    if (!u.isWasteland && !u.stressed && cardDef(u.defId).kind === "Plant") {
      for (const a of cardDef(u.defId).aspects) shared.add(a);
    }
  }
  return Array.from(shared);
}
function syncConstructedNiches(state) {
  if (!state.constructedNiches) state.constructedNiches = [];
  const links = [];
  for (const pid of ["p1", "p2"]) {
    for (const u of state.players[pid].board) {
      if (u.defId === "beaver_dam_engineer" && isOrganismActive(state, u)) {
        links.push({ nicheId: "timber_pond", owner: pid, sourceUid: u.uid });
      }
    }
  }
  state.constructedNiches = links;
  const hasTimberPond = state.activeNiches.includes("timber_pond");
  if (state.generation >= 2 && links.length > 0) {
    if (!hasTimberPond) {
      state.activeNiches.push("timber_pond");
      addLog(state, `Beaver Dam Engineer constructed The Timber Pond as a 3rd Niche on the Horizon!`);
    }
  } else if (hasTimberPond) {
    state.activeNiches = state.activeNiches.filter((id) => id !== "timber_pond");
    for (const pid of ["p1", "p2"]) {
      for (const u of state.players[pid].board) {
        if (u.location.zone === "niche" && u.location.nicheId === "timber_pond") {
          u.location = { zone: "home" };
          u.faceDown = false;
        }
      }
    }
    addLog(state, `The Timber Pond dam collapsed \u2014 committed creatures returned safely Home!`);
  }
}
function findBoardUnit(state, uid) {
  return state.players.p1.board.find((u) => u.uid === uid) ?? state.players.p2.board.find((u) => u.uid === uid);
}
function countDependentsOnHost(state, hostUid, excludeChildUid) {
  let count = 0;
  for (const pid of ["p1", "p2"]) {
    for (const u of state.players[pid].board) {
      if (u.uid === excludeChildUid) continue;
      for (const h of u.hostUids) {
        if (h === hostUid) count += 1;
      }
    }
  }
  return count;
}
function getOpenSockets(state, host2, excludeChildUid) {
  if (host2.parasiteFor) return 0;
  if (isPeatUnit(host2)) return 0;
  if (host2.acclimating) return 0;
  if (isFodderUnit(host2)) {
    if (host2.stressed) return 0;
    const used2 = countDependentsOnHost(state, host2.uid, excludeChildUid);
    return Math.max(0, 1 - used2);
  }
  const def = cardDef(host2.defId);
  if (def.kind !== "Plant" && def.kind !== "Prey") return 0;
  const cap = def.supportCapacity ?? 1;
  const used = countDependentsOnHost(state, host2.uid, excludeChildUid);
  return Math.max(0, cap - used);
}
function isHostFeedingUnit(state, host2, dependent, visited = /* @__PURE__ */ new Set()) {
  if (!host2 || isPeatUnit(host2) || host2.parasiteFor) return false;
  if (isFodderUnit(host2)) {
    return !host2.stressed;
  }
  const hostDef = cardDef(host2.defId);
  const depDef = cardDef(dependent.defId);
  if (host2.stressed) {
    if (isWeatheredDef(depDef) && hostDef.kind === "Plant" && (hostDef.aspects.includes("A") || hostDef.aspects.includes("F"))) {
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
  if (unit.isWasteland || unit.parasiteFor) return false;
  const def = cardDef(unit.defId);
  if (def.kind === "Plant") return false;
  if (def.foodReq.kind === "none") return false;
  if (def.kind === "Prey" && hasAdaptation(state, unit.owner, "mycelial_bloom")) {
    const hasHealthyPlant = state.players[unit.owner].board.some(
      (p) => !p.isWasteland && !p.stressed && cardDef(p.defId).kind === "Plant"
    );
    if (hasHealthyPlant) return false;
  }
  if (visited.has(unit.uid)) return false;
  const nextVisited = new Set(visited);
  nextVisited.add(unit.uid);
  const requiredCount = def.foodReq.kind === "invasive_opponent_prey" || def.foodReq.kind === "invasive_opponent_plant" ? 1 : def.foodReq.count;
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
  return !unit.stressed && !unit.parasiteFor && !isOrganismDormant(state, unit);
}
function getPlayerBiomass(state, pid) {
  return state.players[pid].biomass;
}
function canMigrateCreature(state, pid, creature) {
  if (creature.isWasteland || creature.parasiteFor) return { ok: false, reason: "Cannot Migrate" };
  if (creature.stressed) return { ok: false, reason: "Creature is Stressed" };
  if (creature.location.zone !== "home") return { ok: false, reason: "Must be at Home to Migrate" };
  const def = cardDef(creature.defId);
  if (def.kind !== "Prey" && def.kind !== "Predator") return { ok: false, reason: "Only Creatures can Migrate" };
  const isUnanchored = creature.hostUids.length === 0;
  if (!def.keywords.includes("Nomadic") && !isUnanchored) {
    return { ok: false, reason: "Only Nomadic creatures can Migrate sockets" };
  }
  const hosts = findValidHostUids(state, pid, creature.defId, creature.uid);
  if (!hosts) return { ok: false, reason: "No open Healthy Food Socket available" };
  return { ok: true };
}
function hasDisplaceKeyword(def) {
  return def.keywords.includes("Displace") || def.keywords.includes("Apex Displace");
}
function isApexDisplaceCard(def) {
  return def.keywords.includes("Apex Displace");
}
function findDisplaceCandidates(state, pid, defId) {
  const def = cardDef(defId);
  if (!hasDisplaceKeyword(def)) return [];
  if (def.kind !== "Prey" && def.kind !== "Predator") return [];
  const me = state.players[pid];
  return me.board.filter((u) => {
    if (u.isWasteland || u.parasiteFor || u.location.zone !== "home") return false;
    const ud = cardDef(u.defId);
    if (ud.kind !== def.kind) return false;
    return findValidHostUids(state, pid, defId, u.uid) !== null;
  });
}
function findValidHostUids(state, pid, defId, excludeChildUid) {
  const def = cardDef(defId);
  const req = def.foodReq;
  if (req.kind === "none") return [];
  const me = state.players[pid];
  const opp = state.players[otherPlayer(pid)];
  const weathered = isWeatheredDef(def);
  if (req.kind === "invasive_opponent_prey") {
    const oppPrey = opp.board.filter(
      (u) => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Prey" && isOrganismActive(state, u) && getOpenSockets(state, u, excludeChildUid) > 0
    ).sort((a, b) => (cardDef(b.defId).forage ?? 0) - (cardDef(a.defId).forage ?? 0));
    return oppPrey[0] ? [oppPrey[0].uid] : null;
  }
  if (req.kind === "invasive_opponent_plant") {
    const oppPlant = opp.board.filter(
      (u) => !u.isWasteland && !u.parasiteFor && !u.stressed && cardDef(u.defId).kind === "Plant" && getOpenSockets(state, u, excludeChildUid) > 0
    ).sort((a, b) => getOpenSockets(state, b, excludeChildUid) - getOpenSockets(state, a, excludeChildUid));
    return oppPlant[0] ? [oppPlant[0].uid] : null;
  }
  const targetKind = req.kind === "plant" ? "Plant" : "Prey";
  const hostAspects = (u) => targetKind === "Plant" ? getEffectivePlantAspects(state, pid, u) : cardDef(u.defId).aspects;
  const isAnyHealthyHost = (u) => {
    if (u.parasiteFor || isPeatUnit(u)) return false;
    if (isFodderUnit(u)) {
      return targetKind === "Plant" && !u.stressed && getOpenSockets(state, u, excludeChildUid) > 0;
    }
    const ud = cardDef(u.defId);
    if (ud.kind !== targetKind) return false;
    if (getOpenSockets(state, u, excludeChildUid) <= 0) return false;
    if (u.stressed) {
      if (!(weathered && targetKind === "Plant" && (ud.aspects.includes("A") || ud.aspects.includes("F")))) return false;
    } else if (isOrganismDormant(state, u)) {
      return false;
    }
    return true;
  };
  const isAspectCandidate = (u, aspectChoices) => isAnyHealthyHost(u) && hostAspects(u).some((a) => aspectChoices.includes(a));
  if (req.eachAspect && req.eachAspect.length > 0) {
    if (req.count === 1) {
      const dual = me.board.find(
        (u) => isAspectCandidate(u, req.eachAspect) && req.eachAspect.every((a) => hostAspects(u).includes(a))
      );
      if (dual) return [dual.uid];
    }
    const chosen2 = [];
    for (const asp of req.eachAspect) {
      const distinct = me.board.find((u) => !chosen2.includes(u.uid) && isAspectCandidate(u, [asp]));
      if (distinct) {
        chosen2.push(distinct.uid);
        continue;
      }
      const abundant = me.board.find((u) => {
        const picked = chosen2.filter((id) => id === u.uid).length;
        return isAspectCandidate(u, [asp]) && getOpenSockets(state, u, excludeChildUid) - picked > 0;
      });
      if (!abundant) return null;
      chosen2.push(abundant.uid);
    }
    return chosen2.length >= req.count ? chosen2.slice(0, req.count) : null;
  }
  const aspectNeeded = Math.min(req.count, req.aspectCount ?? req.count);
  const neutralNeeded = Math.max(0, req.count - aspectNeeded);
  const chosen = [];
  const pool = [...me.board].sort((a, b) => Number(a.stressed) - Number(b.stressed));
  for (const u of pool) {
    if (chosen.length >= aspectNeeded) break;
    if (!isAspectCandidate(u, req.aspectChoices)) continue;
    chosen.push(u.uid);
  }
  if (chosen.length < aspectNeeded) {
    for (const u of pool) {
      if (chosen.length >= aspectNeeded) break;
      const alreadyPicked = chosen.filter((id) => id === u.uid).length;
      if (isAspectCandidate(u, req.aspectChoices) && getOpenSockets(state, u, excludeChildUid) - alreadyPicked > 0) {
        chosen.push(u.uid);
      }
    }
  }
  if (chosen.length < aspectNeeded) return null;
  if (neutralNeeded > 0) {
    const neutralPool = [...pool].sort((a, b) => {
      const rank = (u) => {
        if (isFodderUnit(u)) return 0;
        if (!hostAspects(u).some((asp) => req.aspectChoices.includes(asp))) return 1;
        return 2;
      };
      return rank(a) - rank(b) || Number(a.stressed) - Number(b.stressed);
    });
    for (const u of neutralPool) {
      if (chosen.length >= req.count) break;
      if (!isAnyHealthyHost(u)) continue;
      if (chosen.includes(u.uid)) continue;
      chosen.push(u.uid);
    }
    if (chosen.length < req.count) {
      for (const u of neutralPool) {
        if (chosen.length >= req.count) break;
        const alreadyPicked = chosen.filter((id) => id === u.uid).length;
        if (isAnyHealthyHost(u) && getOpenSockets(state, u, excludeChildUid) - alreadyPicked > 0) {
          chosen.push(u.uid);
        }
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
  const weathered = isWeatheredDef(def);
  if (req.kind === "invasive_opponent_prey") {
    if (hostUids.length !== 1) return false;
    const h = state.players[oppId].board.find((u) => u.uid === hostUids[0]);
    return Boolean(
      h && !h.isWasteland && !h.parasiteFor && cardDef(h.defId).kind === "Prey" && isOrganismActive(state, h) && getOpenSockets(state, h, excludeChildUid) > 0
    );
  }
  if (req.kind === "invasive_opponent_plant") {
    if (hostUids.length !== 1) return false;
    const h = state.players[oppId].board.find((u) => u.uid === hostUids[0]);
    return Boolean(
      h && !h.isWasteland && !h.parasiteFor && !h.stressed && cardDef(h.defId).kind === "Plant" && getOpenSockets(state, h, excludeChildUid) > 0
    );
  }
  const targetKind = req.kind === "plant" ? "Plant" : "Prey";
  const hostAspects = (u) => targetKind === "Plant" ? getEffectivePlantAspects(state, pid, u) : cardDef(u.defId).aspects;
  const hosts = hostUids.map((id) => state.players[pid].board.find((u) => u.uid === id));
  if (hosts.some((h) => !h)) return false;
  const counts = /* @__PURE__ */ new Map();
  for (const h of hosts) {
    if (isPeatUnit(h) || h.parasiteFor) return false;
    if (isFodderUnit(h)) {
      if (targetKind !== "Plant" || h.stressed) return false;
    } else {
      const hd = cardDef(h.defId);
      if (hd.kind !== targetKind) return false;
      if (h.stressed && !(weathered && targetKind === "Plant" && (hd.aspects.includes("A") || hd.aspects.includes("F")))) return false;
      if (!h.stressed && isOrganismDormant(state, h)) return false;
    }
    const used = (counts.get(h.uid) ?? 0) + 1;
    if (used > getOpenSockets(state, h, excludeChildUid)) return false;
    counts.set(h.uid, used);
  }
  if (req.eachAspect && req.eachAspect.length > 0) {
    if (req.count === 1 && hosts.length === 1) {
      return req.eachAspect.every((a) => hostAspects(hosts[0]).includes(a));
    }
    if (hosts.length < req.eachAspect.length) return false;
    const usedIdx = /* @__PURE__ */ new Set();
    for (const asp of req.eachAspect) {
      const idx = hosts.findIndex((h, i) => !usedIdx.has(i) && hostAspects(h).includes(asp));
      if (idx === -1) return false;
      usedIdx.add(idx);
    }
    return true;
  }
  if (hosts.length !== req.count) return false;
  const aspectNeeded = Math.min(req.count, req.aspectCount ?? req.count);
  const matchingAspectCount = hosts.filter(
    (h) => hostAspects(h).some((a) => req.aspectChoices.includes(a))
  ).length;
  return matchingAspectCount >= aspectNeeded;
}
function getReadyManaSources(player, state) {
  const sources = [];
  for (const a of ["V", "A", "Q", "F", "U", "C"]) {
    const qty = player.bonusMana[a] || 0;
    for (let i = 0; i < qty; i++) {
      sources.push({ kind: "bonus", aspect: a, aspects: a === "C" ? [] : [a], amount: 1, safetyRank: 0 });
    }
  }
  for (const u of player.board) {
    if (u.stressed || u.exerted || u.parasiteFor) continue;
    if (isFodderUnit(u)) {
      continue;
    }
    if (u.isWasteland) {
      sources.push({ kind: "plant", uid: u.uid, aspects: [], amount: 1, safetyRank: 1 });
      continue;
    }
    const def = cardDef(u.defId);
    if (def.kind !== "Plant") continue;
    const hasCuckoo = player.board.some(
      (p) => p.defId === "cuckoo_usurper" && Boolean(p.parasiteFor) && !p.stressed && !p.cuckooTriggeredThisGen && p.hostUids.includes(u.uid)
    );
    const dependents = player.board.filter((d) => !d.parasiteFor && d.hostUids.includes(u.uid));
    const vulnerableDeps = dependents.filter((d) => {
      const dd = cardDef(d.defId);
      if (isWeatheredDef(dd) && (def.aspects.includes("A") || def.aspects.includes("F"))) return false;
      return true;
    });
    let safetyRank = dependents.length === 0 ? 2 : vulnerableDeps.length === 0 ? 3 : 4 + vulnerableDeps.length;
    if (def.canExertAbility) safetyRank += 2;
    if (hasCuckoo) safetyRank += 10;
    if (u.parched) safetyRank += 25;
    sources.push({
      kind: "plant",
      uid: u.uid,
      aspects: getEffectivePlantAspects(state, player.id, u),
      amount: def.manaOutput ?? 1,
      parched: Boolean(u.parched),
      hasCuckoo,
      safetyRank
    });
  }
  return sources;
}
function canSourcesSatisfyPips(sources, aspectPips, anyOfPip) {
  const requirements = aspectPips.map((a) => [a]);
  if (anyOfPip && anyOfPip.length > 0) requirements.push(anyOfPip);
  if (requirements.length === 0) return true;
  const units = [];
  for (const s of sources) {
    for (let k = 0; k < s.amount; k++) {
      units.push({ aspects: s.aspects });
    }
  }
  const used = /* @__PURE__ */ new Set();
  function assign(reqIdx) {
    if (reqIdx === requirements.length) return true;
    const allowed = requirements[reqIdx];
    for (let i = 0; i < units.length; i++) {
      if (used.has(i)) continue;
      if (units[i].aspects.some((a) => allowed.includes(a))) {
        used.add(i);
        if (assign(reqIdx + 1)) return true;
        used.delete(i);
      }
    }
    return false;
  }
  return assign(0);
}
function findManaPayment(player, manaCost, aspectPips, anyOfPip, state, excludePlantUid) {
  if (manaCost <= 0 && aspectPips.length === 0 && !anyOfPip) return [];
  const allSources = getReadyManaSources(player, state);
  const sources = excludePlantUid ? allSources.filter((s) => s.uid !== excludePlantUid) : allSources;
  const units = [];
  sources.forEach((s, idx) => {
    for (let k = 0; k < s.amount; k++) {
      units.push({ sourceIdx: idx, aspects: s.aspects, safetyRank: s.safetyRank });
    }
  });
  if (units.length < manaCost) return null;
  const requirements = aspectPips.map((a) => [a]);
  if (anyOfPip && anyOfPip.length > 0) requirements.push(anyOfPip);
  const usedUnitIdx = /* @__PURE__ */ new Set();
  function assignReq(reqIdx) {
    if (reqIdx === requirements.length) return true;
    const allowed = requirements[reqIdx];
    const order = units.map((u, i) => ({ u, i })).filter(({ u, i }) => !usedUnitIdx.has(i) && u.aspects.some((a) => allowed.includes(a))).sort((a, b) => a.u.safetyRank - b.u.safetyRank || a.u.aspects.length - b.u.aspects.length);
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
    if (a.s.safetyRank !== b.s.safetyRank) return a.s.safetyRank - b.s.safetyRank;
    return a.s.aspects.length - b.s.aspects.length || a.s.amount - b.s.amount;
  });
  for (const { s, idx } of remainingSources) {
    if (paidMana >= manaCost) break;
    chosenSourceIndices.add(idx);
    paidMana += s.amount;
  }
  if (paidMana < manaCost) return null;
  return Array.from(chosenSourceIndices).map((idx) => sources[idx]);
}
function exertPlant(state, plant) {
  plant.exerted = true;
  if (plant.isWasteland) return;
  const ownerBoard = state.players[plant.owner].board;
  for (const parasite of ownerBoard) {
    if (parasite.defId === "cuckoo_usurper" && parasite.parasiteFor && !parasite.stressed && !parasite.cuckooTriggeredThisGen && parasite.hostUids.includes(plant.uid)) {
      parasite.cuckooTriggeredThisGen = true;
      state.players[parasite.parasiteFor].pendingBonusDawnDraw += 1;
      addLog(
        state,
        `Cuckoo Usurper (${state.players[parasite.parasiteFor].name}) taxed ${cardDef(plant.defId).name} (+1 Bonus Dawn Draw)!`
      );
    }
  }
  if (plant.parched) {
    plant.parched = false;
    applyStress(state, plant, "Exerted while Parched", true);
  }
}
function spendManaPayment(state, player, payment, manaCost) {
  let totalPaid = 0;
  let changeAspect = "C";
  for (const src of payment) {
    totalPaid += src.amount;
    if (src.kind === "bonus" && src.aspect) {
      player.bonusMana[src.aspect] = Math.max(0, (player.bonusMana[src.aspect] || 0) - 1);
    } else if (src.kind === "plant" && src.uid) {
      const unit = player.board.find((u) => u.uid === src.uid);
      if (unit) {
        if (src.amount >= 2 && src.aspects.length > 0) {
          changeAspect = src.aspects[0];
        } else if (changeAspect === "C" && src.aspects.length > 0) {
          changeAspect = src.aspects[0];
        }
        exertPlant(state, unit);
      }
    }
  }
  const leftover = Math.max(0, totalPaid - Math.max(0, manaCost));
  if (leftover > 0) {
    player.bonusMana[changeAspect] = (player.bonusMana[changeAspect] || 0) + leftover;
    addLog(state, `${player.name} floated +${leftover}${changeAspect} leftover Energy for this Generation.`);
  }
}
function validateExplicitManaPayment(state, pid, manaCost, aspectPips, anyOfPip, selection) {
  const player = state.players[pid];
  const ready = getReadyManaSources(player, state);
  const chosen = [];
  const seenPlantUids = /* @__PURE__ */ new Set();
  for (const uid of selection.plantUids) {
    if (seenPlantUids.has(uid)) {
      return { ok: false, reason: "Duplicate Plant selected", totalPaid: 0, needed: manaCost, leftoverChange: 0, triggersParched: false, triggersCuckoo: false, sources: [] };
    }
    const src = ready.find((s) => s.kind === "plant" && s.uid === uid);
    if (!src) {
      return { ok: false, reason: "Selected Plant is not Ready", totalPaid: 0, needed: manaCost, leftoverChange: 0, triggersParched: false, triggersCuckoo: false, sources: [] };
    }
    seenPlantUids.add(uid);
    chosen.push(src);
  }
  const bonusAvail = { ...player.bonusMana };
  for (const asp of selection.bonusAspects) {
    if ((bonusAvail[asp] || 0) <= 0) {
      return { ok: false, reason: `No Floating ${asp} Energy available`, totalPaid: 0, needed: manaCost, leftoverChange: 0, triggersParched: false, triggersCuckoo: false, sources: [] };
    }
    bonusAvail[asp] -= 1;
    chosen.push({ kind: "bonus", aspect: asp, aspects: asp === "C" ? [] : [asp], amount: 1, safetyRank: 0 });
  }
  const totalPaid = chosen.reduce((acc, s) => acc + s.amount, 0);
  const triggersParched = chosen.some((s) => Boolean(s.parched));
  const triggersCuckoo = chosen.some((s) => Boolean(s.hasCuckoo));
  const leftoverChange = Math.max(0, totalPaid - manaCost);
  if (totalPaid < manaCost) {
    return {
      ok: false,
      reason: `Select ${manaCost - totalPaid} more Energy (${totalPaid}/${manaCost})`,
      totalPaid,
      needed: manaCost,
      leftoverChange: 0,
      triggersParched,
      triggersCuckoo,
      sources: chosen
    };
  }
  if (!canSourcesSatisfyPips(chosen, aspectPips, anyOfPip)) {
    const reqTxt = [
      ...aspectPips,
      ...anyOfPip && anyOfPip.length > 0 ? [`(${anyOfPip.join("/")})`] : []
    ].join("");
    return {
      ok: false,
      reason: `Missing Aspect pip(s): ${reqTxt}`,
      totalPaid,
      needed: manaCost,
      leftoverChange,
      triggersParched,
      triggersCuckoo,
      sources: chosen
    };
  }
  return { ok: true, totalPaid, needed: manaCost, leftoverChange, triggersParched, triggersCuckoo, sources: chosen };
}
function resolveManaPayment(state, pid, manaCost, aspectPips, anyOfPip, explicit) {
  if (manaCost <= 0 && aspectPips.length === 0 && !anyOfPip) return [];
  if (explicit) {
    const check = validateExplicitManaPayment(state, pid, manaCost, aspectPips, anyOfPip, explicit);
    if (!check.ok) throw new Error(check.reason || "Invalid Energy selection");
    return check.sources;
  }
  const auto = findManaPayment(state.players[pid], manaCost, aspectPips, anyOfPip, state);
  if (!auto) throw new Error("Insufficient Energy");
  return auto;
}
function canSatisfyPlayPrereq(state, pid, def) {
  const player = state.players[pid];
  const prereq = def.playPrereq;
  if (prereq.kind === "none") return true;
  if (prereq.kind === "min_healthy_plants") {
    const count = player.board.filter(
      (u) => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Plant" && !u.stressed
    ).length;
    return count >= prereq.count;
  }
  if (prereq.kind === "min_healthy_prey") {
    const count = player.board.filter(
      (u) => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Prey" && isOrganismActive(state, u)
    ).length;
    return count >= prereq.count;
  }
  if (prereq.kind === "healthy_creature") {
    return player.board.some((u) => {
      if (u.isWasteland || u.parasiteFor || !isOrganismActive(state, u)) return false;
      const d = cardDef(u.defId);
      const kindMatch = prereq.creatureKind === "Any" ? d.kind === "Prey" || d.kind === "Predator" : d.kind === prereq.creatureKind;
      return kindMatch && d.aspects.some((a) => prereq.aspects.includes(a));
    });
  }
  return true;
}
function canPlayCard(state, pid, handIndex, altExertUid, decomposeUid) {
  if (state.phase !== "daylight") return { ok: false, reason: "Not Daylight phase" };
  if (state.activePlayer !== pid) return { ok: false, reason: "Wait for your turn" };
  const player = state.players[pid];
  const opp = state.players[otherPlayer(pid)];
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
  if (def.id === "crushing_depth" && decomposeUid) {
    const sac = player.board.find(
      (u) => u.uid === decomposeUid && !u.isWasteland && !u.parasiteFor && u.location.zone === "home" && (cardDef(u.defId).kind === "Prey" || cardDef(u.defId).kind === "Predator")
    );
    if (!sac) return { ok: false, reason: "Invalid creature to Decompose" };
    effectiveManaCost = Math.max(0, effectiveManaCost - 2);
  } else if (def.altExertCost) {
    const hasEligible = player.board.some(
      (u) => !u.isWasteland && !u.parasiteFor && isOrganismActive(state, u) && !u.exerted && !u.acclimating && cardDef(u.defId).kind === def.altExertCost.creatureKind && cardDef(u.defId).aspects.some((a) => def.altExertCost.aspects.includes(a)) && (!altExertUid || u.uid === altExertUid)
    );
    if (def.altExertCost.mandatory && !hasEligible) {
      return { ok: false, reason: `Needs Ready ${def.altExertCost.aspects.join("/")} ${def.altExertCost.creatureKind}` };
    }
    if (altExertUid && hasEligible) {
      effectiveManaCost = Math.max(0, effectiveManaCost - def.altExertCost.discount);
    }
  }
  const payment = findManaPayment(player, effectiveManaCost, def.aspectPips, def.anyOfPip, state);
  if (!payment) return { ok: false, reason: `Need ${effectiveManaCost} Energy (${def.aspectPips.join("") || "any"})` };
  if (def.kind === "Prey" || def.kind === "Predator") {
    if (isApexDisplaceCard(def)) {
      const displaceCands = findDisplaceCandidates(state, pid, defId);
      if (displaceCands.length === 0) {
        return { ok: false, reason: `Apex Displace: need a friendly ${def.kind} to Displace (${def.reqLabel})` };
      }
    } else {
      const hosts = findValidHostUids(state, pid, defId);
      const displaceCands = hasDisplaceKeyword(def) ? findDisplaceCandidates(state, pid, defId) : [];
      if (!hosts && displaceCands.length === 0) {
        return { ok: false, reason: `No open Food Socket (${def.reqLabel})` };
      }
    }
  }
  if (def.id === "flash_heat" || def.id === "wildfire_regrowth") {
    const healthyPlants = player.board.filter((u) => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Plant" && !u.stressed);
    if (healthyPlants.length === 0) return { ok: false, reason: "Need a Healthy Plant to Stress" };
  }
  if (def.id === "glacier_seal") {
    const hasUnlocked = state.activeNiches.some((id) => !isNicheLocked(state, id));
    if (!hasUnlocked) return { ok: false, reason: "No unlocked active Niche to Seal" };
  }
  if (def.id === "snap_freeze") {
    const hasOppPlant = opp.board.some((u) => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Plant" && !u.stressed);
    if (!hasOppPlant) {
      return { ok: false, reason: "Need a rival Healthy Plant to Parch" };
    }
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
  if (isPolarBlizzardActive(state) && !isWeatheredDef(def)) {
    return { ok: false, reason: "Blocked by Polar Blizzard" };
  }
  if (!def.keywords.includes("Ambush")) return { ok: false, reason: "Card does not have Ambush" };
  const payment = findManaPayment(player, def.manaCost, def.aspectPips, def.anyOfPip, state);
  if (!payment) return { ok: false, reason: `Need ${def.manaCost} Energy` };
  const hosts = findValidHostUids(state, pid, defId);
  if (!hosts) {
    return {
      ok: false,
      reason: `Needs open ${def.foodReq.kind === "prey" ? "Prey" : "Plant"} socket(s) to dock Ambush`
    };
  }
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
function spawnFodderOnBoard(state, owner) {
  const fodder = {
    uid: makeUid("fodder_patch", state),
    defId: "fodder_patch",
    owner,
    hostUids: [],
    isWasteland: true,
    pitchKind: "fodder",
    stressed: false,
    exerted: false,
    acclimating: false,
    tempForage: 0,
    tempThreat: 0,
    location: { zone: "home" }
  };
  state.players[owner].board.push(fodder);
  return fodder;
}
function killCreatureToFodder(state, boardOwner, uid, reason) {
  const board = state.players[boardOwner].board;
  const idx = board.findIndex((u) => u.uid === uid);
  if (idx === -1) return null;
  const [dying] = board.splice(idx, 1);
  const def = cardDef(dying.defId);
  const realOwner = dying.parasiteFor ?? boardOwner;
  purgeParasitesOnHost(state, boardOwner, uid, `${def.name} died`);
  for (const dep of board) {
    if (dep.hostUids.includes(uid)) {
      dep.hostUids = dep.hostUids.filter((id) => id !== uid);
      if (dep.location.zone !== "home" && isOrganismDormant(state, dep)) {
        dep.location = { zone: "home" };
        dep.faceDown = false;
      }
    }
  }
  spawnFodderOnBoard(state, realOwner);
  syncConstructedNiches(state);
  addLog(state, `\u{1F480} ${def.name} (${state.players[realOwner].name}) died (${reason}) \u2192 flipped into Fodder (0E \xB7 1\u25C7)!`);
  return dying;
}
function purgeParasitesOnHost(state, hostOwner, hostUid, reason) {
  const board = state.players[hostOwner].board;
  const detachedNames = [];
  for (let i = board.length - 1; i >= 0; i--) {
    const p = board[i];
    if (p.parasiteFor && p.hostUids.includes(hostUid)) {
      board.splice(i, 1);
      const pDef = cardDef(p.defId);
      spawnFodderOnBoard(state, p.parasiteFor);
      detachedNames.push(pDef.name);
      addLog(state, `\u{1F480} ${pDef.name} starved (${reason}) \u2192 flipped into Fodder on ${state.players[p.parasiteFor].name}'s board!`);
    }
  }
  return detachedNames;
}
function cleanseOneOrganism(state, pid) {
  const p = state.players[pid];
  const stressedList = p.board.filter((u) => !u.parasiteFor && u.stressed).sort((a, b) => {
    const rank = (u) => cardDef(u.defId).kind === "Predator" ? 0 : cardDef(u.defId).kind === "Prey" ? 1 : 2;
    return rank(a) - rank(b);
  });
  if (stressedList[0]) {
    stressedList[0].stressed = false;
    stressedList[0].duskStressedSkipNextDawn = false;
    syncConstructedNiches(state);
    return `Cleansed ${cardDef(stressedList[0].defId).name}`;
  }
  const parasiteIdx = p.board.findIndex((u) => Boolean(u.parasiteFor));
  if (parasiteIdx !== -1) {
    const [par] = p.board.splice(parasiteIdx, 1);
    const pDef = cardDef(par.defId);
    if (par.parasiteFor && !pDef.isToken) {
      state.players[par.parasiteFor].discardPile.push(par.defId);
    }
    return `Purged ${pDef.name}`;
  }
  return null;
}
function parchPlant(state, plant, reason) {
  if (plant.stressed || plant.isWasteland || plant.parasiteFor) {
    return { stressedNow: false, parchedArmed: false, weatheredBlocked: false };
  }
  const def = cardDef(plant.defId);
  if (isWeatheredDef(def)) {
    addLog(state, `${def.name} (${state.players[plant.owner].name}) resisted ${reason} (Weathered)!`);
    return { stressedNow: false, parchedArmed: false, weatheredBlocked: true };
  }
  if (plant.exerted) {
    const res = applyStressDetailed(state, plant, `${reason} (Exerted)`, true);
    return { stressedNow: res.applied, parchedArmed: false, weatheredBlocked: false };
  }
  plant.parched = true;
  addLog(state, `${def.name} (${state.players[plant.owner].name}) became Parched (${reason} \u2014 Stresses if Exerted this Gen)!`);
  return { stressedNow: false, parchedArmed: true, weatheredBlocked: false };
}
function applyStressDetailed(state, unit, reason, isDaylight = true) {
  if (unit.isWasteland || unit.parasiteFor) return { applied: false, diedToFodder: false };
  const def = cardDef(unit.defId);
  if (unit.stressed) {
    if (def.kind === "Plant") return { applied: false, diedToFodder: false };
    killCreatureToFodder(state, unit.owner, unit.uid, `Double-Stress: ${reason}`);
    return { applied: true, diedToFodder: true };
  }
  unit.stressed = true;
  unit.exerted = false;
  unit.parched = false;
  if (!isDaylight && def.kind !== "Plant") {
    unit.duskStressedSkipNextDawn = true;
  }
  if (isDaylight && unit.location.zone !== "home") {
    unit.location = { zone: "home" };
    unit.faceDown = false;
  }
  purgeParasitesOnHost(state, unit.owner, unit.uid, `${def.name} became Stressed`);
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
    syncConstructedNiches(state);
  }
  if (isDaylight && unit.defId === "prickly_pear") {
    state.players[unit.owner].bonusMana.A += 1;
    addLog(state, `Prickly Pear Cluster triggered (+1 Arid Energy) when Stressed!`);
  }
  if (isDaylight && def.kind !== "Plant") {
    const rival = state.players[otherPlayer(unit.owner)];
    for (const plant of rival.board) {
      if (plant.defId === "venus_flytrap" && !plant.stressed && !plant.flytrapTriggeredThisGen) {
        plant.flytrapTriggeredThisGen = true;
        rival.bonusMana.C += 1;
        addLog(state, `Venus Flytrap (${rival.name}) digested Stressed rival ${def.name} (+1C Energy)!`);
      }
    }
  }
  addLog(state, `${def.name} (${state.players[unit.owner].name}) became Stressed (${reason}).`);
  return { applied: true, diedToFodder: false };
}
function applyStress(state, unit, reason, isDaylight = true) {
  return applyStressDetailed(state, unit, reason, isDaylight).applied;
}
function getSlotOccupants(state, nicheId, slotId) {
  const all = [...state.players.p1.board, ...state.players.p2.board];
  return all.filter(
    (u) => !u.stressed && !u.parasiteFor && u.location.zone === "niche" && u.location.nicheId === nicheId && u.location.slotId === slotId
  );
}
function hasPredatorInNiche(state, pid, nicheId) {
  return state.players[pid].board.some(
    (u) => !u.stressed && !u.isWasteland && !u.parasiteFor && u.location.zone === "niche" && u.location.nicheId === nicheId && cardDef(u.defId).kind === "Predator"
  );
}
function canCommitToSlot(state, pid, creature, niche, slot) {
  if (creature.isWasteland) return { ok: false, reason: "Wastelands cannot Contest" };
  if (creature.parasiteFor) return { ok: false, reason: "Parasites cannot Contest Niches" };
  const def = cardDef(creature.defId);
  if (creature.stressed) return { ok: false, reason: "Creature is Stressed" };
  if (creature.acclimating) return { ok: false, reason: "Acclimating (enters ready next Dawn)" };
  if (isOrganismDormant(state, creature)) return { ok: false, reason: "Food Link snapped (Dormant)" };
  if (def.kind !== "Prey" && def.kind !== "Predator") return { ok: false, reason: "Only Creatures can Contest" };
  if (creature.location.zone !== "home") return { ok: false, reason: "Already Committed" };
  if (isNicheLocked(state, niche.id)) return { ok: false, reason: "Niche is Sealed by Glacier Seal" };
  if (isSlotLocked(state, niche.id, slot.id)) return { ok: false, reason: "Slot is Frozen by Snap Freeze" };
  if (def.kind === "Predator" && !def.keywords.includes("Pack") && hasPredatorInNiche(state, pid, niche.id)) {
    return { ok: false, reason: "Territorial limit: max 1 Predator per Niche (unless Pack)" };
  }
  if (slot.role !== "Any" && slot.role !== def.kind) {
    return { ok: false, reason: `Slot requires ${slot.role}` };
  }
  const occupants = getSlotOccupants(state, niche.id, slot.id);
  if (occupants.length >= slot.max) {
    return { ok: false, reason: "Named Slot is locked" };
  }
  return { ok: true };
}
function canAmbushIntoSlot(state, defId, niche, slot, pid) {
  const def = cardDef(defId);
  if (isPolarBlizzardActive(state) && !isWeatheredDef(def)) {
    return { ok: false, reason: "Blocked by Polar Blizzard" };
  }
  if (isNicheLocked(state, niche.id)) return { ok: false, reason: "Niche is Sealed by Glacier Seal" };
  if (isSlotLocked(state, niche.id, slot.id)) return { ok: false, reason: "Slot is Frozen by Snap Freeze" };
  if (pid && def.kind === "Predator" && !def.keywords.includes("Pack") && hasPredatorInNiche(state, pid, niche.id)) {
    return { ok: false, reason: "Territorial limit: max 1 Predator per Niche (unless Pack)" };
  }
  if (slot.role !== "Any" && slot.role !== def.kind) {
    return { ok: false, reason: `Slot requires ${slot.role}` };
  }
  const occupants = getSlotOccupants(state, niche.id, slot.id);
  if (occupants.length >= slot.max) {
    return { ok: false, reason: "Named Slot is locked" };
  }
  return { ok: true };
}
function getEffectiveSlotForageBonus(state, slot, def, rivalHasArcherfish) {
  if (!slot || def.kind !== "Prey") return 0;
  if (isPolarBlizzardActive(state) && !isWeatheredDef(def) || rivalHasArcherfish) return 0;
  let bonus = slot.bonusForage ?? 0;
  if (slot.aspectBonusForage && def.aspects.some((a) => slot.aspectBonusForage.aspects.includes(a))) {
    bonus += slot.aspectBonusForage.bonus;
  }
  return bonus;
}
function getEffectiveSlotThreatBonus(state, slot, def) {
  if (!slot || def.kind !== "Predator") return 0;
  if (isPolarBlizzardActive(state) && !isWeatheredDef(def)) return 0;
  return slot.bonusThreat ?? 0;
}
function getLampreyPenalty(state, owner, preyUid) {
  return state.players[owner].board.filter(
    (p) => p.defId === "sea_lamprey" && Boolean(p.parasiteFor) && !p.stressed && p.hostUids.includes(preyUid)
  ).length;
}
function getGorgeValue(def) {
  if (def.keywords.includes("Gorge 2")) return 2;
  if (def.keywords.includes("Gorge 1")) return 1;
  return 0;
}
function computeNichePoolSplit(pool, p1Forage, p2Forage) {
  const f1 = Math.max(0, p1Forage);
  const f2 = Math.max(0, p2Forage);
  const poolHarvest = { p1: 0, p2: 0 };
  const marginSweep = { p1: 0, p2: 0 };
  const sharedGrazing = { p1: 0, p2: 0 };
  if (f1 === 0 && f2 === 0) {
    return { winner: null, margin: 0, poolHarvest, marginSweep, sharedGrazing, unharvestedPool: pool };
  }
  if (f1 === f2) {
    const each = Math.min(f1, Math.floor(pool / 2));
    sharedGrazing.p1 = each;
    sharedGrazing.p2 = each;
    poolHarvest.p1 = each;
    poolHarvest.p2 = each;
    return {
      winner: null,
      margin: 0,
      poolHarvest,
      marginSweep,
      sharedGrazing,
      unharvestedPool: Math.max(0, pool - each * 2)
    };
  }
  const wPid = f1 > f2 ? "p1" : "p2";
  const lPid = otherPlayer(wPid);
  const fW = wPid === "p1" ? f1 : f2;
  const fL = lPid === "p1" ? f1 : f2;
  const margin = fW - fL;
  let rem = pool;
  const sweep = Math.min(rem, margin, fW);
  marginSweep[wPid] = sweep;
  poolHarvest[wPid] += sweep;
  rem -= sweep;
  while (rem > 0) {
    let dealt = false;
    if (rem > 0 && poolHarvest[wPid] < fW) {
      sharedGrazing[wPid] += 1;
      poolHarvest[wPid] += 1;
      rem -= 1;
      dealt = true;
    }
    if (rem > 0 && poolHarvest[lPid] < fL) {
      sharedGrazing[lPid] += 1;
      poolHarvest[lPid] += 1;
      rem -= 1;
      dealt = true;
    }
    if (!dealt) break;
  }
  return {
    winner: wPid,
    margin,
    poolHarvest,
    marginSweep,
    sharedGrazing,
    unharvestedPool: rem
  };
}
function evaluateNiche(state, nicheId, revealHidden) {
  const niche = NICHES[nicheId];
  const scores = {
    p1: {
      forage: 0,
      threat: 0,
      unshieldedThreat: 0,
      effectiveForage: 0,
      overwhelmed: false,
      overwhelmedPreyCount: 0,
      preyBreakdowns: {},
      unitUids: [],
      poolHarvest: 0,
      marginSweepBio: 0,
      sharedGrazingBio: 0,
      gorgeBio: 0,
      scavengeBio: 0
    },
    p2: {
      forage: 0,
      threat: 0,
      unshieldedThreat: 0,
      effectiveForage: 0,
      overwhelmed: false,
      overwhelmedPreyCount: 0,
      preyBreakdowns: {},
      unitUids: [],
      poolHarvest: 0,
      marginSweepBio: 0,
      sharedGrazingBio: 0,
      gorgeBio: 0,
      scavengeBio: 0
    }
  };
  const droughtActiveBy = {
    p1: state.activeWeather.some((w) => w.defId === "scorching_drought" && w.owner === "p1"),
    p2: state.activeWeather.some((w) => w.defId === "scorching_drought" && w.owner === "p2")
  };
  const monsoonActiveBy = {
    p1: state.activeWeather.some((w) => w.defId === "monsoon_flood" && w.owner === "p1"),
    p2: state.activeWeather.some((w) => w.defId === "monsoon_flood" && w.owner === "p2")
  };
  const visibleInNiche = { p1: [], p2: [] };
  for (const pid of ["p1", "p2"]) {
    for (const u of state.players[pid].board) {
      if (u.stressed || u.parasiteFor || u.location.zone !== "niche" || u.location.nicheId !== nicheId) continue;
      scores[pid].unitUids.push(u.uid);
      if (u.faceDown && !revealHidden) continue;
      visibleInNiche[pid].push(u);
    }
  }
  const hasArcherfish = {
    p1: visibleInNiche.p1.some((u) => u.defId === "archerfish"),
    p2: visibleInNiche.p2.some((u) => u.defId === "archerfish")
  };
  const preyCount = {
    p1: visibleInNiche.p1.filter((u) => cardDef(u.defId).kind === "Prey").length,
    p2: visibleInNiche.p2.filter((u) => cardDef(u.defId).kind === "Prey").length
  };
  const defensiveShield = { p1: 0, p2: 0 };
  const scareReduction = { p1: 0, p2: 0 };
  const preyRawList = {
    p1: [],
    p2: []
  };
  for (const pid of ["p1", "p2"]) {
    const opp = otherPlayer(pid);
    for (const u of visibleInNiche[pid]) {
      const def = cardDef(u.defId);
      const slot = niche.slots.find((s) => s.id === u.location.slotId);
      const slotF = getEffectiveSlotForageBonus(state, slot, def, hasArcherfish[opp]);
      const slotT = getEffectiveSlotThreatBonus(state, slot, def);
      const weatherF = droughtActiveBy[pid] && def.kind === "Prey" && def.aspects.includes("A") ? 1 : 0;
      const lampreyPenalty = def.kind === "Prey" ? getLampreyPenalty(state, pid, u.uid) : 0;
      const rawF = Math.max(0, (def.forage ?? 0) + u.tempForage + slotF + weatherF - lampreyPenalty);
      let t = (def.threat ?? 0) + u.tempThreat + slotT;
      if (u.doubleThreatThisDusk) t *= 2;
      if (def.kind === "Prey") {
        const immune = Boolean(slot?.immuneToScare || u.defId === "axolotl_matriarch");
        preyRawList[pid].push({ uid: u.uid, defId: u.defId, rawForage: rawF, immuneToScare: immune, braced: getBracedValue(u) });
        scores[pid].forage += rawF;
        if (def.defensiveThreat) {
          defensiveShield[pid] += def.defensiveThreat;
        }
        if (u.defId === "musk_ox_phalanx") {
          scareReduction[pid] += 1;
        }
      }
      scores[pid].threat += Math.max(0, t);
    }
  }
  for (const pid of ["p1", "p2"]) {
    const opp = otherPlayer(pid);
    const breakthrough = Math.max(
      0,
      scores[opp].threat - scores[pid].threat - defensiveShield[pid] - scareReduction[pid]
    );
    scores[pid].unshieldedThreat = breakthrough;
    let effSum = 0;
    let overwhelmedCount = 0;
    for (const item of preyRawList[pid]) {
      const monsoonDrop = monsoonActiveBy[pid] && item.rawForage >= 3 ? 1 : 0;
      const preBracedScare = item.immuneToScare ? 0 : Math.max(0, breakthrough - monsoonDrop);
      const bracedBlocked = item.immuneToScare ? 0 : Math.min(preBracedScare, item.braced);
      const scareApplied = Math.max(0, preBracedScare - bracedBlocked);
      const effF = Math.max(0, item.rawForage - scareApplied);
      const isOverwhelmed = !item.immuneToScare && item.rawForage > 0 && effF === 0;
      scores[pid].preyBreakdowns[item.uid] = {
        uid: item.uid,
        rawForage: item.rawForage,
        effectiveForage: effF,
        scareApplied,
        overwhelmed: isOverwhelmed,
        immuneToScare: item.immuneToScare,
        ...bracedBlocked > 0 ? { bracedBlocked } : {}
      };
      effSum += effF;
      if (isOverwhelmed) overwhelmedCount += 1;
    }
    scores[pid].effectiveForage = effSum;
    scores[pid].overwhelmedPreyCount = overwhelmedCount;
    scores[pid].overwhelmed = overwhelmedCount > 0;
  }
  const split = computeNichePoolSplit(niche.biomassPool, scores.p1.effectiveForage, scores.p2.effectiveForage);
  for (const pid of ["p1", "p2"]) {
    scores[pid].poolHarvest = split.poolHarvest[pid];
    scores[pid].marginSweepBio = split.marginSweep[pid];
    scores[pid].sharedGrazingBio = split.sharedGrazing[pid];
    for (const item of preyRawList[pid]) {
      const bd = scores[pid].preyBreakdowns[item.uid];
      if (!bd || bd.effectiveForage <= 0) continue;
      const def = cardDef(item.defId);
      if (split.winner === pid) {
        scores[pid].gorgeBio += getGorgeValue(def);
      } else if (def.keywords.includes("Scavenge")) {
        scores[pid].scavengeBio += 1;
      }
    }
  }
  return {
    nicheId,
    p1: scores.p1,
    p2: scores.p2,
    winner: split.winner,
    margin: split.margin,
    unharvestedPool: split.unharvestedPool
  };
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
  return state.players[pid].board.filter((u) => !u.stressed && !u.parasiteFor && u.location.zone === "drift");
}
function collectShelteredUids(state) {
  const uids = /* @__PURE__ */ new Set();
  for (const pid of ["p1", "p2"]) {
    for (const u of state.players[pid].board) {
      if (!u.isWasteland && !u.parasiteFor && !u.stressed && !isOrganismDormant(state, u) && u.location.zone === "home" && (cardDef(u.defId).kind === "Prey" || cardDef(u.defId).kind === "Predator")) {
        uids.add(u.uid);
      }
    }
  }
  return uids;
}
function countShelteredCreatures(state, pid) {
  return state.players[pid].board.filter(
    (u) => !u.isWasteland && !u.parasiteFor && !u.stressed && !isOrganismDormant(state, u) && u.location.zone === "home" && (cardDef(u.defId).kind === "Prey" || cardDef(u.defId).kind === "Predator")
  ).length;
}
function beginDuskOrResolve(state) {
  if (state.activeNiches.length === 0) {
    const startP1 = state.players.p1.biomass;
    const startP2 = state.players.p2.biomass;
    const sheltered = {
      p1: countShelteredCreatures(state, "p1"),
      p2: countShelteredCreatures(state, "p2")
    };
    const shelteredUids = collectShelteredUids(state);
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
    runCensusAndAdvanceDawn(state, report, startP1, startP2, sheltered, shelteredUids);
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
function applyDuskStressWithAdaptations(state, unit, reason, biomassGains) {
  const hit = applyStress(state, unit, reason, false);
  if (!hit) return false;
  const def = cardDef(unit.defId);
  if (def.kind === "Prey" || def.kind === "Predator") {
    const rival = otherPlayer(unit.owner);
    const cordycepsCopies = (state.activeAdaptations ?? []).filter(
      (a) => a.owner === rival && a.defId === "cordyceps_bloom"
    );
    for (const _copy of cordycepsCopies) {
      awardBiomass(state, rival, 1, "Cordyceps Bloom Adaptation", biomassGains);
      state.players[rival].pendingBonusDawnMana = (state.players[rival].pendingBonusDawnMana ?? 0) + 1;
    }
  }
  return true;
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
  const monsoonActiveBy = {
    p1: state.activeWeather.some((w) => w.defId === "monsoon_flood" && w.owner === "p1"),
    p2: state.activeWeather.some((w) => w.defId === "monsoon_flood" && w.owner === "p2")
  };
  const nichePreSteps = {};
  const nicheUnitsMap = {};
  for (const nicheId of state.activeNiches) {
    const niche = NICHES[nicheId];
    nichePreSteps[nicheId] = [];
    nicheUnitsMap[nicheId] = { p1: [], p2: [] };
    for (const pid of ["p1", "p2"]) {
      for (const u of state.players[pid].board) {
        if (u.stressed || u.parasiteFor || u.location.zone !== "niche" || u.location.nicheId !== nicheId) continue;
        const def = cardDef(u.defId);
        if (def.kind !== "Prey" && def.kind !== "Predator") continue;
        const slot = niche.slots.find((s) => s.id === u.location.slotId);
        const weatherF = droughtActiveBy[pid] && def.kind === "Prey" && def.aspects.includes("A") ? 1 : 0;
        const slotF = getEffectiveSlotForageBonus(state, slot, def, false);
        const slotT = getEffectiveSlotThreatBonus(state, slot, def);
        const lampreyPen = def.kind === "Prey" ? getLampreyPenalty(state, pid, u.uid) : 0;
        const initF = def.kind === "Prey" ? Math.max(0, (def.forage ?? 0) + u.tempForage + slotF + weatherF - lampreyPen) : 0;
        const initT = def.kind === "Predator" ? Math.max(0, ((def.threat ?? 0) + u.tempThreat + slotT) * (u.doubleThreatThisDusk ? 2 : 1)) : 0;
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
          (x) => !x.stressed && x.location.zone === "niche" && x.location.nicheId === nicheId && cardDef(x.defId).kind === "Predator" && (cardDef(x.defId).threat ?? 0) + x.tempThreat <= 3
        );
        if (oppPreds[0]) {
          targetUid = oppPreds[0].uid;
          targetDefId = oppPreds[0].defId;
          targetOwner = opp;
          if (applyDuskStressWithAdaptations(state, oppPreds[0], "Giant Squid Dusk Ambush", biomassGains)) {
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
        for (const u of [...state.players[pid].board]) {
          if (u.stressed || u.location.zone !== "niche") continue;
          const def = cardDef(u.defId);
          if (def.kind !== "Prey" || def.aspects.includes("A") || isWeatheredDef(def)) continue;
          const nicheId = u.location.nicheId;
          const slot = NICHES[nicheId].slots.find((s) => s.id === u.location.slotId);
          if (slot?.protected) continue;
          if ((def.forage ?? 0) + u.tempForage <= 2) {
            if (applyDuskStressWithAdaptations(state, u, "Sandstorm", biomassGains)) {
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
    const preyTotalForageByUid = /* @__PURE__ */ new Map();
    for (const pid of ["p1", "p2"]) {
      for (const u of state.players[pid].board) {
        if (u.stressed || u.parasiteFor || u.location.zone !== "niche" || u.location.nicheId !== nicheId) continue;
        const def = cardDef(u.defId);
        if (def.kind === "Prey") activePreyBySide[pid].push(u);
        else if (def.kind === "Predator") activePredsBySide[pid].push(u);
      }
    }
    const hasArcherfish = {
      p1: activePredsBySide.p1.some((u) => u.defId === "archerfish"),
      p2: activePredsBySide.p2.some((u) => u.defId === "archerfish")
    };
    for (const pid of ["p1", "p2"]) {
      const opp = otherPlayer(pid);
      for (const u of [...activePreyBySide[pid], ...activePredsBySide[pid]]) {
        const def = cardDef(u.defId);
        const slot = niche.slots.find((s) => s.id === u.location.slotId);
        const slotF = getEffectiveSlotForageBonus(state, slot, def, hasArcherfish[opp]);
        const slotT = getEffectiveSlotThreatBonus(state, slot, def);
        const weatherF = droughtActiveBy[pid] && def.kind === "Prey" && def.aspects.includes("A") ? 1 : 0;
        const lampreyPen = def.kind === "Prey" ? getLampreyPenalty(state, pid, u.uid) : 0;
        const f = def.kind === "Prey" ? Math.max(0, (def.forage ?? 0) + u.tempForage + slotF + weatherF - lampreyPen) : 0;
        const t = def.kind === "Predator" ? Math.max(0, ((def.threat ?? 0) + u.tempThreat + slotT) * (u.doubleThreatThisDusk ? 2 : 1)) : 0;
        const existing = sideUnits[pid].find((s) => s.uid === u.uid);
        if (existing) {
          existing.forage = f;
          existing.threat = t;
        }
        if (def.kind === "Prey") {
          preyTotalForageByUid.set(u.uid, f);
          if (slot?.immuneToScare || u.defId === "axolotl_matriarch") {
            immuneForageBySide[pid] += f;
          }
        }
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
        const slotBonus = getEffectiveSlotThreatBonus(state, slot, def);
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
      const p1Canceled = Math.max(0, evalRes.p1.threat - evalRes.p2.unshieldedThreat);
      const p2Canceled = Math.max(0, evalRes.p2.threat - evalRes.p1.unshieldedThreat);
      let clashStress;
      if (evalRes.p1.threat !== evalRes.p2.threat) {
        const clashWinner = evalRes.p1.threat > evalRes.p2.threat ? "p1" : "p2";
        const clashLoser = otherPlayer(clashWinner);
        const margin = Math.abs(evalRes.p1.threat - evalRes.p2.threat);
        const loserPred = activePredsBySide[clashLoser][0];
        if (loserPred) {
          const hasSnowLeopard = activePredsBySide[clashWinner].some((p) => p.defId === "snow_leopard");
          const hasOrcaDominance = margin >= 2 && activePredsBySide[clashWinner].some((p) => p.defId === "orca_pod");
          if (hasSnowLeopard || hasOrcaDominance) {
            const reason = hasSnowLeopard ? "Snow Leopard Clash Dominance!" : "Orca Pod Apex Clash (2+T)!";
            const hit = applyDuskStressWithAdaptations(state, loserPred, reason, biomassGains);
            const summary = sideUnits[clashLoser].find((s) => s.uid === loserPred.uid);
            if (summary && hit) {
              summary.stressedAfter = true;
              summary.stressReason = "Clash Defeat!";
            }
            clashStress = {
              attacker: clashWinner,
              defender: clashLoser,
              targetUid: loserPred.uid,
              targetName: cardDef(loserPred.defId).name,
              stressed: hit,
              hardyBlocked: !hit,
              reason
            };
          }
        }
      }
      combatSteps.push({
        type: "predator_clash",
        p1Threat: evalRes.p1.threat,
        p2Threat: evalRes.p2.threat,
        canceledThreat: Math.max(p1Canceled, p2Canceled),
        p1Unshielded: evalRes.p2.unshieldedThreat,
        p2Unshielded: evalRes.p1.unshieldedThreat,
        clashStress
      });
    }
    const bountyNotes = [];
    const huntBioEarned = { p1: 0, p2: 0 };
    for (const attacker of turnOrder) {
      const defender = otherPlayer(attacker);
      const scareAmount = evalRes[defender].unshieldedThreat;
      const defPrey = activePreyBySide[defender];
      if (scareAmount > 0 && defPrey.length > 0) {
        const affectedPrey = defPrey.map((u) => {
          const def = cardDef(u.defId);
          const bd = evalRes[defender].preyBreakdowns[u.uid];
          const rawF = bd?.rawForage ?? (preyTotalForageByUid.get(u.uid) ?? 0);
          const effF = bd?.effectiveForage ?? rawF;
          return {
            uid: u.uid,
            defId: u.defId,
            name: def.name,
            forageBefore: rawF,
            forageAfter: effF,
            overwhelmed: Boolean(bd?.overwhelmed),
            immune: Boolean(bd?.immuneToScare),
            ...bd?.bracedBlocked ? { bracedBlocked: bd.bracedBlocked } : {}
          };
        });
        combatSteps.push({
          type: "scare_strike",
          attacker,
          defender,
          scareAmount,
          forageBefore: evalRes[defender].forage,
          forageAfter: evalRes[defender].effectiveForage,
          immuneForage: immuneForageBySide[defender],
          overwhelmed: evalRes[defender].overwhelmed,
          affectedPrey
        });
      }
      const hasJellyShield = state.players[defender].board.some(
        (u) => !u.stressed && u.defId === "bioluminescent_jelly" && u.location.zone === "niche" && u.location.nicheId === nicheId
      );
      const muskOxUnit = state.players[defender].board.find(
        (u) => !u.stressed && u.defId === "musk_ox_phalanx" && u.location.zone === "niche" && u.location.nicheId === nicheId
      );
      const attackerHasArcticFox = activePredsBySide[attacker].some((p) => p.defId === "arctic_fox");
      let overwhelmedCount = 0;
      for (const u of defPrey) {
        const bd = evalRes[defender].preyBreakdowns[u.uid];
        if (!bd || !bd.overwhelmed) continue;
        const def = cardDef(u.defId);
        const slot = niche.slots.find((s) => s.id === u.location.slotId);
        if (slot?.immuneToScare || u.defId === "axolotl_matriarch") continue;
        if (slot?.protected && !attackerHasArcticFox) continue;
        if (monsoonActiveBy[defender] && bd.rawForage >= 3) {
          combatSteps.push({
            type: "prey_hunted",
            owner: defender,
            hunter: attacker,
            uid: u.uid,
            defId: u.defId,
            name: def.name,
            stressed: false,
            jellyShielded: true,
            reason: "Shielded by Monsoon Flood!"
          });
          continue;
        }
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
        if (muskOxUnit && u.uid !== muskOxUnit.uid) {
          combatSteps.push({
            type: "prey_hunted",
            owner: defender,
            hunter: attacker,
            uid: u.uid,
            defId: u.defId,
            name: def.name,
            stressed: false,
            jellyShielded: true,
            reason: "Shielded by Musk Ox Phalanx!"
          });
          continue;
        }
        overwhelmedCount += 1;
        if (applyDuskStressWithAdaptations(state, u, `Hunted in ${niche.name}`, biomassGains)) {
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
      if (overwhelmedCount > 0 && evalRes[attacker].threat > 0) {
        const hunter = state.players[attacker];
        const hasPolarBear = activePredsBySide[attacker].some((x) => x.defId === "polar_bear");
        const sidewinderBonus = 0;
        const polarBearBonus = hasPolarBear ? 2 : 0;
        const arisEpoch3Bonus = hunter.biologistId === "aris" && hunter.epoch === 3 ? 1 : 0;
        const huntTotal = 1 + polarBearBonus + arisEpoch3Bonus;
        huntBioEarned[attacker] += huntTotal;
        awardBiomass(state, attacker, huntTotal, `Predator Hunt in ${niche.name}`, biomassGains);
        const parts = [`Predator Hunt (+1 Bio \xB7 ${overwhelmedCount} Prey scared)`];
        if (polarBearBonus > 0) parts.push("+2 Polar Bear");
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
          polarBearBonus,
          sourceUids: activePredsBySide[attacker].map((p) => p.uid),
          reason
        });
      }
    }
    const runningForage = { p1: 0, p2: 0 };
    const maxPrey = Math.max(activePreyBySide.p1.length, activePreyBySide.p2.length);
    for (let i = 0; i < maxPrey; i++) {
      for (const pid of turnOrder) {
        const u = activePreyBySide[pid][i];
        if (!u) continue;
        const bd = evalRes[pid].preyBreakdowns[u.uid];
        const effF = bd?.effectiveForage ?? 0;
        if (effF <= 0) continue;
        const opp = otherPlayer(pid);
        const def = cardDef(u.defId);
        const slot = niche.slots.find((s) => s.id === u.location.slotId);
        const baseForage = def.forage ?? 0;
        const slotBonus = getEffectiveSlotForageBonus(state, slot, def, hasArcherfish[opp]);
        const weatherBonus = droughtActiveBy[pid] && def.aspects.includes("A") ? 1 : 0;
        const rawForage = bd?.rawForage ?? Math.max(0, baseForage + u.tempForage + slotBonus + weatherBonus);
        const scarePenalty = bd?.scareApplied ?? 0;
        runningForage[pid] += effF;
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
          rawForage,
          scarePenalty,
          totalForageAdded: effF,
          newSideForage: runningForage[pid],
          immuneToScare: Boolean(bd?.immuneToScare)
        });
      }
    }
    let outcomeText = `${niche.name} went unharvested.`;
    let utilityNote;
    const bonusPayouts = [];
    for (const pid of ["p1", "p2"]) {
      const take = evalRes[pid].poolHarvest;
      if (take > 0) {
        const isWin = evalRes.winner === pid;
        const tag = isWin ? evalRes[pid].sharedGrazingBio > 0 ? `${niche.name} Harvest (Sweep ${evalRes[pid].marginSweepBio} + Graze ${evalRes[pid].sharedGrazingBio})` : `${niche.name} Harvest (Sweep)` : `${niche.name} Shared Grazing`;
        awardBiomass(state, pid, take, tag, biomassGains);
      }
    }
    if (evalRes.winner) {
      const wPid = evalRes.winner;
      const lPid = otherPlayer(wPid);
      const winnerPlayer = state.players[wPid];
      const loserPlayer = state.players[lPid];
      const wTake = evalRes[wPid].poolHarvest;
      const lTake = evalRes[lPid].poolHarvest;
      outcomeText = lTake > 0 ? `${winnerPlayer.name} won ${niche.name} (${evalRes[wPid].effectiveForage}F vs ${evalRes[lPid].effectiveForage}F) \u2014 Pool split ${wTake}\u2013${lTake}!` : evalRes.unharvestedPool > 0 ? `${winnerPlayer.name} won ${niche.name} (${evalRes[wPid].effectiveForage}F vs ${evalRes[lPid].effectiveForage}F) \u2014 harvested ${wTake}/${niche.biomassPool} Bio (Forage cap)!` : `${winnerPlayer.name} swept ${niche.name} (${evalRes[wPid].effectiveForage}F vs ${evalRes[lPid].effectiveForage}F) for +${wTake} Bio!`;
      bountyNotes.unshift(
        lTake > 0 ? `${winnerPlayer.name} +${wTake} / ${loserPlayer.name} +${lTake} Bio` : `+${wTake}/${niche.biomassPool} Bio`
      );
      const utilNote = grantNicheUtility(state, wPid, niche);
      if (utilNote) {
        utilityNote = utilNote;
        bountyNotes.push(utilNote);
      }
      if (monsoonActiveBy[wPid]) {
        winnerPlayer.pendingBonusDawnDraw += 1;
        const mNote = "Monsoon: +1 Bonus Dawn Draw";
        utilityNote = utilityNote ? `${utilityNote} \xB7 ${mNote}` : mNote;
        bountyNotes.push(mNote);
      }
      for (const u of winnerPlayer.board) {
        if (u.stressed || u.parasiteFor || u.location.zone !== "niche" || u.location.nicheId !== nicheId) continue;
        const def = cardDef(u.defId);
        if (def.kind !== "Prey") continue;
        const bd = evalRes[wPid].preyBreakdowns[u.uid];
        if (!bd || bd.effectiveForage <= 0) continue;
        const gorgeVal = getGorgeValue(def);
        if (gorgeVal > 0) {
          awardBiomass(state, wPid, gorgeVal, `${def.name} Gorge +${gorgeVal}`, biomassGains);
          let extraSuffix = "";
          if (u.defId === "axolotl_matriarch") {
            winnerPlayer.pendingBonusDawnMana = (winnerPlayer.pendingBonusDawnMana ?? 0) + 1;
            extraSuffix = " & +1 Energy next Dawn";
          }
          const gLabel = `${def.name}: Gorge +${gorgeVal} Bio${extraSuffix}`;
          bountyNotes.push(gLabel);
          bonusPayouts.push({
            owner: wPid,
            label: gLabel,
            amount: gorgeVal,
            isGorge: true,
            sourceUid: u.uid,
            sourceDefId: u.defId
          });
        }
      }
      if (winnerPlayer.biologistId === "mara" && winnerPlayer.epoch === 3) {
        const sneakUnit = winnerPlayer.board.find(
          (u) => !u.stressed && !u.parasiteFor && u.location.zone === "niche" && u.location.nicheId === nicheId && (u.ambushedFromHand || u.driftChosenNicheId === nicheId)
        );
        if (sneakUnit) {
          siphonBiomass(state, wPid, 1, "Dr. Vance Twilight Siphon", biomassGains);
          bountyNotes.push("Twilight Siphon +1 Bio");
          bonusPayouts.push({
            owner: wPid,
            label: "Twilight Siphon +1 Bio",
            amount: 1,
            isSiphon: true,
            sourceUid: sneakUnit.uid,
            sourceDefId: sneakUnit.defId
          });
        }
      }
      if (winnerPlayer.biologistId === "linnea" && winnerPlayer.epoch === 3 && evalRes[lPid].effectiveForage === 0) {
        awardBiomass(state, wPid, 2, "Dr. Frost Glacial Dominance", biomassGains);
        bountyNotes.push("Glacial Dominance +2 Bio");
        bonusPayouts.push({
          owner: wPid,
          label: "Glacial Dominance +2 Bio",
          amount: 2
        });
      }
    } else if (evalRes.p1.effectiveForage > 0 && evalRes.p1.effectiveForage === evalRes.p2.effectiveForage) {
      const each = evalRes.p1.poolHarvest;
      outcomeText = each > 0 ? `${niche.name} tied (${evalRes.p1.effectiveForage}F\u2013${evalRes.p2.effectiveForage}F) \u2014 Shared Grazing +${each} Bio each!` : `${niche.name} tied (${evalRes.p1.effectiveForage}F\u2013${evalRes.p2.effectiveForage}F) \u2014 no Utility Bounty.`;
      bountyNotes.unshift(`Tie \xB7 +${each} Bio each`);
      addLog(state, `Dusk \u2014 ${outcomeText}`);
    } else {
      addLog(state, `Dusk \u2014 ${niche.name} went unharvested.`);
    }
    for (const pid of ["p1", "p2"]) {
      if (evalRes.winner === pid) continue;
      for (const u of state.players[pid].board) {
        if (u.stressed || u.parasiteFor || u.location.zone !== "niche" || u.location.nicheId !== nicheId) continue;
        const def = cardDef(u.defId);
        if (def.kind !== "Prey" || !def.keywords.includes("Scavenge")) continue;
        const bd = evalRes[pid].preyBreakdowns[u.uid];
        if (!bd || bd.effectiveForage <= 0) continue;
        awardBiomass(state, pid, 1, `${def.name} Scavenge`, biomassGains);
        const sLabel = `${def.name}: Scavenge +1 Bio (${state.players[pid].name})`;
        bountyNotes.push(sLabel);
        bonusPayouts.push({
          owner: pid,
          label: `${def.name}: Scavenge +1 Bio`,
          amount: 1,
          isScavenge: true,
          sourceUid: u.uid,
          sourceDefId: u.defId
        });
      }
    }
    for (const victimPid of ["p1", "p2"]) {
      for (const par of state.players[victimPid].board) {
        if (par.defId !== "sea_lamprey" || !par.parasiteFor || par.stressed) continue;
        const host2 = state.players[victimPid].board.find(
          (h) => par.hostUids.includes(h.uid) && !h.stressed && h.location.zone === "niche" && h.location.nicheId === nicheId
        );
        if (host2) {
          siphonBiomass(state, par.parasiteFor, 1, `Sea Lamprey Parasite (${cardDef(host2.defId).name})`, biomassGains);
          bountyNotes.push(`Lamprey Parasite Siphon +1 Bio (${state.players[par.parasiteFor].name})`);
          bonusPayouts.push({
            owner: par.parasiteFor,
            label: "Lamprey Parasite Siphon +1 Bio",
            amount: 1,
            isSiphon: true,
            sourceUid: par.uid,
            sourceDefId: par.defId
          });
        }
      }
    }
    if (evalRes.winner) {
      const loserPid = otherPlayer(evalRes.winner);
      for (const u of state.players[loserPid].board) {
        if (u.stressed || u.parasiteFor || u.location.zone !== "niche" || u.location.nicheId !== nicheId) continue;
        const slot = niche.slots.find((s) => s.id === u.location.slotId);
        if (slot?.protected || !slot?.hazardLosersStress) {
          continue;
        }
        const def = cardDef(u.defId);
        if (applyDuskStressWithAdaptations(state, u, `Frozen Pass Hazard`, biomassGains)) {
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
    combatSteps.push({
      type: "niche_verdict",
      winner: evalRes.winner,
      p1EffectiveForage: evalRes.p1.effectiveForage,
      p2EffectiveForage: evalRes.p2.effectiveForage,
      tiebreakerUsed: false,
      biomassAwarded: evalRes.winner ? evalRes[evalRes.winner].poolHarvest : evalRes.p1.poolHarvest,
      biomassPool: niche.biomassPool,
      margin: evalRes.margin,
      p1PoolHarvest: evalRes.p1.poolHarvest,
      p2PoolHarvest: evalRes.p2.poolHarvest,
      p1MarginSweep: evalRes.p1.marginSweepBio,
      p2MarginSweep: evalRes.p2.marginSweepBio,
      p1SharedGrazing: evalRes.p1.sharedGrazingBio,
      p2SharedGrazing: evalRes.p2.sharedGrazingBio,
      unharvestedPool: evalRes.unharvestedPool,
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
      margin: evalRes.margin,
      unharvestedPool: evalRes.unharvestedPool,
      outcomeText,
      bountySummary: bountyNotes.filter(Boolean).join(" \xB7 ") || void 0,
      p1: {
        forage: evalRes.p1.forage,
        threat: evalRes.p1.threat,
        unshieldedThreat: evalRes.p1.unshieldedThreat,
        effectiveForage: evalRes.p1.effectiveForage,
        overwhelmed: evalRes.p1.overwhelmed,
        huntBountyBio: huntBioEarned.p1,
        poolHarvest: evalRes.p1.poolHarvest,
        marginSweepBio: evalRes.p1.marginSweepBio,
        sharedGrazingBio: evalRes.p1.sharedGrazingBio,
        gorgeBio: evalRes.p1.gorgeBio,
        scavengeBio: evalRes.p1.scavengeBio,
        units: sideUnits.p1
      },
      p2: {
        forage: evalRes.p2.forage,
        threat: evalRes.p2.threat,
        unshieldedThreat: evalRes.p2.unshieldedThreat,
        effectiveForage: evalRes.p2.effectiveForage,
        overwhelmed: evalRes.p2.overwhelmed,
        huntBountyBio: huntBioEarned.p2,
        poolHarvest: evalRes.p2.poolHarvest,
        marginSweepBio: evalRes.p2.marginSweepBio,
        sharedGrazingBio: evalRes.p2.sharedGrazingBio,
        gorgeBio: evalRes.p2.gorgeBio,
        scavengeBio: evalRes.p2.scavengeBio,
        units: sideUnits.p2
      },
      combatSteps
    });
  }
  for (const pid of ["p1", "p2"]) {
    const p = state.players[pid];
    for (const u of p.board) {
      if (u.stressed || u.isWasteland || u.parasiteFor) continue;
      if (u.defId === "saguaro_sanctuary" || u.defId === "hydrothermal_vent" || u.defId === "strangler_fig") {
        const healthyFed = p.board.filter((dep) => !dep.parasiteFor && dep.hostUids.includes(u.uid) && !dep.stressed).length;
        if (healthyFed >= 2) {
          awardBiomass(state, pid, 1, `${cardDef(u.defId).name} Symbiosis Climax`, biomassGains);
        }
      }
    }
    if (p.biologistId === "bramble" && p.epoch === 3) {
      const hasFullChain = p.board.some((pred) => {
        if (pred.isWasteland || pred.parasiteFor || cardDef(pred.defId).kind !== "Predator" || !isOrganismActive(state, pred)) {
          return false;
        }
        return pred.hostUids.some((preyUid) => {
          const prey = findBoardUnit(state, preyUid);
          if (!prey || prey.isWasteland || prey.parasiteFor || cardDef(prey.defId).kind !== "Prey" || !isOrganismActive(state, prey)) {
            return false;
          }
          return prey.hostUids.some((plantUid) => {
            const plant = findBoardUnit(state, plantUid);
            return Boolean(plant && !plant.isWasteland && !plant.parasiteFor && !plant.stressed && cardDef(plant.defId).kind === "Plant");
          });
        });
      });
      if (hasFullChain) {
        awardBiomass(state, pid, 1, "Prof. Bramble Climax Bloom (3-Tier Chain)", biomassGains);
      }
    }
  }
  const shelteredAtDusk = {
    p1: countShelteredCreatures(state, "p1"),
    p2: countShelteredCreatures(state, "p2")
  };
  const shelteredUidsAtDusk = collectShelteredUids(state);
  for (const pid of ["p1", "p2"]) {
    for (const u of state.players[pid].board) {
      u.location = { zone: "home" };
      u.faceDown = false;
      u.driftChosenNicheId = null;
      if (u.ambushedFromHand) {
        u.ambushedFromHand = false;
        if (u.hostUids.length === 0) {
          const hosts = findValidHostUids(state, pid, u.defId, u.uid);
          if (hosts) {
            u.hostUids = hosts;
            addLog(state, `${cardDef(u.defId).name} returned Home and docked onto your food chain.`);
          } else {
            addLog(state, `${cardDef(u.defId).name} returned Home without an open Food Socket (Dormant).`);
          }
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
  runCensusAndAdvanceDawn(state, report, startP1, startP2, shelteredAtDusk, shelteredUidsAtDusk);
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
    case "bonus_energy_1":
    case "refresh_1_plant": {
      player.pendingBonusDawnMana = (player.pendingBonusDawnMana ?? 0) + 1;
      return "+1 Energy next Dawn";
    }
    case "cleanse_1_bonus_energy_1":
    case "cleanse_1_refresh_1": {
      const cleaned = cleanseOneOrganism(state, winner);
      player.pendingBonusDawnMana = (player.pendingBonusDawnMana ?? 0) + 1;
      return cleaned ? `${cleaned} \xB7 +1 Energy next Dawn` : "+1 Energy next Dawn";
    }
    case "cleanse_2_bonus_energy_1":
    case "cleanse_2_refresh_1": {
      const notes = [];
      for (let i = 0; i < 2; i++) {
        const res = cleanseOneOrganism(state, winner);
        if (res) notes.push(res);
      }
      player.pendingBonusDawnMana = (player.pendingBonusDawnMana ?? 0) + 1;
      return notes.length > 0 ? `${notes.join(" \xB7 ")} \xB7 +1 Energy next Dawn` : "+1 Energy next Dawn";
    }
    case "biomass_only":
      return "";
  }
}
function runCensusAndAdvanceDawn(state, report, startP1, startP2, shelteredAtDusk = { p1: 0, p2: 0 }, shelteredUidsAtDusk = /* @__PURE__ */ new Set()) {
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
  const clearedAcclimatingByPlayer = { p1: [], p2: [] };
  for (const pid of ["p1", "p2"]) {
    const p = state.players[pid];
    p.bonusMana = emptyBonusMana();
    p.passed = false;
    p.plantsPlayedThisGen = 0;
    p.maxPlantsThisGen = 1;
    p.epochAbilityUsedThisGen = false;
    p.firstPredatorContestedThisGen = false;
    for (const u of p.board) {
      if (u.acclimating && !u.stressed) {
        clearedAcclimatingByPlayer[pid].push(u.uid);
      }
      u.tempForage = 0;
      u.tempThreat = 0;
      u.doubleThreatThisDusk = false;
      u.acclimating = false;
      u.tempBraced = 0;
      u.parched = false;
      u.cuckooTriggeredThisGen = false;
      u.flytrapTriggeredThisGen = false;
    }
  }
  const weatherDawnNotes = [];
  if (state.forecastWeather) {
    const incoming = { ...state.forecastWeather, turnsRemaining: 2 };
    const outgoing = state.activeWeather[0];
    state.activeWeather = [incoming];
    state.forecastWeather = null;
    const msg = outgoing ? `\u{1F324} Forecast arrived: ${incoming.name} replaced ${outgoing.name} (2 Gens)!` : `\u{1F324} Forecast arrived: ${incoming.name} rolled in (2 Gens)!`;
    weatherDawnNotes.push(msg);
    addLog(state, msg);
  } else if (state.activeWeather.length > 0) {
    const active = state.activeWeather[0];
    const nextTurns = (active.turnsRemaining ?? 1) - 1;
    if (nextTurns <= 0) {
      state.activeWeather = [];
      const msg = `\u2600 ${active.name} cleared \u2014 skies are Clear!`;
      weatherDawnNotes.push(msg);
      addLog(state, msg);
    } else {
      active.turnsRemaining = nextTurns;
      const msg = `\u2601 ${active.name} persists (${nextTurns} Gen remaining).`;
      weatherDawnNotes.push(msg);
      addLog(state, msg);
    }
  }
  state.lockedNiches = [];
  state.lockedSlots = [];
  if (state.firstPassedThisGen) {
    state.initiative = state.firstPassedThisGen;
  }
  state.firstPassedThisGen = null;
  state.generation += 1;
  const dawnByPlayer = {
    p1: {
      newRefillCap: getHandRefillTarget(state.players.p1.epoch),
      packCardIdsAdded: [],
      cardsDrawnCount: 0,
      didReshuffleDiscard: false,
      bankedEnergyArrived: 0,
      regrownPlantUids: [],
      clearedAcclimatingUids: [...clearedAcclimatingByPlayer.p1]
    },
    p2: {
      newRefillCap: getHandRefillTarget(state.players.p2.epoch),
      packCardIdsAdded: [],
      cardsDrawnCount: 0,
      didReshuffleDiscard: false,
      bankedEnergyArrived: 0,
      regrownPlantUids: [],
      clearedAcclimatingUids: [...clearedAcclimatingByPlayer.p2]
    }
  };
  if (weatherDawnNotes.length > 0) {
    report.weatherEvents = [...report.weatherEvents, ...weatherDawnNotes];
  }
  const dawnEvents = runAutomaticDawn(state, shelteredAtDusk, shelteredUidsAtDusk, dawnByPlayer);
  report.dawnEvents = dawnEvents;
  report.dawnByPlayer = dawnByPlayer;
  state.lastDuskReport = report;
  dealNichesForGeneration(state);
  syncConstructedNiches(state);
  state.phase = "daylight";
  state.activePlayer = state.initiative;
  const nicheNames = state.activeNiches.map((id) => NICHES[id].name).join(" & ");
  addLog(state, `Generation ${state.generation} Daylight begins! ${nicheNames ? `Active Niches: ${nicheNames}.` : ""}`);
}
function runAutomaticDawn(state, shelteredAtDusk = { p1: 0, p2: 0 }, shelteredUidsAtDusk = /* @__PURE__ */ new Set(), outDawnByPlayer) {
  const events = [];
  for (const pid of ["p1", "p2"]) {
    const p = state.players[pid];
    const summary = outDawnByPlayer?.[pid];
    for (const u of p.board) {
      if (!u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Plant" && u.stressed) {
        u.stressed = false;
        u.duskStressedSkipNextDawn = false;
        summary?.regrownPlantUids.push(u.uid);
        events.push({
          owner: pid,
          defId: u.defId,
          kind: "regrew",
          text: `${cardDef(u.defId).name} (${p.name}) regrew at Dawn`
        });
      }
    }
    const preyUnits = p.board.filter((u) => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Prey");
    for (const u of preyUnits) {
      if (u.stressed) {
        if (u.duskStressedSkipNextDawn) {
          u.duskStressedSkipNextDawn = false;
          events.push({
            owner: pid,
            defId: u.defId,
            kind: "dormant",
            text: `${cardDef(u.defId).name} (${p.name}) stays Stressed this Gen (recovers next Dawn)`
          });
        } else if (!isOrganismDormant(state, u)) {
          u.stressed = false;
          events.push({
            owner: pid,
            defId: u.defId,
            kind: "regrew",
            text: `${cardDef(u.defId).name} (${p.name}) fed and recovered at Dawn`
          });
        }
      } else if (isOrganismDormant(state, u)) {
        events.push({
          owner: pid,
          defId: u.defId,
          kind: "dormant",
          text: `${cardDef(u.defId).name} (${p.name}) remains Dormant (unlinked)`
        });
      }
    }
    const predUnits = p.board.filter((u) => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Predator");
    for (const u of predUnits) {
      if (u.stressed) {
        if (u.duskStressedSkipNextDawn) {
          u.duskStressedSkipNextDawn = false;
          events.push({
            owner: pid,
            defId: u.defId,
            kind: "dormant",
            text: `${cardDef(u.defId).name} (${p.name}) enters Gen ${state.generation} Stressed (Shelter a linked Prey to recover)`
          });
        } else if (!isOrganismDormant(state, u)) {
          const hadShelteredPrey = u.hostUids.some((hUid) => {
            if (!shelteredUidsAtDusk.has(hUid)) return false;
            const host2 = findBoardUnit(state, hUid);
            return Boolean(host2 && !host2.stressed && !isOrganismDormant(state, host2));
          });
          if (hadShelteredPrey) {
            u.stressed = false;
            events.push({
              owner: pid,
              defId: u.defId,
              kind: "regrew",
              text: `${cardDef(u.defId).name} (${p.name}) rested & fed on Sheltered Prey \u2014 recovered!`
            });
          } else {
            events.push({
              owner: pid,
              defId: u.defId,
              kind: "dormant",
              text: `${cardDef(u.defId).name} (${p.name}) remains Stressed (needs \u22651 linked Prey Sheltered at Home)`
            });
          }
        }
      } else if (isOrganismDormant(state, u)) {
        events.push({
          owner: pid,
          defId: u.defId,
          kind: "dormant",
          text: `${cardDef(u.defId).name} (${p.name}) is Dormant (host Prey Stressed)`
        });
      }
    }
    const hibernationDens = (state.activeAdaptations ?? []).filter((a) => a.owner === pid && a.defId === "hibernation_den");
    for (const _den of hibernationDens) {
      const cleaned = cleanseOneOrganism(state, pid);
      const bonusC = Math.min(2, shelteredAtDusk[pid] ?? 0);
      if (bonusC > 0) {
        p.bonusMana.C += bonusC;
        if (summary) summary.bankedEnergyArrived += bonusC;
      }
      if (cleaned || bonusC > 0) {
        const parts = [];
        if (cleaned) parts.push(cleaned);
        if (bonusC > 0) parts.push(`+${bonusC}C Sheltered Energy`);
        const msg = `Hibernation Den (${p.name}): ${parts.join(" \xB7 ")}`;
        addLog(state, msg);
        events.push({ owner: pid, defId: "hibernation_den", kind: "regrew", text: msg });
      }
    }
    const bankedEnergy = p.pendingBonusDawnMana ?? 0;
    if (bankedEnergy > 0) {
      p.bonusMana.C += bankedEnergy;
      p.pendingBonusDawnMana = 0;
      if (summary) summary.bankedEnergyArrived += bankedEnergy;
      const msg = `${p.name} received +${bankedEnergy}C banked Energy from Dusk!`;
      addLog(state, msg);
      events.push({ owner: pid, defId: "tidal_pool", kind: "regrew", text: msg });
    }
    for (const u of p.board) {
      if (!u.stressed) u.exerted = false;
    }
    p.pendingEvolutionRummage = false;
    if (state.generation >= 3 && p.epoch < 2) {
      const prevBioAb = BIOLOGISTS[p.biologistId].epochAbilities[p.epoch - 1];
      p.epoch = 2;
      if (p.pack2.length > 0) {
        shuffleInPlace(p.pack2, state);
        if (summary) summary.packCardIdsAdded = [...p.pack2];
        const guaranteed = p.pack2.pop();
        if (summary) summary.guaranteedPackCardId = guaranteed;
        if (p.hand.length < MAX_HAND_LIMIT) p.hand.push(guaranteed);
        else p.drawPile.push(guaranteed);
        p.drawPile.push(...p.pack2);
        p.pack2 = [];
        shuffleInPlace(p.drawPile, state);
        p.lastReshuffleSeq = (p.lastReshuffleSeq ?? 0) + 1;
      }
      p.pendingEvolutionRummage = true;
      const nextBioAb = BIOLOGISTS[p.biologistId].epochAbilities[1];
      if (summary) {
        summary.evolvedToEpoch = 2;
        summary.previousAbilityName = prevBioAb.name;
        summary.newAbilityName = nextBioAb.name;
        summary.newAbilityText = nextBioAb.text;
        summary.newRefillCap = getHandRefillTarget(p.epoch);
        summary.evolutionRummageAvailable = true;
      }
      const msg = `${p.name} evolved to Epoch II! (Draw 2/Gen \xB7 +1 Pack II Card \xB7 Free Rummage \xB7 Active: ${nextBioAb.name})`;
      addLog(state, msg);
      events.push({ owner: pid, kind: "evolved", text: msg });
    } else if (state.generation >= 6 && p.epoch < 3) {
      const prevBioAb = BIOLOGISTS[p.biologistId].epochAbilities[p.epoch - 1];
      p.epoch = 3;
      if (p.pack3.length > 0) {
        shuffleInPlace(p.pack3, state);
        if (summary) summary.packCardIdsAdded = [...p.pack3];
        const guaranteed = p.pack3.pop();
        if (summary) summary.guaranteedPackCardId = guaranteed;
        if (p.hand.length < MAX_HAND_LIMIT) p.hand.push(guaranteed);
        else p.drawPile.push(guaranteed);
        p.drawPile.push(...p.pack3);
        p.pack3 = [];
        shuffleInPlace(p.drawPile, state);
        p.lastReshuffleSeq = (p.lastReshuffleSeq ?? 0) + 1;
      }
      p.pendingEvolutionRummage = true;
      const nextBioAb = BIOLOGISTS[p.biologistId].epochAbilities[2];
      if (summary) {
        summary.evolvedToEpoch = 3;
        summary.previousAbilityName = prevBioAb.name;
        summary.newAbilityName = nextBioAb.name;
        summary.newAbilityText = nextBioAb.text;
        summary.newRefillCap = getHandRefillTarget(p.epoch);
        summary.evolutionRummageAvailable = true;
      }
      const msg = `${p.name} evolved to Epoch III! (+1 Pack III Card \xB7 Free Rummage \xB7 Active: ${nextBioAb.name})`;
      addLog(state, msg);
      events.push({ owner: pid, kind: "evolved", text: msg });
    }
    const baseDrawCap = getHandRefillTarget(p.epoch);
    const evolvedThisDawn = Boolean(summary?.evolvedToEpoch);
    if (summary) summary.newRefillCap = baseDrawCap;
    const libraryDraws = evolvedThisDawn ? Math.max(1, baseDrawCap - 1) : baseDrawCap;
    const totalToDraw = libraryDraws + p.pendingBonusDawnDraw;
    p.pendingBonusDawnDraw = 0;
    const reshuffleBefore = p.lastReshuffleSeq ?? 0;
    if (totalToDraw > 0) {
      const drawnCount = drawCards(state, p, totalToDraw);
      if (summary) summary.cardsDrawnCount = drawnCount;
    }
    if (summary) summary.didReshuffleDiscard = (p.lastReshuffleSeq ?? 0) > reshuffleBefore;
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
    state.activeNiches = ["sunlit_clearing"];
  } else if (state.generation === 3) {
    state.activeNiches = ["tidal_pool"];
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
function resolveUnitLabel(state, uid) {
  if (!uid) return void 0;
  const u = findBoardUnit(state, uid);
  if (!u) return uid;
  if (isFodderUnit(u)) return "Fodder";
  if (isPeatUnit(u)) return "Peat";
  return cardDef(u.defId).name;
}
function applyAction(prevState, action) {
  const state = cloneState(prevState);
  if (state.phase === "game_over") return state;
  const actorBefore = state.players[action.player];
  const genBefore = state.generation;
  const epochBefore = actorBefore.epoch;
  const phaseBefore = state.phase;
  const logLenBefore = state.log.length;
  const p1BioBefore = getPlayerBiomass(state, "p1");
  const p2BioBefore = getPlayerBiomass(state, "p2");
  const duskGenBefore = state.lastDuskReport?.generation ?? 0;
  let cardId;
  let cardName;
  let targetName;
  let nicheId;
  let slotId;
  let manaPaid;
  if ("handIndex" in action && typeof action.handIndex === "number") {
    const rawId = actorBefore.hand[action.handIndex];
    if (rawId) {
      cardId = rawId;
      cardName = cardDef(rawId).name;
    }
  } else if ("creatureUid" in action && action.creatureUid) {
    const u = findBoardUnit(state, action.creatureUid);
    if (u) {
      cardId = u.defId;
      cardName = resolveUnitLabel(state, u.uid);
    }
  } else if ("sourceUid" in action && action.sourceUid) {
    const u = findBoardUnit(state, action.sourceUid);
    if (u) {
      cardId = u.defId;
      cardName = resolveUnitLabel(state, u.uid);
    }
  }
  if ("targetUid" in action && action.targetUid) {
    targetName = resolveUnitLabel(state, action.targetUid);
  } else if ("displaceUid" in action && action.displaceUid) {
    targetName = resolveUnitLabel(state, action.displaceUid);
  } else if ("outcompeteUid" in action && action.outcompeteUid) {
    targetName = resolveUnitLabel(state, action.outcompeteUid);
  }
  if ("nicheId" in action && action.nicheId) nicheId = action.nicheId;
  if ("targetNicheId" in action && action.targetNicheId) nicheId = action.targetNicheId;
  if ("slotId" in action && action.slotId) slotId = action.slotId;
  if ("targetSlotId" in action && action.targetSlotId) slotId = action.targetSlotId;
  if ("manaPayment" in action && action.manaPayment) {
    manaPaid = {
      plants: action.manaPayment.plantUids.map((uid) => resolveUnitLabel(state, uid) ?? uid),
      bonus: [...action.manaPayment.bonusAspects]
    };
  }
  const collectedLogs = [];
  const prevSink = activeActionLogSink;
  activeActionLogSink = collectedLogs;
  let next;
  try {
    next = applyActionCore(state, action);
  } finally {
    activeActionLogSink = prevSink;
  }
  const p1BioAfter = getPlayerBiomass(next, "p1");
  const p2BioAfter = getPlayerBiomass(next, "p2");
  const newLogs = collectedLogs.length > 0 ? collectedLogs : next.log.slice(logLenBefore).map((l) => l.text);
  const evt = next.lastActionEvent;
  const duskGenAfter = next.lastDuskReport?.generation ?? 0;
  const entry = {
    seq: next.actionSeq ?? (next.actionHistory?.length ?? 0) + 1,
    gen: genBefore,
    epoch: epochBefore,
    phaseBefore,
    phaseAfter: next.phase,
    player: action.player,
    actorName: actorBefore.name,
    actionType: action.type,
    ...cardId ? { cardId } : {},
    ...cardName ? { cardName } : {},
    ...nicheId ? { nicheId } : {},
    ...slotId ? { slotId } : {},
    ...targetName ? { targetName } : {},
    ...manaPaid ? { manaPaid } : {},
    rawAction: JSON.parse(JSON.stringify(action)),
    verb: evt?.verb ?? action.type,
    summary: evt ? `${evt.title}${evt.subtitle ? ` \u2014 ${evt.subtitle}` : ""}` : newLogs[0] || action.type,
    logLines: newLogs,
    p1Bio: p1BioAfter,
    p2Bio: p2BioAfter,
    p1BioDelta: p1BioAfter - p1BioBefore,
    p2BioDelta: p2BioAfter - p2BioBefore,
    p1HandCount: next.players.p1.hand.length,
    p2HandCount: next.players.p2.hand.length,
    p1BoardCount: next.players.p1.board.length,
    p2BoardCount: next.players.p2.board.length,
    ...duskGenAfter > duskGenBefore ? { triggeredDuskGen: duskGenAfter } : {}
  };
  if (!next.actionHistory) next.actionHistory = [];
  next.actionHistory.push(entry);
  return next;
}
function applyActionCore(state, action) {
  switch (action.type) {
    case "PLAY_PLANT": {
      const check = canPlayCard(state, action.player, action.handIndex);
      if (!check.ok) throw new Error(check.reason);
      const p = state.players[action.player];
      const [defId] = p.hand.splice(action.handIndex, 1);
      const def = cardDef(defId);
      const unit = makeBoardUnit(state, action.player, defId, []);
      if (def.entersExerted) {
        unit.exerted = true;
      }
      p.board.push(unit);
      p.plantsPlayedThisGen += 1;
      addLog(state, `${p.name} cultivated ${def.name}${def.entersExerted ? " (Enters Exerted)" : ""}.`);
      recordActionEvent(state, {
        player: action.player,
        kind: "play_plant",
        defId,
        verb: def.tier === 3 ? "CULTIVATED MEGAFLORA" : "CULTIVATED FLORA",
        title: def.name,
        subtitle: `+${def.manaOutput ?? 1} Energy \xB7 Opens ${def.supportCapacity ?? 1} Socket(s)${def.entersExerted ? " \xB7 Enters Exerted" : ""}`,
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
      const pitchKind = action.pitchKind === "fodder" ? "fodder" : "peat";
      const tokenDefId = pitchKind === "fodder" ? "fodder_patch" : "barren_soil";
      p.hand.splice(action.handIndex, 1);
      const unit = makeBoardUnit(state, action.player, tokenDefId, []);
      unit.isWasteland = true;
      unit.pitchKind = pitchKind;
      p.board.push(unit);
      p.plantsPlayedThisGen += 1;
      if (pitchKind === "fodder") {
        addLog(state, `${p.name} pitched a card face-down as Fodder (0 Energy \xB7 1 Neutral \u25C7 Food Socket).`);
        recordActionEvent(state, {
          player: action.player,
          kind: "play_wasteland",
          defId: "fodder_patch",
          isFaceDownWasteland: true,
          verb: "PITCHED FODDER",
          title: "Face-Down Fodder",
          subtitle: "0 Energy \xB7 1 Neutral \u25C7 Food Socket (fills 2nd slot)",
          affectedUids: [unit.uid]
        });
      } else {
        addLog(state, `${p.name} pitched a card face-down as Peat (+1 Colorless Energy \xB7 0 Food Sockets).`);
        recordActionEvent(state, {
          player: action.player,
          kind: "play_wasteland",
          defId: "barren_soil",
          isFaceDownWasteland: true,
          verb: "PITCHED PEAT",
          title: "Face-Down Peat",
          subtitle: "+1 Colorless Energy \xB7 0 Aspect Fixing \xB7 0 Food Sockets",
          affectedUids: [unit.uid]
        });
      }
      advanceTurn(state);
      return state;
    }
    case "PLAY_CREATURE": {
      const check = canPlayCard(state, action.player, action.handIndex);
      if (!check.ok) throw new Error(check.reason);
      const p = state.players[action.player];
      const oppId = otherPlayer(action.player);
      const opp = state.players[oppId];
      const defId = p.hand[action.handIndex];
      const def = cardDef(defId);
      const isInvasiveParasite = def.keywords.includes("Invasive") && (def.foodReq.kind === "invasive_opponent_plant" || def.foodReq.kind === "invasive_opponent_prey");
      let chosenHosts = null;
      let displacedName = null;
      let displacedForage = 0;
      let displacedUid = null;
      let inheritedDependents = [];
      const requestedDisplaceUid = action.displaceUid ?? action.outcompeteUid;
      const apexMandatory = isApexDisplaceCard(def);
      const canDisplace = hasDisplaceKeyword(def);
      let displaceCand;
      if (requestedDisplaceUid && canDisplace) {
        const cands = findDisplaceCandidates(state, action.player, defId);
        displaceCand = cands.find((c) => c.uid === requestedDisplaceUid);
        if (!displaceCand) throw new Error("Selected creature cannot be Displaced (remaining sockets not met)");
      } else if (apexMandatory) {
        const cands = findDisplaceCandidates(state, action.player, defId).sort(
          (a, b) => (cardDef(a.defId).threat ?? cardDef(a.defId).forage ?? 0) - (cardDef(b.defId).threat ?? cardDef(b.defId).forage ?? 0)
        );
        displaceCand = cands[0];
        if (!displaceCand) throw new Error(`Apex Displace requires a friendly ${def.kind} to Displace`);
      }
      if (!displaceCand) {
        if (action.hostUids && action.hostUids.length > 0) {
          if (!validateExplicitHostUids(state, action.player, defId, action.hostUids)) {
            throw new Error("Selected host cannot feed this creature");
          }
          chosenHosts = [...action.hostUids];
        } else {
          chosenHosts = findValidHostUids(state, action.player, defId);
          if (!chosenHosts && canDisplace) {
            const cands = findDisplaceCandidates(state, action.player, defId).sort(
              (a, b) => (cardDef(a.defId).forage ?? cardDef(a.defId).threat ?? 0) - (cardDef(b.defId).forage ?? cardDef(b.defId).threat ?? 0)
            );
            displaceCand = cands[0];
          }
        }
      }
      if (displaceCand) {
        if (action.hostUids && action.hostUids.length > 0) {
          if (!validateExplicitHostUids(state, action.player, defId, action.hostUids, displaceCand.uid)) {
            throw new Error("Selected host cannot feed this creature after Displace");
          }
          chosenHosts = [...action.hostUids];
        } else {
          chosenHosts = findValidHostUids(state, action.player, defId, displaceCand.uid);
        }
        if (!chosenHosts) throw new Error(`Displace still requires remaining open Food Socket (${def.reqLabel})`);
        displacedUid = displaceCand.uid;
        displacedName = cardDef(displaceCand.defId).name;
        displacedForage = cardDef(displaceCand.defId).forage ?? 0;
        if (def.kind === "Prey") {
          for (const dep of p.board) {
            if (dep.uid !== displaceCand.uid && !dep.parasiteFor && dep.hostUids.includes(displaceCand.uid)) {
              const cnt = dep.hostUids.filter((id) => id === displaceCand.uid).length;
              inheritedDependents.push({ uid: dep.uid, count: cnt });
            }
          }
        }
      }
      if (!chosenHosts) throw new Error(`No open Food Socket (${def.reqLabel})`);
      const payment = resolveManaPayment(state, action.player, def.manaCost, def.aspectPips, def.anyOfPip, action.manaPayment);
      spendManaPayment(state, p, payment, def.manaCost);
      p.hand.splice(action.handIndex, 1);
      if (displacedUid) {
        const dIdx = p.board.findIndex((u) => u.uid === displacedUid);
        if (dIdx !== -1) {
          const [removed] = p.board.splice(dIdx, 1);
          const rDef = cardDef(removed.defId);
          if (!removed.isWasteland && !rDef.isToken) {
            p.discardPile.push(removed.defId);
          }
          purgeParasitesOnHost(state, action.player, displacedUid, `${rDef.name} displaced by ${def.name}`);
          addLog(state, `${def.name} displaced ${rDef.name} (${p.name})!`);
        }
      }
      if (isInvasiveParasite) {
        const parasite = makeBoardUnit(state, oppId, defId, chosenHosts);
        parasite.parasiteFor = action.player;
        parasite.acclimating = false;
        opp.board.push(parasite);
        syncConstructedNiches(state);
        const hostNames2 = chosenHosts.map((id) => resolveUnitLabel(state, id) ?? id).join(" + ");
        addLog(state, `${p.name} infested ${opp.name}'s ${hostNames2} with Parasite ${def.name}!`);
        recordActionEvent(state, {
          player: action.player,
          kind: "play_creature",
          defId,
          verb: "INFESTED PARASITE",
          title: def.name,
          subtitle: `Clogged ${opp.name}'s ${hostNames2} socket \xB7 Curse active!`,
          affectedUids: [parasite.uid, ...chosenHosts]
        });
        advanceTurn(state);
        return state;
      }
      const unit = makeBoardUnit(state, action.player, defId, chosenHosts);
      unit.acclimating = !def.keywords.includes("Swift");
      if (displacedUid && inheritedDependents.length > 0) {
        for (const depInfo of inheritedDependents) {
          const dep = p.board.find((u) => u.uid === depInfo.uid);
          if (dep) {
            dep.hostUids = dep.hostUids.map((id) => id === displacedUid ? unit.uid : id);
          }
        }
      }
      let extraNote = unit.acclimating ? " \xB7 Acclimating" : " \xB7 Swift!";
      let biomassDelta;
      if (displacedName) {
        if (def.id === "diamondback_matriarch") {
          unit.tempThreat += 1;
          extraNote += ` \xB7 Displaced ${displacedName} (+1T)`;
        } else if (def.id === "giant_squid") {
          awardBiomass(state, action.player, 2, `Giant Squid Displaced ${displacedName}`);
          biomassDelta = { player: action.player, amount: 2, reason: "Giant Squid Displace" };
          extraNote += ` \xB7 Displaced ${displacedName} (+2 Bio!)`;
        } else if (def.id === "beaver_dam_engineer") {
          const bioGain = Math.min(2, displacedForage);
          if (bioGain > 0) {
            awardBiomass(state, action.player, bioGain, `Beaver Dam Displaced ${displacedName}`);
            biomassDelta = { player: action.player, amount: bioGain, reason: "Beaver Dam Displace" };
            extraNote += ` \xB7 Displaced ${displacedName} (+${bioGain} Bio!)`;
          } else {
            extraNote += ` \xB7 Displaced ${displacedName}`;
          }
        } else {
          extraNote += ` \xB7 Displaced ${displacedName}`;
        }
      }
      p.board.push(unit);
      syncConstructedNiches(state);
      const hostNames = chosenHosts.map((id) => resolveUnitLabel(state, id) ?? id).join(" + ");
      addLog(state, `${p.name} docked ${def.name} onto ${hostNames}${displacedName ? ` (Displaced ${displacedName}!)` : ""}!`);
      recordActionEvent(state, {
        player: action.player,
        kind: "play_creature",
        defId,
        verb: displacedName ? apexMandatory ? "APEX DISPLACE" : "DISPLACED CREATURE" : def.kind === "Predator" ? "DOCKED PREDATOR" : "DOCKED PREY",
        title: def.name,
        subtitle: `Linked to ${hostNames} \xB7 ${def.kind === "Prey" ? `Forage ${def.forage ?? 0}` : `Threat ${(def.threat ?? 0) + unit.tempThreat}`}${extraNote}`,
        affectedUids: [unit.uid, ...chosenHosts],
        biomassDelta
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
      const slotCheck = canAmbushIntoSlot(state, defId, niche, slot, action.player);
      if (!slotCheck.ok) throw new Error(slotCheck.reason);
      let chosenHosts = null;
      if (action.hostUids && action.hostUids.length > 0) {
        if (!validateExplicitHostUids(state, action.player, defId, action.hostUids)) {
          throw new Error("Selected host(s) cannot feed this Ambush creature");
        }
        chosenHosts = [...action.hostUids];
      } else {
        chosenHosts = findValidHostUids(state, action.player, defId);
      }
      if (!chosenHosts) throw new Error("No open Food Socket(s) to anchor Ambush");
      const payment = resolveManaPayment(state, action.player, def.manaCost, def.aspectPips, def.anyOfPip, action.manaPayment);
      spendManaPayment(state, p, payment, def.manaCost);
      p.hand.splice(action.handIndex, 1);
      const unit = makeBoardUnit(state, action.player, defId, chosenHosts);
      unit.ambushedFromHand = true;
      unit.faceDown = true;
      unit.acclimating = false;
      unit.location = { zone: "niche", nicheId: niche.id, slotId: slot.id };
      p.board.push(unit);
      const hostNames = chosenHosts.map((id) => resolveUnitLabel(state, id) ?? id).join(" + ");
      const kindLabel = def.kind === "Predator" ? "Predator" : "Prey";
      addLog(
        state,
        `${p.name} played a hidden ${kindLabel} Ambush docked onto ${hostNames} \u2192 ${niche.name} (${slot.label})!`
      );
      recordActionEvent(state, {
        player: action.player,
        kind: "ambush",
        isHiddenAmbush: true,
        verb: `${kindLabel.toUpperCase()} AMBUSH`,
        title: `Hidden ${kindLabel} Ambush`,
        subtitle: `Docked on ${hostNames} \u2192 ${niche.name} \xB7 ${slot.label}`,
        nicheId: niche.id,
        slotId: slot.id,
        affectedUids: [unit.uid, ...chosenHosts]
      });
      advanceTurn(state);
      return state;
    }
    case "MIGRATE_CREATURE": {
      if (state.phase !== "daylight" || state.activePlayer !== action.player) throw new Error("Not your turn");
      const p = state.players[action.player];
      const creature = p.board.find((u) => u.uid === action.creatureUid);
      if (!creature) throw new Error("Creature not found");
      const migCheck = canMigrateCreature(state, action.player, creature);
      if (!migCheck.ok) throw new Error(migCheck.reason);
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
      syncConstructedNiches(state);
      const hostNames = newHosts.map((id) => cardDef(findBoardUnit(state, id).defId).name).join(" + ");
      addLog(state, `${p.name} migrated ${cardDef(creature.defId).name} onto ${hostNames}!`);
      recordActionEvent(state, {
        player: action.player,
        kind: "migrate",
        defId: creature.defId,
        verb: "NOMADIC MIGRATION",
        title: cardDef(creature.defId).name,
        subtitle: `Re-tethered onto ${hostNames}`,
        affectedUids: [creature.uid, ...newHosts]
      });
      advanceTurn(state);
      return state;
    }
    case "CAST_FORCE": {
      const check = canPlayCard(state, action.player, action.handIndex, action.altExertUid, action.decomposeUid);
      if (!check.ok) throw new Error(check.reason);
      const p = state.players[action.player];
      const opp = state.players[otherPlayer(action.player)];
      const [defId] = p.hand.splice(action.handIndex, 1);
      const def = cardDef(defId);
      let discount = 0;
      let exertedAlly;
      let decomposedName = null;
      if (def.id === "crushing_depth" && action.decomposeUid) {
        const sac = p.board.find(
          (u) => u.uid === action.decomposeUid && !u.isWasteland && !u.parasiteFor && u.location.zone === "home" && (cardDef(u.defId).kind === "Prey" || cardDef(u.defId).kind === "Predator")
        );
        if (sac) {
          decomposedName = cardDef(sac.defId).name;
          killCreatureToFodder(state, action.player, sac.uid, "Crushing Depth Aristocrats (-2E)");
          discount = 2;
        }
      } else if (def.altExertCost) {
        if (def.altExertCost.mandatory || action.altExertUid) {
          exertedAlly = action.altExertUid ? p.board.find((u) => u.uid === action.altExertUid && isOrganismActive(state, u) && !u.exerted && !u.acclimating) : p.board.find(
            (u) => !u.isWasteland && !u.parasiteFor && isOrganismActive(state, u) && !u.exerted && !u.acclimating && cardDef(u.defId).kind === def.altExertCost.creatureKind && cardDef(u.defId).aspects.some((a) => def.altExertCost.aspects.includes(a))
          );
          if (exertedAlly) {
            exertedAlly.exerted = true;
            discount = def.altExertCost.discount;
          }
        }
      }
      const effectiveCost = Math.max(0, def.manaCost - discount);
      const payment = resolveManaPayment(state, action.player, effectiveCost, def.aspectPips, def.anyOfPip, action.manaPayment);
      spendManaPayment(state, p, payment, effectiveCost);
      const affectedUids = [];
      const stressedUids = [];
      let subtitle = def.rulesText;
      let biomassDelta;
      switch (def.id) {
        case "flash_heat": {
          const targetPlant = p.board.find((u) => u.uid === action.targetUid && !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Plant" && !u.stressed) ?? p.board.find((u) => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Plant" && !u.stressed);
          if (targetPlant) {
            affectedUids.push(targetPlant.uid);
            if (applyStress(state, targetPlant, "Flash Heat", true)) stressedUids.push(targetPlant.uid);
          }
          p.bonusMana.A += 2;
          subtitle = "+2 Arid Energy this Generation";
          addLog(state, `${p.name} cast Flash Heat (+2 Arid Energy)!`);
          break;
        }
        case "wildfire_regrowth": {
          const targetPlant = p.board.find((u) => u.uid === action.targetUid && !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Plant" && !u.stressed) ?? p.board.find((u) => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Plant" && !u.stressed);
          if (targetPlant) {
            affectedUids.push(targetPlant.uid);
            if (applyStress(state, targetPlant, "Wildfire Regrowth", true)) stressedUids.push(targetPlant.uid);
          }
          let refreshed = 0;
          for (const pl of p.board) {
            if (pl.uid === targetPlant?.uid) continue;
            if (!pl.stressed && !pl.parasiteFor && pl.exerted && (pl.isWasteland || cardDef(pl.defId).kind === "Plant")) {
              pl.exerted = false;
              refreshed += 1;
              affectedUids.push(pl.uid);
            }
          }
          drawCards(state, p, 1);
          subtitle = `Refreshed ${refreshed} Plant(s) & drew 1 card!`;
          addLog(state, `${p.name} cast Wildfire Regrowth \u2014 refreshed ${refreshed} Plant(s) & drew 1!`);
          break;
        }
        case "scorching_drought": {
          const oppPlant = opp.board.find((u) => u.uid === action.targetUid && !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Plant" && !u.stressed) ?? opp.board.find((u) => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Plant" && !u.stressed && u.exerted) ?? opp.board.find((u) => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Plant" && !u.stressed);
          let parchMsg = "2-Gen Weather (+1F Arid Prey)";
          if (oppPlant) {
            affectedUids.push(oppPlant.uid);
            const res = parchPlant(state, oppPlant, "Scorching Drought");
            if (res.stressedNow) stressedUids.push(oppPlant.uid);
            parchMsg = res.stressedNow ? `Parched Exerted ${cardDef(oppPlant.defId).name} \u2192 Stressed immediately!` : res.parchedArmed ? `Parched ${cardDef(oppPlant.defId).name} (Stresses if Exerted this Gen!)` : `${cardDef(oppPlant.defId).name} resisted (Weathered)!`;
          }
          const wf = castWeatherFront(state, def, action.player);
          subtitle = wf.mode === "forecast" ? `${parchMsg} \xB7 Forecast queued for next Dawn!` : `${parchMsg} \xB7 Active 2 Gens!`;
          addLog(
            state,
            wf.mode === "forecast" ? `${p.name} queued Scorching Drought in the Forecast (rolls in next Dawn)!` : `${p.name} unleashed Scorching Drought (2 Gens)!`
          );
          break;
        }
        case "sandstorm": {
          const wf = castWeatherFront(state, def, action.player);
          subtitle = wf.mode === "forecast" ? "Forecast queued for next Dawn: Exposed \u22642F non-Arid, non-Weathered Prey Stress at Dusk" : "Active 2 Gens: Exposed \u22642F non-Arid, non-Weathered Prey Stress at Dusk";
          addLog(
            state,
            wf.mode === "forecast" ? `${p.name} queued Sandstorm in the Forecast (rolls in next Dawn)!` : `${p.name} summoned Sandstorm (2 Gens)!`
          );
          break;
        }
        case "monsoon_flood": {
          const wf = castWeatherFront(state, def, action.player);
          subtitle = wf.mode === "forecast" ? "Forecast queued for next Dawn: \u22653F Prey Scare-shielded & Niche wins +1 Dawn Draw" : "Active 2 Gens: \u22653F Prey Scare-shielded & Niche wins grant +1 Bonus Dawn Draw";
          addLog(
            state,
            wf.mode === "forecast" ? `${p.name} queued Monsoon Flood in the Forecast (rolls in next Dawn)!` : `${p.name} summoned Monsoon Flood (2 Gens)!`
          );
          break;
        }
        case "polar_blizzard": {
          const wf = castWeatherFront(state, def, action.player);
          subtitle = wf.mode === "forecast" ? "Forecast queued for next Dawn: disables Named Slots & blocks non-Weathered Drift/Ambush!" : "Active 2 Gens: disables Named Slot bonuses & blocks non-Weathered Drift/Ambush!";
          addLog(
            state,
            wf.mode === "forecast" ? `${p.name} queued Polar Blizzard in the Forecast (rolls in next Dawn)!` : `${p.name} unleashed Polar Blizzard (2 Gens)!`
          );
          break;
        }
        case "mycelial_bloom":
        case "cordyceps_bloom":
        case "hibernation_den": {
          if (!state.activeAdaptations) state.activeAdaptations = [];
          state.activeAdaptations.push({
            uid: makeUid(def.id, state),
            defId: def.id,
            owner: action.player,
            name: def.name
          });
          subtitle = `Permanent Adaptation active: ${def.rulesText}`;
          addLog(state, `${p.name} evolved permanent Adaptation: ${def.name}!`);
          break;
        }
        case "snap_freeze": {
          const oppPlant = opp.board.find((u) => u.uid === action.targetUid && !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Plant" && !u.stressed) ?? opp.board.find((u) => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Plant" && !u.stressed && u.exerted) ?? opp.board.find((u) => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Plant" && !u.stressed);
          if (oppPlant) {
            affectedUids.push(oppPlant.uid);
            const res = parchPlant(state, oppPlant, "Snap Freeze");
            if (res.stressedNow) stressedUids.push(oppPlant.uid);
            subtitle = res.stressedNow ? `Parched Exerted ${cardDef(oppPlant.defId).name} \u2192 Stressed immediately!` : res.parchedArmed ? `Parched ${cardDef(oppPlant.defId).name} (Stresses if Exerted this Gen!)` : `${cardDef(oppPlant.defId).name} resisted (Weathered)!`;
            addLog(state, `${p.name} cast Snap Freeze on ${cardDef(oppPlant.defId).name}!`);
          } else {
            subtitle = "Snap Freeze fizzled (no target)";
          }
          break;
        }
        case "glacier_seal": {
          const targetNicheId = action.targetNicheId && state.activeNiches.includes(action.targetNicheId) && !isNicheLocked(state, action.targetNicheId) ? action.targetNicheId : state.activeNiches.find((id) => !isNicheLocked(state, id));
          if (targetNicheId) {
            if (!state.lockedNiches) state.lockedNiches = [];
            state.lockedNiches.push(targetNicheId);
            const nicheName = NICHES[targetNicheId]?.name ?? targetNicheId;
            subtitle = `Sealed ${nicheName} \u2014 no more Commits or Ambushes this Gen!`;
            addLog(state, `${p.name} cast Glacier Seal on ${nicheName}!`);
          }
          break;
        }
        case "sunbaked_frenzy": {
          const contestingPred = p.board.find(
            (u) => !u.stressed && !u.parasiteFor && u.location.zone === "niche" && cardDef(u.defId).kind === "Predator" && cardDef(u.defId).aspects.includes("A")
          );
          const targetPred = contestingPred ?? exertedAlly;
          if (targetPred) {
            targetPred.tempThreat += 2;
            affectedUids.push(targetPred.uid);
          }
          awardBiomass(state, action.player, 1, "Sunbaked Frenzy");
          biomassDelta = { player: action.player, amount: 1, reason: "Sunbaked Frenzy" };
          subtitle = targetPred ? `${cardDef(targetPred.defId).name} gains +2 Threat this Dusk & +1 direct Biomass!` : "+2 Predator Threat this Dusk & +1 direct Biomass!";
          break;
        }
        case "sonar_pulse": {
          const got = drawCards(state, p, 2);
          subtitle = `Drew ${got} card(s)`;
          addLog(state, `${p.name} cast Sonar Pulse (drew ${got} card(s)).`);
          break;
        }
        case "riptide_shift": {
          const explicitBounce = p.board.find(
            (u) => u.uid === action.targetUid && !u.isWasteland && !u.parasiteFor && u.location.zone === "home" && (cardDef(u.defId).kind === "Prey" || cardDef(u.defId).kind === "Predator") && canBounceUnit(state, action.player, u.uid)
          );
          if (explicitBounce) {
            const bIdx = p.board.findIndex((u) => u.uid === explicitBounce.uid);
            if (bIdx !== -1) {
              p.board.splice(bIdx, 1);
              purgeParasitesOnHost(state, action.player, explicitBounce.uid, `${cardDef(explicitBounce.defId).name} bounced to hand`);
              if (p.hand.length < MAX_HAND_LIMIT) p.hand.push(explicitBounce.defId);
              else p.discardPile.push(explicitBounce.defId);
              syncConstructedNiches(state);
              subtitle = `Bounced ${cardDef(explicitBounce.defId).name} to hand (freed its Food Socket!)`;
              addLog(state, `${p.name} cast Riptide Shift \u2014 bounced ${cardDef(explicitBounce.defId).name} to hand!`);
            }
            break;
          }
          const target = [...p.board, ...opp.board].find((u) => u.uid === action.targetUid && !u.parasiteFor && u.location.zone === "niche") ?? opp.board.find((u) => !u.parasiteFor && u.location.zone === "niche");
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
          const isValidTarget = (u) => {
            if (u.isWasteland || u.parasiteFor || u.location.zone !== "home") return false;
            const d = cardDef(u.defId);
            if (d.kind === "Plant") return !u.stressed;
            return true;
          };
          const target = opp.board.find((u) => u.uid === action.targetUid && isValidTarget(u)) ?? opp.board.find((u) => isValidTarget(u) && u.stressed && cardDef(u.defId).kind !== "Plant") ?? opp.board.find((u) => isValidTarget(u));
          if (target) {
            affectedUids.push(target.uid);
            const targetName = cardDef(target.defId).name;
            const res = applyStressDetailed(state, target, "Crushing Depth", true);
            if (res.applied) stressedUids.push(target.uid);
            siphonBiomass(state, action.player, 1, "Crushing Depth Siphon");
            biomassDelta = { player: action.player, amount: 1, reason: "Crushing Depth Siphon" };
            const sacNote = decomposedName ? ` (Sacrificed ${decomposedName} \u2192 Fodder)` : "";
            subtitle = res.diedToFodder ? `\u{1F480} Double-Stressed ${targetName} \u2192 Fodder & siphoned +1 Biomass!${sacNote}` : res.applied ? `Stressed ${targetName} & siphoned +1 Biomass!${sacNote}` : `Siphoned +1 Biomass!${sacNote}`;
          }
          break;
        }
        case "abyssal_surge": {
          let refreshed = 0;
          for (const pl of p.board) {
            if (!pl.stressed && !pl.parasiteFor && pl.exerted && (pl.isWasteland || cardDef(pl.defId).kind === "Plant") && refreshed < 3) {
              pl.exerted = false;
              refreshed += 1;
              affectedUids.push(pl.uid);
            }
          }
          for (const u of p.board) {
            if (!u.stressed && !u.parasiteFor && (u.location.zone === "drift" || u.faceDown)) {
              const ud = cardDef(u.defId);
              if (ud.kind === "Prey") u.tempForage += 2;
              if (ud.kind === "Predator") u.tempThreat += 1;
              affectedUids.push(u.uid);
            }
          }
          subtitle = `Refreshed ${refreshed} Plants & boosted Drift/Ambush (+2F / +1T)!`;
          addLog(state, `${p.name} cast Abyssal Surge!`);
          break;
        }
      }
      if (def.kind !== "Adaptation") {
        p.discardPile.push(defId);
      }
      recordActionEvent(state, {
        player: action.player,
        kind: "cast_force",
        defId,
        verb: def.kind === "Adaptation" ? "EVOLVED ADAPTATION" : def.kind === "Weather" ? "UNLEASHED WEATHER" : "CAST FORCE",
        title: def.name,
        subtitle,
        nicheId: action.targetNicheId,
        slotId: action.targetSlotId,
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
      if (!src || !isOrganismActive(state, src) || src.exerted) throw new Error("Organism cannot activate ability");
      if (src.acclimating) throw new Error("Creature is Acclimating until next Dawn");
      const def = cardDef(src.defId);
      if (!def.canExertAbility) throw new Error("No exert ability");
      if (def.kind === "Plant") {
        exertPlant(state, src);
      } else {
        src.exerted = true;
      }
      const affectedUids = [src.uid];
      const stressedUids = [];
      let subtitle = def.exertAbilityLabel || "Activated ability";
      let biomassDelta;
      if (src.defId === "diamondback_matriarch") {
        const target = opp.board.find((u) => u.uid === action.targetUid && !u.parasiteFor && u.location.zone !== "home") ?? opp.board.find((u) => !u.stressed && !u.parasiteFor && u.location.zone !== "home");
        if (target) {
          affectedUids.push(target.uid);
          const targetName = cardDef(target.defId).name;
          const res = applyStressDetailed(state, target, "Diamondback Venom Strike", true);
          if (res.applied) stressedUids.push(target.uid);
          awardBiomass(state, action.player, 1, "Venom Strike Burn");
          biomassDelta = { player: action.player, amount: 1, reason: "Venom Strike" };
          subtitle = res.diedToFodder ? `\u{1F480} Double-Stressed ${targetName} \u2192 Fodder & gained +1 Biomass!` : `Stressed ${targetName} & gained +1 Biomass!`;
        } else {
          addLog(state, `${p.name} exerted Diamondback Matriarch (no Exposed target).`);
        }
      } else if (src.defId === "archerfish") {
        const target = opp.board.find(
          (u) => u.uid === action.targetUid && !u.stressed && !u.parasiteFor && !u.faceDown && u.location.zone === "niche" && cardDef(u.defId).kind === "Prey"
        ) ?? opp.board.find(
          (u) => !u.stressed && !u.parasiteFor && !u.faceDown && u.location.zone === "niche" && cardDef(u.defId).kind === "Prey"
        );
        if (target) {
          affectedUids.push(target.uid);
          target.tempForage -= 1;
          subtitle = `Sniped ${cardDef(target.defId).name} (-1 Forage this Dusk)!`;
          addLog(state, `${p.name} exerted ${def.name} at Home: Sniped ${cardDef(target.defId).name} (-1F)!`);
        } else {
          addLog(state, `${p.name} exerted ${def.name} (no Exposed rival Prey).`);
        }
      }
      recordActionEvent(state, {
        player: action.player,
        kind: "ability",
        defId: src.defId,
        verb: def.kind === "Plant" ? "FLORA ABILITY" : "CREATURE ABILITY",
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
        const targetPlant = p.board.find((u) => u.uid === action.targetUid && !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Plant" && !u.stressed) ?? p.board.find((u) => !u.isWasteland && !u.parasiteFor && cardDef(u.defId).kind === "Plant" && !u.stressed);
        if (!targetPlant) throw new Error("No Healthy Plant to Stress");
        p.epochAbilityUsedThisGen = true;
        const hit = applyStress(state, targetPlant, "Dr. Solis Burn-Botany", true);
        p.bonusMana.A += 1;
        addLog(state, `Dr. Aris Solis burned ${cardDef(targetPlant.defId).name} for +1 Arid Energy!`);
        recordActionEvent(state, {
          player: action.player,
          kind: "biologist",
          verb: "EPOCH I ABILITY",
          title: "Burn-Botany",
          subtitle: `Stressed ${cardDef(targetPlant.defId).name} for +1 Arid Energy`,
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
        const target = p.board.find((u) => u.uid === action.targetUid && !u.stressed && !u.parasiteFor && (u.location.zone === "drift" || u.faceDown));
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
      if (p.biologistId === "bramble" && p.epoch === 1) {
        const targetWaste = p.board.find((u) => u.uid === action.targetUid && u.isWasteland) ?? p.board.find((u) => u.isWasteland);
        if (!targetWaste) throw new Error("Need face-down Peat or Fodder to reclaim");
        const oldLabel = isFodderUnit(targetWaste) ? "Fodder" : "Peat";
        targetWaste.isWasteland = false;
        targetWaste.pitchKind = void 0;
        targetWaste.defId = "canopy_sprout";
        targetWaste.stressed = false;
        p.epochAbilityUsedThisGen = true;
        addLog(state, `Prof. Bramble reclaimed ${oldLabel} into a Verdant Canopy Sprout (+1V, 1V Socket)!`);
        recordActionEvent(state, {
          player: action.player,
          kind: "biologist",
          defId: "canopy_sprout",
          verb: "EPOCH I ABILITY",
          title: "Reclaim Soil",
          subtitle: `Transformed ${oldLabel} \u2192 Canopy Sprout (+1V, 1V Socket)`,
          affectedUids: [targetWaste.uid]
        });
        advanceTurn(state);
        return state;
      }
      if (p.biologistId === "linnea" && p.epoch === 1) {
        const isEligible = (u) => {
          if (u.isWasteland || u.parasiteFor || !isOrganismActive(state, u)) return false;
          return cardDef(u.defId).kind === "Prey";
        };
        const target = p.board.find((u) => u.uid === action.targetUid && isEligible(u)) ?? p.board.find((u) => isEligible(u) && getBracedValue(u) === 0) ?? p.board.find((u) => isEligible(u));
        if (!target) throw new Error("Need a Healthy Prey to grant Braced 2");
        target.tempBraced = (target.tempBraced ?? 0) + 2;
        p.epochAbilityUsedThisGen = true;
        addLog(state, `Dr. Linnea Frost braced ${cardDef(target.defId).name} with Braced 2 this Generation!`);
        recordActionEvent(state, {
          player: action.player,
          kind: "biologist",
          defId: target.defId,
          verb: "EPOCH I ABILITY",
          title: "Frost-Braced Stock",
          subtitle: `Granted Braced 2 to ${cardDef(target.defId).name} this Gen`,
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
      if (creature.acclimating) {
        throw new Error("Creature is Acclimating until next Dawn");
      }
      const def = cardDef(creature.defId);
      if (action.useDrift && def.keywords.includes("Drift")) {
        if (isPolarBlizzardActive(state) && !isWeatheredDef(def)) {
          throw new Error("Polar Blizzard blocks Drift commits");
        }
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
      if (p.biologistId === "aris" && p.epoch === 2 && def.kind === "Predator" && slot.max === 1 && slotWasEmpty && !p.firstPredatorContestedThisGen) {
        p.firstPredatorContestedThisGen = true;
        creature.tempThreat += 1;
        extraNote += " \xB7 +1T (Epoch II)";
      }
      if (p.biologistId === "bramble" && p.epoch === 2 && def.kind === "Prey" && !p.epochAbilityUsedThisGen) {
        p.epochAbilityUsedThisGen = true;
        const onAbundant = creature.hostUids.some((hUid) => {
          const host2 = findBoardUnit(state, hUid);
          if (!host2 || host2.isWasteland) return false;
          const hd = cardDef(host2.defId);
          return hd.kind === "Plant" && (hd.keywords.includes("Abundant") || (hd.supportCapacity ?? 1) >= 2);
        });
        const bonusF = onAbundant ? 2 : 1;
        creature.tempForage += bonusF;
        extraNote += ` \xB7 +${bonusF}F (Root Network)`;
      }
      if (creature.defId === "desert_ostrich" && slot.max === 1 && slotWasEmpty) {
        creature.tempForage += 1;
        awardBiomass(state, action.player, 1, "Desert Ostrich Sprint");
        biomassDelta = { player: action.player, amount: 1, reason: "First-Mover Sprint" };
        extraNote += " \xB7 +1F & +1 Bio!";
      }
      if (creature.defId === "emperor_scorpion") {
        const weakPrey = opp.board.filter(
          (u) => !u.stressed && !u.parasiteFor && !u.faceDown && u.location.zone === "niche" && u.location.nicheId === niche.id && cardDef(u.defId).kind === "Prey"
        ).sort((a, b) => (cardDef(a.defId).forage ?? 0) + a.tempForage - ((cardDef(b.defId).forage ?? 0) + b.tempForage))[0];
        if (weakPrey) {
          const wSlot = niche.slots.find((s) => s.id === weakPrey.location.slotId);
          if (!wSlot?.protected) {
            weakPrey.tempForage -= 1;
            affectedUids.push(weakPrey.uid);
            extraNote += ` \xB7 Stung ${cardDef(weakPrey.defId).name} (-1F)!`;
          }
        }
      }
      if (creature.defId === "orca_pod") {
        const shelteredPrey = opp.board.filter((u) => !u.isWasteland && !u.parasiteFor && isOrganismActive(state, u) && u.location.zone === "home" && cardDef(u.defId).kind === "Prey").sort((a, b) => (cardDef(b.defId).forage ?? 0) - (cardDef(a.defId).forage ?? 0))[0];
        if (shelteredPrey) {
          const openSlot = niche.slots.find((s) => s.max > 1) ?? niche.slots[niche.slots.length - 1];
          shelteredPrey.location = { zone: "niche", nicheId: niche.id, slotId: openSlot.id };
          shelteredPrey.faceDown = false;
          affectedUids.push(shelteredPrey.uid);
          extraNote += ` \xB7 Wave-Washed ${cardDef(shelteredPrey.defId).name}!`;
          addLog(state, `Orca Pod wave-washed ${cardDef(shelteredPrey.defId).name} into ${niche.name} (${openSlot.label})!`);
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
    case "EVOLUTION_RUMMAGE": {
      if (state.phase !== "daylight" || state.activePlayer !== action.player) throw new Error("Not your turn");
      const p = state.players[action.player];
      if (!p.pendingEvolutionRummage) throw new Error("No Evolution Rummage available");
      p.pendingEvolutionRummage = false;
      if (action.discardHandIndex !== null && action.discardHandIndex >= 0 && action.discardHandIndex < p.hand.length) {
        const [pitched] = p.hand.splice(action.discardHandIndex, 1);
        p.discardPile.push(pitched);
        drawCards(state, p, 1);
        addLog(state, `${p.name} used Evolution Rummage (pitched ${cardDef(pitched).name}, drew 1 from evolved Library)!`);
        recordActionEvent(state, {
          player: action.player,
          kind: "rummage",
          defId: pitched,
          verb: "EVOLUTION RUMMAGE",
          title: `Rummaged ${cardDef(pitched).name}`,
          subtitle: "Pitched 1 & drew 1 fresh card from evolved Library (free action)"
        });
      } else {
        addLog(state, `${p.name} kept their hand (skipped Evolution Rummage).`);
        recordActionEvent(state, {
          player: action.player,
          kind: "rummage",
          verb: "EVOLUTION RUMMAGE",
          title: "Kept Hand",
          subtitle: "Skipped free Evolution Rummage"
        });
      }
      return state;
    }
    case "HARD_PASS": {
      if (state.phase !== "daylight" || state.activePlayer !== action.player) throw new Error("Not your turn");
      const p = state.players[action.player];
      p.passed = true;
      const claimedInit = !state.firstPassedThisGen;
      let extraPassNote = "";
      if (claimedInit) {
        state.firstPassedThisGen = action.player;
        addLog(state, `${p.name} passed first (claims Initiative & Niche tiebreaker!).`);
        if (p.biologistId === "linnea" && p.epoch === 2) {
          const cleaned = cleanseOneOrganism(state, action.player);
          p.pendingBonusDawnDraw += 1;
          extraPassNote = cleaned ? ` \xB7 Winter Reserve: ${cleaned} & +1 Dawn Draw!` : " \xB7 Winter Reserve: +1 Bonus Dawn Draw!";
          addLog(state, `Dr. Linnea Frost Winter Reserve triggered${extraPassNote}`);
        }
      } else {
        addLog(state, `${p.name} passed.`);
      }
      recordActionEvent(state, {
        player: action.player,
        kind: "hard_pass",
        verb: "HARD PASS",
        title: claimedInit ? "Claimed Initiative" : "Passed Daylight",
        subtitle: (claimedInit ? "Acts first next Gen & wins ties" : "Resolving Dusk!") + extraPassNote
      });
      advanceTurn(state);
      return state;
    }
    case "ASSIGN_DRIFT": {
      if (state.phase !== "dusk_drift") throw new Error("Not in Dusk Drift phase");
      const drifters = getDriftingUnits(state, action.player);
      const affectedUids = [];
      const unlockedNiches = state.activeNiches.filter((id) => !isNicheLocked(state, id));
      for (const u of drifters) {
        const uDef = cardDef(u.defId);
        const eligibleNiches = unlockedNiches.filter(
          (id) => uDef.kind !== "Predator" || uDef.keywords.includes("Pack") || !hasPredatorInNiche(state, action.player, id)
        );
        if (eligibleNiches.length === 0) {
          u.location = { zone: "home" };
          addLog(state, `${uDef.name} returned Home (no eligible open Niche!).`);
          continue;
        }
        const pick = action.assignments[u.uid];
        const fallbackNicheId = eligibleNiches[0];
        const targetNicheId = pick && eligibleNiches.includes(pick.nicheId) ? pick.nicheId : fallbackNicheId;
        const niche = NICHES[targetNicheId];
        let targetSlot = niche.slots.find((s) => s.id === pick?.slotId);
        if (!targetSlot || isSlotLocked(state, niche.id, targetSlot.id) || targetSlot.role !== "Any" && targetSlot.role !== uDef.kind || getSlotOccupants(state, niche.id, targetSlot.id).length >= targetSlot.max) {
          targetSlot = niche.slots.find((s) => s.max > 1) ?? niche.slots[niche.slots.length - 1];
        }
        u.location = { zone: "niche", nicheId: niche.id, slotId: targetSlot.id };
        u.driftChosenNicheId = niche.id;
        affectedUids.push(u.uid);
        addLog(state, `${uDef.name} dropped from Currents into ${niche.name} (${targetSlot.label})!`);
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
var VALID_BIOS = /* @__PURE__ */ new Set(["aris", "mara", "bramble", "linnea"]);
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
app.use(express.json({ limit: "1mb" }));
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
var VALID_REPORT_CATEGORIES = /* @__PURE__ */ new Set(["bug", "balance", "ux", "idea", "note"]);
var FEEDBACK_OWNER_UIDS = new Set(
  (process.env.FEEDBACK_OWNER_UIDS || "QYg91jKuDaMEiQUL2ISACSt8CqG2").split(",").map((s) => s.trim()).filter(Boolean)
);
var FEEDBACK_OWNER_EMAILS = new Set(
  (process.env.FEEDBACK_OWNER_EMAILS || "kevinmojhs@gmail.com").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)
);
var FEEDBACK_RATE_WINDOW_MS = 10 * 60 * 1e3;
var FEEDBACK_RATE_MAX = 20;
var feedbackRateBuckets = /* @__PURE__ */ new Map();
function isRateLimited(ipKey) {
  const now = Date.now();
  const recent = (feedbackRateBuckets.get(ipKey) || []).filter((ts) => now - ts < FEEDBACK_RATE_WINDOW_MS);
  if (recent.length >= FEEDBACK_RATE_MAX) {
    feedbackRateBuckets.set(ipKey, recent);
    return true;
  }
  recent.push(now);
  feedbackRateBuckets.set(ipKey, recent);
  if (feedbackRateBuckets.size > 500) {
    for (const [k, list] of feedbackRateBuckets.entries()) {
      if (list.every((ts) => now - ts >= FEEDBACK_RATE_WINDOW_MS)) feedbackRateBuckets.delete(k);
    }
  }
  return false;
}
app.post("/api/feedback", async (req, res) => {
  try {
    const caller = await verifyCaller(req);
    const verifiedEmail = caller && typeof caller.email === "string" && caller.email_verified === true ? caller.email.trim().toLowerCase() : "";
    const isOwner = Boolean(
      caller && (FEEDBACK_OWNER_UIDS.has(caller.uid) || verifiedEmail && FEEDBACK_OWNER_EMAILS.has(verifiedEmail))
    );
    const trustLevel = isOwner ? "owner" : caller ? "signed_in" : "anonymous";
    if (!isOwner) {
      const forwarded = req.header("x-forwarded-for")?.split(",")[0]?.trim();
      const ipKey = forwarded || req.ip || "unknown";
      if (isRateLimited(ipKey)) {
        res.status(429).json({ error: "Too many field reports submitted recently. Please wait a few minutes." });
        return;
      }
    }
    const body = req.body;
    const rawNote = typeof body?.note === "string" ? body.note.trim() : "";
    if (!rawNote) {
      res.status(400).json({ error: "Please enter a short note before submitting." });
      return;
    }
    if (rawNote.length > 4e3) {
      res.status(400).json({ error: "Report note is too long (max 4,000 characters)." });
      return;
    }
    const category = typeof body?.category === "string" && VALID_REPORT_CATEGORIES.has(body.category) ? body.category : "note";
    let gameFileJson = "";
    if (body?.includeGameFile !== false && body?.gameFile !== void 0) {
      gameFileJson = JSON.stringify(body.gameFile);
      if (gameFileJson.length > 65e4) {
        res.status(413).json({ error: "Attached game file exceeds size limit." });
        return;
      }
    }
    const reportId = `RPT-${generateRoomCode().slice(0, 4)}`;
    const docRef = adminDb.collection("playtestReports").doc(reportId);
    const createdAtIso = (/* @__PURE__ */ new Date()).toISOString();
    const verifiedName = caller ? sanitizeName(
      (typeof caller.name === "string" ? caller.name : void 0) || verifiedEmail.split("@")[0],
      "Signed-in Playtester"
    ) : "Anonymous Guest";
    await docRef.set({
      reportId,
      status: "open",
      category,
      note: rawNote,
      mode: typeof body?.mode === "string" ? body.mode.slice(0, 32) : "unknown",
      screen: typeof body?.screen === "string" ? body.screen.slice(0, 32) : "unknown",
      reporterUid: caller?.uid ?? "anonymous",
      reporterEmail: verifiedEmail,
      reporterName: verifiedName,
      isOwner,
      trustLevel,
      summary: body?.summary ?? null,
      clientContext: body?.clientContext ?? null,
      hasGameFile: gameFileJson.length > 0,
      gameFileBytes: gameFileJson.length,
      gameFileJson,
      createdAtIso,
      createdAt: FieldValue.serverTimestamp()
    });
    res.status(201).json({
      ok: true,
      reportId,
      createdAtIso,
      gameFileBytes: gameFileJson.length,
      trustLevel,
      isOwner
    });
  } catch (err) {
    console.error("Submit feedback error:", err);
    res.status(500).json({ error: "Failed to submit field report." });
  }
});
app.use(
  "/assets",
  express.static(path.join(distDir, "assets"), {
    maxAge: "365d",
    immutable: true
  })
);
app.use(
  "/art",
  express.static(path.join(distDir, "art"), {
    maxAge: "7d",
    setHeaders: (res) => {
      res.setHeader("Cache-Control", "public, max-age=604800, stale-while-revalidate=86400");
    }
  })
);
app.get("/sw.js", (_req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.sendFile(path.join(distDir, "sw.js"));
});
app.get("/manifest.webmanifest", (_req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.type("application/manifest+json");
  res.sendFile(path.join(distDir, "manifest.webmanifest"));
});
app.use(express.static(distDir, { index: false, maxAge: "1h" }));
app.get("/{*splat}", (_req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.sendFile(path.join(distDir, "index.html"));
});
app.listen(port, host, () => {
  console.log(`Biomass Accumulators listening on http://localhost:${port}`);
});
