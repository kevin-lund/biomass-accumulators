#!/usr/bin/env node
/**
 * Fetch, inspect, and triage live Biomass Accumulators Playtest Field Reports
 * directly from Firestore (`playtestReports`) using the VM's authenticated `gcloud` token.
 *
 * Usage:
 *   node scripts/fetch-reports.mjs                  # list open reports (summary + note)
 *   node scripts/fetch-reports.mjs --all            # list all reports (including triaged/fixed/logged)
 *   node scripts/fetch-reports.mjs --id RPT-XXXX    # inspect full report + detailed game timeline & board snapshot
 *   node scripts/fetch-reports.mjs --id RPT-XXXX --dump /tmp/report.json
 *   node scripts/fetch-reports.mjs --status RPT-XXXX fixed "Fixed multi-action overlay clipping"
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const cfg = JSON.parse(fs.readFileSync(path.join(rootDir, 'firebase-applet-config.json'), 'utf8'));
const PROJECT = cfg.projectId;
const DB = cfg.firestoreDatabaseId;
const BASE_URL = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/${DB}/documents`;

function getAccessToken() {
  return execSync('gcloud auth print-access-token', { encoding: 'utf8' }).trim();
}

function decodeValue(val) {
  if (!val || typeof val !== 'object') return null;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) return (val.arrayValue.values || []).map(decodeValue);
  if ('mapValue' in val) {
    const out = {};
    for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
      out[k] = decodeValue(v);
    }
    return out;
  }
  return null;
}

function decodeDoc(doc) {
  const out = {};
  for (const [k, v] of Object.entries(doc.fields || {})) {
    out[k] = decodeValue(v);
  }
  return out;
}

async function fetchJson(url, opts = {}) {
  const token = getAccessToken();
  const res = await fetch(url, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Firestore HTTP ${res.status}: ${text}`);
  }
  return res.json();
}

async function listReports(includeAll) {
  const data = await fetchJson(`${BASE_URL}/playtestReports?pageSize=100`);
  const docs = (data.documents || []).map(decodeDoc);
  docs.sort((a, b) => String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || '')));

  const filtered = includeAll ? docs : docs.filter(d => (d.status || 'open') === 'open');
  if (filtered.length === 0) {
    console.log(includeAll ? 'No playtest reports found.' : 'No open playtest reports! (Pass --all to view archived reports.)');
    return;
  }

  console.log(`\n=== PLAYTEST FIELD REPORTS (${filtered.length} ${includeAll ? 'total' : 'open'}) ===\n`);
  for (const r of filtered) {
    const s = r.summary || {};
    const gameTag = s.generation
      ? `Gen ${s.generation} E${s.epoch || '?'} | ${s.p1Bio ?? '?'}–${s.p2Bio ?? '?'} Bio | ${s.p1BioName || '?'} vs ${s.p2BioName || '?'} | ${s.actionCount ?? 0} actions`
      : `Screen: ${r.screen || 'title'}`;
    console.log(`[${r.reportId}] (${String(r.status || 'open').toUpperCase()} · ${String(r.category || 'note').toUpperCase()}) ${r.createdAtIso || ''}`);
    console.log(`  Reporter: ${r.reporterName || 'Playtester'} | ${gameTag}${r.hasGameFile ? ` | GameFile ${(r.gameFileBytes / 1024).toFixed(1)}KB` : ''}`);
    console.log(`  Note: ${r.note}`);
    if (r.triageNote) console.log(`  Triage: ${r.triageNote}`);
    console.log('');
  }
}

async function inspectReport(reportId, dumpPath) {
  const doc = await fetchJson(`${BASE_URL}/playtestReports/${encodeURIComponent(reportId)}`);
  const r = decodeDoc(doc);

  let gameFile = null;
  if (r.gameFileJson) {
    try {
      gameFile = JSON.parse(r.gameFileJson);
    } catch {
      gameFile = null;
    }
  }

  if (dumpPath) {
    fs.writeFileSync(dumpPath, JSON.stringify({ ...r, gameFileJson: undefined, gameFile }, null, 2));
    console.log(`Wrote full report + game file to ${dumpPath}`);
  }

  console.log(`\n==================== ${r.reportId} (${String(r.category).toUpperCase()} · ${String(r.status).toUpperCase()}) ====================`);
  console.log(`Time:     ${r.createdAtIso}`);
  console.log(`Reporter: ${r.reporterName} (${r.reporterUid}) | Mode: ${r.mode} | Screen: ${r.screen}`);
  console.log(`Note:\n  ${r.note}\n`);

  if (r.clientContext) {
    console.log('--- Client Context ---');
    console.log(JSON.stringify(r.clientContext, null, 2));
  }

  if (gameFile?.state) {
    const st = gameFile.state;
    console.log('\n--- Game Snapshot ---');
    console.log(`Seed: ${st.seed} | Gen ${st.generation} | Phase: ${st.phase} | Active: ${st.activePlayer} | Init: ${st.initiative}`);
    console.log(`Active Niches: ${(st.activeNiches || []).join(', ') || '(none)'}`);
    console.log(`Active Weather: ${(st.activeWeather || []).map(w => w.name).join(', ') || '(none)'}`);
    for (const pid of ['p1', 'p2']) {
      const p = st.players[pid];
      console.log(`\n  [${pid.toUpperCase()}] ${p.name} (${p.biologistId}, Epoch ${p.epoch}, ${p.biomass}/${st.biomassGoal} Bio, Passed=${p.passed})`);
      console.log(`    Hand (${p.hand.length}): ${p.hand.join(', ')}`);
      console.log(`    Board (${p.board.length}):`);
      for (const u of p.board) {
        const flags = [
          u.isWasteland ? 'WASTELAND' : '',
          u.parasiteFor ? `PARASITE_FOR:${u.parasiteFor}` : '',
          u.stressed ? 'STRESSED' : '',
          u.exerted ? 'EXERTED' : '',
          u.parched ? 'PARCHED' : '',
          u.acclimating ? 'ACCLIMATING' : '',
          u.faceDown ? 'FACE_DOWN' : '',
          u.location?.zone !== 'home' ? `LOC:${JSON.stringify(u.location)}` : 'HOME',
          u.hostUids?.length ? `HOSTS:[${u.hostUids.join(',')}]` : '',
        ].filter(Boolean).join(' ');
        console.log(`      - ${u.uid}: ${u.defId} (${flags})`);
      }
    }

    const hist = st.actionHistory || [];
    if (hist.length > 0) {
      console.log(`\n--- Detailed Action Timeline (${hist.length} actions) ---`);
      for (const h of hist) {
        const mana = h.manaPaid ? ` [Mana: ${[...h.manaPaid.plants, ...h.manaPaid.bonus.map(b => `+${b}`)].join(', ')}]` : '';
        const bioDelta = h.p1BioDelta || h.p2BioDelta ? ` [Bio Δ: P1 ${h.p1BioDelta >= 0 ? '+' : ''}${h.p1BioDelta}, P2 ${h.p2BioDelta >= 0 ? '+' : ''}${h.p2BioDelta}]` : '';
        console.log(`  #${h.seq} G${h.gen}E${h.epoch} ${h.actorName} (${h.player}) -> ${h.actionType}${h.cardName ? ` (${h.cardName})` : ''}${h.targetName ? ` -> ${h.targetName}` : ''}${h.nicheId ? ` @ ${h.nicheId}:${h.slotId || ''}` : ''}${mana}${bioDelta}`);
        for (const line of h.logLines || []) {
          console.log(`      · ${line}`);
        }
      }
    }
  }
}

async function updateStatus(reportId, status, triageNote) {
  const fields = {
    status: { stringValue: status },
    triagedAtIso: { stringValue: new Date().toISOString() },
  };
  const mask = ['status', 'triagedAtIso'];
  if (triageNote) {
    fields.triageNote = { stringValue: triageNote };
    mask.push('triageNote');
  }
  const qs = mask.map(m => `updateMask.fieldPaths=${encodeURIComponent(m)}`).join('&');
  await fetchJson(`${BASE_URL}/playtestReports/${encodeURIComponent(reportId)}?${qs}`, {
    method: 'PATCH',
    body: JSON.stringify({ fields }),
  });
  console.log(`Updated ${reportId} -> status=${status}${triageNote ? ` ("${triageNote}")` : ''}`);
}

const args = process.argv.slice(2);
if (args[0] === '--status' && args[1] && args[2]) {
  await updateStatus(args[1], args[2], args.slice(3).join(' '));
} else if (args.includes('--id')) {
  const id = args[args.indexOf('--id') + 1];
  const dumpIdx = args.indexOf('--dump');
  const dumpPath = dumpIdx >= 0 ? args[dumpIdx + 1] : null;
  await inspectReport(id, dumpPath);
} else {
  await listReports(args.includes('--all'));
}
