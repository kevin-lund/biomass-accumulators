import React, { useEffect, useState } from 'react';
import { TUTORIAL_CHAPTERS, TUTORIAL_STEPS, type TutorialStep } from '../engine/tutorialScript';
import { sfx } from '../services/sfx';

interface TutorialOverlayProps {
  stepIndex: number;
  coachHint: string | null;
  pausedForDusk: boolean;
  onNext: () => void;
  onBack: () => void;
  onJumpToStep: (idx: number) => void;
  onAutoDemo: () => void;
  onStartSolo: () => void;
  onExit: () => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function TutorialOverlay({
  stepIndex,
  coachHint,
  pausedForDusk,
  onNext,
  onBack,
  onJumpToStep,
  onAutoDemo,
  onStartSolo,
  onExit,
}: TutorialOverlayProps) {
  const step: TutorialStep | undefined = TUTORIAL_STEPS[stepIndex];
  const [spotRect, setSpotRect] = useState<SpotlightRect | null>(null);

  const isLastStep = stepIndex >= TUTORIAL_STEPS.length - 1;
  const isInteractive = Boolean(step?.interactivePrompt);

  useEffect(() => {
    if (!step?.spotlightSelector || pausedForDusk) {
      setSpotRect(null);
      return;
    }

    const measure = () => {
      const el = document.querySelector(step.spotlightSelector!) as HTMLElement | null;
      if (!el) {
        setSpotRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) {
        setSpotRect(null);
        return;
      }
      const pad = 8;
      setSpotRect({
        top: Math.max(4, r.top - pad),
        left: Math.max(4, r.left - pad),
        width: Math.min(window.innerWidth - 8, r.width + pad * 2),
        height: Math.min(window.innerHeight - 8, r.height + pad * 2),
      });
    };

    measure();
    const raf = window.requestAnimationFrame(measure);
    const t1 = window.setTimeout(measure, 180);
    const t2 = window.setTimeout(measure, 480);
    window.addEventListener('resize', measure);

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', measure);
    };
  }, [step?.id, step?.spotlightSelector, pausedForDusk]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (pausedForDusk) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onExit();
      } else if ((e.key === 'ArrowRight' || e.key === 'Enter') && !isInteractive) {
        e.preventDefault();
        if (isLastStep) onStartSolo();
        else if (step?.primaryActionLabel) onAutoDemo();
        else onNext();
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pausedForDusk, isInteractive, isLastStep, step?.primaryActionLabel, stepIndex, onExit, onNext, onBack, onAutoDemo, onStartSolo]);

  if (!step || pausedForDusk) return null;

  return (
    <div className="tutorial-overlay-root" aria-live="polite">
      {/* Non-blocking Luminous Spotlight Halo around the live tabletop element */}
      {spotRect && (
        <div
          className="tutorial-spotlight-ring"
          style={{
            top: `${spotRect.top}px`,
            left: `${spotRect.left}px`,
            width: `${spotRect.width}px`,
            height: `${spotRect.height}px`,
          }}
          aria-hidden="true"
        />
      )}

      {/* Compact Carved-Walnut & Brass Field Briefing Card */}
      <aside
        id="tutorial-coach-card"
        className={`tutorial-coach-card anchor-${step.cardAnchor} ${isInteractive ? 'is-interactive' : ''}`}
        role="region"
        aria-label={`Field Tutorial — ${step.title}`}
      >
        {/* Top Chapter Jump Rail + Exit */}
        <div className="tutorial-card-top">
          <div className="tutorial-chapter-rail" role="tablist" aria-label="Tutorial Chapters">
            {TUTORIAL_CHAPTERS.map(ch => {
              const active = step.chapter === ch.chapter;
              const completed = step.chapter > ch.chapter;
              return (
                <button
                  key={ch.chapter}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={`Chapter ${ch.chapter}: ${ch.shortLabel}`}
                  className={`tutorial-ch-pill ${active ? 'is-active' : completed ? 'is-done' : ''}`}
                  onClick={() => {
                    sfx.brassClick();
                    onJumpToStep(ch.stepIndex);
                  }}
                >
                  {ch.chapter}
                </button>
              );
            })}
          </div>
          <span className="tutorial-step-counter">
            {stepIndex + 1}/{TUTORIAL_STEPS.length}
          </span>
          <button
            type="button"
            id="btn-tutorial-exit"
            className="tutorial-exit-btn"
            onClick={() => {
              sfx.brassClick();
              onExit();
            }}
            title="Exit Field Tutorial (Esc)"
          >
            ✕ Exit
          </button>
        </div>

        {/* Eyebrow + Contrast Tag */}
        <div className="tutorial-meta-row">
          <span className="tutorial-chapter-kicker">
            CH {step.chapter} · {step.chapterTitle.toUpperCase()}
          </span>
          {step.contrastTag && <span className="tutorial-contrast-badge">{step.contrastTag}</span>}
        </div>

        <h2 className="font-display tutorial-title">{step.title}</h2>
        <p className="tutorial-body">{step.body}</p>

        {step.bullets && step.bullets.length > 0 && (
          <ul className="tutorial-bullets">
            {step.bullets.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
        )}

        {step.chips && step.chips.length > 0 && (
          <div className="tutorial-chips-row">
            {step.chips.map(c => (
              <span key={c.label} className={`tutorial-chip tone-${c.tone ?? 'gold'}`}>
                <span aria-hidden="true">{c.icon}</span>
                <span>{c.label}</span>
              </span>
            ))}
          </div>
        )}

        {/* Interactive Move Prompt + Optional Coach Hint */}
        {isInteractive && (
          <div className="tutorial-action-callout" id="tutorial-action-prompt">
            <span className="tutorial-action-kicker">YOUR MOVE</span>
            <span className="tutorial-action-text">{step.interactivePrompt}</span>
          </div>
        )}

        {coachHint && (
          <div className="tutorial-coach-hint" role="status">
            💡 {coachHint}
          </div>
        )}

        {/* Footer Controls */}
        <div className="tutorial-footer">
          <button
            type="button"
            id="btn-tutorial-back"
            className="tutorial-btn"
            disabled={stepIndex === 0}
            onClick={() => {
              sfx.brassClick();
              onBack();
            }}
          >
            ← Back
          </button>

          <div className="tutorial-footer-right">
            {isInteractive ? (
              <button
                type="button"
                id="btn-tutorial-show-me"
                className="tutorial-btn tutorial-btn-ghost"
                onClick={() => {
                  sfx.brassClick();
                  onAutoDemo();
                }}
                title="Watch this move play automatically and advance"
              >
                Show Me →
              </button>
            ) : isLastStep ? (
              <>
                <button
                  type="button"
                  id="btn-tutorial-lobby"
                  className="tutorial-btn"
                  onClick={() => {
                    sfx.brassClick();
                    onExit();
                  }}
                >
                  Lobby
                </button>
                <button
                  type="button"
                  id="btn-tutorial-start-solo"
                  className="tutorial-btn tutorial-btn-primary"
                  onClick={() => {
                    sfx.brassClick();
                    onStartSolo();
                  }}
                >
                  Begin Solo Expedition →
                </button>
              </>
            ) : step.primaryActionLabel ? (
              <button
                type="button"
                id="btn-tutorial-primary-action"
                className="tutorial-btn tutorial-btn-primary"
                onClick={() => {
                  sfx.brassClick();
                  onAutoDemo();
                }}
              >
                {step.primaryActionLabel}
              </button>
            ) : (
              <button
                type="button"
                id="btn-tutorial-next"
                className="tutorial-btn tutorial-btn-primary"
                onClick={() => {
                  sfx.brassClick();
                  onNext();
                }}
              >
                Next →
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
