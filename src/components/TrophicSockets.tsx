import React, { useId } from 'react';
import { ASPECT_META } from './Icons';
import type { Aspect, CardDefinition } from '../engine/types';

export type SocketTierShape = 'plant' | 'prey';
export type ProviderSlotState = 'open' | 'linked' | 'locked' | 'dead';

export interface ConsumerPlugSpec {
  shape: SocketTierShape;
  aspects?: Aspect[]; // undefined => neutral ◇ slot
  invasive?: boolean;
  label: string;
}

export interface ProviderSocketSpec {
  shape: SocketTierShape;
  aspects?: Aspect[]; // undefined => neutral ◇ Fodder
  state: ProviderSlotState;
  label: string;
}

/**
 * Derive the ordered list of Consumer Plugs (male protruding tabs) required by a card.
 * - Prey feeding on Plants -> rounded 'plant' dome plugs
 * - Predators feeding on Prey -> sharp 'prey' V-wedge plugs
 * - Invasive Parasites -> crimson plug matching target host tier
 */
export function getConsumerPlugs(def: CardDefinition, isPitchToken = false): ConsumerPlugSpec[] {
  if (isPitchToken) return [];
  const req = def.foodReq;
  if (!req || req.kind === 'none') return [];

  if (req.kind === 'invasive_opponent_plant') {
    return [
      {
        shape: 'plant',
        invasive: true,
        label: 'Invasive Parasite: docks into an opponent Plant socket',
      },
    ];
  }

  if (req.kind === 'invasive_opponent_prey') {
    return [
      {
        shape: 'prey',
        invasive: true,
        label: 'Invasive Parasite: docks into an opponent Prey socket',
      },
    ];
  }

  const shape: SocketTierShape = req.kind === 'plant' ? 'plant' : 'prey';
  const tierName = shape === 'plant' ? 'Plant' : 'Prey';
  const total = Math.max(1, req.count ?? 1);
  const plugs: ConsumerPlugSpec[] = [];

  if (req.eachAspect && req.eachAspect.length > 0) {
    for (let i = 0; i < total; i++) {
      const a = req.eachAspect[i];
      if (a) {
        plugs.push({
          shape,
          aspects: [a],
          label: `Requires ${ASPECT_META[a].name} (${a}) ${tierName} socket`,
        });
      } else {
        plugs.push({
          shape,
          label: `Requires any ${tierName} socket (◇)`,
        });
      }
    }
    return plugs;
  }

  const choices = req.aspectChoices && req.aspectChoices.length > 0 ? req.aspectChoices : undefined;
  const aspectCount = choices ? Math.min(total, req.aspectCount ?? total) : 0;

  for (let i = 0; i < total; i++) {
    if (i < aspectCount && choices) {
      const aspectText = choices.map(a => ASPECT_META[a].name).join(' or ');
      plugs.push({
        shape,
        aspects: choices,
        label: `Requires ${aspectText} ${tierName} socket`,
      });
    } else {
      plugs.push({
        shape,
        label: `Requires any ${tierName} socket (◇ Neutral — accepts any aspect${shape === 'plant' ? ' or Fodder' : ''})`,
      });
    }
  }

  return plugs;
}

/**
 * Derive the ordered list of Provider Sockets (female open cavities) offered by a card.
 * - Plants & Fodder -> rounded 'plant' U-cup sockets (0 for Peat)
 * - Prey (non-parasite) -> sharp 'prey' V-notch sockets
 */
export function getProviderSockets(opts: {
  def: CardDefinition;
  isPeat?: boolean;
  isFodder?: boolean;
  isParasite?: boolean;
  socketTotal: number;
  socketUsed: number;
  stressed?: boolean;
  dormant?: boolean;
  acclimating?: boolean;
}): ProviderSocketSpec[] {
  const { def, isPeat, isFodder, isParasite, socketTotal, socketUsed, stressed, dormant, acclimating } = opts;
  if (isPeat || isParasite || socketTotal <= 0) return [];

  const isPlant = def.kind === 'Plant' || isFodder;
  const isPrey = !isPlant && def.kind === 'Prey';
  if (!isPlant && !isPrey) return [];

  const shape: SocketTierShape = isPlant ? 'plant' : 'prey';
  const aspects = isFodder ? undefined : def.aspects.length > 0 ? def.aspects : undefined;
  const aspectDesc = isFodder
    ? 'Neutral ◇ (fills 2nd slot)'
    : aspects
      ? aspects.map(a => ASPECT_META[a].name).join('/')
      : 'Neutral';

  return Array.from({ length: socketTotal }).map((_, i) => {
    let state: ProviderSlotState = 'open';
    if (stressed || dormant) state = 'dead';
    else if (i < socketUsed) state = 'linked';
    else if (acclimating && isPrey) state = 'locked';

    const stateLabel =
      state === 'linked'
        ? 'Occupied'
        : state === 'locked'
          ? 'Locked while Acclimating (opens next Dawn)'
          : state === 'dead'
            ? 'Inactive'
            : 'Open';

    return {
      shape,
      aspects,
      state,
      label: `Offers ${aspectDesc} ${isPlant ? 'Plant' : 'Predator'} Socket (${stateLabel})`,
    };
  });
}

function resolvePalette(aspects?: Aspect[], invasive?: boolean) {
  if (invasive) {
    return {
      fillA: '#b91c1c',
      fillB: '#6b0f12',
      rim: '#fca5a5',
      glow: 'rgba(248, 113, 113, 0.72)',
      glyph: '#fff1f2',
      dual: false,
    };
  }
  if (!aspects || aspects.length === 0) {
    // Neutral ◇ stone/pewter socket
    return {
      fillA: '#6b675c',
      fillB: '#3c3932',
      rim: '#ded6c2',
      glow: 'rgba(226, 218, 198, 0.55)',
      glyph: '#f5f0e1',
      dual: false,
    };
  }
  if (aspects.length === 1) {
    const m = ASPECT_META[aspects[0]];
    return {
      fillA: m.color,
      fillB: m.bg,
      rim: m.rim,
      glow: m.rim,
      glyph: m.text,
      dual: false,
    };
  }
  const m1 = ASPECT_META[aspects[0]];
  const m2 = ASPECT_META[aspects[1]];
  return {
    fillA: m1.color,
    fillB: m2.color,
    rim: '#f1d691',
    glow: '#f1d691',
    glyph: '#fffdf5',
    dual: true,
  };
}

/** Tiny crisp vector emblem centered inside a male consumer plug */
function MiniPlugGlyph({ aspects, invasive, shape }: { aspects?: Aspect[]; invasive?: boolean; shape: SocketTierShape }) {
  const cy = shape === 'plant' ? 4.6 : 4.2;
  if (invasive) {
    // Crimson twin fang chevron
    return (
      <path
        d={`M 10.6 ${cy - 1.8} L 12.2 ${cy + 2} L 14 ${cy - 0.5} L 15.8 ${cy + 2} L 17.4 ${cy - 1.8}`}
        fill="none"
        stroke="#fff1f2"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }
  if (!aspects || aspects.length === 0) {
    // Neutral ◇ hollow diamond
    return (
      <polygon
        points={`14,${cy - 2.6} 16.6,${cy} 14,${cy + 2.6} 11.4,${cy}`}
        fill="none"
        stroke="#f5f0e1"
        strokeWidth="1.25"
      />
    );
  }
  if (aspects.length >= 2) {
    // Dual aspect crisp slash separator dot pair
    return (
      <g fill="#fffdf5" fillOpacity="0.92">
        <circle cx="11.8" cy={cy} r="1.25" />
        <circle cx="16.2" cy={cy} r="1.25" />
      </g>
    );
  }
  switch (aspects[0]) {
    case 'V': // Leaf vein
      return (
        <path
          d={`M 14 ${cy - 2.6} C 11.8 ${cy - 1.2} 11.8 ${cy + 1.6} 14 ${cy + 2.6} C 16.2 ${cy + 1.6} 16.2 ${cy - 1.2} 14 ${cy - 2.6} Z`}
          fill="none"
          stroke="#f4fff6"
          strokeWidth="1.2"
        />
      );
    case 'A': // Sun dot + ring
      return (
        <g stroke="#fff9ed" strokeWidth="1.15" fill="none">
          <circle cx="14" cy={cy} r="1.9" fill="#fff9ed" fillOpacity="0.35" />
        </g>
      );
    case 'Q': // Water drop
      return (
        <path
          d={`M 14 ${cy - 2.6} C 12.2 ${cy - 0.2} 11.8 ${cy + 0.8} 11.8 ${cy + 1.4} A 2.2 2.2 0 1 0 16.2 ${cy + 1.4} C 16.2 ${cy + 0.8} 15.8 ${cy - 0.2} 14 ${cy - 2.6} Z`}
          fill="#f0fcff"
          fillOpacity="0.32"
          stroke="#f0fcff"
          strokeWidth="1.1"
        />
      );
    case 'F': // Frost star
      return (
        <path
          d={`M 14 ${cy - 2.5} V ${cy + 2.5} M 11.8 ${cy - 1.2} L 16.2 ${cy + 1.2} M 16.2 ${cy - 1.2} L 11.8 ${cy + 1.2}`}
          stroke="#f5faff"
          strokeWidth="1.15"
          strokeLinecap="round"
        />
      );
    case 'U': // Crescent moon
      return (
        <path
          d={`M 15.1 ${cy - 2.3} A 2.4 2.4 0 1 0 15.1 ${cy + 2.3} A 1.8 1.8 0 1 1 15.1 ${cy - 2.3} Z`}
          fill="#f5f4ff"
        />
      );
  }
}

interface ProviderSocketSvgProps {
  spec: ProviderSocketSpec;
  size: 'full' | 'tile';
  edge: 'top' | 'bottom';
  preview?: boolean;
}

/**
 * Female Provider Socket — recessed INTO the card edge so the matching male consumer tab
 * visually slots directly into the open cavity!
 * - 'plant' shape: rounded concave U-cup cradle
 * - 'prey' shape: sharp angular 90° V-notch cradle
 * When edge="bottom" (opponent board side), flipped 180° to open downward!
 */
function ProviderSocketSvg({ spec, size, edge, preview }: ProviderSocketSvgProps) {
  const reactId = useId();
  const w = size === 'full' ? 28 : 22;
  const h = size === 'full' ? 13 : 10;
  const pal = resolvePalette(spec.aspects, false);
  const gradId = `prov-${reactId}`;
  const isPlant = spec.shape === 'plant';
  const isNeutral = !spec.aspects || spec.aspects.length === 0;

  // Outer brass cradle flange & inner open cavity paths (opening along y = 0, biting downward into the card!)
  // Mathematically matched to ConsumerPlugSvg's outer silhouette!
  const outerHousingPath = isPlant
    ? 'M 0.5,0 L 27.5,0 L 25.5,2.2 C 25.5,8.9 20.3,12.5 14,12.5 C 7.7,12.5 2.5,8.9 2.5,2.2 Z'
    : 'M 0.5,0 L 27.5,0 L 25.4,1.6 L 14,12.6 L 2.6,1.6 Z';

  // Exact matching female cavity (y=0 open mouth -> depth 9.8px)
  const cavityPath = isPlant
    ? 'M 5.4,0 A 8.6,8.6 0 0 0 22.6,0 Z'
    : 'M 4.6,0 L 14,9.6 L 23.4,0 Z';

  // Smaller docked-jewel fill when occupied (linked) on the board
  const dockedCorePath = isPlant
    ? 'M 7.2,0 A 6.8,6.8 0 0 0 20.8,0 Z'
    : 'M 7.0,0 L 14,7.1 L 21.0,0 Z';

  const rimColor =
    spec.state === 'dead'
      ? '#6b665c'
      : preview
        ? '#6ee7b7'
        : spec.state === 'locked'
          ? '#a89368'
          : pal.rim;

  return (
    <span
      className={[
        'tsock-unit',
        'tsock-provider',
        `tsock-shape-${spec.shape}`,
        `tsock-state-${spec.state}`,
        `tsock-edge-${edge}`,
        preview ? 'is-preview' : '',
        isNeutral ? 'is-neutral' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      title={spec.label}
    >
      <svg
        viewBox="0 0 28 13"
        width={w}
        height={h}
        aria-hidden="true"
        className="tsock-svg"
        style={edge === 'bottom' ? { transform: 'scaleY(-1)' } : undefined}
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2={pal.dual ? '100%' : '0%'} y2={pal.dual ? '0%' : '100%'}>
            <stop offset={pal.dual ? '49%' : '0%'} stopColor={pal.fillA} />
            <stop offset={pal.dual ? '51%' : '100%'} stopColor={pal.fillB} />
          </linearGradient>
        </defs>

        {/* Beveled brass housing collar seated into the card border */}
        <path
          d={outerHousingPath}
          fill={spec.state === 'dead' ? '#2c2720' : '#3a2b17'}
          stroke={rimColor}
          strokeWidth="1.15"
          strokeLinejoin={isPlant ? 'round' : 'miter'}
        />

        {/* Deep recessed female cavity (shows hollow socket waiting for plug) */}
        <path
          d={cavityPath}
          fill={
            spec.state === 'dead'
              ? '#181512'
              : spec.state === 'locked'
                ? '#221c14'
                : '#0b0907'
          }
          stroke={rimColor}
          strokeWidth="1.25"
          strokeLinejoin={isPlant ? 'round' : 'miter'}
        />

        {/* When linked on board, show the docked plug seated cleanly inside the socket! */}
        {spec.state === 'linked' && (
          <path
            d={dockedCorePath}
            fill={`url(#${gradId})`}
            stroke="#fff7d6"
            strokeWidth="0.9"
          />
        )}

        {/* When open on Fodder (neutral ◇), etch a subtle tiny diamond inside the open cup */}
        {spec.state === 'open' && isNeutral && (
          <polygon
            points="14,2.2 16.1,4.4 14,6.6 11.9,4.4"
            fill="none"
            stroke="#ded6c2"
            strokeOpacity="0.85"
            strokeWidth="1"
          />
        )}

        {/* When locked (Acclimating Prey), show a clean diagonal frost/clock bar inside the V-notch */}
        {spec.state === 'locked' && (
          <path
            d="M 10.6 2.5 L 17.4 2.5 M 11.8 5.2 L 16.2 5.2"
            stroke="#d4b882"
            strokeOpacity="0.8"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
        )}

        {/* When previewing a playable consumer from hand, glow the hollow cavity */}
        {preview && spec.state === 'open' && (
          <path
            d={dockedCorePath}
            fill="#34d399"
            fillOpacity="0.42"
            stroke="#a7f3d0"
            strokeWidth="1"
          />
        )}
      </svg>
    </span>
  );
}

interface ConsumerPlugSvgProps {
  spec: ConsumerPlugSpec;
  size: 'full' | 'tile';
  edge: 'bottom' | 'top';
}

/**
 * Male Consumer Plug — protrudes OUTWARD from the card edge in the exact inverse shape
 * of the matching Provider Socket so it visually slots straight into the open cavity!
 * - 'plant' shape: rounded protruding dome bulb (slots into Plant U-cup)
 * - 'prey' shape: sharp protruding triangular V-wedge (slots into Prey V-notch)
 * When edge="top" (opponent board side), flipped 180° to point upward into Rival Hosts!
 */
function ConsumerPlugSvg({ spec, size, edge }: ConsumerPlugSvgProps) {
  const reactId = useId();
  const w = size === 'full' ? 28 : 22;
  const h = size === 'full' ? 12 : 9.5;
  const pal = resolvePalette(spec.aspects, spec.invasive);
  const gradId = `cons-${reactId}`;
  const isPlant = spec.shape === 'plant';

  // Exact inverse of ProviderSocketSvg's cavityPath (extending cleanly outward from y=0 -> depth 10.2px)
  const plugPath = isPlant
    ? 'M 4.4,0 L 23.6,0 A 9.6,9.6 0 0 1 4.4,0 Z'
    : 'M 3.8,0 L 24.2,0 L 14,10.6 Z';

  // Subtle brass shoulder flange gripping the card border
  const shoulderPath = isPlant ? 'M 2,0 L 26,0' : 'M 1.8,0 L 26.2,0';

  return (
    <span
      className={[
        'tsock-unit',
        'tsock-consumer',
        `tsock-shape-${spec.shape}`,
        `tsock-edge-${edge}`,
        spec.invasive ? 'is-invasive' : '',
        !spec.aspects && !spec.invasive ? 'is-neutral' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      title={spec.label}
    >
      <svg
        viewBox="0 0 28 12"
        width={w}
        height={h}
        aria-hidden="true"
        className="tsock-svg"
        style={edge === 'top' ? { transform: 'scaleY(-1)' } : undefined}
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2={pal.dual ? '100%' : '0%'} y2={pal.dual ? '0%' : '100%'}>
            <stop offset={pal.dual ? '49%' : '0%'} stopColor={pal.fillA} />
            <stop offset={pal.dual ? '51%' : '100%'} stopColor={pal.fillB} />
          </linearGradient>
        </defs>

        {/* Male protruding tenon shape */}
        <path
          d={plugPath}
          fill={`url(#${gradId})`}
          stroke={pal.rim}
          strokeWidth="1.35"
          strokeLinejoin={isPlant ? 'round' : 'miter'}
        />

        {/* Crisp edge seam highlight where the tab joins the card frame */}
        <path d={shoulderPath} stroke="#2a1e10" strokeWidth="1.1" strokeLinecap="round" />

        {/* Mini Aspect / ◇ / Invasive emblem embossed inside the protruding tab */}
        {size === 'full' && (
          <g style={edge === 'top' ? { transform: 'scaleY(-1)', transformOrigin: '14px 4.6px' } : undefined}>
            <MiniPlugGlyph aspects={spec.aspects} invasive={spec.invasive} shape={spec.shape} />
          </g>
        )}
        {size === 'tile' && !spec.aspects && !spec.invasive && (
          <polygon
            points={isPlant ? '14,2.4 16,4.4 14,6.4 12,4.4' : '14,2 15.9,4 14,6 12.1,4'}
            fill="none"
            stroke="#f5f0e1"
            strokeWidth="1.1"
          />
        )}
      </svg>
    </span>
  );
}

interface TrophicEdgeSocketsProps {
  def: CardDefinition;
  size: 'full' | 'tile';
  /** 'player' (default & full cards): Provider on TOP, Consumer on BOTTOM. 'opponent': flipped so they point into Rival chain! */
  boardSide?: 'player' | 'opponent';
  isPeat?: boolean;
  isFodder?: boolean;
  isParasite?: boolean;
  socketTotal: number;
  socketUsed: number;
  stressed?: boolean;
  dormant?: boolean;
  acclimating?: boolean;
  highlightProvider?: boolean;
}

/**
 * Renders the top and bottom interlocking food-chain socket strips on a card or board tile:
 * - Rounded U-Cup (Plant provider) <-> Rounded Dome Tab (Prey consumer)
 * - Sharp V-Notch (Prey provider) <-> Sharp V-Wedge Tooth (Predator consumer)
 */
export function TrophicEdgeSockets({
  def,
  size,
  boardSide = 'player',
  isPeat = false,
  isFodder = false,
  isParasite = false,
  socketTotal,
  socketUsed,
  stressed = false,
  dormant = false,
  acclimating = false,
  highlightProvider = false,
}: TrophicEdgeSocketsProps) {
  const providers = getProviderSockets({
    def,
    isPeat,
    isFodder,
    isParasite,
    socketTotal,
    socketUsed,
    stressed,
    dormant,
    acclimating,
  });
  const consumers = getConsumerPlugs(def, isPeat || isFodder);

  if (providers.length === 0 && consumers.length === 0) return null;

  const providerEdge: 'top' | 'bottom' = boardSide === 'opponent' ? 'bottom' : 'top';
  const consumerEdge: 'bottom' | 'top' = boardSide === 'opponent' ? 'top' : 'bottom';

  return (
    <>
      {providers.length > 0 && (
        <div
          className={`tsock-rail tsock-rail-provider tsock-rail-${providerEdge} tsock-size-${size}`}
          aria-label={`${providers.length} ${providers[0].shape === 'plant' ? 'Plant' : 'Predator'} socket${providers.length > 1 ? 's' : ''} offered`}
        >
          {providers.map((spec, idx) => (
            <ProviderSocketSvg
              key={`p-${idx}`}
              spec={spec}
              size={size}
              edge={providerEdge}
              preview={highlightProvider}
            />
          ))}
        </div>
      )}

      {consumers.length > 0 && (
        <div
          className={`tsock-rail tsock-rail-consumer tsock-rail-${consumerEdge} tsock-size-${size}`}
          aria-label={`Requires ${consumers.length} ${consumers[0].shape === 'plant' ? 'Plant' : 'Prey'} socket${consumers.length > 1 ? 's' : ''}`}
        >
          {consumers.map((spec, idx) => (
            <ConsumerPlugSvg
              key={`c-${idx}`}
              spec={spec}
              size={size}
              edge={consumerEdge}
            />
          ))}
        </div>
      )}
    </>
  );
}
