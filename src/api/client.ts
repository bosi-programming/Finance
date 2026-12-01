import { z } from 'zod';

import { appStateSchema } from '@/persistence/schema';
import { type AppState } from '@/types/budget';

export type ApiError =
  | 'disabled'
  | 'unreachable'
  | 'unauthorized'
  | 'forbidden'
  | 'notFound'
  | 'conflict'
  | 'invalid'
  | 'badResponse';

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ApiError };

const tokenSchema = z.object({ token: z.string().min(1) });
const sessionSchema = z.object({ userId: z.number() });
const storedAppStateSchema = z.object({
  state: appStateSchema,
  updatedAt: z.string().min(1),
});
const noBody = z.undefined();

export type StoredAppState = z.infer<typeof storedAppStateSchema>;

const STATUS_ERRORS: Record<number, ApiError> = {
  400: 'invalid',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'notFound',
  409: 'conflict',
  422: 'invalid',
};

function apiUrl(): string {
  const value = import.meta.env.VITE_API_URL as string | undefined;
  return (value ?? '').trim().replace(/\/+$/, '');
}

export function isApiEnabled(): boolean {
  return apiUrl() !== '';
}

interface Call<T> {
  method: string;
  path: string;
  schema: z.ZodType<T>;
  token?: string;
  body?: unknown;
}

async function call<T>({
  method,
  path,
  schema,
  token,
  body,
}: Call<T>): Promise<ApiResult<T>> {
  const base = apiUrl();
  if (base === '') {
    return { ok: false, error: 'disabled' };
  }
  const headers = new Headers();
  if (token !== undefined) {
    headers.set('authorization', `Bearer ${token}`);
  }
  if (body !== undefined) {
    headers.set('content-type', 'application/json');
  }
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    return { ok: false, error: 'unreachable' };
  }
  if (!response.ok) {
    return {
      ok: false,
      error: STATUS_ERRORS[response.status] ?? 'unreachable',
    };
  }
  const text = await response.text().catch(() => '');
  let json: unknown;
  try {
    json = text === '' ? undefined : JSON.parse(text);
  } catch {
    return { ok: false, error: 'badResponse' };
  }
  const parsed = schema.safeParse(json);
  return parsed.success
    ? { ok: true, data: parsed.data }
    : { ok: false, error: 'badResponse' };
}

export function signUp(email: string, password: string) {
  return call({
    method: 'POST',
    path: '/accounts',
    schema: noBody,
    body: { email, password },
  });
}

export function logIn(email: string, password: string) {
  return call({
    method: 'POST',
    path: '/sessions',
    schema: tokenSchema,
    body: { email, password },
  });
}

export function logOut(token: string) {
  return call({ method: 'DELETE', path: '/sessions', schema: noBody, token });
}

export function getCurrentSession(token: string) {
  return call({
    method: 'GET',
    path: '/sessions/current',
    schema: sessionSchema,
    token,
  });
}

export function getAppState(token: string) {
  return call({
    method: 'GET',
    path: '/app-state',
    schema: storedAppStateSchema,
    token,
  });
}

export function putAppState(token: string, state: AppState) {
  return call({
    method: 'PUT',
    path: '/app-state',
    schema: storedAppStateSchema,
    token,
    body: state,
  });
}
