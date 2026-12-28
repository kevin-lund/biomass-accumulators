import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ASPECT_META, NICHES } from '../engine/cards';
import {
  canAmbushFromHand,
  canAmbushIntoSlot,
  canCommitToSlot,
  canMigrateCreature,
  canPlayCard,
  cardDef,
  evaluateNiche,
  findOutcompeteCandidates,
  findValidHostUids,
  getAvailableMana,
  getCandidateHostUidsForCard,
  getPlayerBiomass,
  getSlotOccupants,
  isNicheLocked,
  isOrganismActive,
  isPolarBlizzardActive,
  isSlotLocked,
  otherPlayer,
  previewSmartManaPayment,
  validateExplicitManaPayment,
} from '../engine/engine';
import type {
  ActionEvent,
  Aspect,
  BiologistId,
  BoardOrganism,
  DuskReport,
  ExplicitManaPayment,
  GameAction,
  GameState,
  PlayerId,
} from '../engine/types';
import { sfx } from '../services/sfx';
import {
  buildGameFilePayload,
  downloadGameFileJson,
  formatGameLogMarkdown,
  recordUiTrace,
} from '../services/feedbackService';
import { CardFrame } from './CardFrame';
import { DuskTheatre } from './DuskTheatre';
import { FieldReportModal } from './FieldReportModal';
import { FoodChainTethers } from './FoodChainTethers';
import { KeywordGlossary } from './KeywordGlossary';
import { BiologistMedallion, DeckStackProp, PhaseDial } from './TabletopHud';

const BIO_CYCLE_ORDER: BiologistId[] = ['aris', 'mara', 'bramble', 'linnea'];

interface ArenaViewProps {
  state: GameState;
  localPlayer: PlayerId;
  mode: 'solo' | 'online';
  roomCode?: string;
  onDispatch: (action: GameAction) => void;
  onSaveRecord?: () => Promise<void>;
  recordSaved?: boolean;
  onNewMatch: () => void;
  onExitToMenu: () => void;
  onOpenCompendium: () => void;
  onSwitchSoloBiologist?: (bio: BiologistId) => void;
  onRecapActiveChange?: (active: boolean) => void;
}

type PendingIntent =
  | null
  | {
      kind: 'pay_mana';
      handIndex: number;
      defId: string;
      mode: 'creature' | 'ambush' | 'force';
      plantUids: string[];
      bonusAspects: Array<Aspect | 'C'>;
      altExertUid?: string;
      decomposeUid?: string;
      outcompeteUid?: string;
    }
  | { kind: 'contest'; creatureUid: string }
  | { kind: 'ambush_from_hand'; handIndex: number; defId: string; manaPayment?: ExplicitManaPayment }
  | { kind: 'wasteland_pitch' }
  | { kind: 'bio_mara_cycle' }
  | {
      kind: 'force_target';
      handIndex: number;
      defId: string;
      altExertUid?: string;
      decomposeUid?: string;
      manaPayment?: ExplicitManaPayment;
    }
  | { kind: 'ability_target'; sourceUid: string; sourceDefId: string }
  | { kind: 'bio_aris_burn' }
  | { kind: 'bio_bramble_reclaim' }
  | { kind: 'bio_linnea_hardy' }
  | { kind: 'bio_mara_shift'; selectedUid?: string };

interface BoardSnap {
  stressed: boolean;
  exerted: boolean;
  locKey: string;
}

function boardLocKey(u: BoardOrganism): string {
  if (u.location.zone === 'niche') return `niche:${u.location.nicheId}:${u.location.slotId}:${u.faceDown ? 'A' : 'F'}`;
  return u.location.zone;
}

export function ArenaView({
  state,
  localPlayer,
  mode,
  roomCode,
  onDispatch,
  onSaveRecord,
  recordSaved,
  onNewMatch,
  onExitToMenu,
  onOpenCompendium,
  onSwitchSoloBiologist,
  onRecapActiveChange,
}: ArenaViewProps) {
  const [intent, setIntent] = useState<PendingIntent>(null);
  const [selectedUnitUid, setSelectedUnitUid] = useState<string | null>(null);
  const [driftPicks, setDriftPicks] = useState<Record<string, { nicheId: string; slotId: string }>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [hoverPreview, setHoverPreview] = useState<{ defId: string; boardUnit?: BoardOrganism } | null>(null);
  const [hoveredHandDefId, setHoveredHandDefId] = useState<string | null>(null);
  const [pinnedInspect, setPinnedInspect] = useState<{ defId: string; boardUnit?: BoardOrganism } | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [ledgerTab, setLedgerTab] = useState<'timeline' | 'summary' | 'export'>('timeline');
  const [ledgerGenFilter, setLedgerGenFilter] = useState<number | 'all'>('all');
  const [expandedSeqs, setExpandedSeqs] = useState<Record<number, boolean>>({});
  const [ledgerCopied, setLedgerCopied] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportToast, setReportToast] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => sfx.isMuted());
  const [phaseBanner, setPhaseBanner] = useState<{ title: string; sub: string } | null>(null);

  const isMac =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
  const noteMacroLabel = isMac ? '⌘F' : 'Ctrl+F';

  const [spotlight, setSpotlight] = useState<ActionEvent | null>(null);
  const [animMap, setAnimMap] = useState<Record<string, string>>({});
  const [pulsingSlotKey, setPulsingSlotKey] = useState<string | null>(null);
  const [activeDuskReport, setActiveDuskReport] = useState<DuskReport | null>(null);

  const playmatRef = useRef<HTMLElement | null>(null);
  const prevBannerKeyRef = useRef<string>('');
  const prevActionSeqRef = useRef<number>(state.actionSeq ?? 0);
  const seenDuskGenRef = useRef<number>(state.lastDuskReport?.generation ?? 0);
  const prevBoardRef = useRef<Map<string, BoardSnap>>(new Map());
  const spotlightTimerRef = useRef<number | null>(null);
  const animTimerRef = useRef<number | null>(null);

  const oppId = otherPlayer(localPlayer);
  const me = state.players[localPlayer];
  const opp = state.players[oppId];
  const isMyTurn = state.activePlayer === localPlayer && state.phase !== 'game_over';

  const myBiomass = getPlayerBiomass(state, localPlayer);
  const oppBiomass = getPlayerBiomass(state, oppId);
  const myMana = getAvailableMana(me, state);
  const oppMana = getAvailableMana(opp, state);

  // 3-tier spatial split: Flora (+ Wastelands), Prey, Predators
  const myPlants = useMemo(
    () => me.board.filter(u => u.isWasteland || cardDef(u.defId).kind === 'Plant'),
    [me.board]
  );
  const myPrey = useMemo(
    () => me.board.filter(u => !u.isWasteland && cardDef(u.defId).kind === 'Prey'),
    [me.board]
  );
  const myPredators = useMemo(
    () => me.board.filter(u => !u.isWasteland && cardDef(u.defId).kind === 'Predator'),
    [me.board]
  );
  const myFauna = useMemo(() => [...myPredators, ...myPrey], [myPredators, myPrey]);

  const oppPlants = useMemo(
    () => opp.board.filter(u => u.isWasteland || cardDef(u.defId).kind === 'Plant'),
    [opp.board]
  );
  const oppPrey = useMemo(
    () => opp.board.filter(u => !u.isWasteland && !(u.ambushedFromHand && u.faceDown) && cardDef(u.defId).kind === 'Prey'),
    [opp.board]
  );
  const oppPredators = useMemo(
    () => opp.board.filter(u => !u.isWasteland && !(u.ambushedFromHand && u.faceDown) && cardDef(u.defId).kind === 'Predator'),
    [opp.board]
  );

  // Highlight eligible Food Sockets on board whenever hovering a Creature in hand!
  const candidateHostUids = useMemo(() => {
    if (!hoveredHandDefId) return new Set<string>();
    return getCandidateHostUidsForCard(state, localPlayer, hoveredHandDefId);
  }, [hoveredHandDefId, state, localPlayer]);

  const myDrifters = useMemo(
    () => me.board.filter(u => !u.stressed && u.location.zone === 'drift'),
    [me.board]
  );

  const allDrifters = useMemo(
    () => [...me.board, ...opp.board].filter(u => !u.stressed && u.location.zone === 'drift'),
    [me.board, opp.board]
  );

  // Pause Solo AI while Dusk Theatre OR Quick Field Note pad is open so the board freezes on the exact state!
  useEffect(() => {
    onRecapActiveChange?.(Boolean(activeDuskReport || reportOpen));
  }, [activeDuskReport, reportOpen, onRecapActiveChange]);

  // Reset tracking cleanly on new match
  useEffect(() => {
    if (state.generation === 1 && !state.lastDuskReport && (state.actionSeq ?? 0) === 0) {
      seenDuskGenRef.current = 0;
      prevActionSeqRef.current = 0;
      prevBoardRef.current = new Map();
      setActiveDuskReport(null);
      setSpotlight(null);
      setAnimMap({});
      setPulsingSlotKey(null);
    }
  }, [state.generation, state.lastDuskReport, state.actionSeq]);

  // Open Dusk Resolution Theatre when a Generation finishes
  useEffect(() => {
    const rep = state.lastDuskReport;
    if (rep && rep.generation > seenDuskGenRef.current) {
      seenDuskGenRef.current = rep.generation;
      setIntent(null);
      setSpotlight(null);
      setActiveDuskReport(rep);
    }
  }, [state.lastDuskReport]);

  // Watch ActionEvents & Board Diffs for Action Spotlight + tactile animations
  useEffect(() => {
    const allUnits = [...state.players.p1.board, ...state.players.p2.board];
    const nextSnap = new Map<string, BoardSnap>();
    const nextAnim: Record<string, string> = {};

    for (const u of allUnits) {
      const snap: BoardSnap = { stressed: u.stressed, exerted: u.exerted, locKey: boardLocKey(u) };
      nextSnap.set(u.uid, snap);
      const prev = prevBoardRef.current.get(u.uid);
      if (!prev) {
        if (prevBoardRef.current.size > 0 || (state.actionSeq ?? 0) > 0) {
          nextAnim[u.uid] = 'anim-enter';
        }
      } else if (!prev.stressed && snap.stressed) {
        nextAnim[u.uid] = 'anim-stress';
      } else if (!prev.exerted && snap.exerted) {
        nextAnim[u.uid] = 'anim-exert';
      } else if (prev.locKey !== snap.locKey && u.location.zone !== 'home') {
        nextAnim[u.uid] = 'anim-contest';
      }
    }
    prevBoardRef.current = nextSnap;

    if (Object.keys(nextAnim).length > 0) {
      setAnimMap(nextAnim);
      if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
      animTimerRef.current = window.setTimeout(() => setAnimMap({}), 950);
    }

    const evt = state.lastActionEvent;
    if (evt && evt.seq > prevActionSeqRef.current) {
      prevActionSeqRef.current = evt.seq;

      if (evt.player !== localPlayer) {
        if (evt.stressedUids && evt.stressedUids.length > 0) sfx.stressCrack();
        else if (evt.kind === 'play_plant' || evt.kind === 'play_wasteland' || evt.kind === 'contest_niche') sfx.woodThud();
        else if (evt.kind === 'play_creature' || evt.kind === 'cast_force' || evt.kind === 'migrate') sfx.cardSlide();
        else if (evt.kind === 'ambush' || evt.kind === 'drift') sfx.cardFlip();
        else sfx.brassClick();
      } else if (evt.stressedUids && evt.stressedUids.length > 0) {
        sfx.stressCrack();
      }

      if (evt.nicheId && evt.slotId) {
        setPulsingSlotKey(`${evt.nicheId}:${evt.slotId}`);
        window.setTimeout(() => setPulsingSlotKey(null), 1100);
      }

      const isRival = evt.player !== localPlayer;
      const shouldShowSpotlight =
        isRival ||
        evt.kind === 'cast_force' ||
        evt.kind === 'ability' ||
        evt.kind === 'biologist' ||
        evt.kind === 'hard_pass' ||
        evt.kind === 'ambush' ||
        evt.kind === 'drift' ||
        evt.kind === 'migrate' ||
        Boolean(evt.biomassDelta);

      if (shouldShowSpotlight && !(state.lastDuskReport && state.lastDuskReport.generation > seenDuskGenRef.current)) {
        setSpotlight(evt);
        if (spotlightTimerRef.current) window.clearTimeout(spotlightTimerRef.current);
        spotlightTimerRef.current = window.setTimeout(() => setSpotlight(null), isRival ? 1550 : 1050);
      }
    }
  }, [state, localPlayer]);

  useEffect(() => {
    return () => {
      if (spotlightTimerRef.current) window.clearTimeout(spotlightTimerRef.current);
      if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    };
  }, []);

  // Phase banner on Dusk Drift / Daylight start
  useEffect(() => {
    const key = `${state.generation}:${state.phase}`;
    if (prevBannerKeyRef.current === key) return;
    const isInitial = prevBannerKeyRef.current === '';
    prevBannerKeyRef.current = key;

    if (state.phase === 'game_over') {
      if (!activeDuskReport) {
        if (state.winner === localPlayer) sfx.victoryFanfare();
        else sfx.phaseChime();
      }
      return;
    }

    if (!isInitial && !activeDuskReport) {
      sfx.phaseChime();
      const title =
        state.phase === 'dusk_drift'
          ? `GENERATION ${state.generation} · DUSK CURRENTS`
          : `GENERATION ${state.generation} · EPOCH ${me.epoch === 1 ? 'I' : me.epoch === 2 ? 'II' : 'III'}`;
      const sub =
        state.phase === 'dusk_drift'
          ? 'Drop Drifting Organisms Into Contested Niches'
          : state.generation === 2
            ? 'Contested Niches Unlocked — Harvest Biomass!'
            : state.generation === 3
              ? 'Epoch II Unlocked! Refill → 6 · New Biologist Ability'
              : state.generation === 6
                ? 'Epoch III Apex! Refill → 7 · High-Biomass Niches!'
                : `Initiative: ${state.players[state.initiative].name}`;
      setPhaseBanner({ title, sub });
      const timer = window.setTimeout(() => setPhaseBanner(null), 1700);
      return () => window.clearTimeout(timer);
    }
  }, [state.generation, state.phase, state.winner, state.initiative, state.players, localPlayer, activeDuskReport, me.epoch]);

  const weatherClass = useMemo(() => {
    const ids = state.activeWeather.map(w => w.defId);
    if (ids.includes('polar_blizzard')) return 'weather-blizzard';
    if (ids.includes('monsoon_flood')) return 'weather-monsoon';
    if (ids.includes('sandstorm')) return 'weather-sandstorm';
    if (ids.includes('scorching_drought')) return 'weather-drought';
    return '';
  }, [state.activeWeather]);

  function formatManaBreakdown(m: ReturnType<typeof getAvailableMana>): string {
    const parts: string[] = [];
    if (m.byAspect.V > 0) parts.push(`${m.byAspect.V}V`);
    if (m.byAspect.A > 0) parts.push(`${m.byAspect.A}A`);
    if (m.byAspect.Q > 0) parts.push(`${m.byAspect.Q}Q`);
    if (m.byAspect.F > 0) parts.push(`${m.byAspect.F}F`);
    if (m.byAspect.U > 0) parts.push(`${m.byAspect.U}U`);
    return parts.join('');
  }

  function runAction(action: GameAction) {
    try {
      setErrorMsg(null);
      setIntent(null);
      setSelectedUnitUid(null);
      setHoveredHandDefId(null);
      recordUiTrace('dispatch_action', `${action.type} (${action.player})`);
      if (action.type === 'PLAY_PLANT' || action.type === 'PLAY_WASTELAND' || action.type === 'CONTEST_NICHE') sfx.woodThud();
      else if (action.type === 'PLAY_CREATURE' || action.type === 'CAST_FORCE' || action.type === 'MIGRATE_CREATURE') sfx.cardSlide();
      else if (action.type === 'AMBUSH_FROM_HAND') sfx.cardFlip();
      else sfx.brassClick();
      onDispatch(action);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      recordUiTrace('dispatch_error', `${action.type}: ${msg}`);
      setErrorMsg(msg);
    }
  }

  const TARGETED_FORCE_IDS = new Set([
    'flash_heat',
    'wildfire_regrowth',
    'scorching_drought',
    'riptide_shift',
    'crushing_depth',
    'snap_freeze',
    'glacier_seal',
  ]);

  const optionalCrushingPreds = useMemo(
    () =>
      me.board.filter(
        u =>
          !u.isWasteland &&
          !u.parasiteFor &&
          isOrganismActive(state, u) &&
          !u.exerted &&
          !u.acclimating &&
          cardDef(u.defId).kind === 'Predator' &&
          cardDef(u.defId).aspects.includes('U')
      ),
    [me.board, state]
  );

  const optionalCrushingDecompose = useMemo(
    () =>
      me.board.filter(
        u =>
          !u.isWasteland &&
          !u.parasiteFor &&
          (cardDef(u.defId).kind === 'Prey' || cardDef(u.defId).kind === 'Predator')
      ),
    [me.board]
  );

  const payManaDef = intent?.kind === 'pay_mana' ? cardDef(intent.defId) : undefined;
  const payManaDiscount =
    intent?.kind === 'pay_mana'
      ? intent.decomposeUid
        ? 2
        : intent.altExertUid
          ? 1
          : 0
      : 0;
  const payManaEffectiveCost = payManaDef ? Math.max(0, payManaDef.manaCost - payManaDiscount) : 0;

  const payManaValidation = useMemo(() => {
    if (intent?.kind !== 'pay_mana' || !payManaDef) return null;
    return validateExplicitManaPayment(
      state,
      localPlayer,
      payManaEffectiveCost,
      payManaDef.aspectPips,
      payManaDef.anyOfPip,
      { plantUids: intent.plantUids, bonusAspects: intent.bonusAspects }
    );
  }, [intent, payManaDef, payManaEffectiveCost, state, localPlayer]);

  const payManaOutcompeteCandidates = useMemo(() => {
    if (intent?.kind !== 'pay_mana' || intent.mode !== 'creature') return [];
    return findOutcompeteCandidates(state, localPlayer, intent.defId);
  }, [intent, state, localPlayer]);

  const payManaHasNormalSocket = useMemo(() => {
    if (intent?.kind !== 'pay_mana' || intent.mode !== 'creature') return true;
    return Boolean(findValidHostUids(state, localPlayer, intent.defId));
  }, [intent, state, localPlayer]);

  function openPayManaIntent(handIndex: number, modeKind: 'creature' | 'ambush' | 'force') {
    const defId = me.hand[handIndex];
    if (!defId) return;
    const def = cardDef(defId);
    let altExertUid: string | undefined;
    let decomposeUid: string | undefined;
    let outcompeteUid: string | undefined;

    if (modeKind === 'creature' && def.id === 'diamondback_matriarch') {
      const hasNormal = Boolean(findValidHostUids(state, localPlayer, def.id));
      if (!hasNormal) {
        const cands = findOutcompeteCandidates(state, localPlayer, def.id);
        if (cands.length > 0) outcompeteUid = cands[0].uid;
      }
    }

    let preview = previewSmartManaPayment(state, localPlayer, def.manaCost, def.aspectPips, def.anyOfPip);

    // If Crushing Depth needs a discount to be affordable right now, auto-pick the cheapest eligible discount!
    if (!preview && def.id === 'crushing_depth') {
      if (optionalCrushingPreds.length > 0) {
        const p1 = previewSmartManaPayment(
          state,
          localPlayer,
          Math.max(0, def.manaCost - 1),
          def.aspectPips,
          def.anyOfPip
        );
        if (p1) {
          altExertUid = optionalCrushingPreds[0].uid;
          preview = p1;
        }
      }
      if (!preview && optionalCrushingDecompose.length > 0) {
        const p2 = previewSmartManaPayment(
          state,
          localPlayer,
          Math.max(0, def.manaCost - 2),
          def.aspectPips,
          def.anyOfPip
        );
        if (p2) {
          decomposeUid = optionalCrushingDecompose[0].uid;
          preview = p2;
        }
      }
    }

    sfx.brassClick();
    setErrorMsg(null);
    setIntent({
      kind: 'pay_mana',
      handIndex,
      defId,
      mode: modeKind,
      plantUids: preview ? preview.plantUids : [],
      bonusAspects: preview ? preview.bonusAspects : [],
      altExertUid,
      decomposeUid,
      outcompeteUid,
    });
  }

  function togglePlantInMana(uid: string) {
    if (intent?.kind !== 'pay_mana') return;
    const unit = me.board.find(u => u.uid === uid);
    if (!unit || unit.stressed || unit.exerted || unit.parasiteFor) return;
    if (!unit.isWasteland && cardDef(unit.defId).kind !== 'Plant') return;
    sfx.brassClick();
    setIntent(prev => {
      if (!prev || prev.kind !== 'pay_mana') return prev;
      const exists = prev.plantUids.includes(uid);
      return {
        ...prev,
        plantUids: exists ? prev.plantUids.filter(id => id !== uid) : [...prev.plantUids, uid],
      };
    });
  }

  function toggleBonusInMana(aspect: Aspect | 'C', isSelected: boolean) {
    if (intent?.kind !== 'pay_mana') return;
    sfx.brassClick();
    setIntent(prev => {
      if (!prev || prev.kind !== 'pay_mana') return prev;
      const next = [...prev.bonusAspects];
      if (isSelected) {
        const idx = next.indexOf(aspect);
        if (idx >= 0) next.splice(idx, 1);
      } else {
        const avail = me.bonusMana[aspect] || 0;
        const already = next.filter(a => a === aspect).length;
        if (already < avail) next.push(aspect);
      }
      return { ...prev, bonusAspects: next };
    });
  }

  function updatePayManaCostModifier(nextAltExertUid?: string, nextDecomposeUid?: string) {
    if (intent?.kind !== 'pay_mana') return;
    const def = cardDef(intent.defId);
    const disc = nextDecomposeUid ? 2 : nextAltExertUid ? 1 : 0;
    const preview = previewSmartManaPayment(
      state,
      localPlayer,
      Math.max(0, def.manaCost - disc),
      def.aspectPips,
      def.anyOfPip
    );
    sfx.brassClick();
    setIntent({
      ...intent,
      altExertUid: nextAltExertUid,
      decomposeUid: nextDecomposeUid,
      plantUids: preview ? preview.plantUids : intent.plantUids,
      bonusAspects: preview ? preview.bonusAspects : intent.bonusAspects,
    });
  }

  function confirmPayMana() {
    if (intent?.kind !== 'pay_mana') return;
    if (!payManaValidation?.ok) {
      setErrorMsg(payManaValidation?.reason || 'Select enough Energy to pay for this card.');
      return;
    }
    const manaPayment: ExplicitManaPayment = {
      plantUids: intent.plantUids,
      bonusAspects: intent.bonusAspects,
    };

    if (intent.mode === 'creature') {
      runAction({
        type: 'PLAY_CREATURE',
        player: localPlayer,
        handIndex: intent.handIndex,
        manaPayment,
        outcompeteUid: intent.outcompeteUid,
      });
      return;
    }

    if (intent.mode === 'ambush') {
      sfx.brassClick();
      setErrorMsg(null);
      setIntent({
        kind: 'ambush_from_hand',
        handIndex: intent.handIndex,
        defId: intent.defId,
        manaPayment,
      });
      return;
    }

    if (TARGETED_FORCE_IDS.has(intent.defId)) {
      sfx.brassClick();
      setErrorMsg(null);
      setIntent({
        kind: 'force_target',
        handIndex: intent.handIndex,
        defId: intent.defId,
        altExertUid: intent.altExertUid,
        decomposeUid: intent.decomposeUid,
        manaPayment,
      });
      return;
    }

    runAction({
      type: 'CAST_FORCE',
      player: localPlayer,
      handIndex: intent.handIndex,
      manaPayment,
    });
  }

  // Keyboard shortcuts: Ctrl+F / Cmd+F (and `) toggle Quick Field Note; Escape cancels intent; Enter confirms Mana Payment
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        sfx.brassClick();
        setReportOpen(v => !v);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === '`' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        sfx.brassClick();
        setReportOpen(v => !v);
        return;
      }
      if (reportOpen || activeDuskReport || pinnedInspect) return;
      if (e.key === 'Escape' && (intent || selectedUnitUid)) {
        e.preventDefault();
        setIntent(null);
        setSelectedUnitUid(null);
        setErrorMsg(null);
      } else if (e.key === 'Enter' && intent?.kind === 'pay_mana' && payManaValidation?.ok) {
        e.preventDefault();
        confirmPayMana();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  function handleHandCardClick(handIndex: number) {
    if (!isMyTurn || state.phase !== 'daylight') return;

    // Special Hand-Selection Intents (Wasteland Pitch or Mara Epoch I Cycle)
    if (intent?.kind === 'wasteland_pitch') {
      runAction({ type: 'PLAY_WASTELAND', player: localPlayer, handIndex });
      return;
    }
    if (intent?.kind === 'bio_mara_cycle') {
      runAction({ type: 'BIOLOGIST_ACTION', player: localPlayer, discardHandIndex: handIndex });
      return;
    }

    // Option 2 Speed Shortcut: clicking the already-selected card in pay_mana immediately confirms!
    if (intent?.kind === 'pay_mana' && intent.handIndex === handIndex) {
      if (payManaValidation?.ok) confirmPayMana();
      else setErrorMsg(payManaValidation?.reason || 'Select enough Energy to pay for this card.');
      return;
    }

    const defId = me.hand[handIndex];
    const def = cardDef(defId);
    const check = canPlayCard(state, localPlayer, handIndex);
    if (!check.ok) {
      if (def.keywords.includes('Ambush') && canAmbushFromHand(state, localPlayer, handIndex).ok) {
        openPayManaIntent(handIndex, 'ambush');
        return;
      }
      setErrorMsg(check.reason || 'Cannot play this card right now.');
      return;
    }

    if (def.kind === 'Plant') {
      runAction({ type: 'PLAY_PLANT', player: localPlayer, handIndex });
      return;
    }

    if (def.kind === 'Prey' || def.kind === 'Predator') {
      if (def.manaCost > 0) {
        openPayManaIntent(handIndex, 'creature');
      } else {
        runAction({ type: 'PLAY_CREATURE', player: localPlayer, handIndex });
      }
      return;
    }

    // Forces (Event / Weather / Adaptation)
    if (def.manaCost > 0) {
      openPayManaIntent(handIndex, 'force');
      return;
    }

    if (TARGETED_FORCE_IDS.has(def.id)) {
      sfx.brassClick();
      setErrorMsg(null);
      setIntent({ kind: 'force_target', handIndex, defId });
      return;
    }

    runAction({ type: 'CAST_FORCE', player: localPlayer, handIndex });
  }

  function isValidBoardTarget(unit: BoardOrganism): boolean {
    if (!intent) return false;
    const def = cardDef(unit.defId);
    if (intent.kind === 'bio_aris_burn') {
      return unit.owner === localPlayer && !unit.isWasteland && def.kind === 'Plant' && !unit.stressed;
    }
    if (intent.kind === 'bio_bramble_reclaim') {
      return unit.owner === localPlayer && Boolean(unit.isWasteland);
    }
    if (intent.kind === 'bio_linnea_hardy') {
      return (
        unit.owner === localPlayer &&
        !unit.isWasteland &&
        !unit.parasiteFor &&
        isOrganismActive(state, unit) &&
        (def.kind === 'Prey' || def.kind === 'Predator')
      );
    }
    if (intent.kind === 'ability_target') {
      if (intent.sourceDefId === 'sidewinder') {
        return (
          unit.owner === localPlayer &&
          unit.uid !== intent.sourceUid &&
          !unit.stressed &&
          !unit.parasiteFor &&
          def.kind === 'Predator'
        );
      }
      if (
        intent.sourceDefId === 'venus_flytrap' ||
        intent.sourceDefId === 'secretary_bird' ||
        intent.sourceDefId === 'archerfish'
      ) {
        return (
          unit.owner === oppId &&
          !unit.stressed &&
          !unit.parasiteFor &&
          !unit.faceDown &&
          unit.location.zone === 'niche' &&
          def.kind === 'Prey'
        );
      }
      return unit.owner === oppId && !unit.stressed && !unit.parasiteFor && unit.location.zone !== 'home';
    }
    if (intent.kind === 'force_target') {
      if (intent.defId === 'flash_heat' || intent.defId === 'wildfire_regrowth') {
        return unit.owner === localPlayer && !unit.isWasteland && def.kind === 'Plant' && !unit.stressed;
      }
      if (intent.defId === 'scorching_drought' || intent.defId === 'snap_freeze') {
        return unit.owner === oppId && !unit.isWasteland && def.kind === 'Plant' && !unit.stressed;
      }
      if (intent.defId === 'riptide_shift') {
        // v0.5 Aquatic Succession modal: Recall ANY contesting creature in a Niche OR Bounce a Sheltered friendly Creature to hand!
        if (unit.stressed || unit.parasiteFor || unit.isWasteland) return false;
        if (def.kind !== 'Prey' && def.kind !== 'Predator') return false;
        if (unit.location.zone === 'niche') return true;
        return unit.owner === localPlayer && unit.location.zone === 'home';
      }
      if (intent.defId === 'crushing_depth') {
        return (
          unit.owner === oppId &&
          !unit.isWasteland &&
          !unit.parasiteFor &&
          !unit.stressed &&
          unit.location.zone === 'home'
        );
      }
    }
    if (intent.kind === 'bio_mara_shift' && !intent.selectedUid) {
      return (
        unit.owner === localPlayer &&
        !unit.stressed &&
        !unit.parasiteFor &&
        (unit.location.zone === 'drift' || Boolean(unit.faceDown))
      );
    }
    return false;
  }

  function handleBoardUnitClick(unit: BoardOrganism) {
    if (!intent || !isValidBoardTarget(unit)) return;
    if (
      intent.kind === 'bio_aris_burn' ||
      intent.kind === 'bio_bramble_reclaim' ||
      intent.kind === 'bio_linnea_hardy'
    ) {
      runAction({ type: 'BIOLOGIST_ACTION', player: localPlayer, targetUid: unit.uid });
    } else if (intent.kind === 'ability_target') {
      runAction({ type: 'ACTIVATE_ABILITY', player: localPlayer, sourceUid: intent.sourceUid, targetUid: unit.uid });
    } else if (intent.kind === 'force_target') {
      runAction({
        type: 'CAST_FORCE',
        player: localPlayer,
        handIndex: intent.handIndex,
        targetUid: unit.uid,
        altExertUid: intent.altExertUid,
        decomposeUid: intent.decomposeUid,
        manaPayment: intent.manaPayment,
      });
    } else if (intent.kind === 'bio_mara_shift' && !intent.selectedUid) {
      sfx.brassClick();
      setIntent({ kind: 'bio_mara_shift', selectedUid: unit.uid });
    }
  }

  const contestCreature =
    intent?.kind === 'contest' ? me.board.find(u => u.uid === intent.creatureUid) : undefined;
  const contestDef = contestCreature ? cardDef(contestCreature.defId) : undefined;

  // Single Active Epoch Biologist Button Readiness (all 4 Biologists!)
  const canUseBiologistButton = useMemo(() => {
    if (!isMyTurn || state.phase !== 'daylight' || me.epochAbilityUsedThisGen) return false;
    if (me.biologistId === 'aris' && me.epoch === 1) {
      return me.board.some(u => !u.isWasteland && cardDef(u.defId).kind === 'Plant' && !u.stressed);
    }
    if (me.biologistId === 'mara' && me.epoch === 1) {
      return me.hand.length > 0;
    }
    if (me.biologistId === 'mara' && me.epoch === 2) {
      return me.board.some(
        u => !u.stressed && !u.parasiteFor && (u.location.zone === 'drift' || Boolean(u.faceDown))
      );
    }
    if (me.biologistId === 'bramble' && me.epoch === 1) {
      return me.board.some(u => Boolean(u.isWasteland));
    }
    if (me.biologistId === 'linnea' && me.epoch === 1) {
      return me.board.some(
        u =>
          !u.isWasteland &&
          !u.parasiteFor &&
          isOrganismActive(state, u) &&
          (cardDef(u.defId).kind === 'Prey' || cardDef(u.defId).kind === 'Predator')
      );
    }
    return false;
  }, [isMyTurn, state, me]);

  const canPlayWasteland =
    isMyTurn && state.phase === 'daylight' && me.plantsPlayedThisGen < me.maxPlantsThisGen && me.hand.length > 0;

  const hasPlayableHandCard = useMemo(
    () =>
      isMyTurn &&
      state.phase === 'daylight' &&
      me.hand.some((_, idx) => canPlayCard(state, localPlayer, idx).ok || canAmbushFromHand(state, localPlayer, idx).ok),
    [isMyTurn, state, localPlayer, me.hand]
  );

  const hasReadyContestCreature = useMemo(
    () =>
      isMyTurn &&
      state.phase === 'daylight' &&
      state.activeNiches.length > 0 &&
      myFauna.some(
        u =>
          !u.parasiteFor &&
          isOrganismActive(state, u) &&
          !u.acclimating &&
          u.location.zone === 'home' &&
          ((cardDef(u.defId).forage ?? 0) > 0 || (cardDef(u.defId).threat ?? 0) > 0)
      ),
    [isMyTurn, state, myFauna]
  );

  const shouldSuggestPass =
    isMyTurn && state.phase === 'daylight' && !hasPlayableHandCard && !hasReadyContestCreature && !canPlayWasteland;

  const oppHasExposedPrey = useMemo(
    () =>
      opp.board.some(
        u =>
          !u.stressed &&
          !u.parasiteFor &&
          !u.faceDown &&
          u.location.zone === 'niche' &&
          cardDef(u.defId).kind === 'Prey'
      ),
    [opp.board]
  );

  const latestLog = state.log.length > 0 ? state.log[state.log.length - 1] : null;

  // Flatten floating bonus mana into renderable individual crystals right beside the Flora row
  const floatingCrystals = useMemo(() => {
    const out: Array<{ key: string; aspect: Aspect | 'C'; ordinal: number }> = [];
    for (const aspect of ['V', 'A', 'Q', 'F', 'U', 'C'] as Array<Aspect | 'C'>) {
      const qty = me.bonusMana[aspect] || 0;
      for (let i = 0; i < qty; i++) {
        out.push({ key: `${aspect}-${i}`, aspect, ordinal: i });
      }
    }
    return out;
  }, [me.bonusMana]);

  const hoveredHandKind = hoveredHandDefId ? cardDef(hoveredHandDefId).kind : null;

  function renderMyFaunaCard(u: BoardOrganism) {
    const def = cardDef(u.defId);
    const targetable = isValidBoardTarget(u);
    const isParasite = Boolean(u.parasiteFor);
    const active = isOrganismActive(state, u);
    const canMigrate =
      isMyTurn &&
      state.phase === 'daylight' &&
      !isParasite &&
      canMigrateCreature(state, localPlayer, u).ok;
    const canContest =
      isMyTurn &&
      state.phase === 'daylight' &&
      state.activeNiches.length > 0 &&
      !isParasite &&
      active &&
      !u.acclimating &&
      u.location.zone === 'home' &&
      ((def.forage ?? 0) > 0 || (def.threat ?? 0) > 0);
    const hasAbilityTarget =
      u.defId === 'sidewinder'
        ? me.board.some(x => x.uid !== u.uid && !x.stressed && !x.parasiteFor && cardDef(x.defId).kind === 'Predator')
        : u.defId === 'secretary_bird' || u.defId === 'archerfish'
          ? opp.board.some(
              x =>
                !x.stressed &&
                !x.parasiteFor &&
                !x.faceDown &&
                x.location.zone === 'niche' &&
                cardDef(x.defId).kind === 'Prey'
            )
          : u.defId === 'diamondback_matriarch'
            ? opp.board.some(x => !x.stressed && !x.parasiteFor && x.location.zone !== 'home')
            : true;
    const canUseAbility =
      isMyTurn &&
      state.phase === 'daylight' &&
      !isParasite &&
      active &&
      u.location.zone === 'home' &&
      !u.exerted &&
      !u.acclimating &&
      Boolean(def.canExertAbility) &&
      hasAbilityTarget;

    const actionCount = [canContest, canUseAbility, canMigrate].filter(Boolean).length;
    const isContestSelected = intent?.kind === 'contest' && intent.creatureUid === u.uid;
    const isMenuOpen = !intent && selectedUnitUid === u.uid && actionCount > 1;
    const isActionable = !intent && actionCount > 0;
    const showSecondaryRibbon = (isContestSelected && (canUseAbility || canMigrate)) || isMenuOpen;

    function handleDirectClick() {
      if (targetable) {
        handleBoardUnitClick(u);
        return;
      }
      if (isContestSelected) {
        sfx.brassClick();
        setIntent(null);
        setSelectedUnitUid(null);
        return;
      }
      if (intent && intent.kind === 'contest') {
        // Switching directly from one contesting creature to another ready creature!
        if (canContest) {
          sfx.brassClick();
          setErrorMsg(null);
          setSelectedUnitUid(null);
          setIntent({ kind: 'contest', creatureUid: u.uid });
          return;
        }
      }
      if (intent || actionCount === 0) return;

      // Always immediately enter Contest mode on 1 click if the creature can Contest
      // (while simultaneously floating any secondary Ability / Migrate button right above it!)
      if (canContest) {
        sfx.brassClick();
        setErrorMsg(null);
        setSelectedUnitUid(null);
        setIntent({ kind: 'contest', creatureUid: u.uid });
        return;
      }

      if (actionCount === 1) {
        if (canUseAbility) {
          sfx.brassClick();
          setSelectedUnitUid(null);
          setIntent({ kind: 'ability_target', sourceUid: u.uid, sourceDefId: u.defId });
        } else if (canMigrate) {
          runAction({ type: 'MIGRATE_CREATURE', player: localPlayer, creatureUid: u.uid });
        }
        return;
      }

      sfx.brassClick();
      setSelectedUnitUid(prev => (prev === u.uid ? null : u.uid));
    }

    return (
      <CardFrame
        key={u.uid}
        defId={u.defId}
        boardUnit={u}
        gameState={state}
        variant="fauna"
        actionable={isActionable}
        targetable={targetable}
        highlightSocket={candidateHostUids.has(u.uid)}
        animClass={animMap[u.uid]}
        selected={isContestSelected || isMenuOpen}
        onClick={
          targetable || isActionable || isContestSelected || (intent?.kind === 'contest' && canContest)
            ? handleDirectClick
            : undefined
        }
        onInspect={() => setPinnedInspect({ defId: u.defId, boardUnit: u })}
        onHoverUnit={setHoverPreview}
        actionSlot={
          showSecondaryRibbon ? (
            <div className="fauna-action-arc" onClick={e => e.stopPropagation()}>
              {!isContestSelected && canContest && (
                <button
                  type="button"
                  className="fauna-cta-btn cta-contest"
                  onClick={() => {
                    sfx.brassClick();
                    setErrorMsg(null);
                    setSelectedUnitUid(null);
                    setIntent({ kind: 'contest', creatureUid: u.uid });
                  }}
                >
                  ⚔ Contest
                </button>
              )}
              {canUseAbility && (
                <button
                  type="button"
                  className="fauna-cta-btn cta-exert"
                  onClick={() => {
                    sfx.brassClick();
                    setSelectedUnitUid(null);
                    setIntent({ kind: 'ability_target', sourceUid: u.uid, sourceDefId: u.defId });
                  }}
                >
                  ✦ {def.exertAbilityLabel || 'Ability'}
                </button>
              )}
              {canMigrate && (
                <button
                  type="button"
                  className="fauna-cta-btn cta-migrate"
                  title="Nomadic: move to another open Healthy Food Socket"
                  onClick={() => runAction({ type: 'MIGRATE_CREATURE', player: localPlayer, creatureUid: u.uid })}
                >
                  ⇄ Migrate
                </button>
              )}
            </div>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className={`tabletop-viewport ${weatherClass}`}>
      <div className="tabletop-frame">
        {/* Ambient living weather atmosphere particles / vignette */}
        <div className="weather-atmosphere" aria-hidden="true" />
        <span className="brass-corner bc-tl" aria-hidden="true" />
        <span className="brass-corner bc-tr" aria-hidden="true" />
        <span className="brass-corner bc-bl" aria-hidden="true" />
        <span className="brass-corner bc-br" aria-hidden="true" />

        {/* Sleek Top-Bezel Carved Utility Bar (flush inside top wood frame — zero board overlap) */}
        <div className="corner-dock">
          <button
            type="button"
            id="btn-exit-menu"
            className="dock-btn"
            onClick={() => {
              sfx.brassClick();
              onExitToMenu();
            }}
          >
            ☰ Menu
          </button>
          <button
            type="button"
            id="btn-open-compendium"
            className="dock-btn"
            title="Open Field Compendium"
            onClick={() => {
              sfx.brassClick();
              onOpenCompendium();
            }}
          >
            📖 Guide
          </button>
          <button
            type="button"
            id="btn-open-report"
            className="dock-btn dock-btn-report"
            title={`Jot a quick playtest note with full game file (${noteMacroLabel} or \`)`}
            onClick={() => {
              sfx.brassClick();
              setReportOpen(v => !v);
            }}
          >
            <span>⚑ Note</span>
            <kbd className="dock-kbd">{noteMacroLabel}</kbd>
          </button>
          <button
            type="button"
            id="btn-toggle-sfx"
            className="dock-btn dock-btn-icon"
            onClick={() => setMuted(sfx.toggleMute())}
            title={muted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          {mode === 'solo' && onSwitchSoloBiologist && (
            <button
              type="button"
              id="btn-swap-deck"
              className="dock-btn"
              title="Switch Solo Biologist"
              onClick={() => {
                sfx.brassClick();
                const idx = BIO_CYCLE_ORDER.indexOf(me.biologistId);
                const nextBio = BIO_CYCLE_ORDER[(idx + 1) % BIO_CYCLE_ORDER.length];
                onSwitchSoloBiologist(nextBio);
              }}
            >
              ⇄ Bio
            </button>
          )}
          <button
            type="button"
            id="btn-new-match"
            className="dock-btn dock-btn-icon"
            title="Reset Match"
            onClick={() => {
              sfx.brassClick();
              onNewMatch();
            }}
          >
            ↻
          </button>
          {state.lastDuskReport && (
            <button
              type="button"
              id="btn-replay-dusk"
              className="dock-btn dock-btn-gold"
              onClick={() => {
                sfx.brassClick();
                setActiveDuskReport(state.lastDuskReport!);
              }}
            >
              ☾ G{state.lastDuskReport.generation} Dusk
            </button>
          )}
          {roomCode && (
            <span className="dock-room-pill" id="room-code-badge">
              ROOM {roomCode}
            </span>
          )}
        </div>

        {/* ===== 3-COLUMN LOCKED GAME TABLE GRID ===== */}
        <div className="tabletop-grid">
          {/* LEFT RAIL: SCULPTED BIOLOGIST CRESTS & RADIAL BIOMASS RINGS */}
          <aside className="table-rail rail-left">
            <BiologistMedallion
              playerName={opp.name}
              isLocal={false}
              biologistId={opp.biologistId}
              epoch={opp.epoch}
              biomass={oppBiomass}
              biomassGoal={state.biomassGoal}
              isActiveTurn={state.activePlayer === oppId && state.phase === 'daylight'}
              isThinking={mode === 'solo' && state.activePlayer === oppId && state.phase === 'daylight' && !activeDuskReport}
              hasInitiative={state.initiative === oppId}
              passed={opp.passed}
              manaTotal={oppMana.total}
              manaBreakdown={formatManaBreakdown(oppMana)}
              handCount={opp.hand.length}
              adaptations={(state.activeAdaptations ?? []).filter(a => a.owner === oppId)}
              onHoverAdaptation={defId => setHoverPreview(defId ? { defId } : null)}
            />

            <div className="rail-mid-badges">
              {state.activeWeather.map((w, idx) => (
                <div key={`${w.defId}-${idx}`} className="weather-emblem" title={`Active Weather: ${w.name}`}>
                  <span className="weather-icon">
                    {w.defId === 'polar_blizzard' ? '❄' : w.defId === 'monsoon_flood' ? '🌧' : '☀'}
                  </span>
                  <span>{w.name}</span>
                </div>
              ))}
              {me.duskPeekNote && (
                <div className="scout-emblem" title={me.duskPeekNote}>
                  <span className="scout-eyebrow">SCOUTED</span>
                  <span className="scout-text">{me.duskPeekNote.replace('Scouted: ', '')}</span>
                </div>
              )}
            </div>

            <BiologistMedallion
              playerName={me.name}
              isLocal={true}
              biologistId={me.biologistId}
              epoch={me.epoch}
              biomass={myBiomass}
              biomassGoal={state.biomassGoal}
              isActiveTurn={isMyTurn && state.phase === 'daylight'}
              hasInitiative={state.initiative === localPlayer}
              passed={me.passed}
              manaTotal={myMana.total}
              manaBreakdown={formatManaBreakdown(myMana)}
              adaptations={(state.activeAdaptations ?? []).filter(a => a.owner === localPlayer)}
              onHoverAdaptation={defId => setHoverPreview(defId ? { defId } : null)}
              canUseActiveAbility={canUseBiologistButton}
              onUseActiveAbility={() => {
                sfx.brassClick();
                if (me.biologistId === 'aris' && me.epoch === 1) setIntent({ kind: 'bio_aris_burn' });
                else if (me.biologistId === 'mara' && me.epoch === 1) setIntent({ kind: 'bio_mara_cycle' });
                else if (me.biologistId === 'mara' && me.epoch === 2) setIntent({ kind: 'bio_mara_shift' });
                else if (me.biologistId === 'bramble' && me.epoch === 1) setIntent({ kind: 'bio_bramble_reclaim' });
                else if (me.biologistId === 'linnea' && me.epoch === 1) setIntent({ kind: 'bio_linnea_hardy' });
              }}
            />
          </aside>

          {/* CENTER LIVING ECOSYSTEM PLAYMAT: OPEN PAINTED TERRAIN + ORGANIC TETHERS + RIVER NICHES */}
          <main
            className="playmat-center"
            ref={playmatRef}
            onClick={() => {
              if (selectedUnitUid) setSelectedUnitUid(null);
            }}
          >
            {/* LIVE SVG ORGANIC FOOD-CHAIN TETHERS OVERLAY */}
            <FoodChainTethers
              containerRef={playmatRef}
              state={state}
              focusedUid={hoverPreview?.boardUnit?.uid ?? selectedUnitUid ?? (intent?.kind === 'contest' ? intent.creatureUid : undefined)}
            />

            {/* ROW 1: RIVAL FLORA SOIL BED (OPEN TERRAIN — NO BOX) */}
            <div className="trophic-zone zone-flora zone-opp-flora">
              <div className="flora-row">
                {oppPlants.map(u => {
                  const targetable = isValidBoardTarget(u);
                  return (
                    <CardFrame
                      key={u.uid}
                      defId={u.defId}
                      boardUnit={u}
                      gameState={state}
                      variant="flora"
                      targetable={targetable}
                      highlightSocket={candidateHostUids.has(u.uid)}
                      animClass={animMap[u.uid]}
                      onClick={targetable ? () => handleBoardUnitClick(u) : undefined}
                      onInspect={() => !u.isWasteland && setPinnedInspect({ defId: u.defId, boardUnit: u })}
                      onHoverUnit={u.isWasteland ? undefined : setHoverPreview}
                    />
                  );
                })}
              </div>
            </div>

            {/* ROW 2: RIVAL PREY MEADOW */}
            <div className="trophic-zone zone-fauna zone-prey zone-opp-prey">
              <div className="fauna-row">
                {oppPrey.map(u => {
                  const targetable = isValidBoardTarget(u);
                  return (
                    <CardFrame
                      key={u.uid}
                      defId={u.defId}
                      boardUnit={u}
                      gameState={state}
                      variant="fauna"
                      targetable={targetable}
                      highlightSocket={candidateHostUids.has(u.uid)}
                      animClass={animMap[u.uid]}
                      onClick={targetable ? () => handleBoardUnitClick(u) : undefined}
                      onInspect={() => setPinnedInspect({ defId: u.defId, boardUnit: u })}
                      onHoverUnit={setHoverPreview}
                    />
                  );
                })}
              </div>
            </div>

            {/* ROW 3: RIVAL PREDATOR RIDGE */}
            <div className="trophic-zone zone-fauna zone-predator zone-opp-predator">
              <div className="fauna-row">
                {oppPredators.map(u => {
                  const targetable = isValidBoardTarget(u);
                  return (
                    <CardFrame
                      key={u.uid}
                      defId={u.defId}
                      boardUnit={u}
                      gameState={state}
                      variant="fauna"
                      targetable={targetable}
                      animClass={animMap[u.uid]}
                      onClick={targetable ? () => handleBoardUnitClick(u) : undefined}
                      onInspect={() => setPinnedInspect({ defId: u.defId, boardUnit: u })}
                      onHoverUnit={setHoverPreview}
                    />
                  );
                })}
              </div>
            </div>

            {/* ROW 4: HORIZON — CENTRAL CONTESTED NICHES BATTLEFIELD */}
            <section className="horizon-band">
              {errorMsg && (
                <div className="horizon-toast toast-error" role="alert">
                  <span>{errorMsg}</span>
                  <button type="button" className="toast-btn" onClick={() => setErrorMsg(null)}>
                    ✕
                  </button>
                </div>
              )}

              {intent && intent.kind !== 'pay_mana' && (
                <div className="horizon-toast toast-intent">
                  <span className="toast-msg">
                    {intent.kind === 'contest' && contestDef && (
                      <>
                        Send <strong>{contestDef.name}</strong> into a glowing Niche slot
                      </>
                    )}
                    {intent.kind === 'ambush_from_hand' && (
                      <>
                        <strong>Ambush ({cardDef(intent.defId).name})</strong> — click a glowing Niche slot to play face-down from hand!
                      </>
                    )}
                    {intent.kind === 'wasteland_pitch' && (
                      <>Click any card in your hand to play it face-down as a <strong>Wasteland (+1 Colorless Energy)</strong></>
                    )}
                    {intent.kind === 'bio_mara_cycle' && (
                      <><strong>Abyssal Recon:</strong> Click any card in your hand to cycle (discard 1, draw 1)</>
                    )}
                    {intent.kind === 'force_target' && (
                      <>
                        {intent.defId === 'scorching_drought' ? (
                          <><strong>Scorching Drought</strong> — click a rival Plant to Parch (Stresses immediately if Exerted)!</>
                        ) : intent.defId === 'snap_freeze' ? (
                          <><strong>Snap Freeze</strong> — click a rival Plant to Parch OR an empty Named Slot to freeze!</>
                        ) : intent.defId === 'riptide_shift' ? (
                          <><strong>Riptide Shift</strong> — click a contesting Creature to Recall Home OR your Sheltered Creature to Bounce to Hand!</>
                        ) : intent.defId === 'glacier_seal' ? (
                          <><strong>Glacier Seal</strong> — click an active Niche to seal it for this Generation!</>
                        ) : (
                          <>Casting <strong>{cardDef(intent.defId).name}</strong> — click a pulsing target</>
                        )}
                      </>
                    )}
                    {intent.kind === 'ability_target' && (
                      intent.sourceDefId === 'venus_flytrap'
                        ? <>Snap-Trap (-2F; Stress if ≤1F) — click an Exposed rival Prey in a Niche</>
                        : intent.sourceDefId === 'sidewinder'
                          ? <>Sidewinder Rally (+1 Threat this Dusk) — click an allied Predator</>
                          : intent.sourceDefId === 'secretary_bird'
                            ? <>Secretary Bird Stomp (-1 Forage this Dusk) — click an Exposed rival Prey</>
                            : intent.sourceDefId === 'archerfish'
                              ? <>Archerfish Water Jet (-1 Forage this Dusk) — click an Exposed rival Prey</>
                              : <>Venom Strike (+1 Bio) — click an opponent&apos;s Exposed creature</>
                    )}
                    {intent.kind === 'bio_aris_burn' && <>Burn-Botany — click one of your Healthy Plants (+1A Energy)</>}
                    {intent.kind === 'bio_bramble_reclaim' && <>Reclaim Soil — click one of your face-down Wastelands to sprout a Verdant Plant!</>}
                    {intent.kind === 'bio_linnea_hardy' && <>Frost-Hardy Stock — click one of your Healthy Creatures to grant Hardy this Gen!</>}
                    {intent.kind === 'bio_mara_shift' &&
                      (!intent.selectedUid
                        ? 'Click one of your Drifting or Ambushing creatures to shift'
                        : 'Choose destination:')}
                  </span>

                  <div className="toast-actions">
                    {intent.kind === 'contest' && contestDef?.keywords.includes('Drift') && !isPolarBlizzardActive(state) && (
                      <button
                        type="button"
                        className="toast-btn btn-accent"
                        onClick={() =>
                          runAction({
                            type: 'CONTEST_NICHE',
                            player: localPlayer,
                            creatureUid: intent.creatureUid,
                            nicheId: state.activeNiches[0],
                            slotId: 'drift',
                            useDrift: true,
                          })
                        }
                      >
                        Send to Currents (Drift)
                      </button>
                    )}
                    {intent.kind === 'bio_mara_shift' && intent.selectedUid && (
                      <>
                        <button
                          type="button"
                          className="toast-btn btn-accent"
                          onClick={() =>
                            runAction({ type: 'BIOLOGIST_ACTION', player: localPlayer, targetUid: intent.selectedUid })
                          }
                        >
                          Recall Home
                        </button>
                        <button
                          type="button"
                          className="toast-btn"
                          onClick={() =>
                            runAction({
                              type: 'BIOLOGIST_ACTION',
                              player: localPlayer,
                              targetUid: intent.selectedUid,
                              moveToNicheId: 'drift',
                            })
                          }
                        >
                          Move to Currents
                        </button>
                      </>
                    )}
                    <button type="button" className="toast-btn" onClick={() => setIntent(null)}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Floating Currents (Drift) Strip */}
              {allDrifters.length > 0 && (
                <div className="currents-floating-strip">
                  <span className="currents-label">CURRENTS · DRIFT</span>
                  <div className="currents-chips">
                    {allDrifters.map(u => {
                      const d = cardDef(u.defId);
                      return (
                        <span
                          key={u.uid}
                          className={`drifter-chip ${u.owner === localPlayer ? 'mine' : 'theirs'}`}
                          onMouseEnter={() => setHoverPreview({ defId: u.defId, boardUnit: u })}
                          onMouseLeave={() => setHoverPreview(null)}
                        >
                          <img src={`/art/cards/${u.defId}.webp`} alt={d.name} className="slot-mini-art" />
                          <span>
                            {d.name} ({d.kind === 'Prey' ? `F${d.forage}` : `T${d.threat}`})
                          </span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              {state.activeNiches.length === 0 ? (
                <div className="horizon-setup-banner">
                  <div className="setup-compass-line" />
                  <div className="setup-banner-center">
                    <span className="setup-eyebrow">GENERATION 1 · EPOCH I FOUNDATION</span>
                    <strong className="font-display setup-title">
                      Anchor Your Food Chain — Contested Biomass Niches Open Next Generation
                    </strong>
                  </div>
                  <div className="setup-compass-line" />
                </div>
              ) : (
                <div className={`horizon-niches-pair ${state.activeNiches.length >= 3 ? 'has-3-niches' : ''}`}>
                  {state.activeNiches.map(nid => {
                    const niche = NICHES[nid];
                    const ev = evaluateNiche(state, nid, false);
                    const nicheSealed = isNicheLocked(state, nid);
                    const canTargetGlacierSeal =
                      intent?.kind === 'force_target' && intent.defId === 'glacier_seal' && !nicheSealed;
                    const myScore = ev[localPlayer].effectiveForage;
                    const oppScore = ev[oppId].effectiveForage;
                    const myProjBio = ev[localPlayer].poolHarvest + ev[localPlayer].gorgeBio + ev[localPlayer].scavengeBio;
                    const oppProjBio = ev[oppId].poolHarvest + ev[oppId].gorgeBio + ev[oppId].scavengeBio;
                    const totalScore = Math.max(1, myScore + oppScore);
                    const myPct = myScore === 0 && oppScore === 0 ? 50 : Math.round((myScore / totalScore) * 100);
                    const leaderText =
                      ev.winner === localPlayer
                        ? `YOU +${myProjBio}B${oppProjBio > 0 ? ` · R+${oppProjBio}` : ''}`
                        : ev.winner === oppId
                          ? `RIVAL +${oppProjBio}B${myProjBio > 0 ? ` · Y+${myProjBio}` : ''}`
                          : myScore > 0
                            ? `TIED · +${myProjBio}B / +${oppProjBio}B`
                            : 'CONTESTED';
                    const leaderCls =
                      ev.winner === localPlayer ? 'lead-me' : ev.winner === oppId ? 'lead-opp' : 'lead-tie';

                    return (
                      <div
                        key={nid}
                        className={`niche-plaque ${niche.isConstructed ? 'is-constructed' : ''} ${nicheSealed ? 'is-sealed' : ''} ${canTargetGlacierSeal ? 'can-seal-target' : ''}`}
                        onClick={
                          canTargetGlacierSeal && intent?.kind === 'force_target'
                            ? () =>
                                runAction({
                                  type: 'CAST_FORCE',
                                  player: localPlayer,
                                  handIndex: intent.handIndex,
                                  targetNicheId: nid,
                                  manaPayment: intent.manaPayment,
                                })
                            : undefined
                        }
                      >
                        <img
                          src={`/art/niches/${nid}.webp`}
                          alt={niche.name}
                          className="niche-plaque-bg"
                          loading="lazy"
                        />
                        <div className="niche-plaque-scrim" />

                        <div className="niche-plaque-top">
                          <div className="niche-plaque-titles">
                            <strong className="font-display niche-plaque-name">
                              {niche.name}
                              {niche.isConstructed && <span className="niche-constructed-tag">BEAVER DAM</span>}
                            </strong>
                            <span className="niche-plaque-bounty" title={niche.bountyLabel}>
                              ★ {niche.bountyLabel}
                            </span>
                          </div>
                          {nicheSealed ? (
                            <span className="niche-lead-pill lead-sealed">❄ SEALED</span>
                          ) : canTargetGlacierSeal ? (
                            <span className="niche-lead-pill lead-seal-cta">❄ CLICK TO SEAL</span>
                          ) : (
                            <span className={`niche-lead-pill ${leaderCls}`}>{leaderText}</span>
                          )}
                        </div>

                        <div className="niche-slot-rail">
                          {niche.slots.map(slot => {
                            const occupants = getSlotOccupants(state, nid, slot.id);
                            const slotFrozen = isSlotLocked(state, nid, slot.id);
                            const canPlaceContest =
                              Boolean(contestCreature) &&
                              canCommitToSlot(state, localPlayer, contestCreature!, niche, slot).ok;
                            const canPlaceAmbush =
                              intent?.kind === 'ambush_from_hand' &&
                              canAmbushIntoSlot(state, intent.defId, niche, slot, localPlayer).ok;
                            const canFreezeSlot =
                              intent?.kind === 'force_target' &&
                              intent.defId === 'snap_freeze' &&
                              !nicheSealed &&
                              !slotFrozen &&
                              slot.max === 1 &&
                              occupants.length === 0;
                            const canPlace = canPlaceContest || canPlaceAmbush || canFreezeSlot;
                            const isLocked = slotFrozen || nicheSealed || (slot.max === 1 && occupants.length >= 1);
                            const isRecentClaim = pulsingSlotKey === `${nid}:${slot.id}`;

                            const slotBonus = [
                              slot.bonusForage ? `+${slot.bonusForage}F` : '',
                              slot.aspectBonusForage
                                ? `+${slot.aspectBonusForage.bonus}F ${slot.aspectBonusForage.aspects.join('/')}`
                                : '',
                              slot.bonusThreat ? `+${slot.bonusThreat}T` : '',
                              slot.protected ? 'Safe' : '',
                              slot.hazardLosersStress ? 'Hazard' : '',
                              slot.immuneToScare ? 'Bold' : '',
                            ]
                              .filter(Boolean)
                              .join(' ');

                            return (
                              <button
                                key={slot.id}
                                type="button"
                                disabled={!canPlace}
                                className={`niche-slot-pill ${canPlace ? 'can-place' : ''} ${canPlaceAmbush ? 'can-ambush' : ''} ${canFreezeSlot ? 'can-freeze' : ''} ${isLocked ? 'is-locked' : ''} ${slotFrozen ? 'is-frozen-slot' : ''} ${isRecentClaim ? 'is-recent-claim' : ''}`}
                                title={`${slot.label} (${slot.role}${slotBonus ? ` · ${slotBonus}` : ''})`}
                                onClick={e => {
                                  if (canFreezeSlot && intent?.kind === 'force_target') {
                                    e.stopPropagation();
                                    runAction({
                                      type: 'CAST_FORCE',
                                      player: localPlayer,
                                      handIndex: intent.handIndex,
                                      targetNicheId: nid,
                                      targetSlotId: slot.id,
                                      manaPayment: intent.manaPayment,
                                    });
                                    return;
                                  }
                                  if (canPlaceAmbush && intent?.kind === 'ambush_from_hand') {
                                    e.stopPropagation();
                                    runAction({
                                      type: 'AMBUSH_FROM_HAND',
                                      player: localPlayer,
                                      handIndex: intent.handIndex,
                                      nicheId: nid,
                                      slotId: slot.id,
                                      manaPayment: intent.manaPayment,
                                    });
                                    return;
                                  }
                                  if (!canPlaceContest || !contestCreature) return;
                                  e.stopPropagation();
                                  runAction({
                                    type: 'CONTEST_NICHE',
                                    player: localPlayer,
                                    creatureUid: contestCreature.uid,
                                    nicheId: nid,
                                    slotId: slot.id,
                                  });
                                }}
                              >
                                <div className="slot-pill-head">
                                  <span className="slot-pill-label">{slot.label}</span>
                                  {slotBonus && <span className="slot-pill-bonus">{slotBonus}</span>}
                                </div>

                                <div className="slot-pill-occ">
                                  {slotFrozen ? (
                                    <span className="slot-pill-frozen">❄ FROZEN</span>
                                  ) : occupants.length === 0 ? (
                                    <span className="slot-pill-empty">
                                      {canFreezeSlot
                                        ? '❄ Freeze Slot'
                                        : canPlaceAmbush
                                          ? '☾ Ambush Here'
                                          : canPlace
                                            ? '⊕ Place Here'
                                            : slot.role}
                                    </span>
                                  ) : (
                                    occupants.map(u => {
                                      const hide = Boolean(u.faceDown) && u.owner !== localPlayer;
                                      const d = cardDef(u.defId);
                                      const bd = !hide && d.kind === 'Prey' ? ev[u.owner].preyBreakdowns?.[u.uid] : undefined;
                                      const preyLabel = bd
                                        ? bd.overwhelmed
                                          ? `⚠0F`
                                          : bd.scareApplied > 0
                                            ? `${bd.rawForage}→${bd.effectiveForage}F`
                                            : `F${bd.rawForage}`
                                        : `F${(d.forage ?? 0) + u.tempForage}`;
                                      const tokenTitle = hide
                                        ? 'Hidden Ambush'
                                        : bd && bd.scareApplied > 0
                                          ? `${d.name}: ${bd.rawForage}F − ${bd.scareApplied} AoE Scare = ${bd.effectiveForage}F${bd.overwhelmed ? ' (OVERWHELMED — will be Hunted!)' : ''}`
                                          : d.name;
                                      return (
                                        <span
                                          key={u.uid}
                                          title={tokenTitle}
                                          className={`occ-token ${u.owner === localPlayer ? 'mine' : 'theirs'} ${u.faceDown ? 'lurk' : ''} ${bd?.overwhelmed ? 'is-hunted-preview' : ''} ${animMap[u.uid] === 'anim-contest' || animMap[u.uid] === 'anim-enter' ? 'anim-token-pop' : ''}`}
                                          onMouseEnter={e => {
                                            e.stopPropagation();
                                            if (!hide) setHoverPreview({ defId: u.defId, boardUnit: u });
                                          }}
                                          onMouseLeave={() => setHoverPreview(null)}
                                        >
                                          <img
                                            src={hide ? '/art/ui/lurk_card_back.webp' : `/art/cards/${u.defId}.webp`}
                                            alt={hide ? 'Hidden Ambush' : d.name}
                                            className="slot-mini-art"
                                          />
                                          <span>
                                            {hide
                                              ? 'Ambush'
                                              : d.kind === 'Prey'
                                                ? preyLabel
                                                : `T${(d.threat ?? 0) + u.tempThreat}`}
                                          </span>
                                        </span>
                                      );
                                    })
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        <div className="niche-tug-bar">
                          <span
                            className="tug-side tug-me"
                            title={`Projected Harvest: ${ev[localPlayer].poolHarvest}/${niche.biomassPool} Pool (Sweep ${ev[localPlayer].marginSweepBio} + Graze ${ev[localPlayer].sharedGrazingBio})${ev[localPlayer].gorgeBio > 0 ? ` + ${ev[localPlayer].gorgeBio} Gorge` : ''}${ev[localPlayer].scavengeBio > 0 ? ` + ${ev[localPlayer].scavengeBio} Scavenge` : ''}`}
                          >
                            You <strong>{myScore}F</strong>
                            {myProjBio > 0 && <span className="tug-proj-bio"> +{myProjBio}B</span>}
                            {ev[localPlayer].threat > 0 ? ` · ${ev[localPlayer].threat}T` : ''}
                            {ev[oppId].unshieldedThreat > 0 ? ` (⚡-${ev[oppId].unshieldedThreat})` : ''}
                            {ev[localPlayer].overwhelmed ? ' ⚠' : ''}
                          </span>
                          <div className="tug-track">
                            <div className="tug-fill-me" style={{ width: `${myPct}%` }} />
                          </div>
                          <span
                            className="tug-side tug-opp"
                            title={`Rival Projected Harvest: ${ev[oppId].poolHarvest}/${niche.biomassPool} Pool (Sweep ${ev[oppId].marginSweepBio} + Graze ${ev[oppId].sharedGrazingBio})${ev[oppId].gorgeBio > 0 ? ` + ${ev[oppId].gorgeBio} Gorge` : ''}${ev[oppId].scavengeBio > 0 ? ` + ${ev[oppId].scavengeBio} Scavenge` : ''}`}
                          >
                            {ev[oppId].overwhelmed ? '⚠ ' : ''}
                            {ev[localPlayer].unshieldedThreat > 0 ? `(⚡-${ev[localPlayer].unshieldedThreat}) ` : ''}
                            {ev[oppId].threat > 0 ? `${ev[oppId].threat}T · ` : ''}
                            {oppProjBio > 0 && <span className="tug-proj-bio opp">+{oppProjBio}B </span>}
                            <strong>{oppScore}F</strong> Rival
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* ROW 5: YOUR PREDATOR RIDGE */}
            <div className={`trophic-zone zone-fauna zone-predator zone-my-predator ${hoveredHandKind === 'Predator' ? 'is-drop-hint' : ''}`}>
              <div className="fauna-row">
                {myPredators.map(renderMyFaunaCard)}
              </div>
            </div>

            {/* ROW 6: YOUR PREY MEADOW */}
            <div className={`trophic-zone zone-fauna zone-prey zone-my-prey ${hoveredHandKind === 'Prey' ? 'is-drop-hint' : ''}`}>
              <div className="fauna-row">
                {myPrey.map(renderMyFaunaCard)}
              </div>
            </div>

            {/* ROW 7: YOUR FLORA SOIL BED (+ Option 2 Pay Mana Ribbon, Floating Mana Crystals, Carved Wasteland Tile) */}
            <div className={`trophic-zone zone-flora zone-my-flora ${intent?.kind === 'pay_mana' ? 'is-mana-selecting' : ''} ${hoveredHandKind === 'Plant' ? 'is-drop-hint' : ''}`}>
              {intent?.kind === 'pay_mana' && payManaDef && payManaValidation && (
                <div className="flora-pay-mana-bar" role="region" aria-label="Energy Payment Controls">
                  <span className="toast-msg">
                    <strong>
                      {intent.mode === 'ambush' ? `☾ Ambush ${payManaDef.name}` : payManaDef.name}
                    </strong>
                    {' · '}
                    <span className={`mana-pay-counter ${payManaValidation.ok ? 'is-ok' : 'is-short'}`}>
                      ⚡ {payManaValidation.totalPaid}/{payManaEffectiveCost}E
                    </span>
                    {payManaValidation.leftoverChange > 0 && (
                      <span className="mana-pay-chip chip-change">
                        ✨ +{payManaValidation.leftoverChange}E Floats
                      </span>
                    )}
                    {payManaValidation.triggersParched && (
                      <span className="mana-pay-chip chip-warn">⚠ Parched Stress!</span>
                    )}
                    {payManaValidation.triggersCuckoo && (
                      <span className="mana-pay-chip chip-warn">🦠 Cuckoo Tax!</span>
                    )}
                    {!payManaValidation.ok &&
                      payManaValidation.totalPaid >= payManaEffectiveCost &&
                      payManaValidation.reason && (
                        <span className="mana-pay-chip chip-err">{payManaValidation.reason}</span>
                      )}
                    <span className="mana-pay-hint">
                      Click Flora{floatingCrystals.length > 0 ? '/Crystals' : ''} to swap
                    </span>
                  </span>

                  <div className="toast-actions">
                    {intent.defId === 'crushing_depth' && optionalCrushingPreds.length > 0 && (
                      <button
                        type="button"
                        className={`toast-btn ${intent.altExertUid ? 'btn-accent' : ''}`}
                        onClick={() =>
                          updatePayManaCostModifier(
                            intent.altExertUid ? undefined : optionalCrushingPreds[0].uid,
                            undefined
                          )
                        }
                        title={`Exert ${cardDef(optionalCrushingPreds[0].defId).name} to reduce Energy cost by 1`}
                      >
                        {intent.altExertUid ? '✓ Exert U Pred (-1E)' : 'Exert U Pred (-1E)'}
                      </button>
                    )}
                    {intent.defId === 'crushing_depth' && optionalCrushingDecompose.length > 0 && (
                      <button
                        type="button"
                        className={`toast-btn ${intent.decomposeUid ? 'btn-accent' : ''}`}
                        onClick={() => {
                          if (!intent.decomposeUid) {
                            updatePayManaCostModifier(undefined, optionalCrushingDecompose[0].uid);
                          } else {
                            const curIdx = optionalCrushingDecompose.findIndex(u => u.uid === intent.decomposeUid);
                            const next = optionalCrushingDecompose[curIdx + 1];
                            updatePayManaCostModifier(undefined, next ? next.uid : undefined);
                          }
                        }}
                        title="Aristocrats: Decompose a friendly Creature to free its socket and reduce Energy cost by 2"
                      >
                        {intent.decomposeUid
                          ? `✓ Decompose ${cardDef(me.board.find(u => u.uid === intent.decomposeUid)?.defId ?? optionalCrushingDecompose[0].defId).name} (-2E)`
                          : `Decompose ${cardDef(optionalCrushingDecompose[0].defId).name} (-2E)`}
                      </button>
                    )}
                    {intent.mode === 'creature' && payManaOutcompeteCandidates.length > 0 && (
                      <button
                        type="button"
                        className={`toast-btn ${intent.outcompeteUid ? 'btn-accent' : ''}`}
                        onClick={() => {
                          sfx.brassClick();
                          if (!intent.outcompeteUid) {
                            setIntent({ ...intent, outcompeteUid: payManaOutcompeteCandidates[0].uid });
                          } else {
                            const curIdx = payManaOutcompeteCandidates.findIndex(u => u.uid === intent.outcompeteUid);
                            const next = payManaOutcompeteCandidates[curIdx + 1];
                            if (next) setIntent({ ...intent, outcompeteUid: next.uid });
                            else if (payManaHasNormalSocket) setIntent({ ...intent, outcompeteUid: undefined });
                            else setIntent({ ...intent, outcompeteUid: payManaOutcompeteCandidates[0].uid });
                          }
                        }}
                        title="Outcompete: Decompose an earlier Predator to claim its Arid Prey socket & gain +1 Threat this Dusk"
                      >
                        {intent.outcompeteUid
                          ? `✓ Outcompete ${cardDef(me.board.find(u => u.uid === intent.outcompeteUid)?.defId ?? payManaOutcompeteCandidates[0].defId).name} (+1T)`
                          : `Outcompete ${cardDef(payManaOutcompeteCandidates[0].defId).name} (+1T)`}
                      </button>
                    )}
                    <button
                      type="button"
                      id="btn-confirm-mana"
                      className="toast-btn btn-accent"
                      disabled={!payManaValidation.ok}
                      onClick={confirmPayMana}
                    >
                      {intent.mode === 'ambush'
                        ? 'Next: Pick Slot →'
                        : intent.mode === 'force' && TARGETED_FORCE_IDS.has(intent.defId)
                          ? 'Next: Pick Target →'
                          : intent.mode === 'creature'
                            ? '✓ Play Creature'
                            : '✓ Cast Force'}
                    </button>
                    <button type="button" className="toast-btn" onClick={() => setIntent(null)}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
              <div className="flora-row">
                {/* Instant-read Ready Energy Gauge right beside your Flora */}
                <div
                  className={`flora-ready-mana-gauge ${myMana.total > 0 ? 'has-mana' : 'is-spent'}`}
                  title={`Available Energy Right Now: ${myMana.total} total (${formatManaBreakdown(myMana) || 'Colorless / Spent'})`}
                >
                  <div className="ready-mana-num-row">
                    <span className="ready-mana-bolt">◆</span>
                    <span className="ready-mana-val">{myMana.total}</span>
                  </div>
                  <span className="ready-mana-lbl">{myMana.total > 0 ? 'READY' : 'SPENT'}</span>
                  {myMana.total > 0 && (
                    <div className="ready-mana-pips">
                      {(['V', 'A', 'Q', 'F', 'U'] as Aspect[]).map(asp =>
                        myMana.byAspect[asp] > 0 ? (
                          <span
                            key={asp}
                            className={`rm-pip rm-${asp}`}
                            style={{ '--pip-color': ASPECT_META[asp].color } as React.CSSProperties}
                          >
                            {myMana.byAspect[asp]}
                            {asp}
                          </span>
                        ) : null
                      )}
                      {myMana.colorless > 0 && <span className="rm-pip rm-C">{myMana.colorless}C</span>}
                    </div>
                  )}
                </div>

                {myPlants.map(u => {
                  const targetable = isValidBoardTarget(u);
                  const isPayMode = intent?.kind === 'pay_mana';
                  const manaToggleable = isPayMode && !u.stressed && !u.exerted && !u.parasiteFor;
                  const manaSelected = isPayMode && intent.plantUids.includes(u.uid);
                  const canSnapTrap =
                    !isPayMode &&
                    !u.isWasteland &&
                    u.defId === 'venus_flytrap' &&
                    isMyTurn &&
                    state.phase === 'daylight' &&
                    !u.stressed &&
                    !u.exerted &&
                    oppHasExposedPrey;
                  return (
                    <CardFrame
                      key={u.uid}
                      defId={u.defId}
                      boardUnit={u}
                      gameState={state}
                      variant="flora"
                      actionable={canSnapTrap}
                      targetable={targetable}
                      manaSelected={manaSelected}
                      manaToggleable={manaToggleable}
                      highlightSocket={candidateHostUids.has(u.uid)}
                      animClass={animMap[u.uid]}
                      onClick={
                        manaToggleable
                          ? () => togglePlantInMana(u.uid)
                          : targetable
                            ? () => handleBoardUnitClick(u)
                            : canSnapTrap
                              ? () => {
                                  sfx.brassClick();
                                  setIntent({ kind: 'ability_target', sourceUid: u.uid, sourceDefId: u.defId });
                                }
                              : undefined
                      }
                      onInspect={() => !u.isWasteland && setPinnedInspect({ defId: u.defId, boardUnit: u })}
                      onHoverUnit={u.isWasteland ? undefined : setHoverPreview}
                    />
                  );
                })}

                {floatingCrystals.length > 0 && (
                  <div className="floating-mana-tray" title="Floating Bonus Energy (persists until Dusk)">
                    <span className="floating-mana-label">FLOAT</span>
                    <div className="floating-mana-chips">
                      {floatingCrystals.map(c => {
                        const selectedCount =
                          intent?.kind === 'pay_mana'
                            ? intent.bonusAspects.filter(a => a === c.aspect).length
                            : 0;
                        const isSelected = c.ordinal < selectedCount;
                        const isToggleable = intent?.kind === 'pay_mana';
                        const meta = c.aspect === 'C' ? null : ASPECT_META[c.aspect];
                        return (
                          <button
                            key={c.key}
                            type="button"
                            disabled={!isToggleable}
                            className={`floating-crystal-chip ${isSelected ? 'is-selected' : ''} ${isToggleable ? 'is-toggleable' : ''}`}
                            style={{ '--crystal-accent': meta ? meta.color : '#b8b0a0' } as React.CSSProperties}
                            onClick={() => isToggleable && toggleBonusInMana(c.aspect, isSelected)}
                            title={
                              isToggleable
                                ? `Click to ${isSelected ? 'unselect' : 'spend'} floating +1${c.aspect} Energy`
                                : `Floating +1${c.aspect} Energy (available until Dusk)`
                            }
                          >
                            <span className="crystal-gem">◆</span>
                            <span>+{c.aspect}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {(canPlayWasteland || intent?.kind === 'wasteland_pitch') && (
                  <button
                    type="button"
                    id="btn-play-wasteland"
                    className={`barren-soil-slot ${canPlayWasteland ? 'is-available' : ''} ${intent?.kind === 'wasteland_pitch' ? 'is-pitching' : ''}`}
                    disabled={!canPlayWasteland && intent?.kind !== 'wasteland_pitch'}
                    onClick={() => {
                      sfx.brassClick();
                      setIntent(prev => (prev?.kind === 'wasteland_pitch' ? null : { kind: 'wasteland_pitch' }));
                    }}
                    title="Play any card from hand face-down as a Wasteland (+1 Colorless Energy, 0 Aspect Fixing, 0 Food Sockets)"
                  >
                    <span className="soil-plus">◆</span>
                    <span className="soil-title">
                      {intent?.kind === 'wasteland_pitch' ? 'Pick Card…' : 'Wasteland'}
                    </span>
                    <span className="soil-sub">Pitch → +1E</span>
                  </button>
                )}
              </div>
            </div>

            {/* ROW 8: FANNED ARCED INTERACTIVE HAND */}
            <div
              className={`hand-fan-dock ${intent?.kind === 'pay_mana' ? 'is-pay-mana-active' : ''}`}
              onMouseLeave={() => setHoveredHandDefId(null)}
            >
              {me.hand.length === 0 ? (
                <div className="hand-empty-pill">Hand Empty — Pass to resolve Dusk &amp; refill next Dawn</div>
              ) : (
                <div className="hand-fan-arc">
                  {me.hand.map((defId, idx) => {
                    const def = cardDef(defId);
                    const check = canPlayCard(state, localPlayer, idx);
                    const canAmbush = def.keywords.includes('Ambush') && canAmbushFromHand(state, localPlayer, idx).ok;
                    const isPitchTarget = intent?.kind === 'wasteland_pitch' || intent?.kind === 'bio_mara_cycle';
                    const isManaSelectedCard = intent?.kind === 'pay_mana' && intent.handIndex === idx;
                    const isPlayableNow = isMyTurn && state.phase === 'daylight' && (check.ok || canAmbush || isPitchTarget);
                    const total = me.hand.length;
                    const mid = (total - 1) / 2;
                    const offset = idx - mid;
                    const angle = offset * (total > 5 ? 2.5 : 3.4);
                    const dropY = Math.abs(offset) * Math.abs(offset) * 2.2;

                    return (
                      <div
                        key={`${defId}-${idx}`}
                        className={`hand-fan-slot ${isPlayableNow ? 'is-playable' : ''} ${isPitchTarget ? 'is-pitch-target' : ''} ${isManaSelectedCard ? 'is-mana-paying' : ''}`}
                        style={
                          {
                            '--fan-rot': `${angle}deg`,
                            '--fan-y': `${dropY}px`,
                            zIndex: isManaSelectedCard ? 30 : idx + 1,
                          } as React.CSSProperties
                        }
                        onMouseEnter={() => setHoveredHandDefId(defId)}
                        onMouseLeave={() => setHoveredHandDefId(null)}
                      >
                        <div className="hand-card-scaler">
                          <CardFrame
                            defId={defId}
                            playable={isPlayableNow}
                            selected={isManaSelectedCard}
                            disabledReason={
                              isPitchTarget
                                ? intent?.kind === 'wasteland_pitch'
                                  ? 'Click to play face-down (+1E)'
                                  : 'Click to Cycle'
                                : !check.ok && !canAmbush
                                  ? check.reason
                                  : undefined
                            }
                            onClick={() => handleHandCardClick(idx)}
                            actionSlot={
                              !isPitchTarget && canAmbush ? (
                                <button
                                  type="button"
                                  className="hand-ambush-pill"
                                  onClick={e => {
                                    e.stopPropagation();
                                    if (def.manaCost > 0) {
                                      openPayManaIntent(idx, 'ambush');
                                    } else {
                                      sfx.brassClick();
                                      setIntent({ kind: 'ambush_from_hand', handIndex: idx, defId });
                                    }
                                  }}
                                >
                                  ☾ Ambush
                                </button>
                              ) : undefined
                            }
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </main>

          {/* RIGHT RAIL: PHASE DIAL, DECK STACKS, BRASS PASS LEVER, LOG TOGGLE */}
          <aside className="table-rail rail-right">
            <div className="rail-top-group">
              <PhaseDial
                generation={state.generation}
                epoch={me.epoch}
                phase={state.phase}
                activePlayerName={state.players[state.activePlayer].name}
                isMyTurn={isMyTurn}
              />
              <DeckStackProp
                label="Rival Deck"
                drawCount={opp.drawPile.length}
                discardCount={opp.discardPile.length}
                epoch={opp.epoch}
                compact
              />
            </div>

            <div className="turn-lever-mount">
              <button
                type="button"
                id="btn-hard-pass"
                className={`brass-turn-lever brass-turn-coin ${isMyTurn && state.phase === 'daylight' ? 'is-my-turn' : ''} ${shouldSuggestPass ? 'is-suggested' : ''}`}
                disabled={!isMyTurn || state.phase !== 'daylight'}
                onClick={() => runAction({ type: 'HARD_PASS', player: localPlayer })}
                title={
                  state.phase === 'daylight' && isMyTurn
                    ? state.firstPassedThisGen === null
                      ? 'Hard Pass — End your Daylight actions and claim Initiative (★) for next Generation'
                      : 'Hard Pass — Both players passed; advance straight into Dusk Resolution'
                    : 'Waiting for Rival'
                }
              >
                <span className="coin-outer-bezel" aria-hidden="true" />
                <span className="coin-inner-face">
                  <span className="lever-glyph" aria-hidden="true">
                    {state.phase !== 'daylight'
                      ? '☾'
                      : !isMyTurn
                        ? '⏳'
                        : state.firstPassedThisGen === null
                          ? '★'
                          : '☾'}
                  </span>
                  <span className="lever-main">
                    {state.phase !== 'daylight'
                      ? state.phase === 'game_over'
                        ? 'CENSUS'
                        : 'DUSK'
                      : isMyTurn
                        ? 'PASS'
                        : 'RIVAL'}
                  </span>
                  <span className="lever-sub">
                    {state.phase === 'daylight' && isMyTurn
                      ? state.firstPassedThisGen === null
                        ? 'Claim ★'
                        : 'To Dusk →'
                      : 'Acting…'}
                  </span>
                </span>
              </button>
            </div>

            <div className="rail-bottom-group">
              <DeckStackProp
                label="Your Deck"
                drawCount={me.drawPile.length}
                discardCount={me.discardPile.length}
                epoch={me.epoch}
              />

              <button
                type="button"
                id="btn-rail-quick-note"
                className={`rail-quick-note-btn ${reportOpen ? 'is-open' : ''}`}
                title={`Jot a quick playtest note with full game file (${noteMacroLabel} or \`)`}
                onClick={() => {
                  sfx.brassClick();
                  setReportOpen(v => !v);
                }}
              >
                <span>⚑ Quick Note</span>
                <kbd className="dock-kbd">{noteMacroLabel}</kbd>
              </button>

              <button
                type="button"
                id="btn-toggle-log"
                className="log-ticker-btn"
                onClick={() => {
                  sfx.brassClick();
                  setLogOpen(v => !v);
                }}
              >
                <span className="log-ticker-head">
                  <span>FIELD LEDGER</span>
                  <span>{logOpen ? '✕' : '▸'}</span>
                </span>
                <span className="log-ticker-line">
                  {latestLog ? `G${latestLog.gen}: ${latestLog.text}` : 'Expedition begun'}
                </span>
              </button>
            </div>
          </aside>
        </div>

        {/* FLOATING HOVER CARD PREVIEW + KEYWORD GLOSSARY (BOARD UNITS) */}
        {hoverPreview && !pinnedInspect && !intent && !activeDuskReport && (
          <div className="hover-preview-stage" aria-hidden="true">
            <CardFrame
              defId={hoverPreview.defId}
              boardUnit={hoverPreview.boardUnit}
              gameState={state}
              variant="full"
            />
            <KeywordGlossary
              defId={hoverPreview.defId}
              boardUnit={hoverPreview.boardUnit}
              gameState={state}
            />
          </div>
        )}

        {/* HAND HOVER KEYWORD GLOSSARY (DOCKED CLEANLY WITHOUT OCCLUDING HAND) */}
        {hoveredHandDefId && !hoverPreview && !pinnedInspect && !activeDuskReport && (
          <div className="hand-glossary-dock" aria-hidden="true">
            <KeywordGlossary defId={hoveredHandDefId} gameState={state} />
          </div>
        )}

        {/* NON-OCCLUDING ACTION SPOTLIGHT (DOCKED BESIDE ACTOR MEDALLION) */}
        {spotlight && !activeDuskReport && (
          <div
            key={spotlight.seq}
            className={`action-spotlight ${spotlight.player === localPlayer ? 'spot-mine' : 'spot-rival'} kind-${spotlight.kind}`}
            aria-live="polite"
          >
            <div className="spotlight-card-art">
              {spotlight.isHiddenAmbush || spotlight.isFaceDownWasteland ? (
                <img src="/art/ui/lurk_card_back.webp" alt={spotlight.title} className="spotlight-img" />
              ) : spotlight.defId ? (
                <img src={`/art/cards/${spotlight.defId}.webp`} alt={spotlight.title} className="spotlight-img" />
              ) : (
                <div className="spotlight-emblem">
                  {spotlight.kind === 'hard_pass' ? '★' : spotlight.kind === 'biologist' ? '⚗' : '◈'}
                </div>
              )}
            </div>
            <div className="spotlight-body">
              <div className="spotlight-meta">
                <span className={`spotlight-actor ${spotlight.player === localPlayer ? 'is-mine' : 'is-rival'}`}>
                  {spotlight.player === localPlayer ? 'YOU' : state.players[spotlight.player].name.toUpperCase()}
                </span>
                <span className="spotlight-verb">{spotlight.verb}</span>
                {spotlight.biomassDelta && (
                  <span className="spotlight-bio-pill">+{spotlight.biomassDelta.amount} BIO!</span>
                )}
              </div>
              <div className="font-display spotlight-title">{spotlight.title}</div>
              <div className="spotlight-sub">{spotlight.subtitle}</div>
            </div>
          </div>
        )}

        {/* PHASE TRANSITION BANNER */}
        {phaseBanner && !activeDuskReport && (
          <div className="phase-banner-overlay" aria-live="polite">
            <div className="phase-banner-plaque">
              <div className="phase-banner-title">{phaseBanner.title}</div>
              <div className="phase-banner-sub">{phaseBanner.sub}</div>
            </div>
          </div>
        )}

        {/* SLIDE-OUT DETAILED FIELD LEDGER DRAWER (TIMELINE · SUMMARY · GAME FILE) */}
        {logOpen && (() => {
          const hist = state.actionHistory ?? [];
          const gens = Array.from(new Set(hist.map(h => h.gen))).sort((a, b) => a - b);
          const visibleHist = [...hist]
            .filter(h => ledgerGenFilter === 'all' || h.gen === ledgerGenFilter)
            .reverse();
          const exportExtras = {
            mode,
            screen: mode,
            localPlayer,
            roomCode,
            activeIntent: intent,
            selectedUnitUid,
            errorMsg,
            duskTheatreOpen: Boolean(activeDuskReport),
          };
          return (
            <div className="log-drawer log-drawer-rich">
              <div className="log-drawer-header">
                <div>
                  <strong className="font-display">Expedition Field Ledger</strong>
                  <div className="ledger-sub-meta">
                    Seed {state.seed} · Gen {state.generation} · {hist.length} actions
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="dock-btn dock-btn-report"
                    onClick={() => {
                      sfx.brassClick();
                      setReportOpen(true);
                    }}
                  >
                    ⚑ Report
                  </button>
                  <button type="button" className="dock-btn" onClick={() => setLogOpen(false)}>
                    ✕
                  </button>
                </div>
              </div>

              <div className="ledger-tabs">
                <button
                  type="button"
                  className={`ledger-tab ${ledgerTab === 'timeline' ? 'is-active' : ''}`}
                  onClick={() => setLedgerTab('timeline')}
                >
                  Timeline ({hist.length})
                </button>
                <button
                  type="button"
                  className={`ledger-tab ${ledgerTab === 'summary' ? 'is-active' : ''}`}
                  onClick={() => setLedgerTab('summary')}
                >
                  Summary ({state.log.length})
                </button>
                <button
                  type="button"
                  className={`ledger-tab ${ledgerTab === 'export' ? 'is-active' : ''}`}
                  onClick={() => setLedgerTab('export')}
                >
                  Game File
                </button>
              </div>

              {ledgerTab === 'timeline' && (
                <>
                  {gens.length > 1 && (
                    <div className="ledger-gen-filters">
                      <button
                        type="button"
                        className={`ledger-gen-pill ${ledgerGenFilter === 'all' ? 'is-active' : ''}`}
                        onClick={() => setLedgerGenFilter('all')}
                      >
                        All Gens
                      </button>
                      {gens.map(g => (
                        <button
                          key={g}
                          type="button"
                          className={`ledger-gen-pill ${ledgerGenFilter === g ? 'is-active' : ''}`}
                          onClick={() => setLedgerGenFilter(g)}
                        >
                          G{g}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="log-drawer-body">
                    {visibleHist.length === 0 ? (
                      <div className="ledger-empty">No actions taken yet in this match.</div>
                    ) : (
                      visibleHist.map(h => {
                        const isMine = h.player === localPlayer;
                        const expanded = Boolean(expandedSeqs[h.seq]);
                        const hasDetails = h.logLines.length > 0;
                        const nicheName = h.nicheId ? (NICHES[h.nicheId]?.name ?? h.nicheId) : null;
                        return (
                          <div
                            key={h.seq}
                            className={`timeline-card ${isMine ? 'is-mine' : 'is-rival'} ${h.triggeredDuskGen ? 'is-dusk-trigger' : ''}`}
                          >
                            <div
                              className="timeline-card-head"
                              onClick={() =>
                                hasDetails &&
                                setExpandedSeqs(prev => ({ ...prev, [h.seq]: !prev[h.seq] }))
                              }
                            >
                              <div className="timeline-meta-row">
                                <span className="timeline-seq">#{h.seq}</span>
                                <span className="log-gen-tag">G{h.gen}·E{h.epoch}</span>
                                <span className={`timeline-actor ${isMine ? 'mine' : 'rival'}`}>
                                  {isMine ? 'YOU' : h.actorName}
                                </span>
                                <span className="timeline-verb">{h.verb}</span>
                                {h.triggeredDuskGen && (
                                  <span className="timeline-dusk-pill">☾ DUSK G{h.triggeredDuskGen}</span>
                                )}
                              </div>
                              <div className="timeline-summary-row">
                                <strong>{h.cardName || h.summary}</strong>
                                {h.targetName && <span className="timeline-target">→ {h.targetName}</span>}
                                {nicheName && (
                                  <span className="timeline-niche">
                                    @ {nicheName}
                                    {h.slotId ? ` (${h.slotId.replace(/_/g, ' ')})` : ''}
                                  </span>
                                )}
                              </div>
                              <div className="timeline-chips-row">
                                {h.manaPaid && (h.manaPaid.plants.length > 0 || h.manaPaid.bonus.length > 0) && (
                                  <span className="timeline-chip chip-mana">
                                    ⚡ {[...h.manaPaid.plants, ...h.manaPaid.bonus.map(b => `+${b}`)].join(', ')}
                                  </span>
                                )}
                                {(h.p1BioDelta !== 0 || h.p2BioDelta !== 0) && (
                                  <span className="timeline-chip chip-bio">
                                    ★ Bio {h.p1Bio}–{h.p2Bio} (
                                    {h.p1BioDelta ? `P1 ${h.p1BioDelta > 0 ? '+' : ''}${h.p1BioDelta}` : ''}
                                    {h.p1BioDelta && h.p2BioDelta ? ', ' : ''}
                                    {h.p2BioDelta ? `P2 ${h.p2BioDelta > 0 ? '+' : ''}${h.p2BioDelta}` : ''})
                                  </span>
                                )}
                                {hasDetails && (
                                  <span className="timeline-expand-hint">
                                    {expanded ? '▾ Hide details' : `▸ ${h.logLines.length} log line${h.logLines.length === 1 ? '' : 's'}`}
                                  </span>
                                )}
                              </div>
                            </div>
                            {expanded && hasDetails && (
                              <div className="timeline-detail-lines">
                                {h.logLines.map((line, i) => (
                                  <div key={i} className="timeline-detail-line">
                                    · {line}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}

              {ledgerTab === 'summary' && (
                <div className="log-drawer-body">
                  {[...state.log].reverse().map((entry, idx) => (
                    <div key={idx} className="log-drawer-entry">
                      <span className="log-gen-tag">Gen {entry.gen}</span>
                      <span>{entry.text}</span>
                    </div>
                  ))}
                </div>
              )}

              {ledgerTab === 'export' && (
                <div className="log-drawer-body ledger-export-pane">
                  <p className="ledger-export-copy">
                    Every match records a deterministic seed, full board state, and structured action history. Dispatch a Field Report to send a note + complete game file straight to our review queue, or export locally.
                  </p>
                  <div className="ledger-stats-box">
                    <div><span>Match Seed</span><strong>{state.seed}</strong></div>
                    <div><span>Generation / Phase</span><strong>G{state.generation} · {state.phase}</strong></div>
                    <div><span>Score</span><strong>{myBiomass} – {oppBiomass} Bio</strong></div>
                    <div><span>Logged Actions</span><strong>{hist.length}</strong></div>
                    <div><span>Board Organisms</span><strong>{me.board.length + opp.board.length}</strong></div>
                  </div>
                  {ledgerCopied && <div className="report-banner banner-ok">{ledgerCopied}</div>}
                  <div className="ledger-export-actions">
                    <button
                      type="button"
                      className="report-submit-btn"
                      onClick={() => {
                        sfx.brassClick();
                        setReportOpen(true);
                      }}
                    >
                      ⚑ Write Note &amp; Send Game File
                    </button>
                    <button
                      type="button"
                      className="dock-btn"
                      onClick={async () => {
                        await navigator.clipboard.writeText(formatGameLogMarkdown(state, localPlayer));
                        sfx.brassClick();
                        setLedgerCopied('Copied detailed Markdown log!');
                        window.setTimeout(() => setLedgerCopied(null), 2200);
                      }}
                    >
                      📋 Copy Markdown Log
                    </button>
                    <button
                      type="button"
                      className="dock-btn"
                      onClick={async () => {
                        const payload = buildGameFilePayload(state, exportExtras);
                        await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
                        sfx.brassClick();
                        setLedgerCopied('Copied full JSON game file!');
                        window.setTimeout(() => setLedgerCopied(null), 2200);
                      }}
                    >
                      {'{ }'} Copy Full JSON Game File
                    </button>
                    <button
                      type="button"
                      className="dock-btn"
                      onClick={() => {
                        sfx.brassClick();
                        downloadGameFileJson(state, exportExtras);
                      }}
                    >
                      ⬇ Download .json Replay File
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* DUSK RESOLUTION THEATRE */}
        {activeDuskReport && (
          <DuskTheatre
            report={activeDuskReport}
            localPlayer={localPlayer}
            playerNames={{ p1: state.players.p1.name, p2: state.players.p2.name }}
            onClose={() => setActiveDuskReport(null)}
          />
        )}

        {/* DUSK DRIFT ASSIGNMENT FOLIO */}
        {state.phase === 'dusk_drift' && (
          <div className="folio-backdrop" role="dialog" aria-modal="true">
            <div className="folio-modal">
              <span className="folio-eyebrow">GENERATION {state.generation} · DUSK CURRENTS</span>
              <h2 className="font-display folio-title">Drop Drifting Creatures</h2>
              {isMyTurn && myDrifters.length > 0 ? (
                <>
                  <div className="drift-list">
                    {myDrifters.map(u => {
                      const def = cardDef(u.defId);
                      const unlockedNiches = state.activeNiches.filter(id => !isNicheLocked(state, id));
                      const defaultNid = unlockedNiches[0] ?? state.activeNiches[0];
                      const currentPick = driftPicks[u.uid] || {
                        nicheId: defaultNid,
                        slotId: NICHES[defaultNid].slots[NICHES[defaultNid].slots.length - 1].id,
                      };
                      return (
                        <div key={u.uid} className="drift-row">
                          <div className="drift-unit-info">
                            <img src={`/art/cards/${u.defId}.webp`} alt={def.name} className="drift-thumb" />
                            <div>
                              <strong>{def.name}</strong>
                              <div className="drift-stat">
                                {def.kind === 'Prey' ? `Forage ${def.forage}` : `Threat ${def.threat}`}
                              </div>
                            </div>
                          </div>
                          <div className="drift-niche-picks">
                            {state.activeNiches.map(nid => {
                              const niche = NICHES[nid];
                              const locked = isNicheLocked(state, nid);
                              const openSlot = niche.slots.find(s => s.max > 1) ?? niche.slots[niche.slots.length - 1];
                              const chosen = currentPick.nicheId === nid;
                              return (
                                <button
                                  key={nid}
                                  type="button"
                                  disabled={locked}
                                  className={`folio-btn btn-sm ${chosen ? 'folio-btn-primary' : ''}`}
                                  onClick={() => {
                                    sfx.brassClick();
                                    setDriftPicks(prev => ({ ...prev, [u.uid]: { nicheId: nid, slotId: openSlot.id } }));
                                  }}
                                >
                                  {locked ? `❄ ${niche.name} (Sealed)` : niche.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="folio-actions">
                    <button
                      type="button"
                      id="btn-confirm-drift"
                      className="folio-btn folio-btn-primary"
                      onClick={() => {
                        const unlockedNiches = state.activeNiches.filter(id => !isNicheLocked(state, id));
                        const assignments: Record<string, { nicheId: string; slotId: string }> = {};
                        for (const u of myDrifters) {
                          const defaultNicheId = unlockedNiches[0] ?? state.activeNiches[0];
                          const defaultSlot =
                            NICHES[defaultNicheId].slots.find(s => s.max > 1) ??
                            NICHES[defaultNicheId].slots[NICHES[defaultNicheId].slots.length - 1];
                          assignments[u.uid] = driftPicks[u.uid] || { nicheId: defaultNicheId, slotId: defaultSlot.id };
                        }
                        setDriftPicks({});
                        runAction({ type: 'ASSIGN_DRIFT', player: localPlayer, assignments });
                      }}
                    >
                      Resolve Dusk &amp; Census
                    </button>
                  </div>
                </>
              ) : (
                <p className="folio-copy">Waiting for {opp.name} to drop Drifting organisms...</p>
              )}
            </div>
          </div>
        )}

        {/* GAME OVER CLIMAX FOLIO */}
        {state.phase === 'game_over' && !activeDuskReport && (
          <div className="folio-backdrop" role="dialog" aria-modal="true">
            <div className="folio-modal folio-victory">
              <div className="victory-portraits-row">
                <div className={`victory-bio-seal ${state.winner === localPlayer ? 'is-winner' : ''}`}>
                  <img src={`/art/biologists/${me.biologistId}.webp`} alt={me.name} />
                  <span className="victory-bio-score">{myBiomass} BIO</span>
                </div>
                <span className="victory-vs-mark">VS</span>
                <div className={`victory-bio-seal ${state.winner === oppId ? 'is-winner' : ''}`}>
                  <img src={`/art/biologists/${opp.biologistId}.webp`} alt={opp.name} />
                  <span className="victory-bio-score">{oppBiomass} BIO</span>
                </div>
              </div>
              <span className="folio-eyebrow">GENERATION {state.generation} · FINAL CENSUS</span>
              <h2 className="font-display folio-title">
                {state.winner === localPlayer ? 'Ecosystem Climax — Victory!' : 'Census Complete — Defeat'}
              </h2>
              <p className="folio-copy">
                {state.winReason} Final Biomass: <strong>{myBiomass}</strong> to <strong>{oppBiomass}</strong>.
              </p>
              <div className="folio-actions">
                {onSaveRecord && (
                  <button
                    type="button"
                    id="btn-save-record"
                    className="folio-btn folio-btn-primary"
                    disabled={recordSaved || saving}
                    onClick={async () => {
                      setSaving(true);
                      try {
                        await onSaveRecord();
                      } finally {
                        setSaving(false);
                      }
                    }}
                  >
                    {recordSaved ? '✓ Logged to Field Record' : saving ? 'Saving...' : 'Save Match Record'}
                  </button>
                )}
                <button type="button" className="folio-btn" onClick={onNewMatch}>
                  Play Again
                </button>
                <button type="button" className="folio-btn" onClick={onExitToMenu}>
                  Title Screen
                </button>
              </div>
            </div>
          </div>
        )}

        {/* PINNED SPECIMEN INSPECT MODAL + KEYWORD GLOSSARY */}
        {pinnedInspect && (
          <div className="inspect-backdrop" onClick={() => setPinnedInspect(null)} role="dialog" aria-modal="true">
            <div className="inspect-modal" onClick={e => e.stopPropagation()}>
              <div className="inspect-card-and-glossary">
                <CardFrame
                  defId={pinnedInspect.defId}
                  boardUnit={pinnedInspect.boardUnit}
                  gameState={state}
                  variant="full"
                />
                <KeywordGlossary
                  defId={pinnedInspect.defId}
                  boardUnit={pinnedInspect.boardUnit}
                  gameState={state}
                />
              </div>
              <button
                type="button"
                className="folio-btn"
                style={{ alignSelf: 'center', marginTop: 12 }}
                onClick={() => setPinnedInspect(null)}
              >
                Close Specimen
              </button>
            </div>
          </div>
        )}

        {/* FLOATING QUICK-NOTE SAVED TOAST */}
        {reportToast && (
          <div className="report-saved-toast" role="status" aria-live="polite">
            {reportToast}
          </div>
        )}

        {/* IN-GAME DOCKED NON-BLOCKING QUICK-NOTE PAD (Ctrl+F / ⌘F / `) */}
        <FieldReportModal
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          docked
          state={state}
          extras={{
            mode,
            screen: mode,
            localPlayer,
            roomCode,
            activeIntent: intent,
            selectedUnitUid,
            errorMsg,
            duskTheatreOpen: Boolean(activeDuskReport),
          }}
          reporterName={me.name}
          onSubmitted={info => {
            setReportToast(`✓ Saved ${info.reportId}${info.bytes > 0 ? ` (${(info.bytes / 1024).toFixed(1)} KB game file)` : ''}`);
            window.setTimeout(() => setReportToast(null), 3200);
          }}
        />
      </div>
    </div>
  );
}
