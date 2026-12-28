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
}

const MAX_TRACE = 40;
const RECEIPTS_STORAGE_KEY = 'biomass_submitted_reports_v1';
const uiTraceBuffer: UiTraceEntry[] = [];
let globalListenersAttached = false;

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
}

export function loadRecentReceipts(): SubmittedReportReceipt[] {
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
  const next = [receipt, ...loadRecentReceipts()].slice(0, 12);
  try {
    window.localStorage.setItem(RECEIPTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export interface GameFileExtras {
  mode: 'solo' | 'online' | 'title';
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

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch {
      // Allow anonymous fallback if token refresh fails
    }
  }

  const res = await fetch('/api/feedback', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      category: params.category,
      note: params.note,
      mode: params.extras.mode,
      screen: params.extras.screen,
      includeGameFile: params.includeGameFile,
      summary,
      clientContext,
      gameFile,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    reportId?: string;
    createdAtIso?: string;
    gameFileBytes?: number;
    trustLevel?: 'owner' | 'signed_in' | 'anonymous';
    isOwner?: boolean;
  };
  if (!res.ok || !data.reportId) {
    throw new Error(data.error || `Failed to submit field report (${res.status}).`);
  }

  const receipts = saveReceipt({
    reportId: data.reportId,
    category: params.category,
    note: params.note,
    createdAtIso: data.createdAtIso || new Date().toISOString(),
    hasGameFile: Boolean(gameFile),
  });

  recordUiTrace('field_report_submitted', `${data.reportId} (${params.category} · ${data.trustLevel || 'anonymous'})`);
  return {
    reportId: data.reportId,
    createdAtIso: data.createdAtIso || new Date().toISOString(),
    gameFileBytes: data.gameFileBytes ?? 0,
    trustLevel: data.trustLevel || 'anonymous',
    isOwner: Boolean(data.isOwner),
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
