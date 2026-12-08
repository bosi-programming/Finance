import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type AppState } from '@/types/budget';
import {
  getAppState,
  getCurrentSession,
  isApiEnabled,
  logIn,
  logOut,
  putAppState,
  signUp,
} from './client';

const API = 'https://api.test';

const state: AppState = {
  version: 'v0',
  salary: 5000,
  budgets: [
    {
      id: 'rent-1',
      name: 'Rent',
      type: 'fixed',
      value: 2000,
      category: 'Housing',
    },
  ],
};

const fetchMock = vi.fn<typeof fetch>();

function reply(status: number, body?: unknown) {
  fetchMock.mockResolvedValueOnce(
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    }),
  );
}

function sent(index = 0) {
  const [url, init] = fetchMock.mock.calls[index];
  const headers = new Headers(init?.headers);
  return {
    url: url as string,
    method: init?.method ?? 'GET',
    authorization: headers.get('authorization'),
    body:
      typeof init?.body === 'string'
        ? (JSON.parse(init.body) as unknown)
        : undefined,
  };
}

describe('api client with VITE_API_URL set', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', `${API}/`);
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('is enabled', () => {
    expect(isApiEnabled()).toBe(true);
  });

  it('signUp posts the credentials to /auth/sign-up', async () => {
    reply(201);
    const result = await signUp('ana@example.com', 'correct horse');
    expect(result).toEqual({ ok: true, data: undefined });
    expect(sent()).toMatchObject({
      url: `${API}/auth/sign-up`,
      method: 'POST',
      body: { email: 'ana@example.com', password: 'correct horse' },
    });
  });

  it('signUp maps a taken email to conflict', async () => {
    reply(409, { error: 'the email is already taken' });
    expect(await signUp('ana@example.com', 'correct horse')).toEqual({
      ok: false,
      error: 'conflict',
    });
  });

  it('signUp maps a validation error to invalid', async () => {
    reply(400, { message: ['email must be an email'] });
    expect(await signUp('not-an-email', 'correct horse')).toEqual({
      ok: false,
      error: 'invalid',
    });
  });

  it('logIn posts the credentials to /auth/login and parses the token', async () => {
    reply(200, { token: 'tok' });
    expect(await logIn('ana@example.com', 'correct horse')).toEqual({
      ok: true,
      data: { token: 'tok' },
    });
    expect(sent()).toMatchObject({
      url: `${API}/auth/login`,
      method: 'POST',
      body: { email: 'ana@example.com', password: 'correct horse' },
    });
  });

  it('logIn maps an unconfirmed account to forbidden', async () => {
    reply(403, { error: 'the email is not confirmed' });
    expect(await logIn('ana@example.com', 'correct horse')).toEqual({
      ok: false,
      error: 'forbidden',
    });
  });

  it('logIn maps a wrong password to unauthorized', async () => {
    reply(401, { error: 'wrong email or password' });
    expect(await logIn('ana@example.com', 'wrong horse')).toEqual({
      ok: false,
      error: 'unauthorized',
    });
  });

  it('logIn refuses a response without a token', async () => {
    reply(200, { nope: true });
    expect(await logIn('ana@example.com', 'correct horse')).toEqual({
      ok: false,
      error: 'badResponse',
    });
  });

  it('logOut posts to /auth/logout with the bearer token', async () => {
    reply(204);
    expect(await logOut('tok')).toEqual({ ok: true, data: undefined });
    expect(sent()).toMatchObject({
      url: `${API}/auth/logout`,
      method: 'POST',
      authorization: 'Bearer tok',
    });
  });

  it('getCurrentSession gets /auth/me with the bearer token and parses the user id', async () => {
    reply(200, { userId: 7 });
    expect(await getCurrentSession('tok')).toEqual({
      ok: true,
      data: { userId: 7 },
    });
    expect(sent()).toMatchObject({
      url: `${API}/auth/me`,
      method: 'GET',
      authorization: 'Bearer tok',
    });
  });

  it('getAppState sends the bearer token and parses the state', async () => {
    reply(200, { state, updatedAt: '2026-12-01T10:00:00.000000Z' });
    expect(await getAppState('tok')).toEqual({
      ok: true,
      data: { state, updatedAt: '2026-12-01T10:00:00.000000Z' },
    });
    expect(sent()).toMatchObject({
      url: `${API}/app-state`,
      method: 'GET',
      authorization: 'Bearer tok',
    });
  });

  it('getAppState maps 404 to notFound and 401 to unauthorized', async () => {
    reply(404, { error: 'no saved state yet' });
    expect(await getAppState('tok')).toEqual({ ok: false, error: 'notFound' });
    reply(401, { error: 'login required' });
    expect(await getAppState('tok')).toEqual({
      ok: false,
      error: 'unauthorized',
    });
  });

  it('getAppState refuses a state that fails the schema', async () => {
    reply(200, {
      state: { ...state, version: 'v1' },
      updatedAt: '2026-12-01T10:00:00.000000Z',
    });
    expect(await getAppState('tok')).toEqual({
      ok: false,
      error: 'badResponse',
    });
  });

  it('putAppState sends the whole state with the bearer token', async () => {
    reply(200, { state, updatedAt: '2026-12-01T10:00:00.000000Z' });
    expect(await putAppState('tok', state)).toEqual({
      ok: true,
      data: { state, updatedAt: '2026-12-01T10:00:00.000000Z' },
    });
    expect(sent()).toEqual({
      url: `${API}/app-state`,
      method: 'PUT',
      authorization: 'Bearer tok',
      body: state,
    });
  });

  it('maps a network failure to unreachable', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await putAppState('tok', state)).toEqual({
      ok: false,
      error: 'unreachable',
    });
  });

  it('maps a 5xx to unreachable', async () => {
    reply(503, { error: 'down' });
    expect(await getAppState('tok')).toEqual({
      ok: false,
      error: 'unreachable',
    });
  });
});

describe('api client with VITE_API_URL empty', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', '');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('is disabled and no function calls fetch', async () => {
    expect(isApiEnabled()).toBe(false);
    const results = await Promise.all([
      signUp('a@b.co', 'correct horse'),
      logIn('a@b.co', 'correct horse'),
      logOut('tok'),
      getCurrentSession('tok'),
      getAppState('tok'),
      putAppState('tok', state),
    ]);
    for (const result of results) {
      expect(result).toEqual({ ok: false, error: 'disabled' });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
