import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import '@/i18n';
import { BackendSectionView } from './BackendSectionView';

const meta = {
  title: 'Settings/BackendSection',
  component: BackendSectionView,
  parameters: {
    layout: 'centered',
  },
  args: {
    mode: 'logIn',
    email: '',
    password: '',
    busy: false,
    unreachable: false,
    lastSyncLabel: null,
    setEmail: fn(),
    setPassword: fn(),
    submit: fn(),
    switchMode: fn(),
    logOut: fn(),
  },
} satisfies Meta<typeof BackendSectionView>;

export default meta;

type Story = StoryObj<typeof meta>;

export const SignedOut: Story = {};

export const SignUpWithFieldError: Story = {
  args: {
    mode: 'signUp',
    email: 'ana@example.com',
    password: 'short',
    passwordError: 'Use at least 8 characters.',
  },
};

export const ConfirmEmail: Story = {
  args: {
    mode: 'confirm',
    email: 'ana@example.com',
  },
};

export const SignedIn: Story = {
  args: {
    mode: 'signedIn',
    email: 'ana@example.com',
    lastSyncLabel: '12/1/2026, 10:00:00 AM',
  },
};

export const Unreachable: Story = {
  args: {
    mode: 'signedIn',
    email: 'ana@example.com',
    unreachable: true,
    lastSyncLabel: '12/1/2026, 10:00:00 AM',
  },
};

export const LoggingIn: Story = {
  args: {
    email: 'ana@example.com',
    password: 'correct horse',
    busy: true,
  },
};
