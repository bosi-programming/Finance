import {
  getAppState,
  isApiEnabled,
  logOut,
  putAppState,
  type ApiError,
  type StoredAppState,
} from '@/api/client';
import {
  clearSession,
  loadSession,
  saveSession,
  type Session,
} from '@/api/session';
import { db, KEY, type SyncRow } from '@/persistence/db';
import { configureLocalChange, useFinanceStore } from '@/store';
import { SCHEMA_VERSION, type AppState } from '@/types/budget';

let session: Session | null = null;
let applyingRemote = false;
let queue: Promise<void> = Promise.resolve();

const EMPTY_SYNC: SyncRow = { localUpdatedAt: null, serverUpdatedAt: null };

async function readSyncRow(): Promise<SyncRow> {
  return (await db.sync.get(KEY)) ?? EMPTY_SYNC;
}

async function writeSyncRow(change: Partial<SyncRow>): Promise<void> {
  const current = await readSyncRow();
  await db.sync.put({ ...current, ...change }, KEY);
}

function currentState(): AppState | null {
  const { salary, budgets } = useFinanceStore.getState();
  return salary === null ? null : { version: SCHEMA_VERSION, salary, budgets };
}

function enqueue(task: () => Promise<void>): Promise<void> {
  queue = queue.then(task, task);
  return queue;
}

async function forget(): Promise<void> {
  session = null;
  await clearSession();
  useFinanceStore
    .getState()
    .setBackend({ email: null, unreachable: false, lastSyncAt: null });
}

async function onFailure(error: ApiError): Promise<void> {
  if (error === 'unauthorized') {
    await forget();
    return;
  }
  useFinanceStore.getState().setBackend({ unreachable: true });
}

async function onSynced(stored: StoredAppState): Promise<void> {
  await writeSyncRow({ serverUpdatedAt: stored.updatedAt });
  useFinanceStore
    .getState()
    .setBackend({ unreachable: false, lastSyncAt: stored.updatedAt });
}

async function push(): Promise<void> {
  const state = currentState();
  if (session === null || state === null) {
    return;
  }
  const result = await putAppState(session.token, state);
  if (result.ok) {
    await onSynced(result.data);
  } else {
    await onFailure(result.error);
  }
}

async function applyRemote(stored: StoredAppState): Promise<void> {
  applyingRemote = true;
  try {
    await useFinanceStore.getState().replaceAll(stored.state);
  } finally {
    applyingRemote = false;
  }
  await writeSyncRow({ localUpdatedAt: stored.updatedAt });
  await onSynced(stored);
}

function isNewer(server: string, local: string | null): boolean {
  return local === null || Date.parse(server) > Date.parse(local);
}

async function pullOrPush(): Promise<void> {
  if (session === null) {
    return;
  }
  const result = await getAppState(session.token);
  if (result.ok) {
    const { localUpdatedAt } = await readSyncRow();
    if (isNewer(result.data.updatedAt, localUpdatedAt)) {
      await applyRemote(result.data);
    } else {
      await push();
    }
  } else if (result.error === 'notFound') {
    await push();
  } else {
    await onFailure(result.error);
  }
}

export async function connectBackend(next: Session): Promise<void> {
  session = next;
  await saveSession(next);
  useFinanceStore
    .getState()
    .setBackend({ email: next.email, unreachable: false });
  await enqueue(pullOrPush);
}

export async function disconnectBackend(): Promise<void> {
  const token = session?.token;
  await forget();
  if (token !== undefined) {
    await logOut(token);
  }
}

export async function startBackendSync(): Promise<() => void> {
  if (!isApiEnabled()) {
    return () => undefined;
  }
  configureLocalChange(() => {
    if (applyingRemote) {
      return;
    }
    void writeSyncRow({ localUpdatedAt: new Date().toISOString() });
    if (session !== null) {
      void enqueue(push);
    }
  });
  const saved = await loadSession();
  if (saved !== null) {
    await connectBackend(saved);
  }
  return () => {
    configureLocalChange(() => undefined);
    session = null;
  };
}
