'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ChatIcon, HeartIcon, PinIcon, UsersIcon } from '@/components/ui/icons';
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
      <p id={`${field}-error`} className="mt-1.5 text-sm font-medium text-destructive">
        {t(fieldError.key)}
      </p>
    ) : null;

  return (
    <div className="space-y-8">
      {!isApprover && (
        <section className="pt-2 text-center sm:pt-6">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-muted-foreground shadow-sm">
            <PinIcon className="size-3.5 text-accent" />
            {t('landing.cities')}
          </p>
          <p className="mx-auto mt-5 max-w-md text-4xl leading-[1.1] font-extrabold tracking-tight text-balance sm:text-5xl">
            {t('signIn.tagline1')}
          </p>
          <p className="mt-3 text-lg text-muted-foreground">{t('signIn.tagline2')}</p>
          <GroupPreview />
        </section>
      )}

      <form
        onSubmit={submit}
        noValidate
        className="mx-auto max-w-md space-y-4 rounded-3xl border border-border bg-card p-6 shadow-[0_1px_2px_rgb(28_25_23/0.04),0_12px_32px_-12px_rgb(28_25_23/0.18)] sm:p-7"
      >
        <div>
          <h2 className="text-xl font-bold tracking-tight">
            {isApprover ? t('landing.approverTitle') : t('landing.formTitle')}
          </h2>
          {!isApprover && (
            <p className="mt-1 text-sm text-muted-foreground">{t('landing.formNote')}</p>
          )}
        </div>
        {alert && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-destructive-soft p-3 text-sm text-destructive"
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
              placeholder="Ana"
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
            placeholder="ana@example.com"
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
            className="h-12 w-full text-base"
            disabled={!ready || busy}
          >
            {busy ? t('signIn.loading') : t('signIn.approverSubmit')}
          </Button>
        ) : (
          <Button
            type="submit"
            data-testid="sign-in-continue"
            className="h-12 w-full text-base"
            disabled={!ready || busy}
          >
            {busy ? t('signIn.loading') : t('signIn.continue')}
          </Button>
        )}
        <div className="border-t border-border pt-4 text-center">
          <button
            type="button"
            data-testid="sign-in-approver-toggle"
            className="min-h-11 rounded-lg px-2 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            onClick={() => {
              setMode(isApprover ? 'participant' : 'approver');
              setAlert(null);
              setFieldError(null);
            }}
          >
            {isApprover ? t('signIn.participantLink') : t('signIn.approverLink')}
          </button>
        </div>
      </form>

      {!isApprover && <HowItWorks />}
    </div>
  );
}

const FACES = [
  { initials: 'AL', className: 'bg-primary text-primary-foreground' },
  { initials: 'JM', className: 'bg-accent-soft text-accent-foreground' },
  { initials: 'CR', className: 'bg-warning-soft text-warning' },
  { initials: 'DS', className: 'bg-primary-soft text-primary' },
];

/** Decorative: a small group of faces, the promise of the product at a glance. */
function GroupPreview() {
  return (
    <div aria-hidden="true" className="mt-6 flex items-center justify-center">
      {FACES.map((face, i) => (
        <span
          key={face.initials}
          className={`grid size-11 place-items-center rounded-full border-[3px] border-background text-sm font-bold shadow-sm ${face.className} ${i ? '-ml-3' : ''}`}
        >
          {face.initials}
        </span>
      ))}
      <span className="-ml-3 grid size-11 place-items-center rounded-full border-[3px] border-background bg-card text-accent shadow-sm">
        <HeartIcon className="size-4" />
      </span>
    </div>
  );
}

const STEPS: Array<{ title: MessageKey; body: MessageKey; Icon: typeof ChatIcon }> = [
  { title: 'landing.step1Title', body: 'landing.step1', Icon: ChatIcon },
  { title: 'landing.step2Title', body: 'landing.step2', Icon: UsersIcon },
  { title: 'landing.step3Title', body: 'landing.step3', Icon: PinIcon },
];

function HowItWorks() {
  const { t } = useI18n();
  return (
    <section aria-labelledby="how-title" className="pt-4">
      <h2
        id="how-title"
        className="text-center text-sm font-bold tracking-widest text-muted-foreground uppercase"
      >
        {t('landing.how')}
      </h2>
      <ol className="mt-5 grid gap-3 sm:grid-cols-3">
        {STEPS.map(({ title, body, Icon }, i) => (
          <li key={title} className="rounded-2xl border border-border bg-card/70 p-5">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary">
                <Icon />
              </span>
              <span aria-hidden="true" className="text-3xl font-extrabold text-border">
                {i + 1}
              </span>
            </div>
            <h3 className="mt-4 font-bold">{t(title)}</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t(body)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
