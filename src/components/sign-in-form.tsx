'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { MessageKey } from '@/lib/i18n';
import { useI18n } from './i18n-provider';

const FIELD_MESSAGE: Record<string, MessageKey> = { name: 'error.name', email: 'error.email' };

/** S1 (W1, W2): participant sign-in, or approver sign-in behind "I approve meetings". */
export function SignInForm({
  onNavigate = (path: string) => window.location.assign(path),
}: {
  onNavigate?: (path: string) => void;
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState<'participant' | 'approver'>('participant');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<{ field: string; key: MessageKey } | null>(null);
  const [alert, setAlert] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);

  const isApprover = mode === 'approver';
  const ready = isApprover
    ? email.trim() !== '' && password !== ''
    : name.trim() !== '' && email.trim() !== '';

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setFieldError(null);
    setAlert(null);
    try {
      const response = await fetch(isApprover ? '/api/auth/approver' : '/api/auth/participant', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(isApprover ? { email, password } : { name, email }),
      });
      if (response.ok) {
        const body = (await response.json()) as { next: string };
        onNavigate(body.next);
        return;
      }
      if (isApprover && response.status === 401) {
        setAlert('signIn.approverRefused');
      } else if (response.status === 400) {
        const body = (await response.json()) as { field?: string };
        const key = body.field ? FIELD_MESSAGE[body.field] : undefined;
        if (key && body.field) setFieldError({ field: body.field, key });
        else setAlert('error.generic');
      } else {
        setAlert('error.generic');
      }
    } catch {
      setAlert('error.generic');
    } finally {
      setBusy(false);
    }
  };

  const errorFor = (field: string) =>
    fieldError?.field === field ? (
      <p id={`${field}-error`} className="mt-1 text-sm text-destructive">
        {t(fieldError.key)}
      </p>
    ) : null;

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <p className="text-lg">{t('signIn.tagline1')}</p>
        <p className="text-muted-foreground">{t('signIn.tagline2')}</p>
      </div>
      {alert && (
        <p
          role="alert"
          className="rounded-md border border-destructive p-3 text-sm text-destructive"
        >
          <span aria-hidden="true">⚠ </span>
          <span>{t(alert)}</span>
        </p>
      )}
      {!isApprover && (
        <div>
          <Label htmlFor="name">{t('signIn.name')}</Label>
          <Input
            id="name"
            data-testid="sign-in-name"
            autoComplete="name"
            value={name}
            maxLength={200}
            aria-invalid={fieldError?.field === 'name'}
            aria-describedby={fieldError?.field === 'name' ? 'name-error' : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          {errorFor('name')}
        </div>
      )}
      <div>
        <Label htmlFor="email">{t('signIn.email')}</Label>
        <Input
          id="email"
          type="email"
          data-testid="sign-in-email"
          autoComplete="email"
          value={email}
          maxLength={320}
          aria-invalid={fieldError?.field === 'email'}
          aria-describedby={fieldError?.field === 'email' ? 'email-error' : undefined}
          onChange={(e) => setEmail(e.target.value)}
        />
        {errorFor('email')}
      </div>
      {isApprover && (
        <div>
          <Label htmlFor="password">{t('signIn.password')}</Label>
          <Input
            id="password"
            type="password"
            data-testid="sign-in-password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
      )}
      {isApprover ? (
        <Button
          type="submit"
          data-testid="sign-in-submit-approver"
          className="w-full"
          disabled={!ready || busy}
        >
          {busy ? t('signIn.loading') : t('signIn.approverSubmit')}
        </Button>
      ) : (
        <Button
          type="submit"
          data-testid="sign-in-continue"
          className="w-full"
          disabled={!ready || busy}
        >
          {busy ? t('signIn.loading') : t('signIn.continue')}
        </Button>
      )}
      <button
        type="button"
        data-testid="sign-in-approver-toggle"
        className="text-sm underline"
        onClick={() => {
          setMode(isApprover ? 'participant' : 'approver');
          setAlert(null);
          setFieldError(null);
        }}
      >
        {isApprover ? t('signIn.participantLink') : t('signIn.approverLink')}
      </button>
    </form>
  );
}
