import React, { useMemo, useState } from 'react';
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
import type { BoardOrganism, GameAction, GameState, PlayerId } from '../engine/types';
import { AspectBadges, CardFrame } from './CardFrame';

interface ArenaViewProps {
  state: GameState;
  localPlayer: PlayerId;
  mode: 'solo' | 'online';
  roomCode?: string;
  onDispatch: (action: GameAction) => void;
  onSaveRecord?: () => Promise<void>;
  recordSaved?: boolean;
  onNewMatch: () => void;
}

type PendingIntent =
  | null
  | { kind: 'contest'; creatureUid: string; useLurk: boolean }
  | { kind: 'force_target'; handIndex: number; defId: string; altExertUid?: string }
  | { kind: 'ability_target'; sourceUid: string }
  | { kind: 'bio_aris_burn' }
  | { kind: 'bio_mara_shift'; selectedUid?: string };

export function ArenaView({
  state,
  localPlayer,
  mode,
  roomCode,
  onDispatch,
  onSaveRecord,
  recordSaved,
  onNewMatch,
}: ArenaViewProps) {
  const [intent, setIntent] = useState<PendingIntent>(null);
  const [driftPicks, setDriftPicks] = useState<Record<string, { nicheId: string; slotId: string }>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [inspectedUnit, setInspectedUnit] = useState<{ defId: string; boardUnit?: BoardOrganism } | null>(null);

  const oppId = otherPlayer(localPlayer);
  const me = state.players[localPlayer];
  const opp = state.players[oppId];
  const isMyTurn = state.activePlayer === localPlayer && state.phase !== 'game_over';

  const myBiomass = getPlayerBiomass(state, localPlayer);
  const oppBiomass = getPlayerBiomass(state, oppId);
  const myMana = getAvailableMana(me);
  const oppMana = getAvailableMana(opp);

  const myDrifters = useMemo(
    () => me.board.filter(u => !u.stressed && u.location.zone === 'drift'),
    [me.board]
  );

  const allDrifters = useMemo(
    () => [...me.board, ...opp.board].filter(u => !u.stressed && u.location.zone === 'drift'),
    [me.board, opp.board]
  );

  function runAction(action: GameAction) {
    try {
      setErrorMsg(null);
      setIntent(null);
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

    // Forces that benefit from choosing a target on the board
    if (
      def.id === 'flash_heat' ||
      def.id === 'scorching_drought' ||
      def.id === 'riptide_shift' ||
      def.id === 'crushing_depth'
    ) {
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
      setIntent({ kind: 'bio_mara_shift', selectedUid: unit.uid });
    }
  }

  function supplyLine(p: typeof me): string {
    const healthyPlantCap = p.board
      .filter(u => cardDef(u.defId).kind === 'Plant' && !u.stressed)
      .reduce((s, u) => s + (cardDef(u.defId).supportCapacity ?? 1), 0);
    const preyCount = p.board.filter(u => cardDef(u.defId).kind === 'Prey' && cardDef(u.defId).foodReq.kind === 'plant').length;
    const healthyPreyCap = p.board
      .filter(u => cardDef(u.defId).kind === 'Prey' && !u.stressed)
      .reduce((s, u) => s + (cardDef(u.defId).supportCapacity ?? 1), 0);
    const predCount = p.board.filter(u => cardDef(u.defId).kind === 'Predator' && cardDef(u.defId).foodReq.kind === 'prey').length;
    return `Plant Cap ${healthyPlantCap}/${preyCount} · Prey Cap ${healthyPreyCap}/${predCount}`;
  }

  const contestCreature =
    intent?.kind === 'contest' ? me.board.find(u => u.uid === intent.creatureUid) : undefined;
  const contestDef = contestCreature ? cardDef(contestCreature.defId) : undefined;

  const myBioDef = BIOLOGISTS[me.biologistId];
  const oppBioDef = BIOLOGISTS[opp.biologistId];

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

  const optionalCrushingPreds =
    intent?.kind === 'force_target' && intent.defId === 'crushing_depth'
      ? me.board.filter(
          u => !u.stressed && !u.exerted && cardDef(u.defId).kind === 'Predator' && cardDef(u.defId).aspects.includes('U')
        )
      : [];

  return (
    <div className="arena-layout">
      <div className="arena-main">
        {/* Top Phase & Match Status Bar */}
        <div className="status-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="cost-pill" id="gen-indicator">
              Gen {state.generation}
            </span>
            <div className="phase-strip">
              <span className={`phase-step ${state.phase === 'dawn_choice' ? 'active' : ''}`}>1. Dawn</span>
              <span className={`phase-step ${state.phase === 'daylight' ? 'active' : ''}`}>2. Daylight</span>
              <span className={`phase-step ${state.phase === 'dusk_drift' ? 'active' : ''}`}>3. Dusk</span>
              <span className={`phase-step ${state.phase === 'game_over' ? 'active' : ''}`}>4. Census</span>
            </div>
            <span className="stage-tag">
              Initiative: {state.players[state.initiative].name}
            </span>
            {roomCode && (
              <span className="cost-pill" id="room-code-badge">
                Room: {roomCode}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {state.activeWeather.map((w, idx) => (
              <span key={`${w.defId}-${idx}`} className="aspect-badge aspect-A" style={{ height: 'auto', padding: '2px 8px' }}>
                Weather: {w.name}
              </span>
            ))}
            <button id="btn-new-match" className="btn btn-sm" onClick={onNewMatch}>
              New Match
            </button>
          </div>
        </div>

        {/* Game Over Banner */}
        {state.phase === 'game_over' && (
          <div className="panel" style={{ borderColor: 'var(--brand-forest)', borderWidth: 2 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', color: 'var(--brand-forest)' }}>
                  {state.winner === localPlayer ? 'Ecosystem Climax — Victory!' : 'Census Complete — Defeat'}
                </h2>
                <p style={{ margin: '4px 0 0', color: 'var(--ink-secondary)' }}>
                  {state.winReason} Final score: <strong>{myBiomass}</strong> to <strong>{oppBiomass}</strong> in Generation{' '}
                  {state.generation}.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {onSaveRecord && (
                  <button
                    id="btn-save-record"
                    className="btn btn-primary"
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
                    {recordSaved ? 'Saved to Field Log' : saving ? 'Saving...' : 'Save Match Record'}
                  </button>
                )}
                <button className="btn" onClick={onNewMatch}>
                  Play Again
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Dawn Succession Toggle Panel */}
        {state.phase === 'dawn_choice' && (
          <div className="panel" style={{ borderColor: 'var(--accent-ochre)', borderWidth: 2 }}>
            <div className="bio-card-hero">
              <img src={`/art/biologists/${me.biologistId}.webp`} alt={myBioDef.name} className="bio-portrait-frame bio-portrait-sm" />
              <div className="bio-card-meta">
                <h2 style={{ fontSize: '1.08rem' }}>Generation {state.generation} Dawn — Ecological Succession</h2>
                {!state.dawnConfirmed[localPlayer] ? (
                  <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                      Your ecosystem just completed Top-Down Feeding. Before drawing 5 cards, choose whether to shuffle{' '}
                      <strong>Pack {me.successionStage === 1 ? 'II (Thriving)' : 'III (Apex)'}</strong> into your draw pile and unlock{' '}
                      <strong>
                        {myBioDef.name} Stage {me.successionStage === 1 ? 'II' : 'III'}
                      </strong>
                      :
                    </p>
                    <div className="stage-item unlocked">{myBioDef.stages[Math.min(2, me.successionStage)]}</div>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      <button
                        id="btn-advance-succession"
                        className="btn btn-primary"
                        onClick={() => runAction({ type: 'DAWN_ADVANCE', player: localPlayer, advanceSuccession: true })}
                      >
                        Advance to Pack {me.successionStage === 1 ? 'II' : 'III'} (+10 Cards &amp; Stage{' '}
                        {me.successionStage === 1 ? 'II' : 'III'})
                      </button>
                      <button
                        id="btn-hold-succession"
                        className="btn"
                        onClick={() => runAction({ type: 'DAWN_ADVANCE', player: localPlayer, advanceSuccession: false })}
                      >
                        Stay in Pack {me.successionStage === 1 ? 'I' : 'II'} (Cleaner Early Cycle)
                      </button>
                    </div>
                  </div>
                ) : (
                  <p style={{ margin: '6px 0 0', color: 'var(--ink-secondary)' }}>
                    Waiting for {opp.name} to confirm their Dawn Succession choice...
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Dusk Drift Assignment Panel */}
        {state.phase === 'dusk_drift' && (
          <div className="panel" style={{ borderColor: 'var(--accent-teal)', borderWidth: 2 }}>
            <h2 style={{ fontSize: '1.08rem', color: 'var(--accent-teal)' }}>Dusk Currents — Drop Your Drifting Creatures</h2>
            {isMyTurn && myDrifters.length > 0 ? (
              <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {myDrifters.map(u => {
                  const def = cardDef(u.defId);
                  const currentPick = driftPicks[u.uid] || {
                    nicheId: state.activeNiches[0],
                    slotId: NICHES[state.activeNiches[0]].slots[NICHES[state.activeNiches[0]].slots.length - 1].id,
                  };
                  return (
                    <div key={u.uid} className="panel-inset" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <div>
                        <strong>{def.name}</strong> ({def.kind === 'Prey' ? `Forage ${def.forage}` : `Threat ${def.threat}`})
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {state.activeNiches.map(nid => {
                          const niche = NICHES[nid];
                          const openSlot = niche.slots.find(s => s.max > 1) ?? niche.slots[niche.slots.length - 1];
                          const selected = currentPick.nicheId === nid;
                          return (
                            <button
                              key={nid}
                              className={`btn btn-sm ${selected ? 'btn-primary' : ''}`}
                              onClick={() =>
                                setDriftPicks(prev => ({ ...prev, [u.uid]: { nicheId: nid, slotId: openSlot.id } }))
                              }
                            >
                              Drop in {niche.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                <div>
                  <button
                    id="btn-confirm-drift"
                    className="btn btn-primary"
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
              </div>
            ) : (
              <p style={{ margin: '6px 0 0', color: 'var(--ink-secondary)' }}>
                Waiting for {opp.name} to assign Drifting Creatures...
              </p>
            )}
          </div>
        )}

        {/* Targeting / Error Prompt */}
        {errorMsg && (
          <div className="action-prompt alert-error" role="alert">
            <span>{errorMsg}</span>
            <button className="btn btn-sm" onClick={() => setErrorMsg(null)}>
              Dismiss
            </button>
          </div>
        )}

        {intent && (
          <div className="action-prompt alert-warn">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {intent.kind === 'contest' && contestDef && (
                <span>
                  Select an open Niche slot for <strong>{contestDef.name}</strong>
                  {contestDef.keywords.includes('Lurk') && (
                    <> — currently committing <strong>{intent.useLurk ? 'Face-Down (Lurk)' : 'Face-Up (Open)'}</strong></>
                  )}
                  .
                </span>
              )}
              {intent.kind === 'force_target' && (
                <span>
                  Casting <strong>{cardDef(intent.defId).name}</strong>: click a highlighted valid target on the board.
                </span>
              )}
              {intent.kind === 'ability_target' && <span>Venom Strike: click an opponent&apos;s Exposed Creature to Stress it.</span>}
              {intent.kind === 'bio_aris_burn' && <span>Dr. Solis Burn-Botany: click one of your Healthy Plants to Stress for +1 Arid Mana.</span>}
              {intent.kind === 'bio_mara_shift' && (
                <span>
                  {!intent.selectedUid
                    ? 'Dr. Vance Stage II: click one of your Drifting or Lurking Creatures to shift.'
                    : 'Choose where to shift your Creature:'}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {intent.kind === 'contest' && contestDef?.keywords.includes('Drift') && (
                <button
                  className="btn btn-sm btn-primary"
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
                  className="btn btn-sm"
                  onClick={() => setIntent({ ...intent, useLurk: !intent.useLurk })}
                >
                  Toggle: {intent.useLurk ? 'Switch to Face-Up' : 'Switch to Lurk (Face-Down)'}
                </button>
              )}
              {optionalCrushingPreds.length > 0 && intent.kind === 'force_target' && (
                <button
                  className={`btn btn-sm ${intent.altExertUid ? 'btn-primary' : ''}`}
                  onClick={() =>
                    setIntent({
                      ...intent,
                      altExertUid: intent.altExertUid ? undefined : optionalCrushingPreds[0].uid,
                    })
                  }
                >
                  {intent.altExertUid ? 'Using -1 Mana Predator Exert' : 'Optional: Exert U Predator (-1 Mana)'}
                </button>
              )}
              {intent.kind === 'bio_mara_shift' && intent.selectedUid && (
                <>
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={() =>
                      runAction({ type: 'BIOLOGIST_ACTION', player: localPlayer, targetUid: intent.selectedUid })
                    }
                  >
                    Recall Safely Home
                  </button>
                  <button
                    className="btn btn-sm"
                    onClick={() =>
                      runAction({
                        type: 'BIOLOGIST_ACTION',
                        player: localPlayer,
                        targetUid: intent.selectedUid,
                        moveToNicheId: 'drift',
                      })
                    }
                  >
                    Move to Currents (Drift)
                  </button>
                </>
              )}
              <button className="btn btn-sm" onClick={() => setIntent(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* OPPONENT ECOSYSTEM */}
        <section className={`board-section ${state.activePlayer === oppId && state.phase === 'daylight' ? 'active-turn' : ''}`}>
          <div className="board-header">
            <div className="bio-header-left">
              <img src={`/art/biologists/${opp.biologistId}.webp`} alt={oppBioDef.name} className="bio-header-avatar" />
              <span className="bio-name">{opp.name}</span>
              <span className="brand-sub">{oppBioDef.name}</span>
              <AspectBadges aspects={oppBioDef.aspects} />
              <span className="stage-tag">Stage {['I', 'II', 'III'][opp.successionStage - 1]}</span>
              {opp.passed && <span className="stage-tag">Passed</span>}
            </div>
            <div className="biomass-meter">
              <div className="biomass-bar-track">
                <div className="biomass-bar-fill" style={{ width: `${Math.min(100, (oppBiomass / state.biomassGoal) * 100)}%` }} />
              </div>
              <span className="biomass-num">
                {oppBiomass} / {state.biomassGoal} Bio
              </span>
            </div>
          </div>

          <div className="resource-strip">
            <span>
              Plant Mana: <strong className="font-mono">{oppMana.total}</strong>
            </span>
            <span>{supplyLine(opp)}</span>
            <span>Hand: {opp.hand.length} · Deck: {opp.drawPile.length}</span>
          </div>

          {opp.board.length === 0 ? (
            <div className="empty-state">No organisms cultivated yet.</div>
          ) : (
            <div className="board-grid">
              {opp.board.map(u => {
                // Hide opponent's Lurking card identity until Dusk with custom painterly card back!
                if (u.faceDown) {
                  return (
                    <div
                      key={u.uid}
                      className="board-tile lurk-card-tile"
                      title="Opponent's Lurking organism committed face-down in a Niche until Dusk reveal."
                    >
                      <div className="tile-art-wrap">
                        <img
                          src="/art/ui/lurk_card_back.webp"
                          alt="Lurking Shadow"
                          className="tile-art-img"
                          loading="lazy"
                        />
                        <div className="tile-art-vignette" />
                        <div className="tile-top-left">
                          <span className="tile-state-chip state-lurking">Lurking</span>
                        </div>
                        <div className="tile-bottom-bar">
                          <div className="tile-title-block">
                            <div className="tile-name">Lurking Shadow</div>
                            <div className="tile-keywords">
                              <span className="kw-pill">Hidden Until Dusk</span>
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="tile-footer">
                        <span className="f1-status-text state-lurking">Face-down in Niche</span>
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
                    compact
                    targetable={targetable}
                    onClick={targetable ? () => handleBoardUnitClick(u) : undefined}
                    onInspect={() => setInspectedUnit({ defId: u.defId, boardUnit: u })}
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* CENTRAL CONTESTED NICHES */}
        <section className="niches-arena">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div>
              <h2 style={{ fontSize: '1rem' }}>Central Contested Niches</h2>
              <span className="brand-sub">
                {state.activeNiches.length === 0
                  ? 'Generation 1 Dawn Setup — Value Niches flip on Generation 2!'
                  : state.generation <= 5
                    ? 'Value Niches (Gen 2–5) · Locked Named Slots'
                    : 'Apex Biomass Niches (Gen 6+) · Race to 25 Biomass!'}
              </span>
            </div>
            {me.duskPeekNote && (
              <span className="stage-tag" style={{ background: 'var(--accent-teal-soft)', color: 'var(--accent-teal)' }}>
                Scout: {me.duskPeekNote}
              </span>
            )}
          </div>

          {state.activeNiches.length > 0 && (
            <>
              <div className="currents-bar">
                <div>
                  <strong style={{ color: 'var(--accent-teal)' }}>Currents (Drift):</strong>{' '}
                  {allDrifters.length === 0 ? (
                    <span style={{ color: 'var(--ink-secondary)' }}>No creatures hovering above Niches.</span>
                  ) : (
                    allDrifters.map(u => {
                      const d = cardDef(u.defId);
                      return (
                        <span key={u.uid} className="slot-occupant" style={{ marginLeft: 6 }}>
                          {d.name} ({d.kind === 'Prey' ? `F${d.forage}` : `T${d.threat}`}) · {state.players[u.owner].name}
                        </span>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="niches-grid">
                {state.activeNiches.map(nid => {
                  const niche = NICHES[nid];
                  const ev = evaluateNiche(state, nid, false);
                  const leader =
                    ev.winner === localPlayer
                      ? 'You lead'
                      : ev.winner === oppId
                        ? `${opp.name} leads`
                        : 'Contested';

                  return (
                    <div key={nid} className="niche-card">
                      <div className="niche-banner">
                        <img
                          src={`/art/niches/${nid}.webp`}
                          alt={niche.name}
                          className="niche-banner-img"
                          loading="lazy"
                        />
                        <div className="niche-banner-overlay">
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                            <strong className="font-display niche-banner-title">{niche.name}</strong>
                            <span className="niche-epoch-pill">{leader}</span>
                          </div>
                          <div className="niche-banner-bounty">Bounty: {niche.bountyLabel}</div>
                        </div>
                      </div>

                      <div className="niche-slots">
                        {niche.slots.map(slot => {
                          const occupants = getSlotOccupants(state, nid, slot.id);
                          const canPlace =
                            contestCreature &&
                            canCommitToSlot(state, localPlayer, contestCreature, niche, slot).ok;

                          return (
                            <div key={slot.id} className={`niche-slot ${canPlace ? 'can-place' : ''}`}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                                <strong>
                                  {slot.label}
                                  {slot.max === 1 ? (occupants.length >= 1 ? ' (Locked)' : ' (Open)') : ''}
                                </strong>
                                {canPlace && (
                                  <button
                                    className="btn btn-sm btn-primary"
                                    onClick={() =>
                                      runAction({
                                        type: 'CONTEST_NICHE',
                                        player: localPlayer,
                                        creatureUid: contestCreature!.uid,
                                        nicheId: nid,
                                        slotId: slot.id,
                                        useLurk: intent?.kind === 'contest' ? intent.useLurk : false,
                                      })
                                    }
                                  >
                                    Place Here
                                  </button>
                                )}
                              </div>

                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                {occupants.length === 0 ? (
                                  <span style={{ color: 'var(--ink-muted)', fontStyle: 'italic' }}>
                                    Empty ({slot.role}
                                    {slot.bonusForage ? ` · +${slot.bonusForage}F` : ''}
                                    {slot.bonusThreat ? ` · +${slot.bonusThreat}T` : ''}
                                    {slot.protected ? ' · Protected' : ''}
                                    {slot.immuneToScare ? ' · Scare-Immune' : ''}
                                    {slot.threatCountsAsForage ? ' · Threat=Forage' : ''})
                                  </span>
                                ) : (
                                  occupants.map(u => {
                                    const hideFromMe = Boolean(u.faceDown) && u.owner !== localPlayer;
                                    const d = cardDef(u.defId);
                                    if (hideFromMe) {
                                      return (
                                        <span key={u.uid} className="slot-occupant lurking">
                                          Lurking Shadow ({state.players[u.owner].name})
                                        </span>
                                      );
                                    }
                                    return (
                                      <span
                                        key={u.uid}
                                        className={`slot-occupant ${u.faceDown ? 'lurking' : ''}`}
                                      >
                                        {d.name} {d.kind === 'Prey' ? `F${(d.forage ?? 0) + u.tempForage}` : `T${(d.threat ?? 0) + u.tempThreat}`}
                                        {u.faceDown ? ' (Lurk)' : ''} · {u.owner === localPlayer ? 'You' : opp.name}
                                      </span>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="niche-scoreboard">
                        <div className="score-cell">
                          <strong>You</strong>
                          <div>
                            Eff. Forage: <strong className="font-mono">{ev[localPlayer].effectiveForage}</strong> (Raw {ev[localPlayer].forage})
                          </div>
                          <div style={{ color: 'var(--ink-secondary)' }}>
                            Threat: {ev[localPlayer].threat}
                            {ev[localPlayer].unshieldedThreat > 0 ? ` · -${ev[localPlayer].unshieldedThreat} Scared` : ''}
                          </div>
                          {ev[localPlayer].overwhelmed && (
                            <div style={{ color: 'var(--accent-rust)', fontWeight: 700 }}>Overwhelmed!</div>
                          )}
                        </div>
                        <div className="score-cell">
                          <strong>{opp.name}</strong>
                          <div>
                            Eff. Forage: <strong className="font-mono">{ev[oppId].effectiveForage}</strong> (Raw {ev[oppId].forage})
                          </div>
                          <div style={{ color: 'var(--ink-secondary)' }}>
                            Threat: {ev[oppId].threat}
                            {ev[oppId].unshieldedThreat > 0 ? ` · -${ev[oppId].unshieldedThreat} Scared` : ''}
                          </div>
                          {ev[oppId].overwhelmed && (
                            <div style={{ color: 'var(--accent-rust)', fontWeight: 700 }}>Overwhelmed!</div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* PLAYER ECOSYSTEM */}
        <section className={`board-section ${isMyTurn && state.phase === 'daylight' ? 'active-turn' : ''}`}>
          <div className="board-header">
            <div className="bio-header-left">
              <img src={`/art/biologists/${me.biologistId}.webp`} alt={myBioDef.name} className="bio-header-avatar" />
              <span className="bio-name">{me.name} (You)</span>
              <span className="brand-sub">{myBioDef.name}</span>
              <AspectBadges aspects={myBioDef.aspects} />
              <span className="stage-tag">Stage {['I', 'II', 'III'][me.successionStage - 1]}</span>
              {me.passed && <span className="stage-tag">Passed</span>}
            </div>
            <div className="biomass-meter">
              <div className="biomass-bar-track">
                <div className="biomass-bar-fill" style={{ width: `${Math.min(100, (myBiomass / state.biomassGoal) * 100)}%` }} />
              </div>
              <span className="biomass-num">
                {myBiomass} / {state.biomassGoal} Bio
              </span>
            </div>
          </div>

          <div className="resource-strip" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <span>
                Ready Plant Mana: <strong className="font-mono">{myMana.total}</strong>
                {myMana.byAspect.A > 0 ? ` (${myMana.byAspect.A}A)` : ''}
                {myMana.byAspect.Q > 0 ? ` (${myMana.byAspect.Q}Q)` : ''}
                {myMana.byAspect.U > 0 ? ` (${myMana.byAspect.U}U)` : ''}
              </span>
              <span>{supplyLine(me)}</span>
              <span>
                Deck: {me.drawPile.length} · Discard: {me.discardPile.length}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {canArisBurn && (
                <button
                  id="btn-aris-burn"
                  className="btn btn-sm btn-warn"
                  onClick={() => setIntent({ kind: 'bio_aris_burn' })}
                >
                  Dr. Solis: Burn Plant (+1A Mana)
                </button>
              )}
              {canMaraShift && (
                <button
                  id="btn-mara-shift"
                  className="btn btn-sm btn-primary"
                  onClick={() => setIntent({ kind: 'bio_mara_shift' })}
                >
                  Dr. Vance: Shift Drift/Lurk
                </button>
              )}
            </div>
          </div>

          {me.board.length === 0 ? (
            <div className="empty-state">
              Play a Plant from your hand below to start growing your ecosystem.
            </div>
          ) : (
            <div className="board-grid">
              {me.board.map(u => {
                const def = cardDef(u.defId);
                const targetable = isValidBoardTarget(u);
                const canContest =
                  isMyTurn &&
                  state.phase === 'daylight' &&
                  state.activeNiches.length > 0 &&
                  !u.stressed &&
                  u.location.zone === 'home' &&
                  (def.kind === 'Prey' || def.kind === 'Predator') &&
                  ((def.forage ?? 0) > 0 || (def.threat ?? 0) > 0);
                const canUseAbility =
                  isMyTurn && state.phase === 'daylight' && !u.stressed && !u.exerted && Boolean(def.canExertAbility);

                return (
                  <CardFrame
                    key={u.uid}
                    defId={u.defId}
                    boardUnit={u}
                    gameState={state}
                    compact
                    targetable={targetable}
                    selected={intent?.kind === 'contest' && intent.creatureUid === u.uid}
                    onClick={targetable ? () => handleBoardUnitClick(u) : undefined}
                    onInspect={() => setInspectedUnit({ defId: u.defId, boardUnit: u })}
                    actionSlot={
                      canContest || canUseAbility ? (
                        <>
                          {canContest && (
                            <button
                              className="btn btn-sm btn-primary"
                              onClick={e => {
                                e.stopPropagation();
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
                              className="btn btn-sm btn-warn"
                              onClick={e => {
                                e.stopPropagation();
                                setIntent({ kind: 'ability_target', sourceUid: u.uid });
                              }}
                            >
                              Exert
                            </button>
                          )}
                        </>
                      ) : undefined
                    }
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* HAND TRAY */}
        <section className="hand-tray">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <h2 style={{ fontSize: '1rem' }}>
                Your Hand ({me.hand.length}) —{' '}
                <span style={{ color: isMyTurn && state.phase === 'daylight' ? 'var(--brand-forest)' : 'var(--ink-muted)' }}>
                  {state.phase === 'daylight'
                    ? isMyTurn
                      ? 'Your Daylight Turn (Take 1 Action or Pass)'
                      : `Waiting for ${opp.name}...`
                    : state.phase === 'game_over'
                      ? 'Match Complete'
                      : 'Resolving Phase...'}
                </span>
              </h2>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                id="btn-barren-soil"
                className="btn btn-sm"
                disabled={!isMyTurn || state.phase !== 'daylight' || me.plantsPlayedThisGen >= me.maxPlantsThisGen}
                onClick={() => runAction({ type: 'PLAY_BARREN_SOIL', player: localPlayer })}
                title="Fallback 1/Gen: +1 colorless Plant Mana, 0 Food Supply"
              >
                Cultivate Barren Soil (+1M)
              </button>
              <button
                id="btn-hard-pass"
                className="btn btn-sm btn-danger"
                disabled={!isMyTurn || state.phase !== 'daylight'}
                onClick={() => runAction({ type: 'HARD_PASS', player: localPlayer })}
              >
                {state.firstPassedThisGen === null ? 'Hard Pass (Claim Initiative!)' : 'Hard Pass (End Daylight)'}
              </button>
            </div>
          </div>

          {me.hand.length === 0 ? (
            <div className="empty-state">No cards remaining in hand this Generation.</div>
          ) : (
            <div className="hand-grid">
              {me.hand.map((defId, idx) => {
                const check = canPlayCard(state, localPlayer, idx);
                return (
                  <CardFrame
                    key={`${defId}-${idx}`}
                    defId={defId}
                    playable={isMyTurn && state.phase === 'daylight' && check.ok}
                    disabledReason={!check.ok ? check.reason : undefined}
                    onClick={() => handleHandCardClick(idx)}
                  />
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* RIGHT SIDEBAR: BIOLOGIST STAGES & LIVE FIELD LOG */}
      <aside className="sidebar">
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="sidebar-bio-header">
            <img
              src={`/art/biologists/${me.biologistId}.webp`}
              alt={myBioDef.name}
              className="bio-portrait-frame bio-portrait-sidebar"
            />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                <h3 style={{ fontSize: '0.96rem', lineHeight: 1.2 }}>{myBioDef.name}</h3>
                <AspectBadges aspects={myBioDef.aspects} size={17} />
              </div>
              <div className="brand-sub" style={{ marginTop: 2 }}>{myBioDef.title}</div>
              <span className="stage-tag" style={{ display: 'inline-block', marginTop: 6 }}>
                Stage {['I', 'II', 'III'][me.successionStage - 1]}
              </span>
            </div>
          </div>
          {myBioDef.stages.map((txt, idx) => (
            <div key={idx} className={`stage-item ${me.successionStage >= idx + 1 ? 'unlocked' : ''}`}>
              {me.successionStage >= idx + 1 ? 'Active · ' : 'Locked · '}
              {txt}
            </div>
          ))}
        </div>

        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '0.95rem' }}>Ecosystem Log</h3>
            <span className="stage-tag">{mode === 'online' ? 'Live 1v1' : 'Solo vs AI'}</span>
          </div>
          <div className="log-list">
            {[...state.log].reverse().map((entry, idx) => (
              <div key={idx} className="log-item">
                <strong>Gen {entry.gen}:</strong> {entry.text}
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* SPECIMEN INSPECT MODAL (full Frame 1 card view from any board tile) */}
      {inspectedUnit && (
        <div className="inspect-backdrop" onClick={() => setInspectedUnit(null)} role="dialog" aria-modal="true">
          <div className="inspect-modal" onClick={e => e.stopPropagation()}>
            <CardFrame
              defId={inspectedUnit.defId}
              boardUnit={inspectedUnit.boardUnit}
              gameState={state}
            />
            <button
              type="button"
              className="btn btn-sm"
              style={{ alignSelf: 'center', marginTop: 8 }}
              onClick={() => setInspectedUnit(null)}
            >
              Close Specimen
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
