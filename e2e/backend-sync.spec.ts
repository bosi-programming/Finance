import { randomUUID } from 'node:crypto';
import { expect, test, type Page, type Response } from '@playwright/test';
import {
  type ApiAccount,
  openSession,
  readApiAccount,
} from './backend-session';
import { addBudget } from './budget-form';

test.skip(!process.env.E2E_API_URL, 'requires a Nest API at E2E_API_URL');
test.use({ trace: 'off' });

function requireApiAccount(): ApiAccount {
  const account = readApiAccount();
  if (account === null) {
    throw new Error('E2E_API_URL is not set');
  }
  return account;
}

function isAppState(response: Response, method: string): boolean {
  return (
    response.request().method() === method &&
    new URL(response.url()).pathname.endsWith('/app-state')
  );
}

function waitForSavedBudget(page: Page, name: string): Promise<Response> {
  return page.waitForResponse(
    (response) =>
      isAppState(response, 'PUT') &&
      (response.request().postData() ?? '').includes(name),
  );
}

function waitForLoadedState(page: Page): Promise<Response> {
  return page.waitForResponse((response) => isAppState(response, 'GET'));
}

test('a budget written by one browser appears in the other after reload', async ({
  browser,
}) => {
  const account = requireApiAccount();
  const name = `Synced ${randomUUID()}`;
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  try {
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    await openSession(pageA, account);
    await openSession(pageB, account);
    await expect(pageB.getByText(name, { exact: true })).toHaveCount(0);

    await pageA
      .getByRole('textbox', { name: 'Gross salary', exact: true })
      .fill('5000');
    await pageA.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(pageA).toHaveURL(/\/budgets$/);
    const saved = waitForSavedBudget(pageA, name);
    await addBudget(pageA, {
      name,
      category: 'Test housing',
      type: 'Fixed',
      value: '150',
    });
    expect((await saved).ok()).toBe(true);

    const loaded = waitForLoadedState(pageB);
    await pageB.reload();
    expect((await loaded).ok()).toBe(true);
    await expect(
      pageB.getByRole('heading', { name: 'Your gross salary', exact: true }),
    ).toBeVisible();
    await pageB.getByRole('link', { name: 'Budgets', exact: true }).click();
    await expect(pageB).toHaveURL(/\/budgets$/);

    await expect(pageB.getByText(name, { exact: true })).toBeVisible();
  } finally {
    await contextA.close();
    await contextB.close();
  }
});
