import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { cardDef, findBoardUnit, isHostFeedingUnit } from '../engine/engine';
import type { GameState, PlayerId } from '../engine/types';

interface TetherLine {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'plant_prey' | 'prey_pred' | 'invasive' | 'broken';
  highlighted: boolean;
  dimmed: boolean;
}

interface FoodChainTethersProps {
  containerRef: React.RefObject<HTMLElement | null>;
  state: GameState;
  focusedUid?: string | null;
}

export function FoodChainTethers({ containerRef, state, focusedUid }: FoodChainTethersProps) {
  const [lines, setLines] = useState<TetherLine[]>([]);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const recompute = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const cRect = container.getBoundingClientRect();
    if (cRect.width === 0 || cRect.height === 0) return;

    const centers = new Map<string, { cx: number; cy: number; top: number; bottom: number }>();
    const nodes = container.querySelectorAll<HTMLElement>('[data-uid]');
    nodes.forEach(el => {
      const uid = el.dataset.uid;
      if (!uid) return;
      const r = el.getBoundingClientRect();
      centers.set(uid, {
        cx: r.left - cRect.left + r.width / 2,
        cy: r.top - cRect.top + r.height / 2,
        top: r.top - cRect.top,
        bottom: r.bottom - cRect.top,
      });
    });

    // If a card is hovered, find all UIDs connected in its food chain (ancestors + descendants)
    const connected = new Set<string>();
    if (focusedUid) {
      connected.add(focusedUid);
      let changed = true;
      const allUnits = [...state.players.p1.board, ...state.players.p2.board];
      while (changed) {
        changed = false;
        for (const u of allUnits) {
          if (connected.has(u.uid)) {
            for (const h of u.hostUids) {
              if (!connected.has(h)) {
                connected.add(h);
                changed = true;
              }
            }
          } else if (u.hostUids.some(h => connected.has(h))) {
            connected.add(u.uid);
            changed = true;
          }
        }
      }
    }

    const nextLines: TetherLine[] = [];
    for (const pid of ['p1', 'p2'] as PlayerId[]) {
      for (const u of state.players[pid].board) {
        if (u.hostUids.length === 0) continue;
        const childPos = centers.get(u.uid);
        if (!childPos) continue;
        const childDef = cardDef(u.defId);

        for (const hostUid of u.hostUids) {
          const host = findBoardUnit(state, hostUid);
          const hostPos = centers.get(hostUid);
          if (!host || !hostPos) continue;

          const alive = isHostFeedingUnit(state, host, u);
          const isInvasive = host.owner !== u.owner;
          const kind: TetherLine['kind'] = !alive
            ? 'broken'
            : isInvasive
              ? 'invasive'
              : childDef.kind === 'Predator'
                ? 'prey_pred'
                : 'plant_prey';

          // Connect edge-to-edge cleanly depending on whether child is above or below host
          const childAbove = childPos.cy < hostPos.cy;
          const x1 = hostPos.cx;
          const y1 = childAbove ? hostPos.top + 2 : hostPos.bottom - 2;
          const x2 = childPos.cx;
          const y2 = childAbove ? childPos.bottom - 2 : childPos.top + 2;

          const highlighted = Boolean(focusedUid && connected.has(u.uid) && connected.has(hostUid));
          const dimmed = Boolean(focusedUid && !highlighted);

          nextLines.push({
            id: `${u.uid}->${hostUid}`,
            x1,
            y1,
            x2,
            y2,
            kind,
            highlighted,
            dimmed,
          });
        }
      }
    }

    setSize({ w: cRect.width, h: cRect.height });
    setLines(nextLines);
  }, [containerRef, state, focusedUid]);

  useLayoutEffect(() => {
    recompute();
    const raf = window.requestAnimationFrame(recompute);
    return () => window.cancelAnimationFrame(raf);
  }, [recompute]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver(() => recompute());
    ro.observe(container);
    window.addEventListener('resize', recompute);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', recompute);
    };
  }, [containerRef, recompute]);

  if (lines.length === 0 || size.w === 0) return null;

  return (
    <svg
      className="food-chain-tethers-svg"
      width={size.w}
      height={size.h}
      viewBox={`0 0 ${size.w} ${size.h}`}
      aria-hidden="true"
    >
      {lines.map(l => {
        const dy = Math.abs(l.y2 - l.y1);
        const curve = Math.max(14, Math.min(48, dy * 0.45));
        const dir = l.y2 < l.y1 ? -1 : 1;
        const d = `M ${l.x1} ${l.y1} C ${l.x1} ${l.y1 + dir * curve}, ${l.x2} ${l.y2 - dir * curve}, ${l.x2} ${l.y2}`;
        const midX = (l.x1 + l.x2) / 2;
        const midY = (l.y1 + l.y2) / 2;
        const cls = [
          'tether-path',
          `tether-${l.kind}`,
          l.highlighted ? 'is-highlighted' : '',
          l.dimmed ? 'is-dimmed' : '',
        ]
          .filter(Boolean)
          .join(' ');

        return (
          <g key={l.id} className={cls}>
            <path d={d} className="tether-glow" />
            <path d={d} className="tether-core" />
            <circle cx={l.x1} cy={l.y1} r={3} className="tether-dot" />
            <circle cx={l.x2} cy={l.y2} r={3} className="tether-dot" />
            {l.kind === 'broken' && (
              <g transform={`translate(${midX}, ${midY})`}>
                <circle r={7} fill="#7f1d1d" stroke="#fca5a5" strokeWidth={1.3} />
                <path d="M-3,-3 L3,3 M3,-3 L-3,3" stroke="#fff" strokeWidth={1.5} strokeLinecap="round" />
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
