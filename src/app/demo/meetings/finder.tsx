import { useEffect, useRef, useState } from 'react';
import venues from './directory';
import type { Meeting } from './proposals';
import type { Graph } from './graph';
import s from './finder.module.css';

export type Destination = {
  type: 'Person' | 'Meeting' | 'Venue' | 'History';
  id: string;
  title: string;
  subtitle: string;
};
const clean = (v: string) => v.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
export function Finder({
  graph,
  meetings,
  history,
  go,
  close,
}: {
  graph: Graph;
  meetings: Meeting[];
  history: Meeting[];
  go: (r: Destination) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, search] = useState('');
  const [index, pick] = useState(0);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const words = clean(query).trim().split(/\s+/);
  const matches = (v: string) => words.every((w) => clean(v).includes(w));
  function groups(rows: Meeting[], type: 'Meeting' | 'History'): Destination[] {
    return rows
      .filter((m) =>
        matches(
          [m.id, m.title, m.city, m.venue, m.source, m.status, ...m.guests.map((g) => g.name)].join(
            ' ',
          ),
        ),
      )
      .map((m) => ({
        type,
        id: m.id,
        title:
          m.source === 'Instinct'
            ? m.title.startsWith('Alex')
              ? m.title
              : 'Alex · ' + m.title
            : m.venue,
        subtitle: type === 'History' ? m.detail : m.city + ' · ' + m.status,
      }));
  }
  const results: Destination[] = [
    ...groups(meetings, 'Meeting').slice(0, query ? 22 : 2),
    ...graph.people
      .filter((p) => matches([p.name, p.role, p.city, p.id].join(' ')))
      .map((p) => ({
        type: 'Person' as const,
        id: p.id,
        title: p.name,
        subtitle: p.city + ' · ' + p.role,
      }))
      .slice(0, query ? 200 : 3),
    ...venues
      .filter((v) => matches([v.name, v.address, v.city].join(' ')))
      .map((v) => ({
        type: 'Venue' as const,
        id: v.name,
        title: v.name,
        subtitle: v.city + ' · ' + v.address,
      }))
      .slice(0, query ? venues.length : 2),
    ...groups(history, 'History').slice(0, query ? history.length : 1),
  ];
  // Keep the first screen useful when a city matches every category.
  const counts = new Map<string, number>();
  const rank = new Map<Destination, number>();
  for (const item of results) {
    if (item.type === 'Person' && clean(item.title) === clean(query.trim())) {
      rank.set(item, -700);
      continue;
    }
    const n = counts.get(item.type) ?? 0;
    counts.set(item.type, n + 1);
    const exact =
      query && (clean(item.title).startsWith(clean(query)) || clean(item.id) === clean(query));
    rank.set(item, (item.type === 'History' ? 1000 : 0) + (exact ? -500 : 0) + n);
  }
  results.sort((a, b) => rank.get(a)! - rank.get(b)!);
  const active = Math.min(index, results.length - 1);
  useEffect(() => {
    dialog.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
  }, [active, query]);
  return (
    <dialog
      ref={dialog}
      className={s.finder}
      aria-label="Search DEGE"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className={s.box}>
        <div className={s.field}>
          <svg viewBox="0 0 24 24" width="23" stroke="currentColor" fill="none" strokeWidth="1.7">
            <circle cx="10" cy="10" r="7" />
            <path d="M15 15L22 22" />
          </svg>
          <input
            type="search"
            autoFocus
            aria-label="Search DEGE"
            aria-controls="matches"
            aria-activedescendant={active >= 0 ? 'match-' + active : undefined}
            placeholder="Search people, meetings and venues"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              pick(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                close();
              }
              if (!results.length) return;
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                pick((active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length);
              }
              if (e.key === 'Enter' && results[active]) go(results[active]);
            }}
          />
          <button onClick={close}>Esc</button>
        </div>
        <div role="listbox" id="matches" aria-label="Results" className={s.matches}>
          {results.map((r, i) => (
            <button
              id={'match-' + i}
              key={r.type + r.id}
              role="option"
              aria-selected={i === active}
              onClick={() => go(r)}
            >
              <small>{r.type}</small>
              <div>
                <b>{r.title}</b>
                <span>{r.subtitle}</span>
              </div>
              <i>{i === active ? '↵' : '↗'}</i>
            </button>
          ))}
          {!results.length && <p>No results. Try a name, venue or meeting ID.</p>}
        </div>
      </div>
    </dialog>
  );
}
