import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { GameState } from '../engine/types';
import {
  buildGameFilePayload,
  buildMatchSummary,
  downloadGameFileJson,
  formatGameLogMarkdown,
  loadRecentReceipts,
  submitFieldReport,
  type GameFileExtras,
  type ReportCategory,
  type SubmittedReportReceipt,
} from '../services/feedbackService';
import { sfx } from '../services/sfx';

interface FieldReportModalProps {
  open: boolean;
  onClose: () => void;
  state: GameState | null;
  extras: GameFileExtras;
  reporterName?: string;
}

const CATEGORIES: Array<{ id: ReportCategory; icon: string; label: string; placeholder: string }> = [
  {
    id: 'bug',
    icon: '🐛',
    label: 'Bug',
    placeholder: 'What went wrong? (e.g. "Clicked Desert Ostrich and Niche slots didn’t highlight")',
  },
  {
    id: 'balance',
    icon: '⚖',
    label: 'Balance',
    placeholder: 'What felt too strong, weak, or snowbally? (Full board & timeline attach automatically)',
  },
  {
    id: 'ux',
    icon: '✨',
    label: 'UX / Clarity',
    placeholder: 'What felt confusing, clunky, or hard to read on screen?',
  },
  {
    id: 'idea',
    icon: '🃏',
    label: 'Card / Mechanic Idea',
    placeholder: 'Jot down a mechanic, card, or aspect idea to log for later…',
  },
  {
    id: 'note',
    icon: '📝',
    label: 'General Note',
    placeholder: 'Any quick playtest impression or note to surface in our next review…',
  },
];

export function FieldReportModal({
  open,
  onClose,
  state,
  extras,
  reporterName,
}: FieldReportModalProps) {
  const [category, setCategory] = useState<ReportCategory>('bug');
  const [note, setNote] = useState('');
  const [includeGameFile, setIncludeGameFile] = useState(Boolean(state));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSubmitted, setLastSubmitted] = useState<{ reportId: string; bytes: number } | null>(null);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<SubmittedReportReceipt[]>(() => loadRecentReceipts());
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (open) {
      setIncludeGameFile(Boolean(state));
      setError(null);
      setLastSubmitted(null);
      setCopiedMsg(null);
      setReceipts(loadRecentReceipts());
      window.setTimeout(() => textareaRef.current?.focus(), 40);
    }
  }, [open, state]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const summary = useMemo(
    () => (state ? buildMatchSummary(state, extras.localPlayer ?? 'p1') : null),
    [state, extras.localPlayer]
  );

  const activeCategory = CATEGORIES.find(c => c.id === category) ?? CATEGORIES[0];

  if (!open) return null;

  async function handleSubmit() {
    if (!note.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await submitFieldReport({
        category,
        note: note.trim(),
        includeGameFile: Boolean(state && includeGameFile),
        state,
        extras,
        reporterName,
      });
      sfx.phaseChime();
      setNote('');
      setLastSubmitted({ reportId: res.reportId, bytes: res.gameFileBytes });
      setReceipts(res.receipts);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyJson() {
    const payload = buildGameFilePayload(state, extras);
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      sfx.brassClick();
      setCopiedMsg('Copied full JSON game file!');
      window.setTimeout(() => setCopiedMsg(null), 2200);
    } catch {
      setError('Clipboard unavailable — use Download .json instead.');
    }
  }

  async function handleCopyMarkdown() {
    if (!state) return;
    try {
      await navigator.clipboard.writeText(formatGameLogMarkdown(state, extras.localPlayer ?? 'p1'));
      sfx.brassClick();
      setCopiedMsg('Copied Markdown match log!');
      window.setTimeout(() => setCopiedMsg(null), 2200);
    } catch {
      setError('Clipboard unavailable.');
    }
  }

  return (
    <div
      className="field-report-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Field Report Dispatch"
    >
      <div className="field-report-modal" onClick={e => e.stopPropagation()}>
        <div className="field-report-header">
          <div>
            <span className="folio-eyebrow">PLAYTEST TELEMETRY &amp; NOTES</span>
            <h2 className="font-display field-report-title">Dispatch Field Report</h2>
          </div>
          <button
            type="button"
            id="btn-close-report"
            className="dock-btn"
            onClick={() => {
              sfx.brassClick();
              onClose();
            }}
          >
            ✕ Close
          </button>
        </div>

        {/* Category Pills */}
        <div className="report-category-row">
          {CATEGORIES.map(c => (
            <button
              key={c.id}
              type="button"
              id={`report-cat-${c.id}`}
              className={`report-cat-pill ${category === c.id ? 'is-active' : ''}`}
              onClick={() => {
                sfx.brassClick();
                setCategory(c.id);
              }}
            >
              <span>{c.icon}</span>
              <span>{c.label}</span>
            </button>
          ))}
        </div>

        {/* Quick Note Textarea */}
        <textarea
          ref={textareaRef}
          id="input-field-report-note"
          className="report-textarea"
          rows={4}
          maxLength={4000}
          placeholder={activeCategory.placeholder}
          value={note}
          onChange={e => setNote(e.target.value)}
          onKeyDown={e => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              void handleSubmit();
            }
          }}
        />

        {/* Attached Game File Context Strip */}
        {state && summary ? (
          <label className="report-attachment-box">
            <input
              type="checkbox"
              checked={includeGameFile}
              onChange={e => setIncludeGameFile(e.target.checked)}
            />
            <div className="report-attachment-meta">
              <div className="report-attachment-head">
                <strong>Attach Complete Game File &amp; Action Timeline</strong>
                <span className="report-attachment-badge">Seed {summary.seed}</span>
              </div>
              <div className="report-attachment-sub">
                Gen {summary.generation} · Epoch {summary.epoch} · {summary.p1BioName} ({summary.p1Bio}B) vs {summary.p2BioName} ({summary.p2Bio}B) ·{' '}
                {summary.actionCount} logged actions · {summary.p1BoardCount + summary.p2BoardCount} board units + live UI diagnostics
              </div>
            </div>
          </label>
        ) : (
          <div className="report-attachment-empty">
            Reporting from Title / Menu — screen &amp; viewport diagnostics will attach automatically.
          </div>
        )}

        {error && (
          <div className="report-banner banner-error" role="alert">
            {error}
          </div>
        )}

        {lastSubmitted && (
          <div className="report-banner banner-ok" id="report-success-banner">
            ✓ Dispatched <strong>{lastSubmitted.reportId}</strong>
            {lastSubmitted.bytes > 0 ? ` with ${(lastSubmitted.bytes / 1024).toFixed(1)} KB game file` : ''} — ready for review next time you ask!
          </div>
        )}

        {copiedMsg && <div className="report-banner banner-ok">{copiedMsg}</div>}

        {/* Action Row */}
        <div className="report-actions-row">
          <div className="report-export-tools">
            {state && (
              <>
                <button type="button" className="dock-btn" onClick={() => void handleCopyMarkdown()}>
                  Copy Log
                </button>
                <button type="button" className="dock-btn" onClick={() => void handleCopyJson()}>
                  Copy JSON
                </button>
                <button
                  type="button"
                  className="dock-btn"
                  onClick={() => {
                    sfx.brassClick();
                    downloadGameFileJson(state, extras);
                  }}
                >
                  ⬇ .json
                </button>
              </>
            )}
          </div>
          <button
            type="button"
            id="btn-submit-field-report"
            className="report-submit-btn"
            disabled={!note.trim() || submitting}
            onClick={() => void handleSubmit()}
          >
            {submitting ? 'Dispatching…' : '⚑ Submit Field Report'}
          </button>
        </div>

        <div className="report-hotkey-hint">
          Tip: Press <kbd>`</kbd> anytime to jot a quick note · <kbd>⌘/Ctrl</kbd>+<kbd>Enter</kbd> to submit
        </div>

        {/* Recent Dispatched Receipts */}
        {receipts.length > 0 && (
          <div className="report-receipts">
            <div className="report-receipts-title">Recent Dispatches</div>
            <div className="report-receipts-list">
              {receipts.slice(0, 4).map(r => (
                <div key={`${r.reportId}-${r.createdAtIso}`} className="report-receipt-row">
                  <span className="receipt-id">{r.reportId}</span>
                  <span className={`receipt-cat cat-${r.category}`}>{r.category}</span>
                  <span className="receipt-note">{r.note}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
