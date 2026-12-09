/// <reference lib="dom" />

import { type Page } from '@playwright/test';

export interface ApiAccount {
  apiUrl: string;
  email: string;
  password: string;
}

interface SessionTarget extends ApiAccount {
  database: string;
  store: string;
  key: string;
}

const SALARY_HEADING = "What's your gross salary?";
const APP_STATE_PATH = '/app-state';
const NO_ANSWER = 0;
const SESSION_STORE = {
  database: 'finance-fe',
  store: 'session',
  key: 'current',
} as const;

export function readApiAccount(
  env: NodeJS.ProcessEnv = process.env,
): ApiAccount | null {
  const apiUrl = env.E2E_API_URL?.trim();
  if (!apiUrl) return null;
  const email = env.E2E_API_EMAIL;
  const password = env.E2E_API_PASSWORD;
  if (!email?.trim() || !password?.trim()) {
    throw new Error(
      'E2E_API_URL is set: also set E2E_API_EMAIL and E2E_API_PASSWORD for a confirmed test account',
    );
  }
  return { apiUrl: apiUrl.replace(/\/+$/, ''), email, password };
}

export async function openSession(
  page: Page,
  account: ApiAccount,
): Promise<void> {
  await page.goto('/salary');
  await page
    .getByRole('heading', { name: SALARY_HEADING, exact: true })
    .waitFor();
  const status = await page.evaluate(startSessionInPage, {
    ...account,
    ...SESSION_STORE,
  });
  assertLoggedIn(status);
  const appStateLoaded = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      response.url().endsWith(APP_STATE_PATH),
  );
  await page.reload();
  await appStateLoaded;
}

function assertLoggedIn(status: number): void {
  if (status === NO_ANSWER) {
    throw new Error(
      'POST /auth/login got no answer: the API is down or its CORS_ORIGIN is not the front origin',
    );
  }
  if (status < 200 || status >= 300) {
    throw new Error(`POST /auth/login answered ${String(status)}`);
  }
}

async function startSessionInPage(target: SessionTarget): Promise<number> {
  function openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(target.database);
      request.onsuccess = () => {
        resolve(request.result);
      };
      request.onerror = () => {
        reject(new Error(`could not open IndexedDB ${target.database}`));
      };
    });
  }

  function putSession(database: IDBDatabase, token: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(target.store, 'readwrite');
      transaction
        .objectStore(target.store)
        .put({ token, email: target.email }, target.key);
      transaction.oncomplete = () => {
        resolve();
      };
      transaction.onabort = () => {
        reject(new Error(`could not write the session to ${target.store}`));
      };
    });
  }

  async function storeSession(token: string): Promise<void> {
    const database = await openDatabase();
    try {
      await putSession(database, token);
    } finally {
      database.close();
    }
  }

  const response = await fetch(`${target.apiUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: target.email, password: target.password }),
  }).catch(() => null);
  if (!response) return 0;
  if (!response.ok) return response.status;
  const { token } = (await response.json()) as { token: string };
  await storeSession(token);
  return response.status;
}
