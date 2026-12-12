'use client';
import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/components/i18n-provider';
import type { ProfilePatch } from '@/contracts/identity';

interface FieldProps {
  label: string;
  value: string;
  children: ReactNode;
  patch: (values: string[]) => ProfilePatch | null;
  /** Optional marker shown after the label (U6: "estimated"). */
  badge?: ReactNode;
}

export function Editable({ label, value, children, patch, badge }: FieldProps) {
  const { lang, t } = useI18n();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'saved' | 'error'>('idle');
  const es = lang === 'es';
  const busy = state === 'busy';
  async function save(form: HTMLFormElement) {
    const body = patch(new FormData(form).getAll('value').map(String));
    if (!body) {
      setState('error');
      return;
    }
    setState('busy');
    try {
      const response = await fetch('/api/me/profile', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error('Save failed');
      router.refresh();
      setEditing(false);
      setState('saved');
    } catch {
      setState('error');
    }
  }
  return (
    <section className="space-y-2 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm text-muted-foreground mb-1">
            {label}
            {badge}
          </h3>
          <p className="break-words font-medium">{value}</p>
        </div>
        {!editing && (
          <button
            type="button"
            className="min-h-11 shrink-0 rounded-lg px-3 text-sm font-semibold text-teal-800 hover:bg-teal-50 focus-visible:outline-2"
            aria-label={(es ? 'Editar ' : 'Edit ') + label}
            onClick={() => {
              setState('idle');
              setEditing(true);
            }}
          >
            {es ? 'Editar' : 'Edit'}
          </button>
        )}
      </div>
      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save(e.currentTarget);
          }}
        >
          <fieldset disabled={busy} className="space-y-2">
            <legend className="sr-only">{label}</legend>
            {children}
            <div className="flex gap-4">
              <Button type="submit">{busy ? '…' : t('chat.save')}</Button>
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setState('idle');
                }}
              >
                {es ? 'Cancelar' : 'Cancel'}
              </button>
            </div>
          </fieldset>
        </form>
      )}
      {state === 'error' && (
        <p role="alert" className="text-sm text-destructive">
          {t('chat.error')}
        </p>
      )}
      {state === 'saved' && (
        <p role="status" className="text-sm font-medium text-teal-800">
          {es ? 'Guardado' : 'Saved'}
        </p>
      )}
    </section>
  );
}
export const control = 'min-h-11 w-full rounded-md border border-border bg-background px-3 py-2';
