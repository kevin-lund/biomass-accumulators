import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { otherPlayer } from '../engine/engine';
import type {
  DuskNicheReport,
  DuskNicheUnitSummary,
  DuskReport,
  NicheCombatStep,
  PlayerId,
} from '../engine/types';
import { sfx } from '../services/sfx';
import { CardFrame } from './CardFrame';
import { ForageIcon, ThreatIcon } from './Icons';
import { AnchoredExplainer, extractGlossaryEntries, type GlossaryEntry } from './KeywordGlossary';

export type AnimSpeed = 0.5 | 1 | 1.5 | 2.5;
const SPEED_CYCLE: AnimSpeed[] = [0.5, 1, 1.5, 2.5];

interface DuskTheatreProps {
  report: DuskReport;
  localPlayer: PlayerId;
  playerNames: Record<PlayerId, string>;
  initialSpeed?: AnimSpeed;
  onChangeSpeed?: (next: AnimSpeed) => void;
  onClose: () => void;
}

type TheatreStage =
  | { kind: 'niche'; id: string; label: string; niche: DuskNicheReport }
  | { kind: 'census'; id: string; label: string };

type ShowdownFocusMode = 'staging' | 'predator' | 'scare' | 'bounty' | 'harvest' | 'verdict';

interface ScareReductionInfo {
  before: number;
  after: number;
  delta: number;
  overwhelmed: boolean;
  immune: boolean;
}

interface ShowdownSnapshot {
  myForage: number;
  oppForage: number;
  myThreat: number;
  oppThreat: number;
  myHuntBio: number;
  oppHuntBio: number;
  myOverwhelmed: boolean;
  oppOverwhelmed: boolean;
  clashInfo: {
    myThreat: number;
    oppThreat: number;
    canceled: number;
    myBreakthrough: number;
    oppBreakthrough: number;
    losingSide: 'me' | 'opp' | null;
    breakthroughAmt: number;
  } | null;
  revealedUids: Set<string>;
  activatedUids: Set<string>;
  harvestedUids: Set<string>;
  stressedMap: Record<string, string>;
  hardyMap: Record<string, boolean>;
  jellyMap: Record<string, boolean>;
  ambushForageDelta: Record<string, number>;
  scareReductionMap: Record<string, ScareReductionInfo>;
  predatorLiveThreat: Record<string, number>;
  huntedUids: string[];
  verdict: Extract<NicheCombatStep, { type: 'niche_verdict' }> | null;
  activeStep: NicheCombatStep | null;
  focusMode: ShowdownFocusMode;
  preyComboCount: number;
}

interface ProjectileBeam {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  tone: 'forage' | 'threat' | 'ambush' | 'scare' | 'bounty' | 'weather';
  label?: string;
}

function stepDurationMs(step: NicheCombatStep | null, speed: AnimSpeed): number {
  const base = !step
    ? 600
    : step.type === 'ambush_flip'
      ? 1300
      : step.type === 'drift_drop'
        ? 1150
        : step.type === 'weather_hit'
          ? 1150
          : step.type === 'predator_threat'
            ? 960
            : step.type === 'predator_clash'
              ? 1820
              : step.type === 'scare_strike'
                ? 1680
                : step.type === 'prey_hunted'
                  ? 1180
                  : step.type === 'hunt_bounty'
                    ? 1260
                    : step.type === 'prey_forage'
                      ? 1040
                      : 0; // verdict rests cleanly until user clicks Next
  return Math.round(base / speed);
}

function stepFocusMode(step: NicheCombatStep | null): ShowdownFocusMode {
  if (!step) return 'staging';
  switch (step.type) {
    case 'ambush_flip':
    case 'drift_drop':
    case 'weather_hit':
      return 'staging';
    case 'predator_threat':
    case 'predator_clash':
      return 'predator';
    case 'scare_strike':
    case 'prey_hunted':
      return 'scare';
    case 'hunt_bounty':
      return 'bounty';
    case 'prey_forage':
      return 'harvest';
    case 'niche_verdict':
      return 'verdict';
  }
}

function stepPhaseTag(step: NicheCombatStep | null): { tag: string; tone: string } {
  if (!step) return { tag: 'STAGING', tone: 'neutral' };
  switch (step.type) {
    case 'ambush_flip':
      return { tag: 'AMBUSH REVEAL', tone: 'ambush' };
    case 'drift_drop':
      return { tag: 'CURRENTS DROP', tone: 'ambush' };
    case 'weather_hit':
      return { tag: 'WEATHER IMPACT', tone: 'weather' };
    case 'predator_threat':
      return { tag: 'ACT 1 · PREDATOR THREAT', tone: 'threat' };
    case 'predator_clash':
      return { tag: 'ACT 1 · PREDATOR CLASH', tone: 'threat' };
    case 'scare_strike':
      return { tag: 'ACT 2 · AOE SCARE', tone: 'scare' };
    case 'prey_hunted':
      return { tag: step.isHazard ? 'NICHE HAZARD' : 'ACT 2 · PREY STRESSED', tone: 'scare' };
    case 'hunt_bounty':
      return { tag: 'ACT 2 · PREDATOR BOUNTY', tone: 'bounty' };
    case 'prey_forage':
      return { tag: 'ACT 3 · FORAGE HARVEST', tone: 'forage' };
    case 'niche_verdict':
      return { tag: 'FINAL VERDICT', tone: 'verdict' };
  }
}

function describeCombatStep(
  step: NicheCombatStep | null,
  localPlayer: PlayerId,
  playerNames: Record<PlayerId, string>,
  nicheName: string
): string {
  if (!step) return `Entering ${nicheName} — Predators clash first, then surviving Prey fill the Harvest Bars!`;
  const actor = (pid: PlayerId) => (pid === localPlayer ? 'You' : playerNames[pid]);
  switch (step.type) {
    case 'ambush_flip':
      return `${actor(step.owner)}: ${step.name} springs from Ambush${step.note ? ` — ${step.note}` : ''}!`;
    case 'drift_drop':
      return `${actor(step.owner)}: ${step.name} lands from Currents into ${step.slotLabel}${step.note ? ` — ${step.note}` : ''}!`;
    case 'weather_hit':
      return step.note;
    case 'predator_threat': {
      const extras: string[] = [];
      if (step.slotBonus > 0) extras.push(`+${step.slotBonus} ${step.slotLabel}`);
      if (step.tempThreat > 0) extras.push(`+${step.tempThreat} Buff`);
      if (step.doubled) extras.push('×2 Frenzy');
      const extraText = extras.length > 0 ? ` (${extras.join(', ')})` : '';
      return `${step.name} enters the standoff with ${step.totalThreatAdded} Threat${extraText}!`;
    }
    case 'predator_clash': {
      const myT = localPlayer === 'p1' ? step.p1Threat : step.p2Threat;
      const oppT = localPlayer === 'p1' ? step.p2Threat : step.p1Threat;
      const myBrk = localPlayer === 'p1' ? step.p1Unshielded : step.p2Unshielded;
      const oppBrk = localPlayer === 'p1' ? step.p2Unshielded : step.p1Unshielded;
      const clashExtra = step.clashStress
        ? ` · ${step.clashStress.diedToFodder ? `💀 ${step.clashStress.targetName} died → Fodder!` : step.clashStress.stressed ? `${step.clashStress.targetName} Stressed!` : `${step.clashStress.targetName} resisted!`}`
        : '';
      if (myBrk === 0 && oppBrk === 0) {
        return `Predators Collide! ${myT}T − ${oppT}T = 0 — all Threat canceled!${clashExtra}`;
      }
      if (myBrk > 0) {
        return `Predators Collide! ${myT}T − ${oppT}T = ${myBrk} Breakthrough Threat looms over ${playerNames[otherPlayer(localPlayer)]}!${clashExtra}`;
      }
      return `Predators Collide! ${oppT}T − ${myT}T = ${oppBrk} Breakthrough Threat looms over your Prey!${clashExtra}`;
    }
    case 'scare_strike': {
      const perPrey = (step.affectedPrey ?? [])
        .map(
          p =>
            `${p.name} ${p.forageBefore}→${p.forageAfter}F${p.bracedBlocked ? ` (🛡 Braced -${p.bracedBlocked})` : ''}${p.overwhelmed ? ' (0F!)' : ''}`
        )
        .join(' · ');
      return `Remaining -${step.scareAmount} Threat hits every ${actor(step.defender)} Prey: ${perPrey}`;
    }
    case 'prey_hunted':
      if (step.jellyShielded) return `${step.name} protected from Stress (${step.reason})!`;
      if (step.diedToFodder) return `💀 ${step.name} took Double-Stress and flipped into Fodder!`;
      return step.isHazard
        ? `${step.name} caught in ${step.reason} and became Stressed!`
        : `${step.name} hit 0 Forage and became STRESSED!`;
    case 'hunt_bounty':
      return `${actor(step.owner)}'s Predator collects +${step.amount} Biomass (${step.reason})!`;
    case 'prey_forage': {
      const scareNote = (step.scarePenalty ?? 0) > 0 ? ` (after -${step.scarePenalty} Scare)` : '';
      return `${step.name} adds +${step.totalForageAdded}F${scareNote} to ${actor(step.owner)}'s Harvest Bar → ${step.newSideForage}F!`;
    }
    case 'niche_verdict': {
      if (!step.winner) {
        if (step.p1PoolHarvest > 0) {
          return `Tied Harvest Bar! Shared Grazing awards +${step.p1PoolHarvest} Biomass each.`;
        }
        return `${nicheName} went Unharvested — 0 Effective Forage.`;
      }
      const winVerb = step.winner === localPlayer ? 'win' : 'wins';
      const oppTake = step.winner === 'p1' ? step.p2PoolHarvest : step.p1PoolHarvest;
      return oppTake > 0
        ? `${actor(step.winner)} ${winVerb} ${nicheName} — Pool splits +${step.biomassAwarded} / +${oppTake} Biomass!`
        : `${actor(step.winner)} ${winVerb} the Harvest Bar & ${step.winner === localPlayer ? 'claim' : 'claims'} +${step.biomassAwarded}/${step.biomassPool} Biomass!`;
    }
  }
}

function computeShowdownSnapshot(
  nr: DuskNicheReport,
  localPlayer: PlayerId,
  appliedIdx: number
): ShowdownSnapshot {
  const steps = nr.combatSteps ?? [];
  const oppId = otherPlayer(localPlayer);
  let myForage = 0;
  let oppForage = 0;
  let myThreat = 0;
  let oppThreat = 0;
  let myHuntBio = 0;
  let oppHuntBio = 0;
  let myOverwhelmed = false;
  let oppOverwhelmed = false;
  let clashInfo: ShowdownSnapshot['clashInfo'] = null;
  let verdict: ShowdownSnapshot['verdict'] = null;
  let preyComboCount = 0;

  const revealedUids = new Set<string>();
  const activatedUids = new Set<string>();
  const harvestedUids = new Set<string>();
  const stressedMap: Record<string, string> = {};
  const hardyMap: Record<string, boolean> = {};
  const jellyMap: Record<string, boolean> = {};
  const ambushForageDelta: Record<string, number> = {};
  const scareReductionMap: Record<string, ScareReductionInfo> = {};
  const predatorLiveThreat: Record<string, number> = {};
  const huntedUids: string[] = [];

  const limit = Math.min(appliedIdx, steps.length - 1);
  for (let i = 0; i <= limit; i++) {
    const s = steps[i];
    switch (s.type) {
      case 'ambush_flip':
        revealedUids.add(s.uid);
        if (s.targetUid && s.forageDelta) {
          ambushForageDelta[s.targetUid] = (ambushForageDelta[s.targetUid] ?? 0) + s.forageDelta;
        }
        if (s.targetUid && s.stressedTarget) {
          stressedMap[s.targetUid] = 'AMBUSH STRESS!';
        }
        if (s.targetUid && s.hardyBlocked) {
          hardyMap[s.targetUid] = true;
        }
        break;
      case 'drift_drop':
        revealedUids.add(s.uid);
        if (s.targetUid && s.stressedTarget) {
          stressedMap[s.targetUid] = 'AMBUSH STRESS!';
        }
        if (s.targetUid && s.hardyBlocked) {
          hardyMap[s.targetUid] = true;
        }
        break;
      case 'weather_hit':
        if (s.stressed) stressedMap[s.targetUid] = `${s.weatherName.toUpperCase()}!`;
        if (s.hardyBlocked) hardyMap[s.targetUid] = true;
        break;
      case 'predator_threat':
        activatedUids.add(s.uid);
        predatorLiveThreat[s.uid] = s.totalThreatAdded;
        if (s.owner === localPlayer) myThreat = s.newSideThreat;
        else oppThreat = s.newSideThreat;
        break;
      case 'predator_clash': {
        const myT = localPlayer === 'p1' ? s.p1Threat : s.p2Threat;
        const oppT = localPlayer === 'p1' ? s.p2Threat : s.p1Threat;
        const myBrk = localPlayer === 'p1' ? s.p1Unshielded : s.p2Unshielded;
        const oppBrk = localPlayer === 'p1' ? s.p2Unshielded : s.p1Unshielded;
        clashInfo = {
          myThreat: myT,
          oppThreat: oppT,
          canceled: s.canceledThreat,
          myBreakthrough: myBrk,
          oppBreakthrough: oppBrk,
          losingSide: myBrk > 0 ? 'opp' : oppBrk > 0 ? 'me' : null,
          breakthroughAmt: Math.max(myBrk, oppBrk),
        };
        if (s.clashStress) {
          if (s.clashStress.stressed) stressedMap[s.clashStress.targetUid] = 'CLASH DEFEAT!';
          else if (s.clashStress.hardyBlocked) hardyMap[s.clashStress.targetUid] = true;
        }
        break;
      }
      case 'scare_strike':
        for (const ap of s.affectedPrey ?? []) {
          scareReductionMap[ap.uid] = {
            before: ap.forageBefore,
            after: ap.forageAfter,
            delta: ap.forageBefore - ap.forageAfter,
            overwhelmed: ap.overwhelmed,
            immune: Boolean(ap.immune),
          };
        }
        if (s.defender === localPlayer && s.overwhelmed) myOverwhelmed = true;
        else if (s.defender === oppId && s.overwhelmed) oppOverwhelmed = true;
        break;
      case 'prey_hunted':
        if (s.stressed) {
          stressedMap[s.uid] = s.isHazard ? 'HAZARD!' : 'STRESSED!';
          huntedUids.push(s.uid);
        }
        if (s.hardyBlocked) hardyMap[s.uid] = true;
        if (s.jellyShielded) jellyMap[s.uid] = true;
        break;
      case 'hunt_bounty':
        if (s.owner === localPlayer) myHuntBio += s.amount;
        else oppHuntBio += s.amount;
        break;
      case 'prey_forage':
        preyComboCount += 1;
        activatedUids.add(s.uid);
        harvestedUids.add(s.uid);
        if (s.owner === localPlayer) myForage = s.newSideForage;
        else oppForage = s.newSideForage;
        break;
      case 'niche_verdict':
        verdict = s;
        break;
    }
  }

  const activeStep = appliedIdx >= 0 && appliedIdx < steps.length ? steps[appliedIdx] : null;

  return {
    myForage,
    oppForage,
    myThreat,
    oppThreat,
    myHuntBio,
    oppHuntBio,
    myOverwhelmed,
    oppOverwhelmed,
    clashInfo,
    revealedUids,
    activatedUids,
    harvestedUids,
    stressedMap,
    hardyMap,
    jellyMap,
    ambushForageDelta,
    scareReductionMap,
    predatorLiveThreat,
    huntedUids,
    verdict,
    activeStep,
    focusMode: stepFocusMode(activeStep),
    preyComboCount,
  };
}

interface NicheShowdownStageProps {
  niche: DuskNicheReport;
  localPlayer: PlayerId;
  playerNames: Record<PlayerId, string>;
  speed: AnimSpeed;
  paused: boolean;
  onToggleSpeed: () => void;
  onTogglePause: () => void;
  onVerdictReachedChange: (done: boolean) => void;
  onNextStage: () => void;
  onSkipToCensus: () => void;
  nextLabel: string;
}

function NicheShowdownStage({
  niche,
  localPlayer,
  playerNames,
  speed,
  paused,
  onToggleSpeed,
  onTogglePause,
  onVerdictReachedChange,
  onNextStage,
  onSkipToCensus,
  nextLabel,
}: NicheShowdownStageProps) {
  const oppId = otherPlayer(localPlayer);
  const steps = niche.combatSteps ?? [];
  const lastStepIdx = Math.max(0, steps.length - 1);

  const [appliedIdx, setAppliedIdx] = useState<number>(-1);
  const [beams, setBeams] = useState<ProjectileBeam[]>([]);
  const [arenaSize, setArenaSize] = useState<{ w: number; h: number }>({ w: 1000, h: 600 });
  const [shaking, setShaking] = useState(false);
  const [resizeTick, setResizeTick] = useState(0);
  const [showdownExplainer, setShowdownExplainer] = useState<{
    anchorRect: DOMRect;
    entries: GlossaryEntry[];
  } | null>(null);

  const arenaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onResize = () => setResizeTick(t => t + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Reset cleanly when switching Niches
  useEffect(() => {
    setAppliedIdx(-1);
    setBeams([]);
    setShaking(false);
    sfx.phaseChime();
  }, [niche.nicheId]);

  const snap = useMemo(
    () => computeShowdownSnapshot(niche, localPlayer, appliedIdx),
    [niche, localPlayer, appliedIdx]
  );

  const isComplete = steps.length === 0 || appliedIdx >= lastStepIdx;

  useEffect(() => {
    onVerdictReachedChange(isComplete);
  }, [isComplete, onVerdictReachedChange]);

  // Split units into Prey Lines & Predator Duelists on both sides!
  const mySideReport = localPlayer === 'p1' ? niche.p1 : niche.p2;
  const oppSideReport = oppId === 'p1' ? niche.p1 : niche.p2;

  const myPrey = useMemo(() => mySideReport.units.filter(u => u.kind === 'Prey'), [mySideReport.units]);
  const oppPrey = useMemo(() => oppSideReport.units.filter(u => u.kind === 'Prey'), [oppSideReport.units]);
  const myPreds = useMemo(() => mySideReport.units.filter(u => u.kind === 'Predator'), [mySideReport.units]);
  const oppPreds = useMemo(() => oppSideReport.units.filter(u => u.kind === 'Predator'), [oppSideReport.units]);
  const hasAnyPredators = myPreds.length > 0 || oppPreds.length > 0;

  // Dynamic card sizing so 1–5 Prey cards fit crisply without clipping
  const maxPreyCount = Math.max(myPrey.length, oppPrey.length, 1);
  const preyScaleMult = maxPreyCount <= 2 ? 1 : maxPreyCount === 3 ? 0.9 : maxPreyCount === 4 ? 0.78 : 0.68;

  // Vertical Harvest Bar scale (consistent across whole showdown so bars grow smoothly!)
  const maxBarScale = Math.max(
    4,
    mySideReport.effectiveForage,
    oppSideReport.effectiveForage,
    snap.myForage,
    snap.oppForage
  );
  const myVBarPct = Math.min(100, Math.round((snap.myForage / maxBarScale) * 100));
  const oppVBarPct = Math.min(100, Math.round((snap.oppForage / maxBarScale) * 100));

  // Auto-advance timer when unpaused
  useEffect(() => {
    if (paused || isComplete) return;
    const delay = stepDurationMs(snap.activeStep, speed);
    const id = window.setTimeout(() => {
      setAppliedIdx(prev => Math.min(lastStepIdx, prev + 1));
    }, Math.max(180, delay));
    return () => window.clearTimeout(id);
  }, [paused, isComplete, appliedIdx, snap.activeStep, speed, lastStepIdx]);

  // Web Audio & micro screen-shake choreography
  useEffect(() => {
    const step = snap.activeStep;
    if (!step) return;
    let shouldShake = false;

    switch (step.type) {
      case 'ambush_flip':
        sfx.cardFlip();
        if (step.stressedTarget) {
          window.setTimeout(() => sfx.stressCrack(), 160);
          shouldShake = true;
        } else if (step.forageDelta) {
          window.setTimeout(() => sfx.scareSlash(), 150);
        }
        break;
      case 'drift_drop':
        sfx.cardSlide();
        if (step.stressedTarget) {
          window.setTimeout(() => sfx.stressCrack(), 160);
          shouldShake = true;
        }
        break;
      case 'weather_hit':
        sfx.scareSlash();
        if (step.stressed) {
          window.setTimeout(() => sfx.stressCrack(), 120);
          shouldShake = true;
        }
        break;
      case 'predator_threat':
        sfx.predatorLunge();
        break;
      case 'predator_clash':
        if (step.canceledThreat > 0) {
          sfx.shieldClang();
          shouldShake = true;
        } else {
          sfx.predatorLunge();
        }
        if (step.clashStress?.stressed) {
          window.setTimeout(() => sfx.stressCrack(), 260);
          shouldShake = true;
        }
        break;
      case 'scare_strike':
        sfx.scareSlash();
        if (step.overwhelmed) shouldShake = true;
        break;
      case 'prey_hunted':
        if (step.stressed) {
          sfx.stressCrack();
          shouldShake = true;
        } else {
          sfx.shieldClang();
        }
        break;
      case 'hunt_bounty':
        sfx.bountyChime();
        break;
      case 'prey_forage':
        sfx.forageChime(Math.max(0, snap.preyComboCount - 1));
        break;
      case 'niche_verdict': {
        const outcome =
          step.winner === localPlayer ? 'win' : step.winner === oppId ? 'loss' : 'tie';
        sfx.verdictStamp(outcome);
        break;
      }
    }

    if (shouldShake) {
      setShaking(true);
      const t = window.setTimeout(() => setShaking(false), 420);
      return () => window.clearTimeout(t);
    }
  }, [appliedIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  // Measure DOM coordinates for directional SVG energy bolts!
  useLayoutEffect(() => {
    const arena = arenaRef.current;
    if (!arena) return;
    const rect = arena.getBoundingClientRect();
    setArenaSize({ w: rect.width, h: rect.height });

    const step = snap.activeStep;
    if (!step) {
      setBeams([]);
      return;
    }

    const centerOf = (selector: string): { x: number; y: number } | null => {
      const el = arena.querySelector<HTMLElement>(selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        x: r.left - rect.left + r.width / 2,
        y: r.top - rect.top + r.height / 2,
      };
    };

    const makeBeam = (
      id: string,
      from: { x: number; y: number } | null,
      to: { x: number; y: number } | null,
      tone: ProjectileBeam['tone'],
      label?: string,
      curveBias = 0
    ): ProjectileBeam | null => {
      if (!from || !to) return null;
      const mx = (from.x + to.x) / 2;
      const my = (from.y + to.y) / 2;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const curve = curveBias !== 0 ? curveBias : Math.min(36, len * 0.14) * (from.y > to.y ? -1 : 1);
      return {
        id,
        x1: from.x,
        y1: from.y,
        x2: to.x,
        y2: to.y,
        cx: mx + nx * curve,
        cy: my + ny * curve,
        tone,
        label,
      };
    };

    const nextBeams: ProjectileBeam[] = [];
    const uidSel = (uid: string) => `[data-showdown-uid="${uid}"]`;
    const statSel = (uid: string) => `[data-showdown-stat="${uid}"]`;
    const tgtSel = (key: string) => `[data-showdown-target="${key}"]`;
    const sideKey = (pid: PlayerId) => (pid === localPlayer ? 'me' : 'opp');

    if ((step.type === 'ambush_flip' || step.type === 'drift_drop') && step.targetUid) {
      const lbl =
        step.type === 'ambush_flip' && step.forageDelta
          ? `${step.forageDelta}F`
          : step.stressedTarget
            ? 'STRESS!'
            : step.hardyBlocked
              ? 'HARDY!'
              : undefined;
      const b = makeBeam(`beam-${appliedIdx}`, centerOf(uidSel(step.uid)), centerOf(uidSel(step.targetUid)), 'ambush', lbl);
      if (b) nextBeams.push(b);
    } else if (step.type === 'weather_hit') {
      const b = makeBeam(
        `beam-${appliedIdx}`,
        centerOf(tgtSel('clash-center')) ?? centerOf(tgtSel('mid-stage')),
        centerOf(uidSel(step.targetUid)),
        'weather',
        step.stressed ? 'STRESSED!' : 'HARDY!'
      );
      if (b) nextBeams.push(b);
    } else if (step.type === 'predator_clash') {
      // Beam from collision point to giant Breakthrough Threat hovering over losing side!
      const loseSide = snap.clashInfo?.losingSide;
      if (loseSide && snap.clashInfo && snap.clashInfo.breakthroughAmt > 0) {
        const b = makeBeam(
          `beam-${appliedIdx}-brk`,
          centerOf(tgtSel('clash-center')),
          centerOf(tgtSel(`breakthrough-${loseSide}`)),
          'scare',
          `-${snap.clashInfo.breakthroughAmt} AOE`
        );
        if (b) nextBeams.push(b);
      }
      if (step.clashStress) {
        const b2 = makeBeam(
          `beam-${appliedIdx}-cstress`,
          centerOf(tgtSel('clash-center')),
          centerOf(uidSel(step.clashStress.targetUid)),
          'scare',
          step.clashStress.stressed ? 'CLASH DEFEAT!' : 'HARDY!'
        );
        if (b2) nextBeams.push(b2);
      }
    } else if (step.type === 'scare_strike') {
      // Giant hovering Breakthrough Threat blasts crimson beams directly into EVERY opposing Prey's big Forage badge!
      const defSide = sideKey(step.defender);
      const origin =
        centerOf(tgtSel(`breakthrough-${defSide}`)) ??
        centerOf(tgtSel('clash-center')) ??
        centerOf(tgtSel('mid-stage'));
      for (let i = 0; i < (step.affectedPrey?.length ?? 0); i++) {
        const ap = step.affectedPrey[i];
        const targetPos = centerOf(statSel(ap.uid)) ?? centerOf(uidSel(ap.uid));
        const lbl = ap.immune ? 'SAFE' : undefined;
        const b = makeBeam(
          `beam-${appliedIdx}-scare-${i}`,
          origin,
          targetPos,
          ap.immune ? 'forage' : 'scare',
          lbl,
          (i % 2 === 0 ? 1 : -1) * 26
        );
        if (b) nextBeams.push(b);
      }
    } else if (step.type === 'prey_hunted') {
      const defSide = sideKey(step.owner);
      const origin = centerOf(tgtSel(`breakthrough-${defSide}`)) ?? centerOf(tgtSel('clash-center'));
      const b = makeBeam(
        `beam-${appliedIdx}-hunt`,
        origin,
        centerOf(uidSel(step.uid)),
        'scare',
        step.stressed ? (step.isHazard ? 'HAZARD!' : 'STRESSED!') : step.jellyShielded ? 'SHIELDED!' : 'HARDY!'
      );
      if (b) nextBeams.push(b);
    } else if (step.type === 'hunt_bounty') {
      // Golden +1 BIO orb flies from the hunted Prey straight to the winning Predator!
      const predUid = step.sourceUids[0];
      const preyUid = snap.huntedUids[snap.huntedUids.length - 1];
      const from = (preyUid ? centerOf(uidSel(preyUid)) : null) ?? centerOf(tgtSel('mid-stage'));
      const to = (predUid ? centerOf(uidSel(predUid)) : null) ?? centerOf(tgtSel('bounty-box'));
      const b = makeBeam(`beam-${appliedIdx}-bounty`, from, to, 'bounty', `+${step.amount} BIO`);
      if (b) nextBeams.push(b);
    } else if (step.type === 'prey_forage') {
      // Golden/emerald Forage bolt flies from the Prey's big Forage badge straight into its Vertical Bar on the left!
      const ownerSide = sideKey(step.owner);
      const from = centerOf(statSel(step.uid)) ?? centerOf(uidSel(step.uid));
      const to = centerOf(tgtSel(`vbar-${ownerSide}`));
      const b = makeBeam(
        `beam-${appliedIdx}-harvest`,
        from,
        to,
        'forage',
        `+${step.totalForageAdded}F`
      );
      if (b) nextBeams.push(b);
    } else if (step.type === 'niche_verdict' && step.bonusPayouts.length > 0) {
      step.bonusPayouts.forEach((bp, idx) => {
        if (!bp.sourceUid) return;
        const b = makeBeam(
          `beam-${appliedIdx}-bp-${idx}`,
          centerOf(uidSel(bp.sourceUid)),
          centerOf(tgtSel('mid-stage')),
          bp.isSiphon ? 'ambush' : 'bounty',
          `+${bp.amount} BIO`
        );
        if (b) nextBeams.push(b);
      });
    }

    setBeams(nextBeams);
  }, [appliedIdx, snap.activeStep, snap.clashInfo, localPlayer, niche.nicheId, resizeTick]);

  const phaseMeta = stepPhaseTag(snap.activeStep);
  const narration = describeCombatStep(snap.activeStep, localPlayer, playerNames, niche.nicheName);

  const handleManualStep = useCallback(() => {
    sfx.brassClick();
    if (!paused) onTogglePause();
    setAppliedIdx(prev => Math.min(lastStepIdx, prev + 1));
  }, [paused, onTogglePause, lastStepIdx]);

  const handleSkipNiche = useCallback(() => {
    sfx.brassClick();
    if (!isComplete) {
      setAppliedIdx(lastStepIdx);
    } else {
      onNextStage();
    }
  }, [isComplete, lastStepIdx, onNextStage]);

  const handleReplayNiche = useCallback(() => {
    sfx.brassClick();
    setAppliedIdx(-1);
    if (paused) onTogglePause();
  }, [paused, onTogglePause]);

  // Render a Predator Champion card (with huge Threat medallion & collision animation!)
  function renderPredatorCard(u: DuskNicheUnitSummary, side: 'me' | 'opp') {
    const active = snap.activeStep;
    const isHiddenAmbush = Boolean(u.wasFaceDown && !snap.revealedUids.has(u.uid));
    const isPendingDrift = Boolean(u.wasDrifting && !snap.revealedUids.has(u.uid));
    const justFlipped = active?.type === 'ambush_flip' && active.uid === u.uid;
    const justDrifted = active?.type === 'drift_drop' && active.uid === u.uid;
    const isColliding = active?.type === 'predator_clash' && !snap.stressedMap[u.uid];
    const isThreatLunge = active?.type === 'predator_threat' && active.uid === u.uid;
    const isBountyWinner = active?.type === 'hunt_bounty' && active.sourceUids.includes(u.uid);
    const clashHit = active?.type === 'predator_clash' && active.clashStress?.targetUid === u.uid ? active.clashStress : undefined;
    const isHitTarget =
      Boolean(clashHit) ||
      (active?.type === 'ambush_flip' && active.targetUid === u.uid) ||
      (active?.type === 'drift_drop' && active.targetUid === u.uid);

    const stressStamp = snap.stressedMap[u.uid];
    const hasHardy = snap.hardyMap[u.uid];
    const displayThreat = snap.predatorLiveThreat[u.uid] ?? u.threat;
    const showMegaThreat = !isHiddenAmbush && !isPendingDrift && (snap.focusMode === 'predator' || snap.focusMode === 'bounty' || Boolean(snap.clashInfo));
    const isDimmed = snap.focusMode === 'scare' || snap.focusMode === 'harvest';

    const predClasses = [
      'showdown-card-slot',
      'is-predator-card',
      `side-${side}`,
      snap.focusMode === 'predator' ? 'is-spotlight' : '',
      isDimmed ? 'is-recessed' : '',
      isThreatLunge || justFlipped || justDrifted || isBountyWinner ? 'is-activating aura-threat' : '',
      isColliding ? 'is-colliding' : '',
      isHitTarget ? 'is-hit-target' : '',
      justFlipped ? 'anim-showdown-flip' : '',
      justDrifted ? 'anim-showdown-drift' : '',
      stressStamp ? 'is-stressed-out' : '',
      isPendingDrift ? 'is-pending-drift' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div
        key={u.uid}
        data-showdown-uid={u.uid}
        className={predClasses}
        style={{ '--card-count-mult': 1.02 } as React.CSSProperties}
      >
        <div className="showdown-slot-ribbon">
          <span className="showdown-slot-name">{u.slotLabel}</span>
          <span className="showdown-slot-chip chip-pred">PREDATOR</span>
        </div>

        <div className="showdown-card-frame-wrap">
          <div className="showdown-card-scaler">
            {isHiddenAmbush ? (
              <div className="showdown-card-back">
                <img src="/art/ui/lurk_card_back.webp" alt="Hidden Ambush" className="showdown-back-img" />
                <div className="showdown-back-overlay">
                  <span className="showdown-back-sigil">☾</span>
                  <strong className="font-display">HIDDEN AMBUSH</strong>
                  <span>Revealing…</span>
                </div>
              </div>
            ) : (
              <CardFrame
                defId={u.defId}
                variant="full"
                onHoverUnit={payload => {
                  if (!payload?.anchorRect) {
                    setShowdownExplainer(null);
                    return;
                  }
                  const entries = extractGlossaryEntries(payload.defId);
                  setShowdownExplainer(entries.length > 0 ? { anchorRect: payload.anchorRect, entries } : null);
                }}
              />
            )}
          </div>

          {/* MASSIVE EXPANDED THREAT NUMBER OVERLAY */}
          {showMegaThreat && (
            <div
              data-showdown-stat={u.uid}
              className={`stat-megabadge badge-threat ${snap.focusMode === 'predator' ? 'is-mega-expanded' : 'is-mega-compact'} ${isThreatLunge || isColliding ? 'is-pulsing-stat' : ''}`}
            >
              <ThreatIcon size={snap.focusMode === 'predator' ? 20 : 14} />
              <span className="mega-num">{displayThreat}</span>
              <span className="mega-unit">T</span>
            </div>
          )}

          {/* PREDATOR BOUNTY TROPHY BADGE (+1 BIO collected!) */}
          {(isBountyWinner || (side === 'me' ? snap.myHuntBio > 0 : snap.oppHuntBio > 0)) && !stressStamp && (
            <div className={`predator-bounty-coin ${isBountyWinner ? 'is-just-collected' : ''}`}>
              +{side === 'me' ? snap.myHuntBio : snap.oppHuntBio} BIO
            </div>
          )}

          {stressStamp && <div className="showdown-stress-stamp">{stressStamp}</div>}
          {!stressStamp && hasHardy && <div className="showdown-save-stamp stamp-hardy">🛡 HARDY</div>}
          {clashHit && (
            <div key={`${appliedIdx}-${u.uid}`} className={`showdown-impact-pop ${clashHit.stressed ? 'pop-scare' : 'pop-bounty'}`}>
              {clashHit.stressed ? 'CLASH DEFEAT!' : 'HARDY!'}
            </div>
          )}
          {isBountyWinner && active?.type === 'hunt_bounty' && (
            <div key={`${appliedIdx}-bio-${u.uid}`} className="showdown-impact-pop pop-bounty">
              +{active.amount} BIO!
            </div>
          )}
        </div>
      </div>
    );
  }

  // Render a Prey card (brought forward & emphasized in Act 2-3 with HUGE expanding Forage number & visible Scare reduction!)
  function renderPreyCard(u: DuskNicheUnitSummary, side: 'me' | 'opp') {
    const active = snap.activeStep;
    const isHiddenAmbush = Boolean(u.wasFaceDown && !snap.revealedUids.has(u.uid));
    const isPendingDrift = Boolean(u.wasDrifting && !snap.revealedUids.has(u.uid));
    const justFlipped = active?.type === 'ambush_flip' && active.uid === u.uid;
    const justDrifted = active?.type === 'drift_drop' && active.uid === u.uid;
    const isHarvesting = active?.type === 'prey_forage' && active.uid === u.uid;
    const scareReduction = snap.scareReductionMap[u.uid];
    const isScareHitNow = active?.type === 'scare_strike' && Boolean(active.affectedPrey?.some(ap => ap.uid === u.uid));
    const isHuntedNow = active?.type === 'prey_hunted' && active.uid === u.uid;
    const isHitTarget =
      isScareHitNow ||
      isHuntedNow ||
      (active?.type === 'ambush_flip' && active.targetUid === u.uid) ||
      (active?.type === 'drift_drop' && active.targetUid === u.uid) ||
      (active?.type === 'weather_hit' && active.targetUid === u.uid);

    const stressStamp = snap.stressedMap[u.uid];
    const hasHardy = snap.hardyMap[u.uid];
    const hasJelly = snap.jellyMap[u.uid];
    const alreadyHarvested = snap.harvestedUids.has(u.uid) && !isHarvesting;

    // Live Forage number shown on the huge expanded Forage medallion:
    const ambushMod = snap.ambushForageDelta[u.uid] ?? 0;
    const preScareForage = Math.max(0, u.initialForage + ambushMod + (u.forage - (u.initialForage + (u.forage < u.initialForage ? u.forage - u.initialForage : 0))));
    const baseRawForage = ambushMod !== 0 ? Math.max(0, u.initialForage + ambushMod) : u.forage;
    const currentForage = scareReduction ? scareReduction.after : Math.max(0, Math.min(preScareForage, baseRawForage) === 0 && baseRawForage > 0 ? baseRawForage : baseRawForage);
    const wasReduced = Boolean(scareReduction && scareReduction.delta > 0);
    const hitZero = Boolean(scareReduction && scareReduction.overwhelmed);

    const preyEmphasized = snap.focusMode === 'scare' || snap.focusMode === 'harvest';
    const preyRecessed = snap.focusMode === 'predator';

    const cardClasses = [
      'showdown-card-slot',
      'is-prey-card',
      `side-${side}`,
      preyEmphasized ? 'is-prey-spotlight' : '',
      preyRecessed ? 'is-recessed' : '',
      isHarvesting ? 'is-activating aura-forage is-harvest-lunge' : '',
      justFlipped || justDrifted ? 'is-activating aura-ambush' : '',
      isHitTarget ? 'is-hit-target' : '',
      isHuntedNow && active?.type === 'prey_hunted' && active.stressed ? 'anim-stress-crash' : '',
      justFlipped ? 'anim-showdown-flip' : '',
      justDrifted ? 'anim-showdown-drift' : '',
      stressStamp ? 'is-stressed-out' : '',
      alreadyHarvested ? 'has-acted' : '',
      isPendingDrift ? 'is-pending-drift' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div
        key={u.uid}
        data-showdown-uid={u.uid}
        className={cardClasses}
        style={{ '--card-count-mult': preyScaleMult } as React.CSSProperties}
      >
        <div className="showdown-slot-ribbon">
          <span className="showdown-slot-name">{u.slotLabel}</span>
          {u.immuneToScare && <span className="showdown-slot-chip chip-immune">🛡 SAFE</span>}
        </div>

        <div className="showdown-card-frame-wrap">
          <div className="showdown-card-scaler">
            {isHiddenAmbush ? (
              <div className="showdown-card-back">
                <img src="/art/ui/lurk_card_back.webp" alt="Hidden Ambush" className="showdown-back-img" />
                <div className="showdown-back-overlay">
                  <span className="showdown-back-sigil">☾</span>
                  <strong className="font-display">HIDDEN AMBUSH</strong>
                  <span>Revealing…</span>
                </div>
              </div>
            ) : (
              <CardFrame
                defId={u.defId}
                variant="full"
                onHoverUnit={payload => {
                  if (!payload?.anchorRect) {
                    setShowdownExplainer(null);
                    return;
                  }
                  const entries = extractGlossaryEntries(payload.defId);
                  setShowdownExplainer(entries.length > 0 ? { anchorRect: payload.anchorRect, entries } : null);
                }}
              />
            )}
          </div>

          {/* HUGE EXPANDED FORAGE NUMBER WITH VISIBLE SCARE REDUCTION! */}
          {!isHiddenAmbush && !isPendingDrift && (
            <div
              data-showdown-stat={u.uid}
              className={`stat-megabadge badge-forage ${preyEmphasized ? 'is-mega-expanded' : 'is-mega-compact'} ${wasReduced ? 'is-reduced' : ''} ${hitZero ? 'is-zeroed' : ''} ${isScareHitNow ? 'anim-stat-tick-down' : ''} ${isHarvesting ? 'is-pulsing-stat' : ''}`}
            >
              {wasReduced && scareReduction ? (
                <div className="mega-reduction-stack">
                  <span className="mega-old-val">
                    <s>{scareReduction.before}</s>
                    <em className="mega-minus">−{scareReduction.delta}</em>
                  </span>
                  <div className="mega-new-row">
                    <ForageIcon size={preyEmphasized ? 16 : 12} />
                    <span className="mega-num">{scareReduction.after}</span>
                    <span className="mega-unit">F</span>
                  </div>
                </div>
              ) : (
                <div className="mega-new-row">
                  <ForageIcon size={preyEmphasized ? 18 : 13} />
                  <span className="mega-num">{currentForage}</span>
                  <span className="mega-unit">F</span>
                </div>
              )}
            </div>
          )}

          {stressStamp && <div className="showdown-stress-stamp">{stressStamp}</div>}
          {!stressStamp && hasHardy && <div className="showdown-save-stamp stamp-hardy">🛡 HARDY</div>}
          {!stressStamp && hasJelly && <div className="showdown-save-stamp stamp-jelly">🛡 SHIELDED</div>}

          {isHarvesting && active?.type === 'prey_forage' && (
            <div key={`${appliedIdx}-f-${u.uid}`} className="showdown-impact-pop pop-forage">
              +{active.totalForageAdded}F!
            </div>
          )}
          {isScareHitNow && scareReduction && (
            <div key={`${appliedIdx}-sc-${u.uid}`} className={`showdown-impact-pop ${scareReduction.immune ? 'pop-bounty' : 'pop-scare'}`}>
              {scareReduction.immune ? 'SAFE!' : `−${scareReduction.delta}F!`}
            </div>
          )}
          {justFlipped && active?.type === 'ambush_flip' && (
            <div key={`${appliedIdx}-amb-${u.uid}`} className="showdown-impact-pop pop-ambush">
              {active.bonusDawnDraw ? 'AMBUSH · +1 DRAW!' : 'AMBUSH!'}
            </div>
          )}
          {snap.verdict &&
            (() => {
              const bp = snap.verdict.bonusPayouts.find(b => b.sourceUid === u.uid && (b.isGorge || b.isScavenge));
              if (!bp) return null;
              return (
                <div
                  key={`v-bp-${u.uid}`}
                  className={`prey-harvest-bonus-coin ${bp.isGorge ? 'coin-gorge' : 'coin-scavenge'}`}
                >
                  {bp.isGorge ? `✦ GORGE +${bp.amount}B` : `✦ SCAVENGE +${bp.amount}B`}
                </div>
              );
            })()}
        </div>
      </div>
    );
  }

  // Clash equation readout rendered right between the colliding Predators!
  const clashEquationText = useMemo(() => {
    if (!snap.clashInfo) return null;
    const { myThreat, oppThreat, myBreakthrough, oppBreakthrough } = snap.clashInfo;
    if (myThreat > 0 && oppThreat > 0) {
      const hi = Math.max(myThreat, oppThreat);
      const lo = Math.min(myThreat, oppThreat);
      const rem = Math.max(myBreakthrough, oppBreakthrough);
      return `${hi}T − ${lo}T = ${rem}T`;
    }
    const solo = Math.max(myThreat, oppThreat);
    return `${solo}T UNOPPOSED`;
  }, [snap.clashInfo]);

  const myBarWinning =
    snap.verdict ? snap.verdict.winner === localPlayer : snap.myForage > snap.oppForage;
  const oppBarWinning =
    snap.verdict ? snap.verdict.winner === oppId : snap.oppForage > snap.myForage;

  const isMyVBarPulsing = snap.activeStep?.type === 'prey_forage' && snap.activeStep.owner === localPlayer;
  const isOppVBarPulsing = snap.activeStep?.type === 'prey_forage' && snap.activeStep.owner === oppId;

  const myVerdictPool = snap.verdict
    ? localPlayer === 'p1'
      ? snap.verdict.p1PoolHarvest
      : snap.verdict.p2PoolHarvest
    : 0;
  const oppVerdictPool = snap.verdict
    ? oppId === 'p1'
      ? snap.verdict.p1PoolHarvest
      : snap.verdict.p2PoolHarvest
    : 0;
  const myVerdictSweep = snap.verdict
    ? localPlayer === 'p1'
      ? snap.verdict.p1MarginSweep
      : snap.verdict.p2MarginSweep
    : 0;
  const oppVerdictSweep = snap.verdict
    ? oppId === 'p1'
      ? snap.verdict.p1MarginSweep
      : snap.verdict.p2MarginSweep
    : 0;
  const myVerdictGraze = snap.verdict
    ? localPlayer === 'p1'
      ? snap.verdict.p1SharedGrazing
      : snap.verdict.p2SharedGrazing
    : 0;
  const oppVerdictGraze = snap.verdict
    ? oppId === 'p1'
      ? snap.verdict.p1SharedGrazing
      : snap.verdict.p2SharedGrazing
    : 0;

  const verdictSealText = snap.verdict
    ? snap.verdict.winner === localPlayer
      ? oppVerdictPool > 0
        ? `YOU WIN · SPLIT +${myVerdictPool} / +${oppVerdictPool} BIO`
        : snap.verdict.unharvestedPool > 0
          ? `YOU HARVESTED +${myVerdictPool}/${snap.verdict.biomassPool} BIO (FORAGE CAP)`
          : `YOU SWEPT +${myVerdictPool} BIO`
      : snap.verdict.winner === oppId
        ? myVerdictPool > 0
          ? `RIVAL WINS · SPLIT +${oppVerdictPool} / +${myVerdictPool} BIO`
          : snap.verdict.unharvestedPool > 0
            ? `RIVAL HARVESTED +${oppVerdictPool}/${snap.verdict.biomassPool} BIO`
            : `RIVAL SWEPT +${oppVerdictPool} BIO`
        : myVerdictPool > 0
          ? `TIED · GRAZED +${myVerdictPool} BIO EACH`
          : 'UNHARVESTED'
    : null;
  const verdictSealCls = snap.verdict
    ? snap.verdict.winner === localPlayer
      ? 'seal-win'
      : snap.verdict.winner === oppId
        ? 'seal-loss'
        : 'seal-tie'
    : '';

  // Render the giant hovering Breakthrough Threat banner over whichever side lost the Predator Clash!
  function renderBreakthroughBanner(targetSide: 'me' | 'opp') {
    if (!snap.clashInfo || snap.clashInfo.losingSide !== targetSide || snap.clashInfo.breakthroughAmt <= 0) {
      return null;
    }
    const isScaringNow = snap.activeStep?.type === 'scare_strike';
    const isFreshClash = snap.activeStep?.type === 'predator_clash';
    const dimmedAfter = snap.focusMode === 'harvest' || snap.focusMode === 'verdict';
    return (
      <div
        data-showdown-target={`breakthrough-${targetSide}`}
        className={`breakthrough-threat-banner side-${targetSide} ${isFreshClash ? 'anim-brk-arrive' : ''} ${isScaringNow ? 'is-blasting' : ''} ${dimmedAfter ? 'is-spent' : ''}`}
      >
        <div className="brk-icon-wrap">
          <ThreatIcon size={24} />
        </div>
        <div className="brk-body">
          <span className="brk-eyebrow">REMAINING THREAT (AOE)</span>
          <strong className="brk-big-num">−{snap.clashInfo.breakthroughAmt}F TO EACH PREY</strong>
        </div>
      </div>
    );
  }

  return (
    <div className="showdown-stage-shell">
      <div
        ref={arenaRef}
        className={`showdown-arena showdown-v4 focus-${snap.focusMode} ${shaking ? 'is-shaking' : ''} ${snap.verdict ? 'has-verdict' : ''}`}
      >
        {/* Atmospheric full-bleed Niche oil painting backdrop */}
        <img src={`/art/niches/${niche.nicheId}.webp`} alt="" className="showdown-bg-painting" aria-hidden="true" />
        <div className="showdown-bg-vignette" aria-hidden="true" />

        {/* ===== LEFT COLUMN: TWIN VERTICAL HARVEST BARS ===== */}
        <aside
          className={`showdown-vertical-bars-panel ${snap.focusMode === 'harvest' || snap.focusMode === 'verdict' ? 'is-spotlight' : ''}`}
          aria-label="Vertical Forage Harvest Bars"
        >
          <div className="vbars-header">
            <span className="vbars-eyebrow">MARGIN SWEEP &amp; GRAZE</span>
            <strong className="font-display vbars-niche-pool">★ POOL {niche.biomassPool} BIO</strong>
          </div>

          <div className="vbars-columns">
            {/* YOUR VERTICAL BAR */}
            <div className={`vbar-col side-me ${myBarWinning ? 'is-leading' : ''} ${isMyVBarPulsing ? 'is-pulsing' : ''}`}>
              <div className="vbar-crown-slot">
                {myBarWinning && <span className="vbar-crown">{snap.verdict ? '👑 WIN' : '▲ LEAD'}</span>}
              </div>
              <div className="vbar-track" data-showdown-target="vbar-me">
                <div className="vbar-ticks" aria-hidden="true" />
                <div className="vbar-fill fill-me" style={{ height: `${myVBarPct}%` }}>
                  <span className="vbar-fill-shine" />
                </div>
                <div className="vbar-live-val val-me" style={{ bottom: `calc(${Math.min(84, Math.max(4, myVBarPct))}% + 4px)` }}>
                  {snap.myForage}F
                </div>
              </div>
              <div className="vbar-label">
                <span>YOU</span>
                {snap.verdict && myVerdictPool > 0 && <span className="vbar-bio-sub">+{myVerdictPool}B</span>}
              </div>
            </div>

            {/* RIVAL VERTICAL BAR */}
            <div className={`vbar-col side-opp ${oppBarWinning ? 'is-leading' : ''} ${isOppVBarPulsing ? 'is-pulsing' : ''}`}>
              <div className="vbar-crown-slot">
                {oppBarWinning && <span className="vbar-crown crown-opp">{snap.verdict ? '👑 WIN' : '▲ LEAD'}</span>}
              </div>
              <div className="vbar-track" data-showdown-target="vbar-opp">
                <div className="vbar-ticks" aria-hidden="true" />
                <div className="vbar-fill fill-opp" style={{ height: `${oppVBarPct}%` }}>
                  <span className="vbar-fill-shine" />
                </div>
                <div className="vbar-live-val val-opp" style={{ bottom: `calc(${Math.min(84, Math.max(4, oppVBarPct))}% + 4px)` }}>
                  {snap.oppForage}F
                </div>
              </div>
              <div className="vbar-label">
                <span>{playerNames[oppId].split(' ')[0]}</span>
                {snap.verdict && oppVerdictPool > 0 && <span className="vbar-bio-sub">+{oppVerdictPool}B</span>}
              </div>
            </div>
          </div>

          {/* Margin Sweep, Shared Grazing & Hunt Bounty Ledger at foot of Left Panel */}
          <div className="vbars-bounty-footer" data-showdown-target="bounty-box">
            {snap.verdict ? (
              <>
                {snap.verdict.margin > 0 && (
                  <span className="vbar-split-chip">
                    Lead +{snap.verdict.margin}F → Sweep +{Math.max(myVerdictSweep, oppVerdictSweep)}B
                  </span>
                )}
                {(myVerdictGraze > 0 || oppVerdictGraze > 0) && (
                  <span className="vbar-split-chip chip-graze">
                    Graze: You +{myVerdictGraze} · Rival +{oppVerdictGraze}
                  </span>
                )}
                {snap.verdict.unharvestedPool > 0 && (
                  <span className="vbar-split-chip chip-cap">
                    {snap.verdict.unharvestedPool}B left (Forage Cap)
                  </span>
                )}
              </>
            ) : (
              <>
                {snap.myHuntBio > 0 && <span className="vbar-bounty-chip mine">⚔ You Hunt +{snap.myHuntBio}B</span>}
                {snap.oppHuntBio > 0 && <span className="vbar-bounty-chip theirs">⚔ Rival Hunt +{snap.oppHuntBio}B</span>}
                {snap.myHuntBio === 0 && snap.oppHuntBio === 0 && (
                  <span className="vbar-bounty-hint">Lead sweeps · Remainder grazes</span>
                )}
              </>
            )}
          </div>
        </aside>

        {/* ===== RIGHT MAIN STAGE: NARRATION + PREY LINES + COLLIDING PREDATOR DUEL ===== */}
        <div className="showdown-main-stage">
          {/* TOP NARRATION & NICHE BANNER */}
          <div className="showdown-top-banner">
            <span className={`showdown-phase-badge tone-${phaseMeta.tone}`}>{phaseMeta.tag}</span>
            <span className="showdown-narration-text">{narration}</span>
            <span className="showdown-bounty-pill">{niche.bountyLabel}</span>
          </div>

          {/* TWO-LANE BATTLEFIELD: PREY ARENA (LEFT/CENTER) + PREDATOR CLASH COLUMN (RIGHT) */}
          <div className={`showdown-battlefield ${hasAnyPredators ? 'has-predators' : 'prey-only'}`}>
            {/* PREY ARENA (TOP = RIVAL PREY, MID = VERDICT/DIVIDER, BOTTOM = YOUR PREY) */}
            <div className="showdown-prey-arena">
              {/* RIVAL PREY ROW */}
              <div className="prey-half half-rival" data-showdown-target="prey-zone-opp">
                <div className="half-tag tag-rival">
                  <span>RIVAL PREY</span>
                  <strong>{playerNames[oppId]}</strong>
                </div>
                {renderBreakthroughBanner('opp')}
                <div className="showdown-cards-line prey-line">
                  {oppPrey.length === 0 ? (
                    <div className="showdown-empty-roster">No Rival Prey here</div>
                  ) : (
                    oppPrey.map(u => renderPreyCard(u, 'opp'))
                  )}
                </div>
              </div>

              {/* HORIZON CENTER DIVIDER / FINAL VERDICT SEAL */}
              <div className="prey-horizon-divider" data-showdown-target="mid-stage">
                {snap.verdict ? (
                  <div className="sb-verdict-row">
                    <span className={`showdown-verdict-seal ${verdictSealCls}`}>{verdictSealText}</span>
                    {snap.verdict.utilityNote && (
                      <span className="sb-payout-chip">{snap.verdict.utilityNote}</span>
                    )}
                    {snap.verdict.bonusPayouts.map((bp, i) => (
                      <span
                        key={i}
                        className={`sb-payout-chip ${bp.isSiphon ? 'chip-siphon' : bp.isGorge ? 'chip-gorge' : bp.isScavenge ? 'chip-scavenge' : 'chip-bonus'}`}
                      >
                        ✦ {bp.label}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="horizon-rule-line">
                    <span className="horizon-rule-name font-display">{niche.nicheName}</span>
                  </div>
                )}
              </div>

              {/* YOUR PREY ROW */}
              <div className="prey-half half-me" data-showdown-target="prey-zone-me">
                <div className="half-tag tag-me">
                  <span>YOUR PREY</span>
                  <strong>You</strong>
                </div>
                {renderBreakthroughBanner('me')}
                <div className="showdown-cards-line prey-line">
                  {myPrey.length === 0 ? (
                    <div className="showdown-empty-roster">No Prey sent here</div>
                  ) : (
                    myPrey.map(u => renderPreyCard(u, 'me'))
                  )}
                </div>
              </div>
            </div>

            {/* PREDATOR APEX STANDOFF COLUMN (DIRECTLY VERTICALLY ALIGNED SO CARDS COLLIDE!) */}
            {hasAnyPredators && (
              <div className={`showdown-predator-column ${snap.focusMode === 'predator' ? 'is-spotlight' : ''}`}>
                <div className="pred-col-half half-rival">
                  {oppPreds.length === 0 ? (
                    <div className="pred-empty-slot">No Rival Predator</div>
                  ) : (
                    oppPreds.map(u => renderPredatorCard(u, 'opp'))
                  )}
                </div>

                {/* COLLISION IMPACT BURST & SUBTRACTION EQUATION */}
                <div className="pred-clash-point" data-showdown-target="clash-center">
                  {snap.clashInfo ? (
                    <div className={`clash-equation-medallion ${snap.activeStep?.type === 'predator_clash' ? 'is-impact-burst' : ''}`}>
                      <span className="clash-eq-eyebrow">APEX CLASH</span>
                      <strong className="clash-eq-math">{clashEquationText}</strong>
                    </div>
                  ) : (
                    <div className="clash-vs-sigil">VS</div>
                  )}
                </div>

                <div className="pred-col-half half-me">
                  {myPreds.length === 0 ? (
                    <div className="pred-empty-slot">No Predator</div>
                  ) : (
                    myPreds.map(u => renderPredatorCard(u, 'me'))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* DOM-MEASURED SVG ENERGY BOLTS & IMPACT RINGS */}
        <svg
          className="showdown-fx-svg"
          viewBox={`0 0 ${arenaSize.w} ${arenaSize.h}`}
          width={arenaSize.w}
          height={arenaSize.h}
          aria-hidden="true"
        >
          {beams.map(b => {
            const pathD = `M ${b.x1} ${b.y1} Q ${b.cx} ${b.cy} ${b.x2} ${b.y2}`;
            return (
              <g key={b.id} className={`fx-beam tone-${b.tone}`}>
                <path d={pathD} className="fx-beam-glow" />
                <path d={pathD} className="fx-beam-core" pathLength={100} />
                <circle cx={b.x1} cy={b.y1} r={5} className="fx-origin-dot" />
                <circle cx={b.x2} cy={b.y2} r={10} className="fx-impact-ring" />
                <circle cx={b.x2} cy={b.y2} r={4.5} className="fx-impact-core" />
                {b.label && (() => {
                  const pillW = Math.max(62, Math.round(b.label.length * 8 + 18));
                  const px = 0.25 * b.x1 + 0.5 * b.cx + 0.25 * b.x2;
                  const py = 0.25 * b.y1 + 0.5 * b.cy + 0.25 * b.y2;
                  return (
                    <g transform={`translate(${px}, ${py})`}>
                      <g className="fx-beam-pill">
                        <rect x={-pillW / 2} y={-11} width={pillW} height={22} rx={11} className="fx-pill-bg" />
                        <text x={0} y={4} textAnchor="middle" className="fx-pill-text">
                          {b.label}
                        </text>
                      </g>
                    </g>
                  );
                })()}
              </g>
            );
          })}
        </svg>
      </div>

      {/* COMPACT SHOWDOWN CONTROLS FOOTER */}
      <footer className="dusk-theatre-footer showdown-footer">
        <div className="showdown-controls-left">
          <span className="showdown-beat-counter">
            BEAT {Math.max(0, appliedIdx + 1)} / {steps.length}
          </span>
          <div className="showdown-beat-dots" aria-hidden="true">
            {steps.map((st, idx) => (
              <span
                key={idx}
                className={`beat-dot tone-${stepPhaseTag(st).tone} ${idx === appliedIdx ? 'is-current' : idx < appliedIdx ? 'is-done' : ''}`}
              />
            ))}
          </div>
        </div>

        <div className="showdown-controls-right">
          <button
            type="button"
            id="btn-showdown-speed"
            className={`folio-btn btn-sm ${speed !== 1 ? 'btn-active-brass' : ''}`}
            onClick={() => {
              sfx.brassClick();
              onToggleSpeed();
            }}
            title="Cycle playback speed: 0.5× (Relaxed) → 1× (Standard) → 1.5× (Brisk) → 2.5× (Turbo)"
          >
            {speed}× Speed
          </button>
          <button
            type="button"
            id="btn-showdown-pause"
            className="folio-btn btn-sm"
            onClick={() => {
              sfx.brassClick();
              onTogglePause();
            }}
            disabled={isComplete}
          >
            {paused ? '▶ Play' : '⏸ Pause'}
          </button>
          <button
            type="button"
            id="btn-showdown-step"
            className="folio-btn btn-sm"
            onClick={handleManualStep}
            disabled={isComplete}
          >
            Step →
          </button>
          {isComplete && (
            <button
              type="button"
              id="btn-showdown-replay"
              className="folio-btn btn-sm"
              onClick={handleReplayNiche}
            >
              ↺ Replay
            </button>
          )}
          {!isComplete && (
            <button
              type="button"
              id="btn-showdown-skip-niche"
              className="folio-btn btn-sm"
              onClick={handleSkipNiche}
            >
              Skip Niche
            </button>
          )}
          <button
            type="button"
            id="btn-dusk-skip"
            className="folio-btn btn-sm"
            onClick={() => {
              sfx.brassClick();
              onSkipToCensus();
            }}
          >
            Skip to Census
          </button>
          <button
            type="button"
            id="btn-dusk-next"
            className={`folio-btn folio-btn-primary ${isComplete ? 'is-verdict-ready' : ''}`}
            onClick={handleSkipNiche}
          >
            {isComplete ? nextLabel : 'Resolve Instant →'}
          </button>
        </div>
      </footer>

      <AnchoredExplainer
        anchorRect={showdownExplainer?.anchorRect ?? null}
        entries={showdownExplainer?.entries ?? []}
        preferredSide="right"
      />
    </div>
  );
}

export function DuskTheatre({
  report,
  localPlayer,
  playerNames,
  initialSpeed = 1,
  onChangeSpeed,
  onClose,
}: DuskTheatreProps) {
  const oppId = otherPlayer(localPlayer);

  const { stages, emptyNiches } = useMemo(() => {
    const list: TheatreStage[] = [];
    const empty: DuskNicheReport[] = [];
    report.niches.forEach((nr, idx) => {
      const hasUnits = nr.p1.units.length > 0 || nr.p2.units.length > 0;
      if (hasUnits) {
        list.push({
          kind: 'niche',
          id: `niche-${nr.nicheId}-${idx}`,
          label: `${list.length + 1} · ${nr.nicheName}`,
          niche: nr,
        });
      } else {
        empty.push(nr);
      }
    });
    list.push({
      kind: 'census',
      id: 'census',
      label: list.length > 0 ? `${list.length + 1} · Census & Dawn` : 'Census & Dawn',
    });
    return { stages: list, emptyNiches: empty };
  }, [report]);

  const [stageIdx, setStageIdx] = useState(0);
  const [speed, setSpeed] = useState<AnimSpeed>(initialSpeed);
  const [paused, setPaused] = useState(false);
  const [, setVerdictReached] = useState(false);

  useEffect(() => {
    setSpeed(initialSpeed);
  }, [initialSpeed]);

  const cycleSpeed = () => {
    setSpeed(prev => {
      const idx = SPEED_CYCLE.indexOf(prev);
      const next = SPEED_CYCLE[(idx + 1) % SPEED_CYCLE.length];
      onChangeSpeed?.(next);
      return next;
    });
  };

  const currentStage = stages[Math.min(stageIdx, stages.length - 1)];
  const isLastStage = stageIdx >= stages.length - 1;
  const censusIndex = stages.length - 1;

  useEffect(() => {
    setStageIdx(0);
    setPaused(false);
  }, [report.generation]);

  useEffect(() => {
    if (currentStage.kind === 'census') {
      if (report.census.winner === localPlayer) sfx.victoryFanfare();
      else sfx.phaseChime();
    }
  }, [currentStage.kind, report.census.winner, localPlayer]);

  const myBio = localPlayer === 'p1' ? report.census.p1Biomass : report.census.p2Biomass;
  const oppBio = oppId === 'p1' ? report.census.p1Biomass : report.census.p2Biomass;
  const myDelta = localPlayer === 'p1' ? report.census.p1Delta : report.census.p2Delta;
  const oppDelta = oppId === 'p1' ? report.census.p1Delta : report.census.p2Delta;
  const goal = Math.max(1, report.census.biomassGoal);
  const myPct = Math.min(100, Math.round((myBio / goal) * 100));
  const oppPct = Math.min(100, Math.round((oppBio / goal) * 100));

  const handleNextStage = useCallback(() => {
    if (isLastStage) onClose();
    else {
      setPaused(false);
      setStageIdx(i => Math.min(stages.length - 1, i + 1));
    }
  }, [isLastStage, onClose, stages.length]);

  const handleSkipToCensus = useCallback(() => {
    setPaused(false);
    setStageIdx(censusIndex);
  }, [censusIndex]);

  const headerTitle =
    currentStage.kind === 'niche'
      ? `${currentStage.niche.nicheName} — Showdown`
      : report.census.winner
        ? 'Final Biomass Census Reached!'
        : `Generation ${report.generation} Census & Dawn Evolution`;

  const nextStageLabel = !isLastStage
    ? `Next: ${stages[stageIdx + 1].label} →`
    : report.census.winner
      ? 'View Final Climax →'
      : `Continue to Gen ${report.generation + 1} →`;

  return (
    <div className="dusk-theatre-backdrop" role="dialog" aria-modal="true" aria-label="Dusk Resolution">
      <div className={`dusk-theatre-folio ${currentStage.kind === 'niche' ? 'is-showdown' : ''}`}>
        <header className="dusk-theatre-header">
          <div className="dusk-header-left">
            <span className="folio-eyebrow">GENERATION {report.generation} · DUSK RESOLUTION</span>
            <h2 className="font-display dusk-theatre-title">{headerTitle}</h2>
          </div>

          <div className="dusk-step-pills">
            {stages.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                className={`dusk-step-pill ${idx === stageIdx ? 'is-active' : idx < stageIdx ? 'is-done' : ''}`}
                onClick={() => {
                  sfx.brassClick();
                  setPaused(false);
                  setStageIdx(idx);
                }}
              >
                {st.label}
              </button>
            ))}
            {emptyNiches.length > 0 && (
              <span
                className="dusk-empty-niche-pill"
                title={`Auto-condensed empty Niche(s): ${emptyNiches.map(n => n.nicheName).join(', ')}`}
              >
                {emptyNiches.length} Empty Skipped
              </span>
            )}
          </div>
        </header>

        {/* ZOOMED NICHE SHOWDOWN STAGE */}
        {currentStage.kind === 'niche' && (
          <NicheShowdownStage
            key={currentStage.id}
            niche={currentStage.niche}
            localPlayer={localPlayer}
            playerNames={playerNames}
            speed={speed}
            paused={paused}
            onToggleSpeed={cycleSpeed}
            onTogglePause={() => setPaused(p => !p)}
            onVerdictReachedChange={setVerdictReached}
            onNextStage={handleNextStage}
            onSkipToCensus={handleSkipToCensus}
            nextLabel={nextStageLabel}
          />
        )}

        {/* FINAL STAGE: CENSUS BIOMASS TALLY & DAWN EVOLUTION */}
        {currentStage.kind === 'census' && (
          <>
            <div className="dusk-stage dusk-stage-census">
              {report.niches.length === 0 && (
                <div className="dusk-gen1-note">
                  Generation 1 Foundation Complete — Contested Biomass Niches unlock across the Horizon in Generation 2!
                </div>
              )}

              {emptyNiches.length > 0 && (
                <div className="dusk-condensed-empty-strip">
                  <span className="condensed-eyebrow">UNCONTESTED NICHES</span>
                  {emptyNiches.map(en => (
                    <span key={en.nicheId} className="condensed-empty-chip">
                      {en.nicheName} — Unharvested (0 Organisms)
                    </span>
                  ))}
                </div>
              )}

              <div className="dusk-census-bars">
                <div className="census-row">
                  <div className="census-row-head">
                    <strong className="census-actor">You</strong>
                    <span className="census-nums">
                      <strong>{myBio}</strong> / {goal} Biomass
                      {myDelta > 0 && <span className="census-delta delta-me"> (+{myDelta} this Dusk!)</span>}
                    </span>
                  </div>
                  <div className="census-track">
                    <div
                      className={`census-fill fill-me ${myBio >= goal ? 'is-goal' : ''}`}
                      style={{ width: `${myPct}%` }}
                    />
                  </div>
                </div>

                <div className="census-row">
                  <div className="census-row-head">
                    <strong className="census-actor">{playerNames[oppId]}</strong>
                    <span className="census-nums">
                      <strong>{oppBio}</strong> / {goal} Biomass
                      {oppDelta > 0 && <span className="census-delta delta-opp"> (+{oppDelta} this Dusk!)</span>}
                    </span>
                  </div>
                  <div className="census-track">
                    <div
                      className={`census-fill fill-opp ${oppBio >= goal ? 'is-goal' : ''}`}
                      style={{ width: `${oppPct}%` }}
                    />
                  </div>
                </div>
              </div>

              {report.biomassGains.length > 0 && (
                <div className="dusk-gains-strip">
                  {report.biomassGains.map((g, i) => (
                    <span key={i} className={`dusk-gain-pill ${g.player === localPlayer ? 'mine' : 'theirs'}`}>
                      {g.player === localPlayer ? 'You' : playerNames[g.player]} +{g.amount}B · {g.source}
                    </span>
                  ))}
                </div>
              )}

              {report.census.tiedSuddenDeath && (
                <div className="dusk-sudden-death">
                  ⚔ Tied at {myBio} Biomass! Sudden Death Generation begins!
                </div>
              )}

              {report.dawnEvents.length > 0 && !report.census.winner && (
                <div className="dusk-dawn-list">
                  <span className="dawn-list-title">Dawn Recovery &amp; Evolution</span>
                  {report.dawnEvents.map((ev, i) => (
                    <div key={i} className={`dusk-dawn-item kind-${ev.kind}`}>
                      {ev.text}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <footer className="dusk-theatre-footer">
              <div className="dusk-footer-hint">
                {report.census.winner ? 'Match Complete' : `Next: Generation ${report.generation + 1} Daylight`}
              </div>
              <div className="dusk-footer-actions">
                <button
                  type="button"
                  id="btn-dusk-next"
                  className="folio-btn folio-btn-primary"
                  onClick={() => {
                    sfx.brassClick();
                    onClose();
                  }}
                >
                  {nextStageLabel}
                </button>
              </div>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
