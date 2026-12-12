/**
 * C10 S7 `cityRows` slot — owned by U3: waiting, placed/eligible, coverage and "Run a round now".
 * A server component: it reads the coverage once and hands it to the client view.
 */
import { log } from '@/lib/log';
import type { CoverageRow } from '@/modules/matching/types';
import { services } from '@/stubs/register';
import { CityRowsView } from './city-rows-view';

export async function CityRows() {
  let rows: CoverageRow[] = [];
  let loadError = false;
  try {
    rows = await services().matching.coverage();
  } catch (error) {
    // The ticket list below still renders; the approver sees that the rows failed.
    log.error('matching.coverage_failed', { detail: { error } });
    loadError = true;
  }
  return <CityRowsView initialRows={rows} loadError={loadError} />;
}
