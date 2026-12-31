import React, { useLayoutEffect, useRef, useState } from 'react';
import { BIOLOGISTS, NICHES } from '../engine/cards';
import { cardDef, getLampreyPenalty, isFodderUnit, isNicheLocked, isOrganismDormant } from '../engine/engine';
import type { BiologistId, BoardOrganism, GameState, Keyword, NicheSlotDef } from '../engine/types';

export interface GlossaryEntry {
  key: string;
  label: string;
  tone: 'kw' | 'warn' | 'info' | 'bio';
  text: string;
}

export const KEYWORD_DEFS: Record<Keyword, string> = {
  Swift: 'Enters ready — skips Acclimating so it can Contest Niches (and host Predators) on the same Generation.',
  Ambush: 'Play face-down straight from hand into any open Niche slot; flips at Dusk and docks onto matching sockets.',
  Drift: 'Commit to central Currents during Daylight, then drop into any unlocked Niche at Dusk.',
  'Braced 1': 'Reduces incoming Predator Threat applied to this Prey at Dusk by 1.',
  'Braced 2': 'Reduces incoming Predator Threat applied to this Prey at Dusk by 2.',
  'Braced 3': 'Reduces incoming Predator Threat applied to this Prey at Dusk by 3.',
  Weathered: 'Immune to Weather hazards and Parch. Stays fed even while its linked Arid/Frigid Plant is Stressed.',
  Invasive: 'Deploys onto a rival’s open Food Socket as a Parasite. Cannot Contest; starves into Fodder if its host is Stressed.',
  Abundant: 'Provides 2 Food Sockets — can feed two separate creatures OR satisfy both sockets of a 2-Socket creature alone.',
  'Abundant 2': 'Provides 2 Food Sockets — can feed two separate creatures OR satisfy both sockets of a 2-Socket creature alone.',
  'Abundant 3': 'Provides 2 Food Sockets — can feed two separate creatures OR satisfy both sockets of a 2-Socket creature alone.',
  Pack: 'Bypasses the 1-Predator-per-Niche territorial limit — may join alongside another friendly Predator.',
  Fierce: 'Territorial apex fighter with elevated Threat in Predator Clashes.',
  Symbiosis: 'Scores bonus Biomass at Dusk while feeding ≥2 Healthy Prey.',
  Nomadic: 'May Migrate once per Generation to open Healthy Food Sockets during Daylight.',
  'Gorge 1': 'If you win its Niche and this Prey survives (>0F), harvests +1 bonus Biomass above the Pool cap.',
  'Gorge 2': 'If you win its Niche and this Prey survives (>0F), harvests +2 bonus Biomass above the Pool cap.',
  Scavenge: 'Even if you do not win its Niche, skims +1 Biomass above the Pool cap if this Prey survives (>0F).',
  Displace: 'Optional: when playing this creature, you may Decompose a friendly same-kind creature at Home to free its sockets (still requires any remaining open socket).',
  'Apex Displace': 'Mandatory: MUST Decompose a friendly same-kind creature at Home to enter play, freeing its sockets (still requires any remaining open socket).',
  Lingering: 'A Lingering Weather cannot be made to Linger again and always fades after its Dusk (holding back any Forecast only on the turn Linger was applied).',
};

export function extractGlossaryEntries(
  defId: string,
  boardUnit?: BoardOrganism,
  gameState?: GameState
): GlossaryEntry[] {
  const def = cardDef(defId);
  const out: GlossaryEntry[] = [];
  const seen = new Set<string>();

  const push = (entry: GlossaryEntry) => {
    if (seen.has(entry.key)) return;
    seen.add(entry.key);
    out.push(entry);
  };

  // Fodder & Peat face-down Pitch Flora special cases
  const isFodder = Boolean(boardUnit && isFodderUnit(boardUnit)) || defId === 'fodder_patch';
  if (isFodder) {
    push({
      key: 'rule-fodder',
      label: 'Fodder (0E · 1◇ Socket)',
      tone: 'info',
      text: 'Face-down Flora (from Pitch or a dead Creature): produces 0 Energy, but opens 1 Neutral ◇ Food Socket to satisfy the 2nd slot of any 1+◇ Prey.',
    });
    return out;
  }
  if (boardUnit?.isWasteland || defId === 'barren_soil') {
    push({
      key: 'rule-peat',
      label: 'Peat (+1E · 0 Sockets)',
      tone: 'info',
      text: 'Face-down Pitch Flora: produces +1 Colorless Energy with 0 Aspect fixing and 0 Food Sockets. Pitch any card 1/Gen.',
    });
    if (boardUnit?.exerted) {
      push({
        key: 'status-exerted',
        label: 'Exerted',
        tone: 'info',
        text: 'Already tapped for Energy this Generation — refreshes automatically at next Dawn.',
      });
    }
    return out;
  }

  // 1. Live board-unit statuses first (most urgent to understand)
  if (boardUnit) {
    if (boardUnit.parasiteFor) {
      push({
        key: 'status-parasite',
        label: 'Parasite',
        tone: 'warn',
        text: 'Occupies this Food Socket and cannot Contest. Starves into Fodder if its host is Stressed or Cleansed.',
      });
    } else {
      if (boardUnit.parched && !boardUnit.stressed) {
        push({
          key: 'status-parched',
          label: 'Parched',
          tone: 'warn',
          text: 'Exerting this Plant for Energy this Generation immediately Stresses it!',
        });
      }
      if (boardUnit.stressed && def.kind === 'Predator') {
        push({
          key: 'status-wounded',
          label: 'Wounded Predator (Fatal on 2nd Stress)',
          tone: 'warn',
          text: 'Recovers at Dawn only if ≥1 linked Prey stayed Sheltered at Home. Taking a 2nd Stress kills it → flips into Fodder (0E · 1◇)!',
        });
      } else if (boardUnit.stressed && def.kind === 'Prey') {
        push({
          key: 'status-stressed-prey',
          label: 'Stressed Prey (Fatal on 2nd Stress)',
          tone: 'warn',
          text: 'Cannot Contest or feed Predators this Gen; recovers next Dawn. Taking a 2nd Stress kills it → flips into Fodder (0E · 1◇)!',
        });
      } else if (boardUnit.stressed && def.kind === 'Plant') {
        push({
          key: 'status-stressed-plant',
          label: 'Stressed Plant',
          tone: 'warn',
          text: 'Provides 0 Energy and renders dependent Prey Unfed until it regrows next Dawn (Plants never die from Stress).',
        });
      } else if (gameState && isOrganismDormant(gameState, boardUnit)) {
        push({
          key: 'status-dormant',
          label: 'Unfed (Dormant)',
          tone: 'warn',
          text: 'A supporting Plant or Prey below it is Stressed. Cannot Contest until its host recovers.',
        });
      }
      if (boardUnit.acclimating && !boardUnit.stressed) {
        push({
          key: 'status-acclimating',
          label: 'Acclimating',
          tone: 'info',
          text: 'Just entered play — ready to Contest Niches starting next Dawn.',
        });
      }
      if ((boardUnit.tempBraced ?? 0) > 0 && !boardUnit.stressed) {
        push({
          key: 'kw-tempBraced',
          label: `Braced +${boardUnit.tempBraced} (Temp)`,
          tone: 'kw',
          text: `Reduces incoming Predator Threat applied to this Prey at Dusk by ${boardUnit.tempBraced} this Generation.`,
        });
      }
      if (gameState && def.kind === 'Prey') {
        const lampreyPen = getLampreyPenalty(gameState, boardUnit.owner, boardUnit.uid);
        if (lampreyPen > 0) {
          push({
            key: 'status-lamprey',
            label: `Sea Lamprey (-${lampreyPen}F)`,
            tone: 'warn',
            text: 'Parasite attached: -1 Forage and Siphons 1 Biomass to rival whenever this Prey Contests.',
          });
        }
      }
      if (gameState && def.kind === 'Plant') {
        const hasCuckoo = gameState.players[boardUnit.owner].board.some(
          p => p.defId === 'cuckoo_usurper' && Boolean(p.parasiteFor) && !p.stressed && p.hostUids.includes(boardUnit.uid)
        );
        if (hasCuckoo) {
          push({
            key: 'status-cuckoo',
            label: 'Cuckoo Tax',
            tone: 'warn',
            text: 'Cuckoo Parasite attached: Exerting this Plant grants rival +1 Bonus Dawn Draw (1/Gen).',
          });
        }
      }
    }
  }

  // 2. Intrinsic card keywords
  for (const kw of def.keywords) {
    const label = kw === 'Abundant 2' || kw === 'Abundant 3' ? 'Abundant' : kw;
    const text = KEYWORD_DEFS[kw];
    if (text) {
      push({
        key: `kw-${label}`,
        label,
        tone: 'kw',
        text,
      });
    }
  }

  // 3. Structural card types & rules verbs referenced on the card
  const rt = def.rulesText.toLowerCase();
  if (def.kind === 'Plant' && def.tier === 3) {
    push({
      key: 'rule-megaflora',
      label: 'Megaflora',
      tone: 'info',
      text: 'Apex Tier III Flora: produces +2 Energy when Exerted, opens 2 Food Sockets, and enters Exerted.',
    });
  } else if (def.entersExerted) {
    push({
      key: 'rule-enters-exerted',
      label: 'Enters Exerted',
      tone: 'info',
      text: 'Opens its Food Sockets right away, but cannot produce Energy until it refreshes at next Dawn.',
    });
  }
  if (def.kind === 'Weather') {
    push({
      key: 'rule-weather',
      label: 'Weather',
      tone: 'info',
      text: 'Active table-wide Weather — replaces any prior Weather and lasts until next Dawn.',
    });
  }
  if (def.kind === 'Adaptation') {
    push({
      key: 'rule-adaptation',
      label: 'Adaptation',
      tone: 'info',
      text: 'Permanent passive mounted beside your Biologist for the rest of the match.',
    });
  }
  if (rt.includes('parch')) {
    push({
      key: 'rule-parch',
      label: 'Parch',
      tone: 'info',
      text: 'Stresses an already-Exerted Plant immediately; otherwise Stresses it if Exerted later this Gen.',
    });
  }
  if (rt.includes('outcompete')) {
    push({
      key: 'rule-outcompete',
      label: 'Outcompete',
      tone: 'info',
      text: 'Decompose a friendly Pack I–II Predator to immediately claim its Prey socket (+1T this Dusk).',
    });
  }
  if (rt.includes('siphon')) {
    push({
      key: 'rule-siphon',
      label: 'Siphon',
      tone: 'info',
      text: 'Steals Biomass directly from your rival’s score (a 2-point swing!).',
    });
  }
  if (rt.includes('cleanse')) {
    push({
      key: 'rule-cleanse',
      label: 'Cleanse',
      tone: 'info',
      text: 'Recovers 1 Stressed organism immediately, or detaches 1 Invasive Parasite.',
    });
  }
  if (rt.includes('decompose') && !rt.includes('outcompete')) {
    push({
      key: 'rule-decompose',
      label: 'Decompose',
      tone: 'info',
      text: 'Discards a friendly board organism to free its Food Socket immediately.',
    });
  }
  if (rt.includes('protected')) {
    push({
      key: 'rule-protected',
      label: 'Protected Slot',
      tone: 'info',
      text: 'Normally shields Prey from Predator AoE Hunt Stress — piercing ignores that shield.',
    });
  }

  // 4. Clean vanilla baseline help (so hovering a textless basic Plant / Vanilla creature still informs new players)
  if (out.length === 0) {
    if (def.kind === 'Plant') {
      const mOut = def.manaOutput ?? 1;
      const cap = def.supportCapacity ?? 1;
      push({
        key: 'basic-flora',
        label: `Basic Flora (+${mOut}E · ${cap}S)`,
        tone: 'info',
        text: `1 Flora drop per Generation. Exert for +${mOut} Energy; opens ${cap} matching Food Socket for Prey.`,
      });
    } else if (def.kind === 'Predator') {
      push({
        key: 'basic-predator',
        label: 'Territorial Predator',
        tone: 'info',
        text: '1 Predator per Niche. Wins Predator Clashes to deal Breakthrough AoE Threat to every rival Prey there.',
      });
    } else if (def.kind === 'Prey') {
      push({
        key: 'basic-prey',
        label: 'Foraging Prey',
        tone: 'info',
        text: 'Contests Niches to harvest Biomass Pool points, and opens 1 Food Socket to support a Predator.',
      });
    }
  }

  return out.slice(0, 5);
}

export function extractNicheExplainerEntries(
  nicheId: string,
  slot?: NicheSlotDef,
  gameState?: GameState
): GlossaryEntry[] {
  const niche = NICHES[nicheId];
  if (!niche) return [];
  const out: GlossaryEntry[] = [];

  if (slot) {
    const bonusParts: string[] = [];
    if (slot.bonusForage) bonusParts.push(`+${slot.bonusForage} Forage`);
    if (slot.aspectBonusForage) {
      bonusParts.push(`+${slot.aspectBonusForage.bonus} Forage for ${slot.aspectBonusForage.aspects.join('/')}`);
    }
    if (slot.bonusThreat) bonusParts.push(`+${slot.bonusThreat} Threat`);
    const roleText =
      slot.role === 'Any' ? 'Open to Prey or Predators.' : `Reserved for ${slot.role} only.`;
    const capText = slot.max === 1 ? 'Single-claim Named Slot (1 creature total).' : 'Open floor (unlimited creatures).';
    out.push({
      key: `slot-main-${slot.id}`,
      label: slot.label,
      tone: 'kw',
      text: `${bonusParts.length > 0 ? `${bonusParts.join(' · ')}. ` : ''}${roleText} ${capText}`,
    });

    if (slot.protected) {
      out.push({
        key: 'slot-safe',
        label: 'Safe (Protected)',
        tone: 'info',
        text: 'Shields its occupant from Predator Hunt Stress and Hazard Stress (unless pierced).',
      });
    }
    if (slot.hazardLosersStress) {
      out.push({
        key: 'slot-hazard',
        label: 'Hazard Trail',
        tone: 'warn',
        text: 'At Dusk, every creature on the losing side in this slot becomes Stressed.',
      });
    }
    if (slot.immuneToScare) {
      out.push({
        key: 'slot-bold',
        label: 'Bold (Unflinching)',
        tone: 'info',
        text: 'Occupant ignores all Predator Breakthrough AoE Scare and cannot be Hunted here.',
      });
    }
  }

  if (gameState && isNicheLocked(gameState, nicheId)) {
    out.push({
      key: 'niche-sealed',
      label: 'Sealed Niche',
      tone: 'warn',
      text: 'Glacier Seal active — no more Creatures can Commit or Ambush here this Generation.',
    });
  }

  out.push({
    key: 'niche-scoring',
    label: `Pool: ${niche.biomassPool} Bio (Margin Sweep)`,
    tone: 'info',
    text: 'Winner takes up to their Forage margin (or full Pool if uncontested, capped by Forage). Runner-up grazes leftovers up to their surviving Forage.',
  });

  if (niche.bountyKey === 'bonus_draw_1') {
    out.push({
      key: 'niche-bounty-draw',
      label: 'Win Bonus: +1 Dawn Draw',
      tone: 'bio',
      text: 'Winning this Niche draws 1 extra card above your normal hand refill next Dawn.',
    });
  } else if (niche.bountyKey === 'cleanse_1_bonus_energy_1') {
    out.push({
      key: 'niche-bounty-tide',
      label: 'Win Bonus: Cleanse & +1 Energy',
      tone: 'bio',
      text: 'Winning Cleanses 1 Stressed organism (or Parasite) and banks +1 Colorless Energy for next Dawn.',
    });
  } else if (niche.bountyKey === 'bonus_energy_1') {
    out.push({
      key: 'niche-bounty-dam',
      label: 'Constructed Niche (+1E Dawn)',
      tone: 'bio',
      text: 'Built by Beaver Dam Engineer. Winning banks +1 Colorless Energy for next Dawn; collapses if the Beaver is Stressed.',
    });
  }

  return out.slice(0, 4);
}

export function extractBiologistExplainerEntries(
  biologistId: BiologistId,
  epoch: 1 | 2 | 3,
  hasInitiative: boolean
): GlossaryEntry[] {
  const bio = BIOLOGISTS[biologistId];
  if (!bio) return [];
  const activeAbility = bio.epochAbilities[epoch - 1];
  const out: GlossaryEntry[] = [
    {
      key: `bio-epoch-${epoch}`,
      label: activeAbility.name,
      tone: 'bio',
      text: activeAbility.text,
    },
    {
      key: 'bio-refill',
      label: `Epoch ${epoch === 1 ? 'I' : epoch === 2 ? 'II' : 'III'} · Draw +${epoch === 1 ? 1 : 2}/Gen`,
      tone: 'info',
      text: `Draw 1 card each Dawn. Evolves automatically at Gen 3 (Epoch II) & Gen 6 (Epoch III): swaps your Biologist ability, draws 1 guaranteed Pack card, injects the rest into your Draw Pile, and grants 1 Free Rummage.`,
    },
  ];
  if (hasInitiative) {
    out.push({
      key: 'bio-init',
      label: '★ Initiative',
      tone: 'kw',
      text: 'Acts first this Generation and breaks turn-order ties. First player to Hard Pass claims Initiative for next Generation.',
    });
  }
  return out;
}

interface KeywordGlossaryProps {
  defId: string;
  boardUnit?: BoardOrganism;
  gameState?: GameState;
}

export function KeywordGlossary({ defId, boardUnit, gameState }: KeywordGlossaryProps) {
  const entries = extractGlossaryEntries(defId, boardUnit, gameState);
  if (entries.length === 0) return null;

  return (
    <div className="keyword-glossary-stack" aria-hidden="true">
      {entries.map(item => (
        <div key={item.key} className={`glossary-chip tone-${item.tone}`}>
          <div className="glossary-chip-title">{item.label}</div>
          <div className="glossary-chip-body">{item.text}</div>
        </div>
      ))}
    </div>
  );
}

export interface AnchoredExplainerProps {
  anchorRect: DOMRect | null;
  entries: GlossaryEntry[];
  preferredSide?: 'right' | 'left';
  headerTitle?: string;
  headerSubtitle?: string;
}

/**
 * First-rate side-docked explainer that dynamically anchors right beside ANY hovered object,
 * auto-flipping left/right and vertically clamping inside viewport bounds so it never clips
 * or occludes the hovered object.
 */
export function AnchoredExplainer({
  anchorRect,
  entries,
  preferredSide = 'right',
  headerTitle,
  headerSubtitle,
}: AnchoredExplainerProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{
    left: number;
    top: number;
    side: 'right' | 'left';
    ready: boolean;
  }>({ left: -9999, top: -9999, side: preferredSide, ready: false });

  useLayoutEffect(() => {
    if (!anchorRect || entries.length === 0) {
      setCoords(prev => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    const el = boxRef.current;
    const width = el ? el.offsetWidth : 232;
    const height = el ? el.offsetHeight : 140;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 12;
    const pad = 12;

    const fitsRight = anchorRect.right + gap + width <= vw - pad;
    const fitsLeft = anchorRect.left - gap - width >= pad;

    let side: 'right' | 'left' = preferredSide;
    if (preferredSide === 'right' && !fitsRight && fitsLeft) {
      side = 'left';
    } else if (preferredSide === 'left' && !fitsLeft && fitsRight) {
      side = 'right';
    } else if (!fitsRight && !fitsLeft) {
      // Pick whichever side has more room
      side = vw - anchorRect.right >= anchorRect.left ? 'right' : 'left';
    }

    let left = side === 'right' ? anchorRect.right + gap : anchorRect.left - gap - width;
    left = Math.max(pad, Math.min(vw - width - pad, left));

    // Align vertically to the hovered object's upper-middle, strictly clamped inside viewport
    const idealTop = anchorRect.top + Math.min(0, (anchorRect.height - height) * 0.25);
    const top = Math.max(pad, Math.min(vh - height - pad, idealTop));

    setCoords({ left, top, side, ready: true });
  }, [anchorRect, entries, preferredSide]);

  if (!anchorRect || entries.length === 0) return null;

  return (
    <div
      ref={boxRef}
      className={`anchored-explainer side-${coords.side} ${coords.ready ? 'is-ready' : ''}`}
      style={{
        left: `${coords.left}px`,
        top: `${coords.top}px`,
      }}
      aria-hidden="true"
    >
      {headerTitle && (
        <div className="explainer-header">
          <div className="explainer-header-title">{headerTitle}</div>
          {headerSubtitle && <div className="explainer-header-sub">{headerSubtitle}</div>}
        </div>
      )}
      <div className="keyword-glossary-stack">
        {entries.map(item => (
          <div key={item.key} className={`glossary-chip tone-${item.tone}`}>
            <div className="glossary-chip-title">{item.label}</div>
            <div className="glossary-chip-body">{item.text}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
