import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { isApiEnabled, logIn, signUp, type ApiError } from '@/api/client';
import { connectBackend, disconnectBackend } from '@/persistence/backendSync';
import { useFinanceStore } from '@/store';
import { type BackendMode, BackendSectionView } from './BackendSectionView';

const MIN_PASSWORD = 8;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FieldErrors = {
  emailError?: string;
  passwordError?: string;
  formError?: string;
};

export function BackendSection() {
  const { t, i18n } = useTranslation();
  const backend = useFinanceStore((state) => state.backend);
  const [mode, setMode] = useState<Exclude<BackendMode, 'signedIn'>>('logIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});

  if (!isApiEnabled()) {
    return null;
  }

  const apiErrorMessage = (error: ApiError): FieldErrors => {
    if (error === 'conflict') {
      return { emailError: t('backend.errorTaken') };
    }
    if (error === 'unauthorized') {
      return { formError: t('backend.errorCredentials') };
    }
    if (error === 'invalid') {
      return { emailError: t('backend.errorEmail') };
    }
    return { formError: t('backend.errorUnreachable') };
  };

  const validate = (): FieldErrors => ({
    ...(EMAIL_PATTERN.test(email.trim())
      ? {}
      : { emailError: t('backend.errorEmail') }),
    ...(mode === 'signUp' && password.length < MIN_PASSWORD
      ? { passwordError: t('backend.errorPassword') }
      : {}),
  });

  const submit = async () => {
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      return;
    }
    setBusy(true);
    const address = email.trim();
    try {
      if (mode === 'signUp') {
        const result = await signUp(address, password);
        if (result.ok) {
          setPassword('');
          setMode('confirm');
        } else {
          setErrors(apiErrorMessage(result.error));
        }
        return;
      }
      const result = await logIn(address, password);
      if (result.ok) {
        setPassword('');
        await connectBackend({ token: result.data.token, email: address });
      } else if (result.error === 'forbidden') {
        setMode('confirm');
      } else {
        setErrors(apiErrorMessage(result.error));
      }
    } finally {
      setBusy(false);
    }
  };

  const signedIn = backend.email !== null;
  const lastSyncLabel =
    backend.lastSyncAt === null
      ? null
      : new Date(backend.lastSyncAt).toLocaleString(i18n.language);

  return (
    <BackendSectionView
      mode={signedIn ? 'signedIn' : mode}
      email={signedIn ? (backend.email ?? '') : email}
      password={password}
      busy={busy}
      unreachable={backend.unreachable}
      lastSyncLabel={lastSyncLabel}
      {...errors}
      setEmail={(value) => {
        setEmail(value);
        setErrors({});
      }}
      setPassword={(value) => {
        setPassword(value);
        setErrors({});
      }}
      submit={() => {
        void submit();
      }}
      switchMode={(next) => {
        setErrors({});
        setMode(next === 'signUp' ? 'signUp' : 'logIn');
      }}
      logOut={() => {
        setMode('logIn');
        void disconnectBackend();
      }}
    />
  );
}
