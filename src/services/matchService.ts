import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import type { BiologistDef, GameAction } from '../engine/types';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';

export interface OnlineMatchDoc {
  roomCode: string;
  hostId: string;
  hostName: string;
  hostBiologist: BiologistDef['id'];
  guestId: string;
  guestName: string;
  guestBiologist: '' | BiologistDef['id'];
  participantIds: string[];
  status: 'waiting' | 'active' | 'finished';
  revision: number;
  activeTurnUid: string;
  stateJson: string;
  winnerUid: string;
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export interface MatchRecordDoc {
  id?: string;
  ownerId: string;
  mode: 'solo' | 'online';
  playerBiologist: BiologistDef['id'];
  opponentBiologist: BiologistDef['id'];
  opponentName: string;
  result: 'win' | 'loss';
  generations: number;
  finalBiomass: number;
  opponentBiomass: number;
  createdAt?: Timestamp | string | null;
}

function timestampToMs(val: Timestamp | string | null | undefined): number {
  if (!val) return 0;
  if (typeof val === 'string') return Date.parse(val) || 0;
  if (typeof val === 'object' && 'toMillis' in val && typeof val.toMillis === 'function') {
    return val.toMillis();
  }
  return 0;
}

export function sanitizeDisplayName(raw: string | null | undefined, fallback: string): string {
  const trimmed = (raw || fallback).trim().slice(0, 50);
  return trimmed.length > 0 ? trimmed : fallback;
}

async function authedApiFetch<T>(url: string, init: RequestInit): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in with Google first.');
  const token = await user.getIdToken();
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init.headers || {}),
    },
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return body;
}

export async function createOnlineMatch(hostBiologist: BiologistDef['id']): Promise<{ roomCode: string }> {
  return authedApiFetch<{ roomCode: string }>('/api/matches', {
    method: 'POST',
    body: JSON.stringify({ biologist: hostBiologist }),
  });
}

export async function joinOnlineMatch(
  rawCode: string,
  guestBiologist: BiologistDef['id']
): Promise<{ roomCode: string }> {
  const roomCode = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(roomCode)) {
    throw new Error('Room code must be 6 letters/digits (e.g. AB34CD).');
  }
  return authedApiFetch<{ roomCode: string }>(`/api/matches/${encodeURIComponent(roomCode)}/join`, {
    method: 'POST',
    body: JSON.stringify({ biologist: guestBiologist }),
  });
}

export async function submitOnlineAction(roomCode: string, action: GameAction): Promise<void> {
  await authedApiFetch<{ ok: boolean }>(`/api/matches/${encodeURIComponent(roomCode)}/action`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
}

export async function deleteOnlineMatch(roomCode: string): Promise<void> {
  await authedApiFetch<{ ok: boolean }>(`/api/matches/${encodeURIComponent(roomCode)}`, {
    method: 'DELETE',
  });
}

export function subscribeToMatch(
  roomCode: string,
  onData: (match: OnlineMatchDoc | null) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `matches/${roomCode}`;
  return onSnapshot(
    doc(db, 'matches', roomCode),
    snap => {
      onData(snap.exists() ? (snap.data() as OnlineMatchDoc) : null);
    },
    err => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToUserMatches(
  uid: string,
  onData: (matches: OnlineMatchDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'matches'), where('participantIds', 'array-contains', uid));
  return onSnapshot(
    q,
    snap => {
      const list = snap.docs
        .map(d => d.data() as OnlineMatchDoc)
        .sort((a, b) => timestampToMs(b.updatedAt) - timestampToMs(a.updatedAt));
      onData(list);
    },
    err => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'matches');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveSoloMatchRecord(record: {
  playerBiologist: BiologistDef['id'];
  opponentBiologist: BiologistDef['id'];
  opponentName: string;
  result: 'win' | 'loss';
  generations: number;
  finalBiomass: number;
  opponentBiomass: number;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required to save match records.');

  const payload = {
    ownerId: user.uid,
    mode: 'solo' as const,
    playerBiologist: record.playerBiologist,
    opponentBiologist: record.opponentBiologist,
    opponentName: sanitizeDisplayName(record.opponentName, 'Bot Rival'),
    result: record.result,
    generations: Math.max(1, Math.min(200, Math.trunc(record.generations))),
    finalBiomass: Math.max(0, Math.min(500, Math.trunc(record.finalBiomass))),
    opponentBiomass: Math.max(0, Math.min(500, Math.trunc(record.opponentBiomass))),
    createdAt: serverTimestamp(),
  };

  try {
    await addDoc(collection(db, 'matchRecords'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'matchRecords');
  }
}

export function subscribeToMatchRecords(
  uid: string,
  onData: (records: MatchRecordDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'matchRecords'), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    snap => {
      const list = snap.docs
        .map(d => ({ id: d.id, ...(d.data() as Omit<MatchRecordDoc, 'id'>) }))
        .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
      onData(list);
    },
    err => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'matchRecords');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
