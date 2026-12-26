import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BIOLOGISTS, NICHES } from '../engine/cards';
import {
  canCommitToSlot,
  canPlayCard,
  cardDef,
  evaluateNiche,
  getAvailableMana,
  getPlayerBiomass,
  getSlotOccupants,
  otherPlayer,
} from '../engine/engine';
import type { ActionEvent, BoardOrganism, DuskReport, GameAction, GameState, PlayerId } from '../engine/types';
import { sfx } from '../services/sfx';
import { CardFrame } from './CardFrame';
import { DuskTheatre } from './DuskTheatre';
import {
  BiologistMedallion,
  computeUnfedWarningUids,
  DeckStackProp,
  PhaseDial,
} from './TabletopHud';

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
  onSwitchSoloBiologist?: (bio: 'aris' | 'mara') => void;
  onRecapActiveChange?: (active: boolean) => void;
}

type PendingIntent =
  | null
  | { kind: 'contest'; creatureUid: string; useLurk: boolean }
  | { kind: 'force_target'; handIndex: number; defId: string; altExertUid?: string }
  | { kind: 'ability_target'; sourceUid: string }
  | { kind: 'bio_aris_burn' }
  | { kind: 'bio_mara_shift'; selectedUid?: string };

interface BoardSnap {
  stressed: boolean;
  exerted: boolean;
  locKey: string;
}

function boardLocKey(u: BoardOrganism): string {
  if (u.location.zone === 'niche') return `niche:${u.location.nicheId}:${u.location.slotId}:${u.faceDown ? 'L' : 'F'}`;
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
  const [driftPicks, setDriftPicks] = useState<Record<string, { nicheId: string; slotId: string }>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [hoverPreview, setHoverPreview] = useState<{ defId: string; boardUnit?: BoardOrganism } | null>(null);
  const [pinnedInspect, setPinnedInspect] = useState<{ defId: string; boardUnit?: BoardOrganism } | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [muted, setMuted] = useState(() => sfx.isMuted());
  const [phaseBanner, setPhaseBanner] = useState<{ title: string; sub: string } | null>(null);

  // Action Spotlight & Board Micro-Animations
  const [spotlight, setSpotlight] = useState<ActionEvent | null>(null);
  const [animMap, setAnimMap] = useState<Record<string, string>>({});
  const [pulsingSlotKey, setPulsingSlotKey] = useState<string | null>(null);

  // Dusk Resolution Theatre
  const [activeDuskReport, setActiveDuskReport] = useState<DuskReport | null>(null);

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
  const myMana = getAvailableMana(me);
  const oppMana = getAvailableMana(opp);

  // Split both ecosystems spatially into 3 distinct trophic tiers: Flora Bed, Prey Line, Predator Frontline
  const myPlants = useMemo(() => me.board.filter(u => cardDef(u.defId).kind === 'Plant'), [me.board]);
  const myPrey = useMemo(() => me.board.filter(u => cardDef(u.defId).kind === 'Prey'), [me.board]);
  const myPredators = useMemo(() => me.board.filter(u => cardDef(u.defId).kind === 'Predator'), [me.board]);
  const myFauna = useMemo(() => [...myPredators, ...myPrey], [myPredators, myPrey]);

  const oppPlants = useMemo(() => opp.board.filter(u => cardDef(u.defId).kind === 'Plant'), [opp.board]);
  const oppPrey = useMemo(() => opp.board.filter(u => cardDef(u.defId).kind === 'Prey'), [opp.board]);
  const oppPredators = useMemo(() => opp.board.filter(u => cardDef(u.defId).kind === 'Predator'), [opp.board]);

  const myUnfed = useMemo(() => computeUnfedWarningUids(state, localPlayer), [state, localPlayer]);
  const oppUnfed = useMemo(() => computeUnfedWarningUids(state, oppId), [state, oppId]);

  const myDrifters = useMemo(
    () => me.board.filter(u => !u.stressed && u.location.zone === 'drift'),
    [me.board]
  );

  const allDrifters = useMemo(
    () => [...me.board, ...opp.board].filter(u => !u.stressed && u.location.zone === 'drift'),
    [me.board, opp.board]
  );

  // Notify parent when Dusk Theatre is open (so Solo AI pauses until player finishes watching Dusk)
  useEffect(() => {
    onRecapActiveChange?.(Boolean(activeDuskReport));
  }, [activeDuskReport, onRecapActiveChange]);

  // Reset tracking cleanly when starting a brand new match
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

  // Open Dusk Resolution Theatre whenever a new Generation completes Dusk & Census
  useEffect(() => {
    const rep = state.lastDuskReport;
    if (rep && rep.generation > seenDuskGenRef.current) {
      seenDuskGenRef.current = rep.generation;
      setIntent(null);
      setSpotlight(null);
      setActiveDuskReport(rep);
    }
  }, [state.lastDuskReport]);

  // Watch ActionEvents + Board Diffs to trigger Action Spotlight & tactile card animations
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

      // Play SFX for rival actions (local actions already triggered click/slide SFX in runAction)
      if (evt.player !== localPlayer) {
        if (evt.stressedUids && evt.stressedUids.length > 0) sfx.stressCrack();
        else if (evt.kind === 'play_plant' || evt.kind === 'play_barren_soil' || evt.kind === 'contest_niche') sfx.woodThud();
        else if (evt.kind === 'play_creature' || evt.kind === 'cast_force') sfx.cardSlide();
        else if (evt.kind === 'lurk' || evt.kind === 'drift') sfx.cardFlip();
        else sfx.brassClick();
      } else if (evt.stressedUids && evt.stressedUids.length > 0) {
        sfx.stressCrack();
      }

      if (evt.nicheId && evt.slotId) {
        setPulsingSlotKey(`${evt.nicheId}:${evt.slotId}`);
        window.setTimeout(() => setPulsingSlotKey(null), 1100);
      }

      // Show Action Spotlight for all Rival actions and key local actions (skipping dawn_advance while recap open)
      const isRival = evt.player !== localPlayer;
      const shouldShowSpotlight =
        isRival ||
        evt.kind === 'cast_force' ||
        evt.kind === 'ability' ||
        evt.kind === 'biologist' ||
        evt.kind === 'hard_pass' ||
        evt.kind === 'lurk' ||
        evt.kind === 'drift';

      if (shouldShowSpotlight && !(state.lastDuskReport && state.lastDuskReport.generation > seenDuskGenRef.current)) {
        setSpotlight(evt);
        if (spotlightTimerRef.current) window.clearTimeout(spotlightTimerRef.current);
        spotlightTimerRef.current = window.setTimeout(() => setSpotlight(null), isRival ? 1550 : 1000);
      }
    }
  }, [state, localPlayer]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (spotlightTimerRef.current) window.clearTimeout(spotlightTimerRef.current);
      if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    };
  }, []);

  // Phase & Generation banner transitions + subtle chime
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

    if (!isInitial && !activeDuskReport && state.phase !== 'dawn_choice') {
      sfx.phaseChime();
      const title =
        state.phase === 'dusk_drift'
          ? `GENERATION ${state.generation} · DUSK CURRENTS`
          : `GENERATION ${state.generation} · DAYLIGHT`;
      const sub =
        state.phase === 'dusk_drift'
          ? 'Drop Drifting Organisms Into Contested Niches'
          : state.generation === 2
            ? 'Value Niches Unlocked Across the Horizon'
            : state.generation === 6
              ? 'Apex Biomass Niches Unlocked · Race to 25!'
              : `Initiative: ${state.players[state.initiative].name}`;
      setPhaseBanner({ title, sub });
      const timer = window.setTimeout(() => setPhaseBanner(null), 1650);
      return () => window.clearTimeout(timer);
    }
  }, [state.generation, state.phase, state.winner, state.initiative, state.players, localPlayer, activeDuskReport]);

  // Subtle weather tabletop tint
  const weatherClass = useMemo(() => {
    const ids = state.activeWeather.map(w => w.defId);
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
      if (action.type === 'PLAY_PLANT' || action.type === 'PLAY_BARREN_SOIL') sfx.woodThud();
      else if (action.type === 'PLAY_CREATURE' || action.type === 'CAST_FORCE') sfx.cardSlide();
      else if (action.type === 'CONTEST_NICHE') sfx.woodThud();
      else if (action.type === 'HARD_PASS') sfx.brassClick();
      else sfx.brassClick();
      onDispatch(action);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  }

  function handleHandCardClick(handIndex: number) {
    if (!isMyTurn || state.phase !== 'daylight') return;
    const defId = me.hand[handIndex];
    const def = cardDef(defId);
    const check = canPlayCard(state, localPlayer, handIndex);
    if (!check.ok) {
      setErrorMsg(check.reason || 'Cannot play this card right now.');
      return;
    }

    if (def.kind === 'Plant') {
      runAction({ type: 'PLAY_PLANT', player: localPlayer, handIndex });
      return;
    }
    if (def.kind === 'Prey' || def.kind === 'Predator') {
      runAction({ type: 'PLAY_CREATURE', player: localPlayer, handIndex });
      return;
    }

    if (
      def.id === 'flash_heat' ||
      def.id === 'scorching_drought' ||
      def.id === 'riptide_shift' ||
      def.id === 'crushing_depth'
    ) {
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
      return unit.owner === localPlayer && def.kind === 'Plant' && !unit.stressed;
    }
    if (intent.kind === 'ability_target') {
      return unit.owner === oppId && !unit.stressed && unit.location.zone !== 'home';
    }
    if (intent.kind === 'force_target') {
      if (intent.defId === 'flash_heat') {
        return unit.owner === localPlayer && def.kind === 'Plant' && !unit.stressed;
      }
      if (intent.defId === 'scorching_drought') {
        return unit.owner === oppId && def.kind === 'Plant' && !unit.stressed;
      }
      if (intent.defId === 'riptide_shift') {
        return !unit.stressed && unit.location.zone === 'niche';
      }
      if (intent.defId === 'crushing_depth') {
        return unit.owner === oppId && !unit.stressed && unit.location.zone === 'home';
      }
    }
    if (intent.kind === 'bio_mara_shift' && !intent.selectedUid) {
      return unit.owner === localPlayer && !unit.stressed && (unit.location.zone === 'drift' || Boolean(unit.faceDown));
    }
    return false;
  }

  function handleBoardUnitClick(unit: BoardOrganism) {
    if (!intent) return;
    if (!isValidBoardTarget(unit)) return;

    if (intent.kind === 'bio_aris_burn') {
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
      });
    } else if (intent.kind === 'bio_mara_shift' && !intent.selectedUid) {
      sfx.brassClick();
      setIntent({ kind: 'bio_mara_shift', selectedUid: unit.uid });
    }
  }

  const contestCreature =
    intent?.kind === 'contest' ? me.board.find(u => u.uid === intent.creatureUid) : undefined;
  const contestDef = contestCreature ? cardDef(contestCreature.defId) : undefined;

  const myBioDef = BIOLOGISTS[me.biologistId];

  const canArisBurn =
    isMyTurn &&
    state.phase === 'daylight' &&
    me.biologistId === 'aris' &&
    !me.biologistStage1UsedThisGen &&
    me.board.some(u => cardDef(u.defId).kind === 'Plant' && !u.stressed);

  const canMaraShift =
    isMyTurn &&
    state.phase === 'daylight' &&
    me.biologistId === 'mara' &&
    me.successionStage >= 2 &&
    !me.biologistStage2UsedThisGen &&
    me.board.some(u => !u.stressed && (u.location.zone === 'drift' || Boolean(u.faceDown)));

  const canPlayBarrenSoil =
    isMyTurn && state.phase === 'daylight' && me.plantsPlayedThisGen < me.maxPlantsThisGen;

  const hasPlayableHandCard = useMemo(
    () =>
      isMyTurn &&
      state.phase === 'daylight' &&
      me.hand.some((_, idx) => canPlayCard(state, localPlayer, idx).ok),
    [isMyTurn, state, localPlayer, me.hand]
  );

  const hasReadyContestCreature = useMemo(
    () =>
      isMyTurn &&
      state.phase === 'daylight' &&
      state.activeNiches.length > 0 &&
      myFauna.some(
        u =>
          !u.stressed &&
          u.location.zone === 'home' &&
          ((cardDef(u.defId).forage ?? 0) > 0 || (cardDef(u.defId).threat ?? 0) > 0)
      ),
    [isMyTurn, state.phase, state.activeNiches.length, myFauna]
  );

  const shouldSuggestPass =
    isMyTurn && state.phase === 'daylight' && !hasPlayableHandCard && !hasReadyContestCreature && !canPlayBarrenSoil;

  const optionalCrushingPreds =
    intent?.kind === 'force_target' && intent.defId === 'crushing_depth'
      ? me.board.filter(
          u => !u.stressed && !u.exerted && cardDef(u.defId).kind === 'Predator' && cardDef(u.defId).aspects.includes('U')
        )
      : [];

  const latestLog = state.log.length > 0 ? state.log[state.log.length - 1] : null;

  return (
    <div className={`tabletop-viewport ${weatherClass}`}>
      {/* Walnut Desk Rim + Engraved Brass Corner Mounts */}
      <div className="tabletop-frame">
        <span className="brass-corner bc-tl" aria-hidden="true" />
        <span className="brass-corner bc-tr" aria-hidden="true" />
        <span className="brass-corner bc-bl" aria-hidden="true" />
        <span className="brass-corner bc-br" aria-hidden="true" />

        {/* Minimal Floating Corner Game Dock (Top-Left) */}
        <div className="corner-dock">
          <button
            type="button"
            id="btn-exit-menu"
            className="dock-btn"
            onClick={() => {
              sfx.brassClick();
              onExitToMenu();
            }}
            title="Return to Title Screen"
          >
            ← Menu
          </button>
          <button
            type="button"
            id="btn-open-compendium"
            className="dock-btn"
            onClick={() => {
              sfx.brassClick();
              onOpenCompendium();
            }}
            title="Open Field Compendium & Match Log"
          >
            Compendium
          </button>
          <button
            type="button"
            id="btn-toggle-sfx"
            className="dock-btn"
            onClick={() => setMuted(sfx.toggleMute())}
            title={muted ? 'Unmute Tabletop SFX' : 'Mute Tabletop SFX'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          {mode === 'solo' && onSwitchSoloBiologist && (
            <button
              type="button"
              id="btn-swap-deck"
              className="dock-btn"
              onClick={() => {
                sfx.brassClick();
                onSwitchSoloBiologist(me.biologistId === 'aris' ? 'mara' : 'aris');
              }}
              title="Start a fresh match as the other Biologist"
            >
              Swap Deck
            </button>
          )}
          <button
            type="button"
            id="btn-new-match"
            className="dock-btn"
            onClick={() => {
              sfx.brassClick();
              onNewMatch();
            }}
            title="Restart Match"
          >
            ↻ Reset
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
              title={`Review Generation ${state.lastDuskReport.generation} Dusk Resolution`}
            >
              ☾ Last Dusk (G{state.lastDuskReport.generation})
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
          {/* LEFT RAIL: BIOLOGIST MEDALLIONS & RADIAL BIOMASS GAUGES */}
          <aside className="table-rail rail-left">
            <BiologistMedallion
              playerName={opp.name}
              isLocal={false}
              biologistId={opp.biologistId}
              successionStage={opp.successionStage}
              biomass={oppBiomass}
              biomassGoal={state.biomassGoal}
              isActiveTurn={state.activePlayer === oppId && state.phase === 'daylight'}
              isThinking={mode === 'solo' && state.activePlayer === oppId && state.phase === 'daylight' && !activeDuskReport}
              hasInitiative={state.initiative === oppId}
              passed={opp.passed}
              manaTotal={oppMana.total}
              manaBreakdown={formatManaBreakdown(oppMana)}
              handCount={opp.hand.length}
            />

            {/* Center Left Status Medallions (Weather & Scout) */}
            <div className="rail-mid-badges">
              {state.activeWeather.map((w, idx) => (
                <div key={`${w.defId}-${idx}`} className="weather-emblem" title={`Active Weather: ${w.name}`}>
                  <span className="weather-icon">☀</span>
                  <span>{w.name}</span>
                </div>
              ))}
              {me.duskPeekNote && (
                <div className="scout-emblem" title={me.duskPeekNote}>
                  <span className="scout-eyebrow">SCOUTED</span>
                  <span className="scout-text">{me.duskPeekNote.replace('Next Epoch Niche: ', '')}</span>
                </div>
              )}
            </div>

            <BiologistMedallion
              playerName={me.name}
              isLocal={true}
              biologistId={me.biologistId}
              successionStage={me.successionStage}
              biomass={myBiomass}
              biomassGoal={state.biomassGoal}
              isActiveTurn={isMyTurn && state.phase === 'daylight'}
              hasInitiative={state.initiative === localPlayer}
              passed={me.passed}
              manaTotal={myMana.total}
              manaBreakdown={formatManaBreakdown(myMana)}
              activeAbilityLabel={
                me.biologistId === 'aris'
                  ? 'Burn Plant (+1A)'
                  : me.successionStage >= 2
                    ? 'Shift Drift/Lurk'
                    : undefined
              }
              canUseActiveAbility={me.biologistId === 'aris' ? canArisBurn : canMaraShift}
              onUseActiveAbility={() => {
                sfx.brassClick();
                if (me.biologistId === 'aris') setIntent({ kind: 'bio_aris_burn' });
                else setIntent({ kind: 'bio_mara_shift' });
              }}
            />
          </aside>

          {/* CENTER EXPEDITION PLAYMAT: 3-TIER MIRRORED FOOD-CHAIN + HORIZON NICHES + FANNED HAND */}
          <main className="playmat-center">
            {/* ROW 1: OPPONENT FLORA BED (Back Row) */}
            <div className="trophic-zone zone-flora zone-opp-flora">
              <span className="zone-watermark">RIVAL FLORA</span>
              <div className="flora-row">
                {oppPlants.length === 0 ? (
                  <span className="zone-empty-hint">No plants cultivated</span>
                ) : (
                  oppPlants.map(u => {
                    const targetable = isValidBoardTarget(u);
                    return (
                      <CardFrame
                        key={u.uid}
                        defId={u.defId}
                        boardUnit={u}
                        gameState={state}
                        variant="flora"
                        targetable={targetable}
                        animClass={animMap[u.uid]}
                        onClick={targetable ? () => handleBoardUnitClick(u) : undefined}
                        onInspect={() => setPinnedInspect({ defId: u.defId, boardUnit: u })}
                        onHoverUnit={setHoverPreview}
                      />
                    );
                  })
                )}
              </div>
            </div>

            {/* ROW 2: OPPONENT PREY LINE (Middle Trophic Tier) */}
            <div className="trophic-zone zone-fauna zone-prey zone-opp-prey">
              <span className="zone-watermark">RIVAL PREY</span>
              <div className="fauna-row">
                {oppPrey.length === 0 ? (
                  <span className="zone-empty-hint">No rival prey</span>
                ) : (
                  oppPrey.map(u => {
                    if (u.faceDown) {
                      return (
                        <div
                          key={u.uid}
                          className={`fauna-tile lurk-card-tile ${animMap[u.uid] ?? ''}`}
                          title="Opponent's Lurking organism committed face-down in a Niche until Dusk."
                        >
                          <div className="fauna-art-wrap">
                            <img src="/art/ui/lurk_card_back.webp" alt="Lurking Shadow" className="fauna-art-img" />
                            <div className="fauna-art-scrim" />
                            <div className="fauna-top-left">
                              <span className="tile-state-chip state-lurking">Lurking</span>
                            </div>
                            <div className="fauna-bottom-bar">
                              <div className="fauna-title-col">
                                <div className="fauna-name">Lurking Shadow</div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    }
                    const targetable = isValidBoardTarget(u);
                    return (
                      <CardFrame
                        key={u.uid}
                        defId={u.defId}
                        boardUnit={u}
                        gameState={state}
                        variant="fauna"
                        targetable={targetable}
                        unfedWarning={oppUnfed.has(u.uid)}
                        animClass={animMap[u.uid]}
                        onClick={targetable ? () => handleBoardUnitClick(u) : undefined}
                        onInspect={() => setPinnedInspect({ defId: u.defId, boardUnit: u })}
                        onHoverUnit={setHoverPreview}
                      />
                    );
                  })
                )}
              </div>
            </div>

            {/* ROW 3: OPPONENT PREDATOR FRONTLINE (Facing Horizon) */}
            <div className="trophic-zone zone-fauna zone-predator zone-opp-predator">
              <span className="zone-watermark">RIVAL PREDATORS</span>
              <div className="fauna-row">
                {oppPredators.length === 0 ? (
                  <span className="zone-empty-hint">No rival predators</span>
                ) : (
                  oppPredators.map(u => {
                    if (u.faceDown) {
                      return (
                        <div
                          key={u.uid}
                          className={`fauna-tile lurk-card-tile ${animMap[u.uid] ?? ''}`}
                          title="Opponent's Lurking organism committed face-down in a Niche until Dusk."
                        >
                          <div className="fauna-art-wrap">
                            <img src="/art/ui/lurk_card_back.webp" alt="Lurking Shadow" className="fauna-art-img" />
                            <div className="fauna-art-scrim" />
                            <div className="fauna-top-left">
                              <span className="tile-state-chip state-lurking">Lurking</span>
                            </div>
                            <div className="fauna-bottom-bar">
                              <div className="fauna-title-col">
                                <div className="fauna-name">Lurking Shadow</div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    }
                    const targetable = isValidBoardTarget(u);
                    return (
                      <CardFrame
                        key={u.uid}
                        defId={u.defId}
                        boardUnit={u}
                        gameState={state}
                        variant="fauna"
                        targetable={targetable}
                        unfedWarning={oppUnfed.has(u.uid)}
                        animClass={animMap[u.uid]}
                        onClick={targetable ? () => handleBoardUnitClick(u) : undefined}
                        onInspect={() => setPinnedInspect({ defId: u.defId, boardUnit: u })}
                        onHoverUnit={setHoverPreview}
                      />
                    );
                  })
                )}
              </div>
            </div>

            {/* ROW 3: HORIZON — CENTRAL CONTESTED NICHES BATTLEFIELD */}
            <section className="horizon-band">
              {/* Floating Targeting / Error Callout Bar */}
              {errorMsg && (
                <div className="horizon-toast toast-error" role="alert">
                  <span>{errorMsg}</span>
                  <button type="button" className="toast-btn" onClick={() => setErrorMsg(null)}>
                    ✕
                  </button>
                </div>
              )}

              {intent && (
                <div className="horizon-toast toast-intent">
                  <span className="toast-msg">
                    {intent.kind === 'contest' && contestDef && (
                      <>
                        Place <strong>{contestDef.name}</strong> into a glowing Niche slot
                        {contestDef.keywords.includes('Lurk') && (
                          <> ({intent.useLurk ? 'Face-Down Lurk' : 'Face-Up'})</>
                        )}
                      </>
                    )}
                    {intent.kind === 'force_target' && (
                      <>
                        Casting <strong>{cardDef(intent.defId).name}</strong> — click a pulsing target
                      </>
                    )}
                    {intent.kind === 'ability_target' && <>Venom Strike — click an opponent&apos;s Exposed creature</>}
                    {intent.kind === 'bio_aris_burn' && <>Burn-Botany — click one of your Healthy Plants (+1A Mana)</>}
                    {intent.kind === 'bio_mara_shift' &&
                      (!intent.selectedUid
                        ? 'Click one of your Drifting or Lurking creatures to shift'
                        : 'Choose destination for shifted creature:')}
                  </span>

                  <div className="toast-actions">
                    {intent.kind === 'contest' && contestDef?.keywords.includes('Drift') && (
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
                    {intent.kind === 'contest' && contestDef?.keywords.includes('Lurk') && (
                      <button
                        type="button"
                        className="toast-btn"
                        onClick={() => setIntent({ ...intent, useLurk: !intent.useLurk })}
                      >
                        {intent.useLurk ? 'Switch Face-Up' : 'Switch Lurk'}
                      </button>
                    )}
                    {optionalCrushingPreds.length > 0 && intent.kind === 'force_target' && (
                      <button
                        type="button"
                        className={`toast-btn ${intent.altExertUid ? 'btn-accent' : ''}`}
                        onClick={() =>
                          setIntent({
                            ...intent,
                            altExertUid: intent.altExertUid ? undefined : optionalCrushingPreds[0].uid,
                          })
                        }
                      >
                        {intent.altExertUid ? '✓ -1M Exert' : 'Exert U Pred (-1M)'}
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

              {/* Floating Currents (Drift) Ribbon */}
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

              {/* Gen 1 Setup Horizon vs Gen 2+ Panoramic Niches */}
              {state.activeNiches.length === 0 ? (
                <div className="horizon-setup-banner">
                  <div className="setup-compass-line" />
                  <div className="setup-banner-center">
                    <span className="setup-eyebrow">GENERATION 1 · DAWN SETUP</span>
                    <strong className="font-display setup-title">
                      Cultivate Your Base — Central Contested Niches Open Next Generation
                    </strong>
                  </div>
                  <div className="setup-compass-line" />
                </div>
              ) : (
                <div className="horizon-niches-pair">
                  {state.activeNiches.map(nid => {
                    const niche = NICHES[nid];
                    const ev = evaluateNiche(state, nid, false);
                    const myScore = ev[localPlayer].effectiveForage;
                    const oppScore = ev[oppId].effectiveForage;
                    const totalScore = Math.max(1, myScore + oppScore);
                    const myPct = myScore === 0 && oppScore === 0 ? 50 : Math.round((myScore / totalScore) * 100);
                    const leaderText =
                      ev.winner === localPlayer ? 'YOU LEAD' : ev.winner === oppId ? 'RIVAL LEADS' : 'CONTESTED';
                    const leaderCls =
                      ev.winner === localPlayer ? 'lead-me' : ev.winner === oppId ? 'lead-opp' : 'lead-tie';

                    return (
                      <div key={nid} className="niche-plaque">
                        <img
                          src={`/art/niches/${nid}.webp`}
                          alt={niche.name}
                          className="niche-plaque-bg"
                          loading="lazy"
                        />
                        <div className="niche-plaque-scrim" />

                        {/* Niche Header */}
                        <div className="niche-plaque-top">
                          <div className="niche-plaque-titles">
                            <strong className="font-display niche-plaque-name">{niche.name}</strong>
                            <span className="niche-plaque-bounty" title={niche.bountyLabel}>
                              ★ {niche.bountyLabel}
                            </span>
                          </div>
                          <span className={`niche-lead-pill ${leaderCls}`}>{leaderText}</span>
                        </div>

                        {/* Integrated Clickable Named Slots */}
                        <div className="niche-slot-rail">
                          {niche.slots.map(slot => {
                            const occupants = getSlotOccupants(state, nid, slot.id);
                            const canPlace =
                              Boolean(contestCreature) &&
                              canCommitToSlot(state, localPlayer, contestCreature!, niche, slot).ok;
                            const isLocked = slot.max === 1 && occupants.length >= 1;

                            const slotBonus = [
                              slot.bonusForage ? `+${slot.bonusForage}F` : '',
                              slot.bonusThreat ? `+${slot.bonusThreat}T` : '',
                              slot.protected ? 'Safe' : '',
                              slot.hazardLosersStress ? 'Hazard' : '',
                              slot.immuneToScare ? 'Bold' : '',
                              slot.threatCountsAsForage ? 'T=F' : '',
                            ]
                              .filter(Boolean)
                              .join(' ');

                            const isRecentClaim = pulsingSlotKey === `${nid}:${slot.id}`;
                            return (
                              <button
                                key={slot.id}
                                type="button"
                                disabled={!canPlace}
                                className={`niche-slot-pill ${canPlace ? 'can-place' : ''} ${isLocked ? 'is-locked' : ''} ${isRecentClaim ? 'is-recent-claim' : ''}`}
                                title={`${slot.label} (${slot.role}${slotBonus ? ` · ${slotBonus}` : ''})`}
                                onClick={() => {
                                  if (!canPlace || !contestCreature) return;
                                  runAction({
                                    type: 'CONTEST_NICHE',
                                    player: localPlayer,
                                    creatureUid: contestCreature.uid,
                                    nicheId: nid,
                                    slotId: slot.id,
                                    useLurk: intent?.kind === 'contest' ? intent.useLurk : false,
                                  });
                                }}
                              >
                                <div className="slot-pill-head">
                                  <span className="slot-pill-label">{slot.label}</span>
                                  {slotBonus && <span className="slot-pill-bonus">{slotBonus}</span>}
                                </div>

                                <div className="slot-pill-occ">
                                  {occupants.length === 0 ? (
                                    <span className="slot-pill-empty">
                                      {canPlace ? '⊕ Place Here' : slot.role}
                                    </span>
                                  ) : (
                                    occupants.map(u => {
                                      const hide = Boolean(u.faceDown) && u.owner !== localPlayer;
                                      const d = cardDef(u.defId);
                                      return (
                                        <span
                                          key={u.uid}
                                          className={`occ-token ${u.owner === localPlayer ? 'mine' : 'theirs'} ${u.faceDown ? 'lurk' : ''} ${animMap[u.uid] === 'anim-contest' ? 'anim-token-pop' : ''}`}
                                          onMouseEnter={e => {
                                            e.stopPropagation();
                                            if (!hide) setHoverPreview({ defId: u.defId, boardUnit: u });
                                          }}
                                          onMouseLeave={() => setHoverPreview(null)}
                                        >
                                          <img
                                            src={hide ? '/art/ui/lurk_card_back.webp' : `/art/cards/${u.defId}.webp`}
                                            alt={hide ? 'Lurking' : d.name}
                                            className="slot-mini-art"
                                          />
                                          <span>
                                            {hide
                                              ? 'Lurk'
                                              : d.kind === 'Prey'
                                                ? `F${(d.forage ?? 0) + u.tempForage}`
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

                        {/* Live Forage vs Threat Tug-of-War Footer */}
                        <div className="niche-tug-bar">
                          <span className="tug-side tug-me">
                            You <strong>{myScore}F</strong>
                            {ev[localPlayer].threat > 0 ? ` · ${ev[localPlayer].threat}T` : ''}
                            {ev[localPlayer].overwhelmed ? ' ⚠' : ''}
                          </span>
                          <div className="tug-track">
                            <div className="tug-fill-me" style={{ width: `${myPct}%` }} />
                          </div>
                          <span className="tug-side tug-opp">
                            {ev[oppId].overwhelmed ? '⚠ ' : ''}
                            {ev[oppId].threat > 0 ? `${ev[oppId].threat}T · ` : ''}
                            <strong>{oppScore}F</strong> Rival
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* ROW 5: YOUR PREDATOR FRONTLINE (Facing Horizon) */}
            <div className="trophic-zone zone-fauna zone-predator zone-my-predator">
              <span className="zone-watermark">YOUR PREDATORS</span>
              <div className="fauna-row">
                {myPredators.length === 0 ? (
                  <span className="zone-empty-hint">Apex Predators stalk from the frontline</span>
                ) : (
                  myPredators.map(u => {
                    const def = cardDef(u.defId);
                    const targetable = isValidBoardTarget(u);
                    const canContest =
                      isMyTurn &&
                      state.phase === 'daylight' &&
                      state.activeNiches.length > 0 &&
                      !u.stressed &&
                      u.location.zone === 'home' &&
                      ((def.forage ?? 0) > 0 || (def.threat ?? 0) > 0);
                    const canUseAbility =
                      isMyTurn &&
                      state.phase === 'daylight' &&
                      !u.stressed &&
                      !u.exerted &&
                      Boolean(def.canExertAbility);

                    return (
                      <CardFrame
                        key={u.uid}
                        defId={u.defId}
                        boardUnit={u}
                        gameState={state}
                        variant="fauna"
                        targetable={targetable}
                        unfedWarning={myUnfed.has(u.uid)}
                        animClass={animMap[u.uid]}
                        selected={intent?.kind === 'contest' && intent.creatureUid === u.uid}
                        onClick={targetable ? () => handleBoardUnitClick(u) : undefined}
                        onInspect={() => setPinnedInspect({ defId: u.defId, boardUnit: u })}
                        onHoverUnit={setHoverPreview}
                        actionSlot={
                          canContest || canUseAbility ? (
                            <>
                              {canContest && (
                                <button
                                  type="button"
                                  className="fauna-cta-btn cta-contest"
                                  onClick={e => {
                                    e.stopPropagation();
                                    sfx.brassClick();
                                    setErrorMsg(null);
                                    setIntent({
                                      kind: 'contest',
                                      creatureUid: u.uid,
                                      useLurk: def.keywords.includes('Lurk'),
                                    });
                                  }}
                                >
                                  Contest
                                </button>
                              )}
                              {canUseAbility && (
                                <button
                                  type="button"
                                  className="fauna-cta-btn cta-exert"
                                  onClick={e => {
                                    e.stopPropagation();
                                    sfx.brassClick();
                                    setIntent({ kind: 'ability_target', sourceUid: u.uid });
                                  }}
                                >
                                  Venom
                                </button>
                              )}
                            </>
                          ) : undefined
                        }
                      />
                    );
                  })
                )}
              </div>
            </div>

            {/* ROW 6: YOUR PREY LINE (Middle Trophic Tier) */}
            <div className="trophic-zone zone-fauna zone-prey zone-my-prey">
              <span className="zone-watermark">YOUR PREY</span>
              <div className="fauna-row">
                {myPrey.length === 0 ? (
                  <span className="zone-empty-hint">Play Prey from your hand to Forage Niches &amp; feed Predators</span>
                ) : (
                  myPrey.map(u => {
                    const def = cardDef(u.defId);
                    const targetable = isValidBoardTarget(u);
                    const canContest =
                      isMyTurn &&
                      state.phase === 'daylight' &&
                      state.activeNiches.length > 0 &&
                      !u.stressed &&
                      u.location.zone === 'home' &&
                      ((def.forage ?? 0) > 0 || (def.threat ?? 0) > 0);

                    return (
                      <CardFrame
                        key={u.uid}
                        defId={u.defId}
                        boardUnit={u}
                        gameState={state}
                        variant="fauna"
                        targetable={targetable}
                        unfedWarning={myUnfed.has(u.uid)}
                        animClass={animMap[u.uid]}
                        selected={intent?.kind === 'contest' && intent.creatureUid === u.uid}
                        onClick={targetable ? () => handleBoardUnitClick(u) : undefined}
                        onInspect={() => setPinnedInspect({ defId: u.defId, boardUnit: u })}
                        onHoverUnit={setHoverPreview}
                        actionSlot={
                          canContest ? (
                            <button
                              type="button"
                              className="fauna-cta-btn cta-contest"
                              onClick={e => {
                                e.stopPropagation();
                                sfx.brassClick();
                                setErrorMsg(null);
                                setIntent({
                                  kind: 'contest',
                                  creatureUid: u.uid,
                                  useLurk: def.keywords.includes('Lurk'),
                                });
                              }}
                            >
                              Contest
                            </button>
                          ) : undefined
                        }
                      />
                    );
                  })
                )}
              </div>
            </div>

            {/* ROW 7: YOUR FLORA BED (Back Row + Inline Barren Soil Token) */}
            <div className="trophic-zone zone-flora zone-my-flora">
              <span className="zone-watermark">YOUR FLORA</span>
              <div className="flora-row">
                {myPlants.map(u => {
                  const targetable = isValidBoardTarget(u);
                  return (
                    <CardFrame
                      key={u.uid}
                      defId={u.defId}
                      boardUnit={u}
                      gameState={state}
                      variant="flora"
                      targetable={targetable}
                      animClass={animMap[u.uid]}
                      onClick={targetable ? () => handleBoardUnitClick(u) : undefined}
                      onInspect={() => setPinnedInspect({ defId: u.defId, boardUnit: u })}
                      onHoverUnit={setHoverPreview}
                    />
                  );
                })}

                {/* Diegetic Barren Soil (+1M) Fallback Slot nestled right beside your Plants! */}
                <button
                  type="button"
                  id="btn-barren-soil"
                  className={`barren-soil-slot ${canPlayBarrenSoil ? 'is-available' : ''}`}
                  disabled={!canPlayBarrenSoil}
                  onClick={() => runAction({ type: 'PLAY_BARREN_SOIL', player: localPlayer })}
                  title="Fallback 1/Gen Plant Play: Cultivate Barren Soil (+1 Colorless Mana, 0 Food Supply)"
                >
                  <span className="soil-plus">⊕</span>
                  <span className="soil-title">Barren Soil</span>
                  <span className="soil-sub">+1M Fallback</span>
                </button>
              </div>
            </div>

            {/* ROW 6: FANNED ARCED INTERACTIVE HAND */}
            <div className="hand-fan-dock">
              {me.hand.length === 0 ? (
                <div className="hand-empty-pill">Hand Empty — Pass to advance to Dusk</div>
              ) : (
                <div className="hand-fan-arc">
                  {me.hand.map((defId, idx) => {
                    const check = canPlayCard(state, localPlayer, idx);
                    const total = me.hand.length;
                    const mid = (total - 1) / 2;
                    const offset = idx - mid;
                    const angle = offset * (total > 5 ? 2.8 : 3.6);
                    const dropY = Math.abs(offset) * Math.abs(offset) * 2.5;

                    return (
                      <div
                        key={`${defId}-${idx}`}
                        className={`hand-fan-slot ${isMyTurn && state.phase === 'daylight' && check.ok ? 'is-playable' : ''}`}
                        style={
                          {
                            '--fan-rot': `${angle}deg`,
                            '--fan-y': `${dropY}px`,
                            zIndex: idx + 1,
                          } as React.CSSProperties
                        }
                      >
                        <div className="hand-card-scaler">
                          <CardFrame
                            defId={defId}
                            playable={isMyTurn && state.phase === 'daylight' && check.ok}
                            disabledReason={!check.ok ? check.reason : undefined}
                            onClick={() => handleHandCardClick(idx)}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </main>

          {/* RIGHT RAIL: PHASE DIAL, DECK STACKS, HEARTHSTONE-STYLE BRASS PASS LEVER, LOG TOGGLE */}
          <aside className="table-rail rail-right">
            <div className="rail-top-group">
              <PhaseDial
                generation={state.generation}
                phase={state.phase}
                activePlayerName={state.players[state.activePlayer].name}
                isMyTurn={isMyTurn}
              />
              <DeckStackProp
                label="Rival Deck"
                drawCount={opp.drawPile.length}
                discardCount={opp.discardPile.length}
                stage={opp.successionStage}
                compact
              />
            </div>

            {/* HEARTHSTONE-STYLE MOUNTED BRASS END-TURN / HARD PASS LEVER */}
            <div className="turn-lever-mount">
              <button
                type="button"
                id="btn-hard-pass"
                className={`brass-turn-lever ${isMyTurn && state.phase === 'daylight' ? 'is-my-turn' : ''} ${shouldSuggestPass ? 'is-suggested' : ''}`}
                disabled={!isMyTurn || state.phase !== 'daylight'}
                onClick={() => runAction({ type: 'HARD_PASS', player: localPlayer })}
              >
                <span className="lever-rivet" />
                <span className="lever-main">
                  {state.phase !== 'daylight'
                    ? state.phase === 'game_over'
                      ? 'CENSUS'
                      : 'RESOLVING'
                    : isMyTurn
                      ? 'HARD PASS'
                      : 'RIVAL TURN'}
                </span>
                <span className="lever-sub">
                  {state.phase === 'daylight' && isMyTurn
                    ? state.firstPassedThisGen === null
                      ? '★ Claim Initiative'
                      : 'End Daylight → Dusk'
                    : 'Please wait...'}
                </span>
              </button>
            </div>

            <div className="rail-bottom-group">
              <DeckStackProp
                label="Your Deck"
                drawCount={me.drawPile.length}
                discardCount={me.discardPile.length}
                stage={me.successionStage}
              />

              <button
                type="button"
                id="btn-toggle-log"
                className="log-ticker-btn"
                onClick={() => {
                  sfx.brassClick();
                  setLogOpen(v => !v);
                }}
                title="Open Ecosystem Field Log"
              >
                <span className="log-ticker-head">
                  <span>FIELD LOG</span>
                  <span>{logOpen ? '✕' : '▸'}</span>
                </span>
                <span className="log-ticker-line">
                  {latestLog ? `G${latestLog.gen}: ${latestLog.text}` : 'No events yet'}
                </span>
              </button>
            </div>
          </aside>
        </div>

        {/* FLOATING HOVER CARD PREVIEW (suppressed during targeting or Dusk Theatre) */}
        {hoverPreview && !pinnedInspect && !intent && !activeDuskReport && (
          <div className="hover-preview-stage" aria-hidden="true">
            <CardFrame
              defId={hoverPreview.defId}
              boardUnit={hoverPreview.boardUnit}
              gameState={state}
              variant="full"
            />
          </div>
        )}

        {/* ACTION SPOTLIGHT — CLEAR VISUAL ANNOUNCEMENT FOR AI & KEY PLAYS */}
        {spotlight && !activeDuskReport && (
          <div
            key={spotlight.seq}
            className={`action-spotlight ${spotlight.player === localPlayer ? 'spot-mine' : 'spot-rival'} kind-${spotlight.kind}`}
            aria-live="polite"
          >
            <div className="spotlight-card-art">
              {spotlight.isHiddenLurk ? (
                <img src="/art/ui/lurk_card_back.webp" alt="Lurking Shadow" className="spotlight-img" />
              ) : spotlight.defId ? (
                <img src={`/art/cards/${spotlight.defId}.webp`} alt={spotlight.title} className="spotlight-img" />
              ) : (
                <div className="spotlight-emblem">
                  {spotlight.kind === 'hard_pass'
                    ? '★'
                    : spotlight.kind === 'biologist'
                      ? '⚗'
                      : spotlight.kind === 'dawn_advance'
                        ? '✦'
                        : '◈'}
                </div>
              )}
            </div>
            <div className="spotlight-body">
              <div className="spotlight-meta">
                <span className={`spotlight-actor ${spotlight.player === localPlayer ? 'is-mine' : 'is-rival'}`}>
                  {spotlight.player === localPlayer ? 'YOU' : state.players[spotlight.player].name.toUpperCase()}
                </span>
                <span className="spotlight-verb">{spotlight.verb}</span>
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

        {/* COLLAPSIBLE SLIDE-OUT FIELD LOG DRAWER */}
        {logOpen && (
          <div className="log-drawer">
            <div className="log-drawer-header">
              <strong className="font-display">Expedition Field Log</strong>
              <button type="button" className="dock-btn" onClick={() => setLogOpen(false)}>
                ✕ Close
              </button>
            </div>
            <div className="log-drawer-body">
              {[...state.log].reverse().map((entry, idx) => (
                <div key={idx} className="log-drawer-entry">
                  <span className="log-gen-tag">Gen {entry.gen}</span>
                  <span>{entry.text}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* DUSK RESOLUTION THEATRE (SHOWN BEFORE DAWN SUCCESSION OR FINAL CLIMAX!) */}
        {activeDuskReport && (
          <DuskTheatre
            report={activeDuskReport}
            localPlayer={localPlayer}
            playerNames={{ p1: state.players.p1.name, p2: state.players.p2.name }}
            onClose={() => setActiveDuskReport(null)}
          />
        )}

        {/* EXPEDITION FOLIO MODAL 1: DAWN SUCCESSION CHOICE */}
        {state.phase === 'dawn_choice' && !activeDuskReport && (
          <div className="folio-backdrop" role="dialog" aria-modal="true">
            <div className="folio-modal">
              <div className="folio-header">
                <img
                  src={`/art/biologists/${me.biologistId}.webp`}
                  alt={myBioDef.name}
                  className="bio-portrait-frame bio-portrait-sm"
                />
                <div>
                  <span className="folio-eyebrow">GENERATION {state.generation} · DAWN SUCCESSION</span>
                  <h2 className="font-display folio-title">Evolve Your Ecosystem?</h2>
                </div>
              </div>

              {!state.dawnConfirmed[localPlayer] ? (
                <>
                  <p className="folio-copy">
                    Top-Down Feeding is complete. Before drawing 5 fresh cards, decide whether to shuffle{' '}
                    <strong>Pack {me.successionStage === 1 ? 'II (Thriving)' : 'III (Apex)'}</strong> into your deck and
                    unlock <strong>{myBioDef.name} Stage {me.successionStage === 1 ? 'II' : 'III'}</strong>:
                  </p>
                  <div className="folio-highlight">
                    {myBioDef.stages[Math.min(2, me.successionStage)]}
                  </div>
                  <div className="folio-actions">
                    <button
                      type="button"
                      id="btn-advance-succession"
                      className="folio-btn folio-btn-primary"
                      onClick={() => runAction({ type: 'DAWN_ADVANCE', player: localPlayer, advanceSuccession: true })}
                    >
                      Advance to Pack {me.successionStage === 1 ? 'II' : 'III'} (+10 Cards)
                    </button>
                    <button
                      type="button"
                      id="btn-hold-succession"
                      className="folio-btn"
                      onClick={() => runAction({ type: 'DAWN_ADVANCE', player: localPlayer, advanceSuccession: false })}
                    >
                      Hold in Pack {me.successionStage === 1 ? 'I' : 'II'}
                    </button>
                  </div>
                </>
              ) : (
                <p className="folio-copy">Waiting for {opp.name} to confirm their Dawn Succession choice...</p>
              )}
            </div>
          </div>
        )}

        {/* EXPEDITION FOLIO MODAL 2: DUSK DRIFT ASSIGNMENT */}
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
                      const currentPick = driftPicks[u.uid] || {
                        nicheId: state.activeNiches[0],
                        slotId: NICHES[state.activeNiches[0]].slots[NICHES[state.activeNiches[0]].slots.length - 1].id,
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
                              const openSlot = niche.slots.find(s => s.max > 1) ?? niche.slots[niche.slots.length - 1];
                              const chosen = currentPick.nicheId === nid;
                              return (
                                <button
                                  key={nid}
                                  type="button"
                                  className={`folio-btn btn-sm ${chosen ? 'folio-btn-primary' : ''}`}
                                  onClick={() => {
                                    sfx.brassClick();
                                    setDriftPicks(prev => ({ ...prev, [u.uid]: { nicheId: nid, slotId: openSlot.id } }));
                                  }}
                                >
                                  {niche.name}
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
                        const assignments: Record<string, { nicheId: string; slotId: string }> = {};
                        for (const u of myDrifters) {
                          const defaultNicheId = state.activeNiches[0];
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

        {/* EXPEDITION FOLIO MODAL 3: GAME OVER CLIMAX */}
        {state.phase === 'game_over' && !activeDuskReport && (
          <div className="folio-backdrop" role="dialog" aria-modal="true">
            <div className="folio-modal folio-victory">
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

        {/* PINNED SPECIMEN INSPECT MODAL (on right-click or board tile click) */}
        {pinnedInspect && (
          <div className="inspect-backdrop" onClick={() => setPinnedInspect(null)} role="dialog" aria-modal="true">
            <div className="inspect-modal" onClick={e => e.stopPropagation()}>
              <CardFrame
                defId={pinnedInspect.defId}
                boardUnit={pinnedInspect.boardUnit}
                gameState={state}
                variant="full"
              />
              <button
                type="button"
                className="folio-btn"
                style={{ alignSelf: 'center', marginTop: 10 }}
                onClick={() => setPinnedInspect(null)}
              >
                Close Specimen
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
