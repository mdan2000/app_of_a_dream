'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { clusterLayout } from './clusters';
import { createScene, type Scene } from './scene';
import { Onboarding } from './onboarding';
import type { Graph } from './graph';
import type { Meeting } from './proposals';
import s from './network.module.css';
import common from './meetings.module.css';

const ALEX = 'instinct-alex';
type Tab = 'connections' | 'conversation';
const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

export function Network({
  initial,
  profile,
  design,
  graph,
  current,
  meetings,
  enter,
}: {
  initial?: string;
  profile: React.ReactNode;
  design: number;
  graph: Graph;
  current: Meeting | null;
  meetings: Meeting[];
  enter: (id: string) => void;
}) {
  const { edges, people } = graph;
  const layout = useMemo(() => clusterLayout(people, design), [people, design]);
  const dots = useMemo(
    () =>
      people.map((p) => ({
        id: p.id,
        name: p.name,
        city: p.city,
        degree: p.degree,
        ...layout.points.get(p.id)!,
      })),
    [people, layout],
  );
  const start = people.findIndex((p) => p.id === initial);
  const [focus, setFocus] = useState<number | null>(start < 0 ? null : start);
  const [tab, setTab] = useState<Tab>(
    start >= 0 && initial === ALEX ? 'conversation' : 'connections',
  );
  const [query, search] = useState('');
  const [city, setCity] = useState('');
  const [away, setAway] = useState(false);
  const tabs = useId();

  const person = focus === null ? null : (people[focus] ?? null);
  const cities = [...new Set(people.map((p) => p.city))].sort();
  const visible = people
    .map((p, i) => ({ ...p, i }))
    .filter(
      (p) =>
        (!city || p.city === city) &&
        normalize(p.name + ' ' + p.role + ' ' + p.city + ' ' + p.id).includes(normalize(query)),
    )
    .sort((a, b) => b.degree - a.degree);
  const shown = visible.length === people.length ? null : new Set(visible.map((p) => p.i));
  const connections = person
    ? [...new Set(edges.flatMap(([a, b]) => (a === focus ? [b] : b === focus ? [a] : [])))]
        .flatMap((i) => {
          const p = people[i];
          return p ? [{ ...p, i }] : [];
        })
        .sort((a, b) => b.degree - a.degree)
    : [];
  const related = !person
    ? null
    : person.id === ALEX
      ? current?.decisions?.length
        ? current
        : null
      : (meetings.find((m) => m.guests.some((g) => g.profileId === person.id)) ?? null);

  // The network itself is drawn imperatively: hovering and orbiting never re-render this tree.
  const stage = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene | null>(null);
  const act = useRef({
    pick: (_index: number | null) => {},
    city: (_name: string) => {},
    home: () => {},
  });
  // Ignore flyovers while the pointer is crossing a dense part of the list.
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(pending.current), []);
  function preview(i: number | null) {
    clearTimeout(pending.current);
    pending.current = setTimeout(() => scene.current?.hover(i), i === null ? 120 : 40);
  }
  function pick(n: number | null) {
    clearTimeout(pending.current);
    scene.current?.hover(null);
    setFocus(n);
    if (n === null) return;
    // Alex's record is a conversation; everyone else opens on their ties.
    if (people[n]?.id === ALEX) setTab('conversation');
    else if (person?.id === ALEX) setTab('connections');
  }
  function reset() {
    scene.current?.home();
    pick(null);
    setCity('');
  }
  useEffect(() => {
    act.current = {
      pick,
      city: (name) => setCity((now) => (now === name ? '' : name)),
      home: () => {
        pick(null);
        setCity('');
      },
    };
  });
  useEffect(() => {
    const made = createScene(stage.current!, {
      pick: (index) => act.current.pick(index),
      city: (name) => act.current.city(name),
      home: () => act.current.home(),
      away: setAway,
    });
    scene.current = made;
    return () => {
      made.destroy();
      scene.current = null;
    };
  }, []);
  useEffect(() => {
    scene.current?.graph(dots, edges, layout.hubs, layout.labels);
  }, [dots, edges, layout]);
  useEffect(() => {
    scene.current?.look({ focus: person ? focus : null, shown, city, hubs: design !== 1 });
  });

  function turn(e: React.KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const next = tab === 'connections' ? 'conversation' : 'connections';
    setTab(next);
    document.getElementById(tabs + next)?.focus();
  }
  const rows = (list: typeof visible) =>
    list.map((p) => (
      <button
        key={p.id}
        onClick={() => pick(p.i)}
        onMouseEnter={() => preview(p.i)}
        onMouseLeave={() => preview(null)}
        onFocus={() => preview(p.i)}
        onBlur={() => preview(null)}
      >
        <div>
          <b>
            <i style={{ background: layout.points.get(p.id)?.ink }} />
            {p.name}
          </b>
          <span>
            {p.role}
            <small>{p.city}</small>
          </span>
        </div>
        <code>{p.degree}</code>
      </button>
    ));

  return (
    <div className={common.workspace}>
      <aside className={s.rail}>
        {person ? (
          <>
            <button className={s.back} onClick={() => pick(null)}>
              ← All profiles
            </button>
            <div className={s.bio}>
              <small>{person.city}</small>
              <h2>{person.name}</h2>
              <p>{person.role}</p>
              {related ? (
                <button onClick={() => enter(related.id)}>
                  {person.id === ALEX ? related.title : related.venue} ↗
                </button>
              ) : null}
            </div>
            <div className={s.tabs} role="tablist" aria-label={person.name}>
              {(['connections', 'conversation'] as const).map((name) => (
                <button
                  key={name}
                  role="tab"
                  id={tabs + name}
                  aria-selected={tab === name}
                  aria-controls={tabs + 'panel'}
                  tabIndex={tab === name ? 0 : -1}
                  onClick={() => setTab(name)}
                  onKeyDown={turn}
                >
                  {name === 'connections' ? 'Connections' : 'Conversation'}
                  {name === 'connections' && <span>{person.degree}</span>}
                </button>
              ))}
            </div>
            <div
              className={s.panel}
              role="tabpanel"
              id={tabs + 'panel'}
              aria-labelledby={tabs + tab}
            >
              {tab === 'connections' ? (
                <div className={s.people}>
                  {rows(connections)}
                  {!connections.length && <p>No connections recorded for {person.name} yet.</p>}
                </div>
              ) : person.id === ALEX ? (
                profile ? (
                  <div className={s.thread}>{profile}</div>
                ) : (
                  <p className={s.empty}>
                    Alex’s conversation with DEGE appears here once their agent connects.
                  </p>
                )
              ) : person.onboarding ? (
                <Onboarding key={person.id} person={person} meeting={related} />
              ) : (
                <p className={s.empty}>No onboarding answers are recorded for {person.name}.</p>
              )}
            </div>
          </>
        ) : (
          <>
            <div className={common.filters}>
              <div className={common.scope}>
                <b>People</b>
              </div>
              <label>
                <input
                  type="search"
                  value={query}
                  aria-label="Search profiles"
                  placeholder="Search people or roles"
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <div className={common.line}>
                <span>
                  {visible.length} {visible.length === 1 ? 'profile' : 'profiles'}
                </span>
                <select
                  aria-label="Network city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                >
                  <option value="">All cities</option>
                  {cities.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className={s.people}>
              {rows(visible)}
              {!visible.length && <p>No matching profiles</p>}
            </div>
          </>
        )}
      </aside>
      <div className={s.space}>
        <div className={s.keyline}>
          <h1>Network</h1>
          <span>
            {person ? person.name : city || 'All cities'} ·{' '}
            {person
              ? person.degree
              : edges.filter(([a, b]) => !shown || (shown.has(a) && shown.has(b))).length}{' '}
            connections
          </span>
        </div>
        <div className={s.stage}>
          <canvas
            ref={stage}
            className={s.graph}
            tabIndex={0}
            role="img"
            aria-label="Profile connections in three dimensions. Drag or use the arrow keys to orbit, scroll or press plus and minus to zoom, press 0 to reset. Profiles can also be opened from the list."
          />
          <p className={s.hint} aria-hidden="true">
            <span>Drag to orbit · Scroll to zoom</span>
            <span>Drag to orbit · Pinch to zoom</span>
          </p>
          <div className={s.tools}>
            {away && (
              <button className={s.reset} onClick={reset}>
                Reset view
              </button>
            )}
            <button aria-label="Zoom out" onClick={() => scene.current?.zoom(1.3)}>
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <path d="M2.5 7h9" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </button>
            <button aria-label="Zoom in" onClick={() => scene.current?.zoom(1 / 1.3)}>
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <path d="M2.5 7h9M7 2.5v9" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
