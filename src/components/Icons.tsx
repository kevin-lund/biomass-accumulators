import React from 'react';
import type { Aspect, CardDefinition } from '../engine/types';

export const ASPECT_META: Record<
  Aspect,
  { name: string; color: string; bg: string; rim: string; text: string }
> = {
  V: { name: 'Verdant', color: '#1b6b3a', bg: '#164d2c', rim: '#76c48a', text: '#f4fff6' },
  A: { name: 'Arid', color: '#c45b12', bg: '#8a3908', rim: '#f0b35a', text: '#fff9ed' },
  Q: { name: 'Aquatic', color: '#0d7490', bg: '#094c63', rim: '#67d4ec', text: '#f0fcff' },
  F: { name: 'Frigid', color: '#47688a', bg: '#2c4663', rim: '#a8cbe8', text: '#f5faff' },
  U: { name: 'Umbral', color: '#433899', bg: '#261e61', rim: '#a59ef5', text: '#f5f4ff' },
};

function AspectGlyphPath({ aspect }: { aspect: Aspect }) {
  switch (aspect) {
    case 'V':
      return (
        <path
          d="M12 3.2C7.8 5.8 5.4 9.5 5.6 13.8c.2 3.2 2.7 5.7 6.4 6.2 3.7-.5 6.2-3 6.4-6.2.2-4.3-2.2-8-6.4-10.6zm0 4.2v10.4m0-5.8 3-2.4m-3 4.2-3-2.2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'A':
      return (
        <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="12" cy="12" r="4" fill="currentColor" fillOpacity="0.25" />
          <path d="M12 3.5v2.3M12 18.2v2.3M3.5 12h2.3M18.2 12h2.3M6 6l1.7 1.7M16.3 16.3 18 18M18 6l-1.7 1.7M7.7 16.3 6 18" />
        </g>
      );
    case 'Q':
      return (
        <path
          d="M12 3.4C9.1 7.4 6.4 10.6 6.4 14a5.6 5.6 0 1 0 11.2 0c0-3.4-2.7-6.6-5.6-10.6zm-2.3 11.2c.4 1.3 1.4 2.1 2.7 2.2"
          fill="currentColor"
          fillOpacity="0.24"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'F':
      return (
        <path
          d="M12 3.5v17M4.6 7.8l14.8 8.4M19.4 7.8 4.6 16.2M9.8 5.2 12 7.2l2.2-2M9.8 18.8 12 16.8l2.2 2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'U':
      return (
        <path
          d="M15.8 4.6a7.6 7.6 0 1 0 3.7 13.7A6.1 6.1 0 0 1 15.8 4.6z"
          fill="currentColor"
          fillOpacity="0.3"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
  }
}

export function AspectCoin({
  aspect,
  size = 20,
  title,
}: {
  aspect: Aspect;
  size?: number;
  title?: string;
}) {
  const m = ASPECT_META[aspect];
  return (
    <span
      className={`aspect-coin aspect-coin-${aspect}`}
      title={title ?? `${m.name} (${aspect})`}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 24 24" width={size - 4} height={size - 4} aria-hidden="true">
        <AspectGlyphPath aspect={aspect} />
      </svg>
    </span>
  );
}

export function DualChoiceCoin({
  aspects,
  size = 20,
  title,
}: {
  aspects: Aspect[];
  size?: number;
  title?: string;
}) {
  if (aspects.length === 1) {
    return <AspectCoin aspect={aspects[0]} size={size} title={title} />;
  }
  const a1 = ASPECT_META[aspects[0]];
  const a2 = ASPECT_META[aspects[1] ?? aspects[0]];
  return (
    <span
      className="aspect-coin aspect-coin-dual"
      title={title ?? `${a1.name} or ${a2.name}`}
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, ${a1.bg} 50%, ${a2.bg} 50%)`,
      }}
    >
      <span className="dual-coin-letters">
        {aspects[0]}/{aspects[1]}
      </span>
    </span>
  );
}

export function AspectCoinGroup({
  aspects,
  size = 19,
}: {
  aspects: Aspect[];
  size?: number;
}) {
  if (aspects.length === 0) return null;
  return (
    <span className="aspect-coin-group">
      {aspects.map((a, idx) => (
        <AspectCoin key={`${a}-${idx}`} aspect={a} size={size} />
      ))}
    </span>
  );
}

type CoinTier = 'Plant' | 'Prey' | 'Predator' | 'Any' | 'Invasive';

function TierSilhouetteSvg({ tier }: { tier: CoinTier }) {
  switch (tier) {
    case 'Plant':
      // Botanical sprout silhouette
      return (
        <path
          d="M12 19V9.5M12 12.2c-3.3 0-5.4-2.1-5.6-5.4 3.2.2 5.4 2.1 5.6 5.4zm0-2.1c3.2 0 5.3-2 5.6-5.2-3.2.1-5.4 2-5.6 5.2z"
          fill="currentColor"
          fillOpacity="0.28"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'Prey':
      // Antler / grazing forager emblem
      return (
        <path
          d="M6.5 18.5c1.2-2.7 3.2-4 5.5-4s4.3 1.3 5.5 4M8.5 13.5c-2-1.2-3.3-3.5-3.3-6.5m2 3.2 1.8-2.4M15.5 13.5c2-1.2 3.3-3.5 3.3-6.5m-2 3.2-1.8-2.4M12 14.5v-3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'Predator':
      // Twin apex fangs
      return (
        <path
          d="M5 7.5h14M7.2 7.5 9.2 17l2-9.5M12.8 7.5l2 9.5 2-9.5"
          fill="currentColor"
          fillOpacity="0.28"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'Invasive':
      // Fang biting rival prey ring
      return (
        <path
          d="M5.5 8.5 9 16.5l3-6 3 6 3.5-8M4.5 8.5h15"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'Any':
      // Creature paw / organism star
      return (
        <g fill="currentColor">
          <circle cx="8" cy="9" r="1.7" />
          <circle cx="12" cy="7.2" r="1.7" />
          <circle cx="16" cy="9" r="1.7" />
          <path d="M12 11.2c-2.5 0-4.4 1.8-4.4 3.8 0 1.3 1.1 2.2 2.4 2.2h4c1.3 0 2.4-.9 2.4-2.2 0-2-1.9-3.8-4.4-3.8z" />
        </g>
      );
  }
}

export function TierAspectCoin({
  tier,
  aspects,
  title,
}: {
  tier: CoinTier;
  aspects?: Aspect[];
  title?: string;
}) {
  const list = aspects ?? [];
  let bg = 'linear-gradient(145deg, #4b473d, #2d2a23)';
  let border = '#c8a96e';

  if (tier === 'Invasive') {
    bg = 'linear-gradient(145deg, #991b1b, #5b1010)';
    border = '#fca5a5';
  } else if (list.length === 1) {
    const m = ASPECT_META[list[0]];
    bg = `linear-gradient(145deg, ${m.color}, ${m.bg})`;
    border = m.rim;
  } else if (list.length >= 2) {
    const m1 = ASPECT_META[list[0]];
    const m2 = ASPECT_META[list[1]];
    bg = `linear-gradient(135deg, ${m1.color} 49%, ${m2.color} 51%)`;
    border = '#e2c58a';
  }

  return (
    <span
      className={`tier-coin tier-coin-${tier.toLowerCase()}`}
      title={title}
      style={{ background: bg, borderColor: border }}
    >
      <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
        <TierSilhouetteSvg tier={tier} />
      </svg>
    </span>
  );
}

/**
 * Unified 3-Tier Trophic Pyramid emblem:
 * - Bottom bar = Flora (Plant)
 * - Middle bar = Prey
 * - Top peak   = Predator
 * Lights up the exact required tier in Aspect color!
 */
export function TrophicPyramidGlyph({
  activeTier,
  color = '#d9a441',
  size = 18,
}: {
  activeTier: 'Plant' | 'Prey' | 'Predator' | 'Any';
  color?: string;
  size?: number;
}) {
  const dim = 'rgba(92, 75, 47, 0.24)';
  const stroke = 'rgba(72, 56, 30, 0.72)';
  const topFill = activeTier === 'Predator' || activeTier === 'Any' ? color : dim;
  const midFill = activeTier === 'Prey' || activeTier === 'Any' ? color : dim;
  const botFill = activeTier === 'Plant' ? color : dim;

  return (
    <svg viewBox="0 0 24 22" width={size} height={Math.round(size * 0.92)} aria-hidden="true" className="trophic-pyramid-svg">
      {/* Top Peak: Predator */}
      <polygon points="12,1.5 16.4,8 7.6,8" fill={topFill} stroke={stroke} strokeWidth="1.2" strokeLinejoin="round" />
      {/* Middle Band: Prey */}
      <polygon points="6.6,9.5 17.4,9.5 20,14.5 4,14.5" fill={midFill} stroke={stroke} strokeWidth="1.2" strokeLinejoin="round" />
      {/* Base Band: Flora */}
      <polygon points="3,16 21,16 23,20.5 1,20.5" fill={botFill} stroke={stroke} strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Engraved antique brass Icon-Only Requirement Strip using the Unified 3-Tier Trophic Pyramid.
 * Full plain-English explanation is always preserved in `title` & `aria-label`.
 */
export function RequirementStrip({ def }: { def: CardDefinition }) {
  const { foodReq, playPrereq } = def;

  // 1. Creature Physical Food-Chain Link (Docks onto Plant or Prey socket)
  if (foodReq.kind !== 'none') {
    const coins: React.ReactNode[] = [];
    let litTier: 'Plant' | 'Prey' | 'Predator' | 'Any' = 'Plant';
    let litColor = '#2c7a4b';

    if (foodReq.kind === 'invasive_opponent_prey') {
      litTier = 'Prey';
      litColor = '#dc2626';
      coins.push(
        <TierAspectCoin key="inv" tier="Invasive" title="Invasive: Docks onto an opponent's Healthy Prey!" />
      );
    } else if (foodReq.kind === 'invasive_opponent_plant') {
      litTier = 'Plant';
      litColor = '#dc2626';
      coins.push(
        <TierAspectCoin key="inv-pl" tier="Invasive" title="Invasive: Docks onto an opponent's Healthy Plant!" />
      );
    } else {
      const targetTier: CoinTier = foodReq.kind === 'plant' ? 'Plant' : 'Prey';
      litTier = targetTier;
      const firstAsp = foodReq.eachAspect?.[0] ?? foodReq.aspectChoices[0];
      if (firstAsp) litColor = ASPECT_META[firstAsp].color;

      if (foodReq.eachAspect && foodReq.eachAspect.length > 0) {
        foodReq.eachAspect.forEach((asp, idx) => {
          if (idx > 0) {
            coins.push(
              <span key={`plus-${idx}`} className="req-op" aria-hidden="true">
                +
              </span>
            );
          }
          coins.push(
            <TierAspectCoin
              key={`each-${asp}-${idx}`}
              tier={targetTier}
              aspects={[asp]}
              title={`${ASPECT_META[asp].name} ${targetTier} Socket`}
            />
          );
        });
      } else {
        const aspectNeeded = Math.min(foodReq.count, foodReq.aspectCount ?? foodReq.count);
        const neutralNeeded = Math.max(0, foodReq.count - aspectNeeded);
        for (let i = 0; i < aspectNeeded; i++) {
          coins.push(
            <TierAspectCoin
              key={`asp-${i}`}
              tier={targetTier}
              aspects={foodReq.aspectChoices}
              title={def.reqLabel}
            />
          );
        }
        if (neutralNeeded > 0) {
          coins.push(
            <span key="plus-neutral" className="req-op" aria-hidden="true">
              +
            </span>
          );
          for (let i = 0; i < neutralNeeded; i++) {
            coins.push(
              <span
                key={`neu-${i}`}
                className="tier-coin tier-coin-neutral"
                title={
                  targetTier === 'Plant'
                    ? 'Any Healthy Plant or Fodder (Neutral ◇ Socket)'
                    : 'Any Healthy Prey (Neutral ◇ Socket)'
                }
              >
                ◇
              </span>
            );
          }
        }
      }
    }

    return (
      <div className="req-strip req-strip-feed" title={def.reqLabel} aria-label={def.reqLabel}>
        <TrophicPyramidGlyph activeTier={litTier} color={litColor} size={17} />
        <span className="req-coins">{coins}</span>
      </div>
    );
  }

  // 2. Ecosystem Prerequisite Strip (Forces, Adaptations & Megaflora requiring healthy tier presence)
  if (playPrereq.kind !== 'none') {
    const coins: React.ReactNode[] = [];
    let litTier: 'Plant' | 'Prey' | 'Predator' | 'Any' = 'Plant';
    let litColor = '#2c7a4b';

    if (playPrereq.kind === 'min_healthy_plants') {
      litTier = 'Plant';
      litColor = def.aspects[0] ? ASPECT_META[def.aspects[0]].color : '#2c7a4b';
      for (let i = 0; i < playPrereq.count; i++) {
        coins.push(<TierAspectCoin key={`hp-${i}`} tier="Plant" title="Healthy Plant" />);
      }
    } else if (playPrereq.kind === 'min_healthy_prey') {
      litTier = 'Prey';
      litColor = def.aspects[0] ? ASPECT_META[def.aspects[0]].color : '#1b6b3a';
      for (let i = 0; i < playPrereq.count; i++) {
        coins.push(<TierAspectCoin key={`hpr-${i}`} tier="Prey" title="Healthy Prey" />);
      }
    } else if (playPrereq.kind === 'healthy_creature') {
      litTier = playPrereq.creatureKind;
      litColor = playPrereq.aspects[0] ? ASPECT_META[playPrereq.aspects[0]].color : '#c45b12';
      coins.push(
        <TierAspectCoin
          key="hc"
          tier={playPrereq.creatureKind}
          aspects={playPrereq.aspects}
          title={def.reqLabel}
        />
      );
    }

    return (
      <div className="req-strip req-strip-prereq" title={def.reqLabel} aria-label={def.reqLabel}>
        <TrophicPyramidGlyph activeTier={litTier} color={litColor} size={17} />
        <span className="req-coins">{coins}</span>
      </div>
    );
  }

  // 3. Pioneer Flora or Open Force
  const isPlant = def.kind === 'Plant';
  return (
    <div className="req-strip req-strip-self" title={def.reqLabel} aria-label={def.reqLabel}>
      {isPlant && <TrophicPyramidGlyph activeTier="Plant" color={def.aspects[0] ? ASPECT_META[def.aspects[0]].color : '#2c7a4b'} size={16} />}
      <span className="req-self-tag">{isPlant ? 'BASE · 1/GEN' : 'NO PREREQ'}</span>
    </div>
  );
}

/** Wheat-sheaf Forage icon (Prey bottom-right) */
export function ForageIcon({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        d="M12 21V5m0 11c-3-1-4.5-2.8-4.8-5.2 2.5.4 4.1 1.9 4.8 4.2m0-3.5c-2.6-.9-4-2.5-4.3-4.8 2.2.3 3.7 1.7 4.3 3.8m0 5.5c3-1 4.5-2.8 4.8-5.2-2.5.4-4.1 1.9-4.8 4.2m0-3.5c2.6-.9 4-2.5 4.3-4.8-2.2.3-3.7 1.7-4.3 3.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Apex Fang / Claw Threat icon (Predator bottom-right) */
export function ThreatIcon({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        d="M4.5 6.5h15M7 6.5l2.5 12 2.5-12M12 6.5l2.5 12 2.5-12"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Sprout Mana / Food Supply icon (Plant bottom-right) */
export function SproutIcon({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        d="M12 20v-9m0 2c-3.8 0-6.4-2.3-6.7-6 3.7.2 6.3 2.3 6.7 6zm0-2c3.8 0 6.4-2.3 6.7-6-3.7.2-6.3 2.3-6.7 6z"
        fill="currentColor"
        fillOpacity="0.2"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
