/// <reference lib="dom" />

import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { addBudget } from './budget-form';

test.skip(!process.env.E2E_API_URL, 'requires a disposable Nest API');
test.use({ trace: 'off' }); // Session tokens and credentials are not test artifacts.

async function openSession(
  page: Page,
  session: { email: string; token: string },
) {
  await page.goto('/salary');
  await page
    .getByRole('heading', { name: "What's your gross salary?" })
    .waitFor();
  // The standalone settings screen is not mounted yet. Supply only the session,
  // as the settings form would, then let the real front-end sync on startup.
  await page.evaluate(
    (session) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('finance-fe');
        open.onerror = () => {
          reject(new Error('Unable to open the test session database'));
        };
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('session', 'readwrite');
          tx.objectStore('session').put(session, 'current');
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => {
            db.close();
            reject(new Error('Unable to save the test session'));
          };
        };
      }),
    session,
  );
  const loaded = page.waitForResponse(
    (r) => r.url().endsWith('/app-state') && r.request().method() === 'GET',
  );
  await page.reload();
  await loaded;
}

test('a budget written by one browser appears in the other after reload', async ({
  browser,
  request,
}) => {
  const api = process.env.E2E_API_URL;
  const email = process.env.E2E_API_EMAIL;
  const password = process.env.E2E_API_PASSWORD;
  if (!api || !email || !password)
    throw new Error(
      'Set E2E_API_URL, E2E_API_EMAIL and E2E_API_PASSWORD for a confirmed test account',
    );
  const signIn = async () => {
    const r = await request.post(new URL('/auth/login', api).href, {
      data: { email, password },
    });
    expect(r.ok(), 'log in to the test account').toBe(true);
    const { token } = (await r.json()) as { token: string };
    return { email, token };
  };
  const a = await browser.newContext(),
    b = await browser.newContext();
  try {
    const first = await a.newPage(),
      second = await b.newPage();
    await Promise.all([
      openSession(first, await signIn()),
      openSession(second, await signIn()),
    ]);
    await first.getByRole('textbox', { name: 'Gross salary' }).fill('5000');
    await first.getByRole('button', { name: 'Continue' }).click();
    const name = `Synced ${randomUUID()}`;
    await expect(second.getByText(name, { exact: true })).toHaveCount(0);
    const saved = first.waitForResponse(
      (r) =>
        r.url().endsWith('/app-state') &&
        r.request().method() === 'PUT' &&
        (r.request().postData()?.includes(name) ?? false),
    );
    await addBudget(first, {
      name,
      category: 'Test housing',
      type: 'Fixed',
      value: '150',
    });
    expect((await saved).ok()).toBe(true);
    const pulled = second.waitForResponse(
      (r) =>
        r.url().endsWith('/app-state') &&
        r.request().method() === 'GET' &&
        r.ok(),
    );
    await second.reload();
    await pulled;
    await second.getByRole('link', { name: 'Budgets', exact: true }).click();
    await expect(second.getByText(name, { exact: true })).toBeVisible();
  } finally {
    await Promise.all([a.close(), b.close()]);
  }
});
