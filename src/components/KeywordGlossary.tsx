import React from 'react';
import { cardDef, isOrganismDormant } from '../engine/engine';
import type { BoardOrganism, GameState, Keyword } from '../engine/types';

export interface GlossaryEntry {
  key: string;
  label: string;
  tone: 'kw' | 'warn' | 'info';
  text: string;
}

const KEYWORD_DEFS: Record<Keyword, string> = {
  Swift: 'Enters ready — skips Acclimating so it can Contest or activate this Generation.',
  Ambush: 'May be played face-down straight from hand into a Niche slot; flips at Dusk.',
  Drift: 'May commit to Currents during Daylight, then drop into any open Niche at Dusk.',
  Hardy: 'Shrugs off the first Stress it would take each Generation.',
  'Drought-Hardy': 'Immune to Scorching Drought and Sandstorm.',
  Invasive: 'Latches onto a rival’s open Food Socket as a Parasite until its host is Stressed or Cleansed.',
  Abundant: 'Provides 2 Food Sockets to support up to 2 dependent creatures.',
  'Abundant 2': 'Provides 2 Food Sockets to support up to 2 dependent creatures.',
  'Abundant 3': 'Provides 2 Food Sockets to support up to 2 dependent creatures.',
  Pack: 'Bypasses the 1-Predator territorial cap — may join a Niche alongside another friendly Predator.',
  Fierce: 'Territorial apex fighter with elevated Threat in Predator Clashes.',
  Symbiosis: 'Scores bonus Biomass at Dusk while feeding ≥2 Healthy Prey.',
  Nomadic: 'May Migrate once per Generation to another open Healthy Food Socket.',
  'Gorge 1': 'If you win its Niche and this Prey survives (>0F), scores +1 bonus Biomass above the Pool cap.',
  'Gorge 2': 'If you win its Niche and this Prey survives (>0F), scores +2 bonus Biomass above the Pool cap.',
  Scavenge: 'If you don’t win its Niche and this Prey survives (>0F), skims +1 Biomass above the Pool cap.',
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

  // Live board-unit statuses first (most urgent to understand)
  if (boardUnit) {
    if (boardUnit.parasiteFor) {
      push({
        key: 'status-parasite',
        label: 'Parasite',
        tone: 'warn',
        text: 'Occupies your Food Socket and cannot Contest. Detaches if its host is Stressed or Cleansed.',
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
          label: 'Wounded Predator',
          tone: 'warn',
          text: 'Recovers at Dawn only if ≥1 linked Prey stayed Sheltered at Home (or via Cleanse).',
        });
      } else if (boardUnit.stressed && def.kind === 'Prey') {
        push({
          key: 'status-stressed-prey',
          label: 'Stressed Prey',
          tone: 'warn',
          text: 'Cannot Contest or feed Predators this Generation; recovers automatically next Dawn.',
        });
      } else if (boardUnit.stressed && def.kind === 'Plant') {
        push({
          key: 'status-stressed-plant',
          label: 'Stressed Plant',
          tone: 'warn',
          text: 'Provides 0 Energy and disables dependent Prey until it regrows next Dawn.',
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
      if (boardUnit.tempHardy && !boardUnit.stressed) {
        push({
          key: 'kw-Hardy',
          label: 'Hardy (Temp)',
          tone: 'kw',
          text: KEYWORD_DEFS.Hardy,
        });
      }
    }
  }

  // Intrinsic card keywords
  for (const kw of def.keywords) {
    const label = kw === 'Abundant 2' || kw === 'Abundant 3' ? 'Abundant' : kw;
    push({
      key: `kw-${label}`,
      label,
      tone: 'kw',
      text: KEYWORD_DEFS[kw],
    });
  }

  // Mentioned rules mechanics in rulesText that aren't in keywords[]
  const rt = def.rulesText.toLowerCase();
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
      text: 'Decompose an earlier Predator to take over its Prey socket immediately.',
    });
  }

  return out.slice(0, 4);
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
