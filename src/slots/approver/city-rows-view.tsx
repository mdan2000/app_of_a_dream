'use client';

/**
 * C10 S7 `cityRows` view (U3): per demo city, the people waiting, the last round's placed/eligible
 * and who was not placed with the reason (FR6.8), and "Run a round now" (AC4.1.3).
 */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useI18n } from '@/components/i18n-provider';
import type { City } from '@/contracts/identity';
import type { CoverageRow } from '@/modules/matching/types';

type RunState = 'idle' | 'running' | 'done' | 'busy' | 'error';

function CityRow({
  row,
  state,
  onRun,
}: {
  row: CoverageRow;
  state: RunState;
  onRun: (city: City) => void;
}) {
  const { t } = useI18n();
  const { city } = row;
  return (
    <Card data-testid={`city-row-${city}`}>
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div>
          <h3 className="text-base font-semibold">{city}</h3>
          <p className="text-sm" data-testid={`city-waiting-${city}`}>
            {t('matching.waiting', { count: row.waiting })}
          </p>
          {row.onBreak > 0 && (
            <p className="text-sm text-muted-foreground" data-testid={`city-on-break-${city}`}>
              {t('matching.onBreak', { count: row.onBreak })}
            </p>
          )}
          <p className="text-sm" data-testid={`city-placed-${city}`}>
            {row.lastRound
              ? t('matching.placed', { placed: row.placed, eligible: row.eligible })
              : t('matching.noRound')}
          </p>
          {row.running && <p className="text-sm text-muted-foreground">{t('matching.running')}</p>}
          {row.lastRound?.usedFallback && (
            <p className="text-sm text-muted-foreground">{t('matching.fallback')}</p>
          )}
          {row.lastRound && row.lastRound.batches > 0 && row.lastRound.fallbackBatches > 0 && (
            <p
              className="text-sm text-muted-foreground"
              data-testid={`city-fallback-batches-${city}`}
            >
              {t('matching.fallbackBatches', {
                failed: row.lastRound.fallbackBatches,
                total: row.lastRound.batches,
              })}
            </p>
          )}
        </div>
        <Button
          data-testid={`city-run-${city}`}
          disabled={row.running || state === 'running'}
          onClick={() => onRun(city)}
        >
          {t('matching.runNow')}
        </Button>
      </div>
      {row.notPlaced.length > 0 && (
        <div className="mt-2" data-testid={`city-not-placed-${city}`}>
          <h4 className="text-sm font-medium">{t('matching.notPlacedTitle')}</h4>
          <ul className="list-disc pl-5 text-sm">
            {row.notPlaced.map((person) => (
              <li key={person.participantId}>
                {person.name}: {t(`matching.reason.${person.reason}`)} (
                {t(`matching.status.${person.status}`)})
              </li>
            ))}
          </ul>
        </div>
      )}
      {state === 'done' && (
        <p role="status" className="mt-2 text-sm" data-testid={`city-message-${city}`}>
          <span aria-hidden="true">✓ </span>
          <span>{t('matching.runDone')}</span>
        </p>
      )}
      {(state === 'busy' || state === 'error') && (
        <p
          role="alert"
          className="mt-2 text-sm text-destructive"
          data-testid={`city-message-${city}`}
        >
          <span aria-hidden="true">⚠ </span>
          <span>{t(state === 'busy' ? 'matching.busy' : 'matching.error')}</span>
        </p>
      )}
    </Card>
  );
}

export function CityRowsView({
  initialRows,
  loadError = false,
}: {
  initialRows: CoverageRow[];
  loadError?: boolean;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);
  const [states, setStates] = useState<Partial<Record<City, RunState>>>({});
  const setState = (city: City, state: RunState) =>
    setStates((current) => ({ ...current, [city]: state }));

  const run = async (city: City) => {
    setState(city, 'running');
    try {
      const response = await fetch('/api/matching/rounds', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ city }),
      });
      if (response.status === 409) return setState(city, 'busy');
      if (!response.ok) return setState(city, 'error');
      const coverage = await fetch('/api/matching/coverage', { cache: 'no-store' });
      if (coverage.ok) setRows((await coverage.json()) as CoverageRow[]);
      setState(city, 'done');
      // New groups create tickets: reload the server-rendered ticket list.
      router.refresh();
    } catch {
      setState(city, 'error');
    }
  };

  return (
    <section aria-labelledby="matching-title" className="mt-6 space-y-3">
      <h2 id="matching-title" className="text-xl font-extrabold tracking-tight">
        {t('matching.title')}
      </h2>
      {loadError && (
        <p role="alert" className="text-sm text-destructive">
          <span aria-hidden="true">⚠ </span>
          <span>{t('matching.loadError')}</span>
        </p>
      )}
      {rows.map((row) => (
        <CityRow key={row.city} row={row} state={states[row.city] ?? 'idle'} onRun={run} />
      ))}
    </section>
  );
}
