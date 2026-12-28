import React from 'react';
import { ASPECT_META, CARDS } from '../engine/cards';
import type { Aspect } from '../engine/types';

export type FlightKind =
  | 'card_deal'
  | 'discard_to_deck'
  | 'hand_to_board'
  | 'force_cast'
  | 'creature_to_niche'
  | 'energy_orb';

export interface TabletopFlight {
  id: string;
  kind: FlightKind;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  /** Optional curved arc peak offset (negative = lifts upward) */
  arcLift?: number;
  durationMs: number;
  delayMs?: number;
  defId?: string;
  faceDown?: boolean;
  flipMidair?: boolean;
  aspect?: Aspect | 'C';
  label?: string;
  isRival?: boolean;
}

interface TabletopFlightLayerProps {
  flights: TabletopFlight[];
}

export function TabletopFlightLayer({ flights }: TabletopFlightLayerProps) {
  if (flights.length === 0) return null;

  return (
    <div className="tabletop-flight-layer" aria-hidden="true">
      {flights.map(f => {
        const lift = f.arcLift ?? (f.kind === 'energy_orb' ? -44 : f.kind === 'card_deal' ? -68 : -54);
        const midX = (f.fromX + f.toX) / 2;
        const midY = Math.min(f.fromY, f.toY) + lift;
        const style = {
          '--fx0': `${f.fromX}px`,
          '--fy0': `${f.fromY}px`,
          '--fx1': `${f.toX}px`,
          '--fy1': `${f.toY}px`,
          '--fmx': `${midX}px`,
          '--fmy': `${midY}px`,
          '--fdur': `${f.durationMs}ms`,
          '--fdelay': `${f.delayMs ?? 0}ms`,
        } as React.CSSProperties;

        if (f.kind === 'energy_orb') {
          const color =
            f.aspect && f.aspect !== 'C' ? ASPECT_META[f.aspect].color : '#f3d47a';
          return (
            <div
              key={f.id}
              className="flight-node flight-energy-orb"
              style={{ ...style, '--orb-color': color } as React.CSSProperties}
            >
              <span className="flight-orb-core">◆</span>
              {f.label && <span className="flight-orb-lbl">{f.label}</span>}
            </div>
          );
        }

        if (f.kind === 'creature_to_niche') {
          const def = f.defId ? CARDS[f.defId] : null;
          const imgSrc = f.faceDown
            ? '/art/ui/lurk_card_back.webp'
            : f.defId
              ? `/art/cards/${f.defId}.webp`
              : '/art/ui/lurk_card_back.webp';
          return (
            <div
              key={f.id}
              className={`flight-node flight-niche-token ${f.flipMidair ? 'is-flip-midair' : ''} ${f.isRival ? 'is-rival' : 'is-mine'}`}
              style={style}
            >
              <img src={imgSrc} alt="" className="flight-token-img" />
              {f.label && <span className="flight-token-lbl">{f.label}</span>}
              {!f.label && def && !f.faceDown && (
                <span className="flight-token-lbl">{def.name}</span>
              )}
            </div>
          );
        }

        const artSrc =
          f.faceDown || !f.defId
            ? '/art/ui/lurk_card_back.webp'
            : `/art/cards/${f.defId}.webp`;
        const cardName = f.defId && !f.faceDown ? CARDS[f.defId]?.name : undefined;

        return (
          <div
            key={f.id}
            className={`flight-node flight-card kind-${f.kind} ${f.flipMidair ? 'is-flip-midair' : ''} ${f.isRival ? 'is-rival' : ''}`}
            style={style}
          >
            <div className="flight-card-inner">
              <img src={artSrc} alt="" className="flight-card-img" />
              {f.faceDown && <div className="flight-card-back-sheen" />}
              {cardName && (
                <div className="flight-card-caption">
                  <span>{cardName}</span>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
