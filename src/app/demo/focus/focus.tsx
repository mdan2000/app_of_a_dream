'use client';
import { useEffect, useRef, useState } from 'react';
import { liveStory, type Story } from './story';
import s from './focus.module.css';

function useFeed() {
  const [feed, setFeed] = useState<{
    status: 'Connecting' | 'Connected' | 'Offline';
    story: Story | null;
  }>({ status: 'Connecting', story: null });
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const response = await fetch('/api/demo/tick', {
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(4000)]),
        });
        if (!response.ok) throw Error();
        const story = liveStory(await response.json());
        if (!controller.signal.aborted)
          setFeed((prev) =>
            prev.status === 'Connected' && JSON.stringify(prev.story) === JSON.stringify(story)
              ? prev
              : { status: 'Connected', story },
          );
      } catch {
        if (!controller.signal.aborted)
          setFeed((prev) => (prev.status === 'Offline' ? prev : { ...prev, status: 'Offline' }));
      }
      if (!controller.signal.aborted) timer = setTimeout(read, 1500);
    }
    void read();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);
  return feed;
}

const clock = new Intl.DateTimeFormat('en-GB', { timeStyle: 'medium' });

function Exchange({ turns }: { turns: Story['steps'][number]['turns'] }) {
  const [all, expand] = useState(false);
  const extra = turns.filter((t) => t.secondary).length;
  return (
    <>
      <ol>
        {turns.map((t, i) =>
          !all && t.secondary ? null : (
            <li data-out={t.actor === 'DEGE'} key={i}>
              <div>
                <b>{t.actor}</b>
                <time dateTime={t.at}>{clock.format(new Date(t.at))}</time>
              </div>
              <p>{t.text}</p>
            </li>
          ),
        )}
      </ol>
      {extra > 0 && (
        <button className={s.follow} aria-expanded={all} onClick={() => expand(!all)}>
          {all
            ? 'Show key replies'
            : 'Show ' + extra + ' more ' + (extra === 1 ? 'reply' : 'replies')}
        </button>
      )}
    </>
  );
}

export function Focus({ fonts, replay }: { fonts: string; replay: Story }) {
  const feed = useFeed();
  const [inspection, pin] = useState<{ story: Story; index: number } | null>(null);
  const story = inspection?.story ?? feed.story ?? replay;
  const steps = story.steps;
  const live = story.source === 'Live';
  const index = inspection?.index ?? (live ? steps.length - 1 : 0);
  const step = steps[index]!;
  const rail = useRef<HTMLElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const connecting = feed.status === 'Connecting';
  function select(next: number) {
    if (next >= 0 && next < steps.length) {
      pin({ index: next, story });
      page.current?.scrollTo(0, 0);
    }
  }
  function follow() {
    pin(null);
    page.current?.scrollTo(0, 0);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || connecting) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        select(index + (e.key === 'ArrowRight' ? 1 : -1));
      }
      if (e.key === 'Escape') follow();
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  useEffect(() => {
    const item = rail.current?.querySelector<HTMLElement>('[aria-current]');
    const nav = rail.current;
    if (!item || !nav) return;
    function center() {
      if (item && nav) nav.scrollLeft = item.offsetLeft - (nav.clientWidth - item.offsetWidth) / 2;
    }
    const observer = new ResizeObserver(center);
    observer.observe(nav);
    observer.observe(item);
    center();
    return () => observer.disconnect();
  }, [index, connecting]);
  const badge = live
    ? inspection
      ? 'Paused'
      : feed.status === 'Offline'
        ? 'Offline · Last snapshot'
        : 'Live'
    : story.source + ' replay';
  return (
    <div ref={page} className={fonts + ' ' + s.page} lang="en">
      <div className={s.wrap}>
        <header className={s.head}>
          <strong>
            <svg
              aria-hidden="true"
              viewBox="0 0 52 44"
              fill="none"
              stroke="currentColor"
              strokeWidth="4"
            >
              <ellipse cx="26" cy="22" rx="24" ry="11" transform="rotate(-38 26 22)" />
              <ellipse cx="26" cy="22" rx="24" ry="11" transform="rotate(38 26 22)" />
              <circle cx="26" cy="22" r="3" fill="currentColor" />
            </svg>
            DEGE
          </strong>
          <span role="status" data-live={badge === 'Live'}>
            {connecting ? 'Connecting' : badge}
          </span>
          {inspection && (
            <button className={s.follow} onClick={follow}>
              {feed.story
                ? feed.status === 'Offline'
                  ? 'Last snapshot'
                  : 'Return to live'
                : 'Follow live'}
            </button>
          )}
          {!connecting && (
            <div className={s.controls}>
              <button
                onClick={() => select(index - 1)}
                disabled={!index}
                aria-label="Previous step"
              >
                ←
              </button>
              <button
                onClick={() => select(index + 1)}
                disabled={index === steps.length - 1}
                aria-label="Next step"
              >
                →
              </button>
            </div>
          )}
        </header>
        {connecting ? (
          <h1>Looking for a meeting…</h1>
        ) : (
          <>
            <nav className={s.rail} ref={rail} aria-label="Meeting steps">
              {steps.map((item, i) => (
                <button
                  key={i}
                  aria-current={index === i ? 'step' : undefined}
                  onClick={() => select(i)}
                >
                  <span>{String(i + 1).padStart(2, '0')}</span>
                  {item.label}
                </button>
              ))}
            </nav>
            <div className={s.spread} key={index}>
              <section className={s.lead} aria-live="polite">
                <h2>{step.caption}</h2>
                <h1>{step.title}</h1>
                <p>{step.reason}</p>
                <dl>
                  {step.rows.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
              <section className={s.thread}>
                <h2>
                  {step.channel ?? 'Agent exchange · Summary'}
                  <span>Local time</span>
                </h2>
                {!step.turns.length && <p>No exchange recorded yet.</p>}
                <Exchange turns={step.turns} />
              </section>
            </div>
            <footer>
              <span>
                {!live &&
                  !inspection &&
                  (feed.status === 'Offline' ? 'Feed offline · ' : 'No active meeting · ')}
                {story.source === 'Sample'
                  ? 'Illustrative replay · Simulated times and decisions'
                  : 'Simulated guests and booking'}
                {inspection && feed.status === 'Offline' ? ' · Feed offline' : ''}
              </span>
              <span>← → Steps {inspection && ' · Esc Resume'}</span>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
