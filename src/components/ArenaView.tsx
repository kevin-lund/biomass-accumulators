import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ASPECT_META, CARDS, NICHES } from '../engine/cards';
import {
  canAmbushFromHand,
  canAmbushIntoSlot,
  canBounceUnit,
  canCommitToSlot,
  canMigrateCreature,
  canPlayCard,
  cardDef,
  evaluateNiche,
  findDisplaceCandidates,
  findValidHostUids,
  getAvailableMana,
  getCandidateHostUidsForCard,
  getPlayerBiomass,
  getSlotOccupants,
  isApexDisplaceCard,
  isFodderUnit,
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
  PlayerDawnSummary,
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
import { DuskTheatre, type AnimSpeed } from './DuskTheatre';
import { EvolutionCeremony } from './EvolutionCeremony';
import { FieldReportModal } from './FieldReportModal';
import { FoodChainTethers } from './FoodChainTethers';
import {
  AnchoredExplainer,
  extractGlossaryEntries,
  extractNicheExplainerEntries,
  KeywordGlossary,
  type GlossaryEntry,
} from './KeywordGlossary';
import { TabletopFlightLayer, type TabletopFlight } from './TabletopFlightLayer';
import { BiologistMedallion, DeckStackProp, PhaseDial } from './TabletopHud';

const BIO_CYCLE_ORDER: BiologistId[] = ['aris', 'mara', 'bramble', 'linnea'];
const ANIM_SPEED_KEY = 'ba_anim_speed_v2';
const ANIM_SPEED_STEPS: AnimSpeed[] = [0.5, 1, 1.5, 2.5];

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
      displaceUid?: string;
    }
  | { kind: 'contest'; creatureUid: string }
  | { kind: 'ambush_from_hand'; handIndex: number; defId: string; manaPayment?: ExplicitManaPayment }
  | { kind: 'wasteland_pitch'; selectedHandIndex?: number }
  | { kind: 'evolution_rummage' }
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
  const [hoverPreview, setHoverPreview] = useState<{ defId: string; boardUnit?: BoardOrganism; anchorRect?: DOMRect } | null>(null);
  const [hoveredHand, setHoveredHand] = useState<{ defId: string; anchorRect: DOMRect } | null>(null);
  const hoveredHandDefId = hoveredHand?.defId ?? null;
  const [sideExplainer, setSideExplainer] = useState<{
    anchorRect: DOMRect;
    entries: GlossaryEntry[];
    preferredSide?: 'right' | 'left';
    headerTitle?: string;
    headerSubtitle?: string;
  } | null>(null);
  const [pinnedInspect, setPinnedInspect] = useState<{ defId: string; boardUnit?: BoardOrganism } | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [ledgerTab, setLedgerTab] = useState<'timeline' | 'summary' | 'export'>('timeline');
  const [ledgerGenFilter, setLedgerGenFilter] = useState<number | 'all'>('all');
  const [expandedSeqs, setExpandedSeqs] = useState<Record<number, boolean>>({});
  const [ledgerCopied, setLedgerCopied] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportToast, setReportToast] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => sfx.isMuted());
  const [animSpeed, setAnimSpeed] = useState<AnimSpeed>(() => {
    try {
      const raw = Number(window.localStorage.getItem(ANIM_SPEED_KEY));
      if (raw === 0.5 || raw === 1 || raw === 1.5 || raw === 2.5) return raw;
      return 1;
    } catch {
      return 1;
    }
  });
  const [phaseBanner, setPhaseBanner] = useState<{ title: string; sub: string } | null>(null);

  const isMac =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
  const noteMacroLabel = isMac ? '⌘F' : 'Ctrl+F';

  const [spotlight, setSpotlight] = useState<ActionEvent | null>(null);
  const [animMap, setAnimMap] = useState<Record<string, string>>({});
  const [pulsingSlotKey, setPulsingSlotKey] = useState<string | null>(null);
  const [activeDuskReport, setActiveDuskReport] = useState<DuskReport | null>(null);
  const [activeEvolution, setActiveEvolution] = useState<{ epoch: 2 | 3; dawn: PlayerDawnSummary } | null>(null);
  const [flights, setFlights] = useState<TabletopFlight[]>([]);
  const [myDeckShuffling, setMyDeckShuffling] = useState(false);
  const [oppDeckShuffling, setOppDeckShuffling] = useState(false);
  const [pileInspect, setPileInspect] = useState<{ owner: 'my' | 'opp'; kind: 'draw' | 'discard' } | null>(null);
  const [turnHandoverFlash, setTurnHandoverFlash] = useState(false);
  const [newlyDockedUids, setNewlyDockedUids] = useState<Set<string>>(() => new Set());
  const [snappedHostUids, setSnappedHostUids] = useState<Set<string>>(() => new Set());
  const [regrownHostUids, setRegrownHostUids] = useState<Set<string>>(() => new Set());

  const playmatRef = useRef<HTMLElement | null>(null);
  const prevBannerKeyRef = useRef<string>('');
  const prevActionSeqRef = useRef<number>(state.actionSeq ?? 0);
  const seenDuskGenRef = useRef<number>(state.lastDuskReport?.generation ?? 0);
  const prevBoardRef = useRef<Map<string, BoardSnap>>(new Map());
  const spotlightTimerRef = useRef<number | null>(null);
  const animTimerRef = useRef<number | null>(null);
  const flightSeqRef = useRef<number>(0);
  const prevMyDrawSeqRef = useRef<number>(state.players[localPlayer].lastDrawSeq ?? 0);
  const prevMyReshuffleSeqRef = useRef<number>(state.players[localPlayer].lastReshuffleSeq ?? 0);
  const prevOppReshuffleSeqRef = useRef<number>(state.players[otherPlayer(localPlayer)].lastReshuffleSeq ?? 0);
  const prevIsMyTurnRef = useRef<boolean>(state.activePlayer === localPlayer && state.phase === 'daylight');
  const dealtMatchSeedRef = useRef<number | null>(null);

  // v0.13: Slower, more legible default 1× pacing (1.45× old durations), scaling smoothly across 0.5× / 1× / 1.5× / 2.5×!
  const speedScale = 1.45 / animSpeed;
  const isFastAnim = animSpeed >= 2.5;

  const updateAnimSpeed = (next: AnimSpeed) => {
    setAnimSpeed(next);
    try {
      window.localStorage.setItem(ANIM_SPEED_KEY, String(next));
    } catch {
      // ignore storage errors
    }
  };

  const cycleAnimSpeed = () => {
    const idx = ANIM_SPEED_STEPS.indexOf(animSpeed);
    const next = ANIM_SPEED_STEPS[(idx + 1) % ANIM_SPEED_STEPS.length];
    updateAnimSpeed(next);
    sfx.brassClick();
  };

  const getAnchorCenter = useCallback((selector: string, fallbackX = 0.5, fallbackY = 0.5): { x: number; y: number } => {
    const el = document.querySelector<HTMLElement>(selector);
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
    }
    return {
      x: Math.round((typeof window !== 'undefined' ? window.innerWidth : 1440) * fallbackX),
      y: Math.round((typeof window !== 'undefined' ? window.innerHeight : 900) * fallbackY),
    };
  }, []);

  const launchFlights = useCallback(
    (items: Omit<TabletopFlight, 'id'>[]) => {
      if (items.length === 0) return;
      const stamped: TabletopFlight[] = items.map(item => {
        flightSeqRef.current += 1;
        return {
          ...item,
          id: `fl-${flightSeqRef.current}`,
          durationMs: Math.max(160, Math.round(item.durationMs * speedScale)),
          delayMs: item.delayMs ? Math.round(item.delayMs * speedScale) : 0,
        };
      });
      setFlights(prev => [...prev.slice(-24), ...stamped]);
      const maxLife = Math.max(...stamped.map(s => (s.delayMs ?? 0) + s.durationMs)) + 120;
      const ids = new Set(stamped.map(s => s.id));
      window.setTimeout(() => {
        setFlights(prev => prev.filter(f => !ids.has(f.id)));
      }, maxLife);
    },
    [speedScale]
  );

  const triggerDeckRiffle = useCallback(
    (who: 'my' | 'opp', playSfx = true) => {
      if (who === 'my') setMyDeckShuffling(true);
      else setOppDeckShuffling(true);
      if (playSfx) sfx.deckRiffle(who === 'my' ? 10 : 7);
      window.setTimeout(() => {
        if (who === 'my') setMyDeckShuffling(false);
        else setOppDeckShuffling(false);
      }, Math.round(720 * speedScale));
    },
    [speedScale]
  );

  const fireDiscardToDeckSweep = useCallback(
    (who: 'my' | 'opp') => {
      const from = getAnchorCenter(`[data-discard-anchor="${who}"]`, 0.94, who === 'my' ? 0.85 : 0.25);
      const to = getAnchorCenter(`[data-deck-anchor="${who}"]`, 0.94, who === 'my' ? 0.78 : 0.2);
      const batch: Omit<TabletopFlight, 'id'>[] = [0, 1, 2].map(i => ({
        kind: 'discard_to_deck',
        fromX: from.x,
        fromY: from.y,
        toX: to.x,
        toY: to.y,
        arcLift: -32 - i * 8,
        durationMs: 360,
        delayMs: i * 65,
        faceDown: true,
        isRival: who === 'opp',
      }));
      launchFlights(batch);
      window.setTimeout(() => triggerDeckRiffle(who, true), Math.round(220 * speedScale));
    },
    [getAnchorCenter, launchFlights, triggerDeckRiffle, speedScale]
  );

  const fireDealArcs = useCallback(
    (count: number, startDelayMs = 0) => {
      const n = Math.min(7, Math.max(1, count));
      const from = getAnchorCenter('[data-deck-anchor="my"]', 0.93, 0.78);
      const handCenter = getAnchorCenter('.hand-fan-dock', 0.5, 0.91);
      const batch: Omit<TabletopFlight, 'id'>[] = [];
      for (let i = 0; i < n; i++) {
        const spread = (i - (n - 1) / 2) * 72;
        const delayMs = startDelayMs + i * 78;
        batch.push({
          kind: 'card_deal',
          fromX: from.x,
          fromY: from.y,
          toX: handCenter.x + spread,
          toY: handCenter.y,
          arcLift: -74 - Math.abs(i - (n - 1) / 2) * 10,
          durationMs: 420,
          delayMs,
          faceDown: true,
        });
        window.setTimeout(() => sfx.cardDeal(i), Math.round(delayMs * speedScale));
      }
      launchFlights(batch);
    },
    [getAnchorCenter, launchFlights, speedScale]
  );

  const triggerDawnChoreography = useCallback(
    (dawn: PlayerDawnSummary | undefined, skipInitialShuffle = false) => {
      if (!dawn) return;
      let dealDelay = 80;
      if (dawn.didReshuffleDiscard && !skipInitialShuffle) {
        fireDiscardToDeckSweep('my');
        dealDelay = 520;
      }
      if (dawn.cardsDrawnCount > 0) {
        fireDealArcs(dawn.cardsDrawnCount, dealDelay);
      }
      if (dawn.regrownPlantUids.length > 0) {
        const regrowSet = new Set(dawn.regrownPlantUids);
        setRegrownHostUids(regrowSet);
        window.setTimeout(() => setRegrownHostUids(new Set()), 1350);
      }
      if (dawn.regrownPlantUids.length > 0 || dawn.clearedAcclimatingUids.length > 0) {
        const nextDawnAnims: Record<string, string> = {};
        for (const uid of dawn.regrownPlantUids) nextDawnAnims[uid] = 'anim-dawn-regrow';
        for (const uid of dawn.clearedAcclimatingUids) nextDawnAnims[uid] = 'anim-dawn-wake';
        setAnimMap(prev => ({ ...prev, ...nextDawnAnims }));
        if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
        animTimerRef.current = window.setTimeout(() => setAnimMap({}), 1150);
      }
      if (dawn.bankedEnergyArrived > 0) {
        const from = getAnchorCenter('.horizon-band', 0.5, 0.44);
        const to = getAnchorCenter('[data-float-tray="my"]', 0.56, 0.8);
        const orbs: Omit<TabletopFlight, 'id'>[] = Array.from({ length: Math.min(3, dawn.bankedEnergyArrived) }).map((_, i) => ({
          kind: 'energy_orb',
          fromX: from.x + (i - 0.5) * 18,
          fromY: from.y,
          toX: to.x,
          toY: to.y,
          arcLift: -48,
          durationMs: 560,
          delayMs: 160 + i * 90,
          aspect: 'C',
          label: '+1C',
        }));
        launchFlights(orbs);
        window.setTimeout(() => sfx.energyOrb(2), Math.round(180 * speedScale));
      }
    },
    [fireDealArcs, fireDiscardToDeckSweep, getAnchorCenter, launchFlights, speedScale]
  );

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
    () => opp.board.filter(u => !u.isWasteland && cardDef(u.defId).kind === 'Prey'),
    [opp.board]
  );
  const oppPredators = useMemo(
    () => opp.board.filter(u => !u.isWasteland && cardDef(u.defId).kind === 'Predator'),
    [opp.board]
  );

  // Highlight eligible Food Sockets on board whenever hovering a Creature in hand!
  const candidateHostUids = useMemo(() => {
    if (!hoveredHandDefId) return new Set<string>();
    return getCandidateHostUidsForCard(state, localPlayer, hoveredHandDefId);
  }, [hoveredHandDefId, state, localPlayer]);
  const hoveredIsParasite = useMemo(
    () => (hoveredHandDefId ? cardDef(hoveredHandDefId).keywords.includes('Invasive') : false),
    [hoveredHandDefId]
  );

  const myDrifters = useMemo(
    () => me.board.filter(u => !u.stressed && u.location.zone === 'drift'),
    [me.board]
  );

  const allDrifters = useMemo(
    () => [...me.board, ...opp.board].filter(u => !u.stressed && u.location.zone === 'drift'),
    [me.board, opp.board]
  );

  // Pause Solo AI while Dusk Theatre, Evolution Ceremony, OR Quick Field Note pad is open so the board freezes cleanly!
  useEffect(() => {
    onRecapActiveChange?.(Boolean(activeDuskReport || activeEvolution || reportOpen));
  }, [activeDuskReport, activeEvolution, reportOpen, onRecapActiveChange]);

  // Reset tracking cleanly on new match + fire opening riffle & 5-card deal!
  useEffect(() => {
    if (state.generation === 1 && !state.lastDuskReport && (state.actionSeq ?? 0) === 0) {
      seenDuskGenRef.current = 0;
      prevActionSeqRef.current = 0;
      prevBoardRef.current = new Map();
      prevMyDrawSeqRef.current = me.lastDrawSeq ?? 0;
      prevMyReshuffleSeqRef.current = me.lastReshuffleSeq ?? 0;
      prevOppReshuffleSeqRef.current = opp.lastReshuffleSeq ?? 0;
      setActiveDuskReport(null);
      setActiveEvolution(null);
      setSpotlight(null);
      setAnimMap({});
      setPulsingSlotKey(null);
      if (dealtMatchSeedRef.current !== state.seed) {
        dealtMatchSeedRef.current = state.seed;
        const t = window.setTimeout(() => {
          triggerDeckRiffle('my', true);
          fireDealArcs(Math.max(1, me.hand.length), 260);
        }, 120);
        return () => window.clearTimeout(t);
      }
    }
  }, [
    state.seed,
    state.generation,
    state.lastDuskReport,
    state.actionSeq,
    me.hand.length,
    me.lastDrawSeq,
    me.lastReshuffleSeq,
    opp.lastReshuffleSeq,
    triggerDeckRiffle,
    fireDealArcs,
  ]);

  // Watch mid-Daylight deck draws & Discard->Draw reshuffles (Sonar Pulse, Abyssal Recon, Wildfire Regrowth)
  useEffect(() => {
    const myDrawSeq = me.lastDrawSeq ?? 0;
    const myReshuf = me.lastReshuffleSeq ?? 0;
    const oppReshuf = opp.lastReshuffleSeq ?? 0;

    const dawnOpen = Boolean(
      activeDuskReport ||
        activeEvolution ||
        (state.lastDuskReport && state.lastDuskReport.generation > seenDuskGenRef.current)
    );
    if (dawnOpen) {
      prevMyDrawSeqRef.current = myDrawSeq;
      prevMyReshuffleSeqRef.current = myReshuf;
      prevOppReshuffleSeqRef.current = oppReshuf;
      return;
    }

    if (myReshuf > prevMyReshuffleSeqRef.current) {
      prevMyReshuffleSeqRef.current = myReshuf;
      fireDiscardToDeckSweep('my');
    }
    if (oppReshuf > prevOppReshuffleSeqRef.current) {
      prevOppReshuffleSeqRef.current = oppReshuf;
      fireDiscardToDeckSweep('opp');
    }
    if (myDrawSeq > prevMyDrawSeqRef.current && (state.actionSeq ?? 0) > 0) {
      prevMyDrawSeqRef.current = myDrawSeq;
      fireDealArcs(me.lastDrawCount ?? 1, 60);
    }
  }, [
    me.lastDrawSeq,
    me.lastDrawCount,
    me.lastReshuffleSeq,
    opp.lastReshuffleSeq,
    state.actionSeq,
    state.lastDuskReport,
    activeDuskReport,
    activeEvolution,
    fireDiscardToDeckSweep,
    fireDealArcs,
  ]);

  // Golden turn-handover edge sweep whenever initiative returns to you in Daylight
  useEffect(() => {
    const nowMyDaylight = isMyTurn && state.phase === 'daylight' && !activeDuskReport && !activeEvolution;
    if (nowMyDaylight && !prevIsMyTurnRef.current && (state.actionSeq ?? 0) > 0) {
      setTurnHandoverFlash(true);
      const t = window.setTimeout(() => setTurnHandoverFlash(false), 720);
      prevIsMyTurnRef.current = nowMyDaylight;
      return () => window.clearTimeout(t);
    }
    prevIsMyTurnRef.current = nowMyDaylight;
  }, [isMyTurn, state.phase, state.actionSeq, activeDuskReport, activeEvolution]);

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

  const handleCloseDuskTheatre = (rep: DuskReport) => {
    setActiveDuskReport(null);
    if (rep.census.winner) return;
    const myDawn = rep.dawnByPlayer?.[localPlayer];
    if (myDawn?.evolvedToEpoch) {
      setActiveEvolution({ epoch: myDawn.evolvedToEpoch, dawn: myDawn });
    } else {
      triggerDawnChoreography(myDawn, false);
    }
  };

  // Watch ActionEvents & Board Diffs for Action Spotlight + tactile animations + Rival ghost flights + Tether pulses
  useEffect(() => {
    const allUnits = [...state.players.p1.board, ...state.players.p2.board];
    const nextSnap = new Map<string, BoardSnap>();
    const nextAnim: Record<string, string> = {};
    const freshDocked: string[] = [];
    const freshSnappedHosts: string[] = [];

    for (const u of allUnits) {
      const snap: BoardSnap = { stressed: u.stressed, exerted: u.exerted, locKey: boardLocKey(u) };
      nextSnap.set(u.uid, snap);
      const prev = prevBoardRef.current.get(u.uid);
      if (!prev) {
        if (prevBoardRef.current.size > 0 || (state.actionSeq ?? 0) > 0) {
          nextAnim[u.uid] = 'anim-enter';
          if (u.hostUids.length > 0) freshDocked.push(u.uid);
        }
      } else if (!prev.stressed && snap.stressed) {
        nextAnim[u.uid] = 'anim-stress';
        if (u.isWasteland || cardDef(u.defId).kind === 'Plant' || cardDef(u.defId).kind === 'Prey') {
          freshSnappedHosts.push(u.uid);
        }
      } else if (!prev.exerted && snap.exerted) {
        nextAnim[u.uid] = 'anim-exert';
      } else if (prev.locKey !== snap.locKey && u.location.zone !== 'home') {
        nextAnim[u.uid] = 'anim-contest';
      }
    }
    prevBoardRef.current = nextSnap;

    if (freshDocked.length > 0) {
      setNewlyDockedUids(new Set(freshDocked));
      sfx.tetherDock();
      window.setTimeout(() => setNewlyDockedUids(new Set()), 1000);
    }
    if (freshSnappedHosts.length > 0) {
      setSnappedHostUids(new Set(freshSnappedHosts));
      sfx.tetherSnap();
      window.setTimeout(() => setSnappedHostUids(new Set()), 1150);
    }

    if (Object.keys(nextAnim).length > 0) {
      setAnimMap(nextAnim);
      if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
      animTimerRef.current = window.setTimeout(() => setAnimMap({}), 950);
    }

    const evt = state.lastActionEvent;
    if (evt && evt.seq > prevActionSeqRef.current) {
      prevActionSeqRef.current = evt.seq;
      const isRival = evt.player !== localPlayer;
      const duskPending = Boolean(state.lastDuskReport && state.lastDuskReport.generation > seenDuskGenRef.current);

      if (isRival) {
        if (evt.stressedUids && evt.stressedUids.length > 0) sfx.stressCrack();
        else if (evt.kind === 'play_plant' || evt.kind === 'play_wasteland' || evt.kind === 'contest_niche') sfx.woodThud();
        else if (evt.kind === 'play_creature' || evt.kind === 'cast_force' || evt.kind === 'migrate') sfx.cardSlide();
        else if (evt.kind === 'ambush' || evt.kind === 'drift') sfx.cardFlip();
        else sfx.brassClick();

        if (!duskPending) {
          const oppOrigin = getAnchorCenter('[data-deck-anchor="opp"]', 0.92, 0.22);
          if (evt.kind === 'play_plant' || evt.kind === 'play_wasteland') {
            const dest = getAnchorCenter('.zone-opp-flora', 0.5, 0.14);
            launchFlights([{
              kind: 'hand_to_board',
              fromX: oppOrigin.x,
              fromY: oppOrigin.y,
              toX: dest.x,
              toY: dest.y,
              durationMs: 420,
              defId: evt.defId,
              faceDown: evt.kind === 'play_wasteland',
              flipMidair: evt.kind === 'play_wasteland',
              isRival: true,
            }]);
          } else if (evt.kind === 'play_creature') {
            const cKind = evt.defId ? cardDef(evt.defId).kind : 'Prey';
            const dest = getAnchorCenter(cKind === 'Predator' ? '.zone-opp-predator' : '.zone-opp-prey', 0.5, 0.24);
            launchFlights([{
              kind: 'hand_to_board',
              fromX: oppOrigin.x,
              fromY: oppOrigin.y,
              toX: dest.x,
              toY: dest.y,
              durationMs: 440,
              defId: evt.defId,
              isRival: true,
            }]);
          } else if (evt.kind === 'contest_niche' && evt.nicheId && evt.slotId) {
            const srcUid = evt.affectedUids?.[0];
            const from = srcUid ? getAnchorCenter(`[data-uid="${srcUid}"]`, 0.5, 0.24) : oppOrigin;
            const dest = getAnchorCenter(`[data-niche-slot="${evt.nicheId}:${evt.slotId}"]`, 0.5, 0.44);
            launchFlights([{
              kind: 'creature_to_niche',
              fromX: from.x,
              fromY: from.y,
              toX: dest.x,
              toY: dest.y,
              durationMs: 440,
              defId: evt.defId,
              isRival: true,
            }]);
          } else if (evt.kind === 'ambush' && evt.nicheId && evt.slotId) {
            const dest = getAnchorCenter(`[data-niche-slot="${evt.nicheId}:${evt.slotId}"]`, 0.5, 0.44);
            launchFlights([{
              kind: 'creature_to_niche',
              fromX: oppOrigin.x,
              fromY: oppOrigin.y,
              toX: dest.x,
              toY: dest.y,
              durationMs: 480,
              faceDown: true,
              flipMidair: true,
              label: 'Ambush',
              isRival: true,
            }]);
          } else if (evt.kind === 'drift') {
            const srcUid = evt.affectedUids?.[0];
            const from = srcUid ? getAnchorCenter(`[data-uid="${srcUid}"]`, 0.5, 0.24) : oppOrigin;
            const dest = getAnchorCenter('.horizon-band', 0.5, 0.4);
            launchFlights([{
              kind: 'creature_to_niche',
              fromX: from.x,
              fromY: from.y,
              toX: dest.x,
              toY: dest.y,
              durationMs: 440,
              defId: evt.defId,
              label: 'Drift',
              isRival: true,
            }]);
          } else if (evt.kind === 'cast_force') {
            const isAdapt = evt.defId ? cardDef(evt.defId).kind === 'Adaptation' : false;
            const dest = isAdapt
              ? getAnchorCenter('[data-bio-anchor="opp"]', 0.08, 0.2)
              : getAnchorCenter('[data-discard-anchor="opp"]', 0.92, 0.28);
            launchFlights([{
              kind: 'force_cast',
              fromX: oppOrigin.x,
              fromY: oppOrigin.y,
              toX: dest.x,
              toY: dest.y,
              arcLift: 90,
              durationMs: 560,
              defId: evt.defId,
              isRival: true,
            }]);
          }
        }
      } else if (evt.stressedUids && evt.stressedUids.length > 0) {
        sfx.stressCrack();
      }

      if (evt.nicheId && evt.slotId) {
        setPulsingSlotKey(`${evt.nicheId}:${evt.slotId}`);
        window.setTimeout(() => setPulsingSlotKey(null), 1100);
      }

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

      if (shouldShowSpotlight && !duskPending) {
        setSpotlight(evt);
        if (spotlightTimerRef.current) window.clearTimeout(spotlightTimerRef.current);
        spotlightTimerRef.current = window.setTimeout(() => setSpotlight(null), isRival ? 1550 : 1050);
      }
    }
  }, [state, localPlayer, getAnchorCenter, launchFlights]);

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
            ? 'Early Rush Skirmish — 1 Contested Niche Opens!'
            : state.generation === 3
              ? 'Epoch II Unlocked! Draw +2/Gen · +1 Pack II Card · Free Rummage'
              : state.generation === 6
                ? 'Epoch III Apex! +1 Pack III Card · Free Rummage · High-Biomass Niches!'
                : `Initiative: ${state.players[state.initiative].name}`;
      setPhaseBanner({ title, sub });
      const timer = window.setTimeout(() => setPhaseBanner(null), Math.round(1650 * speedScale));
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

  function launchEnergyPaymentOrbs(
    manaPayment: ExplicitManaPayment | undefined,
    targetCenter: { x: number; y: number },
    leftoverChange = 0,
    triggersParched = false
  ) {
    if (!manaPayment) return;
    const orbBatch: Omit<TabletopFlight, 'id'>[] = [];
    let orbIdx = 0;
    for (const uid of manaPayment.plantUids) {
      const unit = me.board.find(u => u.uid === uid);
      const from = getAnchorCenter(`[data-uid="${uid}"]`, 0.5, 0.8);
      const asp: Aspect | 'C' = unit && !unit.isWasteland ? (cardDef(unit.defId).aspects[0] ?? 'C') : 'C';
      orbBatch.push({
        kind: 'energy_orb',
        fromX: from.x,
        fromY: from.y,
        toX: targetCenter.x,
        toY: targetCenter.y,
        arcLift: -38 - orbIdx * 8,
        durationMs: 360,
        delayMs: orbIdx * 55,
        aspect: asp,
      });
      const idxCopy = orbIdx;
      window.setTimeout(() => sfx.energyOrb(idxCopy), Math.round(orbIdx * 55 * speedScale));
      orbIdx += 1;
    }
    const floatOrigin = getAnchorCenter('[data-float-tray="my"]', 0.58, 0.8);
    for (const asp of manaPayment.bonusAspects) {
      orbBatch.push({
        kind: 'energy_orb',
        fromX: floatOrigin.x,
        fromY: floatOrigin.y,
        toX: targetCenter.x,
        toY: targetCenter.y,
        arcLift: -42,
        durationMs: 360,
        delayMs: orbIdx * 55,
        aspect: asp,
      });
      const idxCopy = orbIdx;
      window.setTimeout(() => sfx.energyOrb(idxCopy), Math.round(orbIdx * 55 * speedScale));
      orbIdx += 1;
    }
    if (leftoverChange > 0 && manaPayment.plantUids.length > 0) {
      const megaUid = manaPayment.plantUids[manaPayment.plantUids.length - 1];
      const megaFrom = getAnchorCenter(`[data-uid="${megaUid}"]`, 0.5, 0.8);
      const megaUnit = me.board.find(u => u.uid === megaUid);
      const asp: Aspect | 'C' = megaUnit && !megaUnit.isWasteland ? (cardDef(megaUnit.defId).aspects[0] ?? 'C') : 'C';
      orbBatch.push({
        kind: 'energy_orb',
        fromX: megaFrom.x,
        fromY: megaFrom.y,
        toX: floatOrigin.x,
        toY: floatOrigin.y,
        arcLift: -46,
        durationMs: 460,
        delayMs: 140,
        aspect: asp,
        label: `+${leftoverChange}${asp}`,
      });
    }
    if (triggersParched) {
      window.setTimeout(() => sfx.parchedSizzle(), Math.round(120 * speedScale));
    }
    if (orbBatch.length > 0) launchFlights(orbBatch);
  }

  function runAction(action: GameAction) {
    try {
      // Launch immediate tactile flight from real DOM origin -> destination BEFORE state mutates!
      if (action.player === localPlayer) {
        if (action.type === 'PLAY_PLANT') {
          const defId = me.hand[action.handIndex];
          const from = getAnchorCenter(`[data-hand-slot="${action.handIndex}"]`, 0.5, 0.9);
          const to = getAnchorCenter('.zone-my-flora', 0.5, 0.8);
          launchFlights([{ kind: 'hand_to_board', fromX: from.x, fromY: from.y, toX: to.x, toY: to.y, durationMs: 360, defId }]);
        } else if (action.type === 'PLAY_WASTELAND') {
          const from = getAnchorCenter(`[data-hand-slot="${action.handIndex}"]`, 0.5, 0.9);
          const to = getAnchorCenter('.zone-my-flora', 0.54, 0.8);
          launchFlights([{ kind: 'hand_to_board', fromX: from.x, fromY: from.y, toX: to.x, toY: to.y, durationMs: 440, faceDown: true, flipMidair: true }]);
        } else if (action.type === 'PLAY_CREATURE') {
          const defId = me.hand[action.handIndex];
          const def = defId ? cardDef(defId) : null;
          const from = getAnchorCenter(`[data-hand-slot="${action.handIndex}"]`, 0.5, 0.9);
          const isParasite = Boolean(def?.keywords.includes('Invasive'));
          const to = isParasite
            ? getAnchorCenter(def?.foodReq.kind === 'invasive_opponent_plant' ? '.zone-opp-flora' : '.zone-opp-prey', 0.5, 0.2)
            : getAnchorCenter(def?.kind === 'Predator' ? '.zone-my-predator' : '.zone-my-prey', 0.5, 0.66);
          launchFlights([{ kind: 'hand_to_board', fromX: from.x, fromY: from.y, toX: to.x, toY: to.y, durationMs: 410, defId }]);
          if (action.manaPayment) {
            const pCheck = def ? validateExplicitManaPayment(state, localPlayer, def.manaCost, def.aspectPips, def.anyOfPip, action.manaPayment) : null;
            launchEnergyPaymentOrbs(action.manaPayment, to, pCheck?.leftoverChange ?? 0, pCheck?.triggersParched ?? false);
          }
        } else if (action.type === 'CAST_FORCE') {
          const defId = me.hand[action.handIndex];
          const def = defId ? cardDef(defId) : null;
          const from = getAnchorCenter(`[data-hand-slot="${action.handIndex}"]`, 0.5, 0.9);
          const isAdapt = def?.kind === 'Adaptation';
          const to = isAdapt
            ? getAnchorCenter('[data-bio-anchor="my"]', 0.08, 0.78)
            : getAnchorCenter('[data-discard-anchor="my"]', 0.93, 0.84);
          launchFlights([{ kind: 'force_cast', fromX: from.x, fromY: from.y, toX: to.x, toY: to.y, arcLift: -165, durationMs: 560, defId }]);
          if (action.manaPayment) {
            const mid = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.56 };
            const pCheck = def ? validateExplicitManaPayment(state, localPlayer, def.manaCost, def.aspectPips, def.anyOfPip, action.manaPayment) : null;
            launchEnergyPaymentOrbs(action.manaPayment, mid, pCheck?.leftoverChange ?? 0, pCheck?.triggersParched ?? false);
          }
        } else if (action.type === 'AMBUSH_FROM_HAND') {
          const from = getAnchorCenter(`[data-hand-slot="${action.handIndex}"]`, 0.5, 0.9);
          const to = getAnchorCenter(`[data-niche-slot="${action.nicheId}:${action.slotId}"]`, 0.5, 0.44);
          launchFlights([{ kind: 'creature_to_niche', fromX: from.x, fromY: from.y, toX: to.x, toY: to.y, durationMs: 480, faceDown: true, flipMidair: true, label: 'Ambush' }]);
          if (action.manaPayment) {
            const defId = me.hand[action.handIndex];
            const def = defId ? cardDef(defId) : null;
            const pCheck = def ? validateExplicitManaPayment(state, localPlayer, def.manaCost, def.aspectPips, def.anyOfPip, action.manaPayment) : null;
            launchEnergyPaymentOrbs(action.manaPayment, to, pCheck?.leftoverChange ?? 0, pCheck?.triggersParched ?? false);
          }
        } else if (action.type === 'CONTEST_NICHE') {
          const u = me.board.find(x => x.uid === action.creatureUid);
          const from = getAnchorCenter(`[data-uid="${action.creatureUid}"]`, 0.5, 0.66);
          const to = action.useDrift
            ? getAnchorCenter('.horizon-band', 0.5, 0.4)
            : getAnchorCenter(`[data-niche-slot="${action.nicheId}:${action.slotId}"]`, 0.5, 0.44);
          launchFlights([
            {
              kind: 'creature_to_niche',
              fromX: from.x,
              fromY: from.y,
              toX: to.x,
              toY: to.y,
              durationMs: 410,
              defId: u?.defId,
              label: action.useDrift ? 'Drift' : undefined,
            },
          ]);
        }
      }

      setErrorMsg(null);
      setIntent(null);
      setSelectedUnitUid(null);
      setHoveredHand(null);
      setSideExplainer(null);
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

  const payManaDisplaceCandidates = useMemo(() => {
    if (intent?.kind !== 'pay_mana' || intent.mode !== 'creature') return [];
    return findDisplaceCandidates(state, localPlayer, intent.defId);
  }, [intent, state, localPlayer]);

  const payManaHasNormalSocket = useMemo(() => {
    if (intent?.kind !== 'pay_mana' || intent.mode !== 'creature') return true;
    if (isApexDisplaceCard(cardDef(intent.defId))) return false;
    return Boolean(findValidHostUids(state, localPlayer, intent.defId));
  }, [intent, state, localPlayer]);

  function openPayManaIntent(handIndex: number, modeKind: 'creature' | 'ambush' | 'force') {
    const defId = me.hand[handIndex];
    if (!defId) return;
    const def = cardDef(defId);
    let altExertUid: string | undefined;
    let decomposeUid: string | undefined;
    let displaceUid: string | undefined;

    if (modeKind === 'creature') {
      const cands = findDisplaceCandidates(state, localPlayer, def.id);
      const mustDisplace = isApexDisplaceCard(def);
      const hasNormal = !mustDisplace && Boolean(findValidHostUids(state, localPlayer, def.id));
      if ((mustDisplace || !hasNormal) && cands.length > 0) {
        displaceUid = cands[0].uid;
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
      displaceUid,
    });
  }

  function togglePlantInMana(uid: string) {
    if (intent?.kind !== 'pay_mana') return;
    const unit = me.board.find(u => u.uid === uid);
    if (!unit || unit.stressed || unit.exerted || unit.parasiteFor || isFodderUnit(unit)) return;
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
        displaceUid: intent.displaceUid,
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

    // Special Hand-Selection Intents (Dual Pitch Peat/Fodder, Evolution Rummage, or Mara Epoch I Cycle)
    if (intent?.kind === 'wasteland_pitch') {
      sfx.brassClick();
      setIntent({ kind: 'wasteland_pitch', selectedHandIndex: handIndex });
      return;
    }
    if (intent?.kind === 'evolution_rummage') {
      runAction({ type: 'EVOLUTION_RUMMAGE', player: localPlayer, discardHandIndex: handIndex });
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
        def.kind === 'Prey'
      );
    }
    if (intent.kind === 'ability_target') {
      if (intent.sourceDefId === 'venus_flytrap' || intent.sourceDefId === 'archerfish') {
        return (
          unit.owner === oppId &&
          !unit.stressed &&
          !unit.parasiteFor &&
          !unit.faceDown &&
          unit.location.zone === 'niche' &&
          def.kind === 'Prey'
        );
      }
      return unit.owner === oppId && !unit.parasiteFor && unit.location.zone !== 'home';
    }
    if (intent.kind === 'force_target') {
      if (intent.defId === 'flash_heat' || intent.defId === 'wildfire_regrowth') {
        return unit.owner === localPlayer && !unit.isWasteland && def.kind === 'Plant' && !unit.stressed;
      }
      if (intent.defId === 'scorching_drought' || intent.defId === 'snap_freeze') {
        return unit.owner === oppId && !unit.isWasteland && def.kind === 'Plant' && !unit.stressed;
      }
      if (intent.defId === 'riptide_shift') {
        // v0.14 Aquatic Succession + Unanchored-Only Bounce Guardrail:
        // Recall ANY contesting creature in a Niche OR Bounce an UNANCHORED Sheltered friendly Creature to hand!
        if (unit.stressed || unit.parasiteFor || unit.isWasteland) return false;
        if (def.kind !== 'Prey' && def.kind !== 'Predator') return false;
        if (unit.location.zone === 'niche') return true;
        return unit.owner === localPlayer && unit.location.zone === 'home' && canBounceUnit(state, localPlayer, unit.uid);
      }
      if (intent.defId === 'crushing_depth') {
        // v0.14 Umbral Wounded-Finisher: can hit already-Stressed rival Creatures for Double-Stress Natural Death -> Fodder!
        return (
          unit.owner === oppId &&
          !unit.isWasteland &&
          !unit.parasiteFor &&
          unit.location.zone === 'home' &&
          (def.kind !== 'Plant' || !unit.stressed)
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
      u.defId === 'archerfish'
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
        hostPreview={candidateHostUids.has(u.uid) ? (hoveredIsParasite ? 'parasite' : 'dock') : null}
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
    <div className={`tabletop-viewport ${weatherClass} ${turnHandoverFlash ? 'is-turn-handover' : ''} ${isFastAnim ? 'is-fast-anim' : ''}`}>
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
          <button
            type="button"
            id="btn-toggle-anim-speed"
            className={`dock-btn ${animSpeed !== 1 ? 'dock-btn-gold' : ''}`}
            onClick={cycleAnimSpeed}
            title={`Animation Speed: ${animSpeed}× — click to cycle 0.5× (Relaxed) → 1× (Standard) → 1.5× (Brisk) → 2.5× (Turbo)`}
          >
            {animSpeed === 0.5 ? '🐢 0.5×' : animSpeed === 1 ? '1×' : animSpeed === 1.5 ? '1.5×' : '⚡ 2.5×'}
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
              {state.activeWeather.map((w, idx) => {
                const fadesTonight = !w.lingeredTonight && (Boolean(w.lingering) || w.activeAtDawn || Boolean(state.forecastWeather));
                const badgeText = w.lingeredTonight
                  ? 'LINGERING'
                  : w.lingering
                    ? 'LINGERING · FADES'
                    : fadesTonight
                      ? 'FADES DUSK'
                      : 'NEW';
                const badgeTitle = w.lingeredTonight
                  ? 'Lingering — skips tonight’s fade (Forecast waits); always fades next Dusk.'
                  : w.lingering
                    ? 'Lingering — always fades after tonight’s Dusk and cannot Linger again.'
                    : fadesTonight
                      ? state.forecastWeather
                        ? `Fades after Dusk as Forecast (${state.forecastWeather.name}) rolls in at Dawn.`
                        : 'Active since Dawn — fades after tonight’s Dusk.'
                      : 'Fresh Weather — stays through tonight’s Dusk, then fades next Dusk.';
                return (
                <div
                  key={`${w.defId}-${idx}`}
                  className="weather-emblem"
                  onMouseEnter={e => {
                    const def = cardDef(w.defId);
                    setSideExplainer({
                      anchorRect: e.currentTarget.getBoundingClientRect(),
                      preferredSide: 'right',
                      headerTitle: def.name,
                      headerSubtitle: `Active Weather · ${badgeText}`,
                      entries: [
                        { key: `weather-rule-${w.defId}`, label: 'Active Climate', tone: 'kw' as const, text: `${def.rulesText} (${badgeTitle})` },
                        ...extractGlossaryEntries(w.defId, undefined, state),
                      ].slice(0, 4),
                    });
                  }}
                  onMouseLeave={() => setSideExplainer(null)}
                >
                  <span className="weather-icon">
                    {w.defId === 'polar_blizzard' ? '❄' : w.defId === 'monsoon_flood' ? '🌧' : '☀'}
                  </span>
                  <span>{w.name}</span>
                  <span className="weather-turns-pill" title={badgeTitle}>
                    {badgeText}
                  </span>
                </div>
                );
              })}
              {state.forecastWeather && (
                <div
                  className="weather-emblem is-forecast"
                  style={{ borderStyle: 'dashed', opacity: 0.9 }}
                  onMouseEnter={e => {
                    const fw = state.forecastWeather!;
                    const def = cardDef(fw.defId);
                    const heldByLinger = Boolean(state.activeWeather[0]?.lingeredTonight);
                    setSideExplainer({
                      anchorRect: e.currentTarget.getBoundingClientRect(),
                      preferredSide: 'right',
                      headerTitle: def.name,
                      headerSubtitle: heldByLinger ? 'Incoming Forecast · Delayed by Lingering' : 'Incoming Forecast → Next Dawn (1 Gen)',
                      entries: [
                        {
                          key: `forecast-rule-${fw.defId}`,
                          label: heldByLinger ? 'Waiting in Line' : 'Rolls In Next Dawn',
                          tone: 'info' as const,
                          text: heldByLinger
                            ? `Active Weather is Lingering tonight — this Forecast waits 1 extra Generation, then rolls in for 1 full Generation: ${def.rulesText}`
                            : `Queued behind active Weather. Rolls in at next Dawn for 1 full Generation (fades after that Dusk): ${def.rulesText}`,
                        },
                      ],
                    });
                  }}
                  onMouseLeave={() => setSideExplainer(null)}
                >
                  <span className="weather-icon">🌤</span>
                  <span>Forecast: {state.forecastWeather.name}</span>
                </div>
              )}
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
              newlyDockedUids={newlyDockedUids}
              snappedHostUids={snappedHostUids}
              regrownHostUids={regrownHostUids}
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
                      boardSide="opponent"
                      variant="flora"
                      targetable={targetable}
                      highlightSocket={candidateHostUids.has(u.uid)}
                      hostPreview={candidateHostUids.has(u.uid) ? (hoveredIsParasite ? 'parasite' : 'dock') : null}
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
                  const hiddenAmbush = Boolean(u.faceDown);
                  return (
                    <CardFrame
                      key={u.uid}
                      defId={u.defId}
                      boardUnit={u}
                      gameState={state}
                      boardSide="opponent"
                      hideIdentity={hiddenAmbush}
                      variant="fauna"
                      targetable={targetable}
                      highlightSocket={!hiddenAmbush && candidateHostUids.has(u.uid)}
                      hostPreview={!hiddenAmbush && candidateHostUids.has(u.uid) ? (hoveredIsParasite ? 'parasite' : 'dock') : null}
                      animClass={animMap[u.uid]}
                      onClick={targetable ? () => handleBoardUnitClick(u) : undefined}
                      onInspect={hiddenAmbush ? undefined : () => setPinnedInspect({ defId: u.defId, boardUnit: u })}
                      onHoverUnit={hiddenAmbush ? undefined : setHoverPreview}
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
                  const hiddenAmbush = Boolean(u.faceDown);
                  return (
                    <CardFrame
                      key={u.uid}
                      defId={u.defId}
                      boardUnit={u}
                      gameState={state}
                      boardSide="opponent"
                      hideIdentity={hiddenAmbush}
                      variant="fauna"
                      targetable={targetable}
                      animClass={animMap[u.uid]}
                      onClick={targetable ? () => handleBoardUnitClick(u) : undefined}
                      onInspect={hiddenAmbush ? undefined : () => setPinnedInspect({ defId: u.defId, boardUnit: u })}
                      onHoverUnit={hiddenAmbush ? undefined : setHoverPreview}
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

              {!intent && isMyTurn && state.phase === 'daylight' && me.pendingEvolutionRummage && !activeDuskReport && !activeEvolution && (
                <div className="horizon-toast toast-rummage" id="banner-evolution-rummage">
                  <span className="toast-msg">
                    ✦ <strong>Evolution Surge!</strong> Free Rummage: pitch 1 card from hand &amp; draw 1 from your newly evolved Library
                  </span>
                  <div className="toast-actions">
                    <button
                      type="button"
                      id="btn-start-rummage"
                      className="toast-btn btn-accent"
                      onClick={() => {
                        sfx.brassClick();
                        setIntent({ kind: 'evolution_rummage' });
                      }}
                    >
                      Rummage 1 Card
                    </button>
                    <button
                      type="button"
                      id="btn-skip-rummage"
                      className="toast-btn"
                      onClick={() =>
                        runAction({ type: 'EVOLUTION_RUMMAGE', player: localPlayer, discardHandIndex: null })
                      }
                    >
                      Keep Hand
                    </button>
                  </div>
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
                    {intent.kind === 'wasteland_pitch' &&
                      (intent.selectedHandIndex === undefined ? (
                        <>
                          Click any card in your hand to pitch face-down as <strong>Peat (+1E · 0S)</strong> or{' '}
                          <strong>Fodder (0E · 1◇ Socket)</strong>
                        </>
                      ) : (
                        <>
                          Pitch <strong>{cardDef(me.hand[intent.selectedHandIndex]).name}</strong> face-down as:
                        </>
                      ))}
                    {intent.kind === 'evolution_rummage' && (
                      <>
                        ✦ <strong>Evolution Rummage:</strong> Click any card in your hand to pitch &amp; draw 1 fresh card from your evolved Library (free!)
                      </>
                    )}
                    {intent.kind === 'bio_mara_cycle' && (
                      <><strong>Abyssal Recon:</strong> Click any card in your hand to cycle (discard 1, draw 1)</>
                    )}
                    {intent.kind === 'force_target' && (
                      <>
                        {intent.defId === 'scorching_drought' ? (
                          <><strong>Scorching Drought</strong> — click a rival Plant to Parch (Stresses immediately if Exerted)!</>
                        ) : intent.defId === 'snap_freeze' ? (
                          <><strong>Snap Freeze</strong> — click a rival Healthy Plant to Parch!</>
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
                        : intent.sourceDefId === 'archerfish'
                          ? <>Archerfish Water Jet (-1 Forage this Dusk) — click an Exposed rival Prey</>
                          : <>Venom Strike (+1 Bio) — click an opponent&apos;s Exposed creature</>
                    )}
                    {intent.kind === 'bio_aris_burn' && <>Burn-Botany — click one of your Healthy Plants (+1A Energy)</>}
                    {intent.kind === 'bio_bramble_reclaim' && <>Reclaim Soil — click one of your face-down Peat or Fodder to sprout a Verdant Canopy Sprout!</>}
                    {intent.kind === 'bio_linnea_hardy' && <>Frost-Braced Stock — click one of your Healthy Prey to grant Braced 2 this Gen!</>}
                    {intent.kind === 'bio_mara_shift' &&
                      (!intent.selectedUid
                        ? 'Click one of your Drifting or Ambushing creatures to shift'
                        : 'Choose destination:')}
                  </span>

                  <div className="toast-actions">
                    {intent.kind === 'wasteland_pitch' && intent.selectedHandIndex !== undefined && (
                      <>
                        <button
                          type="button"
                          id="btn-pitch-peat"
                          className="toast-btn btn-accent"
                          onClick={() =>
                            runAction({
                              type: 'PLAY_WASTELAND',
                              player: localPlayer,
                              handIndex: intent.selectedHandIndex!,
                              pitchKind: 'peat',
                            })
                          }
                        >
                          ◆ Peat (+1E · 0S)
                        </button>
                        <button
                          type="button"
                          id="btn-pitch-fodder"
                          className="toast-btn btn-fodder"
                          onClick={() =>
                            runAction({
                              type: 'PLAY_WASTELAND',
                              player: localPlayer,
                              handIndex: intent.selectedHandIndex!,
                              pitchKind: 'fodder',
                            })
                          }
                        >
                          ◇ Fodder (0E · 1◇ Socket)
                        </button>
                      </>
                    )}
                    {intent.kind === 'evolution_rummage' && (
                      <button
                        type="button"
                        className="toast-btn"
                        onClick={() =>
                          runAction({ type: 'EVOLUTION_RUMMAGE', player: localPlayer, discardHandIndex: null })
                        }
                      >
                        Keep Hand
                      </button>
                    )}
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
                <div
                  className={`horizon-niches-pair ${
                    state.activeNiches.length === 1
                      ? 'has-1-niche'
                      : state.activeNiches.length >= 3
                        ? 'has-3-niches'
                        : ''
                  }`}
                >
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

                        <div
                          className="niche-plaque-top"
                          onMouseEnter={e => {
                            const entries = extractNicheExplainerEntries(nid, undefined, state);
                            setSideExplainer({
                              anchorRect: e.currentTarget.getBoundingClientRect(),
                              preferredSide: 'right',
                              headerTitle: niche.name,
                              headerSubtitle: niche.isConstructed
                                ? 'Constructed Niche'
                                : `Epoch ${['I', 'II', 'III'][niche.epoch - 1]} Niche`,
                              entries,
                            });
                          }}
                          onMouseLeave={() => setSideExplainer(null)}
                        >
                          <div className="niche-plaque-titles">
                            <strong className="font-display niche-plaque-name">
                              {niche.name}
                              {niche.isConstructed && <span className="niche-constructed-tag">BEAVER DAM</span>}
                            </strong>
                            <span className="niche-plaque-bounty">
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
                            const canPlace = canPlaceContest || canPlaceAmbush;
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
                              <div
                                key={slot.id}
                                role="button"
                                tabIndex={canPlace ? 0 : -1}
                                aria-disabled={!canPlace}
                                data-niche-slot={`${nid}:${slot.id}`}
                                className={`niche-slot-pill ${canPlace ? 'can-place' : ''} ${canPlaceAmbush ? 'can-ambush' : ''} ${isLocked ? 'is-locked' : ''} ${slotFrozen ? 'is-frozen-slot' : ''} ${isRecentClaim ? 'is-recent-claim' : ''}`}
                                onMouseEnter={e => {
                                  const entries = extractNicheExplainerEntries(nid, slot, state);
                                  setSideExplainer({
                                    anchorRect: e.currentTarget.getBoundingClientRect(),
                                    preferredSide: 'right',
                                    headerTitle: niche.name,
                                    headerSubtitle: `${slot.label} · ${slot.role}`,
                                    entries,
                                  });
                                }}
                                onMouseLeave={() => setSideExplainer(null)}
                                onClick={e => {
                                  if (!canPlace) return;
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
                                      {canPlaceAmbush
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
                                      const lurkKindCls = hide
                                        ? d.kind === 'Predator'
                                          ? 'is-lurk-predator'
                                          : 'is-lurk-prey'
                                        : '';
                                      return (
                                        <span
                                          key={u.uid}
                                          className={`occ-token ${u.owner === localPlayer ? 'mine' : 'theirs'} ${u.faceDown ? 'lurk' : ''} ${lurkKindCls} ${bd?.overwhelmed ? 'is-hunted-preview' : ''} ${animMap[u.uid] === 'anim-contest' || animMap[u.uid] === 'anim-enter' ? 'anim-token-pop' : ''}`}
                                          title={
                                            hide
                                              ? `Hidden Rival ${d.kind} Ambush — tethered on Rival's board; stress its Host to snap it before Dusk!`
                                              : undefined
                                          }
                                          onMouseEnter={e => {
                                            e.stopPropagation();
                                            setSideExplainer(null);
                                            if (!hide) setHoverPreview({ defId: u.defId, boardUnit: u });
                                          }}
                                          onMouseLeave={() => setHoverPreview(null)}
                                        >
                                          <img
                                            src={hide ? '/art/ui/lurk_card_back.webp' : `/art/cards/${u.defId}.webp`}
                                            alt={hide ? `Hidden ${d.kind} Ambush` : d.name}
                                            className="slot-mini-art"
                                          />
                                          <span>
                                            {hide
                                              ? d.kind === 'Predator'
                                                ? '? Pred'
                                                : '? Prey'
                                              : d.kind === 'Prey'
                                                ? preyLabel
                                                : `T${(d.threat ?? 0) + u.tempThreat}`}
                                          </span>
                                        </span>
                                      );
                                    })
                                  )}
                                </div>
                              </div>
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
                    {intent.mode === 'creature' && payManaDisplaceCandidates.length > 0 && (
                      <button
                        type="button"
                        id="btn-toggle-displace"
                        className={`toast-btn ${intent.displaceUid ? 'btn-accent' : ''}`}
                        onClick={() => {
                          sfx.brassClick();
                          if (!intent.displaceUid) {
                            setIntent({ ...intent, displaceUid: payManaDisplaceCandidates[0].uid });
                          } else {
                            const curIdx = payManaDisplaceCandidates.findIndex(u => u.uid === intent.displaceUid);
                            const next = payManaDisplaceCandidates[curIdx + 1];
                            if (next) setIntent({ ...intent, displaceUid: next.uid });
                            else if (payManaHasNormalSocket) setIntent({ ...intent, displaceUid: undefined });
                            else setIntent({ ...intent, displaceUid: payManaDisplaceCandidates[0].uid });
                          }
                        }}
                        title="Displace: Decompose a friendly creature of the same kind at Home to free its sockets (still requires any remaining open socket)"
                      >
                        {intent.displaceUid
                          ? `✓ Displace ${cardDef(me.board.find(u => u.uid === intent.displaceUid)?.defId ?? payManaDisplaceCandidates[0].defId).name}`
                          : `Displace ${cardDef(payManaDisplaceCandidates[0].defId).name}`}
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
                  data-float-tray="my"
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
                  const manaToggleable = isPayMode && !u.stressed && !u.exerted && !u.parasiteFor && !isFodderUnit(u);
                  const manaSelected = isPayMode && intent.plantUids.includes(u.uid);
                  return (
                    <CardFrame
                      key={u.uid}
                      defId={u.defId}
                      boardUnit={u}
                      gameState={state}
                      variant="flora"
                      targetable={targetable}
                      manaSelected={manaSelected}
                      manaToggleable={manaToggleable}
                      highlightSocket={candidateHostUids.has(u.uid)}
                      hostPreview={candidateHostUids.has(u.uid) ? (hoveredIsParasite ? 'parasite' : 'dock') : null}
                      animClass={animMap[u.uid]}
                      onClick={
                        manaToggleable
                          ? () => togglePlantInMana(u.uid)
                          : targetable
                            ? () => handleBoardUnitClick(u)
                            : undefined
                      }
                      onInspect={() => setPinnedInspect({ defId: u.defId, boardUnit: u })}
                      onHoverUnit={setHoverPreview}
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
                    title="Pitch any card from hand face-down (1/Gen) as Peat (+1 Colorless Energy, 0 Sockets) or Fodder (0 Energy, 1 Neutral ◇ Food Socket)"
                  >
                    <span className="soil-plus">◆◇</span>
                    <span className="soil-title">
                      {intent?.kind === 'wasteland_pitch' ? 'Pick Card…' : 'Pitch Flora'}
                    </span>
                    <span className="soil-sub">Peat / Fodder</span>
                  </button>
                )}
              </div>
            </div>

            {/* ROW 8: FANNED ARCED INTERACTIVE HAND */}
            <div
              className={`hand-fan-dock ${intent?.kind === 'pay_mana' ? 'is-pay-mana-active' : ''}`}
              onMouseLeave={() => setHoveredHand(null)}
            >
              {me.hand.length === 0 ? (
                <div className="hand-empty-pill">Hand Empty — Pass to resolve Dusk &amp; draw next Dawn</div>
              ) : (
                <div className="hand-fan-arc">
                  {me.hand.map((defId, idx) => {
                    const def = cardDef(defId);
                    const check = canPlayCard(state, localPlayer, idx);
                    const canAmbush = def.keywords.includes('Ambush') && canAmbushFromHand(state, localPlayer, idx).ok;
                    const isPitchTarget =
                      intent?.kind === 'wasteland_pitch' ||
                      intent?.kind === 'evolution_rummage' ||
                      intent?.kind === 'bio_mara_cycle';
                    const isPitchSelected =
                      intent?.kind === 'wasteland_pitch' && intent.selectedHandIndex === idx;
                    const isManaSelectedCard = (intent?.kind === 'pay_mana' && intent.handIndex === idx) || isPitchSelected;
                    const isPlayableNow = isMyTurn && state.phase === 'daylight' && (check.ok || canAmbush || isPitchTarget);
                    const total = me.hand.length;
                    const mid = (total - 1) / 2;
                    const offset = idx - mid;
                    const angle = offset * (total > 5 ? 2.5 : 3.4);
                    const dropY = Math.abs(offset) * Math.abs(offset) * 2.2;

                    return (
                      <div
                        key={`${defId}-${idx}`}
                        data-hand-slot={idx}
                        className={`hand-fan-slot ${isPlayableNow ? 'is-playable' : ''} ${isPitchTarget ? 'is-pitch-target' : ''} ${isManaSelectedCard ? 'is-mana-paying' : ''}`}
                        style={
                          {
                            '--fan-rot': `${angle}deg`,
                            '--fan-y': `${dropY}px`,
                            zIndex: isManaSelectedCard ? 30 : idx + 1,
                          } as React.CSSProperties
                        }
                        onMouseEnter={e => {
                          const r = e.currentTarget.getBoundingClientRect();
                          // Account for the hand card's smooth hover lift & magnified width (~200px)
                          const liftedRect = new DOMRect(
                            r.left - 46,
                            Math.max(16, r.top - 64),
                            r.width + 92,
                            r.height + 24
                          );
                          setHoveredHand({ defId, anchorRect: liftedRect });
                          sfx.hoverWhisper();
                        }}
                        onMouseLeave={() => setHoveredHand(null)}
                      >
                        <div className="hand-card-scaler">
                          <CardFrame
                            defId={defId}
                            playable={isPlayableNow}
                            selected={isManaSelectedCard}
                            disabledReason={
                              isPitchTarget
                                ? intent?.kind === 'wasteland_pitch'
                                  ? 'Click to pitch as Peat / Fodder'
                                  : intent?.kind === 'evolution_rummage'
                                    ? 'Click to Rummage (+1 evolved draw)'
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
                ownerKey="opp"
                drawCount={opp.drawPile.length}
                discardCount={opp.discardPile.length}
                epoch={opp.epoch}
                compact
                isShuffling={oppDeckShuffling}
                onClickDiscard={() => {
                  sfx.brassClick();
                  setPileInspect({ owner: 'opp', kind: 'discard' });
                }}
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
                ownerKey="my"
                drawCount={me.drawPile.length}
                discardCount={me.discardPile.length}
                epoch={me.epoch}
                isShuffling={myDeckShuffling}
                onClickDraw={() => {
                  sfx.brassClick();
                  setPileInspect({ owner: 'my', kind: 'draw' });
                }}
                onClickDiscard={() => {
                  sfx.brassClick();
                  setPileInspect({ owner: 'my', kind: 'discard' });
                }}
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

        {/* DYNAMIC SIDE-DOCKED OBJECT EXPLAINER (HAND CARDS, NICHES, SLOTS, WEATHER, PILE DRAWER) */}
        {!hoverPreview && !pinnedInspect && !activeDuskReport && (
          <AnchoredExplainer
            anchorRect={
              sideExplainer
                ? sideExplainer.anchorRect
                : hoveredHand
                  ? hoveredHand.anchorRect
                  : null
            }
            entries={
              sideExplainer
                ? sideExplainer.entries
                : hoveredHand
                  ? extractGlossaryEntries(hoveredHand.defId, undefined, state)
                  : []
            }
            preferredSide={sideExplainer?.preferredSide ?? 'right'}
            headerTitle={sideExplainer?.headerTitle}
            headerSubtitle={sideExplainer?.headerSubtitle}
          />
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
        {phaseBanner && !activeDuskReport && !activeEvolution && (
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
            initialSpeed={animSpeed}
            onChangeSpeed={updateAnimSpeed}
            onClose={() => handleCloseDuskTheatre(activeDuskReport)}
          />
        )}

        {/* FLAGSHIP EPOCH EVOLUTION CEREMONY (GEN 3 -> EPOCH II · GEN 6 -> EPOCH III) */}
        {activeEvolution && !activeDuskReport && (
          <EvolutionCeremony
            biologistId={me.biologistId}
            epoch={activeEvolution.epoch}
            dawn={activeEvolution.dawn}
            animSpeed={animSpeed}
            onTriggerDeckRiffle={() => triggerDeckRiffle('my', false)}
            onComplete={() => {
              const dawnCopy = activeEvolution.dawn;
              setActiveEvolution(null);
              triggerDawnChoreography(dawnCopy, true);
            }}
          />
        )}

        {/* CLICKABLE DRAW PILE (SORTED/ANONYMIZED) & DISCARD PILE INSPECTOR DRAWER */}
        {pileInspect && (() => {
          const targetPlayer = pileInspect.owner === 'my' ? me : opp;
          const isDraw = pileInspect.kind === 'draw';
          const rawCards = isDraw ? targetPlayer.drawPile : [...targetPlayer.discardPile].reverse();
          // Always sort Draw Pile by (tier, manaCost, name) so exact shuffled draw order is never leaked!
          const displayCards = isDraw
            ? [...rawCards].sort((a, b) => {
                const da = CARDS[a];
                const db = CARDS[b];
                return (da?.tier ?? 1) - (db?.tier ?? 1) || (da?.manaCost ?? 0) - (db?.manaCost ?? 0) || (da?.name ?? a).localeCompare(db?.name ?? b);
              })
            : rawCards;
          const title = isDraw
            ? `${pileInspect.owner === 'my' ? 'Your' : opp.name + "'s"} Draw Library (${displayCards.length})`
            : `${pileInspect.owner === 'my' ? 'Your' : opp.name + "'s"} Discard Pile (${displayCards.length})`;
          const subtitle = isDraw
            ? 'Sorted by Pack & Energy Cost (shuffled draw order hidden)'
            : 'Most recently played / decomposed cards first';
          return (
            <div
              className="folio-backdrop"
              id="pile-inspect-modal"
              role="dialog"
              aria-modal="true"
              aria-label={title}
              onClick={() => setPileInspect(null)}
            >
              <div className="folio-modal pile-drawer-modal" onClick={e => e.stopPropagation()}>
                <header className="pile-drawer-head">
                  <div>
                    <span className="folio-eyebrow">
                      {isDraw ? `EPOCH ${targetPlayer.epoch === 1 ? 'I' : targetPlayer.epoch === 2 ? 'II' : 'III'} LIBRARY` : 'DECOMPOSED & CAST'}
                    </span>
                    <h2 className="font-display folio-title" style={{ margin: '2px 0 0' }}>{title}</h2>
                    <p className="pile-drawer-sub">{subtitle}</p>
                  </div>
                  <button
                    type="button"
                    id="btn-close-pile-drawer"
                    className="folio-btn"
                    onClick={() => {
                      sfx.brassClick();
                      setPileInspect(null);
                    }}
                  >
                    ✕ Close
                  </button>
                </header>
                {displayCards.length === 0 ? (
                  <div className="pile-drawer-empty">
                    {isDraw
                      ? 'Draw Library is empty — next draw will reshuffle your Discard Pile!'
                      : 'No cards in Discard Pile yet.'}
                  </div>
                ) : (
                  <div className="pile-drawer-grid" onMouseLeave={() => setSideExplainer(null)}>
                    {displayCards.map((defId, i) => (
                      <div key={`${defId}-${i}`} className="pile-drawer-card-wrap">
                        <CardFrame
                          defId={defId}
                          variant="full"
                          onHoverUnit={payload => {
                            if (!payload?.anchorRect) {
                              setSideExplainer(null);
                              return;
                            }
                            const entries = extractGlossaryEntries(payload.defId, undefined, state);
                            setSideExplainer(
                              entries.length > 0
                                ? { anchorRect: payload.anchorRect, entries, preferredSide: 'right' }
                                : null
                            );
                          }}
                          onInspect={() => {
                            setSideExplainer(null);
                            setPileInspect(null);
                            setPinnedInspect({ defId });
                          }}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* UNIFIED GPU-ACCELERATED TABLETOP FLIGHT LAYER (DEALS, RESHUFFLES, PLAYS, NICHES, ENERGY ORBS) */}
        <TabletopFlightLayer flights={flights} />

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
                  <img
                    src={`/art/biologists/${me.biologistId}_e${me.epoch}.webp`}
                    alt={me.name}
                    style={{ objectPosition: '50% 22%' }}
                  />
                  <span className="victory-bio-score">{myBiomass} BIO</span>
                </div>
                <span className="victory-vs-mark">VS</span>
                <div className={`victory-bio-seal ${state.winner === oppId ? 'is-winner' : ''}`}>
                  <img
                    src={`/art/biologists/${opp.biologistId}_e${opp.epoch}.webp`}
                    alt={opp.name}
                    style={{ objectPosition: '50% 22%' }}
                  />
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
            setReportToast(
              info.queuedOffline
                ? `☁ Queued offline (${info.reportId}) — auto-syncs when online`
                : `✓ Saved ${info.reportId}${info.bytes > 0 ? ` (${(info.bytes / 1024).toFixed(1)} KB game file)` : ''}`
            );
            window.setTimeout(() => setReportToast(null), 3500);
          }}
        />
      </div>
    </div>
  );
}
