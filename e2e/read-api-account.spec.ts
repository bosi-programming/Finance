import { expect, test } from '@playwright/test';
import { readApiAccount } from './backend-session';

const MISSING_ACCOUNT =
  'E2E_API_URL is set: also set E2E_API_EMAIL and E2E_API_PASSWORD for a confirmed test account';

test('no API account without E2E_API_URL', () => {
  expect(readApiAccount({})).toBeNull();
});

test('no API account with a blank E2E_API_URL', () => {
  expect(readApiAccount({ E2E_API_URL: '  ' })).toBeNull();
});

test('a missing E2E_API_EMAIL fails and names both account variables', () => {
  expect(() =>
    readApiAccount({
      E2E_API_URL: 'http://localhost:3000',
      E2E_API_PASSWORD: 'secret',
    }),
  ).toThrow(MISSING_ACCOUNT);
});

test('a blank E2E_API_PASSWORD fails and names both account variables', () => {
  expect(() =>
    readApiAccount({
      E2E_API_URL: 'http://localhost:3000',
      E2E_API_EMAIL: 'e2e@example.test',
      E2E_API_PASSWORD: ' ',
    }),
  ).toThrow(MISSING_ACCOUNT);
});

test('the API URL loses its spaces and trailing slashes', () => {
  expect(
    readApiAccount({
      E2E_API_URL: ' http://localhost:3000// ',
      E2E_API_EMAIL: 'e2e@example.test',
      E2E_API_PASSWORD: 'secret',
    }),
  ).toEqual({
    apiUrl: 'http://localhost:3000',
    email: 'e2e@example.test',
    password: 'secret',
  });
});
