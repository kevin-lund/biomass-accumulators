import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { chooseAiAction } from './engine/ai';
import { BIOLOGISTS } from './engine/cards';
import { applyAction, createGame, getPlayerBiomass } from './engine/engine';
import type { BiologistDef, GameAction, GameState, PlayerId } from './engine/types';
import { ArenaView } from './components/ArenaView';
import { AspectBadges } from './components/CardFrame';
import { CardForgeView } from './components/CardForgeView';
import { FieldGuideView } from './components/FieldGuideView';
import { auth, getStandaloneAuthUrl, signInWithGoogle, signOutUser } from './firebase';
import { sfx } from './services/sfx';
import {
  createOnlineMatch,
  deleteOnlineMatch,
  joinOnlineMatch,
  saveSoloMatchRecord,
  submitOnlineAction,
  subscribeToMatch,
  subscribeToMatchRecords,
  subscribeToUserMatches,
  type MatchRecordDoc,
  type OnlineMatchDoc,
} from './services/matchService';

type ScreenMode = 'title' | 'solo' | 'online' | 'forge';
type LobbySubMode = 'solo' | 'online';

export function App() {
  const [screen, setScreen] = useState<ScreenMode>(() =>
    typeof window !== 'undefined' && window.location.hash === '#forge' ? 'forge' : 'title'
  );
  const [lobbyMode, setLobbyMode] = useState<LobbySubMode>('solo');
  const [compendiumOpen, setCompendiumOpen] = useState(false);
  const [muted, setMuted] = useState(() => sfx.isMuted());

  // Sync #forge URL hash cleanly for instant dev reload into Card Forge Studio
  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === '#forge') setScreen('forge');
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (screen === 'forge') {
      if (window.location.hash !== '#forge') window.history.replaceState(null, '', '#forge');
    } else if (window.location.hash === '#forge') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, [screen]);

  const [user, setUser] = useState<User | null>(null);
  const [authBanner, setAuthBanner] = useState<{ text: string; url?: string } | null>(null);

  // Selected Biologist + optional Solo Rival Biologist for Title/Lobby
  const [chosenBio, setChosenBio] = useState<BiologistDef['id']>('aris');
  const [rivalBio, setRivalBio] = useState<'auto' | BiologistDef['id']>('auto');

  const ALL_BIOS: BiologistDef['id'][] = ['aris', 'mara', 'bramble', 'linnea'];

  function pickAutoRival(bio: BiologistDef['id']): BiologistDef['id'] {
    const others = ALL_BIOS.filter(b => b !== bio);
    return others[Math.floor(Math.random() * others.length)] ?? 'mara';
  }

  // Solo Match State
  const [soloState, setSoloState] = useState<GameState>(() =>
    createGame({
      p1Name: 'You',
      p2Name: 'Bot Rival',
      p1Biologist: 'aris',
      p2Biologist: 'mara',
      seed: Math.floor(Date.now() % 1_000_000),
    })
  );
  const [soloRecordSaved, setSoloRecordSaved] = useState(false);

  // Online 1v1 Room State
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [onlineMatch, setOnlineMatch] = useState<OnlineMatchDoc | null>(null);
  const [myRooms, setMyRooms] = useState<OnlineMatchDoc[]>([]);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineBusy, setOnlineBusy] = useState(false);

  // Saved Match History
  const [records, setRecords] = useState<MatchRecordDoc[]>([]);
  const [duskRecapOpen, setDuskRecapOpen] = useState(false);

  const aiTimerRef = useRef<number | null>(null);

  // Firebase Auth & Scoped Firestore Listeners
  useEffect(() => {
    let unsubRecords: (() => void) | null = null;
    let unsubRooms: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, current => {
      unsubRecords?.();
      unsubRooms?.();
      unsubRecords = null;
      unsubRooms = null;
      setUser(current);

      if (!current) {
        setRecords([]);
        setMyRooms([]);
        return;
      }

      unsubRecords = subscribeToMatchRecords(
        current.uid,
        data => setRecords(data),
        err => setOnlineError(err.message)
      );
      unsubRooms = subscribeToUserMatches(
        current.uid,
        data => setMyRooms(data),
        err => setOnlineError(err.message)
      );
    });

    return () => {
      unsubAuth();
      unsubRecords?.();
      unsubRooms?.();
    };
  }, []);

  // Subscribe to Active Online Room Document
  useEffect(() => {
    if (!user || !activeRoomCode) {
      setOnlineMatch(null);
      return;
    }
    const unsub = subscribeToMatch(
      activeRoomCode,
      match => setOnlineMatch(match),
      err => setOnlineError(err.message)
    );
    return () => unsub();
  }, [user, activeRoomCode]);

  // Automatic AI Turn Loop for Solo Matches (paced so every AI move is visible, paused during Dusk Theatre!)
  useEffect(() => {
    if (aiTimerRef.current) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (screen !== 'solo' || soloState.phase === 'game_over' || duskRecapOpen) return;

    const aiNeedsToAct =
      (soloState.phase === 'daylight' && soloState.activePlayer === 'p2') ||
      (soloState.phase === 'dusk_drift' && soloState.activePlayer === 'p2');

    if (aiNeedsToAct) {
      const delayMs = soloState.phase === 'daylight' ? 1050 : 580;
      aiTimerRef.current = window.setTimeout(() => {
        setSoloState(prev => {
          if (prev.phase === 'game_over') return prev;
          const act = chooseAiAction(prev, 'p2');
          return applyAction(prev, act);
        });
      }, delayMs);
    }

    return () => {
      if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    };
  }, [screen, soloState, duskRecapOpen]);

  async function ensureSignedIn(): Promise<boolean> {
    if (auth.currentUser) return true;
    setAuthBanner(null);
    const res = await signInWithGoogle();
    if (!res.ok) {
      if (res.needsExternalBrowser) {
        setAuthBanner({
          text: res.errorMessage || 'Open in a full browser tab to sign in with Google.',
          url: res.standaloneUrl || getStandaloneAuthUrl(),
        });
      } else if (res.errorMessage) {
        setAuthBanner({ text: res.errorMessage });
      }
      return false;
    }
    return true;
  }

  function startSoloMatch(bio: BiologistDef['id'], explicitRival?: BiologistDef['id']) {
    sfx.phaseChime();
    setChosenBio(bio);
    setSoloRecordSaved(false);
    setDuskRecapOpen(false);
    const p2Bio = explicitRival ?? (rivalBio === 'auto' ? pickAutoRival(bio) : rivalBio);
    setSoloState(
      createGame({
        p1Name: user?.displayName?.split(' ')[0] || 'You',
        p2Name: `${BIOLOGISTS[p2Bio].name.split(' ')[1] || 'Bot'} (AI)`,
        p1Biologist: bio,
        p2Biologist: p2Bio,
        seed: Math.floor(Date.now() % 1_000_000),
      })
    );
    setScreen('solo');
  }

  async function handleSaveSoloRecord() {
    if (!(await ensureSignedIn())) return;
    const p1Bio = getPlayerBiomass(soloState, 'p1');
    const p2Bio = getPlayerBiomass(soloState, 'p2');
    await saveSoloMatchRecord({
      playerBiologist: soloState.players.p1.biologistId,
      opponentBiologist: soloState.players.p2.biologistId,
      opponentName: soloState.players.p2.name,
      result: soloState.winner === 'p1' ? 'win' : 'loss',
      generations: soloState.generation,
      finalBiomass: p1Bio,
      opponentBiomass: p2Bio,
    });
    setSoloRecordSaved(true);
  }

  async function handleCreateRoom() {
    setOnlineError(null);
    if (!(await ensureSignedIn())) return;
    setOnlineBusy(true);
    try {
      const created = await createOnlineMatch(chosenBio);
      sfx.phaseChime();
      setActiveRoomCode(created.roomCode);
      setScreen('online');
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : String(err));
    } finally {
      setOnlineBusy(false);
    }
  }

  async function handleJoinRoom(codeToJoin?: string) {
    setOnlineError(null);
    if (!(await ensureSignedIn())) return;
    const targetCode = (codeToJoin ?? joinCodeInput).trim().toUpperCase();
    setOnlineBusy(true);
    try {
      const joined = await joinOnlineMatch(targetCode, chosenBio);
      sfx.phaseChime();
      setActiveRoomCode(joined.roomCode);
      setJoinCodeInput('');
      setScreen('online');
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : String(err));
    } finally {
      setOnlineBusy(false);
    }
  }

  async function handleOnlineDispatch(action: GameAction) {
    if (!onlineMatch) return;
    setOnlineError(null);
    try {
      await submitOnlineAction(onlineMatch.roomCode, action);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : String(err));
    }
  }

  let parsedOnlineState: GameState | null = null;
  if (onlineMatch && onlineMatch.stateJson) {
    try {
      parsedOnlineState = JSON.parse(onlineMatch.stateJson) as GameState;
    } catch {
      parsedOnlineState = null;
    }
  }

  const onlineLocalPlayer: PlayerId | null =
    user && onlineMatch
      ? onlineMatch.hostId === user.uid
        ? 'p1'
        : onlineMatch.guestId === user.uid
          ? 'p2'
          : null
      : null;

  const isPlayingOnline =
    screen === 'online' && activeRoomCode && onlineMatch && parsedOnlineState && onlineLocalPlayer;

  return (
    <>
      {/* ===== SCENE 1: SOLO FULL-VIEWPORT TABLETOP ===== */}
      {screen === 'solo' && (
        <ArenaView
          state={soloState}
          localPlayer="p1"
          mode="solo"
          onDispatch={action => setSoloState(prev => applyAction(prev, action))}
          onSaveRecord={handleSaveSoloRecord}
          recordSaved={soloRecordSaved}
          onNewMatch={() => startSoloMatch(chosenBio)}
          onExitToMenu={() => {
            setDuskRecapOpen(false);
            setScreen('title');
          }}
          onOpenCompendium={() => setCompendiumOpen(true)}
          onSwitchSoloBiologist={bio => startSoloMatch(bio)}
          onRecapActiveChange={setDuskRecapOpen}
        />
      )}

      {/* ===== SCENE 2: ONLINE 1V1 FULL-VIEWPORT TABLETOP ===== */}
      {isPlayingOnline && (
        <ArenaView
          state={parsedOnlineState!}
          localPlayer={onlineLocalPlayer!}
          mode="online"
          roomCode={onlineMatch!.roomCode}
          onDispatch={handleOnlineDispatch}
          onNewMatch={() => {
            setActiveRoomCode(null);
            setScreen('title');
            setLobbyMode('online');
          }}
          onExitToMenu={() => setScreen('title')}
          onOpenCompendium={() => setCompendiumOpen(true)}
        />
      )}

      {/* ===== SCENE 2B: CARD FORGE & POWER BUDGET DEV STUDIO ===== */}
      {screen === 'forge' && <CardForgeView onBack={() => setScreen('title')} />}

      {/* ===== SCENE 3: ATMOSPHERIC GAME TITLE SCREEN & EXPEDITION LOBBY ===== */}
      {(screen === 'title' || (screen === 'online' && !isPlayingOnline)) && (
        <div className="title-screen">
          {/* Painted atmospheric ecological backdrop */}
          <div className="title-backdrop-art" aria-hidden="true" />
          <div className="title-vignette" aria-hidden="true" />

          {/* Minimal Top-Right Diegetic Game Utility Dock */}
          <div className="title-top-dock">
            <button
              type="button"
              id="nav-forge"
              className="dock-btn dock-btn-brass"
              onClick={() => {
                sfx.brassClick();
                setScreen('forge');
              }}
            >
              ⚒ Card Forge
            </button>
            <button
              type="button"
              id="nav-guide"
              className="dock-btn"
              onClick={() => {
                sfx.brassClick();
                setCompendiumOpen(true);
              }}
            >
              📖 Field Compendium
            </button>
            <button
              type="button"
              id="btn-title-sfx"
              className="dock-btn"
              onClick={() => setMuted(sfx.toggleMute())}
              title={muted ? 'Unmute Sound' : 'Mute Sound'}
            >
              {muted ? '🔇 Muted' : '🔊 Sound'}
            </button>
            {user ? (
              <button
                type="button"
                id="btn-signout"
                className="dock-btn"
                onClick={() => signOutUser()}
              >
                {user.displayName?.split(' ')[0] || 'Explorer'} · Sign Out
              </button>
            ) : (
              <button
                type="button"
                id="btn-signin"
                className="dock-btn dock-btn-gold"
                onClick={() => ensureSignedIn()}
              >
                Sign in with Google
              </button>
            )}
          </div>

          <div className="title-center-stage">
            {/* Game Title Crest */}
            <header className="title-crest">
              <div className="title-emblem-svg" aria-hidden="true">
                <svg viewBox="0 0 64 42" width="58" height="38">
                  <path
                    d="M32 4 36.5 15.5 48 20 36.5 24.5 32 36 27.5 24.5 16 20 27.5 15.5Z"
                    fill="rgba(229,196,117,0.2)"
                    stroke="#f5df9f"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                  <circle cx="32" cy="20" r="4" fill="#34d399" stroke="#f5df9f" strokeWidth="1.4" />
                  <path
                    d="M8 20c5-6 10-8 16-8M56 20c-5-6-10-8-16-8M8 20c5 6 10 8 16 8M56 20c-5 6-10 8-16 8"
                    fill="none"
                    stroke="#c8a256"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <span className="title-eyebrow">COMPETITIVE ECOSYSTEM CARD GAME</span>
              <h1 className="font-display title-logo">Biomass Accumulators</h1>
              <div className="title-brass-rule" aria-hidden="true">
                <span className="rule-diamond">◆</span>
              </div>
              <p className="title-tagline">
                Link a 3-tier food chain · Harvest Niches &amp; Hunt Rivals · First to 20 Biomass
              </p>
            </header>

            {authBanner && (
              <div className="title-alert">
                <span>{authBanner.text}</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {authBanner.url && (
                    <a
                      href={authBanner.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="folio-btn folio-btn-primary btn-sm"
                      style={{ textDecoration: 'none' }}
                    >
                      Open Browser to Sign In
                    </a>
                  )}
                  <button type="button" className="folio-btn btn-sm" onClick={() => setAuthBanner(null)}>
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {onlineError && (
              <div className="title-alert alert-danger" role="alert">
                <span>{onlineError}</span>
                <button type="button" className="folio-btn btn-sm" onClick={() => setOnlineError(null)}>
                  Dismiss
                </button>
              </div>
            )}

            {/* Waiting for Online Challenger Overlay */}
            {screen === 'online' && activeRoomCode && onlineMatch && onlineMatch.status === 'waiting' ? (
              <section className="expedition-folio waiting-folio">
                <span className="folio-eyebrow">EXPEDITION ROOM OPEN</span>
                <h2 className="font-display folio-title">Awaiting Rival Biologist</h2>
                <p className="folio-copy">Share this 6-character code with your challenger to begin the live 1v1 duel:</p>
                <div className="room-code-plaque" id="waiting-room-code">
                  {onlineMatch.roomCode}
                </div>
                <div className="folio-actions">
                  <button
                    type="button"
                    className="folio-btn"
                    onClick={async () => {
                      await deleteOnlineMatch(onlineMatch.roomCode);
                      setActiveRoomCode(null);
                      setScreen('title');
                    }}
                  >
                    Cancel Room
                  </button>
                </div>
              </section>
            ) : (
              /* Main Expedition Ledger Folio */
              <section className="expedition-folio">
                {/* Mode Toggle Tabs inside Folio */}
                <div className="folio-mode-tabs">
                  <button
                    type="button"
                    id="nav-play"
                    className={`folio-tab ${lobbyMode === 'solo' ? 'active' : ''}`}
                    onClick={() => {
                      sfx.brassClick();
                      setLobbyMode('solo');
                    }}
                  >
                    Solo Expedition (vs. AI)
                  </button>
                  <button
                    type="button"
                    id="nav-online"
                    className={`folio-tab ${lobbyMode === 'online' ? 'active' : ''}`}
                    onClick={() => {
                      sfx.brassClick();
                      setLobbyMode('online');
                    }}
                  >
                    Online 1v1 Duel{activeRoomCode ? ` (${activeRoomCode})` : ''}
                  </button>
                </div>

                {/* Biologist Selection Showcase (All 4 v0.3 Biologists across all 5 Aspects!) */}
                <div className="bio-select-grid bio-select-grid-4">
                  {ALL_BIOS.map(bid => {
                    const b = BIOLOGISTS[bid];
                    const selected = chosenBio === bid;
                    return (
                      <div
                        key={bid}
                        id={`select-bio-${bid}`}
                        className={`title-bio-card ${selected ? 'is-selected' : ''}`}
                        onClick={() => {
                          sfx.brassClick();
                          setChosenBio(bid);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={e => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setChosenBio(bid);
                          }
                        }}
                      >
                        <div className="title-bio-portrait-wrap">
                          <img src={`/art/biologists/${bid}.webp`} alt={b.name} className="title-bio-portrait" />
                          {selected && <span className="selected-seal">SELECTED</span>}
                        </div>
                        <div className="title-bio-info">
                          <div className="title-bio-head">
                            <div>
                              <strong className="font-display title-bio-name">{b.name}</strong>
                              <div className="title-bio-role">{b.title}</div>
                            </div>
                            <AspectBadges aspects={b.aspects} size={16} />
                          </div>
                          <p className="title-bio-tagline">{b.tagline}</p>
                          <div className="title-bio-stage">
                            <strong>{b.epochAbilities[0].name}:</strong> {b.epochAbilities[0].text}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Launch Controls */}
                {lobbyMode === 'solo' ? (
                  <div className="folio-launch-bar folio-launch-stack">
                    <div className="rival-picker-row">
                      <span className="rival-picker-lbl">Rival AI:</span>
                      <button
                        type="button"
                        className={`rival-chip ${rivalBio === 'auto' ? 'is-active' : ''}`}
                        onClick={() => {
                          sfx.brassClick();
                          setRivalBio('auto');
                        }}
                      >
                        Auto
                      </button>
                      {ALL_BIOS.map(bid => (
                        <button
                          key={bid}
                          type="button"
                          id={`select-rival-${bid}`}
                          className={`rival-chip ${rivalBio === bid ? 'is-active' : ''}`}
                          onClick={() => {
                            sfx.brassClick();
                            setRivalBio(bid);
                          }}
                        >
                          {BIOLOGISTS[bid].name.replace(/^(Dr\.|Prof\.)\s*/, '')}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      id="btn-launch-solo"
                      className="brass-cta-primary"
                      onClick={() => startSoloMatch(chosenBio)}
                    >
                      Begin Solo Expedition as {BIOLOGISTS[chosenBio].name}
                    </button>
                  </div>
                ) : (
                  <div className="online-launch-grid">
                    <div className="online-pane">
                      <span className="online-pane-title">Host a 1v1 Duel</span>
                      <button
                        type="button"
                        id="btn-create-room"
                        className="brass-cta-primary"
                        disabled={onlineBusy}
                        onClick={handleCreateRoom}
                      >
                        {onlineBusy ? 'Opening Table...' : `Create Room (${BIOLOGISTS[chosenBio].name})`}
                      </button>
                    </div>

                    <div className="online-pane">
                      <span className="online-pane-title">Join by Room Code</span>
                      <div className="join-code-row">
                        <input
                          id="input-room-code"
                          className="folio-input"
                          placeholder="6-CHAR CODE"
                          maxLength={6}
                          value={joinCodeInput}
                          onChange={e => setJoinCodeInput(e.target.value.toUpperCase())}
                        />
                        <button
                          type="button"
                          id="btn-join-room"
                          className="folio-btn folio-btn-primary"
                          disabled={onlineBusy || joinCodeInput.trim().length < 6}
                          onClick={() => handleJoinRoom()}
                        >
                          Join Duel
                        </button>
                      </div>
                    </div>

                    {user && myRooms.length > 0 && (
                      <div className="recent-rooms-bar">
                        <span className="online-pane-title">Resume Active Rooms:</span>
                        <div className="recent-rooms-list">
                          {myRooms.slice(0, 5).map(r => (
                            <button
                              key={r.roomCode}
                              type="button"
                              className="folio-btn btn-sm"
                              onClick={() => {
                                setActiveRoomCode(r.roomCode);
                                setScreen('online');
                              }}
                            >
                              <span className="font-mono">{r.roomCode}</span> · {r.status} · {r.hostName} vs {r.guestName || 'Open'}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      )}

      {/* ===== SLIDE-OVER FIELD COMPENDIUM & MATCH LOG DRAWER ===== */}
      {compendiumOpen && (
        <div
          className="compendium-backdrop"
          onClick={() => setCompendiumOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Field Compendium"
        >
          <div className="compendium-drawer" onClick={e => e.stopPropagation()}>
            <div className="compendium-header">
              <div>
                <span className="folio-eyebrow">NATURALIST ARCHIVE</span>
                <h2 className="font-display compendium-title">Field Compendium &amp; Match Log</h2>
              </div>
              <button
                type="button"
                id="btn-close-compendium"
                className="folio-btn btn-sm"
                onClick={() => {
                  sfx.brassClick();
                  setCompendiumOpen(false);
                }}
              >
                ✕ Return to Table
              </button>
            </div>
            <div className="compendium-scroll">
              <FieldGuideView
                records={records}
                isSignedIn={Boolean(user)}
                onSignIn={() => {
                  void ensureSignedIn();
                }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
