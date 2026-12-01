import { beforeEach, describe, expect, it } from 'vitest';

import { resetPersistence } from '@/test/resetPersistence';
import { clearSession, loadSession, saveSession } from './session';

describe('session storage', () => {
  beforeEach(resetPersistence);

  it('is empty at first', async () => {
    expect(await loadSession()).toBeNull();
  });

  it('keeps the token and email until cleared', async () => {
    await saveSession({ token: 'tok', email: 'ana@example.com' });
    expect(await loadSession()).toEqual({
      token: 'tok',
      email: 'ana@example.com',
    });
    await clearSession();
    expect(await loadSession()).toBeNull();
  });

  it('reads a malformed row as no session', async () => {
    await saveSession({ token: '', email: 'ana@example.com' });
    expect(await loadSession()).toBeNull();
  });
});
