'use client';

/**
 * S5 "Looking for new meetings / Taking a break" switch (fairness plan step 8). Only the person
 * changes it, here; while on a break no new round invites them, and their meetings stay as they are.
 */
import { useRef, useState } from 'react';
import { Card } from '@/components/ui/card';
import { useI18n } from '@/components/i18n-provider';
import { PauseIcon, SparklesIcon } from '@/components/ui/icons';

export function AvailabilitySwitch({ initialPaused }: { initialPaused: boolean }) {
  const { t } = useI18n();
  const [paused, setPaused] = useState(initialPaused);
  const [state, setState] = useState<'ready' | 'saving' | 'error'>('ready');
  const sending = useRef(false);

  const toggle = async () => {
    if (sending.current) return;
    sending.current = true;
    setState('saving');
    try {
      const response = await fetch('/api/me/availability', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ paused: !paused }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = (await response.json()) as { paused: boolean };
      setPaused(body.paused);
      setState('ready');
    } catch {
      setState('error');
    } finally {
      sending.current = false;
    }
  };

  return (
    <Card className="rounded-2xl px-5 py-4">
      <div className="flex items-center justify-between gap-4">
        <span
          aria-hidden="true"
          className={`grid size-10 shrink-0 place-items-center rounded-xl ${
            paused ? 'bg-muted text-muted-foreground' : 'bg-success-soft text-success'
          }`}
        >
          {paused ? <PauseIcon className="size-4" /> : <SparklesIcon className="size-5" />}
        </span>
        <span
          id="availability-label"
          data-testid="availability-label"
          className="flex-1 text-sm font-semibold"
        >
          {paused ? t('me.availabilityBreak') : t('me.availabilityLooking')}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={!paused}
          aria-labelledby="availability-label"
          data-testid="availability-switch"
          disabled={state === 'saving'}
          onClick={() => void toggle()}
          className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
            paused ? 'bg-border' : 'bg-success'
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block size-6 rounded-full bg-white shadow transition-transform ${
              paused ? 'translate-x-1' : 'translate-x-7'
            }`}
          />
        </button>
      </div>
      {state === 'error' && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {t('me.availabilityError')}
        </p>
      )}
    </Card>
  );
}
