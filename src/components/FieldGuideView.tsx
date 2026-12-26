import React, { useState } from 'react';
import { BIOLOGISTS, CARDS, NICHES, STARTER_DECKS } from '../engine/cards';
import type { BiologistDef } from '../engine/types';
import type { MatchRecordDoc } from '../services/matchService';
import { AspectBadges, CardFrame } from './CardFrame';

interface FieldGuideViewProps {
  records: MatchRecordDoc[];
  isSignedIn: boolean;
  onSignIn: () => void;
}

export function FieldGuideView({ records, isSignedIn, onSignIn }: FieldGuideViewProps) {
  const [selectedBio, setSelectedBio] = useState<BiologistDef['id']>('aris');
  const [packFilter, setPackFilter] = useState<1 | 2 | 3>(1);

  const deck = STARTER_DECKS[selectedBio];
  const packIds = packFilter === 1 ? deck.pack1 : packFilter === 2 ? deck.pack2 : deck.pack3;
  const uniquePackIds = Array.from(new Set(packIds));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Career History Panel */}
      <section className="panel">
        <div className="board-header">
          <div>
            <h2 style={{ fontSize: '1.1rem' }}>Field Research Log (Match History)</h2>
            <p className="brand-sub" style={{ margin: '2px 0 0' }}>
              Recorded 1v1 victories and ecosystem milestones from your solo and online matches.
            </p>
          </div>
          {!isSignedIn && (
            <button id="btn-history-signin" className="btn btn-primary" onClick={onSignIn}>
              Sign in with Google
            </button>
          )}
        </div>

        {!isSignedIn ? (
          <div className="empty-state" style={{ marginTop: 12 }}>
            Sign in with Google to save completed matches and view your career win rate across sessions.
          </div>
        ) : records.length === 0 ? (
          <div className="empty-state" style={{ marginTop: 12 }}>
            No recorded matches yet. Finish a Solo or Online 1v1 match and click <strong>Save Match Record</strong>!
          </div>
        ) : (
          <div style={{ overflowX: 'auto', marginTop: 10 }}>
            <table className="table-clean">
              <thead>
                <tr>
                  <th>Result</th>
                  <th>Mode</th>
                  <th>Your Biologist</th>
                  <th>Opponent</th>
                  <th>Final Biomass</th>
                  <th>Gen</th>
                </tr>
              </thead>
              <tbody>
                {records.map(r => (
                  <tr key={r.id}>
                    <td>
                      <strong style={{ color: r.result === 'win' ? 'var(--brand-forest)' : 'var(--accent-rust)' }}>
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
      </section>

      {/* Biologists & 30-Card Starter Decks */}
      <section className="panel">
        <div className="board-header">
          <div>
            <h2 style={{ fontSize: '1.1rem' }}>Biologists &amp; Succession Packs</h2>
            <p className="brand-sub" style={{ margin: '2px 0 0' }}>
              Each 30-card deck splits into three 10-card Succession Packs that unlock your Biologist&apos;s Stage I–III abilities.
            </p>
          </div>
          <div className="nav-controls">
            {(['aris', 'mara'] as BiologistDef['id'][]).map(bid => (
              <button
                key={bid}
                className={`btn btn-sm ${selectedBio === bid ? 'btn-tab-active' : ''}`}
                onClick={() => setSelectedBio(bid)}
              >
                {BIOLOGISTS[bid].name}
              </button>
            ))}
          </div>
        </div>

        <div className="panel-inset" style={{ marginTop: 12 }}>
          <div className="bio-card-hero">
            <img
              src={`/art/biologists/${selectedBio}.webp`}
              alt={BIOLOGISTS[selectedBio].name}
              className="bio-portrait-frame bio-portrait-lg"
            />
            <div className="bio-card-meta">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <strong className="font-display" style={{ fontSize: '1.12rem' }}>
                    {BIOLOGISTS[selectedBio].name}
                  </strong>{' '}
                  <span className="brand-sub">— {BIOLOGISTS[selectedBio].title}</span>
                </div>
                <AspectBadges aspects={BIOLOGISTS[selectedBio].aspects} />
              </div>
              <p style={{ margin: '4px 0 8px', fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                {BIOLOGISTS[selectedBio].tagline}
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 8 }}>
                {BIOLOGISTS[selectedBio].stages.map((st, idx) => (
                  <div key={idx} className="stage-item unlocked">
                    {st}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 12, marginBottom: 10, flexWrap: 'wrap' }}>
          {([1, 2, 3] as const).map(tier => (
            <button
              key={tier}
              className={`btn btn-sm ${packFilter === tier ? 'btn-primary' : ''}`}
              onClick={() => setPackFilter(tier)}
            >
              Pack {['I — Pioneer', 'II — Thriving', 'III — Apex'][tier - 1]} (10 cards)
            </button>
          ))}
        </div>

        <div className="hand-grid">
          {uniquePackIds.map(id => {
            const count = packIds.filter(x => x === id).length;
            return (
              <div key={id} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <span className="font-mono" style={{ fontSize: '0.73rem', color: 'var(--ink-secondary)' }}>
                  {count}× in Pack {['I', 'II', 'III'][packFilter - 1]}
                </span>
                <CardFrame defId={id} />
              </div>
            );
          })}
        </div>
      </section>

      {/* Central Epoch Niches */}
      <section className="panel">
        <div className="board-header">
          <div>
            <h2 style={{ fontSize: '1.1rem' }}>Central Epoch Niches</h2>
            <p className="brand-sub" style={{ margin: '2px 0 0' }}>
              Gen 1 is Dawn Setup (no Niches). Gen 2–5 feature Value Niches; Gen 6+ unlock High-Biomass Apex Niches.
            </p>
          </div>
        </div>
        <div className="setup-grid" style={{ marginTop: 12 }}>
          {Object.values(NICHES).map(n => (
            <div key={n.id} className="niche-card">
              <div className="niche-banner">
                <img src={`/art/niches/${n.id}.webp`} alt={n.name} className="niche-banner-img" loading="lazy" />
                <div className="niche-banner-overlay">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong className="font-display niche-banner-title">{n.name}</strong>
                    <span className="niche-epoch-pill">Epoch {['I', 'II', 'III'][n.epoch - 1]}</span>
                  </div>
                  <div className="niche-banner-bounty">Bounty: {n.bountyLabel}</div>
                </div>
              </div>
              <div className="niche-slots">
                {n.slots.map(s => (
                  <div key={s.id} className="niche-slot">
                    <strong>
                      {s.label} ({s.role}
                      {s.max === 1 ? ' · Locks' : ' · Open'})
                    </strong>
                    <span style={{ color: 'var(--ink-secondary)' }}>
                      {[
                        s.bonusForage ? `+${s.bonusForage} Forage` : '',
                        s.bonusThreat ? `+${s.bonusThreat} Threat` : '',
                        s.protected ? 'Cannot be Stressed' : '',
                        s.hazardLosersStress ? 'Losers become Stressed' : '',
                        s.immuneToScare ? 'Immune to Scare' : '',
                        s.threatCountsAsForage ? 'Threat counts as Forage' : '',
                        s.canDisplaceHigherThreat ? 'Higher Threat Displaces' : '',
                        s.requiresPreyPresent ? 'Opens after 1+ Prey' : '',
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
      </section>
    </div>
  );
}

export const CARD_COUNT_TOTAL = Object.keys(CARDS).length;
