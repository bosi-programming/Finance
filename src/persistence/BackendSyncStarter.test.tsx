import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { startBackendSync } from './backendSync';
import { BackendSyncStarter } from './BackendSyncStarter';

const stop = vi.fn();

vi.mock('./backendSync', () => ({
  startBackendSync: vi.fn(() => Promise.resolve(stop)),
}));

describe('BackendSyncStarter', () => {
  it('starts the sync once mounted and stops it on unmount', async () => {
    const { unmount } = render(<BackendSyncStarter />);
    expect(startBackendSync).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    unmount();
    await Promise.resolve();
    expect(stop).toHaveBeenCalledTimes(1);
  });
});
