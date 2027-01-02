import type { Aspect, PackTier } from './types';

export type BiologistId =
  | 'aris_solis'
  | 'mara_vance'
  | 'prof_bramble'
  | 'tariq_al_rifai'
  | 'katya_voronova'
  | 'nadiya_okafor'
  | 'linnea_frost'
  | 'layla_kouri'
  | 'anara_baatar'
  | 'henrik_solberg';

export type BiologistSingleUseShape = 'paid_unlock' | 'pure_burst' | 'zero_cost_prereq' | 'unshackled';

export interface BiologistDef {
  id: BiologistId;
  biomeId: string;
  name: string;
  title: string;
  aspects: [Aspect, Aspect];
  singleUseShape: BiologistSingleUseShape;
  singleUseName: string;
  singleUseCost: number;
  singleUsePips: (Aspect | Aspect[])[];
  signatureCardId: string;
  signaturePack: 2 | 3;
  baseSummary: string;
  singleUseSummary: string;
}

/**
 * v1.5 Canonical 10-Biologist Roster (1 Atomic Line per Slot)
 * - 1 Permanent Base Passive (strictly static/triggered)
 * - 1 Single-Use Activated Ability (once per match, full Daylight Action)
 * - 1 Signature Card (Guaranteed Evolution Draw on Gen 3 or Gen 6 Dawn)
 */
export const BIOLOGISTS_V2: Record<BiologistId, BiologistDef> = {
  aris_solis: {
    id: 'aris_solis',
    biomeId: 'VA_SAVANNA',
    name: 'Dr. Aris Solis',
    title: 'The Scorched-Earth Ecologist',
    aspects: ['V', 'A'],
    singleUseShape: 'pure_burst',
    singleUseName: 'Controlled Burn',
    singleUseCost: 2,
    singleUsePips: ['V', 'A'],
    signatureCardId: 'ash_stride_secretarybird',
    signaturePack: 2,
    baseSummary: '1/Gen when a friendly Flora becomes Stressed during Daylight, give a friendly Prey +1F.',
    singleUseSummary: '2E (1V+1A) + Stress 1 Healthy friendly Flora (Epoch II+): Evaporate Active Weather and give 1 friendly Prey +1F this Gen.',
  },
  mara_vance: {
    id: 'mara_vance',
    biomeId: 'QU_ABYSSAL_TRENCH',
    name: 'Dr. Mara Vance',
    title: 'The Abyssal Cartographer',
    aspects: ['Q', 'U'],
    singleUseShape: 'paid_unlock',
    singleUseName: 'Chart the Trench',
    singleUseCost: 1,
    singleUsePips: [['Q', 'U']],
    signatureCardId: 'giant_siphonophore',
    signaturePack: 2,
    baseSummary: '1/Gen when you commit a Creature to Currents (Drift), Scout 1.',
    singleUseSummary: '1E (1Q or 1U) (Prereq: Epoch II+ & friendly Creature in Currents): Draw 1 and unlock permanent — your first Ambush Creature each Gen costs 1 less Energy (min 1).',
  },
  prof_bramble: {
    id: 'prof_bramble',
    biomeId: 'VU_UNDERSTORY',
    name: 'Prof. Bramble',
    title: 'The Canopy Mycologist',
    aspects: ['V', 'U'],
    singleUseShape: 'paid_unlock',
    singleUseName: 'Awaken the Mycorrhiza',
    singleUseCost: 1,
    singleUsePips: [['V', 'U']],
    signatureCardId: 'understory_pangolin',
    signaturePack: 2,
    baseSummary: '1/Gen when a friendly Creature Perish triggers, Scout 1.',
    singleUseSummary: '1E (1V or 1U) (Prereq: control >=1 Fodder): Unlock permanent — your Prey docked on Fodder get +1F in Niches with >=2 friendly Prey.',
  },
  tariq_al_rifai: {
    id: 'tariq_al_rifai',
    biomeId: 'AQ_TIDAL_OASIS',
    name: 'Dr. Tariq Al-Rifai',
    title: 'Wadi Hydrologist',
    aspects: ['A', 'Q'],
    singleUseShape: 'pure_burst',
    singleUseName: 'Ephemeral Surge',
    singleUseCost: 2,
    singleUsePips: ['A', 'Q'],
    signatureCardId: 'alkali_avocet',
    signaturePack: 2,
    baseSummary: '1/Gen when a friendly Prey Migrates (Nomadic), Scout 1.',
    singleUseSummary: '2E (1A+1Q) (Epoch II+): Move up to 2 friendly Prey to open matching Healthy Flora (counts as Migrating); they get +1F this Gen.',
  },
  katya_voronova: {
    id: 'katya_voronova',
    biomeId: 'FU_PERMAFROST_CAVERN',
    name: 'Dr. Katya Voronova',
    title: 'Cryo-Mycologist',
    aspects: ['F', 'U'],
    singleUseShape: 'zero_cost_prereq',
    singleUseName: 'Breach the Ice Vault',
    singleUseCost: 0,
    singleUsePips: [],
    signatureCardId: 'permafrost_entombment',
    signaturePack: 2,
    baseSummary: 'Your Ambush Creatures gain Braced 1 on the Dusk they are revealed.',
    singleUseSummary: '0E (Prereq: Epoch II+, an opposing Creature is Stressed, & Weather Active or Initiative): Stress target already-Stressed opposing Creature (killing it) and draw 1.',
  },
  nadiya_okafor: {
    id: 'nadiya_okafor',
    biomeId: 'VQ_WETLAND',
    name: 'Dr. Nadiya Okafor',
    title: 'Delta Hydrologist',
    aspects: ['V', 'Q'],
    singleUseShape: 'paid_unlock',
    singleUseName: 'Open the Floodgates',
    singleUseCost: 2,
    singleUsePips: ['V', 'Q'],
    signatureCardId: 'channel_carving_hippo',
    signaturePack: 3,
    baseSummary: '1/Gen at Dusk, if you contested >=2 Niches with friendly Prey, Scout 1.',
    singleUseSummary: '2E (1V+1Q) (Prereq: >=4 Healthy Flora & a Drift Prey or Constructed Niche): Unlock permanent 1/Gen — committing a Prey to Currents may also move 1 other ready non-Ambush Prey into Currents (Drift).',
  },
  linnea_frost: {
    id: 'linnea_frost',
    biomeId: 'QF_POLAR_SEA',
    name: 'Dr. Linnea Frost',
    title: 'The Glacial Tactician',
    aspects: ['Q', 'F'],
    singleUseShape: 'pure_burst',
    singleUseName: 'Break the Pack Ice',
    singleUseCost: 1,
    singleUsePips: [['Q', 'F']],
    signatureCardId: 'tusked_narwhal',
    signaturePack: 3,
    baseSummary: 'When you Hard Pass first (Gen 2+), Scout 1.',
    singleUseSummary: '1E (1Q or 1F) (Epoch II+ & hold Initiative): Linger a fading Weather, or Flush the Forecast and draw 1.',
  },
  layla_kouri: {
    id: 'layla_kouri',
    biomeId: 'AU_NOCTURNAL_DESERT',
    name: 'Dr. Layla Kouri',
    title: 'Nocturnal Dune Toxicologist',
    aspects: ['A', 'U'],
    singleUseShape: 'unshackled',
    singleUseName: 'Eclipse Unbound',
    singleUseCost: 1,
    singleUsePips: [['A', 'U']],
    signatureCardId: 'pallid_fennec',
    signaturePack: 3,
    baseSummary: 'Downside: non-Ambush Prey have -1F (min 1F). Upside (Epoch II+): Ambush Creatures get +1F/+1T if a friendly Flora became Stressed this Daylight.',
    singleUseSummary: '1E (1A or 1U) (Prereq: revealed >=1 Ambush Creature this match): Permanently remove the -1F downside from Nocturnal Blood.',
  },
  anara_baatar: {
    id: 'anara_baatar',
    biomeId: 'AF_ALPINE_STEPPE',
    name: 'Dr. Anara Baatar',
    title: 'Steppe Climatologist',
    aspects: ['A', 'F'],
    singleUseShape: 'paid_unlock',
    singleUseName: 'Solstice Inversion',
    singleUseCost: 2,
    singleUsePips: ['A', 'F'],
    signatureCardId: 'altai_monsoonal_front',
    signaturePack: 3,
    baseSummary: '1/Gen when you Evaporate or Linger a Weather, Scout 1.',
    singleUseSummary: '2E (1A+1F) (Prereq: Epoch III Gen 6+, Active Weather, & played/changed >=2 Weathers earlier): Swap Active Weather with a Weather from hand or Discard (enters Fresh).',
  },
  henrik_solberg: {
    id: 'henrik_solberg',
    biomeId: 'VF_BOREAL_TAIGA',
    name: 'Dr. Henrik Solberg',
    title: 'Timberline Dendrochronologist',
    aspects: ['V', 'F'],
    singleUseShape: 'unshackled',
    singleUseName: 'Vernal Break',
    singleUseCost: 2,
    singleUsePips: ['V', 'F'],
    signatureCardId: 'timberline_grizzly',
    signaturePack: 3,
    baseSummary: 'Downside: Commit at most 1 Prey per Niche. Upside: Your solo Prey in a Niche gets +1F while you control a Healthy Sheltered Prey.',
    singleUseSummary: '2E (1V+1F) (Prereq: Epoch II+ & >=4 Healthy Flora): Permanently lift the 1-Prey-per-Niche cap, and give up to 2 friendly Prey Braced 1 this Gen.',
  },
};

export const BIOLOGIST_LIST: BiologistDef[] = Object.values(BIOLOGISTS_V2);

export const BIOLOGIST_BY_BIOME: Record<string, BiologistDef> = Object.fromEntries(
  BIOLOGIST_LIST.map(b => [b.biomeId, b])
);

export const SIGNATURE_CARD_IDS: Set<string> = new Set(BIOLOGIST_LIST.map(b => b.signatureCardId));

export function getSignatureCardPack(cardId: string): PackTier | null {
  const b = BIOLOGIST_LIST.find(x => x.signatureCardId === cardId);
  return b ? b.signaturePack : null;
}
