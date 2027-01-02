import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { chooseAiAction } from './engine/ai';
import { BIOLOGIST_IDS, BIOLOGISTS, biologistPortraitFocus, biologistPortraitSrc, CARDS } from './engine/cards';
import { applyAction, createGame, getPlayerBiomass } from './engine/engine';
import { TUTORIAL_STEPS } from './engine/tutorialScript';
import type { BiologistDef, GameAction, GameState, PlayerId } from './engine/types';
import { ArenaView } from './components/ArenaView';
import { AspectBadges } from './components/CardFrame';
import { CardForgeView } from './components/CardForgeView';
import { FieldGuideView } from './components/FieldGuideView';
import { FieldReportModal } from './components/FieldReportModal';
import { TutorialOverlay } from './components/TutorialOverlay';
import { auth, getStandaloneAuthUrl, signInWithGoogle, signOutUser } from './firebase';
import { flushPendingFieldReports, initGlobalDiagnosticListeners } from './services/feedbackService';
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

type ScreenMode = 'title' | 'solo' | 'online' | 'forge' | 'tutorial';
type LobbySubMode = 'solo' | 'online';

export function App() {
  const [screen, setScreen] = useState<ScreenMode>(() =>
    typeof window !== 'undefined' && window.location.hash === '#forge' ? 'forge' : 'title'
  );
  const [lobbyMode, setLobbyMode] = useState<LobbySubMode>('solo');
  const [compendiumOpen, setCompendiumOpen] = useState(false);
  const [titleReportOpen, setTitleReportOpen] = useState(false);
  const [muted, setMuted] = useState(() => sfx.isMuted());

  useEffect(() => {
    initGlobalDiagnosticListeners();
  }, []);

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
  const [chosenBio, setChosenBio] = useState<BiologistDef['id']>('aris_solis');
  const [rivalBio, setRivalBio] = useState<'auto' | BiologistDef['id']>('auto');

  const ALL_BIOS: BiologistDef['id'][] = BIOLOGIST_IDS;

  function pickAutoRival(bio: BiologistDef['id']): BiologistDef['id'] {
    const others = ALL_BIOS.filter(b => b !== bio);
    return others[Math.floor(Math.random() * others.length)] ?? 'mara_vance';
  }

  // Solo Match State
  const [soloState, setSoloState] = useState<GameState>(() =>
    createGame({
      p1Name: 'You',
      p2Name: 'Bot Rival',
      p1Biologist: 'aris_solis',
      p2Biologist: 'mara_vance',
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

  // Interactive Field Tutorial State
  const [tutorialStepIndex, setTutorialStepIndex] = useState(0);
  const [tutorialState, setTutorialState] = useState<GameState>(() => TUTORIAL_STEPS[0].buildState!());
  const [tutorialCoachHint, setTutorialCoachHint] = useState<string | null>(null);
  const [tutorialDuskOpen, setTutorialDuskOpen] = useState(false);
  const tutorialAdvanceAfterDuskRef = useRef(false);
  const tutorialSawDuskOpenRef = useRef(false);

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

      void flushPendingFieldReports();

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
      let speed = 1;
      try {
        const raw = Number(window.localStorage.getItem('ba_anim_speed_v2'));
        if (raw === 0.5 || raw === 1 || raw === 1.5 || raw === 2.5) speed = raw;
      } catch {
        speed = 1;
      }
      const baseMs = soloState.phase === 'daylight' ? 1450 : 840;
      const delayMs = Math.max(360, Math.round(baseMs / speed));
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

  function goToTutorialStep(idx: number) {
    const clamped = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, idx));
    const step = TUTORIAL_STEPS[clamped];
    tutorialAdvanceAfterDuskRef.current = false;
    tutorialSawDuskOpenRef.current = false;
    setTutorialDuskOpen(false);
    setTutorialCoachHint(null);
    setTutorialStepIndex(clamped);
    if (step?.buildState) {
      setTutorialState(step.buildState());
    }
  }

  function startTutorial() {
    sfx.phaseChime();
    goToTutorialStep(0);
    setScreen('tutorial');
  }

  function executeTutorialAction(action: GameAction, fromAutoDemo = false) {
    const step = TUTORIAL_STEPS[tutorialStepIndex];
    if (!step) return;
    if (step.interactivePrompt && step.matchesAction && !fromAutoDemo && !step.matchesAction(action, tutorialState)) {
      setTutorialCoachHint(step.wrongActionHint ?? 'Follow the green YOUR MOVE prompt (or click Show Me →).');
      return;
    }
    try {
      let next = applyAction(tutorialState, action);
      if (step.afterAction) {
        next = step.afterAction(next);
      }
      setTutorialCoachHint(null);
      setTutorialState(next);
      if (action.type === 'HARD_PASS' && next.lastDuskReport) {
        tutorialAdvanceAfterDuskRef.current = true;
        tutorialSawDuskOpenRef.current = false;
      } else if (tutorialStepIndex + 1 < TUTORIAL_STEPS.length) {
        setTutorialStepIndex(prev => Math.min(TUTORIAL_STEPS.length - 1, prev + 1));
      }
    } catch (err) {
      setTutorialCoachHint(err instanceof Error ? err.message : 'Try the highlighted action or click Show Me →.');
    }
  }

  function handleTutorialAutoDemo() {
    const step = TUTORIAL_STEPS[tutorialStepIndex];
    if (!step) return;
    const demo = step.autoDemoAction?.(tutorialState);
    if (demo) {
      executeTutorialAction(demo, true);
    } else {
      goToTutorialStep(tutorialStepIndex + 1);
    }
  }

  function handleTutorialRecapChange(active: boolean) {
    setTutorialDuskOpen(active);
    if (active) {
      tutorialSawDuskOpenRef.current = true;
    } else if (tutorialAdvanceAfterDuskRef.current && tutorialSawDuskOpenRef.current) {
      tutorialAdvanceAfterDuskRef.current = false;
      tutorialSawDuskOpenRef.current = false;
      goToTutorialStep(tutorialStepIndex + 1);
    }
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
      {/* ===== SCENE 0: INTERACTIVE FIELD TUTORIAL (LIVE TABLETOP) ===== */}
      {screen === 'tutorial' && (
        <>
          <ArenaView
            state={tutorialState}
            localPlayer="p1"
            mode="tutorial"
            onDispatch={action => executeTutorialAction(action, false)}
            onNewMatch={() => goToTutorialStep(0)}
            onExitToMenu={() => {
              setTutorialDuskOpen(false);
              setScreen('title');
            }}
            onOpenCompendium={() => setCompendiumOpen(true)}
            onRecapActiveChange={handleTutorialRecapChange}
          />
          <TutorialOverlay
            stepIndex={tutorialStepIndex}
            coachHint={tutorialCoachHint}
            pausedForDusk={tutorialDuskOpen}
            onNext={() => goToTutorialStep(tutorialStepIndex + 1)}
            onBack={() => goToTutorialStep(tutorialStepIndex - 1)}
            onJumpToStep={goToTutorialStep}
            onAutoDemo={handleTutorialAutoDemo}
            onStartSolo={() => startSoloMatch(chosenBio)}
            onExit={() => {
              setTutorialDuskOpen(false);
              setScreen('title');
            }}
          />
        </>
      )}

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

      {/* ===== SCENE 3: CINEMATIC GAME TITLE SCREEN & EXPEDITION LOBBY ===== */}
      {(screen === 'title' || (screen === 'online' && !isPlayingOnline)) && (
        <div className="title-screen title-game-shell">
          {/* Painted living-valley key art + sunlit atmospheric particles */}
          <div className="title-backdrop-art" aria-hidden="true" />
          <div className="title-atmosphere-veil" aria-hidden="true" />
          <div className="title-spores" aria-hidden="true">
            <span className="spore s1" />
            <span className="spore s2" />
            <span className="spore s3" />
            <span className="spore s4" />
            <span className="spore s5" />
            <span className="spore s6" />
          </div>

          {/* Minimal Top-Right Carved Brass Utility Bar */}
          <div className="title-top-dock">
            <button
              type="button"
              id="nav-tutorial"
              className="dock-btn dock-btn-tutorial"
              onClick={startTutorial}
              title="Interactive 3-minute Field Briefing — learn to read the food chain, Stress, Niches & Weather"
            >
              🎓 Field Tutorial
            </button>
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
              📖 Compendium
            </button>
            <button
              type="button"
              id="btn-title-report"
              className="dock-btn"
              title="Dispatch a playtest bug report, balance note, or card idea"
              onClick={() => {
                sfx.brassClick();
                setTitleReportOpen(true);
              }}
            >
              ⚑ Report
            </button>
            <button
              type="button"
              id="btn-title-sfx"
              className="dock-btn dock-btn-icon"
              onClick={() => setMuted(sfx.toggleMute())}
              title={muted ? 'Unmute Sound' : 'Mute Sound'}
            >
              {muted ? '🔇' : '🔊'}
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
                Sign In
              </button>
            )}
          </div>

          {/* Alerts floating cleanly without shifting layout */}
          {(authBanner || onlineError) && (
            <div className="title-alerts-stack">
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
            </div>
          )}

          {/* Waiting for Online Challenger Overlay */}
          {screen === 'online' && activeRoomCode && onlineMatch && onlineMatch.status === 'waiting' ? (
            <div className="title-waiting-stage">
              <section className="expedition-folio waiting-folio">
                <span className="folio-eyebrow">EXPEDITION TABLE OPEN</span>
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
            </div>
          ) : (
            /* ASYMMETRIC GAME MAIN MENU: LEFT COMMAND COLUMN + RIGHT OPEN-VISTA PORTRAIT BANNERS */
            <div className="title-game-layout">
              {/* LEFT COLUMN: GAME EMBLEM, MODE TOGGLE, SELECTED BIOLOGIST DOSSIER & PLAY CTA */}
              <div className="title-command-col">
                <header className="title-crest title-crest-left">
                  <div className="title-crest-mark">
                    <svg viewBox="0 0 64 42" width="44" height="28" aria-hidden="true">
                      <path
                        d="M32 4 36.5 15.5 48 20 36.5 24.5 32 36 27.5 24.5 16 20 27.5 15.5Z"
                        fill="rgba(229,196,117,0.22)"
                        stroke="#f5df9f"
                        strokeWidth="1.7"
                        strokeLinejoin="round"
                      />
                      <circle cx="32" cy="20" r="4" fill="#34d399" stroke="#f5df9f" strokeWidth="1.4" />
                      <path
                        d="M6 20c5-6 11-8 18-8M58 20c-5-6-11-8-18-8M6 20c5 6 11 8 18 8M58 20c-5 6-11 8-18 8"
                        fill="none"
                        stroke="#c8a256"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="title-eyebrow">ECOSYSTEM STRATEGY CARD GAME</span>
                  </div>
                  <h1 className="font-display title-logo">
                    Biomass
                    <span className="title-logo-sub">Accumulators</span>
                  </h1>
                  <p className="title-tagline">
                    Weave a living 3-tier food chain · Contest wild Niches · First to 26 Biomass
                  </p>
                </header>

                {/* Carved Brass Mode Switcher */}
                <div className="title-mode-rail">
                  <button
                    type="button"
                    id="nav-play"
                    className={`title-mode-tab ${lobbyMode === 'solo' ? 'is-active' : ''}`}
                    onClick={() => {
                      sfx.brassClick();
                      setLobbyMode('solo');
                    }}
                  >
                    <span className="mode-dot" />
                    Solo Expedition
                  </button>
                  <button
                    type="button"
                    id="nav-online"
                    className={`title-mode-tab ${lobbyMode === 'online' ? 'is-active' : ''}`}
                    onClick={() => {
                      sfx.brassClick();
                      setLobbyMode('online');
                    }}
                  >
                    <span className="mode-dot" />
                    Online 1v1{activeRoomCode ? ` · ${activeRoomCode}` : ''}
                  </button>
                  <button
                    type="button"
                    id="btn-title-tutorial"
                    className="title-tutorial-pill"
                    onClick={startTutorial}
                    title="Snappy 3-minute interactive Field Briefing"
                  >
                    🎓 3-Min Tutorial
                  </button>
                </div>

                {/* Selected Biologist Field Dossier (DL-026 Base Passive + Single-Use Ability + Signature Card) */}
                {(() => {
                  const activeBio = BIOLOGISTS[chosenBio];
                  const sigCard = CARDS[activeBio.signatureCardId];
                  return (
                    <div className="title-bio-dossier">
                      <div className="dossier-head">
                        <div>
                          <div className="dossier-kicker">{activeBio.biomeName.toUpperCase()}</div>
                          <h2 className="font-display dossier-name">{activeBio.name}</h2>
                          <div className="dossier-role">{activeBio.title}</div>
                        </div>
                        <AspectBadges aspects={activeBio.aspects} size={20} />
                      </div>
                      <p className="dossier-quote">“{activeBio.tagline}”</p>
                      <div className="dossier-epochs">
                        <div className="dossier-epoch-line">
                          <span className="dossier-ep-badge">P</span>
                          <span className="dossier-ep-text">
                            <strong>{activeBio.basePassive.name}:</strong> {activeBio.basePassive.text}
                          </span>
                        </div>
                        <div className="dossier-epoch-line">
                          <span className="dossier-ep-badge">1×</span>
                          <span className="dossier-ep-text">
                            <strong>{activeBio.singleUse.name}</strong> ({activeBio.singleUse.cost}E · {activeBio.singleUse.prereqLabel}): {activeBio.singleUse.text}
                          </span>
                        </div>
                        {sigCard && (
                          <div className="dossier-epoch-line">
                            <span className="dossier-ep-badge">★</span>
                            <span className="dossier-ep-text">
                              <strong>Pack {activeBio.signaturePack === 2 ? 'II' : 'III'} Signature — {sigCard.name}:</strong> {sigCard.rulesText}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Launch Controls */}
                {lobbyMode === 'solo' ? (
                  <div className="title-launch-zone">
                    <div className="rival-portrait-bar rival-portrait-bar-10">
                      <span className="rival-picker-lbl">RIVAL</span>
                      <button
                        type="button"
                        className={`rival-orb ${rivalBio === 'auto' ? 'is-active' : ''}`}
                        onClick={() => {
                          sfx.brassClick();
                          setRivalBio('auto');
                        }}
                        title="Random Rival Biologist"
                      >
                        <span className="rival-orb-auto">?</span>
                        <span className="rival-orb-name">Auto</span>
                      </button>
                      {ALL_BIOS.map(bid => (
                        <button
                          key={bid}
                          type="button"
                          id={`select-rival-${bid}`}
                          className={`rival-orb ${rivalBio === bid ? 'is-active' : ''}`}
                          onClick={() => {
                            sfx.brassClick();
                            setRivalBio(bid);
                          }}
                          title={`Face ${BIOLOGISTS[bid].name} (${BIOLOGISTS[bid].biomeName})`}
                        >
                          <img
                            src={biologistPortraitSrc(bid, 1)}
                            alt={BIOLOGISTS[bid].name}
                            className="rival-orb-img"
                            style={{ objectPosition: biologistPortraitFocus(bid, 1) }}
                          />
                          <span className="rival-orb-name">{BIOLOGISTS[bid].name.replace(/^(Dr\.|Prof\.)\s*/, '').split(' ')[0]}</span>
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      id="btn-launch-solo"
                      className="game-play-cta"
                      onClick={() => startSoloMatch(chosenBio)}
                    >
                      <span className="cta-flare" aria-hidden="true" />
                      <span className="cta-main">BEGIN EXPEDITION</span>
                      <span className="cta-sub">Play as {BIOLOGISTS[chosenBio].name}</span>
                    </button>
                  </div>
                ) : (
                  <div className="title-online-zone">
                    <button
                      type="button"
                      id="btn-create-room"
                      className="game-play-cta"
                      disabled={onlineBusy}
                      onClick={handleCreateRoom}
                    >
                      <span className="cta-flare" aria-hidden="true" />
                      <span className="cta-main">{onlineBusy ? 'OPENING TABLE…' : 'HOST 1V1 DUEL'}</span>
                      <span className="cta-sub">Create Room as {BIOLOGISTS[chosenBio].name}</span>
                    </button>

                    <div className="title-join-strip">
                      <input
                        id="input-room-code"
                        className="folio-input"
                        placeholder="ROOM CODE"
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

                    {user && myRooms.length > 0 && (
                      <div className="title-recent-rooms">
                        {myRooms.slice(0, 3).map(r => (
                          <button
                            key={r.roomCode}
                            type="button"
                            className="folio-btn btn-sm"
                            onClick={() => {
                              setActiveRoomCode(r.roomCode);
                              setScreen('online');
                            }}
                          >
                            <span className="font-mono">{r.roomCode}</span> · {r.hostName} vs {r.guestName || 'Open'}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* RIGHT OPEN VISTA: 4 SCULPTED OIL-PAINTED BIOLOGIST BANNERS */}
              <div className="title-roster-stage">
                <div className="roster-label-line">
                  <span className="roster-kicker">SELECT YOUR BIOLOGIST</span>
                  <span className="roster-rule" />
                </div>
                <div className="bio-banner-row">
                  {ALL_BIOS.map(bid => {
                    const b = BIOLOGISTS[bid];
                    const selected = chosenBio === bid;
                    return (
                      <div
                        key={bid}
                        id={`select-bio-${bid}`}
                        className={`bio-banner-card aspect-banner-${b.aspects[0]} ${selected ? 'is-selected' : ''}`}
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
                        <img
                          src={biologistPortraitSrc(bid, 1)}
                          alt={b.name}
                          className="bio-banner-art"
                          style={{ objectPosition: biologistPortraitFocus(bid, 1) }}
                        />
                        <div className="bio-banner-scrim" />
                        <div className="bio-banner-top">
                          <AspectBadges aspects={b.aspects} size={17} />
                          {selected && <span className="bio-banner-seal">★ ACTIVE</span>}
                        </div>
                        <div className="bio-banner-foot">
                          <strong className="font-display bio-banner-name">{b.name}</strong>
                          <span className="bio-banner-title">{b.title}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===== SLIDE-OVER FIELD COMPENDIUM & MATCH LOG JOURNAL ===== */}
      {compendiumOpen && (
        <div
          className="compendium-backdrop"
          onClick={() => setCompendiumOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Field Compendium"
        >
          <div className="compendium-drawer compendium-journal" onClick={e => e.stopPropagation()}>
            <div className="compendium-header">
              <div>
                <span className="folio-eyebrow">NATURALIST FIELD JOURNAL</span>
                <h2 className="font-display compendium-title">Compendium &amp; Expedition Log</h2>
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
                ✕ Return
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

      {/* ===== TITLE SCREEN FIELD REPORT MODAL ===== */}
      <FieldReportModal
        open={titleReportOpen}
        onClose={() => setTitleReportOpen(false)}
        state={null}
        extras={{ mode: 'title', screen }}
        reporterName={user?.displayName || undefined}
      />
    </>
  );
}
