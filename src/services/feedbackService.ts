import { BIOLOGISTS, NICHES } from '../engine/cards';
import { cardDef, evaluateNiche, getPlayerBiomass } from '../engine/engine';
import type { GameState, PlayerId } from '../engine/types';
import { auth } from '../firebase';

export type ReportCategory = 'bug' | 'balance' | 'ux' | 'idea' | 'note';

export interface UiTraceEntry {
  at: string;
  event: string;
  detail?: string;
}

export interface SubmittedReportReceipt {
  reportId: string;
  category: ReportCategory;
  note: string;
  createdAtIso: string;
  hasGameFile: boolean;
  queuedOffline?: boolean;
}

export interface PendingFieldReport {
  localId: string;
  category: ReportCategory;
  note: string;
  mode: string;
  screen: string;
  includeGameFile: boolean;
  summary: ReturnType<typeof buildMatchSummary> | null;
  clientContext: Record<string, unknown>;
  gameFile?: unknown;
  queuedAtIso: string;
  /** True when user was signed in at capture time — prevents silent downgrade to anonymous guest queue */
  requiresAuth: boolean;
  expectedUid?: string;
  lastError?: string;
}

const MAX_TRACE = 40;
const RECEIPTS_STORAGE_KEY = 'biomass_submitted_reports_v1';
const PENDING_STORAGE_KEY = 'biomass_pending_reports_v1';
const REQUEST_TIMEOUT_MS = 10_000;
const uiTraceBuffer: UiTraceEntry[] = [];
const pendingListeners = new Set<(pending: PendingFieldReport[]) => void>();
let globalListenersAttached = false;
let activeFlushPromise: Promise<{ synced: number; remaining: number; lastError?: string }> | null = null;

function notifyPendingListeners(list: PendingFieldReport[]): void {
  for (const fn of pendingListeners) {
    try {
      fn(list);
    } catch {
      // ignore subscriber errors
    }
  }
}

export function loadPendingReports(): PendingFieldReport[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PENDING_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingFieldReport[]) : [];
  } catch {
    return [];
  }
}

function writePendingReports(list: PendingFieldReport[]): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (list.length === 0) {
      window.localStorage.removeItem(PENDING_STORAGE_KEY);
    } else {
      window.localStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(list));
    }
    notifyPendingListeners(list);
    return true;
  } catch {
    return false;
  }
}

export function enqueuePendingReport(item: PendingFieldReport): PendingFieldReport[] {
  const existing = loadPendingReports().filter(p => p.localId !== item.localId);
  const next = [...existing, item];
  if (writePendingReports(next)) return next;

  // Quota fallback: keep the note & summary, drop bulky gameFile JSON rather than losing user feedback
  const trimmed: PendingFieldReport = {
    ...item,
    includeGameFile: false,
    gameFile: undefined,
    clientContext: {
      ...item.clientContext,
      gameFileDroppedForOfflineQuota: true,
    },
  };
  const nextTrimmed = [...existing, trimmed];
  writePendingReports(nextTrimmed);
  return nextTrimmed;
}

export function subscribePendingReports(listener: (pending: PendingFieldReport[]) => void): () => void {
  pendingListeners.add(listener);
  listener(loadPendingReports());
  return () => {
    pendingListeners.delete(listener);
  };
}

export function recordUiTrace(event: string, detail?: string): void {
  uiTraceBuffer.push({
    at: new Date().toISOString().slice(11, 23),
    event,
    ...(detail ? { detail: detail.slice(0, 240) } : {}),
  });
  if (uiTraceBuffer.length > MAX_TRACE) {
    uiTraceBuffer.splice(0, uiTraceBuffer.length - MAX_TRACE);
  }
}

export function getUiTraceSnapshot(): UiTraceEntry[] {
  return [...uiTraceBuffer];
}

export function initGlobalDiagnosticListeners(): void {
  if (globalListenersAttached || typeof window === 'undefined') return;
  globalListenersAttached = true;

  window.addEventListener('error', ev => {
    recordUiTrace('window_error', `${ev.message} (${ev.filename}:${ev.lineno})`);
  });
  window.addEventListener('unhandledrejection', ev => {
    const reason = ev.reason instanceof Error ? ev.reason.message : String(ev.reason);
    recordUiTrace('unhandled_rejection', reason);
  });
  window.addEventListener('online', () => {
    recordUiTrace('network_online', 'Flushing offline field reports');
    void flushPendingFieldReports();
  });
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) {
        void flushPendingFieldReports();
      }
    });
  }
  if (navigator.onLine !== false && loadPendingReports().length > 0) {
    void flushPendingFieldReports();
  }
}

export function loadRecentReceipts(): SubmittedReportReceipt[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECEIPTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SubmittedReportReceipt[]).slice(0, 12) : [];
  } catch {
    return [];
  }
}

function saveReceipt(receipt: SubmittedReportReceipt): SubmittedReportReceipt[] {
  const next = [receipt, ...loadRecentReceipts().filter(r => r.reportId !== receipt.reportId)].slice(0, 12);
  try {
    window.localStorage.setItem(RECEIPTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export interface GameFileExtras {
  mode: 'solo' | 'online' | 'title' | 'tutorial';
  screen: string;
  localPlayer?: PlayerId;
  roomCode?: string;
  activeIntent?: unknown;
  selectedUnitUid?: string | null;
  errorMsg?: string | null;
  duskTheatreOpen?: boolean;
}

export function buildMatchSummary(state: GameState, localPlayer: PlayerId = 'p1') {
  const p1 = state.players.p1;
  const p2 = state.players.p2;
  return {
    seed: state.seed,
    generation: state.generation,
    epoch: state.players[localPlayer].epoch,
    phase: state.phase,
    activePlayer: state.activePlayer,
    initiative: state.initiative,
    p1Name: p1.name,
    p2Name: p2.name,
    p1BioName: BIOLOGISTS[p1.biologistId]?.name ?? p1.biologistId,
    p2BioName: BIOLOGISTS[p2.biologistId]?.name ?? p2.biologistId,
    p1Bio: getPlayerBiomass(state, 'p1'),
    p2Bio: getPlayerBiomass(state, 'p2'),
    biomassGoal: state.biomassGoal,
    actionCount: state.actionHistory?.length ?? state.actionSeq ?? 0,
    p1BoardCount: p1.board.length,
    p2BoardCount: p2.board.length,
    activeNiches: state.activeNiches.map(id => NICHES[id]?.name ?? id),
  };
}

export function buildGameFilePayload(
  state: GameState | null,
  extras: GameFileExtras
) {
  const localPlayer = extras.localPlayer ?? 'p1';
  const liveNiches = state
    ? state.activeNiches.map(nid => ({
        nicheId: nid,
        name: NICHES[nid]?.name ?? nid,
        evaluation: evaluateNiche(state, nid, false),
      }))
    : [];

  return {
    schemaVersion: 'biomass-game-file-v1',
    capturedAtIso: new Date().toISOString(),
    mode: extras.mode,
    screen: extras.screen,
    roomCode: extras.roomCode ?? null,
    localPlayer,
    summary: state ? buildMatchSummary(state, localPlayer) : null,
    liveNiches,
    state,
    uiDiagnostics: {
      viewport: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown',
      url: typeof window !== 'undefined' ? window.location.href : '',
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      activeIntent: extras.activeIntent ?? null,
      selectedUnitUid: extras.selectedUnitUid ?? null,
      errorMsg: extras.errorMsg ?? null,
      duskTheatreOpen: Boolean(extras.duskTheatreOpen),
      recentUiTrace: getUiTraceSnapshot(),
    },
  };
}

export function formatGameLogMarkdown(state: GameState, localPlayer: PlayerId = 'p1'): string {
  const sum = buildMatchSummary(state, localPlayer);
  const lines: string[] = [
    `# Biomass Accumulators — Match Log (Seed ${sum.seed})`,
    `- **Matchup:** ${sum.p1Name} (${sum.p1BioName}) vs ${sum.p2Name} (${sum.p2BioName})`,
    `- **Progress:** Gen ${sum.generation} (Epoch ${sum.epoch}) · Phase: ${sum.phase} · Score: ${sum.p1Bio}–${sum.p2Bio} / ${sum.biomassGoal} Bio`,
    `- **Active Niches:** ${sum.activeNiches.length > 0 ? sum.activeNiches.join(', ') : 'None (Gen 1 Setup)'}`,
    '',
    '## Current Board State',
  ];

  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const p = state.players[pid];
    lines.push(`### ${p.name} (${BIOLOGISTS[p.biologistId].name}, Epoch ${p.epoch}, ${getPlayerBiomass(state, pid)} Bio)`);
    lines.push(`- Hand (${p.hand.length}): ${p.hand.map(id => cardDef(id).name).join(', ') || '(empty)'}`);
    if (p.board.length === 0) {
      lines.push(`- Board: (empty)`);
    } else {
      for (const u of p.board) {
        const name = u.isWasteland ? 'Wasteland' : cardDef(u.defId).name;
        const flags = [
          u.stressed ? 'STRESSED' : '',
          u.exerted ? 'EXERTED' : '',
          u.parched ? 'PARCHED' : '',
          u.acclimating ? 'ACCLIMATING' : '',
          u.parasiteFor ? 'PARASITE' : '',
          u.location.zone === 'niche' ? `In ${NICHES[u.location.nicheId]?.name ?? u.location.nicheId}:${u.location.slotId}` : u.location.zone === 'drift' ? 'Drifting' : 'Home',
        ].filter(Boolean).join(', ');
        lines.push(`- **${name}** (${u.uid}) — ${flags}`);
      }
    }
  }

  const hist = state.actionHistory ?? [];
  lines.push('', `## Detailed Action Timeline (${hist.length} actions)`);
  for (const h of hist) {
    const mana = h.manaPaid
      ? ` · Energy: ${[...h.manaPaid.plants, ...h.manaPaid.bonus.map(b => `+${b}`)].join(', ')}`
      : '';
    const slot = h.nicheId ? ` @ ${NICHES[h.nicheId]?.name ?? h.nicheId}${h.slotId ? ` (${h.slotId})` : ''}` : '';
    const delta =
      h.p1BioDelta || h.p2BioDelta
        ? ` · Bio Δ (P1 ${h.p1BioDelta >= 0 ? '+' : ''}${h.p1BioDelta}, P2 ${h.p2BioDelta >= 0 ? '+' : ''}${h.p2BioDelta})`
        : '';
    lines.push(
      `- **#${h.seq} [G${h.gen} E${h.epoch}] ${h.actorName}** — \`${h.actionType}\`${h.cardName ? ` **${h.cardName}**` : ''}${h.targetName ? ` → ${h.targetName}` : ''}${slot}${mana}${delta}`
    );
    for (const l of h.logLines) {
      lines.push(`  - ${l}`);
    }
  }

  return lines.join('\n');
}

function generateLocalQueueId(): string {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `LOCAL-${rand}`;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(url, { ...init, signal: controller?.signal });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

type PostOutcome =
  | {
      kind: 'ok';
      reportId: string;
      createdAtIso: string;
      gameFileBytes: number;
      trustLevel: 'owner' | 'signed_in' | 'anonymous';
      isOwner: boolean;
    }
  | { kind: 'retryable'; reason: string }
  | { kind: 'fatal'; error: string };

async function postPendingPayload(item: PendingFieldReport): Promise<PostOutcome> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { kind: 'retryable', reason: 'Offline — waiting for connection' };
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const currentUser = auth.currentUser;

  if (item.requiresAuth) {
    if (!currentUser) {
      return { kind: 'retryable', reason: 'Waiting for Google sign-in session to restore' };
    }
    try {
      const token = await currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch {
      // Never silently downgrade a signed-in user's note to the anonymous external queue!
      return { kind: 'retryable', reason: 'Auth token refresh failed offline — queued for verified sync' };
    }
  } else if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch {
      return { kind: 'retryable', reason: 'Auth token refresh failed — queued for retry' };
    }
  }

  let res: Response;
  try {
    res = await fetchWithTimeout(
      '/api/feedback',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          category: item.category,
          note: item.note,
          mode: item.mode,
          screen: item.screen,
          includeGameFile: item.includeGameFile,
          summary: item.summary,
          clientContext: {
            ...item.clientContext,
            queuedOfflineAtIso: item.queuedAtIso,
          },
          gameFile: item.gameFile,
        }),
      },
      REQUEST_TIMEOUT_MS
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return { kind: 'retryable', reason: msg };
  }

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    reportId?: string;
    createdAtIso?: string;
    gameFileBytes?: number;
    trustLevel?: 'owner' | 'signed_in' | 'anonymous';
    isOwner?: boolean;
  };

  if (res.ok && data.reportId) {
    return {
      kind: 'ok',
      reportId: data.reportId,
      createdAtIso: data.createdAtIso || new Date().toISOString(),
      gameFileBytes: data.gameFileBytes ?? 0,
      trustLevel: data.trustLevel || 'anonymous',
      isOwner: Boolean(data.isOwner),
    };
  }

  if (res.status === 408 || res.status === 429 || res.status >= 500) {
    return { kind: 'retryable', reason: data.error || `Server busy (${res.status})` };
  }

  return { kind: 'fatal', error: data.error || `Failed to submit field report (${res.status}).` };
}

export function discardPendingReport(localId: string): PendingFieldReport[] {
  const next = loadPendingReports().filter(p => p.localId !== localId);
  writePendingReports(next);
  return next;
}

export async function flushPendingFieldReports(): Promise<{ synced: number; remaining: number; lastError?: string }> {
  if (activeFlushPromise) return activeFlushPromise;

  activeFlushPromise = (async () => {
    const initial = loadPendingReports();
    if (initial.length === 0) return { synced: 0, remaining: 0 };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { synced: 0, remaining: initial.length, lastError: 'Offline' };
    }

    let synced = 0;
    let lastError: string | undefined;

    for (const item of initial) {
      const outcome = await postPendingPayload(item);
      if (outcome.kind === 'ok') {
        const remainingList = loadPendingReports().filter(p => p.localId !== item.localId);
        writePendingReports(remainingList);
        saveReceipt({
          reportId: outcome.reportId,
          category: item.category,
          note: item.note,
          createdAtIso: outcome.createdAtIso,
          hasGameFile: Boolean(item.gameFile),
          queuedOffline: false,
        });
        recordUiTrace('field_report_synced', `${outcome.reportId} (from ${item.localId} · ${outcome.trustLevel})`);
        synced += 1;
      } else if (outcome.kind === 'retryable') {
        lastError = outcome.reason;
        const updated = loadPendingReports().map(p =>
          p.localId === item.localId ? { ...p, lastError: outcome.reason } : p
        );
        writePendingReports(updated);
        break;
      } else {
        lastError = outcome.error;
        const updated = loadPendingReports().map(p =>
          p.localId === item.localId ? { ...p, lastError: outcome.error } : p
        );
        writePendingReports(updated);
        break;
      }
    }

    return { synced, remaining: loadPendingReports().length, lastError };
  })().finally(() => {
    activeFlushPromise = null;
  });

  return activeFlushPromise;
}

export async function submitFieldReport(params: {
  category: ReportCategory;
  note: string;
  includeGameFile: boolean;
  state: GameState | null;
  extras: GameFileExtras;
  reporterName?: string;
}): Promise<{
  reportId: string;
  createdAtIso: string;
  gameFileBytes: number;
  trustLevel: 'owner' | 'signed_in' | 'anonymous';
  isOwner: boolean;
  queuedOffline: boolean;
  pendingCount: number;
  receipts: SubmittedReportReceipt[];
}> {
  const gameFile = params.includeGameFile ? buildGameFilePayload(params.state, params.extras) : undefined;
  const summary = params.state ? buildMatchSummary(params.state, params.extras.localPlayer ?? 'p1') : null;
  const clientContext = {
    viewport: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown',
    url: typeof window !== 'undefined' ? window.location.href : '',
    activeIntent: params.extras.activeIntent ?? null,
    selectedUnitUid: params.extras.selectedUnitUid ?? null,
    errorMsg: params.extras.errorMsg ?? null,
    duskTheatreOpen: Boolean(params.extras.duskTheatreOpen),
    recentUiTrace: getUiTraceSnapshot().slice(-15),
  };

  const currentUser = auth.currentUser;
  const nowIso = new Date().toISOString();
  const candidate: PendingFieldReport = {
    localId: generateLocalQueueId(),
    category: params.category,
    note: params.note,
    mode: params.extras.mode,
    screen: params.extras.screen,
    includeGameFile: params.includeGameFile,
    summary,
    clientContext,
    gameFile,
    queuedAtIso: nowIso,
    requiresAuth: Boolean(currentUser),
    expectedUid: currentUser?.uid,
  };

  const outcome = await postPendingPayload(candidate);

  if (outcome.kind === 'fatal') {
    throw new Error(outcome.error);
  }

  if (outcome.kind === 'retryable') {
    const queued = enqueuePendingReport({ ...candidate, lastError: outcome.reason });
    const bytes = gameFile ? JSON.stringify(gameFile).length : 0;
    recordUiTrace('field_report_queued_offline', `${candidate.localId} (${outcome.reason})`);
    return {
      reportId: candidate.localId,
      createdAtIso: nowIso,
      gameFileBytes: bytes,
      trustLevel: currentUser ? 'signed_in' : 'anonymous',
      isOwner: false,
      queuedOffline: true,
      pendingCount: queued.length,
      receipts: loadRecentReceipts(),
    };
  }

  const receipts = saveReceipt({
    reportId: outcome.reportId,
    category: params.category,
    note: params.note,
    createdAtIso: outcome.createdAtIso,
    hasGameFile: Boolean(gameFile),
  });

  // Opportunistically flush any older offline-queued notes now that we know we're online
  if (loadPendingReports().length > 0) {
    void flushPendingFieldReports();
  }

  recordUiTrace('field_report_submitted', `${outcome.reportId} (${params.category} · ${outcome.trustLevel})`);
  return {
    reportId: outcome.reportId,
    createdAtIso: outcome.createdAtIso,
    gameFileBytes: outcome.gameFileBytes,
    trustLevel: outcome.trustLevel,
    isOwner: outcome.isOwner,
    queuedOffline: false,
    pendingCount: loadPendingReports().length,
    receipts,
  };
}

export function downloadGameFileJson(state: GameState, extras: GameFileExtras): void {
  const payload = buildGameFilePayload(state, extras);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `biomass-game-seed${state.seed}-gen${state.generation}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
