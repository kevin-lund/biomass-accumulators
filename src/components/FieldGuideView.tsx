import React, { useState } from 'react';
import { BIOLOGIST_IDS, BIOLOGISTS, biologistPortraitFocus, biologistPortraitSrc, CARDS, NICHES, STARTER_DECKS } from '../engine/cards';
import type { BiologistDef } from '../engine/types';
import type { MatchRecordDoc } from '../services/matchService';
import { AspectBadges, CardFrame } from './CardFrame';
import {
  AnchoredExplainer,
  extractGlossaryEntries,
  extractNicheExplainerEntries,
  type GlossaryEntry,
} from './KeywordGlossary';

interface FieldGuideViewProps {
  records: MatchRecordDoc[];
  isSignedIn: boolean;
  onSignIn: () => void;
}

type CompendiumSection = 'decks' | 'niches' | 'history';

export function FieldGuideView({ records, isSignedIn, onSignIn }: FieldGuideViewProps) {
  const [section, setSection] = useState<CompendiumSection>('decks');
  const [selectedBio, setSelectedBio] = useState<BiologistDef['id']>('aris_solis');
  const [packFilter, setPackFilter] = useState<1 | 2 | 3>(1);
  const [explainer, setExplainer] = useState<{
    anchorRect: DOMRect;
    entries: GlossaryEntry[];
  } | null>(null);

  const activeBio = BIOLOGISTS[selectedBio];
  const sigCard = CARDS[activeBio.signatureCardId];
  const deck = STARTER_DECKS[selectedBio];
  const packIds = packFilter === 1 ? deck.pack1 : packFilter === 2 ? deck.pack2 : deck.pack3;
  const uniquePackIds = Array.from(new Set(packIds));

  return (
    <div className="compendium-body" onMouseLeave={() => setExplainer(null)}>
      {/* Compendium Section Tabs */}
      <div className="compendium-tabs">
        <button
          type="button"
          className={`folio-tab ${section === 'decks' ? 'active' : ''}`}
          onClick={() => {
            setSection('decks');
            setExplainer(null);
          }}
        >
          Biologists &amp; Packs ({BIOLOGIST_IDS.length})
        </button>
        <button
          type="button"
          className={`folio-tab ${section === 'niches' ? 'active' : ''}`}
          onClick={() => {
            setSection('niches');
            setExplainer(null);
          }}
        >
          Epoch Niches ({Object.keys(NICHES).length})
        </button>
        <button
          type="button"
          className={`folio-tab ${section === 'history' ? 'active' : ''}`}
          onClick={() => {
            setSection('history');
            setExplainer(null);
          }}
        >
          Match Log ({records.length})
        </button>
      </div>

      {/* SECTION 1: BIOLOGISTS & SUCCESSION PACKS */}
      {section === 'decks' && (
        <div className="compendium-section">
          <div className="compendium-toolbar">
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {BIOLOGIST_IDS.map(bid => (
                <button
                  key={bid}
                  type="button"
                  className={`folio-btn btn-sm ${selectedBio === bid ? 'folio-btn-primary' : ''}`}
                  onClick={() => setSelectedBio(bid)}
                >
                  {BIOLOGISTS[bid].sigil} {BIOLOGISTS[bid].name}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {([1, 2, 3] as const).map(tier => (
                <button
                  key={tier}
                  type="button"
                  className={`folio-btn btn-sm ${packFilter === tier ? 'folio-btn-primary' : ''}`}
                  onClick={() => setPackFilter(tier)}
                >
                  Pack {['I · Pioneer', 'II · Thriving', 'III · Apex'][tier - 1]}
                  {activeBio.signaturePack === tier ? ' ★' : ''}
                </button>
              ))}
            </div>
          </div>

          <div className="compendium-bio-banner">
            <div className="compendium-evo-triptych" aria-label="Biologist Portrait">
              <div className="compendium-evo-portrait-btn is-active">
                <img
                  src={biologistPortraitSrc(selectedBio, 1)}
                  alt={`${activeBio.name} (${activeBio.biomeName})`}
                  className="compendium-evo-portrait-img"
                  style={{ objectPosition: biologistPortraitFocus(selectedBio, 1) }}
                />
                <span className="compendium-evo-ep-tag">{activeBio.biomeName}</span>
              </div>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <strong className="font-display" style={{ fontSize: '1.05rem', color: '#fdf5e2' }}>
                    {activeBio.name}
                  </strong>{' '}
                  <span style={{ color: '#cbb996', fontSize: '0.8rem' }}>— {activeBio.title}</span>
                </div>
                <AspectBadges aspects={activeBio.aspects} />
              </div>
              <div className="compendium-stages-grid">
                <div className="compendium-stage-box is-active-stage">
                  <strong>Base Passive — {activeBio.basePassive.name}:</strong> {activeBio.basePassive.text}
                </div>
                <div className="compendium-stage-box">
                  <strong>
                    Single-Use ({activeBio.singleUse.cost}E · {activeBio.singleUse.prereqLabel}) — {activeBio.singleUse.name}:
                  </strong>{' '}
                  {activeBio.singleUse.text}
                </div>
                {sigCard && (
                  <div
                    className={`compendium-stage-box ${packFilter === activeBio.signaturePack ? 'is-active-stage' : ''}`}
                    onClick={() => setPackFilter(activeBio.signaturePack)}
                    style={{ cursor: 'pointer' }}
                  >
                    <strong>★ Pack {activeBio.signaturePack === 2 ? 'II' : 'III'} Guaranteed Signature — {sigCard.name}:</strong>{' '}
                    {sigCard.rulesText}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="compendium-card-grid">
            {packFilter === activeBio.signaturePack && sigCard && (
              <div key={`sig-${sigCard.id}`} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <span className="compendium-count-tag" style={{ color: '#f5d27a' }}>
                  ★ Guaranteed Evolution Signature (Gen {activeBio.signaturePack === 2 ? 3 : 6} Dawn)
                </span>
                <CardFrame
                  defId={sigCard.id}
                  variant="full"
                  onHoverUnit={payload => {
                    if (!payload?.anchorRect) {
                      setExplainer(null);
                      return;
                    }
                    const entries = extractGlossaryEntries(payload.defId);
                    setExplainer(entries.length > 0 ? { anchorRect: payload.anchorRect, entries } : null);
                  }}
                />
              </div>
            )}
            {uniquePackIds.map(id => {
              const count = packIds.filter(x => x === id).length;
              return (
                <div key={id} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <span className="compendium-count-tag">
                    {count}× in Epoch {['I', 'II', 'III'][packFilter - 1]} Pack
                  </span>
                  <CardFrame
                    defId={id}
                    variant="full"
                    onHoverUnit={payload => {
                      if (!payload?.anchorRect) {
                        setExplainer(null);
                        return;
                      }
                      const entries = extractGlossaryEntries(payload.defId);
                      setExplainer(entries.length > 0 ? { anchorRect: payload.anchorRect, entries } : null);
                    }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 2: CENTRAL EPOCH NICHES */}
      {section === 'niches' && (
        <div className="compendium-section">
          <p className="folio-copy" style={{ marginTop: 0 }}>
            <strong>Niches, Margin Sweep &amp; Shared Grazing:</strong> Gen 1 is Foundation Setup (no Niches). Starting Gen 2, Predators clash 1v1 first (max 1 Territorial Predator per Niche unless Pack), then Breakthrough Threat sweeps across opposing Prey (−Threat to each; any hitting 0F is Hunted &amp; Stressed for a flat +1 Predator Hunt Bounty). Surviving Prey then harvest the Niche Pool: <strong>every Pool take is capped by surviving Forage</strong> (Carrying Capacity). The Winner exclusively claims the <strong>Utility Bounty</strong> and sweeps 1 Biomass per point of Lead (<em>Margin Sweep</em>); any leftover Pool splits round-robin via <em>Shared Grazing</em> (ties split evenly)! <strong>Gorge X</strong> Prey add +X bonus Biomass above the Pool cap when you win &amp; they survive (&gt;0F); <strong>Scavenge</strong> Prey skim +1 Biomass above the cap when you don&apos;t win &amp; they survive (&gt;0F).
          </p>
          <p className="folio-copy" style={{ marginTop: 0 }}>
            <strong>3-Tier Stress &amp; Food Chains:</strong> Rival Plant disruption <em>Parches</em> a Plant (Stresses immediately if Exerted; otherwise Stresses the moment you Exert it) — dependents go <strong>Dormant</strong>, not Stressed, and Plants always regrow next Dawn. Dusk-Hunted Prey stay Stressed for 1 full Generation before auto-recovering. Stressed Predators only recover at Dawn if ≥1 linked Prey stayed <strong>Sheltered at Home</strong>. Food sockets stay locked unless a Creature is <strong>Nomadic</strong> (or replaced via Aspect Succession), and <strong>Invasive Parasites</strong> occupy rival sockets until their host is Stressed or Cleansed!
          </p>
          <div className="compendium-niche-grid">
            {Object.values(NICHES).map(n => (
              <div key={n.id} className="compendium-niche-card">
                <div className="niche-banner">
                  <img src={`/art/niches/${n.id}.webp`} alt={n.name} className="niche-banner-img" loading="lazy" />
                  <div className="niche-banner-overlay">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong className="font-display niche-banner-title">{n.name}</strong>
                      <span className="niche-epoch-pill">
                        {n.isConstructed ? 'Constructed' : `Epoch ${['I', 'II', 'III'][n.epoch - 1]}`}
                      </span>
                    </div>
                    <div className="niche-banner-bounty">★ {n.bountyLabel}</div>
                  </div>
                </div>
                <div className="compendium-slot-list">
                  {n.slots.map(s => (
                    <div
                      key={s.id}
                      className="compendium-slot-row"
                      onMouseEnter={e => {
                        const entries = extractNicheExplainerEntries(n.id, s);
                        setExplainer(entries.length > 0 ? { anchorRect: e.currentTarget.getBoundingClientRect(), entries } : null);
                      }}
                      onMouseLeave={() => setExplainer(null)}
                    >
                      <strong>
                        {s.label} ({s.role}
                        {s.max === 1 ? ' · Locks' : ' · Open'})
                      </strong>
                      <span>
                        {[
                          s.bonusForage ? `+${s.bonusForage} Forage` : '',
                          s.aspectBonusForage
                            ? `+${s.aspectBonusForage.bonus}F (${s.aspectBonusForage.aspects.join('/')})`
                            : '',
                          s.bonusThreat ? `+${s.bonusThreat} Threat` : '',
                          s.protected ? 'Protected' : '',
                          s.hazardLosersStress ? 'Losers Stress' : '',
                          s.immuneToScare ? 'Scare-Immune' : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Standard slot'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 3: CAREER MATCH HISTORY */}
      {section === 'history' && (
        <div className="compendium-section">
          {!isSignedIn ? (
            <div className="compendium-empty">
              <p className="folio-copy">Sign in with Google to record completed solo &amp; online duels to your archive.</p>
              <button type="button" id="btn-history-signin" className="folio-btn folio-btn-primary" onClick={onSignIn}>
                Sign in with Google
              </button>
            </div>
          ) : records.length === 0 ? (
            <div className="compendium-empty">
              <p className="folio-copy">
                No matches archived yet. Complete a Solo Expedition or Online 1v1 Duel to log your victory!
              </p>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="compendium-table">
                <thead>
                  <tr>
                    <th>Result</th>
                    <th>Mode</th>
                    <th>Your Biologist</th>
                    <th>Opponent</th>
                    <th>Biomass</th>
                    <th>Gen</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map(r => (
                    <tr key={r.id}>
                      <td>
                        <strong style={{ color: r.result === 'win' ? '#7ce5a2' : '#f89b9b' }}>
                          {r.result === 'win' ? 'Victory' : 'Defeat'}
                        </strong>
                      </td>
                      <td>{r.mode === 'online' ? 'Online 1v1' : 'Solo vs AI'}</td>
                      <td>{BIOLOGISTS[r.playerBiologist].name}</td>
                      <td>
                        {r.opponentName} ({BIOLOGISTS[r.opponentBiologist].name})
                      </td>
                      <td className="font-mono">
                        {r.finalBiomass} – {r.opponentBiomass}
                      </td>
                      <td className="font-mono">Gen {r.generations}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <AnchoredExplainer
        anchorRect={explainer?.anchorRect ?? null}
        entries={explainer?.entries ?? []}
        preferredSide="right"
      />
    </div>
  );
}

export const CARD_COUNT_TOTAL = Object.keys(CARDS).length;
