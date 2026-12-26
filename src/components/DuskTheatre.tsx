import React, { useEffect, useMemo, useState } from 'react';
import { cardDef, otherPlayer } from '../engine/engine';
import type { DuskReport, PlayerId } from '../engine/types';
import { sfx } from '../services/sfx';

type DuskStepId = 'reveals' | 'niches' | 'census';

interface DuskTheatreProps {
  report: DuskReport;
  localPlayer: PlayerId;
  playerNames: Record<PlayerId, string>;
  onClose: () => void;
}

export function DuskTheatre({ report, localPlayer, playerNames, onClose }: DuskTheatreProps) {
  const oppId = otherPlayer(localPlayer);

  const steps = useMemo<DuskStepId[]>(() => {
    const list: DuskStepId[] = [];
    if (report.reveals.length > 0 || report.weatherEvents.length > 0) list.push('reveals');
    if (report.niches.length > 0) list.push('niches');
    list.push('census');
    return list;
  }, [report]);

  const [stepIdx, setStepIdx] = useState(0);
  const currentStep = steps[Math.min(stepIdx, steps.length - 1)];
  const isLastStep = stepIdx >= steps.length - 1;

  // Reset step index if report generation changes
  useEffect(() => {
    setStepIdx(0);
  }, [report.generation]);

  // Trigger subtle audio cues on each Dusk beat
  useEffect(() => {
    if (currentStep === 'reveals') sfx.cardFlip();
    else if (currentStep === 'niches') sfx.phaseChime();
    else if (currentStep === 'census') {
      if (report.census.winner === localPlayer) sfx.victoryFanfare();
      else sfx.brassClick();
    }
  }, [currentStep, report.census.winner, localPlayer]);

  const myBio = localPlayer === 'p1' ? report.census.p1Biomass : report.census.p2Biomass;
  const oppBio = oppId === 'p1' ? report.census.p1Biomass : report.census.p2Biomass;
  const goal = Math.max(1, report.census.biomassGoal);
  const myPct = Math.min(100, Math.round((myBio / goal) * 100));
  const oppPct = Math.min(100, Math.round((oppBio / goal) * 100));

  const stepMeta: Record<DuskStepId, { label: string; title: string }> = {
    reveals: { label: '1 · Reveals & Weather', title: 'Shadows Emerge at Dusk' },
    niches: { label: '2 · Niche Showdowns', title: 'Contested Niches Resolved' },
    census: {
      label: report.niches.length > 0 ? '3 · Census & Dawn' : 'Census & Dawn',
      title: report.census.winner
        ? 'Final Biomass Census Reached!'
        : `Generation ${report.generation} Census & Dawn Feeding`,
    },
  };

  function handleNext() {
    sfx.brassClick();
    if (isLastStep) {
      onClose();
    } else {
      setStepIdx(i => Math.min(steps.length - 1, i + 1));
    }
  }

  return (
    <div className="dusk-theatre-backdrop" role="dialog" aria-modal="true" aria-label="Dusk Resolution">
      <div className="dusk-theatre-folio">
        {/* Top Header + Interactive Step Breadcrumbs */}
        <header className="dusk-theatre-header">
          <div className="dusk-header-left">
            <span className="folio-eyebrow">GENERATION {report.generation} · DUSK RESOLUTION</span>
            <h2 className="font-display dusk-theatre-title">{stepMeta[currentStep].title}</h2>
          </div>

          <div className="dusk-step-pills">
            {steps.map((st, idx) => (
              <button
                key={st}
                type="button"
                className={`dusk-step-pill ${idx === stepIdx ? 'is-active' : idx < stepIdx ? 'is-done' : ''}`}
                onClick={() => {
                  sfx.brassClick();
                  setStepIdx(idx);
                }}
              >
                {stepMeta[st].label}
              </button>
            ))}
          </div>
        </header>

        {/* STEP 1: LURKER FLIPS, DRIFT DROPS & WEATHER */}
        {currentStep === 'reveals' && (
          <div className="dusk-stage dusk-stage-reveals">
            {report.reveals.length > 0 && (
              <div className="dusk-reveals-grid">
                {report.reveals.map((rev, i) => {
                  const def = cardDef(rev.defId);
                  const isMine = rev.owner === localPlayer;
                  return (
                    <div
                      key={`${rev.defId}-${i}`}
                      className={`dusk-reveal-card ${isMine ? 'is-mine' : 'is-rival'} ${rev.kind === 'lurk_flip' ? 'anim-lurk-flip' : 'anim-drift-drop'}`}
                      style={{ animationDelay: `${i * 110}ms` }}
                    >
                      <div className="dusk-reveal-art-wrap">
                        <img src={`/art/cards/${rev.defId}.webp`} alt={def.name} className="dusk-reveal-art" />
                        <span className={`dusk-reveal-badge ${rev.kind === 'lurk_flip' ? 'badge-lurk' : 'badge-drift'}`}>
                          {rev.kind === 'lurk_flip' ? 'LURK REVEALED' : 'DRIFT LANDED'}
                        </span>
                      </div>
                      <div className="dusk-reveal-body">
                        <div className="dusk-reveal-owner">{isMine ? 'You' : playerNames[rev.owner]}</div>
                        <strong className="font-display dusk-reveal-name">{def.name}</strong>
                        <div className="dusk-reveal-loc">
                          {rev.nicheName} · {rev.slotLabel}
                        </div>
                        {rev.note && <div className="dusk-reveal-note">⚡ {rev.note}</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {report.weatherEvents.length > 0 && (
              <div className="dusk-weather-strip">
                <span className="dusk-weather-tag">☀ WEATHER IMPACT</span>
                <div className="dusk-weather-list">
                  {report.weatherEvents.map((evt, idx) => (
                    <div key={idx} className="dusk-weather-item">
                      {evt}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: CONTESTED NICHE SHOWDOWNS */}
        {currentStep === 'niches' && (
          <div className="dusk-stage dusk-stage-niches">
            <div className="dusk-niches-grid">
              {report.niches.map((nr, idx) => {
                const mySide = localPlayer === 'p1' ? nr.p1 : nr.p2;
                const oppSide = oppId === 'p1' ? nr.p1 : nr.p2;
                const wonByMe = nr.winner === localPlayer;
                const wonByOpp = nr.winner === oppId;
                const sealText = wonByMe ? 'YOU CLAIMED' : wonByOpp ? 'RIVAL CLAIMED' : 'UNCONTESTED';
                const sealCls = wonByMe ? 'seal-win' : wonByOpp ? 'seal-loss' : 'seal-tie';
                const totalEff = Math.max(1, mySide.effectiveForage + oppSide.effectiveForage);
                const myEffPct =
                  mySide.effectiveForage === 0 && oppSide.effectiveForage === 0
                    ? 50
                    : Math.round((mySide.effectiveForage / totalEff) * 100);

                return (
                  <article
                    key={nr.nicheId}
                    className={`dusk-niche-card ${wonByMe ? 'is-won' : wonByOpp ? 'is-lost' : ''}`}
                    style={{ animationDelay: `${idx * 140}ms` }}
                  >
                    <div className="dusk-niche-banner">
                      <img src={`/art/niches/${nr.nicheId}.webp`} alt={nr.nicheName} className="dusk-niche-img" />
                      <div className="dusk-niche-scrim" />
                      <div className="dusk-niche-banner-content">
                        <div>
                          <h3 className="font-display dusk-niche-name">{nr.nicheName}</h3>
                          <span className="dusk-niche-bounty-lbl">★ {nr.bountyLabel}</span>
                        </div>
                        <span className={`dusk-verdict-seal ${sealCls}`}>{sealText}</span>
                      </div>
                    </div>

                    {/* Side-by-side Forage vs Threat breakdown */}
                    <div className="dusk-showdown-body">
                      <div className="dusk-tug-summary">
                        <div className="dusk-side-score side-me">
                          <span className="side-lbl">You</span>
                          <strong className="side-eff">{mySide.effectiveForage}F</strong>
                          <span className="side-math">
                            ({mySide.forage}F{mySide.unshieldedThreat > 0 ? ` − ${mySide.unshieldedThreat} Scare` : ''}
                            {mySide.threat > 0 ? ` · ${mySide.threat}T` : ''})
                          </span>
                          {mySide.overwhelmed && <span className="dusk-overwhelmed-tag">OVERWHELMED!</span>}
                        </div>

                        <div className="dusk-tug-track">
                          <div className="dusk-tug-fill" style={{ width: `${myEffPct}%` }} />
                        </div>

                        <div className="dusk-side-score side-opp">
                          <span className="side-lbl">{playerNames[oppId]}</span>
                          <strong className="side-eff">{oppSide.effectiveForage}F</strong>
                          <span className="side-math">
                            ({oppSide.forage}F{oppSide.unshieldedThreat > 0 ? ` − ${oppSide.unshieldedThreat} Scare` : ''}
                            {oppSide.threat > 0 ? ` · ${oppSide.threat}T` : ''})
                          </span>
                          {oppSide.overwhelmed && <span className="dusk-overwhelmed-tag">OVERWHELMED!</span>}
                        </div>
                      </div>

                      {/* Committed Units Roster */}
                      <div className="dusk-units-columns">
                        <div className="dusk-units-col">
                          {mySide.units.length === 0 ? (
                            <span className="dusk-empty-side">No organisms sent</span>
                          ) : (
                            mySide.units.map(u => (
                              <div
                                key={u.uid}
                                className={`dusk-unit-pill mine ${u.stressedAfter ? 'is-casualty' : ''}`}
                              >
                                <img src={`/art/cards/${u.defId}.webp`} alt={u.name} className="dusk-unit-thumb" />
                                <div className="dusk-unit-meta">
                                  <span className="dusk-unit-name">{u.name}</span>
                                  <span className="dusk-unit-sub">
                                    {u.slotLabel} · {u.kind === 'Prey' ? `${u.forage}F` : `${u.threat}T`}
                                    {u.stressedAfter ? ` · ⚠ ${u.stressReason}` : ''}
                                  </span>
                                </div>
                              </div>
                            ))
                          )}
                        </div>

                        <div className="dusk-units-col">
                          {oppSide.units.length === 0 ? (
                            <span className="dusk-empty-side">No organisms sent</span>
                          ) : (
                            oppSide.units.map(u => (
                              <div
                                key={u.uid}
                                className={`dusk-unit-pill theirs ${u.stressedAfter ? 'is-casualty' : ''}`}
                              >
                                <img src={`/art/cards/${u.defId}.webp`} alt={u.name} className="dusk-unit-thumb" />
                                <div className="dusk-unit-meta">
                                  <span className="dusk-unit-name">{u.name}</span>
                                  <span className="dusk-unit-sub">
                                    {u.slotLabel} · {u.kind === 'Prey' ? `${u.forage}F` : `${u.threat}T`}
                                    {u.stressedAfter ? ` · ⚠ ${u.stressReason}` : ''}
                                  </span>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Bounty Awarded Callout */}
                      {nr.bountySummary && (
                        <div className={`dusk-bounty-strip ${wonByMe ? 'mine' : 'theirs'}`}>
                          <strong>Bounty Awarded:</strong> {nr.bountySummary}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 3: CENSUS BIOMASS TALLY & DAWN FEEDING RIPPLES */}
        {currentStep === 'census' && (
          <div className="dusk-stage dusk-stage-census">
            {report.niches.length === 0 && (
              <div className="dusk-gen1-note">
                Generation 1 Setup Complete — Central Contested Niches unlock across the Horizon in Generation 2!
              </div>
            )}

            <div className="dusk-census-bars">
              <div className="census-row">
                <div className="census-row-head">
                  <strong className="census-actor">You</strong>
                  <span className="census-nums">
                    <strong>{myBio}</strong> / {goal} Healthy Biomass
                  </span>
                </div>
                <div className="census-track">
                  <div className={`census-fill fill-me ${myBio >= goal ? 'is-goal' : ''}`} style={{ width: `${myPct}%` }} />
                </div>
              </div>

              <div className="census-row">
                <div className="census-row-head">
                  <strong className="census-actor">{playerNames[oppId]}</strong>
                  <span className="census-nums">
                    <strong>{oppBio}</strong> / {goal} Healthy Biomass
                  </span>
                </div>
                <div className="census-track">
                  <div className={`census-fill fill-opp ${oppBio >= goal ? 'is-goal' : ''}`} style={{ width: `${oppPct}%` }} />
                </div>
              </div>
            </div>

            {report.census.tiedSuddenDeath && (
              <div className="dusk-sudden-death">
                ⚔ Tied at {myBio} Biomass! Sudden Death Generation begins!
              </div>
            )}

            {/* Dawn Top-Down Feeding Ripple Summary */}
            {!report.census.winner && (
              <div className="dusk-dawn-feeding">
                <div className="dusk-feeding-head">
                  <span className="folio-eyebrow">DAWN TOP-DOWN FEEDING (GEN {report.generation + 1})</span>
                  <span className="dusk-feeding-hint">Predators → Prey → Plants Regrow → Refresh Ready</span>
                </div>
                {report.dawnFeedingEvents.length === 0 ? (
                  <div className="dusk-feeding-clean">
                    ✓ All ecosystems fed cleanly! Every healthy organism refreshed for Generation {report.generation + 1}.
                  </div>
                ) : (
                  <div className="dusk-feeding-list">
                    {report.dawnFeedingEvents.map((ev, idx) => (
                      <div key={idx} className={`dusk-feeding-pill kind-${ev.kind}`}>
                        <img src={`/art/cards/${ev.defId}.webp`} alt={ev.name} className="dusk-feeding-thumb" />
                        <span>
                          {ev.kind === 'starved' ? '⚠ ' : '✦ '}
                          {ev.text}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Footer Action Bar */}
        <footer className="dusk-theatre-footer">
          {!isLastStep ? (
            <button type="button" id="btn-dusk-skip" className="folio-btn" onClick={onClose}>
              Skip to Next Gen
            </button>
          ) : (
            <span className="dusk-footer-note">
              {report.census.winner ? 'Match Complete' : `Ready for Generation ${report.generation + 1}`}
            </span>
          )}
          <button
            type="button"
            id="btn-dusk-next"
            className="folio-btn folio-btn-primary"
            onClick={handleNext}
          >
            {!isLastStep
              ? `Next: ${stepMeta[steps[stepIdx + 1]].label} →`
              : report.census.winner
                ? 'View Final Climax →'
                : `Continue to Gen ${report.generation + 1} →`}
          </button>
        </footer>
      </div>
    </div>
  );
}
