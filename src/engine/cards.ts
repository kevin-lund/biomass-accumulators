import type {
  Aspect,
  BiologistDef,
  BiologistId,
  CardDefinition,
  FoodRequirement,
  Keyword,
  NicheDef,
  NicheTier,
  SuccessionTier,
} from './types';

export const ASPECT_META: Record<Aspect, { name: string; color: string; bg: string; emoji: string }> = {
  V: { name: 'Verdant', color: '#2c7a4b', bg: '#e6f4ea', emoji: '🌿' },
  A: { name: 'Arid', color: '#c46b24', bg: '#fdf0e2', emoji: '☀️' },
  Q: { name: 'Aquatic', color: '#1f7099', bg: '#e3f3fb', emoji: '💧' },
  F: { name: 'Frigid', color: '#47769c', bg: '#ebf2f9', emoji: '❄️' },
  U: { name: 'Umbral', color: '#6b479e', bg: '#f1eaf9', emoji: '🌙' },
};

// =============================================================================
// 10 CANONICAL DL-026 BIOLOGISTS (1 Atomic Line per Slot)
// =============================================================================
export const BIOLOGISTS: Record<BiologistId, BiologistDef> = {
  aris_solis: {
    id: 'aris_solis',
    biomeId: 'VA_SAVANNA',
    biomeName: 'Savanna',
    name: 'Dr. Aris Solis',
    title: 'The Scorched-Earth Ecologist',
    aspects: ['V', 'A'],
    sigil: '🔥',
    portraitSrc: '/art/biologists/aris.webp',
    portraitFocus: '50% 18%',
    tagline: 'Thermal-burst Flora acceleration, relentless Savanna stampedes, and sky-clearing strikes.',
    basePassive: {
      name: 'Ash-Fed Momentum',
      text: '1/Gen when a friendly Flora becomes Stressed during Daylight, give a friendly Prey +1F.',
    },
    singleUse: {
      name: 'Controlled Burn',
      shape: 'pure_burst',
      cost: 2,
      pips: ['V', 'A'],
      buttonLabel: 'Controlled Burn (2E)',
      prereqLabel: 'Epoch II+ · Stress 1 Healthy Flora',
      text: '2E (1V+1A) + Stress 1 Healthy friendly Flora (Epoch II+): Evaporate Active Weather and give 1 friendly Prey +1F this Gen.',
    },
    signatureCardId: 'ash_stride_secretarybird',
    signaturePack: 2,
  },
  mara_vance: {
    id: 'mara_vance',
    biomeId: 'QU_ABYSSAL_TRENCH',
    biomeName: 'Abyssal Trench',
    name: 'Dr. Mara Vance',
    title: 'The Abyssal Cartographer',
    aspects: ['Q', 'U'],
    sigil: '🌊',
    portraitSrc: '/art/biologists/mara.webp',
    portraitFocus: '50% 22%',
    tagline: 'Currents scouting, discounted twilight Ambushes, and deep-sea colonial engines.',
    basePassive: {
      name: 'Bathymetric Drift',
      text: '1/Gen when you commit a Creature to Currents (Drift), Scout 1.',
    },
    singleUse: {
      name: 'Chart the Trench',
      shape: 'paid_unlock',
      cost: 1,
      pips: [['Q', 'U']],
      buttonLabel: 'Chart the Trench (1E)',
      prereqLabel: 'Epoch II+ · Creature in Currents',
      text: '1E (1Q or 1U) (Epoch II+ & friendly Creature in Currents): Draw 1 and unlock permanent — your first Ambush Creature each Gen costs 1 less Energy (min 1).',
    },
    signatureCardId: 'giant_siphonophore',
    signaturePack: 2,
  },
  prof_bramble: {
    id: 'prof_bramble',
    biomeId: 'VU_UNDERSTORY',
    biomeName: 'Understory',
    name: 'Prof. Bramble',
    title: 'The Canopy Mycologist',
    aspects: ['V', 'U'],
    sigil: '🍄',
    portraitSrc: '/art/biologists/bramble.webp',
    portraitFocus: '50% 20%',
    tagline: 'Perish recycling into living Fodder mats and surging wide understory swarms.',
    basePassive: {
      name: 'Spore-Line Audit',
      text: '1/Gen when a friendly Creature Perish triggers, Scout 1.',
    },
    singleUse: {
      name: 'Awaken the Mycorrhiza',
      shape: 'paid_unlock',
      cost: 1,
      pips: [['V', 'U']],
      buttonLabel: 'Awaken Mycorrhiza (1E)',
      prereqLabel: 'Control ≥1 Fodder',
      text: '1E (1V or 1U) (Control ≥1 Fodder): Unlock permanent — your Prey docked on Fodder get +1F in Niches with ≥2 friendly Prey.',
    },
    signatureCardId: 'understory_pangolin',
    signaturePack: 2,
  },
  tariq_al_rifai: {
    id: 'tariq_al_rifai',
    biomeId: 'AQ_TIDAL_OASIS',
    biomeName: 'Tidal Oasis',
    name: 'Dr. Tariq Al-Rifai',
    title: 'Wadi Hydrologist',
    aspects: ['A', 'Q'],
    sigil: '🏜️',
    portraitSrc: '/art/biologists/tariq_al_rifai.webp',
    portraitFocus: '50% 22%',
    tagline: 'Nomadic Prey migrations, ephemeral desert surges, and salt-flat tempo.',
    basePassive: {
      name: 'Wadi Tracking',
      text: '1/Gen when a friendly Prey Migrates (Nomadic), Scout 1.',
    },
    singleUse: {
      name: 'Ephemeral Surge',
      shape: 'pure_burst',
      cost: 2,
      pips: ['A', 'Q'],
      buttonLabel: 'Ephemeral Surge (2E)',
      prereqLabel: 'Epoch II+ · Migratable Prey',
      text: '2E (1A+1Q) (Epoch II+): Move up to 2 friendly Prey to open matching Healthy Flora (counts as Migrating); they get +1F this Gen.',
    },
    signatureCardId: 'alkali_avocet',
    signaturePack: 2,
  },
  katya_voronova: {
    id: 'katya_voronova',
    biomeId: 'FU_PERMAFROST_CAVERN',
    biomeName: 'Permafrost Cavern',
    name: 'Dr. Katya Voronova',
    title: 'Cryo-Mycologist',
    aspects: ['F', 'U'],
    sigil: '🧊',
    portraitSrc: '/art/biologists/katya_voronova.webp',
    portraitFocus: '50% 20%',
    tagline: 'Braced subterranean Ambushes and surgical Double-Stress ice executions.',
    basePassive: {
      name: 'Rime-Veil Ambush',
      text: 'Your Ambush Creatures gain Braced 1 on the Dusk they are revealed.',
    },
    singleUse: {
      name: 'Breach the Ice Vault',
      shape: 'zero_cost_prereq',
      cost: 0,
      pips: [],
      buttonLabel: 'Breach Ice Vault (0E)',
      prereqLabel: 'Epoch II+ · Stressed Opp Creature · Weather or Init',
      text: '0E (Epoch II+, an opposing Creature is Stressed, & Weather Active or Initiative): Stress target already-Stressed opposing Creature (killing it) and draw 1.',
    },
    signatureCardId: 'permafrost_entombment',
    signaturePack: 2,
  },
  nadiya_okafor: {
    id: 'nadiya_okafor',
    biomeId: 'VQ_WETLAND',
    biomeName: 'Wetland Delta',
    name: 'Dr. Nadiya Okafor',
    title: 'Delta Hydrologist',
    aspects: ['V', 'Q'],
    sigil: '🌿',
    portraitSrc: '/art/biologists/nadiya_okafor.webp',
    portraitFocus: '50% 18%',
    tagline: 'Multi-Niche delta control, Constructed Timber Ponds, and sweeping double-Drift currents.',
    basePassive: {
      name: 'Delta Survey',
      text: '1/Gen at Dusk, if you contested ≥2 Niches with friendly Prey, Scout 1.',
    },
    singleUse: {
      name: 'Open the Floodgates',
      shape: 'paid_unlock',
      cost: 2,
      pips: ['V', 'Q'],
      buttonLabel: 'Open Floodgates (2E)',
      prereqLabel: '≥4 Healthy Flora & Drift Prey or Timber Pond',
      text: '2E (1V+1Q) (≥4 Healthy Flora & Drift Prey or Constructed Niche): Unlock permanent 1/Gen — committing a Prey to Currents may also move 1 other ready non-Ambush Prey into Currents.',
    },
    signatureCardId: 'channel_carving_hippo',
    signaturePack: 3,
  },
  linnea_frost: {
    id: 'linnea_frost',
    biomeId: 'QF_POLAR_SEA',
    biomeName: 'Polar Sea',
    name: 'Dr. Linnea Frost',
    title: 'The Glacial Tactician',
    aspects: ['Q', 'F'],
    sigil: '❄️',
    portraitSrc: '/art/biologists/linnea.webp',
    portraitFocus: '48% 18%',
    tagline: 'Initiative discipline, Weather Lingering & Forecast flushing, and Polar Pack dominance.',
    basePassive: {
      name: 'Polar Watch',
      text: 'When you Hard Pass first (Gen 2+), Scout 1.',
    },
    singleUse: {
      name: 'Break the Pack Ice',
      shape: 'pure_burst',
      cost: 1,
      pips: [['Q', 'F']],
      buttonLabel: 'Break Pack Ice (1E)',
      prereqLabel: 'Epoch II+ · Hold Initiative · Weather/Forecast',
      text: '1E (1Q or 1F) (Epoch II+ & hold Initiative): Linger a fading Weather, or Flush the Forecast and draw 1.',
    },
    signatureCardId: 'tusked_narwhal',
    signaturePack: 3,
  },
  layla_kouri: {
    id: 'layla_kouri',
    biomeId: 'AU_NOCTURNAL_DESERT',
    biomeName: 'Nocturnal Desert',
    name: 'Dr. Layla Kouri',
    title: 'Nocturnal Dune Toxicologist',
    aspects: ['A', 'U'],
    sigil: '🌙',
    portraitSrc: '/art/biologists/layla_kouri.webp',
    portraitFocus: '50% 18%',
    tagline: 'High-stakes nocturnal Ambush blood pact — unshackle full daytime power once twilight strikes.',
    basePassive: {
      name: 'Nocturnal Blood',
      text: 'Downside: non-Ambush Prey have -1F (min 1F). Upside (Epoch II+): Ambush Creatures get +1F/+1T if a friendly Flora became Stressed this Daylight.',
    },
    singleUse: {
      name: 'Eclipse Unbound',
      shape: 'unshackled',
      cost: 1,
      pips: [['A', 'U']],
      buttonLabel: 'Eclipse Unbound (1E)',
      prereqLabel: 'Revealed ≥1 Ambush Creature this match',
      text: '1E (1A or 1U) (Revealed ≥1 Ambush Creature this match): Permanently remove the -1F downside from Nocturnal Blood.',
    },
    signatureCardId: 'pallid_fennec',
    signaturePack: 3,
  },
  anara_baatar: {
    id: 'anara_baatar',
    biomeId: 'AF_ALPINE_STEPPE',
    biomeName: 'Alpine Steppe',
    name: 'Dr. Anara Baatar',
    title: 'Steppe Climatologist',
    aspects: ['A', 'F'],
    sigil: '🌪️',
    portraitSrc: '/art/biologists/anara_baatar.webp',
    portraitFocus: '50% 20%',
    tagline: 'Master of sky tempo — Evaporate, Linger, and swap Active Weather straight from hand or Discard.',
    basePassive: {
      name: 'Barometric Sense',
      text: '1/Gen when you Evaporate or Linger a Weather, Scout 1.',
    },
    singleUse: {
      name: 'Solstice Inversion',
      shape: 'paid_unlock',
      cost: 2,
      pips: ['A', 'F'],
      buttonLabel: 'Solstice Inversion (2E)',
      prereqLabel: 'Epoch III · Active Weather · ≥2 Weather actions',
      text: '2E (1A+1F) (Epoch III, Active Weather, & played/changed ≥2 Weathers earlier): Swap Active Weather with a Weather from hand or Discard (enters Fresh).',
    },
    signatureCardId: 'altai_monsoonal_front',
    signaturePack: 3,
  },
  henrik_solberg: {
    id: 'henrik_solberg',
    biomeId: 'VF_BOREAL_TAIGA',
    biomeName: 'Boreal Taiga',
    name: 'Dr. Henrik Solberg',
    title: 'Timberline Dendrochronologist',
    aspects: ['V', 'F'],
    sigil: '🌲',
    portraitSrc: '/art/biologists/henrik_solberg.webp',
    portraitFocus: '50% 18%',
    tagline: 'Disciplined solo-Prey timberline formation that shatters its cap in a Braced spring surge.',
    basePassive: {
      name: 'Timberline Solitude',
      text: 'Downside: Commit at most 1 Prey per Niche. Upside: Your solo Prey in a Niche gets +1F while you control a Healthy Sheltered Prey.',
    },
    singleUse: {
      name: 'Vernal Break',
      shape: 'unshackled',
      cost: 2,
      pips: ['V', 'F'],
      buttonLabel: 'Vernal Break (2E)',
      prereqLabel: 'Epoch II+ · ≥4 Healthy Flora',
      text: '2E (1V+1F) (Epoch II+ & ≥4 Healthy Flora): Permanently lift the 1-Prey-per-Niche cap, and give up to 2 friendly Prey Braced 1 this Gen.',
    },
    signatureCardId: 'timberline_grizzly',
    signaturePack: 3,
  },
};

export const BIOLOGIST_IDS: BiologistId[] = Object.keys(BIOLOGISTS) as BiologistId[];

export function biologistPortraitSrc(biologistId: BiologistId, _epoch: 1 | 2 | 3 = 1): string {
  return BIOLOGISTS[biologistId]?.portraitSrc ?? '/art/biologists/aris.webp';
}

export function biologistPortraitFocus(biologistId: BiologistId, _epoch: 1 | 2 | 3 = 1): string {
  return BIOLOGISTS[biologistId]?.portraitFocus ?? '50% 20%';
}

// =============================================================================
// COMPACT CARD BUILDERS (Core Set v1.5: 140 Cards + 10 Signature + 4 Tokens)
// =============================================================================

function formatFoodReq(req: FoodRequirement): string {
  if (req.kind === 'none') return '';
  if (req.kind === 'invasive_opponent_plant') return 'Invasive: Docks on Rival Flora!';
  if (req.kind === 'invasive_opponent_prey') return 'Invasive: Docks on Rival Prey!';
  const hostWord = req.kind === 'plant' ? 'Flora' : 'Prey';
  if (req.eachAspect && req.eachAspect.length > 0) {
    return `Docks on: ${req.eachAspect.map(a => `1${a}`).join(' + ')} ${hostWord}`;
  }
  const ac = req.aspectCount ?? 1;
  const anyCount = Math.max(0, req.count - ac);
  const aspStr = req.aspectChoices.join('/');
  if (anyCount === 0) return `Docks on: ${ac}${aspStr} ${hostWord}`;
  return `Docks on: ${ac}${aspStr} + ${anyCount}◇ ${hostWord}`;
}

function makeReq(
  kind: 'plant' | 'prey',
  slots: ('ANY' | Aspect[])[]
): FoodRequirement {
  const aspectSlots = slots.filter((s): s is Aspect[] => s !== 'ANY');
  if (aspectSlots.length === 0) {
    return { kind, count: slots.length, aspectChoices: ['V', 'A', 'Q', 'F', 'U'], aspectCount: 0 };
  }
  // Distinct single-aspect requirements like [['V'], ['A']] -> eachAspect: ['V', 'A']
  if (
    aspectSlots.length === slots.length &&
    aspectSlots.every(s => s.length === 1) &&
    new Set(aspectSlots.map(s => s[0])).size > 1
  ) {
    const eachAspect = aspectSlots.map(s => s[0]);
    return { kind, count: slots.length, aspectChoices: Array.from(new Set(eachAspect)), aspectCount: slots.length, eachAspect };
  }
  // All aspect slots share the same allowed set (e.g. [['V'], 'ANY'] or [['Q'], ['Q'], 'ANY'] or [['V','A']])
  return {
    kind,
    count: slots.length,
    aspectChoices: aspectSlots[0],
    aspectCount: aspectSlots.length,
  };
}

function splitPips(pips: (Aspect | Aspect[])[]): { aspectPips: Aspect[]; anyOfPip?: Aspect[]; anyOfPips?: Aspect[][] } {
  const aspectPips: Aspect[] = [];
  const anyOfPips: Aspect[][] = [];
  for (const p of pips) {
    if (Array.isArray(p)) anyOfPips.push(p);
    else aspectPips.push(p);
  }
  return {
    aspectPips,
    anyOfPip: anyOfPips[0],
    anyOfPips: anyOfPips.length > 0 ? anyOfPips : undefined,
  };
}

function flora(
  id: string,
  name: string,
  aspects: Aspect[],
  tier: SuccessionTier,
  manaCost: number,
  pips: (Aspect | Aspect[])[],
  manaOutput: number,
  energyMode: Aspect[] | 'STAR' | 'MIX_VC' | 'MIX_UC',
  supportCapacity: number,
  socketMode: Aspect[] | 'STAR',
  keywords: Keyword[],
  rulesText: string,
  entersExerted = false
): CardDefinition {
  const { aspectPips, anyOfPip, anyOfPips } = splitPips(pips);
  const reqParts: string[] = [];
  if (tier === 1) reqParts.push('Pioneer Flora (1/Gen)');
  else if (tier === 2) reqParts.push('Epoch II Flora');
  else reqParts.push('Megaflora');
  if (entersExerted) reqParts.push('Enters Exerted');
  return {
    id,
    name,
    kind: 'Plant',
    aspects,
    tier,
    manaCost,
    aspectPips,
    anyOfPip,
    anyOfPips,
    biomass: 0,
    manaOutput,
    supportCapacity,
    energyOutputMode: typeof energyMode === 'string' ? energyMode : undefined,
    socketAspectMode: socketMode === 'STAR' ? 'STAR' : undefined,
    entersExerted,
    foodReq: { kind: 'none' },
    playPrereq: { kind: 'none' },
    keywords,
    reqLabel: reqParts.join(' · '),
    rulesText,
  };
}

function prey(
  id: string,
  name: string,
  aspects: Aspect[],
  tier: SuccessionTier,
  manaCost: number,
  pips: (Aspect | Aspect[])[],
  reqSlots: ('ANY' | Aspect[])[],
  supportCapacity: number,
  socketMode: Aspect[] | 'STAR',
  forage: number,
  keywords: Keyword[],
  rulesText: string,
  opts?: {
    invasive?: boolean;
    canExertAbility?: boolean;
    exertAbilityLabel?: string;
    isSignatureFor?: BiologistId;
  }
): CardDefinition {
  const { aspectPips, anyOfPip, anyOfPips } = splitPips(pips);
  const foodReq: FoodRequirement = opts?.invasive
    ? { kind: 'invasive_opponent_plant' }
    : makeReq('plant', reqSlots);
  return {
    id,
    name,
    kind: 'Prey',
    aspects,
    tier,
    manaCost,
    aspectPips,
    anyOfPip,
    anyOfPips,
    biomass: 0,
    forage,
    supportCapacity,
    socketAspectMode: socketMode === 'STAR' ? 'STAR' : undefined,
    foodReq,
    playPrereq: { kind: 'none' },
    keywords,
    reqLabel: formatFoodReq(foodReq),
    rulesText,
    canExertAbility: opts?.canExertAbility,
    exertAbilityLabel: opts?.exertAbilityLabel,
    isSignatureFor: opts?.isSignatureFor,
  };
}

function predator(
  id: string,
  name: string,
  aspects: Aspect[],
  tier: SuccessionTier,
  manaCost: number,
  pips: (Aspect | Aspect[])[],
  reqSlots: ('ANY' | Aspect[])[],
  threat: number,
  keywords: Keyword[],
  rulesText: string,
  opts?: {
    ward?: number;
    isSignatureFor?: BiologistId;
  }
): CardDefinition {
  const { aspectPips, anyOfPip, anyOfPips } = splitPips(pips);
  const foodReq = reqSlots.length > 0 ? makeReq('prey', reqSlots) : { kind: 'none' as const };
  return {
    id,
    name,
    kind: 'Predator',
    aspects,
    tier,
    manaCost,
    aspectPips,
    anyOfPip,
    anyOfPips,
    biomass: 0,
    threat,
    defensiveThreat: opts?.ward,
    supportCapacity: 0,
    foodReq,
    playPrereq: { kind: 'none' },
    keywords,
    reqLabel: formatFoodReq(foodReq),
    rulesText,
    isSignatureFor: opts?.isSignatureFor,
  };
}

function phenom(
  id: string,
  name: string,
  kind: 'Event' | 'Weather' | 'Adaptation',
  aspects: Aspect[],
  tier: SuccessionTier,
  manaCost: number,
  pips: (Aspect | Aspect[])[],
  reqLabel: string,
  rulesText: string,
  opts?: {
    keywords?: Keyword[];
    modalLabels?: string[];
    isSignatureFor?: BiologistId;
  }
): CardDefinition {
  const { aspectPips, anyOfPip, anyOfPips } = splitPips(pips);
  return {
    id,
    name,
    kind,
    aspects,
    tier,
    manaCost,
    aspectPips,
    anyOfPip,
    anyOfPips,
    biomass: 0,
    foodReq: { kind: 'none' },
    playPrereq: { kind: 'none' },
    keywords: opts?.keywords ?? [],
    reqLabel,
    rulesText,
    modalLabels: opts?.modalLabels,
    isSignatureFor: opts?.isSignatureFor,
  };
}

const CORE_CARDS_LIST: CardDefinition[] = [
  // =========================================================================
  // TOKENS (Peat, Fodder, Wandering Predators)
  // =========================================================================
  {
    id: 'barren_soil',
    name: 'Peat',
    kind: 'Plant',
    aspects: [],
    tier: 1,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    supportCapacity: 0,
    manaOutput: 1,
    foodReq: { kind: 'none' },
    playPrereq: { kind: 'none' },
    keywords: [],
    reqLabel: 'Pitch card face-down (1/Gen)',
    rulesText: '+1 Colorless Energy. 0 Food Sockets.',
    isToken: true,
  },
  {
    id: 'fodder_patch',
    name: 'Fodder',
    kind: 'Plant',
    aspects: [],
    tier: 1,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    supportCapacity: 1,
    manaOutput: 0,
    foodReq: { kind: 'none' },
    playPrereq: { kind: 'none' },
    keywords: [],
    reqLabel: 'Pitch card face-down (1/Gen)',
    rulesText: '0 Energy. 1 Neutral ◇ Food Socket (fills any ◇ slot).',
    isToken: true,
  },
  {
    id: 'wandering_predator_2t',
    name: 'Wandering Predator',
    kind: 'Predator',
    aspects: [],
    tier: 2,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    threat: 2,
    supportCapacity: 0,
    foodReq: { kind: 'none' },
    playPrereq: { kind: 'none' },
    keywords: ['Swift'],
    reqLabel: 'Carrion Ridge Token (0 Sockets · 1 Gen)',
    rulesText: 'Ephemeral 2T Predator. Bypasses Acclimating; vanishes after tonight’s Dusk.',
    isToken: true,
    isWanderingToken: true,
  },
  {
    id: 'wandering_predator_3t',
    name: 'Apex Wandering Predator',
    kind: 'Predator',
    aspects: [],
    tier: 3,
    manaCost: 0,
    aspectPips: [],
    biomass: 0,
    threat: 3,
    supportCapacity: 0,
    foodReq: { kind: 'none' },
    playPrereq: { kind: 'none' },
    keywords: ['Swift'],
    reqLabel: 'Frozen Pass Token (0 Sockets · 1 Gen)',
    rulesText: 'Ephemeral 3T Apex Predator. Bypasses Acclimating; vanishes after tonight’s Dusk.',
    isToken: true,
    isWanderingToken: true,
  },

  // =========================================================================
  // 1. MONO VERDANT (V) — 20 Cards
  // =========================================================================
  flora('sunlit_fern', 'Sunlit Fern', ['V'], 1, 0, [], 1, ['V'], 1, ['V'], [], '+1V Energy · 1V Socket.'),
  flora('mossy_fern_glade', 'Mossy Glade', ['V'], 1, 0, [], 1, ['V'], 1, ['V'], [], '+1V Energy · 1V Socket.'),
  prey('woodland_elk', 'Woodland Elk', ['V'], 1, 2, ['V'], [['V'], 'ANY'], 1, ['V'], 3, [], 'Sturdy Pack I Verdant forager.'),
  prey('canopy_finch', 'Canopy Finch', ['V'], 1, 1, ['V'], [['V'], 'ANY'], 1, ['V'], 2, [], 'Flock: +1F in Niches with ≥2 friendly Prey.'),
  phenom('morning_dew', 'Morning Dew', 'Event', ['V'], 1, 1, ['V'], 'Cleanse 1 Friendly', 'Cleanse 1 friendly Organism. Clear Skies: target Prey also gains +1F this Dusk.'),
  phenom('sunbreak_surge', 'Sunbreak Surge', 'Event', ['V'], 1, 1, ['V'], 'Modal Verdant Event', 'Choose: Cleanse 1 friendly; OR friendly Prey +2F Dusk (Clear Skies: Draw 1); OR Exposed rival Prey -2F (min 0).', {
    modalLabels: ['Cleanse 1 (+Draw if Clear)', '+2F Friendly Prey (+Draw if Clear)', '-2F Rival Exposed Prey'],
  }),
  phenom('spring_sunshower', 'Spring Sunshower', 'Weather', ['V'], 1, 1, ['V'], 'Lingering 1-Dusk Weather', 'Lingering. Clear Skies ETB: friendly Prey +1F. Your first Prey each Gen costs 1 less (min 1). Niche Pools +1B.', {
    keywords: ['Lingering'],
  }),
  flora('banyan_grove', 'Banyan Grove', ['V'], 2, 1, ['V'], 1, ['V'], 2, ['V'], ['Abundant'], 'Enters Exerted. +1V Energy · 2V Sockets.', true),
  prey('dam_building_beaver', 'Dam-Building Beaver', ['V'], 2, 2, ['V'], [['V'], 'ANY'], 1, ['V'], 2, ['Displace'], 'While Healthy, opens The Timber Pond (2B · +1C Dawn Energy) Constructed Niche.'),
  prey('bracken_tapir', 'Bracken Tapir', ['V'], 2, 2, ['V'], [['V'], 'ANY'], 1, ['V'], 3, [], 'Lush Canopy: +1F while you control ≥4 Healthy Flora.'),
  predator('canopy_owl', 'Canopy Owl', ['V'], 2, 1, ['V'], [['V']], 0, [], '1-Socket Guardian (Ward 1): reduces incoming Threat in its Niche by 1. Clear Skies commit: Scout 1.', { ward: 1 }),
  predator('timber_wolf', 'Timber Wolf', ['V'], 2, 2, ['V'], [['V'], 'ANY'], 2, ['Pack'], 'Pack: +1T when alongside another friendly Creature in the same Niche.'),
  phenom('root_reclamation', 'Root Reclamation', 'Event', ['V'], 2, 2, ['V'], 'Modal Verdant Event', 'Choose: Reclaim Peat/Fodder into Verdant Flora (+1C if Peat); OR Cleanse 1 + friendly Prey +1F (≥4 Flora: Draw 1).', {
    modalLabels: ['Reclaim Peat/Fodder → V Flora', 'Cleanse +1F (+Draw if ≥4 Flora)'],
  }),
  phenom('pollen_bloom', 'Pollen Bloom', 'Weather', ['V'], 2, 2, ['V'], 'Global Weather', 'Cast into Clear Skies: Bank +1V next Dawn. Niches with ≥2 friendly Prey give those Prey +1F.'),
  phenom('understory_canopy', 'Understory Canopy', 'Adaptation', ['V'], 2, 2, ['V'], 'Permanent Adaptation', 'Your Organisms are sheltered from hostile Weather penalties (New Moon, Haboob).'),
  flora('cathedral_redwood', 'Cathedral Redwood', ['V'], 3, 2, ['V'], 2, 'MIX_VC', 2, ['V'], ['Abundant'], 'Megaflora. Enters Exerted. +1V+1C Energy · 2V Sockets.', true),
  prey('forest_gaur', 'Forest Gaur', ['V'], 3, 3, ['V', 'V'], [['V'], 'ANY'], 1, ['V'], 4, ['Displace'], 'ETB: Other friendly Prey get +1F this Gen. Aura: Other friendly Prey in its Niche get +1F.'),
  predator('silverback_guardian', 'Silverback Guardian', ['V'], 3, 3, ['V', 'V'], [['V'], 'ANY'], 1, ['Displace'], 'Apex Guardian (Ward 3): shields -3 incoming rival Threat in its Niche.', { ward: 3 }),
  phenom('primeval_climax', 'Primeval Climax', 'Adaptation', ['V'], 3, 4, ['V', 'V'], 'Permanent Climax Engine', 'Dusk: If you control ≥4 Healthy Flora and contested ≥2 Niches, +1 Biomass per Niche won (max +3B).'),
  phenom('overgrowth_cataclysm', 'Overgrowth Cataclysm', 'Event', ['V'], 3, 5, ['V', 'V'], 'Climax Surge Event', 'Double your Prey Forage in target Niche this Dusk, and open a temporary 4B Sunlit Glade Niche!'),

  // =========================================================================
  // 2. MONO AQUATIC (Q) — 20 Cards
  // =========================================================================
  flora('kelp_bed', 'Kelp Bed', ['Q'], 1, 0, [], 1, ['Q'], 1, 'STAR', [], '+1Q Energy · 1 Any-Aspect ★ Socket.'),
  flora('tidal_estuary', 'Tidal Estuary', ['Q'], 1, 0, [], 1, 'STAR', 1, ['Q'], [], 'Enters Exerted. +1 Any-Aspect ★ Energy · 1Q Socket.', true),
  prey('krill_swarm', 'Krill Swarm', ['Q'], 1, 1, ['Q'], [['Q'], 'ANY'], 1, 'STAR', 1, ['Perish'], 'ETB: Scout 1. Provides 1 ★ Socket. Perish: Draw 1.'),
  prey('reef_manta', 'Reef Manta', ['Q'], 1, 2, ['Q'], [['Q'], 'ANY'], 1, ['Q'], 2, ['Nomadic'], 'Solo in Niche + Sheltered friendly Prey at Home: +1F.'),
  phenom('ebb_and_flow', 'Ebb and Flow', 'Event', ['Q'], 1, 1, ['Q'], 'Modal Aquatic Event', 'Scout 1. Choose: Draw 1 & Migrate 1 friendly Prey; OR Exposed rival Prey -1F (min 1), strip Named Slot, & Draw 1.', {
    modalLabels: ['Draw 1 & Migrate Prey', 'Debuff Rival Exposed Prey & Draw 1'],
  }),
  phenom('riptide', 'Riptide', 'Event', ['Q'], 1, 2, ['Q'], 'Unanchored Bounce', 'Return an unanchored Creature to hand (yours: Draw 1; rival Exposed/Stressed: Scout 1).'),
  phenom('high_tide', 'High Tide', 'Weather', ['Q'], 1, 2, ['Q'], 'Global Weather', 'ETB: Scout 2. Solo friendly Prey in any Niche gains +1F.'),
  flora('giant_kelp', 'Giant Kelp', ['Q'], 2, 1, ['Q'], 2, ['Q'], 1, 'STAR', [], 'Enters Exerted. +2Q Energy · 1 Any-Aspect ★ Socket.', true),
  prey('cleaner_wrasse', 'Cleaner Wrasse', ['Q'], 2, 1, ['Q'], [['Q']], 0, ['Q'], 0, ['ShelterOnly'], '1-Socket Symbiote (stays Home). ETB/Exert: Cleanse 1 friendly Creature.', {
    canExertAbility: true,
    exertAbilityLabel: 'Cleanse Ally',
  }),
  prey('leatherback_voyager', 'Leatherback Voyager', ['Q'], 2, 2, ['Q'], [['Q'], 'ANY'], 1, ['Q'], 3, ['Drift'], 'Solo in Niche: +1F and Gorge 1 (+1B on uncontested/margin win).'),
  predator('orca_outrider', 'Orca Outrider', ['Q'], 2, 1, ['Q'], [['Q']], 1, ['Pack'], '1-Socket Pack Predator (+1T with ally; +1 extra T with 2+ friendly Predators here).'),
  predator('hammerhead_shark', 'Hammerhead Shark', ['Q'], 2, 2, ['Q'], [['Q'], 'ANY'], 2, ['Drift', 'Nomadic', 'Pack'], 'Flexible Currents & Pack apex hunter.'),
  phenom('tidal_surge', 'Tidal Surge', 'Event', ['Q'], 2, 2, ['Q'], 'Modal Aquatic Event', 'Scout 1. Choose: Cleanse 1 friendly; OR send ready Prey to Currents (Drift); OR Flush Forecast & Draw 1.', {
    modalLabels: ['Cleanse 1 Friendly', 'Send Prey to Currents', 'Flush Forecast & Draw 1'],
  }),
  phenom('upwelling', 'Upwelling', 'Event', ['Q'], 2, 2, ['Q'], 'Modal Aquatic Event', 'Scout 1. Choose: Niche/Currents Prey +2F (solo: Draw 1); OR Predator +1T & Pack Dusk.', {
    modalLabels: ['+2F Committed Prey (Solo: Draw 1)', '+1T & Pack to Predator'],
  }),
  phenom('reef_sanctuary', 'Reef Sanctuary', 'Adaptation', ['Q'], 2, 2, ['Q'], 'Permanent Adaptation', '1/Gen when committing to Currents: Scout 1. Win a Niche with a Drift Creature: Draw 1.'),
  prey('blue_whale', 'Blue Whale', ['Q'], 3, 4, ['Q', 'Q'], [['Q'], ['Q'], 'ANY'], 0, ['Q'], 7, ['Drift', 'Gorge 2', 'Displace'], 'Colossal 3-Socket Apex Prey. Displace ETB: Bounce 1 unanchored Exposed/Stressed rival Creature.'),
  predator('orca_matriarch', 'Orca Matriarch', ['Q'], 3, 4, ['Q', 'Q'], [['Q'], 'ANY'], 4, ['Pack'], 'ETB: Scout 2. Overwhelm with ≥2 friendly Predators here: Draw 1.'),
  phenom('jet_stream', 'Jet Stream', 'Weather', ['Q'], 3, 3, ['Q', 'Q'], 'Sky-Authority Weather', 'ETB: Scout 3, Draw 1, & immediately override non-Lingering Active Weather! Friendly Prey gain Drift.'),
  phenom('pelagic_mastery', 'Pelagic Mastery', 'Adaptation', ['Q'], 3, 3, ['Q', 'Q'], 'Permanent Climax Engine', 'Dusk: If you have a Sheltered Prey at Home and win a Niche with a solo Prey, +1 Biomass.'),
  phenom('maelstrom', 'Maelstrom', 'Event', ['Q'], 3, 4, ['Q', 'Q'], 'Climax Bounce Event', 'Return up to 2 unanchored Exposed/Stressed rival Creatures to hand, Drift 1 ready Prey, & Scout 2.'),

  // =========================================================================
  // 3. MONO UMBRAL (U) — 20 Cards
  // =========================================================================
  flora('shadowcap_mycelium', 'Shadowcap Mycelium', ['U'], 1, 0, [], 1, ['U'], 1, ['U'], [], '+1U Energy · 1U Socket.'),
  flora('rot_vein_shelf', 'Rot-Vein Shelf', ['U'], 1, 0, [], 1, ['U'], 1, ['U'], [], '+1U Energy · 1U Socket. Counts as Stressed for Saprophytes.'),
  prey('burying_beetle', 'Burying Beetle', ['U'], 1, 2, ['U'], [['U'], 'ANY'], 1, ['U'], 2, ['Perish'], 'Perish: Flip face-down onto your Flora row as a Fodder token (1◇ Socket).'),
  prey('marrow_millipede', 'Marrow Millipede', ['U'], 1, 1, ['U'], [['U'], 'ANY'], 1, ['U'], 2, ['Saprophyte'], 'Saprophyte: +1F if docked on Stressed Flora, Rot-Vein Shelf, Nurse Log, or under Peat Fog.'),
  prey('death_cap_hopper', 'Death-Cap Hopper', ['U'], 1, 2, ['U'], [['U'], 'ANY'], 1, ['U'], 2, ['Ambush', 'Perish'], 'Ambushed: self-Stresses after Dusk. Perish (if Exposed/Dusk): Stress 1 Exposed rival Creature.'),
  phenom('festering_wound', 'Festering Wound', 'Event', ['U'], 1, 2, ['U'], 'Target Exposed/Stressed', 'Stress target Exposed or already-Stressed rival Creature (Draw 1 if this kills it).'),
  phenom('spore_snare', 'Spore Snare', 'Event', ['U'], 1, 1, ['U'], 'Target Exposed Rival Prey', 'Stress target Exposed rival Prey with ≤2F (or exile 2 from Discard to Stress any Exposed rival Prey).'),
  phenom('peat_fog', 'Peat Fog', 'Weather', ['U'], 1, 1, ['U'], 'Global Weather', 'All Flora count as Stressed for Saprophytes. Dusk: If your Creature died or was Overwhelmed, Draw 1.'),
  prey('cordyceps_tendril', 'Cordyceps Tendril', ['U'], 2, 2, ['U'], ['ANY'], 0, ['U'], 0, ['Invasive'], 'Parasite on rival Flora: clogs 1 Socket; Dusk drains +1B if rival harvested ≥2B.', {
    invasive: true,
  }),
  prey('dusk_leech_moth', 'Dusk-Leech Moth', ['U'], 2, 3, ['U'], [['U'], 'ANY'], 1, ['U'], 2, ['Ambush'], '+1F while Weather is Active. Survives Dusk where rival harvests ≥1B: Siphon 1 Biomass!'),
  predator('marrow_jackal', 'Marrow Jackal', ['U'], 2, 1, ['U'], [['U']], 1, ['Saprophyte', 'Perish'], '1-Socket Predator. Perish: Exile 2 from Discard to Draw 1.'),
  predator('trapdoor_huntsman', 'Trapdoor Huntsman', ['U'], 2, 3, ['U'], [['U'], 'ANY'], 3, ['Ambush'], 'Overwhelm at Dusk: Exile 1 card from rival Discard & +1 Hunt Bounty Biomass.'),
  phenom('new_moon', 'New Moon', 'Weather', ['U'], 2, 2, ['U'], 'Global Weather', 'Non-Weathered Creatures take +1 Scare at Dusk (unless shielded by Understory Canopy).'),
  phenom('mycelial_network', 'Mycelial Network', 'Adaptation', ['U'], 2, 2, ['U'], 'Permanent Adaptation', '1/Gen: Exile 2 cards from Discard to Cleanse 1 friendly Creature or give +1F/+1T Dusk.'),
  flora('titan_corpse_flower', 'Titan Corpse-Flower', ['U'], 3, 2, ['U'], 2, 'MIX_UC', 1, ['U'], [], 'Megaflora. Enters Exerted. +1U+1C Energy · 1U Socket. Cast under Active Weather: Draw 1.', true),
  prey('spore_crown_stag', 'Spore-Crown Stag', ['U'], 3, 3, ['U'], [['U'], 'ANY'], 1, ['U'], 4, ['Perish'], 'Exert/Exile 1 from Discard: +2F Dusk. Perish: Flips into Umbral Soil (+1U · 1U Socket).', {
    canExertAbility: true,
    exertAbilityLabel: 'Exile 1 (+2F)',
  }),
  predator('nocturne_shrike', 'Nocturne Shrike', ['U'], 3, 4, ['U', 'U'], [['U'], 'ANY'], 4, ['Ambush'], 'Ambush reveal with ≥3 cards in shared Discard: +1T & +1B on Overwhelm!'),
  phenom('reapers_toll', "Reaper's Toll", 'Event', ['U'], 3, 3, ['U', 'U'], 'Exile 2 · Target Stressed', 'Exile 2 from Discard: Destroy target Stressed Creature. If rival’s, gain +1 Biomass!'),
  phenom('compost_necromancy', 'Compost Necromancy', 'Event', ['U'], 3, 4, ['U', 'U'], 'Reanimate from Discard', 'Reanimate the strongest non-Invasive Creature from EITHER Discard pile into open sockets with Swift!'),
  phenom('black_spore_blight', 'Black-Spore Blight', 'Event', ['U'], 3, 5, ['U', 'U'], 'Exile 4 · Target Niche', 'Exile 4 from Discard: Stress up to 2 opposing Prey in target Niche!'),

  // =========================================================================
  // 4. MONO ARID (A) — 20 Cards
  // =========================================================================
  flora('sun_cracked_scrub', 'Sun-Cracked Scrub', ['A'], 1, 0, [], 1, ['A'], 1, ['A'], [], '+1A Energy · 1A Socket.'),
  flora('saguaro_sentinel', 'Saguaro Sentinel', ['A'], 1, 0, [], 1, ['A'], 1, ['A'], ['Weathered'], '+1A Energy · 1A Socket. Immune to Parch & Weather Stress.'),
  prey('dune_jerboa', 'Dune Jerboa', ['A'], 1, 1, ['A'], [['A']], 0, ['A'], 2, [], 'Lean 1-Socket Pack I Arid pioneer (0 provided sockets).'),
  prey('pronghorn_runner', 'Pronghorn Runner', ['A'], 1, 2, ['A'], [['A'], 'ANY'], 1, ['A'], 2, ['Swift'], 'Swift: Can contest immediately and gets +1F on its entry Generation!'),
  prey('canyon_jackal', 'Canyon Jackal', ['A'], 1, 2, ['A'], [['A'], 'ANY'], 1, ['A'], 3, ['Scavenge', 'Perish'], 'Scavenge (+1B on close loss). Perish (Daylight): +1A floating Energy.'),
  phenom('solar_surge', 'Solar Surge', 'Event', ['A'], 1, 0, [], 'Stress 1 Healthy Flora', 'Stress 1 Healthy friendly Flora: Gain +2A floating Energy this Generation.'),
  phenom('scorched_charge', 'Scorched Charge', 'Event', ['A'], 1, 1, ['A'], 'Target Friendly Prey', 'Target friendly Prey gains +2F this Dusk; if it survives on the winning side, +1 Biomass!'),
  phenom('nomads_instinct', "Nomad's Instinct", 'Adaptation', ['A'], 1, 1, ['A'], 'Permanent Adaptation', '1/Gen: Migrate 1 friendly Prey, OR (if a friendly Flora became Stressed this Gen) Rummage 1.'),
  flora('alkali_saltpan', 'Alkali Saltpan', ['A'], 2, 1, ['A'], 2, ['A'], 1, ['A'], ['Weathered'], 'Enters Exerted. +2A Energy · 1A Socket. Immune to Parch.', true),
  prey('collared_peccary', 'Collared Peccary', ['A'], 2, 2, ['A'], [['A'], 'ANY'], 1, ['A'], 3, ['Weathered', 'Displace'], 'Hardy desert displacer immune to Weather hazards.'),
  predator('sidewinder_stalker', 'Sidewinder Stalker', ['A'], 2, 2, ['A', 'A'], [['A']], 2, ['Perish'], '1-Socket Arid ambush striker. Perish: Parch 1 rival non-Weathered Flora.'),
  predator('caracal_striker', 'Caracal Striker', ['A'], 2, 3, ['A', 'A'], [['A'], 'ANY'], 3, ['Swift'], 'Swift Predator. Overwhelming rival Prey awards +1 extra Hunt Bounty Biomass.'),
  phenom('sirocco_break', 'Sirocco Break', 'Event', ['A'], 2, 2, ['A'], 'Modal Arid Event', 'Choose: Parch rival non-Weathered Flora; OR friendly Predator +1T & Evaporate Active Weather.', {
    modalLabels: ['Parch Rival Flora', '+1T Predator & Evaporate Weather'],
  }),
  phenom('sunburn_barrage', 'Sunburn Barrage', 'Event', ['A'], 2, 2, ['A'], 'Target Rival Flora', 'Parch target rival non-Weathered Flora. If rival controls a Stressed Creature, +1 Biomass!'),
  phenom('scorching_drought', 'Scorching Drought', 'Weather', ['A'], 2, 2, ['A'], 'Global Weather', 'Non-Weathered Flora become Parched when Exerted (Stressing them on use!).'),
  prey('gemsbok_charger', 'Gemsbok Charger', ['A'], 3, 3, ['A'], [['A'], 'ANY'], 1, ['A'], 4, ['Nomadic', 'Gorge 1', 'Perish'], 'Perish: Your Predators gain +1T until Dusk.'),
  predator('martial_eagle', 'Martial Eagle', ['A'], 3, 4, ['A', 'A'], [['A'], 'ANY'], 4, ['Swift', 'Apex Displace'], 'Overwhelming rival Prey awards +2 extra Hunt Bounty Biomass!'),
  phenom('red_dust_haboob', 'Red-Dust Haboob', 'Weather', ['A'], 3, 3, ['A', 'A'], 'Climax Desert Weather', 'Dusk: Non-Weathered Creatures take +1 Scare and 1 Exposed non-Weathered Creature is Stressed.'),
  phenom('crucible_grit', 'Crucible Grit', 'Adaptation', ['A'], 3, 2, ['A'], 'Permanent Adaptation', 'Dusk: Whenever an opposing Creature becomes Stressed, +1 Biomass (max 1/Gen).'),
  phenom('pyroclastic_surge', 'Pyroclastic Surge', 'Event', ['A'], 3, 5, ['A', 'A'], 'Climax Burn Event', 'Parch 1 rival non-Weathered Flora, then gain +1 Biomass per Stressed rival Creature (max +2B)!'),

  // =========================================================================
  // 5. MONO FRIGID (F) — 20 Cards
  // =========================================================================
  flora('permafrost_lichen', 'Permafrost Lichen', ['F'], 1, 0, [], 1, ['F'], 1, ['F'], ['Weathered'], '+1F Energy · 1F Socket. Immune to Parch & Weather.'),
  flora('boreal_spruce', 'Boreal Spruce', ['F'], 1, 0, [], 1, ['F'], 1, ['F'], [], '+1F Energy · 1F Socket. Dusk: If un-Exerted & Healthy, Bank +1C next Dawn.'),
  prey('dall_ram', 'Dall Ram', ['F'], 1, 1, ['F'], [['F'], 'ANY'], 1, ['F'], 2, ['Braced 1'], 'Braced 1: Shields -1 incoming Threat.'),
  prey('tundra_caribou', 'Tundra Caribou', ['F'], 1, 2, ['F'], [['F'], 'ANY'], 1, ['F'], 2, ['Weathered'], '+1F while any Weather is Active.'),
  phenom('hoarfrost_shell', 'Hoarfrost Shell', 'Event', ['F'], 1, 1, ['F'], 'Modal Frigid Event', 'Choose: Friendly Prey +1F & Braced 1 Dusk; OR Cleanse 1 Sheltered friendly Organism.', {
    modalLabels: ['+1F & Braced 1 to Prey', 'Cleanse Sheltered Organism'],
  }),
  phenom('rime_squall', 'Rime Squall', 'Weather', ['F'], 1, 1, ['F'], 'Pack I Frigid Weather', 'Blanks Named Slot bonuses for non-Weathered Units; opposing Swift Prey get -1F.'),
  phenom('still_of_winter', 'Still of Winter', 'Event', ['F'], 1, 1, ['F'], 'Modal Frigid Event', 'Choose: Linger fading Weather & Draw 1; OR target Niche Pool -1B & Freeze Named Slot (+Draw 1 if Sheltered).', {
    modalLabels: ['Linger Weather & Draw 1', '-1B Niche Pool & Freeze Slot'],
  }),
  flora('ancient_permafrost_pine', 'Ancient Permafrost Pine', ['F'], 2, 1, ['F'], 2, ['F'], 1, ['F'], ['Weathered'], 'Enters Exerted. +2F Energy · 1F Socket. Immune to Parch.', true),
  prey('musk_ox', 'Musk Ox', ['F'], 2, 2, ['F'], [['F'], 'ANY'], 1, ['F'], 3, ['Braced 2'], 'Exert at Home: Linger a fading Weather.', {
    canExertAbility: true,
    exertAbilityLabel: 'Linger Weather',
  }),
  predator('arctic_wolf', 'Arctic Wolf', ['F'], 2, 1, ['F'], [['F']], 1, ['Pack'], '1-Socket Pack Predator (+1T with ally; +1 extra T with 2+ friendly Predators here).'),
  predator('snow_leopard', 'Snow Leopard', ['F'], 2, 2, ['F'], [['F'], 'ANY'], 3, [], 'Winning a Predator Clash Stresses the defeated rival Predator!'),
  phenom('glacier_seal', 'Glacier Seal', 'Event', ['F'], 2, 2, ['F'], 'Modal Lockout Event', 'Choose: Seal an empty Niche (if ≥2 open); OR Freeze rival ready Flora (+Linger own Weather).', {
    modalLabels: ['Seal Empty Niche', 'Freeze Rival Flora (+Linger)'],
  }),
  phenom('katabatic_gust', 'Katabatic Gust', 'Event', ['F'], 2, 2, ['F'], 'Modal Frigid Event', 'Choose: Committed Predator +1 Clash-T & Clash-Stress; OR up to 2 Prey in Niche gain Braced 1 (+Draw 1 if Weathered).', {
    modalLabels: ['Predator +1 Clash-T & Clash-Stress', 'Up to 2 Niche Prey Braced 1'],
  }),
  phenom('whiteout_blizzard', 'Whiteout Blizzard', 'Weather', ['F'], 2, 2, ['F'], 'Global Weather', 'Blanks non-Weathered Named Slots & limits non-Weathered Niche commits. Uncontested wins +1B!'),
  phenom('winter_reserve', 'Winter Reserve', 'Adaptation', ['F'], 2, 2, ['F'], 'Permanent Adaptation', 'Dawn: Bank +1C per Sheltered Creature (max +2C) & Cleanse 1 Stressed Organism.'),
  prey('woolly_mammoth', 'Woolly Mammoth', ['F'], 3, 4, ['F', 'F'], [['F'], 'ANY'], 1, ['F'], 5, ['Braced 3', 'Displace'], 'Displace ETB: Another friendly Prey gets +1F & Braced 2. Surviving Threat awards +1B!'),
  predator('polar_bear', 'Polar Bear', ['F'], 3, 5, ['F', 'F'], [['F'], 'ANY'], 5, ['Weathered', 'Displace'], '+1T with Initiative. Clash-Stresses defeated Predators; Clean Sweep of rival Prey draws 1!'),
  phenom('polar_vortex', 'Polar Vortex', 'Weather', ['F'], 3, 3, ['F', 'F'], 'Climax Polar Weather', 'Non-Weathered Creatures get -1F & -1T at Dusk; blanks non-Weathered Named Slots!'),
  phenom('permafrost_reign', 'Permafrost Reign', 'Adaptation', ['F'], 3, 4, ['F', 'F'], 'Permanent Climax Engine', 'Glacial Dominance: Uncontested Niche wins award +3 extra Biomass!'),
  phenom('glacial_avalanche', 'Glacial Avalanche', 'Event', ['F'], 3, 5, ['F', 'F'], 'Climax Target Niche', 'Target Niche: Stress 1 rival Exposed Predator, non-Weathered rival Prey -2F (min 1), & optional Linger.'),

  // =========================================================================
  // 6. DUAL-ASPECT BIOMES — 40 Cards (10 Biomes × 4 Cards)
  // =========================================================================
  // V+A Savanna
  flora('umbrella_acacia', 'Umbrella Acacia', ['V', 'A'], 1, 0, [], 1, ['V', 'A'], 1, ['V', 'A'], [], 'Enters Exerted. +1 V/A Energy · 1 V/A Socket.', true),
  prey('wildebeest_stampede', 'Wildebeest Stampede', ['V', 'A'], 2, 2, ['V', 'A'], [['V'], ['A']], 1, ['V', 'A'], 3, ['Nomadic', 'Displace'], '1/Gen on Displace ETB or Migration: give another friendly Prey +1F Dusk.'),
  phenom('dry_season_brushfire', 'Dry-Season Brushfire', 'Event', ['V', 'A'], 2, 2, ['V', 'A'], 'Modal (Stress Flora = Both!)', 'Stress 1 Healthy Flora for BOTH: Evaporate Weather & Rummage 1; OR Niche Prey +1F (Clear Skies + ≥4 Flora: Draw 1).', {
    modalLabels: ['Evaporate & Rummage 1', '+1F Niche Prey (+Draw if Clear & ≥4 Flora)'],
  }),
  prey('savanna_bull_elephant', 'Savanna Bull Elephant', ['V', 'A'], 3, 4, ['V', 'V', 'A', 'A'], [['V'], ['A']], 1, ['V', 'A'], 4, ['Weathered', 'Displace'], 'ETB: Evaporate Weather. Dusk in Niche: Shields -2 incoming rival Threat!'),

  // V+Q Wetland / Delta
  flora('mangrove_roots', 'Mangrove Roots', ['V', 'Q'], 1, 0, [], 1, ['V', 'Q'], 1, ['V', 'Q'], [], 'Enters Exerted. +1 V/Q Energy · 1 V/Q Socket.', true),
  prey('giant_capybara', 'Giant Capybara', ['V', 'Q'], 2, 2, ['V', 'Q'], [['V'], ['Q']], 1, 'STAR', 3, ['Drift'], 'ETB: Scout 1. Provides 1 ★ Socket. Flock: +1F with ≥2 friendly Prey in Niche.'),
  phenom('floodplain_surge', 'Floodplain Surge', 'Event', ['V', 'Q'], 2, 2, ['V', 'Q'], 'Modal V+Q Event', 'Scout 1. Choose: Send up to 2 ready Prey to Currents (Drift); OR Cleanse 1 friendly (Prey gains Nomadic).', {
    modalLabels: ['Drift up to 2 Ready Prey', 'Cleanse 1 (+Nomadic)'],
  }),
  predator('giant_river_otter', 'Giant River Otter', ['V', 'Q'], 3, 4, ['V', 'Q'], [['V'], ['Q']], 3, ['Pack', 'Displace'], 'Displace ETB: Bounce 1 unanchored rival Creature. Pack Dusk: shields -1 rival Threat.'),

  // V+F Boreal Taiga
  flora('taiga_larch', 'Taiga Larch', ['V', 'F'], 1, 0, [], 1, ['V', 'F'], 1, ['V', 'F'], [], 'Enters Exerted. +1 V/F Energy · 1 V/F Socket.', true),
  prey('boreal_moose', 'Boreal Moose', ['V', 'F'], 2, 2, ['V', 'F'], [['V', 'F'], 'ANY'], 1, ['V', 'F'], 3, ['Braced 1'], 'In Niches with ≥2 friendly Prey, shields -1 incoming Threat for all allies there.'),
  predator('taiga_wolverine', 'Taiga Wolverine', ['V', 'F'], 2, 2, ['V', 'F'], [['V', 'F'], 'ANY'], 2, ['Pack'], 'Ward 1: Shields -1 rival Threat in its Niche alongside Pack Threat.', { ward: 1 }),
  phenom('winter_timberline', 'Winter Timberline', 'Event', ['V', 'F'], 3, 2, ['V', 'F'], 'Entwine (≥4 Flora or Init)', 'Mode 1: Niche Prey Braced 2 & allies +1F. Mode 2: Niche Predators +1 Clash-T & Linger own Weather. (≥4 Flora or Init: BOTH!)', {
    modalLabels: ['Braced 2 + Allies +1F', '+1 Clash-T & Linger'],
  }),

  // V+U Mycelial Understory
  flora('nurse_log', 'Nurse Log', ['V', 'U'], 1, 0, [], 1, ['V', 'U'], 1, ['V', 'U'], [], 'Enters Exerted. +1 V/U Energy · 1 V/U Socket. Counts as Stressed for Saprophytes.', true),
  prey('truffle_boar', 'Truffle Boar', ['V', 'U'], 2, 2, ['V', 'U'], [['V'], ['U']], 1, ['V', 'U'], 3, ['Displace', 'Perish'], 'Displace ETB: +1F Dusk. Perish: Flips into a Fodder token (1◇ Socket).'),
  phenom('mycorrhizal_bloom', 'Mycorrhizal Bloom', 'Event', ['V', 'U'], 2, 2, ['V', 'U'], 'Modal V+U Event', 'Mode 1: Sacrifice Prey → Reclaimed V/U Flora. Mode 2: Exile 1 → Niche Prey +1F, Draw 1, & +1B on win w/ ≥2 Prey!', {
    modalLabels: ['Sacrifice Prey → V/U Flora', 'Exile 1: +1F Niche, Draw 1, +1B Win'],
  }),
  predator('clouded_leopard', 'Clouded Leopard', ['V', 'U'], 3, 3, ['V', 'U'], [['V', 'U'], 'ANY'], 3, ['Ambush', 'Pack'], 'Ambush reveal in Niche with another friendly Creature: +1T Dusk!'),

  // A+Q Tidal Oasis
  flora('oasis_date_palm', 'Oasis Date Palm', ['A', 'Q'], 1, 0, [], 1, ['A', 'Q'], 1, ['A', 'Q'], [], 'Enters Exerted. +1 A/Q Energy · 1 A/Q Socket.', true),
  prey('salt_flat_flamingo', 'Salt-Flat Flamingo', ['A', 'Q'], 1, 2, ['A', 'Q'], [['A', 'Q'], 'ANY'], 1, ['A', 'Q'], 2, ['Nomadic'], 'Whenever it Migrates: Scout 1 and gain +1F until Dusk.'),
  predator('wadi_monitor', 'Wadi Monitor', ['A', 'Q'], 2, 3, ['A', 'Q'], [['A'], ['Q']], 3, ['Weathered', 'Displace'], 'Overwhelm at Dusk: Parch 1 rival non-Weathered Flora!'),
  phenom('flash_flood', 'Flash Flood', 'Event', ['A', 'Q'], 3, 3, ['A', 'Q'], 'Modal A+Q Event', 'Choose: Evaporate/Flush Weather; OR Bounce unanchored Creature; OR Migrate up to 2 Prey & Scout 2.', {
    modalLabels: ['Evaporate / Flush Weather', 'Bounce Unanchored Creature', 'Migrate up to 2 Prey & Scout 2'],
  }),

  // A+F Alpine Steppe
  flora('steppe_feathergrass', 'Steppe Feathergrass', ['A', 'F'], 1, 0, [], 1, ['A', 'F'], 1, ['A', 'F'], [], 'Enters Exerted. +1 A/F Energy · 1 A/F Socket.', true),
  prey('altai_ibex', 'Altai Ibex', ['A', 'F'], 2, 2, ['A', 'F'], [['A'], ['F']], 1, ['A', 'F'], 3, ['Nomadic', 'Braced 1'], '1/Gen when Weather changes, Lingers, or Evaporates: Braced +1 & optional free Migrate.'),
  phenom('chinook_melt', 'Chinook Melt', 'Event', ['A', 'F'], 2, 2, ['A', 'F'], 'Modal A+F Event', 'Mode 1: Evaporate Weather (Draw 1; else Rummage 1). Mode 2: Linger/Cleanse Sheltered & Prey +Braced 1.', {
    modalLabels: ['Evaporate (+Draw 1) / Rummage', 'Linger or Cleanse + Braced 1'],
  }),
  predator('steppe_lammergeier', 'Steppe Lammergeier', ['A', 'F'], 3, 4, ['A', 'A', 'F', 'F'], [['A'], ['F']], 4, ['Weathered', 'Displace'], 'Displace ETB: +1T Dusk. If any Creature died/Stressed in its Niche at Dusk: +1 Biomass!'),

  // A+U Nocturnal Desert
  flora('night_blooming_cereus', 'Night-Blooming Cereus', ['A', 'U'], 1, 0, [], 1, ['A', 'U'], 1, ['A', 'U'], [], 'Enters Exerted. +1 A/U Energy · 1 A/U Socket.', true),
  prey('dune_deathstalker', 'Dune Deathstalker', ['A', 'U'], 2, 2, ['A', 'U'], [['A'], ['U']], 1, ['A', 'U'], 2, ['Displace', 'Saprophyte'], 'Saprophyte (+1F on Stressed/Rot/Nurse/Peat Fog). Displace ETB: Parch 1 rival Flora.'),
  predator('horned_sand_viper', 'Horned Sand-Viper', ['A', 'U'], 2, 3, ['A', 'U'], [['A'], ['U']], 2, ['Ambush', 'Weathered'], '+1T while Weather is Active. Overwhelm: Stress 1 rival Flora or +1B!'),
  phenom('scorched_mycelium', 'Scorched Mycelium', 'Adaptation', ['A', 'U'], 3, 3, ['A', 'U'], 'Permanent Adaptation', '1/Gen: Stress 1 Healthy friendly Flora → Draw 1 & give a friendly Creature +1F/+1T Dusk.'),

  // Q+F Polar Sea
  flora('glacial_kelp', 'Glacial Kelp', ['Q', 'F'], 1, 0, [], 1, ['Q', 'F'], 1, ['Q', 'F'], [], 'Enters Exerted. +1 Q/F Energy · 1 Q/F Socket.', true),
  prey('harp_seal', 'Harp Seal', ['Q', 'F'], 1, 2, ['Q', 'F'], [['Q'], ['F']], 1, ['Q', 'F'], 2, ['Braced 1', 'Drift'], 'ETB: Scout 1. Solo in Niche + Sheltered friendly Prey at Home: +1F.'),
  predator('leopard_seal', 'Leopard Seal', ['Q', 'F'], 2, 2, ['Q', 'F'], [['Q', 'F'], 'ANY'], 2, ['Pack'], 'On Commit: May Flush Forecast or Linger your fading Weather.'),
  phenom('calving_glacier', 'Calving Glacier', 'Event', ['Q', 'F'], 3, 3, ['Q', 'F'], 'Entwine (Hold Initiative)', 'Mode 1: Seal empty Niche & Drift 1 Prey. Mode 2: Bounce unanchored rival Prey & Scout 2. (Initiative: BOTH!)', {
    modalLabels: ['Seal Empty Niche & Drift Prey', 'Bounce Rival Prey & Scout 2'],
  }),

  // Q+U Abyssal Trench
  flora('hydrothermal_vent', 'Hydrothermal Vent', ['Q', 'U'], 1, 0, [], 1, ['Q', 'U'], 1, ['Q', 'U'], [], 'Enters Exerted. +1 Q/U Energy · 1 Q/U Socket.', true),
  prey('vampire_squid', 'Vampire Squid', ['Q', 'U'], 2, 2, ['Q', 'U'], [['Q', 'U'], 'ANY'], 1, 'STAR', 3, ['Drift', 'Perish'], 'Provides 1 ★ Socket. Perish: Scout 2 (may bin 1 to Discard).'),
  predator('abyssal_anglerfish', 'Abyssal Anglerfish', ['Q', 'U'], 2, 3, ['Q', 'U'], [['Q', 'U'], 'ANY'], 2, ['Ambush'], 'Ambush reveal after committing to Currents this Gen: +1T Dusk!'),
  phenom('whale_fall', 'Whale Fall', 'Event', ['Q', 'U'], 3, 2, ['Q', 'U'], 'Sacrifice Friendly Creature', 'Sacrifice a friendly Creature: Scout 2, Draw 2, & give an allied Prey +2F Dusk!'),

  // F+U Permafrost Cavern
  flora('glacier_cave_moss', 'Glacier-Cave Moss', ['F', 'U'], 1, 0, [], 1, ['F', 'U'], 1, ['F', 'U'], [], 'Enters Exerted. +1 F/U Energy · 1 F/U Socket.', true),
  prey('rime_back_badger', 'Rime-Back Badger', ['F', 'U'], 2, 2, ['F', 'U'], [['F', 'U'], 'ANY'], 1, ['F', 'U'], 3, ['Braced 2', 'Displace', 'Saprophyte'], 'Armored subterranean burrower thriving on Stressed Flora.'),
  phenom('hollow_permafrost', 'Hollow Permafrost', 'Adaptation', ['F', 'U'], 2, 2, ['F', 'U'], 'Permanent Adaptation', 'Your Ambush & Saprophyte Creatures gain Braced 1 at Dusk; 1/Gen Dusk death draws 1.'),
  predator('permafrost_cave_lion', 'Permafrost Cave-Lion', ['F', 'U'], 3, 3, ['F', 'U'], [['F', 'U'], 'ANY'], 4, ['Ambush', 'Saprophyte'], 'Lethal subterranean apex Ambush Predator.'),

  // =========================================================================
  // 7. DL-026 GUARANTEED EVOLUTION SIGNATURE CARDS — 10 Cards (5 P2 + 5 P3)
  // =========================================================================
  predator('ash_stride_secretarybird', 'Ash-Stride Secretarybird', ['V', 'A'], 2, 2, ['V', 'A'], [['V', 'A']], 1, ['Weathered'], '★ Dr. Aris Solis Signature (P2). 1-Socket Predator. Clear Skies: +1 Clash-T.', {
    isSignatureFor: 'aris_solis',
  }),
  prey('giant_siphonophore', 'Giant Siphonophore', ['Q', 'U'], 2, 2, ['Q', 'U'], [['Q', 'U'], 'ANY'], 1, 'STAR', 3, ['Drift', 'Perish'], '★ Dr. Mara Vance Signature (P2). Provides 1 ★ Socket. Perish: Reclaim 1 Creature from Discard to top of Draw Pile.', {
    isSignatureFor: 'mara_vance',
  }),
  prey('understory_pangolin', 'Understory Pangolin', ['V', 'U'], 2, 2, ['V', 'U'], [['V'], 'ANY'], 1, ['V', 'U'], 3, ['Displace', 'Perish'], '★ Prof. Bramble Signature (P2). Perish: Flips into a Fodder token (1◇ Socket).', {
    isSignatureFor: 'prof_bramble',
  }),
  prey('alkali_avocet', 'Alkali Avocet', ['A', 'Q'], 2, 2, ['A', 'Q'], [['A', 'Q'], 'ANY'], 1, ['A', 'Q'], 2, ['Nomadic', 'Drift'], '★ Dr. Tariq Al-Rifai Signature (P2). Migrated this Gen: +1F & Gorge 1!', {
    isSignatureFor: 'tariq_al_rifai',
  }),
  phenom('permafrost_entombment', 'Permafrost Entombment', 'Event', ['F', 'U'], 2, 2, ['F', 'U'], '★ Katya Signature (P2)', 'Mode 1: Stress Exposed/Stressed rival Creature (Draw 1 if it dies). Mode 2: Sacrifice friendly Creature → Draw 2.', {
    modalLabels: ['Stress Exposed/Stressed Rival (Kill: Draw 1)', 'Sacrifice Friendly Creature → Draw 2'],
    isSignatureFor: 'katya_voronova',
  }),
  prey('channel_carving_hippo', 'Channel-Carving Hippo', ['V', 'Q'], 3, 3, ['V', 'Q'], [['V'], ['Q']], 1, 'STAR', 4, ['Drift'], '★ Dr. Nadiya Okafor Signature (P3). Provides 1 ★ Socket. While Healthy, opens The Timber Pond Constructed Niche!', {
    isSignatureFor: 'nadiya_okafor',
  }),
  predator('tusked_narwhal', 'Tusked Narwhal', ['Q', 'F'], 3, 3, ['Q', 'F'], [['Q', 'F'], 'ANY'], 3, ['Pack', 'Drift', 'Displace'], '★ Dr. Linnea Frost Signature (P3). ETB: Scout 2. Pack + Drift + Displace Polar apex!', {
    isSignatureFor: 'linnea_frost',
  }),
  prey('pallid_fennec', 'Pallid Fennec', ['A', 'U'], 3, 3, ['A', 'U'], [['A'], ['U']], 1, ['A', 'U'], 3, ['Ambush', 'Weathered'], '★ Dr. Layla Kouri Signature (P3). If friendly Flora Stressed this Daylight: Gorge 1!', {
    isSignatureFor: 'layla_kouri',
  }),
  phenom('altai_monsoonal_front', 'Altai Monsoonal Front', 'Weather', ['A', 'F'], 3, 3, ['A', 'F'], '★ Anara Signature (P3)', 'Climax Steppe Weather. Non-Weathered Creatures take -1F & -1T at Dusk; Weathered units gain +1F!', {
    isSignatureFor: 'anara_baatar',
  }),
  predator('timberline_grizzly', 'Timberline Grizzly', ['V', 'F'], 3, 4, ['V', 'F'], [['V', 'F'], 'ANY'], 4, ['Displace'], '★ Dr. Henrik Solberg Signature (P3). Apex Guardian (Ward 2): shields -2 incoming Threat in its Niche!', {
    ward: 2,
    isSignatureFor: 'henrik_solberg',
  }),
];

export const CARDS: Record<string, CardDefinition> = Object.fromEntries(
  CORE_CARDS_LIST.map(c => [c.id, c])
);

// =============================================================================
// 10 DUAL-ASPECT BIOME STARTER DECKS (36 Cards Each: 12 P1 / 12 P2 / 12 P3)
// =============================================================================
export const STARTER_DECKS: Record<BiologistId, { pack1: string[]; pack2: string[]; pack3: string[] }> = {
  aris_solis: {
    pack1: [
      'sunlit_fern', 'mossy_fern_glade', 'sun_cracked_scrub', 'saguaro_sentinel', 'umbrella_acacia',
      'woodland_elk', 'dune_jerboa', 'pronghorn_runner', 'canyon_jackal',
      'spring_sunshower', 'scorched_charge', 'nomads_instinct',
    ],
    pack2: [
      'banyan_grove', 'alkali_saltpan',
      'canopy_owl', 'sidewinder_stalker', 'dam_building_beaver', 'caracal_striker', 'wildebeest_stampede',
      'pollen_bloom', 'understory_canopy', 'sirocco_break', 'sunburn_barrage', 'dry_season_brushfire',
    ],
    pack3: [
      'cathedral_redwood', 'forest_gaur', 'gemsbok_charger', 'martial_eagle', 'savanna_bull_elephant', 'savanna_bull_elephant',
      'primeval_climax', 'overgrowth_cataclysm', 'overgrowth_cataclysm', 'red_dust_haboob', 'pyroclastic_surge', 'pyroclastic_surge',
    ],
  },
  nadiya_okafor: {
    pack1: [
      'sunlit_fern', 'mossy_fern_glade', 'kelp_bed', 'tidal_estuary', 'mangrove_roots',
      'woodland_elk', 'canopy_finch', 'krill_swarm',
      'morning_dew', 'spring_sunshower', 'ebb_and_flow', 'high_tide',
    ],
    pack2: [
      'banyan_grove', 'giant_kelp',
      'canopy_owl', 'orca_outrider', 'dam_building_beaver', 'leatherback_voyager', 'giant_capybara',
      'pollen_bloom', 'root_reclamation', 'tidal_surge', 'upwelling', 'floodplain_surge',
    ],
    pack3: [
      'cathedral_redwood', 'forest_gaur', 'blue_whale', 'orca_matriarch', 'giant_river_otter', 'giant_river_otter',
      'primeval_climax', 'overgrowth_cataclysm', 'overgrowth_cataclysm', 'jet_stream', 'pelagic_mastery', 'maelstrom',
    ],
  },
  henrik_solberg: {
    pack1: [
      'sunlit_fern', 'mossy_fern_glade', 'permafrost_lichen', 'boreal_spruce', 'taiga_larch',
      'woodland_elk', 'dall_ram', 'tundra_caribou',
      'sunbreak_surge', 'still_of_winter', 'hoarfrost_shell', 'rime_squall',
    ],
    pack2: [
      'banyan_grove', 'ancient_permafrost_pine',
      'canopy_owl', 'arctic_wolf', 'bracken_tapir', 'timber_wolf', 'boreal_moose', 'taiga_wolverine',
      'pollen_bloom', 'glacier_seal', 'katabatic_gust', 'winter_reserve',
    ],
    pack3: [
      'cathedral_redwood', 'silverback_guardian', 'woolly_mammoth', 'polar_bear', 'forest_gaur', 'silverback_guardian',
      'primeval_climax', 'overgrowth_cataclysm', 'polar_vortex', 'permafrost_reign', 'glacial_avalanche', 'winter_timberline',
    ],
  },
  prof_bramble: {
    pack1: [
      'sunlit_fern', 'mossy_fern_glade', 'shadowcap_mycelium', 'rot_vein_shelf', 'nurse_log',
      'canopy_finch', 'burying_beetle', 'marrow_millipede', 'death_cap_hopper',
      'sunbreak_surge', 'peat_fog', 'spore_snare',
    ],
    pack2: [
      'banyan_grove',
      'canopy_owl', 'marrow_jackal', 'dam_building_beaver', 'bracken_tapir', 'cordyceps_tendril', 'truffle_boar',
      'root_reclamation', 'new_moon', 'mycelial_network', 'mycorrhizal_bloom', 'mycorrhizal_bloom',
    ],
    pack3: [
      'titan_corpse_flower', 'forest_gaur', 'silverback_guardian', 'spore_crown_stag', 'clouded_leopard', 'clouded_leopard',
      'primeval_climax', 'overgrowth_cataclysm', 'reapers_toll', 'compost_necromancy', 'compost_necromancy', 'black_spore_blight',
    ],
  },
  tariq_al_rifai: {
    pack1: [
      'sun_cracked_scrub', 'saguaro_sentinel', 'kelp_bed', 'tidal_estuary', 'oasis_date_palm',
      'dune_jerboa', 'pronghorn_runner', 'krill_swarm', 'salt_flat_flamingo',
      'scorched_charge', 'riptide', 'ebb_and_flow',
    ],
    pack2: [
      'giant_kelp',
      'sidewinder_stalker', 'orca_outrider', 'collared_peccary', 'caracal_striker', 'leatherback_voyager', 'hammerhead_shark', 'wadi_monitor',
      'sirocco_break', 'sunburn_barrage', 'tidal_surge', 'reef_sanctuary',
    ],
    pack3: [
      'gemsbok_charger', 'martial_eagle', 'blue_whale', 'orca_matriarch', 'martial_eagle',
      'crucible_grit', 'pyroclastic_surge', 'jet_stream', 'pelagic_mastery', 'maelstrom', 'red_dust_haboob', 'flash_flood',
    ],
  },
  anara_baatar: {
    pack1: [
      'sun_cracked_scrub', 'saguaro_sentinel', 'permafrost_lichen', 'boreal_spruce', 'steppe_feathergrass',
      'dune_jerboa', 'pronghorn_runner', 'canyon_jackal', 'tundra_caribou',
      'scorched_charge', 'nomads_instinct', 'still_of_winter',
    ],
    pack2: [
      'alkali_saltpan',
      'sidewinder_stalker', 'arctic_wolf', 'collared_peccary', 'musk_ox', 'caracal_striker', 'altai_ibex',
      'sirocco_break', 'sunburn_barrage', 'scorching_drought', 'chinook_melt', 'chinook_melt',
    ],
    pack3: [
      'gemsbok_charger', 'martial_eagle', 'woolly_mammoth', 'polar_bear', 'steppe_lammergeier', 'steppe_lammergeier',
      'pyroclastic_surge', 'glacial_avalanche', 'crucible_grit', 'polar_vortex', 'permafrost_reign', 'red_dust_haboob',
    ],
  },
  layla_kouri: {
    pack1: [
      'sun_cracked_scrub', 'saguaro_sentinel', 'shadowcap_mycelium', 'rot_vein_shelf', 'night_blooming_cereus',
      'dune_jerboa', 'canyon_jackal', 'burying_beetle',
      'scorched_charge', 'solar_surge', 'nomads_instinct', 'peat_fog',
    ],
    pack2: [
      'alkali_saltpan',
      'sidewinder_stalker', 'marrow_jackal', 'cordyceps_tendril', 'dune_deathstalker', 'horned_sand_viper', 'trapdoor_huntsman',
      'sirocco_break', 'sunburn_barrage', 'scorching_drought', 'new_moon', 'mycelial_network',
    ],
    pack3: [
      'martial_eagle', 'gemsbok_charger', 'spore_crown_stag', 'nocturne_shrike', 'nocturne_shrike',
      'red_dust_haboob', 'pyroclastic_surge', 'crucible_grit', 'reapers_toll', 'black_spore_blight', 'scorched_mycelium', 'scorched_mycelium',
    ],
  },
  linnea_frost: {
    pack1: [
      'kelp_bed', 'tidal_estuary', 'permafrost_lichen', 'boreal_spruce', 'glacial_kelp',
      'krill_swarm', 'reef_manta', 'tundra_caribou', 'harp_seal',
      'ebb_and_flow', 'hoarfrost_shell', 'rime_squall',
    ],
    pack2: [
      'ancient_permafrost_pine',
      'orca_outrider', 'arctic_wolf', 'cleaner_wrasse', 'leatherback_voyager', 'hammerhead_shark', 'musk_ox', 'leopard_seal',
      'tidal_surge', 'reef_sanctuary', 'glacier_seal', 'winter_reserve',
    ],
    pack3: [
      'blue_whale', 'orca_matriarch', 'woolly_mammoth', 'polar_bear', 'blue_whale',
      'jet_stream', 'pelagic_mastery', 'polar_vortex', 'permafrost_reign', 'glacial_avalanche', 'calving_glacier', 'calving_glacier',
    ],
  },
  mara_vance: {
    pack1: [
      'kelp_bed', 'tidal_estuary', 'shadowcap_mycelium', 'rot_vein_shelf', 'hydrothermal_vent',
      'krill_swarm', 'reef_manta', 'burying_beetle', 'death_cap_hopper',
      'riptide', 'ebb_and_flow', 'peat_fog',
    ],
    pack2: [
      'giant_kelp',
      'orca_outrider', 'marrow_jackal', 'leatherback_voyager', 'hammerhead_shark', 'dusk_leech_moth', 'vampire_squid', 'abyssal_anglerfish',
      'tidal_surge', 'upwelling', 'new_moon', 'mycelial_network',
    ],
    pack3: [
      'titan_corpse_flower', 'blue_whale', 'spore_crown_stag', 'nocturne_shrike', 'blue_whale',
      'jet_stream', 'pelagic_mastery', 'maelstrom', 'reapers_toll', 'compost_necromancy', 'black_spore_blight', 'whale_fall',
    ],
  },
  katya_voronova: {
    pack1: [
      'permafrost_lichen', 'boreal_spruce', 'shadowcap_mycelium', 'rot_vein_shelf', 'glacier_cave_moss',
      'dall_ram', 'burying_beetle', 'death_cap_hopper',
      'hoarfrost_shell', 'rime_squall', 'festering_wound', 'spore_snare',
    ],
    pack2: [
      'ancient_permafrost_pine',
      'arctic_wolf', 'marrow_jackal', 'snow_leopard', 'dusk_leech_moth', 'trapdoor_huntsman', 'rime_back_badger',
      'glacier_seal', 'katabatic_gust', 'whiteout_blizzard', 'mycelial_network', 'hollow_permafrost',
    ],
    pack3: [
      'titan_corpse_flower', 'woolly_mammoth', 'polar_bear', 'nocturne_shrike', 'permafrost_cave_lion', 'permafrost_cave_lion',
      'polar_vortex', 'permafrost_reign', 'glacial_avalanche', 'reapers_toll', 'compost_necromancy', 'black_spore_blight',
    ],
  },
};

// =============================================================================
// 16 CORE SET TIERED UTILITY NICHES (DL-023) + TIMBER POND (CONSTRUCTED)
// =============================================================================
export const NICHES: Record<string, NicheDef> = {
  // ---- EARLY GEN 2 (3B Pure Momentum Skirmish) ----
  sunlit_clearing: {
    id: 'sunlit_clearing',
    name: 'Sunlit Clearing',
    epoch: 1,
    nicheTier: 'early_g2',
    biomassPool: 3,
    bountyLabel: '3B · Win: Gen 3 first Niche Creature gets +1F/+1T',
    bountyKey: 'momentum_boon_g3',
    slots: [
      { id: 'lush_patch', label: 'Lush Patch', role: 'Prey', max: 1, bonusForage: 1 },
      { id: 'tree_line', label: 'Tree Line', role: 'Predator', max: 1, bonusThreat: 1 },
      { id: 'open_meadow', label: 'Open Meadow', role: 'Any', max: 99 },
    ],
  },
  alkali_mirage_pan: {
    id: 'alkali_mirage_pan',
    name: 'Alkali Mirage Pan',
    epoch: 1,
    nicheTier: 'early_g2',
    biomassPool: 3,
    bountyLabel: '3B · Win: Rummage 1 & Impulse top card (Gen 3)',
    bountyKey: 'rummage_1_impulse_g3',
    slots: [
      { id: 'salt_crust', label: 'Salt Crust', role: 'Prey', max: 1, bonusForage: 1 },
      { id: 'heat_ridge', label: 'Heat Ridge', role: 'Predator', max: 1, bonusThreat: 1 },
      { id: 'open_pan', label: 'Open Pan', role: 'Any', max: 99 },
    ],
  },

  // ---- EARLY GEN 3 (4B Transitional) ----
  tidal_pool: {
    id: 'tidal_pool',
    name: 'Tidal Pool',
    epoch: 1,
    nicheTier: 'early_g3',
    biomassPool: 4,
    bountyLabel: '4B · Win: Scout 1 & Bank +1C next Dawn',
    bountyKey: 'scout_1_bank_1c',
    slots: [
      { id: 'shallow_rim', label: 'Shallow Rim', role: 'Any', max: 1, bonusForage: 1, bonusThreat: 1 },
      { id: 'open_basin', label: 'Open Basin', role: 'Any', max: 99 },
    ],
  },
  blooming_oasis: {
    id: 'blooming_oasis',
    name: 'Blooming Oasis',
    epoch: 1,
    nicheTier: 'early_g3',
    biomassPool: 4,
    bountyLabel: '4B · Win: Cleanse 1 (or Scout 1)',
    bountyKey: 'cleanse_1_or_scout_1',
    slots: [
      { id: 'waters_edge', label: "Water's Edge", role: 'Prey', max: 1, bonusForage: 1 },
      { id: 'dune_crest', label: 'Dune Crest', role: 'Predator', max: 1, bonusThreat: 1 },
      { id: 'open_sands', label: 'Open Sands', role: 'Any', max: 99 },
    ],
  },

  // ---- EARLY GEN 4 (5B Single Centerpiece) ----
  baobab_watering_hole: {
    id: 'baobab_watering_hole',
    name: 'Baobab Watering Hole',
    epoch: 2,
    nicheTier: 'early_g4',
    biomassPool: 5,
    bountyLabel: '5B · Win: Draw 1 card',
    bountyKey: 'draw_1',
    slots: [
      { id: 'baobab_shade', label: 'Baobab Shade', role: 'Prey', max: 1, bonusForage: 1 },
      { id: 'savanna_bluff', label: 'Savanna Bluff', role: 'Predator', max: 1, bonusThreat: 1 },
      { id: 'open_bank', label: 'Open Bank', role: 'Any', max: 99 },
    ],
  },
  mangrove_labyrinth: {
    id: 'mangrove_labyrinth',
    name: 'Mangrove Labyrinth',
    epoch: 2,
    nicheTier: 'early_g4',
    biomassPool: 5,
    bountyLabel: '5B · Win: Cleanse 1 & Scout 1',
    bountyKey: 'cleanse_1_scout_1',
    slots: [
      { id: 'root_arch', label: 'Root Arch', role: 'Prey', max: 1, bonusForage: 1 },
      { id: 'canopy_snag', label: 'Canopy Snag', role: 'Predator', max: 1, bonusThreat: 1 },
      { id: 'open_channel', label: 'Open Channel', role: 'Any', max: 99 },
    ],
  },
  bioluminescent_understory: {
    id: 'bioluminescent_understory',
    name: 'Bioluminescent Understory',
    epoch: 2,
    nicheTier: 'early_g4',
    biomassPool: 5,
    bountyLabel: '5B · Win: Gain 1 Fodder token (1◇ Socket)',
    bountyKey: 'gain_fodder',
    slots: [
      { id: 'mycelial_ring', label: 'Mycelial Ring', role: 'Prey', max: 1, bonusForage: 1 },
      { id: 'shadow_bough', label: 'Shadow Bough', role: 'Predator', max: 1, bonusThreat: 1 },
      { id: 'open_floor', label: 'Open Floor', role: 'Any', max: 99 },
    ],
  },

  // ---- MID GEN 5 (1 Pure Biomass 5B + 1 Low-Biomass Utility 2B) ----
  great_stampede: {
    id: 'great_stampede',
    name: 'Great Stampede',
    epoch: 2,
    nicheTier: 'mid_primary',
    biomassPool: 5,
    bountyLabel: '5B · Pure Primary Biomass Feast',
    bountyKey: 'biomass_only',
    slots: [
      { id: 'stampede_path', label: 'Stampede Path', role: 'Prey', max: 1, bonusForage: 1 },
      { id: 'apex_overlook', label: 'Apex Overlook', role: 'Predator', max: 1, bonusThreat: 1 },
      { id: 'open_plains', label: 'Open Plains', role: 'Any', max: 99 },
    ],
  },
  carrion_ridge: {
    id: 'carrion_ridge',
    name: 'Carrion Ridge',
    epoch: 2,
    nicheTier: 'mid_utility',
    biomassPool: 2,
    bountyLabel: '2B · Win: Next Dawn 2T Wandering Predator',
    bountyKey: 'wandering_pred_2t',
    slots: [
      { id: 'scavenger_ledge', label: 'Scavenger Ledge', role: 'Prey', max: 1, bonusForage: 1 },
      { id: 'vulture_crag', label: 'Vulture Crag', role: 'Predator', max: 1, bonusThreat: 1 },
      { id: 'open_scree', label: 'Open Scree', role: 'Any', max: 99 },
    ],
  },
  wind_scoured_ridge: {
    id: 'wind_scoured_ridge',
    name: 'Wind-Scoured Ridge',
    epoch: 2,
    nicheTier: 'mid_utility',
    biomassPool: 2,
    bountyLabel: '2B · Win: Seize Initiative next Gen & Draw 1',
    bountyKey: 'seize_initiative_draw_1',
    slots: [
      { id: 'leeward_shelf', label: 'Leeward Shelf', role: 'Prey', max: 1, bonusForage: 1 },
      { id: 'gale_crest', label: 'Gale Crest', role: 'Predator', max: 1, bonusThreat: 1 },
      { id: 'open_ridge', label: 'Open Ridge', role: 'Any', max: 99 },
    ],
  },
  flooded_loam_bank: {
    id: 'flooded_loam_bank',
    name: 'Flooded Loam Bank',
    epoch: 2,
    nicheTier: 'mid_utility',
    biomassPool: 2,
    bountyLabel: '2B · Win: Gain 1 Fodder or 1 Peat (exerted)',
    bountyKey: 'fodder_or_peat',
    slots: [
      { id: 'silt_bar', label: 'Silt Bar', role: 'Prey', max: 1, bonusForage: 1 },
      { id: 'driftwood_perch', label: 'Driftwood Perch', role: 'Predator', max: 1, bonusThreat: 1 },
      { id: 'open_bank', label: 'Open Bank', role: 'Any', max: 99 },
    ],
  },

  // ---- CLIMAX GEN 6+ (1 Pure Biomass 6B + 1 Low-Biomass Utility 2B) ----
  sunken_reef: {
    id: 'sunken_reef',
    name: 'Sunken Reef',
    epoch: 3,
    nicheTier: 'climax_primary',
    biomassPool: 6,
    bountyLabel: '6B · Pure Climax Primary Biomass Feast',
    bountyKey: 'biomass_only',
    slots: [
      { id: 'crown_spire', label: 'Crown Spire', role: 'Prey', max: 1, bonusForage: 1 },
      { id: 'shadow_trench', label: 'Shadow Trench', role: 'Predator', max: 1, bonusThreat: 1 },
      { id: 'open_waters', label: 'Open Waters', role: 'Any', max: 99 },
    ],
  },
  frozen_pass: {
    id: 'frozen_pass',
    name: 'Frozen Pass',
    epoch: 3,
    nicheTier: 'climax_utility',
    biomassPool: 2,
    bountyLabel: '2B · Win: Next Dawn 3T Apex Wandering Predator',
    bountyKey: 'wandering_pred_3t',
    slots: [
      { id: 'sheltered_ledge', label: 'Sheltered Ledge', role: 'Prey', max: 1, bonusForage: 1 },
      { id: 'ice_spire', label: 'Ice Spire', role: 'Predator', max: 1, bonusThreat: 1 },
      { id: 'open_trail', label: 'Open Trail', role: 'Any', max: 99 },
    ],
  },
  moonlit_bone_bed: {
    id: 'moonlit_bone_bed',
    name: 'Moonlit Bone-Bed',
    epoch: 3,
    nicheTier: 'climax_utility',
    biomassPool: 2,
    bountyLabel: '2B · Win: Reclaim 1 card from Discard to hand',
    bountyKey: 'reclaim_discard',
    slots: [
      { id: 'ossuary_hollow', label: 'Ossuary Hollow', role: 'Prey', max: 1, bonusForage: 1 },
      { id: 'moonlit_crag', label: 'Moonlit Crag', role: 'Predator', max: 1, bonusThreat: 1 },
      { id: 'open_basin', label: 'Open Basin', role: 'Any', max: 99 },
    ],
  },
  abyssal_upwelling: {
    id: 'abyssal_upwelling',
    name: 'Abyssal Upwelling',
    epoch: 3,
    nicheTier: 'climax_utility',
    biomassPool: 2,
    bountyLabel: '2B · Win: Scout 2 & Draw 1 (+Cleanse if trailing)',
    bountyKey: 'scout_2_draw_1_trailing_cleanse',
    slots: [
      { id: 'thermal_plume', label: 'Thermal Plume', role: 'Prey', max: 1, bonusForage: 1 },
      { id: 'abyssal_drop', label: 'Abyssal Drop', role: 'Predator', max: 1, bonusThreat: 1 },
      { id: 'open_shelf', label: 'Open Shelf', role: 'Any', max: 99 },
    ],
  },
  gale_cut_gorge: {
    id: 'gale_cut_gorge',
    name: 'Gale-Cut Gorge',
    epoch: 3,
    nicheTier: 'climax_utility',
    biomassPool: 2,
    bountyLabel: '2B · Win: Bank +2C next Dawn & Flush Forecast',
    bountyKey: 'bank_2c_flush',
    slots: [
      { id: 'canyon_nook', label: 'Canyon Nook', role: 'Prey', max: 1, bonusForage: 1 },
      { id: 'wind_arch', label: 'Wind Arch', role: 'Predator', max: 1, bonusThreat: 1 },
      { id: 'open_gorge', label: 'Open Gorge', role: 'Any', max: 99 },
    ],
  },

  // ---- CONSTRUCTED NICHE (Dam-Building Beaver & Channel-Carving Hippo) ----
  timber_pond: {
    id: 'timber_pond',
    name: 'The Timber Pond',
    epoch: 2,
    nicheTier: 'constructed',
    biomassPool: 2,
    bountyLabel: '2B · Win: Bank +1C Energy next Dawn (Constructed)',
    bountyKey: 'bonus_energy_1',
    isConstructed: true,
    slots: [
      {
        id: 'dam_crest',
        label: 'Dam Crest (+1F)',
        role: 'Prey',
        max: 1,
        bonusForage: 1,
      },
      { id: 'pond_shallows', label: 'Pond Shallows', role: 'Any', max: 99 },
    ],
  },
};

export function getCoreNicheIdsByTier(tier: NicheTier): string[] {
  return Object.values(NICHES)
    .filter(n => n.nicheTier === tier)
    .map(n => n.id);
}
