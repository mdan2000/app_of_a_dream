import { useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { Meeting } from './proposals';
import s from './groups.module.css';

function slot(m: Meeting) {
  if (m.source === 'Proposal') return m.title.split(' · ')[0];
  if (m.status === 'Archived') return m.detail.split(' · ').slice(1, 3).join(' · ');
  const invitation = m.threads?.Alex?.findLast((e) => e.detail?.includes('When: '));
  return invitation?.detail?.match(/^When: (.+)$/m)?.[1] ?? 'Time pending';
}

function Entry({ m, open }: { m: Meeting; open: (id: string) => void }) {
  const proposal = m.source === 'Proposal';
  const title = proposal ? (m.venue === 'Unassigned' ? 'Venue pending' : m.venue) : m.title;
  const location = [m.city === 'Pending' ? 'City pending' : m.city];
  if (!proposal && !title.includes(m.venue) && m.venue !== 'Pending') location.push(m.venue);
  const count = m.guests.filter((g) => g.status !== 'Declined').length;
  return (
    <button type="button" className={s.entry} onClick={() => open(m.id)}>
      <span className={s.title}>
        <strong>{proposal ? title.replace(/ \(.*\)$/, '') : title}</strong>
        {proposal && <small>{m.id}</small>}
      </span>
      <span className={s.location}>{location.join(' · ')}</span>
      <span className={s.slot}>{slot(m)}</span>
      <span className={s.guests}>
        {count} {count === 1 ? 'guest' : 'guests'}
      </span>
      <span className={s.status} data-status={m.status}>
        {m.status}
      </span>
      <span className="sr-only">{m.guests.map((g) => g.name).join(', ')}</span>
    </button>
  );
}

type Props = {
  rows: Meeting[];
  open: (id: string) => void;
  returnTo: string;
};

// Keep a few rows above and below the viewport for continuous keyboard navigation.
const spare = 3;

export function Groups({ rows, open, returnTo }: Props) {
  const view = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ height: 640, row: 76 });
  const [top, setTop] = useState(0);
  const [target] = useState(() => rows.findIndex((m) => m.id === returnTo));
  const restored = useRef(false);

  useLayoutEffect(() => {
    const scroller = view.current!;
    let initial = true;
    const measure = () => {
      const row = scroller.querySelector('li')!.offsetHeight;
      const height = scroller.clientHeight;

      if (initial && target >= 0) {
        scroller.scrollTop = target * row - (height - row) / 2;
        setTop(scroller.scrollTop);
      }
      initial = false;
      setBox((b) => (b.row === row && b.height === height ? b : { row, height }));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [target]);

  const first = Math.min(Math.floor(top / box.row), Math.max(0, rows.length - 1));
  const from = Math.max(0, first - spare);
  const to = Math.min(rows.length, first + Math.ceil(box.height / box.row) + 1 + spare);

  useLayoutEffect(() => {
    if (restored.current || target < from || target >= to) return;
    view.current
      ?.querySelector<HTMLButtonElement>(`[aria-posinset="${target + 1}"] button`)
      ?.focus();
    restored.current = true;
  }, [from, to, target]);

  function step(e: KeyboardEvent<HTMLUListElement>) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const item = (e.target as HTMLElement).closest('li');
    const next = e.key === 'ArrowDown' ? item?.nextElementSibling : item?.previousElementSibling;
    next?.querySelector('button')?.focus();
  }

  return (
    <div className={s.scroll} ref={view} onScroll={(e) => setTop(e.currentTarget.scrollTop)}>
      <ul
        aria-label="Meetings"
        onKeyDown={step}
        style={{ paddingTop: from * box.row, paddingBottom: (rows.length - to) * box.row }}
      >
        {rows.slice(from, to).map((m, i) => (
          <li key={m.id} aria-setsize={rows.length} aria-posinset={from + i + 1}>
            <Entry m={m} open={open} />
          </li>
        ))}
      </ul>
    </div>
  );
}
