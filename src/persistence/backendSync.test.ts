import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as client from '@/api/client';
import { loadSession, saveSession } from '@/api/session';
import { db, KEY } from '@/persistence/db';
import { useFinanceStore } from '@/store';
import { resetPersistence } from '@/test/resetPersistence';
import { type AppState, type Budget } from '@/types/budget';
import {
  connectBackend,
  disconnectBackend,
  startBackendSync,
} from './backendSync';

vi.mock('@/api/client', () => ({
  isApiEnabled: vi.fn(() => true),
  getAppState: vi.fn(),
  putAppState: vi.fn(),
  logOut: vi.fn(),
}));

const rent: Budget = {
  id: 'rent-1',
  name: 'Rent',
  type: 'fixed',
  value: 2000,
  category: 'Housing',
};

const remote: AppState = {
  version: 'v0',
  salary: 9000,
  budgets: [{ ...rent, id: 'remote-1', name: 'Remote rent' }],
};

const getAppState = vi.mocked(client.getAppState);
const putAppState = vi.mocked(client.putAppState);

function stored(state: AppState, updatedAt: string) {
  return { ok: true as const, data: { state, updatedAt } };
}

async function settle() {
  for (let i = 0; i < 10; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

let stop: (() => void) | undefined;

describe('backend sync', () => {
  beforeEach(async () => {
    await resetPersistence();
    vi.mocked(client.isApiEnabled).mockReturnValue(true);
    getAppState.mockReset();
    putAppState.mockReset();
    putAppState.mockImplementation((_token, state) =>
      Promise.resolve(stored(state, '2026-12-01T10:00:00.000000Z')),
    );
    useFinanceStore.setState({
      backend: { email: null, unreachable: false, lastSyncAt: null },
    });
  });

  afterEach(() => {
    stop?.();
    stop = undefined;
  });

  it('a store write while logged in sends one PUT with the whole state', async () => {
    await saveSession({ token: 'tok', email: 'ana@example.com' });
    getAppState.mockResolvedValue({ ok: false, error: 'notFound' });
    stop = await startBackendSync();
    putAppState.mockClear();

    useFinanceStore.getState().setSalary(5000);
    await settle();
    putAppState.mockClear();
    useFinanceStore.getState().addBudget(rent);
    await settle();

    expect(putAppState).toHaveBeenCalledTimes(1);
    expect(putAppState).toHaveBeenCalledWith('tok', {
      version: 'v0',
      salary: 5000,
      budgets: [rent],
    });
    expect(useFinanceStore.getState().backend.lastSyncAt).toBe(
      '2026-12-01T10:00:00.000000Z',
    );
  });

  it('a hydrate from IndexedDB sends nothing', async () => {
    await saveSession({ token: 'tok', email: 'ana@example.com' });
    getAppState.mockResolvedValue({ ok: false, error: 'notFound' });
    stop = await startBackendSync();
    putAppState.mockClear();
    useFinanceStore
      .getState()
      .hydrate({ version: 'v0', salary: 5000, budgets: [rent] });
    await settle();
    expect(putAppState).not.toHaveBeenCalled();
  });

  it('an import sends the new state', async () => {
    await saveSession({ token: 'tok', email: 'ana@example.com' });
    getAppState.mockResolvedValue({ ok: false, error: 'notFound' });
    stop = await startBackendSync();
    await useFinanceStore.getState().replaceAll(remote);
    await settle();
    expect(putAppState).toHaveBeenCalledWith('tok', remote);
  });

  it('sends nothing while logged out', async () => {
    stop = await startBackendSync();
    useFinanceStore.getState().setSalary(5000);
    await settle();
    expect(getAppState).not.toHaveBeenCalled();
    expect(putAppState).not.toHaveBeenCalled();
  });

  it('sends nothing while the salary is unset', async () => {
    await saveSession({ token: 'tok', email: 'ana@example.com' });
    getAppState.mockResolvedValue({ ok: false, error: 'notFound' });
    stop = await startBackendSync();
    useFinanceStore.getState().addBudget(rent);
    await settle();
    expect(putAppState).not.toHaveBeenCalled();
  });

  it('on start, a server state newer than the local one replaces it', async () => {
    useFinanceStore.getState().setSalary(5000);
    await settle();
    await db.sync.put(
      { localUpdatedAt: '2026-12-01T09:00:00.000Z', serverUpdatedAt: null },
      KEY,
    );
    await saveSession({ token: 'tok', email: 'ana@example.com' });
    getAppState.mockResolvedValue(
      stored(remote, '2026-12-01T10:00:00.000000Z'),
    );

    stop = await startBackendSync();
    await settle();

    expect(useFinanceStore.getState().salary).toBe(9000);
    expect(useFinanceStore.getState().budgets).toEqual(remote.budgets);
    expect((await db.appState.get(KEY))?.salary).toBe(9000);
    expect(putAppState).not.toHaveBeenCalled();
  });

  it('on start, a local state newer than the server one is sent', async () => {
    useFinanceStore.getState().setSalary(5000);
    await settle();
    await db.sync.put(
      { localUpdatedAt: '2026-12-01T11:00:00.000Z', serverUpdatedAt: null },
      KEY,
    );
    await saveSession({ token: 'tok', email: 'ana@example.com' });
    getAppState.mockResolvedValue(
      stored(remote, '2026-12-01T10:00:00.000000Z'),
    );

    stop = await startBackendSync();
    await settle();

    expect(useFinanceStore.getState().salary).toBe(5000);
    expect(putAppState).toHaveBeenCalledTimes(1);
  });

  it('a failed PUT keeps the local state and sets the unreachable flag', async () => {
    await saveSession({ token: 'tok', email: 'ana@example.com' });
    getAppState.mockResolvedValue({ ok: false, error: 'notFound' });
    stop = await startBackendSync();
    putAppState.mockResolvedValue({ ok: false, error: 'unreachable' });

    useFinanceStore.getState().setSalary(5000);
    useFinanceStore.getState().addBudget(rent);
    await settle();

    expect(useFinanceStore.getState().budgets).toEqual([rent]);
    expect((await db.appState.get(KEY))?.budgets).toEqual([rent]);
    expect(useFinanceStore.getState().backend.unreachable).toBe(true);
  });

  it('a refused token logs out locally', async () => {
    await saveSession({ token: 'tok', email: 'ana@example.com' });
    getAppState.mockResolvedValue({ ok: false, error: 'unauthorized' });
    stop = await startBackendSync();
    await settle();
    expect(await loadSession()).toBeNull();
    expect(useFinanceStore.getState().backend.email).toBeNull();
  });

  it('connect saves the session and pulls; disconnect forgets it', async () => {
    stop = await startBackendSync();
    getAppState.mockResolvedValue(
      stored(remote, '2026-12-01T10:00:00.000000Z'),
    );
    await connectBackend({ token: 'tok', email: 'ana@example.com' });
    await settle();
    expect(useFinanceStore.getState().backend.email).toBe('ana@example.com');
    expect(useFinanceStore.getState().salary).toBe(9000);

    vi.mocked(client.logOut).mockResolvedValue({ ok: true, data: undefined });
    await disconnectBackend();
    expect(client.logOut).toHaveBeenCalledWith('tok');
    expect(await loadSession()).toBeNull();
    expect(useFinanceStore.getState().backend.email).toBeNull();
    expect(useFinanceStore.getState().salary).toBe(9000);
  });

  it('does nothing when the API is disabled', async () => {
    vi.mocked(client.isApiEnabled).mockReturnValue(false);
    await saveSession({ token: 'tok', email: 'ana@example.com' });
    stop = await startBackendSync();
    useFinanceStore.getState().setSalary(5000);
    await settle();
    expect(getAppState).not.toHaveBeenCalled();
    expect(putAppState).not.toHaveBeenCalled();
  });
});
