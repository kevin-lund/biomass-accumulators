import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cardDef, otherPlayer } from '../engine/engine';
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

interface DuskTheatreProps {
  report: DuskReport;
  localPlayer: PlayerId;
  playerNames: Record<PlayerId, string>;
  onClose: () => void;
}

type TheatreStage =
  | { kind: 'niche'; id: string; label: string; niche: DuskNicheReport }
  | { kind: 'census'; id: string; label: string };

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
    canceled: number;
    myBreakthrough: number;
    oppBreakthrough: number;
  } | null;
  revealedUids: Set<string>;
  activatedUids: Set<string>;
  stressedMap: Record<string, string>;
  hardyMap: Record<string, boolean>;
  jellyMap: Record<string, boolean>;
  forageDeltaMap: Record<string, number>;
  verdict: Extract<NicheCombatStep, { type: 'niche_verdict' }> | null;
  activeStep: NicheCombatStep | null;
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

function stepDurationMs(step: NicheCombatStep | null, speed: 1 | 2): number {
  const base = !step
    ? 440
    : step.type === 'ambush_flip'
      ? 980
      : step.type === 'drift_drop'
        ? 860
        : step.type === 'weather_hit'
          ? 860
          : step.type === 'prey_forage'
            ? 700
            : step.type === 'predator_threat'
              ? 740
              : step.type === 'predator_clash'
                ? 940
                : step.type === 'scare_strike'
                  ? 840
                  : step.type === 'prey_hunted'
                    ? 840
                    : step.type === 'hunt_bounty'
                      ? 800
                      : 0; // verdict rests cleanly until user clicks Next
  return Math.round(base / speed);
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
    case 'prey_forage':
      return { tag: 'SURVIVING HARVEST', tone: 'forage' };
    case 'predator_threat':
      return { tag: 'APEX PREDATOR', tone: 'threat' };
    case 'predator_clash':
      return { tag: 'APEX STANDOFF', tone: 'threat' };
    case 'scare_strike':
      return { tag: 'AOE SCARE WAVE', tone: 'scare' };
    case 'prey_hunted':
      return { tag: step.isHazard ? 'NICHE HAZARD' : 'PREY HUNTED', tone: 'scare' };
    case 'hunt_bounty':
      return { tag: 'PREDATOR BOUNTY', tone: 'bounty' };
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
  if (!step) return `Zooming into ${nicheName} — Predators face off first, then surviving Prey harvest!`;
  const actor = (pid: PlayerId) => (pid === localPlayer ? 'You' : playerNames[pid]);
  switch (step.type) {
    case 'ambush_flip':
      return `${actor(step.owner)}: ${step.name} springs from Ambush${step.note ? ` — ${step.note}` : ''}!`;
    case 'drift_drop':
      return `${actor(step.owner)}: ${step.name} lands from Currents into ${step.slotLabel}${step.note ? ` — ${step.note}` : ''}!`;
    case 'weather_hit':
      return step.note;
    case 'prey_forage': {
      const extras: string[] = [];
      if (step.slotBonus > 0) extras.push(`+${step.slotBonus} ${step.slotLabel}`);
      if (step.weatherBonus > 0) extras.push(`+${step.weatherBonus} Bonus`);
      if (step.tempForage < 0) extras.push(`${step.tempForage} Debuff`);
      else if (step.tempForage > 0) extras.push(`+${step.tempForage} Buff`);
      if ((step.scarePenalty ?? 0) > 0) extras.push(`-${step.scarePenalty} AoE Scare`);
      const extraText = extras.length > 0 ? ` (${extras.join(', ')})` : '';
      return `${step.name} harvests +${step.totalForageAdded}F${extraText} → ${actor(step.owner)} at ${step.newSideForage}F!`;
    }
    case 'predator_threat': {
      const extras: string[] = [];
      if (step.slotBonus > 0) extras.push(`+${step.slotBonus} ${step.slotLabel}`);
      if (step.tempThreat > 0) extras.push(`+${step.tempThreat} Buff`);
      if (step.doubled) extras.push('×2 Frenzy');
      const extraText = extras.length > 0 ? ` (${extras.join(', ')})` : '';
      return `${step.name} stakes the Niche with ${step.totalThreatAdded}T${extraText}!`;
    }
    case 'predator_clash': {
      const myT = localPlayer === 'p1' ? step.p1Threat : step.p2Threat;
      const oppT = localPlayer === 'p1' ? step.p2Threat : step.p1Threat;
      const myBrk = localPlayer === 'p1' ? step.p1Unshielded : step.p2Unshielded;
      const oppBrk = localPlayer === 'p1' ? step.p2Unshielded : step.p1Unshielded;
      const clashExtra = step.clashStress
        ? ` · ${step.clashStress.stressed ? `${step.clashStress.targetName} Stressed!` : `${step.clashStress.targetName} shrugged off Clash (Hardy)!`}`
        : '';
      if (step.canceledThreat > 0 && myBrk === 0 && oppBrk === 0) {
        return `Apex Standoff! ${myT}T vs ${oppT}T — all Threat canceled out!${clashExtra}`;
      }
      const brkText =
        myBrk > 0
          ? `Your ${myBrk} AoE Threat breaks through (-${myBrk}F to each rival Prey)!`
          : oppBrk > 0
            ? `${playerNames[otherPlayer(localPlayer)]}'s ${oppBrk} AoE Threat breaks through (-${oppBrk}F to each of your Prey)!`
            : 'No Breakthrough Threat.';
      return `Apex Standoff (${myT}T vs ${oppT}T · ${step.canceledThreat}T blocked) — ${brkText}${clashExtra}`;
    }
    case 'scare_strike': {
      const perPrey = (step.affectedPrey ?? [])
        .map(p => `${p.name} ${p.forageBefore}F→${p.forageAfter}F${p.overwhelmed ? ' (HUNTED!)' : p.immune ? ' (Safe)' : ''}`)
        .join(' · ');
      return `AoE Scare (-${step.scareAmount}F to each ${actor(step.defender)} Prey): ${perPrey || `${step.forageBefore}F → ${step.forageAfter}F`}`;
    }
    case 'prey_hunted':
      if (step.jellyShielded) return `${step.name} protected from Hunt Stress (${step.reason})!`;
      if (step.hardyBlocked) return `${step.name} shrugged off Stress with Hardy!`;
      return step.isHazard
        ? `${step.name} caught in ${step.reason} and became Stressed!`
        : `${step.name} was overwhelmed to 0F & Stressed in ${nicheName}!`;
    case 'hunt_bounty':
      return `${actor(step.owner)} claimed Predator Hunt Bounty: +${step.amount} Biomass (${step.reason})!`;
    case 'niche_verdict':
      if (!step.winner) return `${nicheName} went Unharvested — 0 Effective Forage.`;
      return `${actor(step.winner)} harvested ${nicheName} for +${step.biomassAwarded} Biomass${step.tiebreakerUsed ? ' (Initiative Tiebreaker)' : ''}!`;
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
  const stressedMap: Record<string, string> = {};
  const hardyMap: Record<string, boolean> = {};
  const jellyMap: Record<string, boolean> = {};
  const forageDeltaMap: Record<string, number> = {};

  const limit = Math.min(appliedIdx, steps.length - 1);
  for (let i = 0; i <= limit; i++) {
    const s = steps[i];
    switch (s.type) {
      case 'ambush_flip':
        revealedUids.add(s.uid);
        if (s.targetUid && s.forageDelta) {
          forageDeltaMap[s.targetUid] = (forageDeltaMap[s.targetUid] ?? 0) + s.forageDelta;
        }
        if (s.targetUid && s.stressedTarget) {
          stressedMap[s.targetUid] = 'Ambush Stress!';
        }
        if (s.targetUid && s.hardyBlocked) {
          hardyMap[s.targetUid] = true;
        }
        break;
      case 'drift_drop':
        revealedUids.add(s.uid);
        if (s.targetUid && s.stressedTarget) {
          stressedMap[s.targetUid] = 'Ambush Stress!';
        }
        if (s.targetUid && s.hardyBlocked) {
          hardyMap[s.targetUid] = true;
        }
        break;
      case 'weather_hit':
        if (s.stressed) stressedMap[s.targetUid] = `${s.weatherName}!`;
        if (s.hardyBlocked) hardyMap[s.targetUid] = true;
        break;
      case 'prey_forage':
        preyComboCount += 1;
        activatedUids.add(s.uid);
        if (s.owner === localPlayer) myForage = s.newSideForage;
        else oppForage = s.newSideForage;
        break;
      case 'predator_threat':
        activatedUids.add(s.uid);
        if (s.owner === localPlayer) myThreat = s.newSideThreat;
        else oppThreat = s.newSideThreat;
        break;
      case 'predator_clash':
        clashInfo = {
          canceled: s.canceledThreat,
          myBreakthrough: localPlayer === 'p1' ? s.p1Unshielded : s.p2Unshielded,
          oppBreakthrough: localPlayer === 'p1' ? s.p2Unshielded : s.p1Unshielded,
        };
        if (s.clashStress) {
          if (s.clashStress.stressed) stressedMap[s.clashStress.targetUid] = 'CLASH DEFEAT!';
          else if (s.clashStress.hardyBlocked) hardyMap[s.clashStress.targetUid] = true;
        }
        break;
      case 'scare_strike':
        for (const ap of s.affectedPrey ?? []) {
          const drop = ap.forageAfter - ap.forageBefore;
          if (drop < 0) {
            forageDeltaMap[ap.uid] = (forageDeltaMap[ap.uid] ?? 0) + drop;
          }
        }
        if (s.defender === localPlayer && s.overwhelmed) {
          myOverwhelmed = true;
        } else if (s.defender === oppId && s.overwhelmed) {
          oppOverwhelmed = true;
        }
        break;
      case 'prey_hunted':
        if (s.stressed) stressedMap[s.uid] = s.isHazard ? 'HAZARD!' : 'HUNTED!';
        if (s.hardyBlocked) hardyMap[s.uid] = true;
        if (s.jellyShielded) jellyMap[s.uid] = true;
        break;
      case 'hunt_bounty':
        if (s.owner === localPlayer) myHuntBio += s.amount;
        else oppHuntBio += s.amount;
        break;
      case 'niche_verdict':
        verdict = s;
        break;
    }
  }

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
    stressedMap,
    hardyMap,
    jellyMap,
    forageDeltaMap,
    verdict,
    activeStep: appliedIdx >= 0 && appliedIdx < steps.length ? steps[appliedIdx] : null,
    preyComboCount,
  };
}

interface NicheShowdownStageProps {
  niche: DuskNicheReport;
  localPlayer: PlayerId;
  playerNames: Record<PlayerId, string>;
  speed: 1 | 2;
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

  const arenaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onResize = () => setResizeTick(t => t + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Reset when switching to a different Niche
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

  // Auto-advance timer when unpaused and not yet finished
  useEffect(() => {
    if (paused || isComplete) return;
    const delay = stepDurationMs(snap.activeStep, speed);
    const id = window.setTimeout(() => {
      setAppliedIdx(prev => Math.min(lastStepIdx, prev + 1));
    }, Math.max(180, delay));
    return () => window.clearTimeout(id);
  }, [paused, isComplete, appliedIdx, snap.activeStep, speed, lastStepIdx]);

  // Trigger crisp Web Audio choreography & screen-shake per combatStep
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
      case 'prey_forage':
        sfx.forageChime(Math.max(0, snap.preyComboCount - 1));
        break;
      case 'predator_threat':
        sfx.predatorLunge();
        break;
      case 'predator_clash':
        if (step.canceledThreat > 0) sfx.shieldClang();
        else sfx.predatorLunge();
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

  // Measure DOM coordinates for directional SVG energy bolts / projectile trails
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
      let curve: number;
      if (curveBias !== 0) {
        curve = curveBias;
      } else {
        const mag = Math.min(44, len * 0.16);
        // Prefer bowing outward toward the originating card's half so the beam stays clear of the center scoreboard
        const desiredYSign = from.y > to.y ? 1 : -1;
        curve = (ny * desiredYSign >= 0 ? 1 : -1) * mag;
      }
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
      const b = makeBeam(
        `beam-${appliedIdx}`,
        centerOf(uidSel(step.uid)),
        centerOf(uidSel(step.targetUid)),
        'ambush',
        lbl
      );
      if (b) nextBeams.push(b);
    } else if (step.type === 'weather_hit') {
      const b = makeBeam(
        `beam-${appliedIdx}`,
        centerOf(tgtSel('clash-center')),
        centerOf(uidSel(step.targetUid)),
        'weather',
        step.stressed ? 'SANDSTORM!' : 'HARDY!'
      );
      if (b) nextBeams.push(b);
    } else if (step.type === 'prey_forage') {
      const b = makeBeam(
        `beam-${appliedIdx}`,
        centerOf(uidSel(step.uid)),
        centerOf(tgtSel(`forage-${sideKey(step.owner)}`)),
        'forage',
        `+${step.totalForageAdded}F`
      );
      if (b) nextBeams.push(b);
    } else if (step.type === 'predator_threat') {
      const b = makeBeam(
        `beam-${appliedIdx}`,
        centerOf(uidSel(step.uid)),
        centerOf(tgtSel(`threat-${sideKey(step.owner)}`)),
        'threat',
        `+${step.totalThreatAdded}T`
      );
      if (b) nextBeams.push(b);
    } else if (step.type === 'predator_clash') {
      const myT = localPlayer === 'p1' ? step.p1Threat : step.p2Threat;
      const oppT = localPlayer === 'p1' ? step.p2Threat : step.p1Threat;
      if (myT > 0) {
        const b1 = makeBeam(
          `beam-${appliedIdx}-me`,
          centerOf(tgtSel('threat-me')),
          centerOf(tgtSel('clash-center')),
          'threat',
          `${myT}T`,
          -22
        );
        if (b1) nextBeams.push(b1);
      }
      if (oppT > 0) {
        const b2 = makeBeam(
          `beam-${appliedIdx}-opp`,
          centerOf(tgtSel('threat-opp')),
          centerOf(tgtSel('clash-center')),
          'threat',
          `${oppT}T`,
          22
        );
        if (b2) nextBeams.push(b2);
      }
      if (step.clashStress) {
        const b3 = makeBeam(
          `beam-${appliedIdx}-clash-stress`,
          centerOf(tgtSel('clash-center')),
          centerOf(uidSel(step.clashStress.targetUid)),
          'scare',
          step.clashStress.stressed ? 'CLASH DEFEAT!' : 'HARDY!'
        );
        if (b3) nextBeams.push(b3);
      }
    } else if (step.type === 'scare_strike') {
      const origin = centerOf(tgtSel('clash-center')) ?? centerOf(tgtSel(`threat-${sideKey(step.attacker)}`));
      if (step.affectedPrey && step.affectedPrey.length > 0) {
        step.affectedPrey.forEach((ap, idx) => {
          const lbl = ap.immune
            ? 'SAFE'
            : `${ap.forageBefore}F→${ap.forageAfter}F${ap.overwhelmed ? '!' : ''}`;
          const b = makeBeam(
            `beam-${appliedIdx}-aoe-${idx}`,
            origin,
            centerOf(uidSel(ap.uid)),
            ap.immune ? 'forage' : 'scare',
            lbl
          );
          if (b) nextBeams.push(b);
        });
      } else {
        const b = makeBeam(
          `beam-${appliedIdx}`,
          centerOf(tgtSel(`threat-${sideKey(step.attacker)}`)),
          centerOf(tgtSel(`forage-${sideKey(step.defender)}`)),
          'scare',
          `-${step.scareAmount} AOE`
        );
        if (b) nextBeams.push(b);
      }
    } else if (step.type === 'prey_hunted') {
      const b = makeBeam(
        `beam-${appliedIdx}`,
        centerOf(tgtSel('clash-center')),
        centerOf(uidSel(step.uid)),
        'scare',
        step.stressed ? (step.isHazard ? 'HAZARD!' : 'HUNTED!') : step.jellyShielded ? 'SHIELDED!' : 'HARDY!'
      );
      if (b) nextBeams.push(b);
    } else if (step.type === 'hunt_bounty') {
      const tgt = centerOf(tgtSel(`bounty-${sideKey(step.owner)}`)) ?? centerOf(tgtSel(`forage-${sideKey(step.owner)}`));
      step.sourceUids.forEach((suid, idx) => {
        const b = makeBeam(
          `beam-${appliedIdx}-${idx}`,
          centerOf(uidSel(suid)),
          tgt,
          'bounty',
          idx === 0 ? `+${step.amount} BIO` : undefined
        );
        if (b) nextBeams.push(b);
      });
    } else if (step.type === 'niche_verdict' && step.bonusPayouts.length > 0) {
      step.bonusPayouts.forEach((bp, idx) => {
        if (!bp.sourceUid) return;
        const b = makeBeam(
          `beam-${appliedIdx}-bp-${idx}`,
          centerOf(uidSel(bp.sourceUid)),
          centerOf(tgtSel('clash-center')),
          bp.isSiphon ? 'ambush' : 'bounty',
          `+${bp.amount} BIO`
        );
        if (b) nextBeams.push(b);
      });
    }

    setBeams(nextBeams);
  }, [appliedIdx, snap.activeStep, localPlayer, niche.nicheId, resizeTick]);

  const myUnits = localPlayer === 'p1' ? niche.p1.units : niche.p2.units;
  const oppUnits = oppId === 'p1' ? niche.p1.units : niche.p2.units;

  const myCardScaleMult = myUnits.length >= 5 ? 0.72 : myUnits.length === 4 ? 0.84 : 1;
  const oppCardScaleMult = oppUnits.length >= 5 ? 0.72 : oppUnits.length === 4 ? 0.84 : 1;

  const totalLiveForage = snap.myForage + snap.oppForage;
  const myBarPct =
    totalLiveForage === 0 ? 50 : Math.round((snap.myForage / totalLiveForage) * 100);

  const phaseMeta = stepPhaseTag(snap.activeStep);
  const narration = describeCombatStep(snap.activeStep, localPlayer, playerNames, niche.nicheName);

  const isMyForagePulsing =
    (snap.activeStep?.type === 'prey_forage' && snap.activeStep.owner === localPlayer) ||
    (snap.activeStep?.type === 'scare_strike' && snap.activeStep.defender === localPlayer);
  const isOppForagePulsing =
    (snap.activeStep?.type === 'prey_forage' && snap.activeStep.owner === oppId) ||
    (snap.activeStep?.type === 'scare_strike' && snap.activeStep.defender === oppId);
  const isMyForageHit =
    snap.activeStep?.type === 'scare_strike' && snap.activeStep.defender === localPlayer;
  const isOppForageHit =
    snap.activeStep?.type === 'scare_strike' && snap.activeStep.defender === oppId;
  const isMyThreatPulsing =
    (snap.activeStep?.type === 'predator_threat' && snap.activeStep.owner === localPlayer) ||
    snap.activeStep?.type === 'predator_clash';
  const isOppThreatPulsing =
    (snap.activeStep?.type === 'predator_threat' && snap.activeStep.owner === oppId) ||
    snap.activeStep?.type === 'predator_clash';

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

  function renderShowdownCard(u: DuskNicheUnitSummary, side: 'me' | 'opp') {
    const active = snap.activeStep;
    const isHiddenAmbush = Boolean(u.wasFaceDown && !snap.revealedUids.has(u.uid));
    const isPendingDrift = Boolean(u.wasDrifting && !snap.revealedUids.has(u.uid));
    const justFlipped = active?.type === 'ambush_flip' && active.uid === u.uid;
    const justDrifted = active?.type === 'drift_drop' && active.uid === u.uid;

    const isActivating =
      (active?.type === 'prey_forage' && active.uid === u.uid) ||
      (active?.type === 'predator_threat' && active.uid === u.uid) ||
      justFlipped ||
      justDrifted ||
      (active?.type === 'hunt_bounty' && active.sourceUids.includes(u.uid)) ||
      (active?.type === 'niche_verdict' && active.bonusPayouts.some(bp => bp.sourceUid === u.uid));

    const scareHit =
      active?.type === 'scare_strike' ? active.affectedPrey?.find(ap => ap.uid === u.uid) : undefined;
    const clashHit =
      active?.type === 'predator_clash' && active.clashStress?.targetUid === u.uid
        ? active.clashStress
        : undefined;

    const isHitTarget =
      (active?.type === 'ambush_flip' && active.targetUid === u.uid) ||
      (active?.type === 'drift_drop' && active.targetUid === u.uid) ||
      (active?.type === 'weather_hit' && active.targetUid === u.uid) ||
      (active?.type === 'prey_hunted' && active.uid === u.uid) ||
      Boolean(scareHit && !scareHit.immune) ||
      Boolean(clashHit);

    const stressStamp = snap.stressedMap[u.uid];
    const forageDebuff = snap.forageDeltaMap[u.uid] ?? 0;
    const hasHardy = snap.hardyMap[u.uid];
    const hasJelly = snap.jellyMap[u.uid];
    const alreadyActed = snap.activatedUids.has(u.uid) && !isActivating;

    let popText: string | null = null;
    let popTone = 'forage';
    if (active?.type === 'prey_forage' && active.uid === u.uid) {
      popText = `+${active.totalForageAdded}F!`;
      popTone = 'forage';
    } else if (active?.type === 'predator_threat' && active.uid === u.uid) {
      popText = `${active.totalThreatAdded}T!`;
      popTone = 'threat';
    } else if (clashHit) {
      popText = clashHit.stressed ? 'CLASH DEFEAT!' : 'HARDY!';
      popTone = clashHit.stressed ? 'scare' : 'bounty';
    } else if (scareHit) {
      popText = scareHit.immune
        ? 'IMMUNE!'
        : `${scareHit.forageBefore}F → ${scareHit.forageAfter}F${scareHit.overwhelmed ? '!' : ''}`;
      popTone = scareHit.immune ? 'bounty' : 'scare';
    } else if (justFlipped) {
      popText = active.bonusDawnDraw ? 'AMBUSH · +1 DRAW!' : 'AMBUSH!';
      popTone = 'ambush';
    } else if (justDrifted) {
      popText = 'DRIFT LANDED!';
      popTone = 'ambush';
    } else if (active?.type === 'ambush_flip' && active.targetUid === u.uid) {
      popText = active.forageDelta ? `${active.forageDelta}F!` : active.stressedTarget ? 'STRESSED!' : 'HARDY!';
      popTone = active.hardyBlocked ? 'bounty' : 'scare';
    } else if (active?.type === 'weather_hit' && active.targetUid === u.uid) {
      popText = active.stressed ? 'SANDSTORM!' : 'HARDY!';
      popTone = active.stressed ? 'scare' : 'bounty';
    } else if (active?.type === 'prey_hunted' && active.uid === u.uid) {
      popText = active.stressed ? (active.isHazard ? 'HAZARD!' : 'HUNTED!') : active.jellyShielded ? 'SHIELDED!' : 'HARDY!';
      popTone = active.stressed ? 'scare' : 'bounty';
    } else if (active?.type === 'hunt_bounty' && active.sourceUids[0] === u.uid) {
      popText = `+${active.amount} BIO!`;
      popTone = 'bounty';
    }

    const auraTone =
      u.kind === 'Prey' ? 'aura-forage' : justFlipped || justDrifted ? 'aura-ambush' : 'aura-threat';

    const cardClasses = [
      'showdown-card-slot',
      `side-${side}`,
      isActivating ? `is-activating ${auraTone}` : '',
      isHitTarget ? 'is-hit-target' : '',
      justFlipped ? 'anim-showdown-flip' : '',
      justDrifted ? 'anim-showdown-drift' : '',
      stressStamp ? 'is-stressed-out' : '',
      alreadyActed ? 'has-acted' : '',
      isPendingDrift ? 'is-pending-drift' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div
        key={u.uid}
        data-showdown-uid={u.uid}
        className={cardClasses}
        style={{ '--card-count-mult': side === 'me' ? myCardScaleMult : oppCardScaleMult } as React.CSSProperties}
      >
        <div className="showdown-slot-ribbon">
          <span className="showdown-slot-name">{u.slotLabel}</span>
          {u.immuneToScare && <span className="showdown-slot-chip chip-immune">🛡 SAFE</span>}
          {forageDebuff < 0 && <span className="showdown-slot-chip chip-debuff">{forageDebuff}F</span>}
        </div>

        <div className="showdown-card-frame-wrap">
          <div className="showdown-card-scaler">
            {isHiddenAmbush ? (
              <div className="showdown-card-back">
                <img src="/art/ui/lurk_card_back.webp" alt="Hidden Ambush" className="showdown-back-img" />
                <div className="showdown-back-overlay">
                  <span className="showdown-back-sigil">☾</span>
                  <strong className="font-display">HIDDEN AMBUSH</strong>
                  <span>Revealing at Dusk…</span>
                </div>
              </div>
            ) : (
              <CardFrame defId={u.defId} variant="full" />
            )}
          </div>

          {stressStamp && <div className="showdown-stress-stamp">{stressStamp}</div>}
          {!stressStamp && hasHardy && <div className="showdown-save-stamp stamp-hardy">🛡 HARDY</div>}
          {!stressStamp && hasJelly && <div className="showdown-save-stamp stamp-jelly">🛡 JELLY SHIELD</div>}
          {popText && (
            <div key={`${appliedIdx}-${u.uid}`} className={`showdown-impact-pop pop-${popTone}`}>
              {popText}
            </div>
          )}
        </div>
      </div>
    );
  }

  const verdictSealText = snap.verdict
    ? snap.verdict.winner === localPlayer
      ? `YOU HARVESTED +${snap.verdict.biomassAwarded} BIO`
      : snap.verdict.winner === oppId
        ? `RIVAL HARVESTED +${snap.verdict.biomassAwarded} BIO`
        : 'UNHARVESTED'
    : null;
  const verdictSealCls = snap.verdict
    ? snap.verdict.winner === localPlayer
      ? 'seal-win'
      : snap.verdict.winner === oppId
        ? 'seal-loss'
        : 'seal-tie'
    : '';

  return (
    <div className="showdown-stage-shell">
      <div
        ref={arenaRef}
        className={`showdown-arena ${shaking ? 'is-shaking' : ''} ${snap.verdict ? 'has-verdict' : ''}`}
      >
        {/* Atmospheric full-bleed Niche oil painting backdrop */}
        <img src={`/art/niches/${niche.nicheId}.webp`} alt="" className="showdown-bg-painting" aria-hidden="true" />
        <div className="showdown-bg-vignette" aria-hidden="true" />

        {/* TOP ROW: RIVAL COMMITTED CREATURES */}
        <section className="showdown-side-row side-rival" aria-label="Rival Organisms in Niche">
          <div className="showdown-side-badge badge-rival">
            <span className="side-badge-eyebrow">RIVAL</span>
            <strong>{playerNames[oppId]}</strong>
          </div>
          <div className="showdown-cards-line">
            {oppUnits.length === 0 ? (
              <div className="showdown-empty-roster">No Rival organisms committed here</div>
            ) : (
              oppUnits.map(u => renderShowdownCard(u, 'opp'))
            )}
          </div>
        </section>

        {/* CENTER BAND: PANORAMIC NICHE PLAQUE & LIVE FORAGE / PREDATOR SCOREBOARD */}
        <section className="showdown-center-band" aria-label="Live Niche Combat Scoreboard">
          <div className="showdown-narration-strip">
            <span className={`showdown-phase-badge tone-${phaseMeta.tone}`}>{phaseMeta.tag}</span>
            <span className="showdown-narration-text">{narration}</span>
          </div>

          <div className="showdown-scoreboard-grid">
            {/* LEFT: YOUR LIVE FORAGE & THREAT */}
            <div className="scoreboard-side side-me">
              <div className="sb-side-name">YOU</div>
              <div className="sb-counters-row">
                <div
                  data-showdown-target="forage-me"
                  className={`sb-counter counter-forage ${isMyForagePulsing ? 'is-pulsing' : ''} ${isMyForageHit ? 'is-slashed' : ''}`}
                >
                  <ForageIcon size={15} />
                  <span className="sb-val">{snap.myForage}</span>
                  <span className="sb-unit">F</span>
                </div>
                <div
                  data-showdown-target="threat-me"
                  className={`sb-counter counter-threat ${isMyThreatPulsing ? 'is-pulsing' : ''}`}
                >
                  <ThreatIcon size={15} />
                  <span className="sb-val">{snap.myThreat}</span>
                  <span className="sb-unit">T</span>
                </div>
              </div>
              <div className="sb-status-tags" data-showdown-target="bounty-me">
                {snap.myOverwhelmed && <span className="sb-tag tag-hunted">⚠ OVERWHELMED</span>}
                {snap.myHuntBio > 0 && <span className="sb-tag tag-bounty">⚔ HUNT +{snap.myHuntBio} BIO</span>}
              </div>
            </div>

            {/* CENTER: PANORAMIC NICHE ART, LIVE TUG-OF-WAR METER, CLASH & VERDICT SEAL */}
            <div className="scoreboard-center" data-showdown-target="clash-center">
              <div className="sb-niche-title-row">
                <h3 className="font-display sb-niche-name">{niche.nicheName}</h3>
                <span className="sb-niche-pool">★ {niche.bountyLabel}</span>
              </div>

              <div className="sb-tug-wrap">
                <span className="sb-tug-num me">{snap.myForage}F</span>
                <div className="sb-tug-track">
                  <div className="sb-tug-fill-me" style={{ width: `${myBarPct}%` }} />
                  <div className="sb-tug-midline" />
                </div>
                <span className="sb-tug-num opp">{snap.oppForage}F</span>
              </div>

              {snap.verdict ? (
                <div className="sb-verdict-row">
                  <span className={`showdown-verdict-seal ${verdictSealCls}`}>{verdictSealText}</span>
                  {snap.verdict.utilityNote && (
                    <span className="sb-payout-chip">{snap.verdict.utilityNote}</span>
                  )}
                  {snap.verdict.bonusPayouts.map((bp, i) => (
                    <span key={i} className={`sb-payout-chip ${bp.isSiphon ? 'chip-siphon' : 'chip-bonus'}`}>
                      ✦ {bp.label}
                    </span>
                  ))}
                </div>
              ) : snap.clashInfo ? (
                <div className={`sb-clash-readout ${snap.activeStep?.type === 'predator_clash' ? 'is-flashing' : ''}`}>
                  {snap.clashInfo.canceled > 0 && (
                    <span className="clash-chip chip-shield">🛡 {snap.clashInfo.canceled}T BLOCKED</span>
                  )}
                  {snap.clashInfo.myBreakthrough > 0 && (
                    <span className="clash-chip chip-break-me">
                      ⚔ YOU BREAK THROUGH +{snap.clashInfo.myBreakthrough} SCARE ▶
                    </span>
                  )}
                  {snap.clashInfo.oppBreakthrough > 0 && (
                    <span className="clash-chip chip-break-opp">
                      ◀ RIVAL BREAKS THROUGH +{snap.clashInfo.oppBreakthrough} SCARE ⚔
                    </span>
                  )}
                  {snap.clashInfo.myBreakthrough === 0 && snap.clashInfo.oppBreakthrough === 0 && (
                    <span className="clash-chip chip-even">⚔ ALL THREAT CANCELED</span>
                  )}
                </div>
              ) : (
                <div className="sb-clash-hint">
                  Prey harvest Forage first · Predators clash &amp; Scare second
                </div>
              )}
            </div>

            {/* RIGHT: RIVAL LIVE FORAGE & THREAT */}
            <div className="scoreboard-side side-opp">
              <div className="sb-side-name">{playerNames[oppId]}</div>
              <div className="sb-counters-row">
                <div
                  data-showdown-target="threat-opp"
                  className={`sb-counter counter-threat ${isOppThreatPulsing ? 'is-pulsing' : ''}`}
                >
                  <ThreatIcon size={15} />
                  <span className="sb-val">{snap.oppThreat}</span>
                  <span className="sb-unit">T</span>
                </div>
                <div
                  data-showdown-target="forage-opp"
                  className={`sb-counter counter-forage ${isOppForagePulsing ? 'is-pulsing' : ''} ${isOppForageHit ? 'is-slashed' : ''}`}
                >
                  <ForageIcon size={15} />
                  <span className="sb-val">{snap.oppForage}</span>
                  <span className="sb-unit">F</span>
                </div>
              </div>
              <div className="sb-status-tags" data-showdown-target="bounty-opp">
                {snap.oppOverwhelmed && <span className="sb-tag tag-hunted">⚠ OVERWHELMED</span>}
                {snap.oppHuntBio > 0 && <span className="sb-tag tag-bounty">⚔ HUNT +{snap.oppHuntBio} BIO</span>}
              </div>
            </div>
          </div>
        </section>

        {/* BOTTOM ROW: YOUR COMMITTED CREATURES */}
        <section className="showdown-side-row side-me" aria-label="Your Organisms in Niche">
          <div className="showdown-side-badge badge-me">
            <span className="side-badge-eyebrow">YOUR EXPEDITION</span>
            <strong>You</strong>
          </div>
          <div className="showdown-cards-line">
            {myUnits.length === 0 ? (
              <div className="showdown-empty-roster">No organisms sent here</div>
            ) : (
              myUnits.map(u => renderShowdownCard(u, 'me'))
            )}
          </div>
        </section>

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
                  const pillW = Math.max(66, Math.round(b.label.length * 7.8 + 18));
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
            className={`folio-btn btn-sm ${speed === 2 ? 'btn-active-brass' : ''}`}
            onClick={() => {
              sfx.brassClick();
              onToggleSpeed();
            }}
            title="Toggle animation playback speed"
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
    </div>
  );
}

export function DuskTheatre({ report, localPlayer, playerNames, onClose }: DuskTheatreProps) {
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
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [paused, setPaused] = useState(false);
  const [, setVerdictReached] = useState(false);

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
            onToggleSpeed={() => setSpeed(s => (s === 1 ? 2 : 1))}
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

              {!report.census.winner && (
                <div className="dusk-dawn-feeding">
                  <div className="dusk-feeding-head">
                    <span className="folio-eyebrow">DAWN GEN {report.generation + 1} · KEEP HAND &amp; REFILL</span>
                    <span className="dusk-feeding-hint">Plants Regrow · Auto-Relink · Fixed Epoch Evolution</span>
                  </div>
                  {report.dawnEvents.length === 0 ? (
                    <div className="dusk-feeding-clean">
                      ✓ All food chains stayed intact! Hands kept &amp; refilled for Generation {report.generation + 1}.
                    </div>
                  ) : (
                    <div className="dusk-feeding-list">
                      {report.dawnEvents.map((ev, idx) => (
                        <div
                          key={idx}
                          className={`dusk-feeding-pill kind-${ev.kind === 'dormant' ? 'starved' : 'recovered'}`}
                        >
                          {ev.defId && (
                            <img src={`/art/cards/${ev.defId}.webp`} alt={cardDef(ev.defId).name} className="dusk-feeding-thumb" />
                          )}
                          <span>
                            {ev.kind === 'evolved' ? '★ ' : ev.kind === 'dormant' ? '⚠ ' : '✦ '}
                            {ev.text}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <footer className="dusk-theatre-footer">
              <span className="dusk-footer-note">
                {report.census.winner ? 'Match Complete' : `Ready for Generation ${report.generation + 1}`}
              </span>
              <button
                type="button"
                id="btn-dusk-next"
                className="folio-btn folio-btn-primary"
                onClick={() => {
                  sfx.brassClick();
                  onClose();
                }}
              >
                {report.census.winner
                  ? 'View Final Climax →'
                  : `Continue to Gen ${report.generation + 1} →`}
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
