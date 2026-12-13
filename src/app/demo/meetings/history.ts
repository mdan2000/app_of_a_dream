import { correspondence, journey } from './journey';
import { exchanges } from './exchange';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { FOUNDER_TABLE } from '@/modules/demo/people';
import type { Meeting } from './proposals';
type RecordEvent = { at: string; kind: string; actor: string };
// Only pass a summary of the six-person rehearsal to the browser. Archives
// also contain prompts, URLs and internal run keys which must stay server-side.
export function history(): Meeting[] {
  const folder = join(process.cwd(), '.instinct-runs');
  if (!existsSync(folder)) return [];
  const result: Meeting[] = [];
  for (const file of readdirSync(folder)
    .filter((n) => /^[a-z0-9]+\.json$/.test(n))
    .sort()
    .reverse()) {
    let office = false;
    let events: RecordEvent[];
    try {
      const record = JSON.parse(readFileSync(join(folder, file), 'utf8'));
      if (record.step !== 'done' || !record.confirmed || !Array.isArray(record.events)) continue;
      office = record.office === true;
      events = record.events;
    } catch {
      continue;
    }
    const names = ['Alex', ...FOUNDER_TABLE.map((g) => g.name)];
    const answers: Record<string, string>[] = [{}];
    const log: string[] = [];
    let updated = false,
      confirmed = false;
    const format = (at: string) =>
      new Date(at).toLocaleTimeString('en-GB', { timeZone: 'Europe/Madrid' });
    for (const { at, actor, kind } of events) {
      const who = actor?.replace(/^agent:/, '');
      let label = '';
      if (kind === 'group') label = 'Group formed';
      if (kind === 'update') {
        answers.push({});
        label = 'Invitation revised';
      }
      if ((kind === 'yes' || kind === 'no') && names.includes(who)) {
        const response = kind === 'yes' ? 'Accepted' : 'Declined';
        answers.at(-1)![who] = response;
        label = who + ' · ' + response;
      }
      if (kind === 'confirmed') {
        confirmed = true;
        label = 'Group confirmed';
      }
      if (kind === 'venue' && actor === 'venue' && confirmed) {
        updated = true;
        label = 'Venue responded to final headcount';
      }
      if (label) log.push(format(at) + '  ' + label);
    }
    const end = events.find((e) => e.kind === 'confirmed');
    if (!end || !names.every((n) => answers.some((a) => a[n]))) continue;
    const stamp =
      new Date(end.at).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        timeZone: 'Europe/Madrid',
      }) +
      ' · ' +
      format(end.at);
    const provider = events.some((e) => e.kind.startsWith('provider_'));
    const options = { names, archive: true, provider };
    result.push({
      steps: journey(events, options),
      mail: office ? correspondence(events, options) : [],
      provider,
      id: 'DEGE-' + file.slice(-11, -5).toUpperCase(),
      title: office ? 'Founders’ Table at Shakers' : 'Founders’ dinner',
      city: 'Madrid',
      source: 'Instinct',
      status: 'Archived',
      detail: 'Rehearsal · ' + stamp + ' · Simulated guests and venue',
      guests: names.map((name) => {
        const p = FOUNDER_TABLE.find((g) => g.name === name);
        return {
          name,
          interest: p?.interestsGoals ?? 'B2B founder seeking seed advice',
          offer: p?.helpWith ?? '',
          status: answers.some((a) => a[name] === 'Declined')
            ? 'Declined'
            : answers.at(-1)![name] === 'Accepted'
              ? 'Confirmed'
              : 'Unknown',
        };
      }),
      threads: exchanges(events, names, true),
      decisions: answers,
      venue: office ? 'Shakers' : 'Venue name not recorded',
      placeStatus: updated ? 'Headcount confirmed' : 'Response not recorded',
      log: log.reverse(),
    });
  }
  return result;
}
