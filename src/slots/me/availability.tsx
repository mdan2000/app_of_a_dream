'use client';

/**
 * S5 "Looking for new meetings / Taking a break" switch (fairness plan step 8). Only the person
 * changes it, here; while on a break no new round invites them, and their meetings stay as they are.
 */
import { useRef, useState } from 'react';
import { Card } from '@/components/ui/card';
import { useI18n } from '@/components/i18n-provider';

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
        <span id="availability-label" data-testid="availability-label" className="text-sm">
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
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border border-border transition-colors ${
            paused ? 'bg-muted' : 'bg-primary'
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block h-5 w-5 rounded-full bg-background shadow transition-transform ${
              paused ? 'translate-x-1' : 'translate-x-6'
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
