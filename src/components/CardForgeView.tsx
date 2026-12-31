import React, { useEffect, useMemo, useState } from 'react';
import { ALL_ART_ASSETS, type ArtAssetEntry } from '../engine/artCatalog';
import { ASPECT_META, CARDS } from '../engine/cards';
import {
  auditAllCards,
  auditStarterDecks,
  CARD_BUDGET_ANNOTATIONS,
  cloneDefaultBudgetConfig,
  EFFECT_TAG_LABELS,
  evaluateCardBudget,
  evaluateManaBudget,
  POWER_BUDGET_CONFIG,
  round2,
  type BudgetVerdict,
  type CardBudgetAnnotation,
  type CardBudgetAudit,
  type EffectTag,
  type PowerBudgetConfig,
} from '../engine/powerBudget';
import type {
  Aspect,
  BoardOrganism,
  CardDefinition,
  CardKind,
  FoodRequirement,
  Keyword,
  PlayPrereq,
  SuccessionTier,
} from '../engine/types';
import { sfx } from '../services/sfx';
import { CardFrame } from './CardFrame';

const STORAGE_KEY = 'biomass_card_forge_v1';

const ALL_ASPECTS: Aspect[] = ['V', 'A', 'Q', 'F', 'U'];
const ALL_KINDS: CardKind[] = ['Plant', 'Prey', 'Predator', 'Event', 'Weather', 'Adaptation'];
const ALL_KEYWORDS: Keyword[] = [
  'Swift',
  'Ambush',
  'Drift',
  'Braced 1',
  'Braced 2',
  'Braced 3',
  'Weathered',
  'Nomadic',
  'Pack',
  'Invasive',
  'Abundant',
  'Displace',
  'Gorge 1',
  'Gorge 2',
  'Scavenge',
];
const ALL_EXTRA_COSTS: Array<{ key: keyof PowerBudgetConfig['shared']['extraCosts']; label: string }> = [
  { key: 'stressOwnPlant', label: 'Stress Own Plant' },
  { key: 'mandatoryExertPredator', label: 'Mandatory Exert Predator' },
  { key: 'mandatoryExertPrey', label: 'Mandatory Exert Prey' },
  { key: 'entersExerted', label: 'Enters Exerted' },
];

type PreviewStateMode = 'ready' | 'playable' | 'exerted' | 'stressed' | 'dormant';
type SortMode = 'tier' | 'mana' | 'delta_desc' | 'delta_asc' | 'name';

interface PersistedForgeState {
  draftCards: Record<string, CardDefinition>;
  draftAnnotations: Record<string, CardBudgetAnnotation>;
  draftArtSrc: Record<string, string>;
  formulaConfig?: PowerBudgetConfig;
}

interface CardForgeViewProps {
  onBack: () => void;
}

function loadForgeState(): PersistedForgeState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { draftCards: {}, draftAnnotations: {}, draftArtSrc: {} };
    const parsed = JSON.parse(raw) as Partial<PersistedForgeState>;
    return {
      draftCards: parsed.draftCards ?? {},
      draftAnnotations: parsed.draftAnnotations ?? {},
      draftArtSrc: parsed.draftArtSrc ?? {},
      formulaConfig: parsed.formulaConfig,
    };
  } catch {
    return { draftCards: {}, draftAnnotations: {}, draftArtSrc: {} };
  }
}

function slugifyId(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'custom_card';
}

function buildAutoReqLabel(def: CardDefinition): string {
  if (def.foodReq.kind === 'invasive_opponent_prey') return 'Invasive: Docks on Rival Prey!';
  if (def.foodReq.kind === 'invasive_opponent_plant') return 'Invasive: Docks on Rival Plant!';
  if (def.foodReq.kind === 'plant') {
    const asp = def.foodReq.aspectChoices.length > 0 ? def.foodReq.aspectChoices.join('/') : 'Any';
    return `Docks on: ${def.foodReq.count}${asp} Plant${def.foodReq.count > 1 ? 's' : ''}`;
  }
  if (def.foodReq.kind === 'prey') {
    const asp = def.foodReq.aspectChoices.length > 0 ? def.foodReq.aspectChoices.join('/') : 'Any';
    return `Docks on: ${def.foodReq.count}${asp} Prey`;
  }
  if (def.playPrereq.kind === 'min_healthy_plants') {
    return `Requires: ≥${def.playPrereq.count} Healthy Plants`;
  }
  if (def.playPrereq.kind === 'min_healthy_prey') {
    return `Requires: ≥${def.playPrereq.count} Healthy Prey`;
  }
  if (def.playPrereq.kind === 'healthy_creature') {
    const asp = def.playPrereq.aspects.length > 0 ? `${def.playPrereq.aspects.join('/')} ` : '';
    return `Requires: Healthy ${asp}${def.playPrereq.creatureKind}`;
  }
  return def.kind === 'Plant' ? 'Pioneer Flora (1/Gen)' : 'No prerequisite';
}

function formatCardTsSnippet(
  def: CardDefinition,
  ann: CardBudgetAnnotation,
  artSrc?: string
): string {
  const cardObj = JSON.stringify(def, null, 2);
  const annObj = JSON.stringify(ann, null, 2);
  const artComment = artSrc ? `// Artwork: ${artSrc}\n` : '';
  return `${artComment}// Add to CARDS in src/engine/cards.ts:\n${def.id}: ${cardObj},\n\n// Add to CARD_BUDGET_ANNOTATIONS in src/engine/powerBudget.ts:\n${def.id}: ${annObj},`;
}

function createBlankCard(existingIds: Set<string>): {
  card: CardDefinition;
  annotation: CardBudgetAnnotation;
  artSrc: string;
} {
  let idx = 1;
  let id = 'custom_specimen_1';
  while (existingIds.has(id)) {
    idx += 1;
    id = `custom_specimen_${idx}`;
  }
  return {
    card: {
      id,
      name: `Custom Specimen ${idx}`,
      kind: 'Prey',
      aspects: ['V'],
      tier: 2,
      manaCost: 3,
      aspectPips: ['V'],
      biomass: 0,
      forage: 3,
      supportCapacity: 1,
      foodReq: { kind: 'plant', count: 1, aspectChoices: ['V'] },
      playPrereq: { kind: 'none' },
      keywords: [],
      reqLabel: 'Docks on: 1V Plant',
      rulesText: 'Prototype organism forged in the Naturalist Workshop.',
    },
    annotation: {
      effectTags: [],
      customEffectBP: 0,
      customEffectNote: '',
    },
    artSrc: '/art/vault/V_prey_beaver_dam_engineer.webp',
  };
}

function deepMergeRecords<T extends Record<string, unknown>>(base: T, override: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...base };
  for (const key of Object.keys(base)) {
    const baseVal = base[key];
    const ovVal = override[key];
    if (ovVal === undefined || ovVal === null) continue;
    if (
      typeof baseVal === 'object' &&
      baseVal !== null &&
      !Array.isArray(baseVal) &&
      typeof ovVal === 'object' &&
      !Array.isArray(ovVal)
    ) {
      out[key] = deepMergeRecords(baseVal as Record<string, unknown>, ovVal as Record<string, unknown>);
    } else if (typeof ovVal === typeof baseVal) {
      out[key] = ovVal;
    }
  }
  return out as T;
}

function mergeBudgetConfig(saved?: Partial<PowerBudgetConfig>): PowerBudgetConfig {
  const base = cloneDefaultBudgetConfig();
  if (!saved || typeof saved !== 'object' || !saved.flora || !saved.prey || !saved.predator || !saved.phenomenon) {
    return base;
  }
  return deepMergeRecords(
    base as unknown as Record<string, unknown>,
    saved as unknown as Record<string, unknown>
  ) as unknown as PowerBudgetConfig;
}

export function CardForgeView({ onBack }: CardForgeViewProps) {
  const initial = useMemo(() => loadForgeState(), []);

  const [draftCards, setDraftCards] = useState<Record<string, CardDefinition>>(initial.draftCards);
  const [draftAnnotations, setDraftAnnotations] = useState<Record<string, CardBudgetAnnotation>>(
    initial.draftAnnotations
  );
  const [draftArtSrc, setDraftArtSrc] = useState<Record<string, string>>(initial.draftArtSrc);
  const [formulaConfig, setFormulaConfig] = useState<PowerBudgetConfig>(() =>
    mergeBudgetConfig(initial.formulaConfig)
  );

  const [selectedId, setSelectedId] = useState<string>('blind_cave_fish');
  const [previewState, setPreviewState] = useState<PreviewStateMode>('ready');

  // Left Rail filters
  const [search, setSearch] = useState('');
  const [aspectFilter, setAspectFilter] = useState<Aspect | 'ALL'>('ALL');
  const [kindFilter, setKindFilter] = useState<CardKind | 'ALL'>('ALL');
  const [tierFilter, setTierFilter] = useState<SuccessionTier | 'ALL'>('ALL');
  const [verdictFilter, setVerdictFilter] = useState<BudgetVerdict | 'ALL'>('ALL');
  const [sortBy, setSortBy] = useState<SortMode>('delta_desc');

  // Modals & Drawers
  const [artPickerOpen, setArtPickerOpen] = useState(false);
  const [artTab, setArtTab] = useState<'vault' | 'playable'>('vault');
  const [artSearch, setArtSearch] = useState('');
  const [artAspect, setArtAspect] = useState<Aspect | 'ALL'>('ALL');

  const [formulaOpen, setFormulaOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportTab, setExportTab] = useState<'card_ts' | 'bundle_json'>('card_ts');
  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [copyToast, setCopyToast] = useState<string | null>(null);

  // Effect Tag Picker search
  const [effectSearch, setEffectSearch] = useState('');

  // Persist drafts & tuned formula weights cleanly
  useEffect(() => {
    try {
      const payload: PersistedForgeState = {
        draftCards,
        draftAnnotations,
        draftArtSrc,
        formulaConfig,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota issues
    }
  }, [draftCards, draftAnnotations, draftArtSrc, formulaConfig]);

  const baseCardsMap = useMemo(() => {
    const out: Record<string, CardDefinition> = {};
    for (const c of Object.values(CARDS)) {
      if (!c.isToken) out[c.id] = c;
    }
    return out;
  }, []);

  const allCardsMap = useMemo<Record<string, CardDefinition>>(
    () => ({ ...baseCardsMap, ...draftCards }),
    [baseCardsMap, draftCards]
  );

  const allAnnotationsMap = useMemo<Record<string, CardBudgetAnnotation>>(
    () => ({ ...CARD_BUDGET_ANNOTATIONS, ...draftAnnotations }),
    [draftAnnotations]
  );

  // Ensure selectedId always points to a valid card
  const activeCard: CardDefinition =
    allCardsMap[selectedId] ?? Object.values(allCardsMap)[0] ?? CARDS.jerboa;
  const activeId = activeCard.id;
  const activeAnnotation: CardBudgetAnnotation = allAnnotationsMap[activeId] ?? { effectTags: [] };
  const activeArtSrc = draftArtSrc[activeId] || `/art/cards/${activeId}.webp`;
  const isCustomNew = !baseCardsMap[activeId];
  const isModified = Boolean(draftCards[activeId] || draftAnnotations[activeId] || draftArtSrc[activeId]);

  const allAudits = useMemo(
    () => auditAllCards(formulaConfig, allCardsMap, allAnnotationsMap),
    [formulaConfig, allCardsMap, allAnnotationsMap]
  );

  const auditById = useMemo(() => {
    const m = new Map<string, CardBudgetAudit>();
    for (const a of allAudits) m.set(a.id, a);
    return m;
  }, [allAudits]);

  const activeAudit = useMemo(
    () => evaluateCardBudget(activeCard, activeAnnotation, formulaConfig),
    [activeCard, activeAnnotation, formulaConfig]
  );

  const deckSummaries = useMemo(
    () => auditStarterDecks(formulaConfig, allCardsMap, allAnnotationsMap),
    [formulaConfig, allCardsMap, allAnnotationsMap]
  );

  const formulaIsCustom = useMemo(
    () => JSON.stringify(formulaConfig) !== JSON.stringify(POWER_BUDGET_CONFIG),
    [formulaConfig]
  );

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(allCardsMap)
      .filter(c => {
        if (aspectFilter !== 'ALL' && !c.aspects.includes(aspectFilter)) return false;
        if (kindFilter !== 'ALL' && c.kind !== kindFilter) return false;
        if (tierFilter !== 'ALL' && c.tier !== tierFilter) return false;
        const aud = auditById.get(c.id);
        if (verdictFilter !== 'ALL' && aud?.verdict !== verdictFilter) return false;
        if (q && !c.name.toLowerCase().includes(q) && !c.id.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        const aa = auditById.get(a.id);
        const bb = auditById.get(b.id);
        if (sortBy === 'delta_desc') return (bb?.deltaPct ?? 0) - (aa?.deltaPct ?? 0);
        if (sortBy === 'delta_asc') return (aa?.deltaPct ?? 0) - (bb?.deltaPct ?? 0);
        if (sortBy === 'mana') return a.manaCost - b.manaCost || a.name.localeCompare(b.name);
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        return a.tier - b.tier || a.manaCost - b.manaCost || a.name.localeCompare(b.name);
      });
  }, [allCardsMap, aspectFilter, kindFilter, tierFilter, verdictFilter, search, sortBy, auditById]);

  const filteredArtAssets = useMemo<ArtAssetEntry[]>(() => {
    const q = artSearch.trim().toLowerCase();
    return ALL_ART_ASSETS.filter(a => {
      if (a.source !== artTab) return false;
      if (artAspect !== 'ALL' && !a.aspects.includes(artAspect)) return false;
      if (
        q &&
        !a.label.toLowerCase().includes(q) &&
        !a.behaviorNote.toLowerCase().includes(q) &&
        !a.id.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [artTab, artAspect, artSearch]);

  const filteredEffectTags = useMemo(() => {
    const q = effectSearch.trim().toLowerCase();
    return (Object.keys(EFFECT_TAG_LABELS) as EffectTag[]).filter(tag => {
      if (!q) return true;
      return tag.toLowerCase().includes(q) || EFFECT_TAG_LABELS[tag].toLowerCase().includes(q);
    });
  }, [effectSearch]);

  // ===== MUTATION HELPERS =====
  function flashToast(msg: string) {
    setCopyToast(msg);
    window.setTimeout(() => setCopyToast(prev => (prev === msg ? null : prev)), 2200);
  }

  function updateCard(patch: Partial<CardDefinition>) {
    setDraftCards(prev => {
      const next: CardDefinition = { ...activeCard, ...patch };
      return { ...prev, [activeId]: next };
    });
  }

  function updateAnnotation(patch: Partial<CardBudgetAnnotation>) {
    setDraftAnnotations(prev => {
      const next: CardBudgetAnnotation = { ...activeAnnotation, ...patch };
      return { ...prev, [activeId]: next };
    });
  }

  function handleKindChange(newKind: CardKind) {
    sfx.brassClick();
    const patch: Partial<CardDefinition> = { kind: newKind };
    if (newKind === 'Plant') {
      patch.manaCost = 0;
      patch.aspectPips = [];
      patch.anyOfPip = undefined;
      patch.forage = undefined;
      patch.threat = undefined;
      patch.manaOutput = activeCard.manaOutput ?? 1;
      patch.supportCapacity = Math.min(2, activeCard.supportCapacity ?? 1);
      patch.foodReq = { kind: 'none' };
    } else if (newKind === 'Prey') {
      patch.forage = activeCard.forage ?? 3;
      patch.threat = undefined;
      patch.manaOutput = undefined;
      patch.supportCapacity = Math.min(2, activeCard.supportCapacity ?? 1);
      if (activeCard.foodReq.kind === 'none') {
        patch.foodReq = { kind: 'plant', count: 1, aspectChoices: activeCard.aspects.length ? [...activeCard.aspects] : ['V'] };
      }
    } else if (newKind === 'Predator') {
      patch.threat = activeCard.threat ?? 4;
      patch.forage = undefined;
      patch.manaOutput = undefined;
      patch.supportCapacity = 0;
      if (activeCard.foodReq.kind === 'none' || activeCard.foodReq.kind === 'plant') {
        patch.foodReq = { kind: 'prey', count: 1, aspectChoices: activeCard.aspects.length ? [...activeCard.aspects] : ['A'] };
      }
    } else {
      patch.forage = undefined;
      patch.threat = undefined;
      patch.manaOutput = undefined;
      patch.supportCapacity = 0;
      patch.foodReq = { kind: 'none' };
    }
    const merged = { ...activeCard, ...patch };
    patch.reqLabel = buildAutoReqLabel(merged);
    updateCard(patch);
  }

  function toggleAspect(asp: Aspect) {
    sfx.brassClick();
    const has = activeCard.aspects.includes(asp);
    const next = has ? activeCard.aspects.filter(a => a !== asp) : [...activeCard.aspects, asp];
    updateCard({ aspects: next });
  }

  function toggleAbundant() {
    sfx.brassClick();
    const currentlyAbundant =
      (activeCard.supportCapacity ?? 1) >= 2 ||
      activeCard.keywords.includes('Abundant') ||
      activeCard.keywords.includes('Abundant 2') ||
      activeCard.keywords.includes('Abundant 3');
    const cleanKws = activeCard.keywords.filter(
      k => k !== 'Abundant' && k !== 'Abundant 2' && k !== 'Abundant 3'
    );
    if (currentlyAbundant) {
      updateCard({ supportCapacity: 1, keywords: cleanKws });
    } else {
      updateCard({ supportCapacity: 2, keywords: [...cleanKws, 'Abundant'] });
    }
  }

  function toggleKeyword(kw: Keyword) {
    if (kw === 'Abundant') {
      toggleAbundant();
      return;
    }
    sfx.brassClick();
    const has = activeCard.keywords.includes(kw);
    const next = has ? activeCard.keywords.filter(k => k !== kw) : [...activeCard.keywords, kw];
    updateCard({ keywords: next });
  }

  function updateFoodReq(nextReq: FoodRequirement) {
    const merged = { ...activeCard, foodReq: nextReq };
    updateCard({ foodReq: nextReq, reqLabel: buildAutoReqLabel(merged) });
  }

  function updatePlayPrereq(nextPre: PlayPrereq) {
    const merged = { ...activeCard, playPrereq: nextPre };
    updateCard({ playPrereq: nextPre, reqLabel: buildAutoReqLabel(merged) });
  }

  function handleNewCard() {
    sfx.cardSlide();
    const { card, annotation, artSrc } = createBlankCard(new Set(Object.keys(allCardsMap)));
    setDraftCards(prev => ({ ...prev, [card.id]: card }));
    setDraftAnnotations(prev => ({ ...prev, [card.id]: annotation }));
    setDraftArtSrc(prev => ({ ...prev, [card.id]: artSrc }));
    setSelectedId(card.id);
    flashToast(`Created ${card.name}`);
  }

  function handleCloneCard() {
    sfx.cardSlide();
    const baseSlug = slugifyId(`${activeCard.id}_v2`);
    let id = baseSlug;
    let n = 2;
    while (allCardsMap[id]) {
      n += 1;
      id = `${slugifyId(activeCard.id)}_v${n}`;
    }
    const clone: CardDefinition = {
      ...JSON.parse(JSON.stringify(activeCard)),
      id,
      name: `${activeCard.name} (Draft)`,
    };
    const annClone: CardBudgetAnnotation = JSON.parse(JSON.stringify(activeAnnotation));
    setDraftCards(prev => ({ ...prev, [id]: clone }));
    setDraftAnnotations(prev => ({ ...prev, [id]: annClone }));
    setDraftArtSrc(prev => ({ ...prev, [id]: activeArtSrc }));
    setSelectedId(id);
    flashToast(`Cloned into ${clone.name}`);
  }

  function handleRevertSelected() {
    sfx.brassClick();
    if (isCustomNew) {
      const nextCards = { ...draftCards };
      const nextAnns = { ...draftAnnotations };
      const nextArts = { ...draftArtSrc };
      delete nextCards[activeId];
      delete nextAnns[activeId];
      delete nextArts[activeId];
      setDraftCards(nextCards);
      setDraftAnnotations(nextAnns);
      setDraftArtSrc(nextArts);
      setSelectedId('jerboa');
      flashToast('Deleted custom card');
    } else {
      const nextCards = { ...draftCards };
      const nextAnns = { ...draftAnnotations };
      const nextArts = { ...draftArtSrc };
      delete nextCards[activeId];
      delete nextAnns[activeId];
      delete nextArts[activeId];
      setDraftCards(nextCards);
      setDraftAnnotations(nextAnns);
      setDraftArtSrc(nextArts);
      flashToast(`Reverted ${activeCard.name}`);
    }
  }

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      sfx.brassClick();
      flashToast(`Copied ${label}!`);
    } catch {
      flashToast('Clipboard unavailable — select & copy from box');
    }
  }

  function handleImportJson() {
    try {
      const parsed = JSON.parse(importText) as Partial<PersistedForgeState>;
      if (parsed.draftCards) setDraftCards(prev => ({ ...prev, ...parsed.draftCards }));
      if (parsed.draftAnnotations) setDraftAnnotations(prev => ({ ...prev, ...parsed.draftAnnotations }));
      if (parsed.draftArtSrc) setDraftArtSrc(prev => ({ ...prev, ...parsed.draftArtSrc }));
      if (parsed.formulaConfig) setFormulaConfig(mergeBudgetConfig(parsed.formulaConfig));
      sfx.phaseChime();
      setImportStatus('Imported draft bundle cleanly!');
      setImportText('');
    } catch (err) {
      setImportStatus(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Simulated BoardOrganism for live multi-state CardFrame preview
  const previewBoardUnit: BoardOrganism | undefined =
    previewState === 'ready' || previewState === 'playable'
      ? undefined
      : {
          uid: 'preview-unit',
          defId: activeCard.id,
          owner: 'p1',
          hostUids: [],
          stressed: previewState === 'stressed',
          exerted: previewState === 'exerted',
          hardyUsedThisGen: false,
          tempForage: 0,
          tempThreat: 0,
          location: { zone: 'home' },
        };

  const isAbundant =
    (activeCard.supportCapacity ?? 1) >= 2 ||
    activeCard.keywords.includes('Abundant') ||
    activeCard.keywords.includes('Abundant 2') ||
    activeCard.keywords.includes('Abundant 3');

  // Balance meter needle position (-60% -> 0%, 0% -> 50%, +60% -> 100%)
  const clampedPct = Math.max(-60, Math.min(60, activeAudit.deltaPct));
  const needleLeftPct = ((clampedPct + 60) / 120) * 100;

  const maxCostLineBP = Math.max(2, ...activeAudit.costLines.map(l => Math.abs(l.bp)));
  const maxValLineBP = Math.max(2, ...activeAudit.valueLines.map(l => Math.abs(l.bp)));

  // SVG Convex Curve Scatter Plot math (0M..7M vs 0..14 BP)
  const scatterW = 260;
  const scatterH = 215;
  const padL = 26;
  const padR = 12;
  const padT = 14;
  const padB = 22;
  const plotW = scatterW - padL - padR;
  const plotH = scatterH - padT - padB;
  const maxManaX = 7;
  const maxBPY = 14;
  const mapX = (m: number) => padL + (Math.min(maxManaX, Math.max(0, m)) / maxManaX) * plotW;
  const mapY = (bp: number) => padT + plotH - (Math.min(maxBPY, Math.max(0, bp)) / maxBPY) * plotH;

  const curvePoints = useMemo(() => {
    const pts: string[] = [];
    const tr = activeAudit.track === 'flora' ? 'prey' : activeAudit.track;
    const floor =
      tr === 'predator'
        ? formulaConfig.predator.baseFloor
        : tr === 'phenomenon'
          ? formulaConfig.phenomenon.oneShotFloor
          : formulaConfig.prey.baseFloor;
    for (let m = 0; m <= 7; m += 0.25) {
      const bp = floor + evaluateManaBudget(m, formulaConfig, tr);
      pts.push(`${mapX(m).toFixed(1)},${mapY(bp).toFixed(1)}`);
    }
    return pts.join(' ');
  }, [formulaConfig, activeAudit.track]); // eslint-disable-line react-hooks/exhaustive-deps

  const nonPlantAudits = useMemo(() => allAudits.filter(a => a.kind !== 'Plant'), [allAudits]);
  const draftCount = Object.keys(draftCards).length + Object.keys(draftAnnotations).length;

  return (
    <div className="forge-studio">
      {/* ===== TOP WORKSHOP TOOLBAR ===== */}
      <header className="forge-topbar">
        <div className="forge-topbar-left">
          <button
            type="button"
            id="btn-forge-back"
            className="dock-btn"
            onClick={() => {
              sfx.brassClick();
              onBack();
            }}
          >
            ← Title
          </button>
          <div className="forge-brand">
            <span className="forge-eyebrow">NATURALIST WORKSHOP · DEV STUDIO</span>
            <h1 className="font-display forge-title">Card Forge &amp; Power Budget Studio</h1>
          </div>
          {draftCount > 0 && (
            <span className="forge-draft-count" title="Unsaved local drafts in browser storage">
              {Object.keys(draftCards).length} Card Draft(s)
            </span>
          )}
        </div>

        <div className="forge-topbar-right">
          {copyToast && <span className="forge-toast">{copyToast}</span>}
          <button type="button" id="btn-forge-new" className="folio-btn btn-sm" onClick={handleNewCard}>
            + New Card
          </button>
          <button type="button" id="btn-forge-clone" className="folio-btn btn-sm" onClick={handleCloneCard}>
            ⧉ Clone
          </button>
          <button
            type="button"
            id="btn-forge-formula"
            className={`folio-btn btn-sm ${formulaOpen || formulaIsCustom ? 'btn-active-brass' : ''}`}
            onClick={() => {
              sfx.brassClick();
              setFormulaOpen(o => !o);
            }}
          >
            ⚖ Tune Formula{formulaIsCustom ? ' ●' : ''}
          </button>
          <button
            type="button"
            id="btn-forge-export"
            className="folio-btn folio-btn-primary btn-sm"
            onClick={() => {
              sfx.brassClick();
              setExportOpen(true);
            }}
          >
            {'{ }'} Export TS / JSON
          </button>
        </div>
      </header>

      {/* ===== 3-PANE LOCKED WORKSPACE ===== */}
      <div className="forge-workspace">
        {/* LEFT PANE: CARD LIBRARY & DECK SUMMARY */}
        <aside className="forge-pane forge-rail-left" aria-label="Card Library">
          <div className="forge-rail-controls">
            <input
              id="forge-search"
              type="text"
              className="forge-input"
              placeholder="Search cards…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <div className="forge-filter-row">
              <select
                aria-label="Filter Aspect"
                className="forge-select"
                value={aspectFilter}
                onChange={e => setAspectFilter(e.target.value as Aspect | 'ALL')}
              >
                <option value="ALL">All Aspects</option>
                {ALL_ASPECTS.map(a => (
                  <option key={a} value={a}>
                    {ASPECT_META[a].name} ({a})
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter Kind"
                className="forge-select"
                value={kindFilter}
                onChange={e => setKindFilter(e.target.value as CardKind | 'ALL')}
              >
                <option value="ALL">All Kinds</option>
                {ALL_KINDS.map(k => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <div className="forge-filter-row">
              <select
                aria-label="Filter Pack"
                className="forge-select"
                value={String(tierFilter)}
                onChange={e =>
                  setTierFilter(e.target.value === 'ALL' ? 'ALL' : (Number(e.target.value) as SuccessionTier))
                }
              >
                <option value="ALL">All Packs</option>
                <option value="1">Pack I</option>
                <option value="2">Pack II</option>
                <option value="3">Pack III</option>
              </select>
              <select
                aria-label="Filter Verdict"
                className="forge-select"
                value={verdictFilter}
                onChange={e => setVerdictFilter(e.target.value as BudgetVerdict | 'ALL')}
              >
                <option value="ALL">All Verdicts</option>
                <option value="OVER">OVER</option>
                <option value="HIGH">HIGH</option>
                <option value="OK">OK</option>
                <option value="LOW">LOW</option>
                <option value="UNDER">UNDER</option>
              </select>
            </div>
            <div className="forge-sort-bar">
              <span className="forge-mini-lbl">{filteredList.length} cards</span>
              <select
                aria-label="Sort Library"
                className="forge-select forge-select-xs"
                value={sortBy}
                onChange={e => setSortBy(e.target.value as SortMode)}
              >
                <option value="delta_desc">Sort: Δ% High → Low</option>
                <option value="delta_asc">Sort: Δ% Low → High</option>
                <option value="tier">Sort: Pack Tier</option>
                <option value="mana">Sort: Energy Cost</option>
                <option value="name">Sort: Name</option>
              </select>
            </div>
          </div>

          <div className="forge-card-list">
            {filteredList.map(c => {
              const aud = auditById.get(c.id);
              const thumbSrc = draftArtSrc[c.id] || `/art/cards/${c.id}.webp`;
              const isRowMod = Boolean(draftCards[c.id] || draftAnnotations[c.id] || draftArtSrc[c.id]);
              const isRowNew = !baseCardsMap[c.id];
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`forge-list-item ${c.id === activeId ? 'is-selected' : ''}`}
                  onClick={() => {
                    sfx.brassClick();
                    setSelectedId(c.id);
                  }}
                >
                  <img src={thumbSrc} alt="" className="forge-list-thumb" loading="lazy" />
                  <div className="forge-list-meta">
                    <div className="forge-list-name-row">
                      <span className="forge-list-name">{c.name}</span>
                      {isRowNew ? (
                        <span className="forge-tag-dot dot-new">NEW</span>
                      ) : isRowMod ? (
                        <span className="forge-tag-dot dot-mod">MOD</span>
                      ) : null}
                    </div>
                    <span className="forge-list-sub">
                      P{c.tier} · {c.kind} · {c.manaCost}E
                    </span>
                  </div>
                  {aud && (
                    <span className={`forge-verdict-pill verdict-${aud.verdict.toLowerCase()}`}>
                      {aud.deltaPct >= 0 ? '+' : ''}
                      {aud.deltaPct}%
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Starter Deck Live Curve Telemetry */}
          <div className="forge-deck-summary">
            <div className="forge-section-eyebrow">STARTER DECK TELEMETRY</div>
            {deckSummaries.map(d => (
              <div key={d.biologistId} className="forge-deck-row">
                <div className="forge-deck-head">
                  <strong>
                    {d.biologistId === 'aris'
                      ? 'Dr. Solis (A)'
                      : d.biologistId === 'mara'
                        ? 'Dr. Vance (QU)'
                        : d.biologistId === 'bramble'
                          ? 'Prof. Bramble (V)'
                          : 'Dr. Frost (F)'}
                  </strong>
                  <span className={`forge-deck-delta ${d.avgDeltaPct > 15 ? 'is-high' : 'is-ok'}`}>
                    Avg {d.avgDeltaPct >= 0 ? '+' : ''}
                    {d.avgDeltaPct}%
                  </span>
                </div>
                <div className="forge-deck-sub">
                  P1 {d.avgManaByTier[1]}E · P2 {d.avgManaByTier[2]}E · P3 {d.avgManaByTier[3]}E · {d.overCount} OVER
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* CENTER PANE: LIVE CARD STAGE + LIVE POWER BUDGET DASHBOARD */}
        <main className="forge-pane forge-center" aria-label="Live Card Preview and Power Budget">
          {/* TOP HALF: MULTI-VARIANT LIVE CARD RENDERER */}
          <section className="forge-preview-stage">
            <div className="forge-preview-toolbar">
              <div className="forge-state-pills" role="group" aria-label="Simulated Board State">
                {(['ready', 'playable', 'exerted', 'stressed', 'dormant'] as PreviewStateMode[]).map(st => (
                  <button
                    key={st}
                    type="button"
                    className={`forge-pill-btn ${previewState === st ? 'is-active' : ''}`}
                    onClick={() => setPreviewState(st)}
                  >
                    {st[0].toUpperCase() + st.slice(1)}
                  </button>
                ))}
              </div>
              <button
                type="button"
                id="btn-forge-art"
                className="folio-btn btn-sm"
                onClick={() => {
                  sfx.brassClick();
                  setArtPickerOpen(true);
                }}
              >
                🖼 Change Art ({ALL_ART_ASSETS.length})
              </button>
            </div>

            <div className="forge-preview-canvas">
              {/* Primary Full Frame 1 Specimen Plaque */}
              <div className="forge-full-card-wrap">
                <div className="forge-full-card-scaler">
                  <CardFrame
                    defId={activeCard.id}
                    cardDefOverride={activeCard}
                    artSrcOverride={activeArtSrc}
                    boardUnit={previewBoardUnit}
                    forceDormant={previewState === 'dormant'}
                    playable={previewState === 'playable'}
                    variant="full"
                  />
                </div>
              </div>

              {/* Compact Board Tile Preview + Quick Specimen Card */}
              <div className="forge-side-preview-col">
                <div className="forge-board-tile-box">
                  <span className="forge-mini-eyebrow">
                    TABLETOP {activeCard.kind === 'Plant' ? 'FLORA PLATE' : 'FAUNA TILE'}
                  </span>
                  {activeCard.kind === 'Event' ||
                  activeCard.kind === 'Weather' ||
                  activeCard.kind === 'Adaptation' ? (
                    <div className="forge-force-note">
                      Forces cast from hand into Weather / Adaptation slots rather than Creature rows.
                    </div>
                  ) : (
                    <div className="forge-tile-holder">
                      <CardFrame
                        defId={activeCard.id}
                        cardDefOverride={activeCard}
                        artSrcOverride={activeArtSrc}
                        boardUnit={previewBoardUnit}
                        forceDormant={previewState === 'dormant'}
                        variant={activeCard.kind === 'Plant' ? 'flora' : 'fauna'}
                      />
                    </div>
                  )}
                </div>

                <div className="forge-specimen-meta">
                  <div className="forge-meta-line">
                    <span>ID</span>
                    <code>{activeCard.id}</code>
                  </div>
                  <div className="forge-meta-line">
                    <span>Silhouette</span>
                    <strong>
                      {activeCard.kind === 'Plant' && activeCard.tier === 3 ? 'Megaflora Crown' : activeCard.kind}
                    </strong>
                  </div>
                  <div className="forge-meta-line">
                    <span>Budget Track</span>
                    <strong id="forge-active-track">{activeAudit.trackLabel}</strong>
                  </div>
                  <div className="forge-meta-line">
                    <span>Sockets</span>
                    <strong>
                      {activeCard.kind === 'Plant' || activeCard.kind === 'Prey'
                        ? (activeCard.supportCapacity ?? 1) === 0
                          ? '0 (Cannot Host)'
                          : `${activeCard.supportCapacity ?? 1} ${isAbundant ? '(Abundant)' : '(Standard)'}`
                        : '0'}
                    </strong>
                  </div>
                  {activeAudit.flags.length > 0 && (
                    <div className="forge-flags-list">
                      {activeAudit.flags.map((fl, i) => (
                        <span key={i} className="forge-flag-chip">
                          ⚠ {fl}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* BOTTOM HALF: LIVE POWER BUDGET TELEMETRY */}
          <section className="forge-budget-panel" aria-label="Power Budget Telemetry">
            {/* Hero KPI Strip + Balance Gauge */}
            <div className="forge-budget-hero">
              <div className="forge-kpi-group">
                <div className="forge-kpi">
                  <span className="kpi-lbl">COST BUDGET</span>
                  <strong className="kpi-val kpi-cost" id="forge-kpi-budget">
                    {activeAudit.budgetBP.toFixed(2)} <small>BP</small>
                  </strong>
                </div>
                <div className="forge-kpi">
                  <span className="kpi-lbl">CARD VALUE</span>
                  <strong className="kpi-val kpi-value" id="forge-kpi-value">
                    {activeAudit.valueBP.toFixed(2)} <small>BP</small>
                  </strong>
                </div>
                <div className="forge-kpi">
                  <span className="kpi-lbl">NET DELTA</span>
                  <strong
                    className={`kpi-val verdict-text-${activeAudit.verdict.toLowerCase()}`}
                    id="forge-kpi-delta"
                  >
                    {activeAudit.deltaBP >= 0 ? '+' : ''}
                    {activeAudit.deltaBP.toFixed(2)} ({activeAudit.deltaPct >= 0 ? '+' : ''}
                    {activeAudit.deltaPct}%)
                  </strong>
                </div>
              </div>

              <div className="forge-gauge-wrap">
                <div className="forge-gauge-labels">
                  <span>-60% UNDER</span>
                  <span>0% BALANCED</span>
                  <span>+60% OVER</span>
                </div>
                <div className="forge-gauge-track">
                  <div className="gauge-zone zone-under" />
                  <div className="gauge-zone zone-low" />
                  <div className="gauge-zone zone-ok" />
                  <div className="gauge-zone zone-high" />
                  <div className="gauge-zone zone-over" />
                  <div className="forge-gauge-needle" style={{ left: `${needleLeftPct}%` }} />
                </div>
              </div>

              <span
                id="forge-verdict-badge"
                className={`forge-verdict-stamp verdict-${activeAudit.verdict.toLowerCase()}`}
              >
                {activeAudit.verdict}
              </span>
            </div>

            {/* Side-by-Side Cost vs. Benefit Bars + Convex Mana Scatter Plot */}
            <div className="forge-telemetry-grid">
              <div className="forge-breakdown-col">
                <div className="forge-breakdown-head">
                  <span>COST BUDGET (EARNED)</span>
                  <strong>{activeAudit.budgetBP.toFixed(2)} BP</strong>
                </div>
                <div className="forge-bar-list">
                  {activeAudit.costLines.map((line, i) => (
                    <div key={i} className="forge-bar-row">
                      <div className="forge-bar-label-row">
                        <span>{line.label}</span>
                        <strong className={line.bp < 0 ? 'is-neg' : ''}>
                          {line.bp >= 0 ? '+' : ''}
                          {line.bp.toFixed(2)}
                        </strong>
                      </div>
                      <div className="forge-bar-track">
                        <div
                          className={`forge-bar-fill ${line.bp < 0 ? 'fill-neg' : 'fill-cost'}`}
                          style={{ width: `${Math.min(100, (Math.abs(line.bp) / maxCostLineBP) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="forge-breakdown-col">
                <div className="forge-breakdown-head">
                  <span>BENEFIT / VALUE (SPENT)</span>
                  <strong>{activeAudit.valueBP.toFixed(2)} BP</strong>
                </div>
                <div className="forge-bar-list">
                  {activeAudit.valueLines.length === 0 ? (
                    <div className="forge-empty-bars">No value stats or effects assigned yet.</div>
                  ) : (
                    activeAudit.valueLines.map((line, i) => (
                      <div key={i} className="forge-bar-row">
                        <div className="forge-bar-label-row">
                          <span>{line.label}</span>
                          <strong className={line.bp < 0 ? 'is-neg' : ''}>
                            {line.bp >= 0 ? '+' : ''}
                            {line.bp.toFixed(2)}
                          </strong>
                        </div>
                        <div className="forge-bar-track">
                          <div
                            className={`forge-bar-fill ${line.bp < 0 ? 'fill-neg' : 'fill-val'}`}
                            style={{ width: `${Math.min(100, (Math.abs(line.bp) / maxValLineBP) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Interactive SVG Convex Curve Scatter Plot */}
              <div className="forge-scatter-col">
                <div className="forge-breakdown-head">
                  <span>CONVEX ENERGY CURVE (0–7E)</span>
                  <span className="forge-scatter-hint">Click dot to inspect</span>
                </div>
                <svg
                  className="forge-scatter-svg"
                  viewBox={`0 0 ${scatterW} ${scatterH}`}
                  role="img"
                  aria-label="Energy Cost vs Value BP Scatter Plot"
                >
                  {/* Grid lines */}
                  {[0, 4, 8, 12].map(bp => (
                    <g key={bp}>
                      <line
                        x1={padL}
                        y1={mapY(bp)}
                        x2={scatterW - padR}
                        y2={mapY(bp)}
                        className="scatter-grid"
                      />
                      <text x={padL - 5} y={mapY(bp) + 3} textAnchor="end" className="scatter-axis-lbl">
                        {bp}
                      </text>
                    </g>
                  ))}
                  {[0, 1, 2, 3, 4, 5, 6, 7].map(m => (
                    <text key={m} x={mapX(m)} y={scatterH - 5} textAnchor="middle" className="scatter-axis-lbl">
                      {m}E
                    </text>
                  ))}
                  {/* Convex Base Energy Curve */}
                  <polyline points={curvePoints} className="scatter-curve-line" />
                  {/* All non-plant cards */}
                  {nonPlantAudits.map(a => {
                    const isSel = a.id === activeId;
                    const cx = mapX(a.manaCost);
                    const cy = mapY(a.valueBP);
                    return (
                      <g
                        key={a.id}
                        className={`scatter-dot-group ${isSel ? 'is-selected' : ''}`}
                        onClick={() => {
                          sfx.brassClick();
                          setSelectedId(a.id);
                        }}
                      >
                        <title>{`${a.name} (${a.manaCost}E) — Value ${a.valueBP} BP vs Budget ${a.budgetBP} BP (${a.deltaPct >= 0 ? '+' : ''}${a.deltaPct}%)`}</title>
                        {isSel && <circle cx={cx} cy={cy} r={8} className="scatter-ring" />}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isSel ? 4.8 : 3.4}
                          className={`scatter-dot dot-${a.verdict.toLowerCase()}`}
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          </section>
        </main>

        {/* RIGHT PANE: COMPLETE CARD INSPECTOR & EDITOR */}
        <aside className="forge-pane forge-rail-right" aria-label="Card Inspector Editor">
          <div className="forge-editor-header">
            <span className="forge-section-eyebrow">SPECIMEN EDITOR</span>
            {isModified && (
              <button
                type="button"
                id="btn-forge-revert"
                className="forge-link-btn"
                onClick={handleRevertSelected}
              >
                {isCustomNew ? '🗑 Delete Custom' : '↺ Revert Changes'}
              </button>
            )}
          </div>

          <div className="forge-editor-scroll">
            {/* 1. IDENTITY */}
            <fieldset className="forge-fieldset">
              <legend>1 · Identity &amp; Classification</legend>
              <div className="forge-field-grid-2">
                <label className="forge-label">
                  <span>Card Name</span>
                  <input
                    id="editor-card-name"
                    type="text"
                    className="forge-input"
                    value={activeCard.name}
                    onChange={e => updateCard({ name: e.target.value })}
                  />
                </label>
                <label className="forge-label">
                  <span>Card ID</span>
                  <input
                    type="text"
                    className="forge-input forge-input-mono"
                    value={activeCard.id}
                    disabled={!isCustomNew}
                    onChange={e => {
                      const nextId = slugifyId(e.target.value);
                      if (!nextId || allCardsMap[nextId]) return;
                      setDraftCards(prev => {
                        const copy = { ...prev };
                        delete copy[activeId];
                        copy[nextId] = { ...activeCard, id: nextId };
                        return copy;
                      });
                      setDraftAnnotations(prev => {
                        const copy = { ...prev };
                        copy[nextId] = activeAnnotation;
                        delete copy[activeId];
                        return copy;
                      });
                      setDraftArtSrc(prev => {
                        const copy = { ...prev };
                        copy[nextId] = activeArtSrc;
                        delete copy[activeId];
                        return copy;
                      });
                      setSelectedId(nextId);
                    }}
                  />
                </label>
              </div>

              <div className="forge-label">
                <span>Card Kind (Silhouette)</span>
                <div className="forge-chip-grid">
                  {ALL_KINDS.map(k => (
                    <button
                      key={k}
                      type="button"
                      className={`forge-chip-btn ${activeCard.kind === k ? 'is-on' : ''}`}
                      onClick={() => handleKindChange(k)}
                    >
                      {k}
                    </button>
                  ))}
                </div>
              </div>

              <div className="forge-field-grid-2">
                <div className="forge-label">
                  <span>Succession Pack</span>
                  <div className="forge-seg-row">
                    {([1, 2, 3] as SuccessionTier[]).map(t => (
                      <button
                        key={t}
                        type="button"
                        className={`forge-chip-btn ${activeCard.tier === t ? 'is-on' : ''}`}
                        onClick={() => {
                          sfx.brassClick();
                          updateCard({ tier: t });
                        }}
                      >
                        Pack {t === 1 ? 'I' : t === 2 ? 'II' : 'III'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="forge-label">
                  <span>Aspects</span>
                  <div className="forge-seg-row">
                    {ALL_ASPECTS.map(a => (
                      <button
                        key={a}
                        type="button"
                        className={`forge-aspect-btn asp-${a} ${activeCard.aspects.includes(a) ? 'is-on' : ''}`}
                        onClick={() => toggleAspect(a)}
                        title={ASPECT_META[a].name}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </fieldset>

            {/* 2. COSTS & MANA */}
            <fieldset className="forge-fieldset">
              <legend>2 · Costs, Pips &amp; Extra Costs</legend>
              {activeCard.kind !== 'Plant' ? (
                <>
                  <div className="forge-stepper-row">
                    <span>Energy Cost</span>
                    <div className="forge-stepper-controls">
                      <button
                        type="button"
                        className="forge-step-btn"
                        onClick={() => updateCard({ manaCost: Math.max(0, activeCard.manaCost - 1) })}
                      >
                        −
                      </button>
                      <strong id="editor-mana-val">{activeCard.manaCost}E</strong>
                      <button
                        type="button"
                        className="forge-step-btn"
                        onClick={() => updateCard({ manaCost: Math.min(8, activeCard.manaCost + 1) })}
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <input
                    id="editor-mana-slider"
                    type="range"
                    min={0}
                    max={8}
                    step={1}
                    className="forge-range"
                    value={activeCard.manaCost}
                    onChange={e => updateCard({ manaCost: Number(e.target.value) })}
                  />

                  <div className="forge-label">
                    <span>Strict Aspect Pips (click + to add, click chip to remove)</span>
                    <div className="forge-pips-editor">
                      <div className="forge-active-pips">
                        {activeCard.aspectPips.length === 0 ? (
                          <span className="forge-muted-note">Colorless / Any</span>
                        ) : (
                          activeCard.aspectPips.map((p, idx) => (
                            <button
                              key={`${p}-${idx}`}
                              type="button"
                              className={`forge-aspect-btn asp-${p} is-on`}
                              title="Click to remove pip"
                              onClick={() =>
                                updateCard({
                                  aspectPips: activeCard.aspectPips.filter((_, i) => i !== idx),
                                })
                              }
                            >
                              {p} ×
                            </button>
                          ))
                        )}
                      </div>
                      <div className="forge-add-pips">
                        {ALL_ASPECTS.map(a => (
                          <button
                            key={a}
                            type="button"
                            className={`forge-mini-add asp-${a}`}
                            onClick={() => updateCard({ aspectPips: [...activeCard.aspectPips, a] })}
                          >
                            +{a}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="forge-label">
                    <span>Dual-Choice Pip (e.g. Q or U)</span>
                    <div className="forge-seg-row">
                      {ALL_ASPECTS.map(a => {
                        const cur = activeCard.anyOfPip ?? [];
                        const on = cur.includes(a);
                        return (
                          <button
                            key={a}
                            type="button"
                            className={`forge-aspect-btn asp-${a} ${on ? 'is-on' : ''}`}
                            onClick={() => {
                              const next = on ? cur.filter(x => x !== a) : [...cur, a];
                              updateCard({ anyOfPip: next.length >= 2 ? next : next.length === 1 ? next : undefined });
                            }}
                          >
                            {a}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : (
                <div className="forge-muted-note">
                  Flora cards cost your 1/Gen Flora drop (`0E`). Configure Energy Output &amp; Abundant below.
                </div>
              )}

              <div className="forge-label">
                <span>Extra Mandatory Costs (Budget Credits)</span>
                <div className="forge-chip-grid">
                  {ALL_EXTRA_COSTS.map(ec => {
                    const cur = activeAnnotation.extraCostTags ?? [];
                    const on = cur.includes(ec.key);
                    return (
                      <button
                        key={ec.key}
                        type="button"
                        className={`forge-chip-btn ${on ? 'is-on' : ''}`}
                        onClick={() => {
                          sfx.brassClick();
                          const next = on ? cur.filter(x => x !== ec.key) : [...cur, ec.key];
                          updateAnnotation({ extraCostTags: next });
                        }}
                      >
                        {ec.label} (+{(formulaConfig.shared.extraCosts[ec.key] ?? 0).toFixed(2)})
                      </button>
                    );
                  })}
                </div>
              </div>
            </fieldset>

            {/* 3. STATS & ABUNDANT */}
            <fieldset className="forge-fieldset">
              <legend>3 · Stats &amp; Sockets</legend>
              {activeCard.kind === 'Prey' && (
                <>
                  <div className="forge-stepper-row">
                    <span>Forage ({formulaConfig.prey.foragePoint} BP / pt)</span>
                    <div className="forge-stepper-controls">
                      <button
                        type="button"
                        id="btn-forage-dec"
                        className="forge-step-btn"
                        onClick={() => updateCard({ forage: Math.max(0, (activeCard.forage ?? 0) - 1) })}
                      >
                        −
                      </button>
                      <strong id="editor-forage-val">{activeCard.forage ?? 0}F</strong>
                      <button
                        type="button"
                        id="btn-forage-inc"
                        className="forge-step-btn"
                        onClick={() => updateCard({ forage: Math.min(10, (activeCard.forage ?? 0) + 1) })}
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    className="forge-range"
                    value={activeCard.forage ?? 0}
                    onChange={e => updateCard({ forage: Number(e.target.value) })}
                  />
                </>
              )}

              {activeCard.kind === 'Predator' && (
                <>
                  <div className="forge-stepper-row">
                    <span>Threat ({formulaConfig.predator.threatPoint} BP / pt)</span>
                    <div className="forge-stepper-controls">
                      <button
                        type="button"
                        id="btn-threat-dec"
                        className="forge-step-btn"
                        onClick={() => updateCard({ threat: Math.max(0, (activeCard.threat ?? 0) - 1) })}
                      >
                        −
                      </button>
                      <strong id="editor-threat-val">{activeCard.threat ?? 0}T</strong>
                      <button
                        type="button"
                        id="btn-threat-inc"
                        className="forge-step-btn"
                        onClick={() => updateCard({ threat: Math.min(10, (activeCard.threat ?? 0) + 1) })}
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    className="forge-range"
                    value={activeCard.threat ?? 0}
                    onChange={e => updateCard({ threat: Number(e.target.value) })}
                  />
                </>
              )}

              {activeCard.kind === 'Plant' && (
                <div className="forge-stepper-row">
                  <span>Energy Output</span>
                  <div className="forge-stepper-controls">
                    <button
                      type="button"
                      className="forge-step-btn"
                      onClick={() => updateCard({ manaOutput: Math.max(0, (activeCard.manaOutput ?? 1) - 1) })}
                    >
                      −
                    </button>
                    <strong>+{activeCard.manaOutput ?? 1}E</strong>
                    <button
                      type="button"
                      className="forge-step-btn"
                      onClick={() => updateCard({ manaOutput: Math.min(3, (activeCard.manaOutput ?? 1) + 1) })}
                    >
                      +
                    </button>
                  </div>
                </div>
              )}

              {activeCard.kind === 'Plant' && (
                <div className="forge-stepper-row">
                  <span>
                    Abundant (+{formulaConfig.flora.abundantSecondSocket.toFixed(2)} BP)
                  </span>
                  <button
                    type="button"
                    id="btn-toggle-abundant"
                    className={`forge-chip-btn ${isAbundant ? 'is-on' : ''}`}
                    onClick={toggleAbundant}
                  >
                    {isAbundant ? '✦ Abundant (2 Sockets)' : 'Standard (1 Socket)'}
                  </button>
                </div>
              )}

              {activeCard.kind === 'Prey' && (
                <div className="forge-stepper-row">
                  <span>Predator Sockets</span>
                  <div className="forge-chip-grid">
                    {[
                      { val: 0, label: `0 (Burrower −${formulaConfig.prey.zeroPredatorSocketsCredit.toFixed(2)})` },
                      { val: 1, label: '1 (Std)' },
                      { val: 2, label: `2 (Abundant +${formulaConfig.prey.abundantSecondSocket.toFixed(2)})` },
                    ].map(opt => {
                      const curCap = activeCard.supportCapacity ?? 1;
                      const on = curCap === opt.val;
                      return (
                        <button
                          key={opt.val}
                          type="button"
                          className={`forge-chip-btn ${on ? 'is-on' : ''}`}
                          onClick={() => {
                            sfx.brassClick();
                            const kws: Keyword[] = activeCard.keywords.filter(
                              k => k !== 'Abundant' && k !== 'Abundant 2' && k !== 'Abundant 3'
                            );
                            if (opt.val === 2) kws.push('Abundant');
                            updateCard({ supportCapacity: opt.val, keywords: kws });
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="forge-stepper-row">
                <span>Biomass Seal Badge</span>
                <div className="forge-stepper-controls">
                  <button
                    type="button"
                    className="forge-step-btn"
                    onClick={() => updateCard({ biomass: Math.max(0, activeCard.biomass - 1) })}
                  >
                    −
                  </button>
                  <strong>{activeCard.biomass > 0 ? `+${activeCard.biomass} BIO` : 'None'}</strong>
                  <button
                    type="button"
                    className="forge-step-btn"
                    onClick={() => updateCard({ biomass: Math.min(3, activeCard.biomass + 1) })}
                  >
                    +
                  </button>
                </div>
              </div>
            </fieldset>

            {/* 4. FOOD-CHAIN TETHERS & PREREQS */}
            <fieldset className="forge-fieldset">
              <legend>4 · Food-Chain Tethers &amp; Prerequisites</legend>
              {(activeCard.kind === 'Prey' || activeCard.kind === 'Predator') && (
                <div className="forge-subbox">
                  <div className="forge-field-grid-2">
                    <label className="forge-label">
                      <span>Food Tether</span>
                      <select
                        className="forge-select"
                        value={activeCard.foodReq.kind}
                        onChange={e => {
                          const k = e.target.value as FoodRequirement['kind'];
                          if (k === 'none') updateFoodReq({ kind: 'none' });
                          else if (k === 'invasive_opponent_prey') updateFoodReq({ kind: 'invasive_opponent_prey' });
                          else if (k === 'invasive_opponent_plant') updateFoodReq({ kind: 'invasive_opponent_plant' });
                          else {
                            updateFoodReq({
                              kind: k,
                              count: 1,
                              aspectChoices: activeCard.aspects.length ? [...activeCard.aspects] : ['A'],
                            });
                          }
                        }}
                      >
                        <option value="none">None</option>
                        <option value="plant">Docks on Plant(s)</option>
                        <option value="prey">Docks on Prey</option>
                        <option value="invasive_opponent_prey">Invasive (Rival Prey)</option>
                        <option value="invasive_opponent_plant">Invasive (Rival Plant)</option>
                      </select>
                    </label>
                    {(activeCard.foodReq.kind === 'plant' || activeCard.foodReq.kind === 'prey') && (
                      <div className="forge-label">
                        <span>Host Count</span>
                        <div className="forge-seg-row">
                          {[1, 2].map(cnt => (
                            <button
                              key={cnt}
                              type="button"
                              className={`forge-chip-btn ${(activeCard.foodReq.kind === 'plant' || activeCard.foodReq.kind === 'prey') && activeCard.foodReq.count === cnt ? 'is-on' : ''}`}
                              onClick={() => {
                                if (activeCard.foodReq.kind === 'plant' || activeCard.foodReq.kind === 'prey') {
                                  updateFoodReq({ ...activeCard.foodReq, count: cnt });
                                }
                              }}
                            >
                              {cnt} Host{cnt > 1 ? 's' : ''}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  {(activeCard.foodReq.kind === 'plant' || activeCard.foodReq.kind === 'prey') && (
                    <div className="forge-label">
                      <span>Host Aspect Choices</span>
                      <div className="forge-seg-row">
                        {ALL_ASPECTS.map(a => {
                          const req = activeCard.foodReq;
                          if (req.kind !== 'plant' && req.kind !== 'prey') return null;
                          const on = req.aspectChoices.includes(a);
                          return (
                            <button
                              key={a}
                              type="button"
                              className={`forge-aspect-btn asp-${a} ${on ? 'is-on' : ''}`}
                              onClick={() => {
                                const next = on
                                  ? req.aspectChoices.filter(x => x !== a)
                                  : [...req.aspectChoices, a];
                                updateFoodReq({ ...req, aspectChoices: next });
                              }}
                            >
                              {a}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          className={`forge-chip-btn ${activeCard.foodReq.eachAspect?.length ? 'is-on' : ''}`}
                          onClick={() => {
                            const req = activeCard.foodReq;
                            if (req.kind !== 'plant' && req.kind !== 'prey') return;
                            const nextEach = req.eachAspect?.length ? undefined : [...req.aspectChoices];
                            updateFoodReq({ ...req, eachAspect: nextEach });
                          }}
                          title="Require BOTH listed aspects strictly"
                        >
                          Strict Both
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="forge-subbox">
                <div className="forge-field-grid-2">
                  <label className="forge-label">
                    <span>Play Prerequisite</span>
                    <select
                      className="forge-select"
                      value={activeCard.playPrereq.kind}
                      onChange={e => {
                        const k = e.target.value as PlayPrereq['kind'];
                        if (k === 'none') updatePlayPrereq({ kind: 'none' });
                        else if (k === 'min_healthy_plants') updatePlayPrereq({ kind: 'min_healthy_plants', count: 2 });
                        else if (k === 'min_healthy_prey') updatePlayPrereq({ kind: 'min_healthy_prey', count: 2 });
                        else {
                          updatePlayPrereq({
                            kind: 'healthy_creature',
                            creatureKind: 'Prey',
                            aspects: activeCard.aspects.length ? [...activeCard.aspects] : ['A'],
                          });
                        }
                      }}
                    >
                      <option value="none">None</option>
                      <option value="min_healthy_plants">Min Healthy Plants</option>
                      <option value="min_healthy_prey">Min Healthy Prey</option>
                      <option value="healthy_creature">Healthy Creature</option>
                    </select>
                  </label>

                  {(activeCard.playPrereq.kind === 'min_healthy_plants' ||
                    activeCard.playPrereq.kind === 'min_healthy_prey') && (
                    <div className="forge-label">
                      <span>{activeCard.playPrereq.kind === 'min_healthy_plants' ? 'Plant Count' : 'Prey Count'}</span>
                      <div className="forge-seg-row">
                        {[1, 2, 3, 4].map(cnt => (
                          <button
                            key={cnt}
                            type="button"
                            className={`forge-chip-btn ${(activeCard.playPrereq.kind === 'min_healthy_plants' || activeCard.playPrereq.kind === 'min_healthy_prey') && activeCard.playPrereq.count === cnt ? 'is-on' : ''}`}
                            onClick={() => {
                              if (activeCard.playPrereq.kind === 'min_healthy_plants') {
                                updatePlayPrereq({ kind: 'min_healthy_plants', count: cnt });
                              } else if (activeCard.playPrereq.kind === 'min_healthy_prey') {
                                updatePlayPrereq({ kind: 'min_healthy_prey', count: cnt });
                              }
                            }}
                          >
                            ≥{cnt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeCard.playPrereq.kind === 'healthy_creature' && (
                    <label className="forge-label">
                      <span>Required Creature</span>
                      <select
                        className="forge-select"
                        value={activeCard.playPrereq.creatureKind}
                        onChange={e => {
                          if (activeCard.playPrereq.kind !== 'healthy_creature') return;
                          updatePlayPrereq({
                            ...activeCard.playPrereq,
                            creatureKind: e.target.value as 'Prey' | 'Predator' | 'Any',
                          });
                        }}
                      >
                        <option value="Prey">Prey</option>
                        <option value="Predator">Predator</option>
                        <option value="Any">Any Creature</option>
                      </select>
                    </label>
                  )}
                </div>

                {activeCard.playPrereq.kind === 'healthy_creature' && (
                  <div className="forge-label">
                    <span>Prereq Aspects</span>
                    <div className="forge-seg-row">
                      {ALL_ASPECTS.map(a => {
                        const pre = activeCard.playPrereq;
                        if (pre.kind !== 'healthy_creature') return null;
                        const on = pre.aspects.includes(a);
                        return (
                          <button
                            key={a}
                            type="button"
                            className={`forge-aspect-btn asp-${a} ${on ? 'is-on' : ''}`}
                            onClick={() => {
                              const next = on ? pre.aspects.filter(x => x !== a) : [...pre.aspects, a];
                              updatePlayPrereq({ ...pre, aspects: next });
                            }}
                          >
                            {a}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </fieldset>

            {/* 5. KEYWORDS */}
            <fieldset className="forge-fieldset">
              <legend>5 · Keywords (Live BP Cost)</legend>
              <div className="forge-chip-grid">
                {ALL_KEYWORDS.map(kw => {
                  const on =
                    kw === 'Abundant'
                      ? isAbundant
                      : activeCard.keywords.includes(kw);
                  const bp =
                    kw === 'Abundant'
                      ? activeCard.kind === 'Plant'
                        ? formulaConfig.flora.abundantSecondSocket
                        : formulaConfig.prey.abundantSecondSocket
                      : kw === 'Weathered' && activeCard.kind === 'Plant'
                        ? formulaConfig.flora.weatheredValue
                        : (formulaConfig.keywords[kw] ?? 0);
                  return (
                    <button
                      key={kw}
                      type="button"
                      id={`btn-kw-${kw.toLowerCase().replace(/[^a-z]/g, '')}`}
                      className={`forge-chip-btn ${on ? 'is-on' : ''}`}
                      onClick={() => toggleKeyword(kw)}
                    >
                      {kw} {bp > 0 ? `(+${bp.toFixed(2)})` : ''}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* 6. RULES TEXT & EFFECT VALUATION */}
            <fieldset className="forge-fieldset">
              <legend>6 · Rules Text &amp; Effect Valuation</legend>
              <label className="forge-label">
                <span>Requirement Label</span>
                <input
                  type="text"
                  className="forge-input"
                  value={activeCard.reqLabel}
                  onChange={e => updateCard({ reqLabel: e.target.value })}
                />
              </label>

              <label className="forge-label">
                <span>Rules Text</span>
                <textarea
                  id="editor-rules-text"
                  rows={3}
                  className="forge-textarea"
                  value={activeCard.rulesText}
                  onChange={e => updateCard({ rulesText: e.target.value })}
                />
              </label>

              {/* Active Effect Tags */}
              <div className="forge-label">
                <span>Effect Valuation Tags ({activeAnnotation.effectTags.length} active)</span>
                <div className="forge-active-tags">
                  {activeAnnotation.effectTags.length === 0 ? (
                    <span className="forge-muted-note">No effect tags assigned (pure stats/keywords).</span>
                  ) : (
                    activeAnnotation.effectTags.map(tag => (
                      <button
                        key={tag}
                        type="button"
                        className="forge-effect-pill is-active"
                        onClick={() =>
                          updateAnnotation({
                            effectTags: activeAnnotation.effectTags.filter(t => t !== tag),
                          })
                        }
                      >
                        {EFFECT_TAG_LABELS[tag]} (+{formulaConfig.effects[tag].toFixed(2)}) ×
                      </button>
                    ))
                  )}
                </div>

                <input
                  type="text"
                  className="forge-input forge-input-sm"
                  placeholder="Add effect tag (e.g. draw, siphon, niche, stress)…"
                  value={effectSearch}
                  onChange={e => setEffectSearch(e.target.value)}
                />
                <div className="forge-effect-picker">
                  {filteredEffectTags.slice(0, 14).map(tag => {
                    const active = activeAnnotation.effectTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        className={`forge-effect-option ${active ? 'is-added' : ''}`}
                        onClick={() => {
                          sfx.brassClick();
                          const next = active
                            ? activeAnnotation.effectTags.filter(t => t !== tag)
                            : [...activeAnnotation.effectTags, tag];
                          updateAnnotation({ effectTags: next });
                        }}
                      >
                        <span>{EFFECT_TAG_LABELS[tag]}</span>
                        <strong>+{formulaConfig.effects[tag].toFixed(2)}</strong>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Effect BP Sandbox Slider */}
              <div className="forge-subbox">
                <div className="forge-stepper-row">
                  <span>Custom Experimental Effect BP</span>
                  <strong>
                    {(activeAnnotation.customEffectBP ?? 0) >= 0 ? '+' : ''}
                    {(activeAnnotation.customEffectBP ?? 0).toFixed(1)} BP
                  </strong>
                </div>
                <input
                  id="editor-custom-bp"
                  type="range"
                  min={-3}
                  max={8}
                  step={0.1}
                  className="forge-range"
                  value={activeAnnotation.customEffectBP ?? 0}
                  onChange={e => updateAnnotation({ customEffectBP: Number(e.target.value) })}
                />
                <input
                  type="text"
                  className="forge-input forge-input-sm"
                  placeholder="Custom effect label (e.g. Construct Timber Pond Niche)…"
                  value={activeAnnotation.customEffectNote ?? ''}
                  onChange={e => updateAnnotation({ customEffectNote: e.target.value })}
                />
              </div>

              {/* Active Exert Ability & Alt-Exert Cost */}
              <div className="forge-subbox">
                <div className="forge-stepper-row">
                  <span>Active Exert Ability</span>
                  <button
                    type="button"
                    className={`forge-chip-btn ${activeCard.canExertAbility ? 'is-on' : ''}`}
                    onClick={() => {
                      sfx.brassClick();
                      updateCard({
                        canExertAbility: !activeCard.canExertAbility,
                        exertAbilityLabel: !activeCard.canExertAbility
                          ? activeCard.exertAbilityLabel || 'Activate'
                          : undefined,
                      });
                    }}
                  >
                    {activeCard.canExertAbility ? 'Enabled' : 'Off'}
                  </button>
                </div>
                {activeCard.canExertAbility && (
                  <input
                    type="text"
                    className="forge-input forge-input-sm"
                    placeholder="Button label (e.g. Venom +1 Bio)…"
                    value={activeCard.exertAbilityLabel ?? ''}
                    onChange={e => updateCard({ exertAbilityLabel: e.target.value })}
                  />
                )}

                <div className="forge-stepper-row">
                  <span>Alt-Exert Casting Cost</span>
                  <button
                    type="button"
                    className={`forge-chip-btn ${activeCard.altExertCost ? 'is-on' : ''}`}
                    onClick={() => {
                      sfx.brassClick();
                      updateCard({
                        altExertCost: activeCard.altExertCost
                          ? undefined
                          : {
                              creatureKind: 'Predator',
                              aspects: activeCard.aspects.length ? [...activeCard.aspects] : ['A'],
                              discount: 1,
                              mandatory: false,
                            },
                      });
                    }}
                  >
                    {activeCard.altExertCost ? 'Active' : 'Off'}
                  </button>
                </div>
                {activeCard.altExertCost && (
                  <div className="forge-field-grid-2">
                    <select
                      className="forge-select"
                      value={activeCard.altExertCost.creatureKind}
                      onChange={e =>
                        updateCard({
                          altExertCost: {
                            ...activeCard.altExertCost!,
                            creatureKind: e.target.value as 'Prey' | 'Predator',
                          },
                        })
                      }
                    >
                      <option value="Predator">Exert Predator</option>
                      <option value="Prey">Exert Prey</option>
                    </select>
                    <div className="forge-stepper-controls">
                      <button
                        type="button"
                        className="forge-step-btn"
                        onClick={() =>
                          updateCard({
                            altExertCost: {
                              ...activeCard.altExertCost!,
                              discount: Math.max(0, activeCard.altExertCost!.discount - 1),
                            },
                          })
                        }
                      >
                        −
                      </button>
                      <strong>-{activeCard.altExertCost.discount}E</strong>
                      <button
                        type="button"
                        className="forge-step-btn"
                        onClick={() =>
                          updateCard({
                            altExertCost: {
                              ...activeCard.altExertCost!,
                              discount: Math.min(3, activeCard.altExertCost!.discount + 1),
                            },
                          })
                        }
                      >
                        +
                      </button>
                    </div>
                  </div>
                )}

                <div className="forge-stepper-row">
                  <span>Exert-Ability Opportunity Discount</span>
                  <strong>−{(activeAnnotation.exertAbilityDiscount ?? 0).toFixed(2)} BP</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  className="forge-range"
                  value={activeAnnotation.exertAbilityDiscount ?? 0}
                  onChange={e => updateAnnotation({ exertAbilityDiscount: Number(e.target.value) })}
                />
              </div>
            </fieldset>
          </div>
        </aside>
      </div>

      {/* ===== MODAL 1: VISUAL ART PICKER (PLAYABLE + 36 VAULT OIL PAINTINGS) ===== */}
      {artPickerOpen && (
        <div
          className="folio-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Artwork Picker"
          onClick={() => setArtPickerOpen(false)}
        >
          <div className="forge-art-modal" onClick={e => e.stopPropagation()}>
            <header className="compendium-header">
              <div>
                <span className="folio-eyebrow">ILLUSTRATION ARCHIVE · 70 OIL PAINTINGS</span>
                <h2 className="font-display compendium-title">Select Card Artwork</h2>
              </div>
              <button type="button" className="folio-btn btn-sm" onClick={() => setArtPickerOpen(false)}>
                Close ✕
              </button>
            </header>

            <div className="forge-art-toolbar">
              <div className="forge-seg-row">
                <button
                  type="button"
                  id="btn-art-tab-vault"
                  className={`folio-btn btn-sm ${artTab === 'vault' ? 'btn-active-brass' : ''}`}
                  onClick={() => setArtTab('vault')}
                >
                  Expansion Vault (36)
                </button>
                <button
                  type="button"
                  id="btn-art-tab-playable"
                  className={`folio-btn btn-sm ${artTab === 'playable' ? 'btn-active-brass' : ''}`}
                  onClick={() => setArtTab('playable')}
                >
                  Playable Set (34)
                </button>
              </div>
              <input
                type="text"
                className="forge-input"
                style={{ maxWidth: 240 }}
                placeholder="Search animal or behavior…"
                value={artSearch}
                onChange={e => setArtSearch(e.target.value)}
              />
              <div className="forge-seg-row">
                <button
                  type="button"
                  className={`forge-chip-btn ${artAspect === 'ALL' ? 'is-on' : ''}`}
                  onClick={() => setArtAspect('ALL')}
                >
                  All
                </button>
                {ALL_ASPECTS.map(a => (
                  <button
                    key={a}
                    type="button"
                    className={`forge-aspect-btn asp-${a} ${artAspect === a ? 'is-on' : ''}`}
                    onClick={() => setArtAspect(a)}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>

            <div className="forge-art-grid">
              {filteredArtAssets.map(asset => {
                const isSelected = activeArtSrc === asset.src;
                return (
                  <button
                    key={asset.id}
                    type="button"
                    className={`forge-art-card ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => {
                      sfx.cardSlide();
                      setDraftArtSrc(prev => ({ ...prev, [activeId]: asset.src }));
                      setArtPickerOpen(false);
                      flashToast(`Applied ${asset.label}`);
                    }}
                  >
                    <div className="forge-art-thumb-wrap">
                      <img src={asset.src} alt={asset.label} className="forge-art-thumb" loading="lazy" />
                      <span className="forge-art-kind-tag">{asset.kindHint}</span>
                      <div className="forge-art-asp-dots">
                        {asset.aspects.map(a => (
                          <span key={a} className={`mini-asp-dot asp-${a}`}>
                            {a}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="forge-art-caption">
                      <strong>{asset.label}</strong>
                      <span>{asset.behaviorNote}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ===== DRAWER 2: FLUID FORMULA WEIGHT TUNER ===== */}
      {formulaOpen && (
        <aside className="forge-formula-drawer" role="dialog" aria-label="Power Budget Formula Tuner">
          <div className="log-drawer-header">
            <div>
              <span className="folio-eyebrow">LIVE BALANCE WEIGHTS</span>
              <h3 className="font-display" style={{ margin: 0, fontSize: '1.05rem', color: '#fffbf0' }}>
                Tune Power Budget Formula
              </h3>
            </div>
            <button type="button" className="folio-btn btn-sm" onClick={() => setFormulaOpen(false)}>
              ✕
            </button>
          </div>

          <div className="forge-formula-body">
            <div className="forge-formula-group">
              <div className="forge-section-eyebrow">TRACK 1 · FLORA (ZERO-BASED DEVIATION)</div>
              <FormulaSlider
                label="Pack I Allowance (Base 2.00)"
                value={formulaConfig.flora.packAllowance[1]}
                min={2.0}
                max={3.0}
                step={0.05}
                onChange={v =>
                  setFormulaConfig(c => ({
                    ...c,
                    flora: { ...c.flora, packAllowance: { ...c.flora.packAllowance, 1: v } },
                  }))
                }
              />
              <FormulaSlider
                label="Pack III Megaflora Allowance"
                value={formulaConfig.flora.packAllowance[3]}
                min={3.5}
                max={6.5}
                step={0.05}
                onChange={v =>
                  setFormulaConfig(c => ({
                    ...c,
                    flora: { ...c.flora, packAllowance: { ...c.flora.packAllowance, 3: v } },
                  }))
                }
              />
              <FormulaSlider
                label="Enters Exerted Base (1E)"
                value={formulaConfig.flora.entersExertedBase}
                min={0.3}
                max={1.5}
                step={0.05}
                onChange={v =>
                  setFormulaConfig(c => ({ ...c, flora: { ...c.flora, entersExertedBase: v } }))
                }
              />
              <FormulaSlider
                label="Enters Exerted Extra / +1E"
                value={formulaConfig.flora.entersExertedExtraPerE}
                min={0.0}
                max={1.0}
                step={0.05}
                onChange={v =>
                  setFormulaConfig(c => ({ ...c, flora: { ...c.flora, entersExertedExtraPerE: v } }))
                }
              />
              <FormulaSlider
                label="Flora Abundant (2nd Socket)"
                value={formulaConfig.flora.abundantSecondSocket}
                min={1.0}
                max={3.0}
                step={0.05}
                onChange={v =>
                  setFormulaConfig(c => ({ ...c, flora: { ...c.flora, abundantSecondSocket: v } }))
                }
              />
              <FormulaSlider
                label="Flora Extra Energy (+1E → +2E)"
                value={formulaConfig.flora.extraEnergyPerE}
                min={1.2}
                max={3.5}
                step={0.05}
                onChange={v =>
                  setFormulaConfig(c => ({ ...c, flora: { ...c.flora, extraEnergyPerE: v } }))
                }
              />
            </div>

            <div className="forge-formula-group">
              <div className="forge-section-eyebrow">TRACK 2 &amp; 3 · PREY &amp; PREDATOR PYRAMID</div>
              <FormulaSlider
                label="Prey 1-Socket Rush Surcharge"
                value={formulaConfig.prey.oneSocketSurcharge}
                min={0.5}
                max={3.5}
                step={0.05}
                onChange={v =>
                  setFormulaConfig(c => ({ ...c, prey: { ...c.prey, oneSocketSurcharge: v } }))
                }
              />
              <FormulaSlider
                label="Prey 0-Pred-Socket Downside"
                value={formulaConfig.prey.zeroPredatorSocketsCredit}
                min={0.2}
                max={2.0}
                step={0.05}
                onChange={v =>
                  setFormulaConfig(c => ({ ...c, prey: { ...c.prey, zeroPredatorSocketsCredit: v } }))
                }
              />
              <FormulaSlider
                label="Predator 1-Socket Surcharge"
                value={formulaConfig.predator.oneSocketSurcharge}
                min={1.0}
                max={4.5}
                step={0.05}
                onChange={v =>
                  setFormulaConfig(c => ({ ...c, predator: { ...c.predator, oneSocketSurcharge: v } }))
                }
              />
              <FormulaSlider
                label="Predator AoE Threat / Pt"
                value={formulaConfig.predator.threatPoint}
                min={1.2}
                max={3.2}
                step={0.05}
                onChange={v =>
                  setFormulaConfig(c => ({ ...c, predator: { ...c.predator, threatPoint: v } }))
                }
              />
              <FormulaSlider
                label="Predator Stacked-Breaker Penalty"
                value={formulaConfig.predator.stackedCurveBreakerPenalty}
                min={0.0}
                max={3.0}
                step={0.05}
                onChange={v =>
                  setFormulaConfig(c => ({ ...c, predator: { ...c.predator, stackedCurveBreakerPenalty: v } }))
                }
              />
              <FormulaSlider
                label="Repeatable Exert Multiplier"
                value={formulaConfig.predator.repeatableExertMultiplier}
                min={1.0}
                max={2.5}
                step={0.1}
                onChange={v =>
                  setFormulaConfig(c => ({
                    ...c,
                    prey: { ...c.prey, repeatableExertMultiplier: v },
                    predator: { ...c.predator, repeatableExertMultiplier: v },
                  }))
                }
              />
            </div>

            <div className="forge-formula-group">
              <div className="forge-section-eyebrow">TRACK 4 · PHENOMENA &amp; KEYWORDS</div>
              <FormulaSlider
                label="One-Shot Spell Floor"
                value={formulaConfig.phenomenon.oneShotFloor}
                min={0.4}
                max={2.0}
                step={0.05}
                onChange={v =>
                  setFormulaConfig(c => ({ ...c, phenomenon: { ...c.phenomenon, oneShotFloor: v } }))
                }
              />
              <FormulaSlider
                label="Keyword: Ambush"
                value={formulaConfig.keywords.Ambush ?? 2.0}
                min={0.5}
                max={3.5}
                step={0.05}
                onChange={v =>
                  setFormulaConfig(c => ({
                    ...c,
                    keywords: { ...c.keywords, Ambush: v },
                  }))
                }
              />
              <FormulaSlider
                label="Keyword: Swift"
                value={formulaConfig.keywords.Swift ?? 1.05}
                min={0.2}
                max={2.5}
                step={0.05}
                onChange={v =>
                  setFormulaConfig(c => ({
                    ...c,
                    keywords: { ...c.keywords, Swift: v },
                  }))
                }
              />
              <FormulaSlider
                label="Keyword: Braced 2"
                value={formulaConfig.keywords['Braced 2'] ?? 1.45}
                min={0.5}
                max={3.0}
                step={0.05}
                onChange={v =>
                  setFormulaConfig(c => ({
                    ...c,
                    keywords: { ...c.keywords, 'Braced 2': v },
                  }))
                }
              />
              <FormulaSlider
                label="Keyword: Weathered"
                value={formulaConfig.keywords.Weathered ?? 0.6}
                min={0.1}
                max={2.0}
                step={0.05}
                onChange={v =>
                  setFormulaConfig(c => ({
                    ...c,
                    keywords: { ...c.keywords, Weathered: v },
                  }))
                }
              />
            </div>
          </div>

          <div className="forge-formula-footer">
            <button
              type="button"
              id="btn-formula-reset"
              className="folio-btn btn-sm"
              onClick={() => {
                sfx.brassClick();
                setFormulaConfig(cloneDefaultBudgetConfig());
                flashToast('Formula weights reset');
              }}
            >
              ↺ Reset Defaults
            </button>
            <button
              type="button"
              id="btn-formula-copy"
              className="folio-btn folio-btn-primary btn-sm"
              onClick={() =>
                copyText(
                  `export const POWER_BUDGET_CONFIG = ${JSON.stringify(formulaConfig, null, 2)};`,
                  'Formula Config TS'
                )
              }
            >
              📋 Copy Config TS
            </button>
          </div>
        </aside>
      )}

      {/* ===== MODAL 3: EXPORT TS / JSON & IMPORT BUNDLE ===== */}
      {exportOpen && (
        <div
          className="folio-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Export Card TypeScript and JSON"
          onClick={() => setExportOpen(false)}
        >
          <div className="forge-export-modal" onClick={e => e.stopPropagation()}>
            <header className="compendium-header">
              <div>
                <span className="folio-eyebrow">CODE &amp; DRAFT EXCHANGE</span>
                <h2 className="font-display compendium-title">Export / Import Forged Cards</h2>
              </div>
              <button type="button" className="folio-btn btn-sm" onClick={() => setExportOpen(false)}>
                Close ✕
              </button>
            </header>

            <div className="forge-export-body">
              <div className="forge-seg-row">
                <button
                  type="button"
                  className={`folio-btn btn-sm ${exportTab === 'card_ts' ? 'btn-active-brass' : ''}`}
                  onClick={() => setExportTab('card_ts')}
                >
                  Selected Card TS ({activeCard.name})
                </button>
                <button
                  type="button"
                  className={`folio-btn btn-sm ${exportTab === 'bundle_json' ? 'btn-active-brass' : ''}`}
                  onClick={() => setExportTab('bundle_json')}
                >
                  Full Drafts &amp; Formula JSON
                </button>
              </div>

              {exportTab === 'card_ts' ? (
                <>
                  <pre className="forge-code-box" id="forge-export-code">
                    {formatCardTsSnippet(activeCard, activeAnnotation, draftArtSrc[activeId])}
                  </pre>
                  <div className="folio-actions">
                    <button
                      type="button"
                      id="btn-copy-card-ts"
                      className="folio-btn folio-btn-primary"
                      onClick={() =>
                        copyText(
                          formatCardTsSnippet(activeCard, activeAnnotation, draftArtSrc[activeId]),
                          `${activeCard.name} TypeScript`
                        )
                      }
                    >
                      📋 Copy Card TypeScript
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <pre className="forge-code-box">
                    {JSON.stringify(
                      { draftCards, draftAnnotations, draftArtSrc, formulaConfig },
                      null,
                      2
                    )}
                  </pre>
                  <div className="folio-actions">
                    <button
                      type="button"
                      className="folio-btn folio-btn-primary"
                      onClick={() =>
                        copyText(
                          JSON.stringify(
                            { draftCards, draftAnnotations, draftArtSrc, formulaConfig },
                            null,
                            2
                          ),
                          'Full Forge JSON Bundle'
                        )
                      }
                    >
                      📋 Copy Full JSON Bundle
                    </button>
                  </div>
                  <div className="forge-import-box">
                    <span className="forge-section-eyebrow">IMPORT JSON BUNDLE</span>
                    <textarea
                      rows={3}
                      className="forge-textarea forge-input-mono"
                      placeholder="Paste exported Forge JSON here to merge drafts & formula weights…"
                      value={importText}
                      onChange={e => setImportText(e.target.value)}
                    />
                    <div className="folio-actions">
                      <button
                        type="button"
                        className="folio-btn btn-sm"
                        disabled={!importText.trim()}
                        onClick={handleImportJson}
                      >
                        ⬇ Import Bundle
                      </button>
                      {importStatus && <span className="forge-import-msg">{importStatus}</span>}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FormulaSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="formula-slider-row">
      <div className="formula-slider-head">
        <span>{label}</span>
        <strong>{round2(value).toFixed(step >= 1 ? 0 : 2)}</strong>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        className="forge-range"
        value={value}
        onChange={e => onChange(Number(e.target.value))}
      />
    </div>
  );
}
