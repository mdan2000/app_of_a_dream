import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/components/i18n-provider';
import type { Lang } from '@/lib/i18n';
import type { CoverageRow } from '@/modules/matching/types';
import { CityRowsView } from '@/slots/approver/city-rows-view';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

const empty = (city: CoverageRow['city']): CoverageRow => ({
  city,
  waiting: 0,
  onBreak: 0,
  placed: 0,
  eligible: 0,
  notPlaced: [],
  running: false,
  lastRound: null,
});

const madrid: CoverageRow = {
  city: 'Madrid',
  waiting: 2,
  onBreak: 3,
  placed: 6,
  eligible: 8,
  notPlaced: [
    { participantId: 'p7', name: 'Odd', reason: 'no_shared_slot', status: 'waiting' },
    { participantId: 'p8', name: 'Pobre', reason: 'no_group_fits', status: 'not_this_round' },
  ],
  running: false,
  lastRound: {
    roundId: 'r1',
    trigger: 'auto',
    status: 'finished',
    finishedAt: '2026-12-11T10:00:05.000Z',
    usedFallback: true,
    batches: 3,
    fallbackBatches: 1,
  },
};

const rows = [madrid, empty('Barcelona'), empty('Valencia'), empty('Sevilla')];

function renderRows(initialRows: CoverageRow[], lang: Lang = 'en', loadError = false) {
  render(
    <I18nProvider initialLang={lang}>
      <CityRowsView initialRows={initialRows} loadError={loadError} />
    </I18nProvider>,
  );
}

describe('S7 city rows (U3, C10 cityRows)', () => {
  beforeEach(() => {
    refresh.mockReset();
    vi.stubGlobal('fetch', vi.fn());
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows waiting, placed/eligible and who was not placed, with reasons', () => {
    renderRows(rows);
    expect(screen.getAllByTestId(/^city-row-/)).toHaveLength(4);
    expect(screen.getByTestId('city-waiting-Madrid').textContent).toBe('2 waiting');
    expect(screen.getByTestId('city-placed-Madrid').textContent).toBe('Last round: 6 of 8 placed');
    const notPlaced = screen.getByTestId('city-not-placed-Madrid').textContent;
    expect(notPlaced).toContain('Odd');
    expect(notPlaced).toContain('Fewer than 3 people share a free time');
    expect(notPlaced).toContain('Pobre');
    expect(notPlaced).toContain('No pending group fits their city, time and budget');
    expect(notPlaced).toContain('Not this round');
    expect(screen.getByTestId('city-row-Madrid').textContent).toContain(
      'Rule-based grouping was used',
    );
    expect(screen.getByTestId('city-placed-Sevilla').textContent).toBe('No round yet');
  });

  it('has Spanish text for every label', () => {
    renderRows(rows, 'es');
    expect(screen.getByTestId('city-waiting-Madrid').textContent).toBe('2 esperando');
    expect(screen.getByTestId('city-placed-Madrid').textContent).toBe(
      'Última ronda: 6 de 8 con grupo',
    );
    expect(screen.getByTestId('city-run-Madrid').textContent).toBe('Ejecutar una ronda ahora');
    expect(screen.getByTestId('city-placed-Sevilla').textContent).toBe('Todavía no hay rondas');
  });

  it('"Run a round now" posts the city, then reloads coverage and the ticket list', async () => {
    const after = rows.map((r) =>
      r.city === 'Sevilla' ? { ...r, placed: 3, eligible: 3, lastRound: madrid.lastRound } : r,
    );
    vi.mocked(fetch)
      .mockResolvedValueOnce(Response.json({ roundId: 'r2' }))
      .mockResolvedValueOnce(Response.json(after));
    renderRows(rows);
    fireEvent.click(screen.getByTestId('city-run-Sevilla'));
    expect(await screen.findByText('Round finished.')).toBeTruthy();
    expect(fetch).toHaveBeenNthCalledWith(
      1,
      '/api/matching/rounds',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ city: 'Sevilla' }) }),
    );
    expect(fetch).toHaveBeenNthCalledWith(2, '/api/matching/coverage', { cache: 'no-store' });
    expect(screen.getByTestId('city-placed-Sevilla').textContent).toBe('Last round: 3 of 3 placed');
    expect(refresh).toHaveBeenCalled();
  });

  it('says when a round is already running, and when it failed', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      Response.json({ error: 'round_running' }, { status: 409 }),
    );
    renderRows(rows);
    fireEvent.click(screen.getByTestId('city-run-Madrid'));
    expect(await screen.findByText('A round is already running for this city.')).toBeTruthy();

    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByTestId('city-run-Valencia'));
    expect(await screen.findByText("Couldn't run the round. Try again.")).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('says how many batches fell back, in English and Spanish (plan step 5)', () => {
    renderRows(rows);
    expect(screen.getByTestId('city-fallback-batches-Madrid').textContent).toBe(
      'Claude unavailable for 1 of 3 batches',
    );
    expect(screen.queryByTestId('city-fallback-batches-Sevilla')).toBeNull();
    cleanup();
    renderRows(rows, 'es');
    expect(screen.getByTestId('city-fallback-batches-Madrid').textContent).toBe(
      'Claude no estuvo disponible en 1 de 3 lotes',
    );
  });

  it('shows no batch count when every batch was grouped by Claude, or for older rounds', () => {
    const allClaude = {
      ...madrid,
      lastRound: { ...madrid.lastRound!, usedFallback: false, fallbackBatches: 0 },
    };
    const older = {
      ...madrid,
      city: 'Valencia' as const,
      lastRound: { ...madrid.lastRound!, batches: 0, fallbackBatches: 0 },
    };
    renderRows([allClaude, older]);
    expect(screen.queryByTestId('city-fallback-batches-Madrid')).toBeNull();
    expect(screen.getByTestId('city-row-Madrid').textContent).not.toContain('Rule-based');
    expect(screen.queryByTestId('city-fallback-batches-Valencia')).toBeNull();
    expect(screen.getByTestId('city-row-Valencia').textContent).toContain(
      'Rule-based grouping was used',
    );
  });

  it('shows how many people are on a break, in English and Spanish (fairness plan step 8)', () => {
    renderRows(rows);
    expect(screen.getByTestId('city-on-break-Madrid').textContent).toBe('3 on a break');
    expect(screen.queryByTestId('city-on-break-Barcelona')).toBeNull();
    cleanup();
    renderRows(rows, 'es');
    expect(screen.getByTestId('city-on-break-Madrid').textContent).toBe('3 en pausa');
  });

  it('shows a running round and disables its button', () => {
    renderRows([{ ...madrid, running: true }]);
    expect(screen.getByTestId('city-row-Madrid').textContent).toContain('A round is running');
    expect((screen.getByTestId('city-run-Madrid') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows an error when the status could not be loaded', () => {
    renderRows([], 'en', true);
    expect(screen.getByRole('alert').textContent).toContain("Couldn't load the matching status.");
  });
});
