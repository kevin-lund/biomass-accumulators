import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { GameState } from '../engine/types';
import {
  buildGameFilePayload,
  buildMatchSummary,
  downloadGameFileJson,
  flushPendingFieldReports,
  formatGameLogMarkdown,
  loadPendingReports,
  loadRecentReceipts,
  submitFieldReport,
  subscribePendingReports,
  type GameFileExtras,
  type PendingFieldReport,
  type ReportCategory,
  type SubmittedReportReceipt,
} from '../services/feedbackService';
import { sfx } from '../services/sfx';
import { auth } from '../firebase';

interface FieldReportModalProps {
  open: boolean;
  onClose: () => void;
  state: GameState | null;
  extras: GameFileExtras;
  reporterName?: string;
  /** When true (during a match), docks as a non-blocking corner pad so the board stays visible and auto-closes on submit */
  docked?: boolean;
  onSubmitted?: (info: { reportId: string; bytes: number; category: ReportCategory; queuedOffline?: boolean }) => void;
}

const CATEGORIES: Array<{ id: ReportCategory; icon: string; label: string; placeholder: string }> = [
  {
    id: 'note',
    icon: '📝',
    label: 'Note',
    placeholder: 'Quick playtest note… (Enter to save, Shift+Enter for new line)',
  },
  {
    id: 'bug',
    icon: '🐛',
    label: 'Bug',
    placeholder: 'What went wrong? Full board state & action timeline attach automatically…',
  },
  {
    id: 'balance',
    icon: '⚖',
    label: 'Balance',
    placeholder: 'What felt too strong, weak, or snowbally right here?',
  },
  {
    id: 'ux',
    icon: '✨',
    label: 'UX',
    placeholder: 'What felt confusing, clunky, or hard to read on screen?',
  },
  {
    id: 'idea',
    icon: '🃏',
    label: 'Idea',
    placeholder: 'Card, keyword, or mechanic idea to log for later…',
  },
];

export function FieldReportModal({
  open,
  onClose,
  state,
  extras,
  reporterName,
  docked = false,
  onSubmitted,
}: FieldReportModalProps) {
  const [category, setCategory] = useState<ReportCategory>('note');
  const [note, setNote] = useState('');
  const [includeGameFile, setIncludeGameFile] = useState(Boolean(state));
  const [submitting, setSubmitting] = useState(false);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSubmitted, setLastSubmitted] = useState<{ reportId: string; bytes: number; queuedOffline?: boolean } | null>(null);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<SubmittedReportReceipt[]>(() => loadRecentReceipts());
  const [pendingReports, setPendingReports] = useState<PendingFieldReport[]>(() => loadPendingReports());
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    return subscribePendingReports(list => {
      setPendingReports(list);
      setReceipts(loadRecentReceipts());
    });
  }, []);

  useEffect(() => {
    if (open) {
      setIncludeGameFile(Boolean(state));
      setError(null);
      setLastSubmitted(null);
      setCopiedMsg(null);
      setReceipts(loadRecentReceipts());
      setPendingReports(loadPendingReports());
      window.setTimeout(() => textareaRef.current?.focus(), 30);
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
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
  const macroLabel = isMac ? '⌘F' : 'Ctrl+F';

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
      setReceipts(res.receipts);
      setPendingReports(loadPendingReports());
      onSubmitted?.({
        reportId: res.reportId,
        bytes: res.gameFileBytes,
        category,
        queuedOffline: res.queuedOffline,
      });
      if (docked) {
        onClose();
      } else {
        setLastSubmitted({
          reportId: res.reportId,
          bytes: res.gameFileBytes,
          queuedOffline: res.queuedOffline,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSyncPending() {
    if (syncingQueue) return;
    setSyncingQueue(true);
    setError(null);
    try {
      const res = await flushPendingFieldReports();
      setReceipts(loadRecentReceipts());
      setPendingReports(loadPendingReports());
      if (res.synced > 0) {
        sfx.phaseChime();
        setCopiedMsg(`Synced ${res.synced} queued note${res.synced === 1 ? '' : 's'}!`);
        window.setTimeout(() => setCopiedMsg(null), 2600);
      } else if (res.lastError) {
        setError(res.lastError);
      }
    } finally {
      setSyncingQueue(false);
    }
  }

  async function handleCopyJson() {
    const payload = buildGameFilePayload(state, extras);
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      sfx.brassClick();
      setCopiedMsg('Copied JSON game file!');
      window.setTimeout(() => setCopiedMsg(null), 2000);
    } catch {
      setError('Clipboard unavailable — use ⬇ .json instead.');
    }
  }

  async function handleCopyMarkdown() {
    if (!state) return;
    try {
      await navigator.clipboard.writeText(formatGameLogMarkdown(state, extras.localPlayer ?? 'p1'));
      sfx.brassClick();
      setCopiedMsg('Copied Markdown log!');
      window.setTimeout(() => setCopiedMsg(null), 2000);
    } catch {
      setError('Clipboard unavailable.');
    }
  }

  const cardBody = (
    <div
      className={`field-report-modal ${docked ? 'is-docked-pad' : ''}`}
      onClick={e => e.stopPropagation()}
      role="dialog"
      aria-label="Quick Field Note"
    >
      <div className="field-report-header">
        <div>
          <span className="folio-eyebrow">
            {docked ? 'QUICK FIELD NOTE · AI PAUSED' : 'PLAYTEST TELEMETRY & NOTES'}
          </span>
          <h2 className="font-display field-report-title">
            {docked ? 'Jot a Playtest Note' : 'Dispatch Field Report'}
          </h2>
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
          ✕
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
              textareaRef.current?.focus();
            }}
          >
            <span>{c.icon}</span>
            <span>{c.label}</span>
          </button>
        ))}
      </div>

      {/* Rapid Note Textarea: Enter submits immediately; Shift+Enter adds newline */}
      <textarea
        ref={textareaRef}
        id="input-field-report-note"
        className="report-textarea"
        rows={docked ? 3 : 4}
        maxLength={4000}
        placeholder={activeCategory.placeholder}
        value={note}
        onChange={e => setNote(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && (!e.shiftKey || e.metaKey || e.ctrlKey)) {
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
              <strong>{docked ? 'Auto-attach Game File' : 'Attach Complete Game File & Action Timeline'}</strong>
              <span className="report-attachment-badge">
                G{summary.generation} · {summary.actionCount} acts
              </span>
            </div>
            <div className="report-attachment-sub">
              Seed {summary.seed} · {summary.p1Bio}–{summary.p2Bio} Bio · {summary.p1BoardCount + summary.p2BoardCount} units + live UI state
            </div>
          </div>
        </label>
      ) : (
        <div className="report-attachment-empty">
          Reporting from Title / Menu — screen &amp; viewport diagnostics attach automatically.
        </div>
      )}

      {error && (
        <div className="report-banner banner-error" role="alert">
          {error}
        </div>
      )}

      {lastSubmitted && (
        <div className="report-banner banner-ok" id="report-success-banner">
          {lastSubmitted.queuedOffline ? (
            <>
              ☁ Saved offline as <strong>{lastSubmitted.reportId}</strong> — will auto-sync once you&apos;re back online!
            </>
          ) : (
            <>
              ✓ Dispatched <strong>{lastSubmitted.reportId}</strong>
              {lastSubmitted.bytes > 0 ? ` (${(lastSubmitted.bytes / 1024).toFixed(1)} KB)` : ''} — ready for review!
            </>
          )}
        </div>
      )}

      {pendingReports.length > 0 && (
        <div
          className="report-banner banner-ok"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}
        >
          <span>
            ☁ <strong>{pendingReports.length}</strong> offline note{pendingReports.length === 1 ? '' : 's'} queued
            {typeof navigator !== 'undefined' && navigator.onLine === false ? ' (offline)' : ''}
          </span>
          <button
            type="button"
            className="dock-btn"
            disabled={syncingQueue}
            onClick={() => void handleSyncPending()}
          >
            {syncingQueue ? 'Syncing…' : 'Sync Now'}
          </button>
        </div>
      )}

      {copiedMsg && <div className="report-banner banner-ok">{copiedMsg}</div>}

      {/* Action Row */}
      <div className="report-actions-row">
        <div className="report-export-tools">
          {state && (
            <>
              <button type="button" className="dock-btn" onClick={() => void handleCopyMarkdown()}>
                Log
              </button>
              <button type="button" className="dock-btn" onClick={() => void handleCopyJson()}>
                JSON
              </button>
              <button
                type="button"
                className="dock-btn"
                title="Download full replay JSON"
                onClick={() => {
                  sfx.brassClick();
                  downloadGameFileJson(state, extras);
                }}
              >
                ⬇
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
          {submitting ? 'Saving…' : '⚑ Save Note ↵'}
        </button>
      </div>

      <div className="report-hotkey-hint">
        <kbd>{macroLabel}</kbd> or <kbd>`</kbd> toggle · <kbd>Enter</kbd> save · <kbd>Esc</kbd> close
        {' · '}
        {auth.currentUser ? (
          <span title={`Verified account: ${auth.currentUser.email || auth.currentUser.uid}`}>
            ✓ {auth.currentUser.displayName || auth.currentUser.email || 'Signed in'}
          </span>
        ) : (
          <span title="Guest notes are isolated as external playtester feedback — sign in on the Title Screen to tag notes as verified owner">
            Guest (external queue)
          </span>
        )}
      </div>

      {/* Recent Dispatched Receipts */}
      {receipts.length > 0 && (
        <div className="report-receipts">
          <div className="report-receipts-title">Saved Notes ({receipts.length})</div>
          <div className="report-receipts-list">
            {receipts.slice(0, docked ? 3 : 4).map(r => (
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
  );

  if (docked) {
    return <div className="field-report-dock-anchor">{cardBody}</div>;
  }

  return (
    <div
      className="field-report-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Field Report Dispatch"
    >
      {cardBody}
    </div>
  );
}
