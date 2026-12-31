import React from 'react';
import { cardDef, countDependentsOnHost, getLampreyPenalty, isFodderUnit, isOrganismDormant } from '../engine/engine';
import type { Aspect, BoardOrganism, CardDefinition, GameState } from '../engine/types';
import {
  AspectCoinGroup,
  DualChoiceCoin,
  ForageIcon,
  RequirementStrip,
  SproutIcon,
  ThreatIcon,
} from './Icons';
import { TrophicEdgeSockets } from './TrophicSockets';

const TIER_ROMAN: Record<number, string> = { 1: 'I', 2: 'II', 3: 'III' };

export function AspectBadges({ aspects, size = 19 }: { aspects: Aspect[]; size?: number }) {
  return <AspectCoinGroup aspects={aspects} size={size} />;
}

interface CardFrameProps {
  defId: string;
  cardDefOverride?: CardDefinition;
  artSrcOverride?: string;
  forceDormant?: boolean;
  boardUnit?: BoardOrganism;
  gameState?: GameState;
  /** 'player' (default): Provider sockets on top, Consumer plugs on bottom. 'opponent': flipped for Rival board rows. */
  boardSide?: 'player' | 'opponent';
  /** True for rival face-down Ambushers on board: hides card identity while telegraphing Prey vs Predator & host tethers! */
  hideIdentity?: boolean;
  playable?: boolean;
  actionable?: boolean;
  selected?: boolean;
  targetable?: boolean;
  highlightSocket?: boolean;
  /** Hover-to-preview valid Host Socket when hovering a Creature/Parasite in hand */
  hostPreview?: 'dock' | 'parasite' | null;
  /** Option 2 Energy UI: Plant is currently selected to pay Energy */
  manaSelected?: boolean;
  /** Option 2 Energy UI: Plant is Ready and clickable to toggle into Energy payment */
  manaToggleable?: boolean;
  animClass?: string;
  disabledReason?: string;
  compact?: boolean;
  variant?: 'full' | 'fauna' | 'flora';
  onClick?: () => void;
  onInspect?: () => void;
  onHoverUnit?: (
    payload: { defId: string; boardUnit?: BoardOrganism; anchorRect?: DOMRect } | null
  ) => void;
  actionSlot?: React.ReactNode;
}

export function CardFrame({
  defId,
  cardDefOverride,
  artSrcOverride,
  forceDormant,
  boardUnit,
  gameState,
  boardSide = 'player',
  hideIdentity = false,
  playable,
  actionable,
  selected,
  targetable,
  highlightSocket,
  hostPreview,
  manaSelected,
  manaToggleable,
  animClass,
  disabledReason,
  compact,
  variant,
  onClick,
  onInspect,
  onHoverUnit,
  actionSlot,
}: CardFrameProps) {
  const def: CardDefinition = cardDefOverride ?? cardDef(defId);
  const resolvedVariant: 'full' | 'fauna' | 'flora' =
    variant ?? (compact ? (def.kind === 'Plant' || boardUnit?.isWasteland ? 'flora' : 'fauna') : 'full');

  const isWasteland = Boolean(boardUnit?.isWasteland);
  const isFodder = Boolean(boardUnit && isFodderUnit(boardUnit)) || def.id === 'fodder_patch';
  const isPeat = (isWasteland && !isFodder) || def.id === 'barren_soil';
  const isPitchToken = isPeat || isFodder;
  const isParasite = Boolean(boardUnit?.parasiteFor);
  const stressed = boardUnit?.stressed ?? false;
  const exerted = boardUnit?.exerted ?? false;
  const parched = Boolean(boardUnit?.parched) && !stressed;
  const acclimating = Boolean(boardUnit?.acclimating) && !stressed && !isParasite;
  const tempBraced = !stressed ? (boardUnit?.tempBraced ?? 0) : 0;
  const dormant =
    Boolean(forceDormant && !stressed) ||
    Boolean(boardUnit && gameState && !stressed && !isParasite && isOrganismDormant(gameState, boardUnit));
  const isDrifting = boardUnit?.location.zone === 'drift' && !stressed;
  const isAmbushing = Boolean(boardUnit?.faceDown) && !stressed;
  const isExposed = boardUnit?.location.zone === 'niche' && !stressed && !isAmbushing;

  const isPlant = def.kind === 'Plant' || isWasteland;
  const isMegaflora = !isPitchToken && isPlant && def.tier === 3;
  const isPrey = !isPitchToken && def.kind === 'Prey';
  const isPredator = !isPitchToken && def.kind === 'Predator';
  const isForce = !isPitchToken && (def.kind === 'Event' || def.kind === 'Weather' || def.kind === 'Adaptation');

  const silhouetteClass = isPlant
    ? isMegaflora
      ? 'frame-plant frame-megaflora sub-megaflora'
      : 'frame-plant sub-plant'
    : isPrey
      ? 'frame-creature frame-prey sub-prey'
      : isPredator
        ? 'frame-creature frame-predator sub-predator'
        : `frame-force sub-${def.kind.toLowerCase()}`;

  const primaryAspect = isPitchToken ? 'N' : (def.aspects[0] ?? 'N');
  const artSrc = isFodder
    ? '/art/cards/fodder_patch.webp'
    : isPeat
      ? '/art/cards/barren_soil.webp'
      : artSrcOverride || `/art/cards/${def.id}.webp`;

  const lampreyPenalty =
    boardUnit && gameState && isPrey && !isParasite
      ? getLampreyPenalty(gameState, boardUnit.owner, boardUnit.uid)
      : 0;
  const liveForage = Math.max(0, (def.forage ?? 0) + (boardUnit?.tempForage ?? 0) - lampreyPenalty);
  const liveThreat =
    ((def.threat ?? 0) + (boardUnit?.tempThreat ?? 0)) * (boardUnit?.doubleThreatThisDusk ? 2 : 1);

  const socketTotal = isParasite
    ? 0
    : isPeat
      ? 0
      : isFodder
        ? 1
        : (def.supportCapacity ?? (isPlant || isPrey ? 1 : 0));
  const socketUsed = boardUnit && gameState && socketTotal > 0 ? countDependentsOnHost(gameState, boardUnit.uid) : 0;
  const hasCuckooHost =
    Boolean(boardUnit && gameState && isPlant && !isPitchToken) &&
    gameState!.players[boardUnit!.owner].board.some(
      p => p.defId === 'cuckoo_usurper' && Boolean(p.parasiteFor) && !p.stressed && p.hostUids.includes(boardUnit!.uid)
    );

  let stateText = 'Ready';
  let stateCls = 'ready';
  if (boardUnit) {
    if (isParasite) {
      stateText = 'Parasite';
      stateCls = 'parasite';
    } else if (stressed) {
      stateText = isPredator ? 'Wounded' : 'Stressed';
      stateCls = 'stressed';
    } else if (dormant) {
      stateText = 'Unfed';
      stateCls = 'dormant';
    } else if (parched) {
      stateText = 'Parched';
      stateCls = 'parched';
    } else if (isDrifting) {
      stateText = 'Drifting';
      stateCls = 'drifting';
    } else if (isAmbushing) {
      stateText = 'Ambush';
      stateCls = 'lurking';
    } else if (isExposed) {
      stateText = 'In Niche';
      stateCls = 'exposed';
    } else if (exerted) {
      stateText = 'Exerted';
      stateCls = 'exerted';
    } else if (acclimating) {
      stateText = 'Acclimating';
      stateCls = 'acclimating';
    } else {
      stateText = isPlant ? 'Ready' : 'Sheltered';
      stateCls = 'ready';
    }
  } else if (disabledReason) {
    stateText = disabledReason;
    stateCls = 'muted';
  }

  const hoverHandlers = onHoverUnit
    ? {
        onMouseEnter: (e: React.MouseEvent<HTMLDivElement>) =>
          onHoverUnit({ defId, boardUnit, anchorRect: e.currentTarget.getBoundingClientRect() }),
        onMouseLeave: () => onHoverUnit(null),
      }
    : {};

  // ===== VARIANT 1: COMPACT FLORA BED BOTANICAL PLATE (OR FACE-DOWN PEAT / FODDER) =====
  if (resolvedVariant === 'flora') {
    const manaOut = isFodder ? 0 : isPeat ? 1 : (def.manaOutput ?? 1);
    const plateClasses = [
      'flora-plate',
      boardSide === 'opponent' ? 'side-opponent' : 'side-player',
      isMegaflora ? 'is-megaflora' : '',
      isPeat ? 'is-wasteland is-peat' : '',
      isFodder ? 'is-wasteland is-fodder' : '',
      `aspect-tint-${primaryAspect}`,
      targetable ? 'targetable' : '',
      highlightSocket ? 'is-socket-glow' : '',
      hostPreview === 'dock' ? 'is-host-preview-dock' : hostPreview === 'parasite' ? 'is-host-preview-parasite' : '',
      manaSelected ? 'is-mana-selected' : '',
      manaToggleable && !manaSelected ? 'is-mana-toggleable' : '',
      parched ? 'state-parched' : '',
      actionable ? 'is-actionable' : '',
      selected ? 'selected' : '',
      stressed ? 'state-stressed' : exerted ? 'state-exerted' : 'state-ready',
      animClass ?? '',
    ]
      .filter(Boolean)
      .join(' ');

    const floraTooltip = onHoverUnit
      ? undefined
      : isFodder
        ? `Face-Down Fodder · 0 Energy · ${socketUsed}/1 Neutral ◇ Food Socket (fills 2nd slot)`
        : isPeat
          ? 'Face-Down Peat · +1 Colorless Energy · 0 Aspect Fixing · 0 Food Sockets'
          : `${def.name} · +${manaOut} Energy · ${socketUsed}/${socketTotal} Food Sockets`;

    return (
      <div
        data-uid={boardUnit?.uid}
        className={plateClasses}
        onClick={onClick ?? onInspect}
        onContextMenu={e => {
          if (onInspect) {
            e.preventDefault();
            onInspect();
          }
        }}
        {...hoverHandlers}
        title={floraTooltip}
      >
        <TrophicEdgeSockets
          def={def}
          size="tile"
          boardSide={boardSide}
          isPeat={isPeat}
          isFodder={isFodder}
          socketTotal={socketTotal}
          socketUsed={socketUsed}
          stressed={stressed}
          highlightProvider={Boolean(highlightSocket || hostPreview)}
        />

        <div className="flora-plate-inner">
          <img
            src={artSrc}
            alt={isFodder ? 'Fodder' : isPeat ? 'Peat' : def.name}
            className="flora-plate-img"
            loading="lazy"
          />
          <div className="flora-plate-scrim" />

          <div className="flora-plate-top">
            {isFodder ? (
              <span className="wasteland-tag is-fodder-tag">◇ FODDER</span>
            ) : isPeat ? (
              <span className="wasteland-tag is-peat-tag">◆ PEAT</span>
            ) : (
              <AspectCoinGroup aspects={def.aspects} size={15} />
            )}
            <div className="flora-badges-right">
              {!isPitchToken && def.biomass > 0 && !stressed && (
                <span className="flora-bio-chip" title="Symbiosis Climax: +1 Biomass at Dusk if feeding ≥2 Healthy Prey">
                  +1B
                </span>
              )}
              {isFodder ? (
                <span
                  className="flora-mana-crystal is-fodder-socket"
                  title="Fodder provides 0 Energy and 1 Neutral ◇ Food Socket (fills 2nd slot)"
                >
                  1◇S
                </span>
              ) : (
                <span
                  className={`flora-mana-crystal ${stressed ? 'is-stressed' : exerted ? 'is-exerted' : 'is-ready'}`}
                  title={stressed ? 'Stressed (0 Energy, Links Snapped — regrows at Dawn)' : exerted ? 'Exerted this Gen' : `Ready (+${manaOut} Energy)`}
                >
                  {stressed ? '✕' : exerted ? 'EX' : `+${manaOut}E`}
                </span>
              )}
            </div>
          </div>

          {parched && (
            <div className="flora-parched-badge" title="Parched this Generation: Exerting this Plant immediately Stresses it!">
              ⚠ PARCHED
            </div>
          )}

          {!manaSelected && stressed && <div className="flora-stressed-stamp">STRESSED</div>}
          {!manaSelected && !stressed && exerted && <div className="flora-exerted-stamp">EXERTED</div>}

          {manaSelected && (
            <div className={`flora-pay-ribbon ${parched ? 'is-warn-parched' : hasCuckooHost ? 'is-warn-cuckoo' : ''}`}>
              {parched ? '⚠ PAY (STRESS!)' : hasCuckooHost ? '🦠 PAY (TAX!)' : `⚡ PAY +${manaOut}E`}
            </div>
          )}

          {actionSlot && !manaSelected && !manaToggleable && <div className="flora-action-overlay">{actionSlot}</div>}

          <div className="flora-plate-bottom">
            <span className="flora-plate-name">{isFodder ? 'Fodder' : isPeat ? 'Peat' : def.name}</span>
          </div>
        </div>

        {hostPreview && !manaSelected && (
          <div className={`host-preview-pill is-${hostPreview}`}>
            {hostPreview === 'parasite' ? '🦠 INFEST' : '⬡ DOCK'}
          </div>
        )}
      </div>
    );
  }

  // ===== VARIANT 2: COMPACT ART-FIRST FAUNA SPECIMEN TILE =====
  if (resolvedVariant === 'fauna') {
    if (hideIdentity) {
      const hiddenKind = isPredator ? 'Predator' : 'Prey';
      const hiddenDef: CardDefinition = {
        ...def,
        name: hiddenKind === 'Predator' ? 'Predator Ambush' : 'Prey Ambush',
        aspects: [],
        supportCapacity: 0,
        foodReq: {
          kind: hiddenKind === 'Predator' ? 'prey' : 'plant',
          count: Math.max(1, boardUnit?.hostUids.length ?? 1),
          aspectChoices: [],
        },
        keywords: ['Ambush'],
        rulesText: '',
      };
      const hiddenClasses = [
        'fauna-tile',
        'is-hidden-ambush-tile',
        hiddenKind === 'Predator' ? 'frame-creature frame-predator sub-predator is-hidden-predator' : 'frame-creature frame-prey sub-prey is-hidden-prey',
        boardSide === 'opponent' ? 'side-opponent' : 'side-player',
        targetable ? 'targetable' : '',
        animClass ?? '',
      ]
        .filter(Boolean)
        .join(' ');
      return (
        <div
          data-uid={boardUnit?.uid}
          className={hiddenClasses}
          onClick={targetable && onClick ? e => { e.stopPropagation(); onClick(); } : undefined}
          title={`Hidden Rival ${hiddenKind} Ambush — tethered to its Host(s) here. Stress a Host to snap its tether before Dusk!`}
        >
          <TrophicEdgeSockets
            def={hiddenDef}
            size="tile"
            boardSide={boardSide}
            socketTotal={0}
            socketUsed={0}
          />
          <div className="fauna-art-wrap">
            <img src="/art/ui/lurk_card_back.webp" alt={`Hidden ${hiddenKind} Ambush`} className="fauna-art-img" loading="lazy" />
            <div className="fauna-art-scrim" />
            <div className="fauna-top-left">
              <span className={`tile-state-chip state-lurking is-kind-${hiddenKind.toLowerCase()}`}>
                ☾ {hiddenKind === 'Predator' ? 'PREDATOR' : 'PREY'}
              </span>
            </div>
            <div className="fauna-bottom-bar">
              <div className="fauna-title-col">
                <div className="fauna-name">Hidden Ambush</div>
                <div className="fauna-kws">
                  <span className="kw-pill">Face-Down</span>
                </div>
              </div>
              <span className={`stat-emblem stat-mini ${hiddenKind === 'Predator' ? 'stat-threat' : 'stat-forage'}`}>
                ?
              </span>
            </div>
          </div>
        </div>
      );
    }

    const tileClasses = [
      'fauna-tile',
      boardSide === 'opponent' ? 'side-opponent' : 'side-player',
      silhouetteClass,
      `aspect-tint-${primaryAspect}`,
      actionable ? 'is-actionable' : '',
      selected ? 'selected' : '',
      targetable ? 'targetable' : '',
      highlightSocket ? 'is-socket-glow' : '',
      hostPreview === 'dock' ? 'is-host-preview-dock' : hostPreview === 'parasite' ? 'is-host-preview-parasite' : '',
      isParasite ? 'state-parasite' : '',
      dormant ? 'state-dormant' : '',
      acclimating ? 'state-acclimating' : '',
      stressed ? 'state-stressed' : exerted ? 'state-exerted' : '',
      isDrifting ? 'state-drifting' : '',
      isAmbushing ? 'state-lurking' : '',
      isExposed ? 'state-exposed' : '',
      animClass ?? '',
    ]
      .filter(Boolean)
      .join(' ');

    const faunaTooltip = onHoverUnit
      ? undefined
      : isParasite
        ? `🦠 PARASITE (${def.name}) — Clogging your Food Socket! Detaches if its host becomes Stressed or via Cleanse.`
        : `${def.name} (${def.kind}) — ${def.reqLabel}`;

    return (
      <div
        data-uid={boardUnit?.uid}
        className={tileClasses}
        onClick={e => {
          e.stopPropagation();
          (onClick ?? onInspect)?.();
        }}
        onContextMenu={e => {
          if (onInspect) {
            e.preventDefault();
            onInspect();
          }
        }}
        {...hoverHandlers}
        title={faunaTooltip}
      >
        {/* Interlocking Provider Sockets & Consumer Plugs perched cleanly on top/bottom edges */}
        <TrophicEdgeSockets
          def={def}
          size="tile"
          boardSide={boardSide}
          isParasite={isParasite}
          socketTotal={socketTotal}
          socketUsed={socketUsed}
          stressed={stressed}
          dormant={dormant}
          acclimating={acclimating}
          highlightProvider={Boolean(highlightSocket || hostPreview)}
        />

        {/* Floating brass quick-action ribbon perched OUTSIDE overflow:hidden so it is never clipped! */}
        {actionSlot && <div className="fauna-action-overlay">{actionSlot}</div>}

        {hostPreview && (
          <div className={`host-preview-pill is-${hostPreview}`}>
            {hostPreview === 'parasite' ? '🦠 INFEST' : '⬡ DOCK'}
          </div>
        )}

        <div className="fauna-art-wrap">
          <img src={artSrc} alt={def.name} className="fauna-art-img" loading="lazy" />
          <div className="fauna-art-scrim" />

          {/* Top-Left: Aspect Coins + Live State + Temp Hardy */}
          <div className="fauna-top-left">
            <AspectCoinGroup aspects={def.aspects} size={15} />
            {stateCls !== 'ready' && !isParasite && (
              <span className={`tile-state-chip state-${stateCls}`}>{stateText}</span>
            )}
            {tempBraced > 0 && (
              <span className="tile-state-chip state-hardy" title={`Braced +${tempBraced}: reduces incoming Predator Threat by ${tempBraced} this Generation`}>
                🛡 Braced +{tempBraced}
              </span>
            )}
          </div>

          {/* Top-Right: Rare Direct/Bonus Biomass Seal */}
          {!isParasite && def.biomass > 0 && !stressed && (
            <div className="bio-hex-seal fauna-bio-seal" title="Direct/Bonus Biomass Ability">
              <span className="bio-hex-val">+{def.biomass}</span>
              <span className="bio-hex-lbl">BIO</span>
            </div>
          )}

          {isParasite && <div className="tile-parasite-stamp">PARASITE</div>}
          {!isParasite && exerted && !stressed && <div className="tile-exerted-stamp">EXERTED</div>}
          {!isParasite && stressed && (
            <div className="tile-stressed-stamp" title={isPredator ? 'Shelter ≥1 linked Prey at Home to recover at Dawn' : 'Recovers at Dawn'}>
              {isPredator ? 'WOUNDED' : 'STRESSED'}
            </div>
          )}
          {!isParasite && dormant && !stressed && <div className="tile-dormant-stamp">UNFED</div>}

          {/* Bottom Nameplate + Forage / Threat Emblem */}
          <div className="fauna-bottom-bar">
            <div className="fauna-title-col">
              <div className="fauna-name">{def.name}</div>
              {def.keywords.length > 0 && (
                <div className="fauna-kws">
                  {def.keywords.slice(0, 2).map(kw => (
                    <span key={kw} className="kw-pill">
                      {kw}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {isParasite ? (
              <span className="stat-emblem stat-parasite stat-mini" title="Parasite Curse (Cannot Contest)">
                CURSE
              </span>
            ) : isPrey ? (
              <span
                className={`stat-emblem stat-forage stat-mini ${lampreyPenalty > 0 ? 'is-debuffed' : ''}`}
                title={`Forage ${liveForage}${lampreyPenalty > 0 ? ` (-${lampreyPenalty} Sea Lamprey)` : ''}${def.defensiveThreat ? ` · +${def.defensiveThreat} Defensive Threat` : ''}`}
              >
                <ForageIcon size={11} />
                <span>{liveForage}{def.defensiveThreat ? `·${def.defensiveThreat}🛡` : ''}</span>
              </span>
            ) : isPredator ? (
              <span className="stat-emblem stat-threat stat-mini" title={`Threat ${liveThreat}`}>
                <ThreatIcon size={11} />
                <span>{liveThreat}</span>
              </span>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  // ===== VARIANT 3: FULL FRAME 1 ANTIQUE BRASS & SPECIMEN PLAQUE CARD =====
  const classes = [
    'f1-card',
    silhouetteClass,
    `aspect-tint-${primaryAspect}`,
    playable ? 'playable' : '',
    selected ? 'selected' : '',
    targetable ? 'targetable' : '',
    stressed ? 'state-stressed' : dormant ? 'state-dormant' : exerted ? 'state-exerted' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const displayKeywords = def.keywords.map(kw =>
    kw === 'Abundant 2' || kw === 'Abundant 3' ? 'Abundant' : kw
  );
  const hasKeywords = displayKeywords.length > 0;
  const hasRulesText = def.rulesText.trim().length > 0;
  const isVanillaFace = !hasKeywords && !hasRulesText;
  const isKeywordsOnly = hasKeywords && !hasRulesText;

  return (
    <div
      className={classes}
      onClick={onClick}
      {...hoverHandlers}
      title={disabledReason || undefined}
    >
      <TrophicEdgeSockets
        def={def}
        size="full"
        boardSide="player"
        isPeat={isPeat}
        isFodder={isFodder}
        isParasite={isParasite}
        socketTotal={socketTotal}
        socketUsed={socketUsed}
        stressed={stressed}
        dormant={dormant}
        acclimating={acclimating}
      />
      {isMegaflora && <div className="megaflora-crown" aria-hidden="true" />}

      {/* ZONE 1: Top Brass Header */}
      <div className="f1-top-bar">
        <div className="f1-cost-cluster">
          {isPlant ? (
            <span className="f1-cost-coin f1-cost-plant" title="1 Flora play per Generation">
              <SproutIcon size={11} />
              <span>1/G</span>
            </span>
          ) : (
            <span className="f1-cost-coin" title={`${def.manaCost} total Plant Energy`}>
              {def.manaCost}
            </span>
          )}
          <AspectCoinGroup aspects={def.aspectPips} size={17} />
          {def.anyOfPip && def.anyOfPip.length > 0 && (
            <DualChoiceCoin aspects={def.anyOfPip} size={17} />
          )}
          <span className="f1-tier-numeral" title={`Epoch Pack ${TIER_ROMAN[def.tier]}`}>
            {TIER_ROMAN[def.tier]}
          </span>
        </div>

        {isForce ? (
          <span className={`f1-force-ribbon ribbon-${def.kind.toLowerCase()}`}>{def.kind}</span>
        ) : def.biomass > 0 ? (
          <div className="bio-hex-seal" title="Direct / Bonus Biomass Ability">
            <span className="bio-hex-val">+{def.biomass}</span>
            <span className="bio-hex-lbl">BIO</span>
          </div>
        ) : (
          <span className={`f1-kind-pill pill-${def.kind.toLowerCase()}`}>
            {isMegaflora ? 'MEGAFLORA' : def.kind.toUpperCase()}
          </span>
        )}
      </div>

      {/* ZONE 2: Full 4:3 Subtype-Framed Artwork Window */}
      <div className="f1-art-stage">
        <div className="f1-art-window">
          <img src={artSrc} alt={def.name} className="f1-art-img" loading="lazy" />
        </div>
      </div>

      {/* ZONE 3: Engraved Specimen Nameplate + Unified Trophic Pyramid Requirement Badge */}
      <div className="f1-plaque-mid">
        <div className="f1-name-row">
          <span className="f1-card-name">{def.name}</span>
          <AspectCoinGroup aspects={def.aspects} size={16} />
        </div>
        <div className="f1-type-req-row">
          <span className="f1-kind-label">{isMegaflora ? 'Megaflora' : def.kind}</span>
          <RequirementStrip def={def} />
        </div>
      </div>

      {/* ZONE 4: Clean Keyword Pills + Concise Field-Journal Rules Plaque */}
      <div
        className={`f1-rules-box ${isVanillaFace ? 'is-vanilla' : ''} ${isKeywordsOnly ? 'is-keywords-only' : ''}`}
      >
        {hasKeywords && (
          <div className="f1-kw-strip">
            {displayKeywords.map(kw => {
              const kwSlug = kw.toLowerCase().replace(/[^a-z]+/g, '-');
              return (
                <span key={kw} className={`f1-kw-pill kw-${kwSlug}`}>
                  {kw}
                </span>
              );
            })}
          </div>
        )}
        {hasRulesText && <p className="f1-rules-text">{def.rulesText}</p>}
        {isVanillaFace && (
          <div className="f1-vanilla-seal" aria-hidden="true">
            <span className="f1-vanilla-rule" />
            <span className="f1-vanilla-label">
              {isPlant ? 'Basic Flora' : isPredator ? 'Apex Specimen' : 'Field Specimen'}
            </span>
            <span className="f1-vanilla-rule" />
          </div>
        )}
      </div>

      {/* ZONE 5: Footer */}
      <div className="f1-footer">
        <div className="f1-footer-left">
          {actionSlot ? (
            actionSlot
          ) : (
            <span className={`f1-status-text state-${stateCls}`}>{stateText}</span>
          )}
        </div>

        {isPrey && (
          <span className="stat-emblem stat-forage" title={`Forage ${liveForage}`}>
            <ForageIcon size={13} />
            <span className="stat-num">{liveForage}</span>
          </span>
        )}
        {isPredator && (
          <span className="stat-emblem stat-threat" title={`Threat ${liveThreat}`}>
            <ThreatIcon size={13} />
            <span className="stat-num">{liveThreat}</span>
          </span>
        )}
        {isPlant && !isWasteland && (
          <span
            className="stat-emblem stat-plant"
            title={`Produces +${def.manaOutput ?? 1} Energy · Opens ${def.supportCapacity ?? 1} Food Socket(s)`}
          >
            <SproutIcon size={12} />
            <span className="stat-num">
              +{def.manaOutput ?? 1}E · {def.supportCapacity ?? 1}S
            </span>
          </span>
        )}
      </div>
    </div>
  );
}
