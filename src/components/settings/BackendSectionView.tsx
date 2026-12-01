import { useTranslation } from 'react-i18next';
import { Banner, Button, Input, Typography } from 'bosi-design-system/react';

export type BackendMode = 'logIn' | 'signUp' | 'confirm' | 'signedIn';

export interface BackendSectionViewProps {
  mode: BackendMode;
  email: string;
  password: string;
  busy: boolean;
  unreachable: boolean;
  lastSyncLabel: string | null;
  emailError?: string;
  passwordError?: string;
  formError?: string;
  setEmail: (email: string) => void;
  setPassword: (password: string) => void;
  submit: () => void;
  switchMode: (mode: BackendMode) => void;
  logOut: () => void;
}

export function BackendSectionView({
  mode,
  email,
  password,
  busy,
  unreachable,
  lastSyncLabel,
  emailError,
  passwordError,
  formError,
  setEmail,
  setPassword,
  submit,
  switchMode,
  logOut,
}: BackendSectionViewProps) {
  const { t } = useTranslation();
  const signingUp = mode === 'signUp';

  return (
    <section className="flex w-full flex-col gap-4 md:w-[400px]">
      <div className="flex flex-col gap-2">
        <Typography size="h3" color="primary" as="h2">
          {t('backend.title')}
        </Typography>
        {mode !== 'signedIn' && (
          <Typography size="body">{t('backend.hint')}</Typography>
        )}
      </div>
      {unreachable && (
        <Banner type="warning">{t('backend.unreachable')}</Banner>
      )}
      {mode === 'confirm' && (
        <Banner type="info">
          <strong>{t('backend.confirmTitle')}</strong>{' '}
          {t('backend.confirmBody', { email })}
        </Banner>
      )}
      {mode === 'signedIn' ? (
        <div className="flex flex-col gap-2">
          <Typography size="details">{t('backend.signedInAs')}</Typography>
          <Typography size="body">{email}</Typography>
          <Typography size="details">
            {lastSyncLabel === null
              ? t('backend.neverSynced')
              : t('backend.lastSync', { time: lastSyncLabel })}
          </Typography>
          <Button color="secondary" size="full-width" onClick={logOut}>
            {t('backend.logOut')}
          </Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <Input
            name="email"
            type="email"
            label={t('backend.email')}
            value={email}
            setValue={setEmail}
            disabled={busy}
            error={emailError}
          />
          <Input
            name="password"
            type="password"
            label={t('backend.password')}
            value={password}
            setValue={setPassword}
            disabled={busy}
            error={passwordError}
          />
          {formError !== undefined && <Banner type="error">{formError}</Banner>}
          <div className="flex flex-col gap-2">
            <Button
              type="submit"
              color="primary"
              size="full-width"
              disabled={busy}
            >
              {signingUp
                ? t(busy ? 'backend.signingUp' : 'backend.signUp')
                : t(busy ? 'backend.loggingIn' : 'backend.logIn')}
            </Button>
            <Button
              type="button"
              color="secondary"
              size="full-width"
              disabled={busy}
              onClick={() => {
                switchMode(signingUp ? 'logIn' : 'signUp');
              }}
            >
              {signingUp ? t('backend.toLogIn') : t('backend.toSignUp')}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
