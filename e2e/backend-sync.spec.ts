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

function waitForSavedState(page: Page): Promise<Response> {
  return page.waitForResponse((response) => isAppState(response, 'PUT'));
}

function waitForLoadedState(page: Page): Promise<Response> {
  return page.waitForResponse((response) => isAppState(response, 'GET'));
}

async function openBudgetsAfterSync(page: Page): Promise<void> {
  const loaded = waitForLoadedState(page);
  await page.goto('/salary');
  expect((await loaded).ok()).toBe(true);
  await expect(
    page.getByRole('heading', { name: 'Your gross salary', exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Budgets', exact: true }).click();
  await expect(page).toHaveURL(/\/budgets$/);
  await expect(
    page.getByRole('button', { name: 'Add budget', exact: true }),
  ).toBeVisible();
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

    const salarySaved = waitForSavedState(pageA);
    await pageA
      .getByRole('textbox', { name: 'Gross salary', exact: true })
      .fill('5000');
    await pageA.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(pageA).toHaveURL(/\/budgets$/);
    expect((await salarySaved).ok()).toBe(true);

    await openBudgetsAfterSync(pageB);
    await expect(pageB.getByText(name, { exact: true })).toHaveCount(0);

    const saved = waitForSavedBudget(pageA, name);
    await addBudget(pageA, {
      name,
      category: 'Test housing',
      type: 'Fixed',
      value: '150',
    });
    expect((await saved).ok()).toBe(true);

    await openBudgetsAfterSync(pageB);
    await expect(pageB.getByText(name, { exact: true })).toBeVisible();
  } finally {
    await contextA.close();
    await contextB.close();
  }
});
