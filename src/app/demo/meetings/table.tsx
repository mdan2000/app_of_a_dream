'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import art from './stage.module.css';
import { Avatar, leftAt, settled, withdrew, type Guest } from './portrait';
import { pairs, type Intro } from './introductions';
import type { Meeting } from './proposals';

type Spot = { x: number; y: number; r: number; row: 'top' | 'bottom' | 'away' };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const px = (value: number) => Math.round(value * 10) / 10;

// Guests who are coming sit around the table, in roster order going clockwise.
// Guests who withdrew step out to a column on the right.
function seating(roster: Guest[], w: number, h: number, tagged: boolean) {
  const seated = roster.filter((g) => !withdrew(g));
  const away = roster.filter(withdrew);
  const narrow = w < 520;
  const aside = away.length ? (narrow ? 92 : clamp(w * 0.25, 168, 230)) : 0;
  const zone = w - aside;
  const label = tagged ? 46 : 28;
  const top = Math.ceil(seated.length / 2);
  const face = clamp(Math.min((h - 2 * label) * 0.27, zone / (Math.max(top, 2) * 2.6)), 40, 96);
  const yTop = 4 + label + face / 2;
  const yBottom = h - yTop;
  const span = Math.min(zone - 40, Math.max(top, 1) * clamp(zone * 0.36, 120, 300));
  const cx = zone / 2;
  const spots = new Map<string, Spot>();
  seated.forEach((g, i) => {
    const upper = i < top;
    const count = upper ? top : seated.length - top;
    const slot = upper ? i : seated.length - 1 - i;
    spots.set(g.name, {
      x: cx - span / 2 + (span * (slot + 0.5)) / count,
      y: upper ? yTop : yBottom,
      r: face / 2,
      row: upper ? 'top' : 'bottom',
    });
  });
  const small = clamp(face * 0.76, 34, 62);
  const pitch = Math.min((h - 48) / Math.max(away.length, 1), small + 46);
  const start = 40 + (h - 48 - pitch * away.length) / 2;
  away.forEach((g, i) =>
    spots.set(g.name, {
      x: zone + (narrow ? aside / 2 : 24 + small / 2),
      y: start + pitch * (i + 0.5) - (narrow ? 10 : 0),
      r: small / 2,
      row: 'away',
    }),
  );
  return {
    spots,
    aside,
    center: { x: cx, y: h / 2 },
    table: {
      left: cx - span / 2,
      top: yTop + face * 0.3,
      width: span,
      height: Math.max(yBottom - yTop - face * 0.6, 24),
    },
  };
}

// A gentle curve between two faces, bowing over the table, stopped short of
// each portrait so the arrowheads stay clear of the photos.
function arc(a: Spot, b: Spot, toward: { x: number; y: number } | null) {
  const mx = (a.x + b.x) / 2,
    my = (a.y + b.y) / 2;
  let qx = mx,
    qy = my;
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (toward && length > 1) {
    // Bow at right angles to the chord, on the side that faces the table.
    const nx = -(b.y - a.y) / length,
      ny = (b.x - a.x) / length;
    const side = nx * (toward.x - mx) + ny * (toward.y - my);
    const bow = Math.sign(side) * Math.min(length * 0.2, Math.abs(side) * 0.9);
    qx += nx * bow;
    qy += ny * bow;
  }
  const end = (p: Spot) => {
    const dx = qx - p.x,
      dy = qy - p.y,
      distance = Math.hypot(dx, dy) || 1;
    const reach = (p.r + 9) / distance;
    return { x: p.x + dx * reach, y: p.y + dy * reach, ux: -dx / distance, uy: -dy / distance };
  };
  const from = end(a),
    to = end(b);
  const q = px(qx) + ' ' + px(qy);
  return {
    from,
    to,
    forward: `M${px(from.x)} ${px(from.y)} Q${q} ${px(to.x)} ${px(to.y)}`,
    backward: `M${px(to.x)} ${px(to.y)} Q${q} ${px(from.x)} ${px(from.y)}`,
  };
}

function head(tip: { x: number; y: number; ux: number; uy: number }, size = 8) {
  const bx = tip.x - tip.ux * size,
    by = tip.y - tip.uy * size;
  const nx = -tip.uy * size * 0.48,
    ny = tip.ux * size * 0.48;
  return `${px(tip.x)},${px(tip.y)} ${px(bx + nx)},${px(by + ny)} ${px(bx - nx)},${px(by - ny)}`;
}

function standing(meeting: Meeting, g: Guest) {
  const left = leftAt(meeting, g.name);
  switch (g.status) {
    case 'Confirmed':
      return 'At the final table';
    case 'Accepted':
      return 'Accepted invitation ' + meeting.decisions?.length;
    case 'Pending':
      return 'Invited, no answer yet';
    case 'Matching':
      return 'Waiting for a group';
    case 'Matched':
      return meeting.source === 'Instinct'
        ? 'Matched · not yet invited'
        : 'Matched for this proposal';
    case 'Declined':
    case 'Out':
      return left ? 'Withdrew after invitation ' + left : 'Withdrew';
    default:
      return 'Answer not recorded';
  }
}

function Arrow({ both = false, lost = false }: { both?: boolean; lost?: boolean }) {
  return (
    <svg viewBox="0 0 28 8" width="28" height="8" aria-hidden="true" data-lost={lost}>
      <path d={both ? 'M7 4H21' : 'M1 4H21'} strokeDasharray={lost ? '2 4' : undefined} />
      <polygon points="27,4 20,0.8 20,7.2" />
      {both && <polygon points="1,4 8,0.8 8,7.2" />}
    </svg>
  );
}

export function Table({
  meeting,
  selected,
  select,
}: {
  meeting: Meeting;
  selected: string;
  select: (name: string) => void;
}) {
  const roster = meeting.guests;
  const live = meeting.source === 'Instinct';
  const frame = useRef<HTMLDivElement>(null);
  const [{ w, h }, resize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState('');
  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    // Fires once on observe, so the first layout needs no separate measurement.
    const watch = new ResizeObserver(() =>
      resize((prev) =>
        prev.w === node.clientWidth && prev.h === node.clientHeight
          ? prev
          : { w: node.clientWidth, h: node.clientHeight },
      ),
    );
    watch.observe(node);
    return () => watch.disconnect();
  }, []);

  const tagged = roster.some((g) => g.profileId);
  const plan = w && h ? seating(roster, w, h, tagged) : null;
  const couples = pairs(roster.map((g) => g.name));
  const find = (name: string) => roster.find((g) => g.name === name);
  const gone = (name: string) => {
    const guest = find(name);
    return !guest || withdrew(guest);
  };
  const focus = selected || (live ? '' : hover);
  const person = find(focus);
  const circle = new Set(
    couples.filter((c) => c.a === selected || c.b === selected).flatMap((c) => [c.a, c.b]),
  );
  const seated = roster.filter((g) => !withdrew(g));
  const mine = person
    ? couples
        .filter((c) => c.a === person.name || c.b === person.name)
        .flatMap((c) => [c.toA, c.toB])
        .filter((link): link is Intro => !!link)
        .sort((x, y) => Number(y.to === person.name) - Number(x.to === person.name))
    : [];

  return (
    <figure className={art.scene}>
      <div
        ref={frame}
        className={art.stage}
        data-focus={!!focus}
        data-tagged={tagged}
        data-narrow={w > 0 && w < 520}
      >
        {plan && (
          <>
            <div className={art.table} style={plan.table} aria-hidden="true" />
            {plan.aside > 0 && (
              <div className={art.aside} style={{ width: plan.aside }}>
                <span>Withdrew</span>
              </div>
            )}
            <svg
              key={roster.map((g) => g.name + (withdrew(g) ? '-' : '+')).join('')}
              viewBox={`0 0 ${w} ${h}`}
              aria-hidden="true"
            >
              {couples.map((couple, i) => {
                const a = plan.spots.get(couple.a),
                  b = plan.spots.get(couple.b);
                if (!a || !b) return null;
                const lost = a.row === 'away' || b.row === 'away';
                const line = arc(a, b, lost ? null : plan.center);
                return (
                  <g
                    key={couple.a + couple.b}
                    className={art.link}
                    data-hot={couple.a === focus || couple.b === focus}
                    data-lost={lost}
                    style={{ animationDelay: 0.35 + i * 0.09 + 's' }}
                  >
                    <path d={line.forward} pathLength={lost ? undefined : 1} />
                    {couple.toB && <polygon points={head(line.to)} />}
                    {couple.toA && <polygon points={head(line.from)} />}
                    {!lost && couple.toB && (
                      <circle r="2.6">
                        <animateMotion
                          path={line.forward}
                          dur="2.8s"
                          begin={-i * 0.45 + 's'}
                          repeatCount="indefinite"
                        />
                      </circle>
                    )}
                    {!lost && couple.toA && (
                      <circle r="2.6">
                        <animateMotion
                          path={line.backward}
                          dur="2.8s"
                          begin={-i * 0.45 - 1.4 + 's'}
                          repeatCount="indefinite"
                        />
                      </circle>
                    )}
                  </g>
                );
              })}
            </svg>
            {roster.map((g, i) => {
              const spot = plan.spots.get(g.name)!;
              const out = spot.row === 'away';
              const left = out ? leftAt(meeting, g.name) : 0;
              const tag = out
                ? left
                  ? 'After invitation ' + left
                  : ''
                : g.profileId
                  ? g.interest.split(' · ').at(-1)
                  : g.name === 'Alex'
                    ? 'Instinct'
                    : settled(g)
                      ? ''
                      : g.status === 'Pending'
                        ? 'Invited'
                        : g.status === 'Unknown'
                          ? 'Not recorded'
                          : g.status;
              return (
                <button
                  type="button"
                  key={g.name}
                  className={art.seat}
                  aria-label={g.name + ' · ' + g.status}
                  aria-pressed={live ? undefined : g.name === selected}
                  aria-haspopup={live ? 'dialog' : undefined}
                  data-row={spot.row}
                  data-state={
                    out ? 'gone' : settled(g) ? 'in' : g.status === 'Pending' ? 'asked' : 'idle'
                  }
                  data-muted={circle.size > 0 && !circle.has(g.name)}
                  style={
                    {
                      translate: px(spot.x) + 'px ' + px(spot.y) + 'px',
                      '--d': px(spot.r * 2) + 'px',
                      animationDelay: i * 0.06 + 's',
                    } as CSSProperties
                  }
                  onMouseEnter={() => setHover(g.name)}
                  onMouseLeave={() => setHover('')}
                  onFocus={() => setHover(g.name)}
                  onBlur={() => setHover('')}
                  onClick={() => select(g.name === selected ? '' : g.name)}
                >
                  <span className={art.face}>
                    <i aria-hidden="true">{g.name.slice(0, 1)}</i>
                    <Avatar guest={g} />
                    {!out && settled(g) && (
                      <svg className={art.check} viewBox="0 0 12 12" aria-hidden="true">
                        <path d="M2.6 6.4 5 8.7 9.5 3.6" />
                      </svg>
                    )}
                  </span>
                  <span className={art.name}>
                    <b>{g.name}</b>
                    {tag && <small>{tag}</small>}
                  </span>
                </button>
              );
            })}
          </>
        )}
      </div>
      <figcaption className={art.caption} aria-live="polite">
        {person ? (
          <>
            <p className={art.who}>
              <b>{person.name}</b>
              {standing(meeting, person)}
            </p>
            {mine.length ? (
              <ul className={art.intros}>
                {mine.map((link) => {
                  const lost = gone(link.from) || gone(link.to);
                  return (
                    <li key={link.from + link.to} data-lost={lost}>
                      <span className={art.duo}>
                        <Avatar guest={find(link.from)!} />
                        <Arrow lost={lost} />
                        <Avatar guest={find(link.to)!} />
                      </span>
                      <span>
                        {link.reason}
                        {lost && <em> No longer at the table.</em>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <ul className={art.intros}>
                <li>
                  <span>{person.interest}</span>
                </li>
                {person.offer && (
                  <li>
                    <span>Can share: {person.offer}</span>
                  </li>
                )}
              </ul>
            )}
          </>
        ) : (
          <>
            <p className={art.tally}>
              {roster.length < 2 && live ? (
                <span>{roster[0]?.name ?? 'Alex'} is waiting for DEGE to form the table.</span>
              ) : (
                <>
                  <span>
                    <b>{roster.length}</b> {live ? 'selected' : 'matched'}
                  </span>
                  {live && (
                    <span>
                      <b>{seated.length}</b> at the table
                    </span>
                  )}
                  {roster.length > seated.length && (
                    <span data-gone="true">
                      <b>{roster.length - seated.length}</b> withdrew
                    </span>
                  )}
                </>
              )}
            </p>
            {couples.length > 0 ? (
              <p className={art.legend}>
                <span>
                  <Arrow /> one helps the other
                </span>
                <span>
                  <Arrow both /> both ways
                </span>
                {couples.some((c) => gone(c.a) || gone(c.b)) && (
                  <span>
                    <Arrow lost /> introduction lost
                  </span>
                )}
              </p>
            ) : (
              !live && <p className={art.legend}>Proposal only. Nobody has been asked yet.</p>
            )}
            {couples.length > 0 && (
              <p className={art.hint}>
                {live
                  ? 'Select a guest to open their conversation.'
                  : 'Select a guest to see who they meet and why.'}
              </p>
            )}
          </>
        )}
      </figcaption>
    </figure>
  );
}
