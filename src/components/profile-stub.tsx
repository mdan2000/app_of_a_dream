'use client';

/**
 * SKELETON STUB (W3 step 1) for S3 — U2 replaces it in place with the Claude chat.
 * Five fixed questions, one per profile part; each answer is saved through updateProfile.
 */
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  CITY_VALUES,
  GROUP_SIZES,
  SLOTS,
  type ProfilePatch,
  type Slot,
} from '@/contracts/identity';
import type { MessageKey } from '@/lib/i18n';
import { useI18n } from './i18n-provider';

const selectClass = 'h-11 w-full rounded-md border border-border bg-background px-2';

export function ProfileStub({ initialDone }: { initialDone: number }) {
  const { t } = useI18n();
  const [step, setStep] = useState(Math.min(initialDone, 4));
  const [done, setDone] = useState(initialDone);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outOfArea, setOutOfArea] = useState(false);

  const [interests, setInterests] = useState('');
  const [comfort, setComfort] = useState('3');
  const [size, setSize] = useState<string>('medium');
  const [slots, setSlots] = useState<Slot[]>([]);
  const [budget, setBudget] = useState('');
  const [city, setCity] = useState<string>('Madrid');

  const patches: Array<() => ProfilePatch | null> = [
    () => (interests.trim() ? { interestsGoals: interests.trim() } : null),
    () => ({
      comfortLevel: Number(comfort),
      preferredGroupSize: size as ProfilePatch['preferredGroupSize'],
    }),
    () => (slots.length ? { freeSlots: slots } : null),
    () =>
      budget !== '' && Number.isInteger(Number(budget)) ? { budgetMax: Number(budget) } : null,
    () => ({ city: city as ProfilePatch['city'] }),
  ];

  const save = async () => {
    const patch = patches[step]!();
    if (!patch) return;
    setBusy(true);
    setError(false);
    try {
      const response = await fetch('/api/stub/profile', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = (await response.json()) as { progress: { done: number }; complete: boolean };
      setDone(body.progress.done);
      setComplete(body.complete);
      setOutOfArea(patch.city === 'Other');
      if (step < 4) setStep(step + 1);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const questions: MessageKey[] = [
    'chat.interests',
    'chat.comfort',
    'chat.slots',
    'chat.budget',
    'chat.city',
  ];

  return (
    <div className="mt-4 space-y-4">
      <p aria-live="polite" data-testid="stub-progress" className="text-sm text-muted-foreground">
        {t('chat.progress', { done })}
      </p>
      <progress className="w-full" value={done} max={5} aria-label={t('chat.progress', { done })} />

      {step === 0 && (
        <div>
          <Label htmlFor="stub-interests">{t(questions[0]!)}</Label>
          <textarea
            id="stub-interests"
            data-testid="stub-interests"
            className="mt-1 w-full rounded-md border border-border p-2"
            maxLength={2000}
            value={interests}
            onChange={(e) => setInterests(e.target.value)}
          />
        </div>
      )}
      {step === 1 && (
        <div className="space-y-3">
          <div>
            <Label htmlFor="stub-comfort">{t('chat.comfort')}</Label>
            <select
              id="stub-comfort"
              data-testid="stub-comfort"
              className={selectClass}
              value={comfort}
              onChange={(e) => setComfort(e.target.value)}
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={String(n)}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="stub-group-size">{t('chat.groupSize')}</Label>
            <select
              id="stub-group-size"
              data-testid="stub-group-size"
              className={selectClass}
              value={size}
              onChange={(e) => setSize(e.target.value)}
            >
              {GROUP_SIZES.map((s) => (
                <option key={s} value={s}>
                  {t(`size.${s}`)}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
      {step === 2 && (
        <fieldset>
          <legend className="text-sm font-medium">{t('chat.slots')}</legend>
          {SLOTS.map((slot) => (
            <label key={slot} className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                data-testid={`stub-slot-${slot}`}
                checked={slots.includes(slot)}
                onChange={(e) =>
                  setSlots(e.target.checked ? [...slots, slot] : slots.filter((s) => s !== slot))
                }
              />
              {t(`slot.${slot}`)}
            </label>
          ))}
        </fieldset>
      )}
      {step === 3 && (
        <div>
          <Label htmlFor="stub-budget">{t('chat.budget')}</Label>
          <Input
            id="stub-budget"
            data-testid="stub-budget"
            type="number"
            min={0}
            max={1000}
            inputMode="numeric"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
          />
        </div>
      )}
      {step === 4 && (
        <div>
          <Label htmlFor="stub-city">{t('chat.city')}</Label>
          <select
            id="stub-city"
            data-testid="stub-city"
            className={selectClass}
            value={city}
            onChange={(e) => setCity(e.target.value)}
          >
            {CITY_VALUES.map((c) => (
              <option key={c} value={c}>
                {c === 'Other' ? t('city.Other') : c}
              </option>
            ))}
          </select>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          <span aria-hidden="true">⚠ </span>
          <span>{t('chat.error')}</span>
        </p>
      )}
      {outOfArea && <p>{t('chat.outOfArea')}</p>}

      <Button data-testid="stub-next" onClick={save} disabled={busy}>
        {step < 4 ? t('chat.next') : t('chat.save')}
      </Button>
      {complete && (
        <a
          href="/me"
          data-testid="stub-complete"
          className="ml-3 inline-flex min-h-11 items-center underline"
        >
          {t('chat.complete')}
        </a>
      )}
    </div>
  );
}
