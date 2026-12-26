import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { chooseAiAction } from './engine/ai';
import { BIOLOGISTS } from './engine/cards';
import { applyAction, createGame, getPlayerBiomass } from './engine/engine';
import type { BiologistDef, GameAction, GameState, PlayerId } from './engine/types';
import { ArenaView } from './components/ArenaView';
import { AspectBadges } from './components/CardFrame';
import { FieldGuideView } from './components/FieldGuideView';
import { auth, getStandaloneAuthUrl, signInWithGoogle, signOutUser } from './firebase';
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

type NavTab = 'play' | 'online' | 'guide';

export function App() {
  const [tab, setTab] = useState<NavTab>('play');
  const [user, setUser] = useState<User | null>(null);
  const [authBanner, setAuthBanner] = useState<{ text: string; url?: string } | null>(null);

  // Solo Match State (playable immediately with zero sign-in wall)
  const [soloBiologist, setSoloBiologist] = useState<BiologistDef['id']>('aris');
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
  const [onlineBiologist, setOnlineBiologist] = useState<BiologistDef['id']>('aris');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [onlineMatch, setOnlineMatch] = useState<OnlineMatchDoc | null>(null);
  const [myRooms, setMyRooms] = useState<OnlineMatchDoc[]>([]);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineBusy, setOnlineBusy] = useState(false);

  // Saved Match History
  const [records, setRecords] = useState<MatchRecordDoc[]>([]);

  const aiTimerRef = useRef<number | null>(null);

  // Firebase Auth & Scoped Firestore Listeners (strictly inside onAuthStateChanged)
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

  // Subscribe to Active Online Room Document (only when authenticated & room joined)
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

  // Automatic AI Turn Loop for Solo Matches
  useEffect(() => {
    if (aiTimerRef.current) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (soloState.phase === 'game_over') return;

    const aiNeedsToAct =
      (soloState.phase === 'dawn_choice' && !soloState.dawnConfirmed.p2) ||
      (soloState.phase === 'daylight' && soloState.activePlayer === 'p2') ||
      (soloState.phase === 'dusk_drift' && soloState.activePlayer === 'p2');

    if (aiNeedsToAct) {
      aiTimerRef.current = window.setTimeout(() => {
        setSoloState(prev => {
          if (prev.phase === 'game_over') return prev;
          const act = chooseAiAction(prev, 'p2');
          return applyAction(prev, act);
        });
      }, 420);
    }

    return () => {
      if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    };
  }, [soloState]);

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

  function startSoloMatch(bio: BiologistDef['id']) {
    setSoloBiologist(bio);
    setSoloRecordSaved(false);
    setSoloState(
      createGame({
        p1Name: user?.displayName?.split(' ')[0] || 'You',
        p2Name: 'Bot Rival',
        p1Biologist: bio,
        p2Biologist: bio === 'aris' ? 'mara' : 'aris',
        seed: Math.floor(Date.now() % 1_000_000),
      })
    );
    setTab('play');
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
      const created = await createOnlineMatch(onlineBiologist);
      setActiveRoomCode(created.roomCode);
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
      const joined = await joinOnlineMatch(targetCode, onlineBiologist);
      setActiveRoomCode(joined.roomCode);
      setJoinCodeInput('');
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

  return (
    <div className="app-shell">
      <header className="top-nav">
        <div className="brand-lockup">
          <h1>Biomass Accumulators</h1>
          <span className="brand-sub">1v1 Ecosystem Card Game · First to 25 Biomass</span>
        </div>

        <nav className="nav-controls" aria-label="Main navigation">
          <button
            id="nav-play"
            className={`btn ${tab === 'play' ? 'btn-tab-active' : ''}`}
            onClick={() => setTab('play')}
          >
            Solo vs. AI
          </button>
          <button
            id="nav-online"
            className={`btn ${tab === 'online' ? 'btn-tab-active' : ''}`}
            onClick={() => setTab('online')}
          >
            Online 1v1 Room{activeRoomCode ? ` (${activeRoomCode})` : ''}
          </button>
          <button
            id="nav-guide"
            className={`btn ${tab === 'guide' ? 'btn-tab-active' : ''}`}
            onClick={() => setTab('guide')}
          >
            Field Guide &amp; Log
          </button>

          {user ? (
            <button id="btn-signout" className="btn btn-sm" onClick={() => signOutUser()}>
              {user.displayName?.split(' ')[0] || 'Signed In'} · Sign Out
            </button>
          ) : (
            <button id="btn-signin" className="btn btn-primary btn-sm" onClick={() => ensureSignedIn()}>
              Sign in with Google
            </button>
          )}
        </nav>
      </header>

      {authBanner && (
        <div className="action-prompt alert-warn" role="alert">
          <span>{authBanner.text}</span>
          <div style={{ display: 'flex', gap: 8 }}>
            {authBanner.url && (
              <a
                href={authBanner.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm btn-primary"
                style={{ textDecoration: 'none' }}
              >
                Open in Browser to Sign In
              </a>
            )}
            <button className="btn btn-sm" onClick={() => setAuthBanner(null)}>
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: SOLO VS AI */}
      {tab === 'play' && (
        <main style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="panel-inset" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
              <strong>Choose Biologist:</strong> Switch decks anytime to test Arid Aggro vs. Aquatic+Umbral Drift/Lurk.
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {(['aris', 'mara'] as BiologistDef['id'][]).map(bid => (
                <button
                  key={bid}
                  id={`btn-solo-${bid}`}
                  className={`btn btn-sm bio-chip-btn ${soloBiologist === bid ? 'btn-primary' : ''}`}
                  onClick={() => startSoloMatch(bid)}
                >
                  <img src={`/art/biologists/${bid}.webp`} alt={BIOLOGISTS[bid].name} className="bio-mini-avatar" />
                  <span>Play {BIOLOGISTS[bid].name}</span>
                </button>
              ))}
            </div>
          </div>

          <ArenaView
            state={soloState}
            localPlayer="p1"
            mode="solo"
            onDispatch={action => setSoloState(prev => applyAction(prev, action))}
            onSaveRecord={handleSaveSoloRecord}
            recordSaved={soloRecordSaved}
            onNewMatch={() => startSoloMatch(soloBiologist)}
          />
        </main>
      )}

      {/* TAB 2: ONLINE 1V1 MULTIPLAYER */}
      {tab === 'online' && (
        <main style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {onlineError && (
            <div className="action-prompt alert-error" role="alert">
              <span>{onlineError}</span>
              <button className="btn btn-sm" onClick={() => setOnlineError(null)}>
                Dismiss
              </button>
            </div>
          )}

          {activeRoomCode && onlineMatch && onlineMatch.status === 'waiting' && (
            <section className="panel">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <h2 style={{ fontSize: '1.2rem' }}>Room Ready — Share This Code With Your Opponent</h2>
                  <p className="brand-sub" style={{ marginTop: 4 }}>
                    Waiting for a challenger to join with code <strong className="font-mono">{onlineMatch.roomCode}</strong>.
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="cost-pill" style={{ fontSize: '1.2rem', padding: '8px 16px', letterSpacing: '0.12em' }}>
                    {onlineMatch.roomCode}
                  </span>
                  <button
                    className="btn btn-danger"
                    onClick={async () => {
                      await deleteOnlineMatch(onlineMatch.roomCode);
                      setActiveRoomCode(null);
                    }}
                  >
                    Cancel Room
                  </button>
                </div>
              </div>
            </section>
          )}

          {activeRoomCode && onlineMatch && parsedOnlineState && onlineLocalPlayer ? (
            <ArenaView
              state={parsedOnlineState}
              localPlayer={onlineLocalPlayer}
              mode="online"
              roomCode={onlineMatch.roomCode}
              onDispatch={handleOnlineDispatch}
              onNewMatch={() => setActiveRoomCode(null)}
            />
          ) : (
            <section className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <h2 style={{ fontSize: '1.15rem' }}>Online 1v1 Playtest Lobby</h2>
                <p className="brand-sub" style={{ marginTop: 4 }}>
                  Pick your Biologist, create a 6-character room code, and share the link with a friend to play live turn-by-turn. Completed online matches are automatically logged to your Field Research Log.
                </p>
              </div>

              <div className="setup-grid">
                {(['aris', 'mara'] as BiologistDef['id'][]).map(bid => {
                  const b = BIOLOGISTS[bid];
                  return (
                    <div
                      key={bid}
                      className={`biologist-card ${onlineBiologist === bid ? 'chosen' : ''}`}
                      onClick={() => setOnlineBiologist(bid)}
                      style={{ cursor: 'pointer' }}
                    >
                      <div className="bio-card-hero">
                        <img
                          src={`/art/biologists/${bid}.webp`}
                          alt={b.name}
                          className="bio-portrait-frame"
                        />
                        <div className="bio-card-meta">
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                            <div>
                              <strong className="font-display" style={{ fontSize: '1.08rem' }}>
                                {b.name}
                              </strong>
                              <div className="brand-sub">{b.title}</div>
                            </div>
                            <AspectBadges aspects={b.aspects} />
                          </div>
                          <p style={{ margin: '6px 0 0', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>{b.tagline}</p>
                        </div>
                      </div>
                      <div className="stage-item unlocked">{b.stages[0]}</div>
                    </div>
                  );
                })}
              </div>

              <div className="setup-grid">
                <div className="panel-inset" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <h3 style={{ fontSize: '0.98rem' }}>Host a New 1v1 Room</h3>
                  <p className="brand-sub" style={{ margin: 0 }}>
                    Generates a 6-character code for your opponent to enter.
                  </p>
                  <button
                    id="btn-create-room"
                    className="btn btn-primary"
                    disabled={onlineBusy}
                    onClick={handleCreateRoom}
                  >
                    {onlineBusy ? 'Creating...' : `Create Room as ${BIOLOGISTS[onlineBiologist].name}`}
                  </button>
                </div>

                <div className="panel-inset" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <h3 style={{ fontSize: '0.98rem' }}>Join an Existing Room</h3>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      id="input-room-code"
                      className="input-field"
                      placeholder="Enter 6-char code (e.g. K7M2PX)"
                      maxLength={6}
                      value={joinCodeInput}
                      onChange={e => setJoinCodeInput(e.target.value.toUpperCase())}
                    />
                    <button
                      id="btn-join-room"
                      className="btn btn-primary"
                      disabled={onlineBusy || joinCodeInput.trim().length < 6}
                      onClick={() => handleJoinRoom()}
                    >
                      Join
                    </button>
                  </div>
                </div>
              </div>

              {user && myRooms.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <h3 style={{ fontSize: '0.96rem' }}>Your Active &amp; Recent Rooms</h3>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {myRooms.slice(0, 6).map(r => (
                      <button
                        key={r.roomCode}
                        className="btn btn-sm"
                        onClick={() => setActiveRoomCode(r.roomCode)}
                      >
                        <span className="font-mono">{r.roomCode}</span> · {r.status} · {r.hostName} vs {r.guestName || 'Open'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </main>
      )}

      {/* TAB 3: FIELD GUIDE & HISTORY */}
      {tab === 'guide' && (
        <FieldGuideView
          records={records}
          isSignedIn={Boolean(user)}
          onSignIn={() => {
            void ensureSignedIn();
          }}
        />
      )}
    </div>
  );
}
