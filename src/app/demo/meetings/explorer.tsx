'use client';
import { Progress, Evidence } from './progress';
import { MeetingUpdate, meetingUpdate, type Target } from './updates';
import panel from './thread.module.css';
import { Host, TestHost } from './host';
import { Groups } from './groups';
import directory from './groups.module.css';
import { Appearance, useAppearance } from './appearance';
import { Finder } from './finder';
import { useEffect, useRef, useState } from 'react';
import { Places } from './venues';
import { Network } from './network';
import type { Graph } from './graph';
import Image from 'next/image';
import type { Meeting } from './proposals';
import { activeMeeting } from './feed';
import { portraits, withdrew } from './portrait';
import { reasons } from './introductions';
import { Table } from './table';
import { Thread } from './conversation';
import s from './meetings.module.css';

function clean(str: string) {
  return str.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

function Details({
  meeting: m,
  back,
  initial,
}: {
  meeting: Meeting;
  back: () => void;
  initial?: Target;
}) {
  const [selected, select] = useState(initial?.guest ?? '');

  const [tab, setTab] = useState(initial?.tab ?? 'Activity');

  const [pinned, pin] = useState(initial?.step ?? '');
  const details = useRef<HTMLDivElement>(null);
  const steps = m.steps ?? [];
  const focus = steps.find((step) => step.id === pinned);
  const latest = steps.find((step) => step.state === 'now') ?? steps.at(-1);
  const update = meetingUpdate(m);
  function show(view: string, id = '') {
    pin(id);
    setTab(view);
    details.current?.scrollTo({ top: 0 });
  }
  const roster = m.guests;
  const person = roster.find((p) => p.name === selected);
  const active = roster.filter((g) => !withdrew(g));
  const live = m.source === 'Instinct';
  const followUp =
    live &&
    ['Alex', 'James'].every((name) =>
      active.some((g) => g.name === name && g.status === 'Confirmed'),
    );
  const hostTab = live && m.venue === 'Shakers';
  const activity =
    tab === 'Venue'
      ? m.log.filter((l) => l.includes(m.venue) || l.includes('Venue responded'))
      : m.log;
  return (
    <div className={panel.layout}>
      <div ref={details} className={s.details} data-meeting="true">
        <button onClick={back} className={s.back}>
          ← All meetings
        </button>
        <h2>{live ? m.title : m.venue}</h2>
        <p>
          {live
            ? [
                m.status,
                m.venue !== 'Pending' &&
                !m.title.includes(m.venue) &&
                !m.venue.includes('not recorded')
                  ? m.venue
                  : null,
                active.length + ' of ' + roster.length + ' guests',
                m.provider ? 'Test host' : 'Simulated venue',
              ]
                .filter(Boolean)
                .join(' · ')
            : m.title + ' · ' + roster.length + ' people · ' + m.log[2]?.split(' · ')[1]}
        </p>
        {live && steps.length > 0 && (
          <Progress
            steps={steps.map((step) =>
              step.state === 'now' && step.id.startsWith('invite-') && step.id === update.step
                ? { ...step, note: update.note }
                : step,
            )}
            selected={pinned}
            inspect={(id) => {
              if (!id) {
                show('Activity');
                return;
              }
              show(
                hostTab && (id === 'host' || id === 'host-final') ? 'Organizer email' : 'Activity',
                id,
              );
            }}
          />
        )}
        {!live && <Table meeting={m} selected={selected} select={select} />}
        <div className={s.tabs}>
          {(live
            ? [
                'Activity',
                'Introductions',
                hostTab ? 'Organizer email' : 'Venue',
                ...(followUp ? ['Follow-up'] : []),
              ]
            : ['Matching criteria', 'Venue']
          ).map((item, i) => (
            <button
              key={item}
              aria-pressed={tab === item || (i === 0 && tab === 'Activity')}
              onClick={() => show(item)}
            >
              {item}
            </button>
          ))}
          {live && tab !== 'Activity' && roster.length > 0 && (
            <select
              className={panel.guests}
              aria-label="Guest conversation"
              value={person?.name ?? ''}
              onChange={(event) => select(event.target.value)}
            >
              <option value="">Conversations</option>
              {roster.map((guest) => (
                <option key={guest.name}>{guest.name}</option>
              ))}
            </select>
          )}
        </div>
        {tab === 'Activity' && live && (
          <>
            {focus && <Evidence key={focus.id} pinned step={focus} select={select} />}
            <Table meeting={m} selected="" select={select} />
            {!focus && latest && <Evidence key={latest.id} step={latest} select={select} />}
          </>
        )}
        {tab === 'Venue' && (
          <section>
            <h3>{m.venue}</h3>
            <p>{m.placeStatus ?? 'Suggested venue · no reservation'}</p>
          </section>
        )}
        {tab === 'Follow-up' && followUp ? (
          <section className={s.followUp}>
            <p>After the meeting · Draft only</p>
            <div className={s.pair}>
              {[portraits.Alex!, portraits.James!].map((face, i) => (
                <Image key={i} src={face} width={66} height={66} alt="" />
              ))}
              <h3>Alex & James</h3>
            </div>
            <p>
              Alex is preparing his first seed pitch. James can tell him what an investor needs to
              hear in the first five minutes.
            </p>
            <blockquote>
              James, would you be open to a 15-minute pitch review with Alex next week? Alex can
              bring his first three slides and show you how he automates outbound sales.
            </blockquote>
            <small>Both people must opt in before sharing contact details.</small>
          </section>
        ) : tab === 'Organizer email' ? (
          <Host
            meeting={m}
            phase={pinned === 'host' ? 'initial' : pinned === 'host-final' ? 'final' : undefined}
          />
        ) : tab === 'Introductions' ? (
          <section>
            {active.length < 2 && <p>Waiting for the group to form.</p>}
            {active.map((g) => (
              <button
                className={s.intro}
                key={g.name}
                aria-haspopup="dialog"
                onClick={() => select(g.name)}
              >
                <b>{g.name}</b>
                <span>
                  {reasons(
                    g.name,
                    active.map((p) => p.name),
                  ) ?? g.interest}
                </span>
                <span>{g.offer || 'Seeking introductions'}</span>
              </button>
            ))}
          </section>
        ) : live && tab === 'Activity' ? null : (
          <>
            {live && (
              <div className={s.line}>
                <h3>{tab} · Madrid time</h3>
                <span>{m.venue === 'Venue name not recorded' ? '' : m.venue}</span>
              </div>
            )}
            {activity.map((line, i) => (
              <div className={s.event} key={line + i}>
                {live ? (
                  <>
                    <time>{line.slice(0, 8)}</time>
                    {line.slice(10)}
                  </>
                ) : (
                  line
                )}
              </div>
            ))}
          </>
        )}
      </div>
      {live && person && (
        <Thread
          key={person.name}
          meeting={m}
          round={(m.decisions?.length ?? 0) - 1}
          guest={person}
          dismiss={() => select('')}
        />
      )}
    </div>
  );
}

export function Explorer({
  host,
  proposals,
  graph,
  archive,
}: {
  host: string;
  proposals: Meeting[];
  graph: Graph;
  archive: Meeting[];
}) {
  const appearance = useAppearance();
  const { design, theme } = appearance;
  const [finding, find] = useState(false);
  const [destination, setDestination] = useState({ key: 0, id: '' });
  const [past, setPast] = useState(false);
  const [view, setView] = useState<'network' | 'meetings' | 'venues'>('network');
  function navigate(toNetwork: boolean, key = '', target?: Target) {
    setDestination((prev) => ({ key: prev.key + 1, id: '' }));
    setPast(false);
    setView(toNetwork ? 'network' : 'meetings');
    resetFilters();
    open(key, target);
  }

  const [current, setCurrent] = useState<Meeting | null>(null);
  const [feed, setFeed] = useState('Connecting');
  const [query, search] = useState('');
  const [city, setCity] = useState('');
  const [id, setId] = useState('');
  const [initial, setInitial] = useState<Target>();
  function open(key: string, target?: Target) {
    setInitial(target);
    setId(key);
  }
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let alive = true,
      timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      pending = true;
      try {
        const res = await fetch('/api/demo/tick', {
          cache: 'no-store',
          signal: AbortSignal.timeout(4000),
        });
        if (!res.ok) throw Error();
        const row = activeMeeting(await res.json());
        if (alive) {
          setCurrent((prev) => (JSON.stringify(prev) === JSON.stringify(row) ? prev : row));
          setFeed('Connected');
        }
      } catch {
        if (alive) setFeed('Offline · last snapshot');
      }
      pending = false;
      if (alive && !document.hidden) timer = setTimeout(refresh, 1500);
    }
    let pending = false;
    function resume() {
      clearTimeout(timer);
      if (!document.hidden && !pending) void refresh();
    }
    document.addEventListener('visibilitychange', resume);
    resume();
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && ['f', 'k'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        find(true);
      } else if (
        e.key === 'Escape' &&
        !document.querySelector('dialog[open], #appearance:popover-open')
      ) {
        if (input.current?.value) {
          search('');
          input.current.focus();
        } else {
          open('');
          if (input.current) {
            setCity('');
            input.current.blur();
          }
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('visibilitychange', resume);
      alive = false;
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  const alexGuest = current?.guests.find((g) => g.name === 'Alex');
  const onboarded = !!current?.threads?.Alex?.some((e) => e.inbound && e.version === 0);
  const network =
    onboarded && current
      ? {
          ...graph,
          people: [
            ...graph.people,
            {
              name: 'Alex',
              id: 'instinct-alex',
              city: current.city === 'Pending' ? 'Madrid' : current.city,
              role: 'B2B founder · Instinct',
              degree: 0,
              x: 776,
              y: 220,
            },
          ],
        }
      : graph;
  const all = current ? [current, ...proposals] : proposals;
  const history = archive.filter((a) => a.id !== current?.id);
  const records = past ? history : all;
  const rows = records.filter((m) => {
    if (city && m.city !== city) return false;
    const text = clean(
      [
        m.id,
        m.title,
        m.city,
        m.status,
        m.venue,
        m.source,
        ...m.guests.flatMap((p) => [p.name, p.interest, p.offer]),
      ].join(' '),
    );
    return clean(query)
      .trim()
      .split(/\s+/)
      .every((word) => text.includes(word));
  });
  const selected = records.find((m) => m.id === id);
  const browsing = view === 'meetings' && !selected;
  const [returnTo, setReturnTo] = useState('');
  function resetFilters() {
    search('');
    setCity('');
    setReturnTo('');
  }
  return (
    <TestHost.Provider value={host}>
      <div className={s.app} data-design={design} data-theme={theme.toLowerCase()} data-view={view}>
        <Appearance {...appearance} network={view === 'network'} />
        {finding && (
          <Finder
            graph={network}
            meetings={all}
            history={history}
            close={() => find(false)}
            go={(r) => {
              find(false);
              resetFilters();
              setPast(r.type === 'History');
              setDestination((prev) => ({ key: prev.key + 1, id: r.id }));
              open(r.type === 'Meeting' || r.type === 'History' ? r.id : '');
              setView(r.type === 'Person' ? 'network' : r.type === 'Venue' ? 'venues' : 'meetings');
            }}
          />
        )}
        <header className={browsing ? directory.header : undefined}>
          <strong>
            <svg
              width="37"
              height="32"
              viewBox="0 0 52 44"
              fill="none"
              stroke="#3535ed"
              strokeWidth="3"
            >
              <ellipse cx="26" cy="22" rx="24" ry="11" transform="rotate(-38 26 22)" />
              <ellipse cx="26" cy="22" rx="24" ry="11" transform="rotate(38 26 22)" />
              <circle cx="26" cy="22" r="3" fill="#3535ed" />
            </svg>{' '}
            DEGE
          </strong>
          <nav className={s.nav}>
            <button aria-pressed={view === 'network'} onClick={() => navigate(true)}>
              Network
            </button>
            <button aria-pressed={view === 'meetings'} onClick={() => navigate(false)}>
              Meetings{!browsing && <sup>{all.length}</sup>}
            </button>
            <button aria-pressed={view === 'venues'} onClick={() => setView('venues')}>
              Venues
            </button>
          </nav>
          {feed.startsWith('Offline') && <small>{feed}</small>}
          <button
            className={s.searchButton}
            onClick={() => find(true)}
            aria-label="Search DEGE"
            title="Search DEGE (Ctrl / ⌘ K)"
          >
            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <circle cx="10" cy="10" r="7" />
              <path d="m15 15 6 6" />
            </svg>
          </button>
        </header>
        {current && (
          <MeetingUpdate
            key={current.id}
            meeting={current}
            hidden={finding || (view === 'meetings' && selected === current)}
            visit={(target) => navigate(false, current.id, target)}
          />
        )}
        {view === 'venues' ? (
          <Places
            key={destination.key}
            initial={destination.id}
            meetings={all}
            enter={(key) => navigate(false, key)}
          />
        ) : view === 'network' ? (
          <Network
            design={design}
            profile={
              current && alexGuest ? (
                <Thread
                  meeting={current}
                  guest={alexGuest}
                  round={(current.decisions?.length ?? 0) - 1}
                />
              ) : null
            }
            key={destination.key}
            initial={destination.id}
            graph={network}
            current={current}
            meetings={all}
            enter={(key) => navigate(false, key)}
          />
        ) : selected ? (
          <div className={s.workspace} data-exchange={selected.source === 'Instinct'}>
            <div className={s.canvas} style={{ gridArea: '1 / 1 / -1 / -1' }}>
              <Details
                key={selected.id}
                meeting={selected}
                initial={initial}
                back={() => {
                  setReturnTo(selected.id);
                  open('');
                }}
              />
            </div>
          </div>
        ) : (
          <main className={directory.directory} aria-label="Meeting directory">
            <div className={directory.toolbar}>
              <div className={directory.scope}>
                {['Current', 'History'].map((name, i) => (
                  <button
                    key={name}
                    aria-pressed={past === (i === 1)}
                    onClick={() => {
                      setPast(i === 1);
                      resetFilters();
                    }}
                  >
                    {name} · {i ? history.length : all.length}
                  </button>
                ))}
              </div>
              <span role="status" className={directory.results}>
                {(query || city) && rows.length + (rows.length === 1 ? ' result' : ' results')}
              </span>
              <input
                ref={input}
                aria-label="Search meetings"
                placeholder="Guest or venue"
                type="search"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  setReturnTo('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && rows[0]) open(rows[0].id);
                }}
              />
              <select
                aria-label="Filter by city"
                value={city}
                onChange={(e) => {
                  setCity(e.target.value);
                  setReturnTo('');
                }}
              >
                <option value="">All cities</option>
                {[...new Set(records.map((m) => m.city))].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            {rows.length ? (
              <Groups
                key={JSON.stringify([past, city, query])}
                rows={rows}
                open={open}
                returnTo={returnTo}
              />
            ) : (
              <p className={directory.empty}>
                {city || query ? (
                  <>
                    No matching meetings. <button onClick={resetFilters}>Clear filters</button>
                  </>
                ) : past ? (
                  'No meeting history yet.'
                ) : (
                  'No current meetings.'
                )}
              </p>
            )}
          </main>
        )}
      </div>
    </TestHost.Provider>
  );
}
