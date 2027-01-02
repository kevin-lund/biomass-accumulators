import express, { type Request, type Response } from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BIOLOGIST_IDS } from './engine/cards';
import { applyAction, createGame, getPlayerBiomass } from './engine/engine';
import type { BiologistDef, GameAction, GameState, PlayerId } from './engine/types';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(__dirname, 'dist');
const configPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
  projectId: string;
  firestoreDatabaseId: string;
};

const adminApp = getApps().length
  ? getApps()[0]
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);
const adminDb = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const VALID_BIOS = new Set<BiologistDef['id']>(BIOLOGIST_IDS);

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  }
  return code;
}

function sanitizeName(raw: string | undefined, fallback: string): string {
  const s = (raw || fallback).trim().slice(0, 50);
  return s.length > 0 ? s : fallback;
}

function computeActiveTurnUid(state: GameState, hostId: string, guestId: string): string {
  if (state.phase === 'game_over') return '';
  return state.activePlayer === 'p1' ? hostId : guestId;
}

async function verifyCaller(req: Request): Promise<DecodedIdToken | null> {
  const authHeader = req.header('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    return await adminAuth.verifyIdToken(token);
  } catch {
    return null;
  }
}

const app = express();
const port = Number(process.env.PORT || 8080);
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'biomass-accumulators' });
});

// Create a new 1v1 room (server-authoritative)
app.post('/api/matches', async (req: Request, res: Response) => {
  const caller = await verifyCaller(req);
  if (!caller) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const biologist = String(req.body?.biologist || '') as BiologistDef['id'];
  if (!VALID_BIOS.has(biologist)) {
    res.status(400).json({ error: 'Invalid Biologist selection.' });
    return;
  }

  const hostName = sanitizeName(
    (typeof caller.name === 'string' ? caller.name : undefined) || caller.email?.split('@')[0],
    'Field Host'
  );

  // Pick a fresh 6-char roomCode
  for (let attempt = 0; attempt < 6; attempt++) {
    const roomCode = generateRoomCode();
    const ref = adminDb.collection('matches').doc(roomCode);
    try {
      const created = await adminDb.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (snap.exists) return null;
        const payload = {
          roomCode,
          hostId: caller.uid,
          hostName,
          hostBiologist: biologist,
          guestId: '',
          guestName: '',
          guestBiologist: '',
          participantIds: [caller.uid],
          status: 'waiting',
          revision: 0,
          activeTurnUid: '',
          stateJson: '',
          winnerUid: '',
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        };
        tx.set(ref, payload);
        return roomCode;
      });
      if (created) {
        res.status(201).json({ roomCode: created });
        return;
      }
    } catch (err) {
      console.error('Create room error:', err);
      res.status(500).json({ error: 'Failed to create room.' });
      return;
    }
  }
  res.status(503).json({ error: 'Could not allocate unique room code, please retry.' });
});

// Join a waiting 1v1 room (server-authoritative)
app.post('/api/matches/:roomCode/join', async (req: Request, res: Response) => {
  const caller = await verifyCaller(req);
  if (!caller) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const roomCode = String(req.params.roomCode || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(roomCode)) {
    res.status(400).json({ error: 'Room code must be 6 letters/digits.' });
    return;
  }
  const biologist = String(req.body?.biologist || '') as BiologistDef['id'];
  if (!VALID_BIOS.has(biologist)) {
    res.status(400).json({ error: 'Invalid Biologist selection.' });
    return;
  }

  const guestName = sanitizeName(
    (typeof caller.name === 'string' ? caller.name : undefined) || caller.email?.split('@')[0],
    'Challenger'
  );
  const ref = adminDb.collection('matches').doc(roomCode);

  try {
    const result = await adminDb.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists) return { status: 404, error: `No room found with code ${roomCode}.` };
      const data = snap.data()!;
      if (data.hostId === caller.uid || data.guestId === caller.uid) {
        return { status: 200, roomCode };
      }
      if (data.status !== 'waiting' || data.guestId !== '') {
        return { status: 409, error: `Room ${roomCode} is already full or finished.` };
      }

      const initialState = createGame({
        p1Name: String(data.hostName || 'Host'),
        p2Name: guestName,
        p1Biologist: data.hostBiologist as BiologistDef['id'],
        p2Biologist: biologist,
        seed: Date.now() % 1_000_000,
      });

      tx.update(ref, {
        guestId: caller.uid,
        guestName,
        guestBiologist: biologist,
        participantIds: [data.hostId, caller.uid],
        status: 'active',
        revision: 1,
        activeTurnUid: computeActiveTurnUid(initialState, data.hostId, caller.uid),
        stateJson: JSON.stringify(initialState),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { status: 200, roomCode };
    });

    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ roomCode: result.roomCode });
  } catch (err) {
    console.error('Join room error:', err);
    res.status(500).json({ error: 'Failed to join room.' });
  }
});

// Submit a turn action (server-authoritative engine adjudication!)
app.post('/api/matches/:roomCode/action', async (req: Request, res: Response) => {
  const caller = await verifyCaller(req);
  if (!caller) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const roomCode = String(req.params.roomCode || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(roomCode)) {
    res.status(400).json({ error: 'Invalid room code.' });
    return;
  }
  const rawAction = req.body?.action as GameAction | undefined;
  if (!rawAction || typeof rawAction !== 'object' || typeof rawAction.type !== 'string') {
    res.status(400).json({ error: 'Invalid action payload.' });
    return;
  }

  const ref = adminDb.collection('matches').doc(roomCode);

  try {
    const result = await adminDb.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists) return { status: 404, error: 'Room not found.' };
      const data = snap.data()!;
      if (data.status !== 'active') return { status: 409, error: 'Match is not active.' };

      let playerRole: PlayerId | null = null;
      if (data.hostId === caller.uid) playerRole = 'p1';
      else if (data.guestId === caller.uid) playerRole = 'p2';
      if (!playerRole) return { status: 403, error: 'You are not a participant in this match.' };

      const currentState = JSON.parse(String(data.stateJson)) as GameState;

      // Enforce turn ownership strictly on the server
      if (currentState.activePlayer !== playerRole) {
        return { status: 409, error: 'It is not your turn.' };
      }

      // Bind action player strictly to authenticated caller role
      const boundAction: GameAction = { ...rawAction, player: playerRole };
      let nextState: GameState;
      try {
        nextState = applyAction(currentState, boundAction);
      } catch (engineErr) {
        return {
          status: 400,
          error: engineErr instanceof Error ? engineErr.message : 'Illegal game action.',
        };
      }

      const isFinished = nextState.phase === 'game_over';
      const winnerUid = isFinished
        ? nextState.winner === 'p1'
          ? String(data.hostId)
          : nextState.winner === 'p2'
            ? String(data.guestId)
            : ''
        : '';

      tx.update(ref, {
        revision: Number(data.revision || 0) + 1,
        activeTurnUid: computeActiveTurnUid(nextState, String(data.hostId), String(data.guestId)),
        status: isFinished ? 'finished' : 'active',
        winnerUid,
        stateJson: JSON.stringify(nextState),
        updatedAt: FieldValue.serverTimestamp(),
      });

      // Automatically record verified online match results for BOTH players on completion
      if (isFinished && (nextState.winner === 'p1' || nextState.winner === 'p2')) {
        const p1Bio = Math.trunc(getPlayerBiomass(nextState, 'p1'));
        const p2Bio = Math.trunc(getPlayerBiomass(nextState, 'p2'));
        const gens = Math.trunc(nextState.generation);

        const rec1Ref = adminDb.collection('matchRecords').doc();
        tx.set(rec1Ref, {
          ownerId: String(data.hostId),
          mode: 'online',
          playerBiologist: nextState.players.p1.biologistId,
          opponentBiologist: nextState.players.p2.biologistId,
          opponentName: sanitizeName(String(data.guestName || 'Opponent'), 'Opponent'),
          result: nextState.winner === 'p1' ? 'win' : 'loss',
          generations: gens,
          finalBiomass: p1Bio,
          opponentBiomass: p2Bio,
          createdAt: FieldValue.serverTimestamp(),
        });

        const rec2Ref = adminDb.collection('matchRecords').doc();
        tx.set(rec2Ref, {
          ownerId: String(data.guestId),
          mode: 'online',
          playerBiologist: nextState.players.p2.biologistId,
          opponentBiologist: nextState.players.p1.biologistId,
          opponentName: sanitizeName(String(data.hostName || 'Host'), 'Host'),
          result: nextState.winner === 'p2' ? 'win' : 'loss',
          generations: gens,
          finalBiomass: p2Bio,
          opponentBiomass: p1Bio,
          createdAt: FieldValue.serverTimestamp(),
        });
      }

      return { status: 200, ok: true };
    });

    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Action adjudication error:', err);
    res.status(500).json({ error: 'Failed to adjudicate turn.' });
  }
});

// Cancel a waiting room (host only)
app.delete('/api/matches/:roomCode', async (req: Request, res: Response) => {
  const caller = await verifyCaller(req);
  if (!caller) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const roomCode = String(req.params.roomCode || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(roomCode)) {
    res.status(400).json({ error: 'Invalid room code.' });
    return;
  }
  const ref = adminDb.collection('matches').doc(roomCode);
  try {
    const result = await adminDb.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists) return { status: 404, error: 'Room not found.' };
      const data = snap.data()!;
      if (data.hostId !== caller.uid) return { status: 403, error: 'Only the host can cancel this room.' };
      if (data.status !== 'waiting') return { status: 409, error: 'Cannot cancel an active or finished match.' };
      tx.delete(ref);
      return { status: 200, ok: true };
    });
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Cancel room error:', err);
    res.status(500).json({ error: 'Failed to cancel room.' });
  }
});

// ===== PLAYTEST FIELD REPORTS & GAME FILE SUBMISSION =====
// Public playtesting with strict server-verified owner attribution & isolation.
// Firestore security rules deny direct client writes to `playtestReports`, so
// `isOwner`, `trustLevel`, `reporterUid`, and `reporterEmail` are tamper-proof.
const VALID_REPORT_CATEGORIES = new Set(['bug', 'balance', 'ux', 'idea', 'note']);

const FEEDBACK_OWNER_UIDS = new Set(
  (process.env.FEEDBACK_OWNER_UIDS || 'QYg91jKuDaMEiQUL2ISACSt8CqG2')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
);
const FEEDBACK_OWNER_EMAILS = new Set(
  (process.env.FEEDBACK_OWNER_EMAILS || 'kevinmojhs@gmail.com')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean)
);

// Lightweight in-memory rate limit for non-owner submissions (20 per 10 min per IP)
const FEEDBACK_RATE_WINDOW_MS = 10 * 60 * 1000;
const FEEDBACK_RATE_MAX = 20;
const feedbackRateBuckets = new Map<string, number[]>();

function isRateLimited(ipKey: string): boolean {
  const now = Date.now();
  const recent = (feedbackRateBuckets.get(ipKey) || []).filter(ts => now - ts < FEEDBACK_RATE_WINDOW_MS);
  if (recent.length >= FEEDBACK_RATE_MAX) {
    feedbackRateBuckets.set(ipKey, recent);
    return true;
  }
  recent.push(now);
  feedbackRateBuckets.set(ipKey, recent);
  if (feedbackRateBuckets.size > 500) {
    for (const [k, list] of feedbackRateBuckets.entries()) {
      if (list.every(ts => now - ts >= FEEDBACK_RATE_WINDOW_MS)) feedbackRateBuckets.delete(k);
    }
  }
  return false;
}

app.post('/api/feedback', async (req: Request, res: Response) => {
  try {
    const caller = await verifyCaller(req);
    const verifiedEmail =
      caller && typeof caller.email === 'string' && caller.email_verified === true
        ? caller.email.trim().toLowerCase()
        : '';
    const isOwner = Boolean(
      caller &&
        (FEEDBACK_OWNER_UIDS.has(caller.uid) ||
          (verifiedEmail && FEEDBACK_OWNER_EMAILS.has(verifiedEmail)))
    );
    const trustLevel: 'owner' | 'signed_in' | 'anonymous' = isOwner
      ? 'owner'
      : caller
        ? 'signed_in'
        : 'anonymous';

    if (!isOwner) {
      const forwarded = req.header('x-forwarded-for')?.split(',')[0]?.trim();
      const ipKey = forwarded || req.ip || 'unknown';
      if (isRateLimited(ipKey)) {
        res.status(429).json({ error: 'Too many field reports submitted recently. Please wait a few minutes.' });
        return;
      }
    }

    const body = req.body as {
      category?: string;
      note?: string;
      mode?: string;
      screen?: string;
      includeGameFile?: boolean;
      summary?: Record<string, unknown>;
      clientContext?: Record<string, unknown>;
      gameFile?: unknown;
    };

    const rawNote = typeof body?.note === 'string' ? body.note.trim() : '';
    if (!rawNote) {
      res.status(400).json({ error: 'Please enter a short note before submitting.' });
      return;
    }
    if (rawNote.length > 4000) {
      res.status(400).json({ error: 'Report note is too long (max 4,000 characters).' });
      return;
    }

    const category = typeof body?.category === 'string' && VALID_REPORT_CATEGORIES.has(body.category)
      ? body.category
      : 'note';

    let gameFileJson = '';
    if (body?.includeGameFile !== false && body?.gameFile !== undefined) {
      gameFileJson = JSON.stringify(body.gameFile);
      if (gameFileJson.length > 650_000) {
        res.status(413).json({ error: 'Attached game file exceeds size limit.' });
        return;
      }
    }

    const reportId = `RPT-${generateRoomCode().slice(0, 4)}`;
    const docRef = adminDb.collection('playtestReports').doc(reportId);
    const createdAtIso = new Date().toISOString();

    // Never trust client-supplied reporterName; derive strictly from verified token or mark anonymous.
    const verifiedName = caller
      ? sanitizeName(
          (typeof caller.name === 'string' ? caller.name : undefined) || verifiedEmail.split('@')[0],
          'Signed-in Playtester'
        )
      : 'Anonymous Guest';

    await docRef.set({
      reportId,
      status: 'open',
      category,
      note: rawNote,
      mode: typeof body?.mode === 'string' ? body.mode.slice(0, 32) : 'unknown',
      screen: typeof body?.screen === 'string' ? body.screen.slice(0, 32) : 'unknown',
      reporterUid: caller?.uid ?? 'anonymous',
      reporterEmail: verifiedEmail,
      reporterName: verifiedName,
      isOwner,
      trustLevel,
      summary: body?.summary ?? null,
      clientContext: body?.clientContext ?? null,
      hasGameFile: gameFileJson.length > 0,
      gameFileBytes: gameFileJson.length,
      gameFileJson,
      createdAtIso,
      createdAt: FieldValue.serverTimestamp(),
    });

    res.status(201).json({
      ok: true,
      reportId,
      createdAtIso,
      gameFileBytes: gameFileJson.length,
      trustLevel,
      isOwner,
    });
  } catch (err) {
    console.error('Submit feedback error:', err);
    res.status(500).json({ error: 'Failed to submit field report.' });
  }
});

// Aggressive tiered caching for slow/spotty connections:
// - Hashed Vite JS/CSS bundles: 1 year immutable
// - WebP card/niche/portrait art: 7 days + stale-while-revalidate
// - Service worker, manifest, and SPA index.html: no-cache (always pick up new deploys when online)
app.use(
  '/assets',
  express.static(path.join(distDir, 'assets'), {
    maxAge: '365d',
    immutable: true,
  })
);

app.use(
  '/art',
  express.static(path.join(distDir, 'art'), {
    maxAge: '7d',
    setHeaders: res => {
      res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
    },
  })
);

app.get('/sw.js', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(distDir, 'sw.js'));
});

app.get('/manifest.webmanifest', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.type('application/manifest+json');
  res.sendFile(path.join(distDir, 'manifest.webmanifest'));
});

app.use(express.static(distDir, { index: false, maxAge: '1h' }));

app.get('/{*splat}', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(port, host, () => {
  console.log(`Biomass Accumulators listening on http://localhost:${port}`);
});
