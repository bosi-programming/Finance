import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as client from '@/api/client';
import * as backendSync from '@/persistence/backendSync';
import { useFinanceStore } from '@/store';
import { BackendSection } from './BackendSection';

vi.mock('@/api/client', () => ({
  isApiEnabled: vi.fn(() => true),
  signUp: vi.fn(),
  logIn: vi.fn(),
}));

vi.mock('@/persistence/backendSync', () => ({
  connectBackend: vi.fn(() => Promise.resolve()),
  disconnectBackend: vi.fn(() => Promise.resolve()),
}));

const signedOut = { email: null, unreachable: false, lastSyncAt: null };

async function fill(email: string, password: string) {
  await userEvent.type(screen.getByLabelText('Email'), email);
  await userEvent.type(screen.getByLabelText('Password'), password);
}

describe('BackendSection', () => {
  beforeEach(() => {
    vi.mocked(client.isApiEnabled).mockReturnValue(true);
    vi.mocked(client.signUp).mockReset();
    vi.mocked(client.logIn).mockReset();
    vi.mocked(backendSync.connectBackend).mockClear();
    vi.mocked(backendSync.disconnectBackend).mockClear();
    useFinanceStore.setState({ backend: signedOut });
  });

  it('renders nothing when the API is disabled', () => {
    vi.mocked(client.isApiEnabled).mockReturnValue(false);
    const { container } = render(<BackendSection />);
    expect(container).toBeEmptyDOMElement();
  });

  it('logs in and hands the session to the sync', async () => {
    vi.mocked(client.logIn).mockResolvedValue({
      ok: true,
      data: { token: 'tok' },
    });
    render(<BackendSection />);
    await fill('ana@example.com', 'correct horse');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(client.logIn).toHaveBeenCalledWith(
      'ana@example.com',
      'correct horse',
    );
    expect(backendSync.connectBackend).toHaveBeenCalledWith({
      token: 'tok',
      email: 'ana@example.com',
    });
  });

  it('shows the confirm notice when the email is not confirmed', async () => {
    vi.mocked(client.logIn).mockResolvedValue({
      ok: false,
      error: 'forbidden',
    });
    render(<BackendSection />);
    await fill('ana@example.com', 'correct horse');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(screen.getByText(/Check your inbox/)).toBeInTheDocument();
  });

  it('shows wrong credentials', async () => {
    vi.mocked(client.logIn).mockResolvedValue({
      ok: false,
      error: 'unauthorized',
    });
    render(<BackendSection />);
    await fill('ana@example.com', 'wrong horse');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(screen.getByText('Wrong email or password.')).toBeInTheDocument();
  });

  it('signs up and shows the confirm notice', async () => {
    vi.mocked(client.signUp).mockResolvedValue({ ok: true, data: undefined });
    render(<BackendSection />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Create an account' }),
    );
    await fill('ana@example.com', 'correct horse');
    await userEvent.click(screen.getByRole('button', { name: 'Sign up' }));
    expect(client.signUp).toHaveBeenCalledWith(
      'ana@example.com',
      'correct horse',
    );
    expect(screen.getByText(/Check your inbox/)).toBeInTheDocument();
  });

  it('shows a field error for a taken email', async () => {
    vi.mocked(client.signUp).mockResolvedValue({
      ok: false,
      error: 'conflict',
    });
    render(<BackendSection />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Create an account' }),
    );
    await fill('ana@example.com', 'correct horse');
    await userEvent.click(screen.getByRole('button', { name: 'Sign up' }));
    expect(
      screen.getByText('This email already has an account.'),
    ).toBeInTheDocument();
  });

  it('checks the password length before calling the API', async () => {
    render(<BackendSection />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Create an account' }),
    );
    await fill('ana@example.com', 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Sign up' }));
    expect(client.signUp).not.toHaveBeenCalled();
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument();
  });

  it('disables the button while logging in', async () => {
    let finish: (
      value: Awaited<ReturnType<typeof client.logIn>>,
    ) => void = () => undefined;
    vi.mocked(client.logIn).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    render(<BackendSection />);
    await fill('ana@example.com', 'correct horse');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(screen.getByRole('button', { name: 'Logging in…' })).toBeDisabled();
    await act(async () => {
      finish({ ok: false, error: 'unauthorized' });
      await Promise.resolve();
    });
  });

  it('shows the email, the last sync time and logs out', async () => {
    useFinanceStore.setState({
      backend: {
        email: 'ana@example.com',
        unreachable: false,
        lastSyncAt: '2026-12-01T10:00:00.000000Z',
      },
    });
    render(<BackendSection />);
    expect(screen.getByText('ana@example.com')).toBeInTheDocument();
    expect(screen.getByText(/Last synced/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));
    expect(backendSync.disconnectBackend).toHaveBeenCalled();
  });

  it('shows when the back-end is unreachable', () => {
    useFinanceStore.setState({
      backend: {
        email: 'ana@example.com',
        unreachable: true,
        lastSyncAt: null,
      },
    });
    render(<BackendSection />);
    expect(screen.getByText(/Can't reach the back-end/)).toBeInTheDocument();
  });
});
