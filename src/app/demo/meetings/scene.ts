import { bindOrbit, createCamera, HOME_DISTANCE, NEAR, type Vec3 } from './camera';
import type { Hub } from './clusters';

// The relationship space, drawn on one 2D canvas. Everything eases toward a goal and the loop
// sleeps as soon as nothing moves, so a still network costs no CPU at all.
export type Dot = {
  id: string;
  name: string;
  city: string;
  degree: number;
  x: number;
  y: number;
  z: number;
  ink: string;
};
export type View = {
  /** Index of the open profile. */
  focus: number | null;
  /** Indices passing search and city filters; null when nothing is filtered. */
  shown: Set<number> | null;
  city: string;
  /** Whether city names are drawn. */
  hubs: boolean;
};
type Events = {
  pick(index: number | null): void;
  city(name: string): void;
  home(): void;
  away(moved: boolean): void;
};
export type Scene = ReturnType<typeof createScene>;

type RGB = [number, number, number];
type Body = Dot & {
  i: number;
  rgb: RGB;
  base: number;
  links: Body[];
  // Where it is heading in the world; x, y, z ease there when the arrangement changes.
  gx: number;
  gy: number;
  gz: number;
  // This frame's projection.
  vx: number;
  vy: number;
  d: number;
  sx: number;
  sy: number;
  r: number;
  // Eased presentation, 0…1.
  lit: number;
  tie: number;
  grow: number;
  pin: number;
  label: number;
  near: boolean;
  delay: number;
  want: boolean;
  width: number;
};
type Link = { a: Body; b: Body; cross: boolean; heat: number; glow: number; full: boolean };
type Tag = Hub & {
  text: string;
  members: Body[];
  sx: number;
  sy: number;
  d: number;
  alpha: number;
  goal: number;
};
type Box = { x: number; y: number; w: number; h: number };

const TAU = Math.PI * 2;
const INDIGO = '#3939e8';
const DARK: RGB = [22, 22, 49];
/** Stillness, in ms, before the network starts to turn on its own. */
const REST = 2400;
const clamp = (n: number, low = 0, high = 1) => Math.max(low, Math.min(high, n));
const rgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const glide = (from: number, to: number, k: number) =>
  Math.abs(to - from) < 0.004 ? to : from + (to - from) * k;
const overlap = (a: Box, b: Box, gap: number) =>
  a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + 3 && a.y + a.h + 3 > b.y;

// Depth is shown as haze: a far body is the same ink, mixed toward the white page.
const shades = new Map<number, string>();
function shade(c: RGB, mix: number) {
  const level = Math.round(clamp(mix) * 40);
  const key = ((c[0] << 16) | (c[1] << 8) | c[2]) * 64 + level;
  let css = shades.get(key);
  if (!css) {
    const t = level / 40;
    css = `rgb(${c.map((v) => Math.round(v + (255 - v) * t)).join(',')})`;
    shades.set(key, css);
  }
  return css;
}

export function createScene(canvas: HTMLCanvasElement, on: Events) {
  const ctx = canvas.getContext('2d')!;
  const cam = createCamera();
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let calm = motion.matches;
  let bodies: Body[] = [];
  let order: Body[] = [];
  let links: Link[] = [];
  let tags: Tag[] = [];
  let hubs: Hub[] = [];
  let view: View = { focus: null, shown: null, city: '', hubs: true };

  let w = 1;
  let h = 1;
  let unit = 1;
  /** Pixels per world unit, times depth: a body at depth d is drawn at scale S / d. */
  let S = 1;
  let family = 'sans-serif';

  let raf = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = 0;
  let slow = false;
  let dead = false;
  let touched = performance.now() - REST + 900;
  let spin = 0;
  let arranged = 0;
  let fresh = true;
  let wasAway = false;

  let ptr: { x: number; y: number } | null = null;
  let ptrAt = 0;
  let dragging = false;
  let over: Body | null = null;
  let overTag: Tag | null = null;
  let since = 0;
  /** Pointer hover, once it has rested long enough to mean it. */
  let hov: Body | null = null;
  /** Hover coming from the list beside the canvas. */
  let ext: Body | null = null;
  /** The body whose ties are lit: the open profile, else whatever is hovered. */
  let tgt: Body | null = null;
  let reveal = 1;
  let pace = 0.8;
  let cursor = '';

  // ─── data ────────────────────────────────────────────────────────────────

  function graph(dots: Dot[], edges: [number, number][], cities: Hub[], labels: Hub[]) {
    const before = bodies;
    const first = !before.length;
    let shifted = first || dots.length !== before.length;
    bodies = dots.map((dot, i) => {
      const old = before[i];
      const base = Math.min(9.5, 3.25 + 1.3 * Math.sqrt(dot.degree));
      if (old && old.id === dot.id) {
        if (old.name !== dot.name) old.width = -1;
        if (Math.abs(old.gx - dot.x) + Math.abs(old.gy - dot.y) + Math.abs(old.gz - dot.z) > 0.5)
          shifted = true;
        return Object.assign(old, dot, {
          x: old.x,
          y: old.y,
          z: old.z,
          gx: dot.x,
          gy: dot.y,
          gz: dot.z,
          rgb: rgb(dot.ink),
          base,
          links: [],
        });
      }
      // The first arrangement opens outward from a slightly gathered state.
      const from = first && !calm ? 0.74 : 1;
      return {
        ...dot,
        x: dot.x * from,
        y: dot.y * from,
        z: dot.z * from,
        i,
        rgb: rgb(dot.ink),
        base,
        links: [],
        gx: dot.x,
        gy: dot.y,
        gz: dot.z,
        vx: 0,
        vy: 0,
        d: HOME_DISTANCE,
        sx: 0,
        sy: 0,
        r: 0,
        lit: 0,
        tie: 0,
        grow: 0,
        pin: 0,
        label: 0,
        near: false,
        delay: 0,
        want: false,
        width: -1,
      };
    });
    order = [...bodies];
    const prior = links;
    links = [];
    edges.forEach(([from, to], n) => {
      const a = bodies[from];
      const b = bodies[to];
      if (!a || !b) return;
      a.links.push(b);
      b.links.push(a);
      const old = prior[n];
      const kept = old && old.a === a && old.b === b;
      links.push({
        a,
        b,
        cross: a.city !== b.city,
        heat: kept ? old.heat : 0,
        glow: kept ? old.glow : 0,
        full: kept ? old.full : false,
      });
    });
    hubs = cities;
    tags = labels.map((hub) => {
      const old = tags.find((t) => t.name === hub.name);
      const c = rgb(hub.ink);
      // City names are text, so their ink is deepened until it reads on white.
      const text = `rgb(${c.map((v) => Math.round(v * 0.7 + 5)).join(',')})`;
      return {
        ...hub,
        text,
        members: bodies.filter((b) => b.city === hub.name),
        sx: 0,
        sy: 0,
        d: HOME_DISTANCE,
        alpha: old?.alpha ?? 0,
        goal: 0,
      };
    });
    const alive = (b: Body | null) => (b && bodies[b.i] === b ? b : null);
    over = alive(over);
    hov = alive(hov);
    ext = alive(ext);
    if (tgt && !alive(tgt)) retie(null, false);
    else if (tgt) retie(tgt, false, true);
    // Re-aim only when the arrangement itself changed, never over the viewer's own framing.
    if (shifted) frame();
    fresh = true;
    wake();
  }

  function look(next: View) {
    const moved = next.focus !== view.focus || next.city !== view.city;
    const a = next.shown;
    const b = view.shown;
    const same = a === b || (!!a && !!b && a.size === b.size && [...a].every((i) => b.has(i)));
    const changed = moved || !same || next.hubs !== view.hubs;
    view = next;
    if (!changed) return;
    if (moved) frame();
    touched = performance.now();
    fresh = true;
    wake();
  }

  /** Aim the camera at the open profile, the chosen city, or the whole network. */
  function frame() {
    const body = view.focus === null ? undefined : bodies[view.focus];
    let point: Vec3 = [0, 0, 0];
    let from = HOME_DISTANCE;
    if (body) {
      // Step back just far enough to hold the nearer half of this person's ties; the longer
      // ones run off towards the cities they reach.
      const spans = body.links
        .map((o) => Math.hypot(o.gx - body.gx, o.gy - body.gy, o.gz - body.gz))
        .sort((p, q) => p - q);
      const span = spans[Math.floor(spans.length / 2)] ?? 60;
      point = [body.gx, body.gy, body.gz];
      from = clamp(span * 2 + 340, 460, 860);
    } else {
      const hub = view.city ? hubs.find((c) => c.name === view.city) : undefined;
      if (hub) {
        point = [hub.x, hub.y, hub.z];
        from = clamp(hub.r * 5.2 + 180, 400, 920);
      }
    }
    cam.focus(point, from);
  }

  // ─── frame loop ──────────────────────────────────────────────────────────

  function wake() {
    if (dead) return;
    clearTimeout(timer);
    timer = undefined;
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function tick(now: number) {
    raf = 0;
    // When only the idle turn is running, thirty frames a second is plenty.
    if (slow && now - last < 30) {
      raf = requestAnimationFrame(tick);
      return;
    }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    const busy = update(dt, now);
    draw();
    const away = cam.away();
    if (away !== wasAway) on.away((wasAway = away));
    slow = !busy && spin > 0;
    if (busy || spin > 0) raf = requestAnimationFrame(tick);
    else {
      last = 0;
      // Asleep. Come back when the network is due to start turning by itself.
      if (!calm && !dragging && !over && !ext)
        timer = setTimeout(wake, Math.max(80, REST - (now - touched) + 20));
    }
  }

  function update(dt: number, now: number) {
    const ease = (rate: number) => (calm ? 1 : 1 - Math.exp(-dt * rate));
    const still = !calm && !dragging && !over && !ext && now - touched > REST;
    spin += ((still ? 1 : 0) - spin) * ease(still ? 0.8 : 7);
    if (!still && spin < 0.004) spin = 0;
    if (spin) cam.drift(dt * 0.05 * spin * (view.focus === null ? 1 : 0.55));
    let busy = cam.step(dt, calm);

    const kp = ease(4.2);
    for (const b of bodies) {
      const dx = b.gx - b.x;
      const dy = b.gy - b.y;
      const dz = b.gz - b.z;
      if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 0.3) {
        b.x += dx * kp;
        b.y += dy * kp;
        b.z += dz * kp;
        busy = true;
      } else {
        b.x = b.gx;
        b.y = b.gy;
        b.z = b.gz;
      }
    }
    project();

    // Pointer: hit-test against this frame's projection, then let the hover settle briefly so
    // crossing a dense region does not flash every body on the way.
    // A pointer left resting on empty space must not catch bodies as the network turns under it.
    const was = over;
    const live = ptr && !dragging && (now - ptrAt < REST || (over !== null && spin === 0));
    over = ptr && live ? hit(ptr.x, ptr.y, false) : null;
    overTag = ptr && live && !over ? tagAt(ptr.x, ptr.y) : null;
    if (over !== was) since = now;
    if (hov !== over) {
      if (calm || now - since >= (over ? 45 : 110)) {
        hov = over;
        fresh = true;
      } else busy = true;
    }
    const next = dragging ? 'grabbing' : over || overTag ? 'pointer' : 'grab';
    if (next !== cursor) canvas.style.cursor = cursor = next;

    const focus = view.focus === null ? null : (bodies[view.focus] ?? null);
    const aim = focus ?? ext ?? hov;
    if (aim !== tgt) retie(aim, focus !== null);
    if (reveal < 1) {
      reveal = calm ? 1 : Math.min(1, reveal + dt / pace);
      busy = true;
    }
    if (fresh || now - arranged > 140) {
      arrange();
      arranged = now;
      fresh = false;
    }

    const k = ease(9);
    const kl = ease(11);
    for (const b of bodies) {
      const ok = !view.shown || view.shown.has(b.i);
      const tied = b === tgt || b.near;
      const lit = tgt ? (tied ? 1 : ok ? 0.2 : 0.07) : ok ? 1 : 0.1;
      const tie = tgt && (b === tgt || (b.near && reveal >= b.delay)) ? 1 : 0;
      const grow = b === hov || b === ext ? 1 : 0;
      const pin = b === tgt ? 1 : 0;
      const label = b.want ? 1 : 0;
      b.lit = glide(b.lit, lit, k);
      b.tie = glide(b.tie, tie, k);
      b.grow = glide(b.grow, grow, kl);
      b.pin = glide(b.pin, pin, k);
      b.label = glide(b.label, label, kl);
      if (b.lit !== lit || b.tie !== tie || b.grow !== grow || b.pin !== pin || b.label !== label)
        busy = true;
    }
    for (const l of links) {
      const heat = tgt && (l.a === tgt || l.b === tgt) ? 1 : 0;
      const both = !view.shown || (view.shown.has(l.a.i) && view.shown.has(l.b.i));
      const glow = tgt ? 0.16 : both ? 1 : 0.17;
      l.heat = glide(l.heat, heat, k);
      l.glow = glide(l.glow, glow, k);
      if (l.heat !== heat || l.glow !== glow) busy = true;
    }
    for (const t of tags) {
      t.alpha = glide(t.alpha, t.goal, k);
      if (t.alpha !== t.goal) busy = true;
    }
    return busy;
  }

  /** Light a new body's ties. Each tie is timed by its length, so they arrive nearest first. */
  function retie(next: Body | null, focused: boolean, keep = false) {
    for (const b of bodies) {
      b.near = false;
      b.delay = 0;
    }
    if (next) {
      let far = 1;
      const span = (o: Body) => Math.hypot(o.gx - next.gx, o.gy - next.gy, o.gz - next.gz);
      for (const o of next.links) far = Math.max(far, span(o));
      for (const o of next.links) {
        o.near = true;
        o.delay = (0.5 * span(o)) / far;
      }
    }
    tgt = next;
    fresh = true;
    if (keep) return;
    // A tie that is already lit stays whole; only new ones draw themselves in.
    for (const l of links) l.full = l.heat > 0.6;
    pace = focused ? 0.8 : 0.38;
    reveal = next && !calm ? 0 : 1;
  }

  // ─── projection and picking ──────────────────────────────────────────────

  function project() {
    const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = cam.m;
    const [tx, ty, tz] = cam.target;
    const dist = cam.distance;
    for (const b of bodies) {
      const x = b.x - tx;
      const y = b.y - ty;
      const z = b.z - tz;
      b.vx = m0 * x + m1 * y + m2 * z;
      b.vy = m3 * x + m4 * y + m5 * z;
      b.d = dist - (m6 * x + m7 * y + m8 * z);
      const depth = Math.max(b.d, NEAR);
      b.sx = w / 2 + (b.vx * S) / depth;
      b.sy = h / 2 + (b.vy * S) / depth;
      // Sizes grow more slowly than distances shrink, so zooming in opens space between people.
      const size = Math.pow(clamp(HOME_DISTANCE / depth, 0.25, 4), 0.7) * unit;
      const r = b.base * size * (1 + 0.16 * b.tie + 0.22 * b.grow);
      b.r = r + (Math.max(r, 10 * size) - r) * b.pin;
    }
    for (const t of tags) {
      const x = t.x - tx;
      const y = t.y - ty;
      const z = t.z - tz;
      t.d = dist - (m6 * x + m7 * y + m8 * z);
      const depth = Math.max(t.d, NEAR);
      t.sx = w / 2 + ((m0 * x + m1 * y + m2 * z) * S) / depth;
      // A city's name rides just above its highest visible member, whatever the angle.
      let top = h / 2 + ((m3 * x + m4 * y + m5 * z) * S) / depth;
      for (const b of t.members) if (b.d > NEAR) top = Math.min(top, b.sy - b.r);
      t.sy = top - 9;
    }
  }

  const fog = (depth: number) => clamp((depth - cam.distance + 60) / 680) * 0.6;

  /**
   * The body under a point. A disc that contains the point beats one that is merely close, the
   * nearer disc beats the one behind it, and the body already hovered holds on at the margins.
   */
  function hit(x: number, y: number, touch: boolean) {
    const slop = touch ? 16 : 7;
    let best: Body | null = null;
    let least = Infinity;
    for (const b of bodies) {
      if (b.d < NEAR + 20) continue;
      const dx = b.sx - x;
      const dy = b.sy - y;
      const radius = Math.max(b.r, 7);
      if (Math.abs(dx) > radius + slop || Math.abs(dy) > radius + slop) continue;
      const gap = Math.hypot(dx, dy) - radius;
      if (gap > slop) continue;
      let score = gap <= 0 ? b.d / 100 - 100 : gap;
      if (b.lit < 0.5) score += 50;
      if (b === over) score -= 4;
      if (score < least) {
        least = score;
        best = b;
      }
    }
    return best;
  }

  function measure(text: string, font: string) {
    ctx.font = font;
    return ctx.measureText(text).width;
  }
  const fontName = () => `500 13px ${family}`;
  const fontMain = () => `600 15px ${family}`;
  const fontCity = () => `600 17px ${family}`;
  const tagBox = (t: Tag): Box => {
    const width = measure(t.name, fontCity());
    return { x: t.sx - width / 2 - 6, y: t.sy - 20, w: width + 12, h: 26 };
  };
  function tagAt(x: number, y: number) {
    for (const t of tags) {
      if (t.goal < 0.2) continue;
      const box = tagBox(t);
      if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) return t;
    }
    return null;
  }

  // ─── labels ──────────────────────────────────────────────────────────────

  /**
   * Decide which names are shown. Runs a few times a second rather than every frame, and a name
   * that is already showing gets first claim on its space, so labels do not flicker as the
   * network turns.
   */
  function arrange() {
    const boxes: Box[] = [];
    const chosen = new Set<Body>();
    const place = (b: Body, force: boolean) => {
      if (chosen.has(b) || b.d < NEAR + 40) return false;
      const main = b === tgt;
      if (b.width < 0) b.width = measure(b.name, fontName());
      const width = main ? measure(b.name + ' · ' + b.city, fontMain()) : b.width;
      const box = { x: b.sx - width / 2 - 5, y: b.sy - b.r - 25, w: width + 10, h: 20 };
      if (!force) {
        if (box.x < 4 || box.x + box.w > w - 4 || box.y < 4 || box.y + box.h > h - 4) return false;
        if (boxes.some((o) => overlap(box, o, 6))) return false;
      }
      boxes.push(box);
      chosen.add(b);
      return true;
    };
    const ranked = (list: Body[]) =>
      list.sort((p, q) => Number(q.want) - Number(p.want) || q.degree - p.degree);

    if (tgt) {
      place(tgt, true);
      // Nothing else may sit on the open profile itself.
      boxes.push({ x: tgt.sx - tgt.r, y: tgt.sy - tgt.r, w: tgt.r * 2, h: tgt.r * 2 });
    }
    if (hov) place(hov, true);
    if (ext) place(ext, true);

    const open = view.hubs && view.focus === null;
    for (const t of [...tags].sort((p, q) => p.d - q.d)) {
      t.goal = 0;
      if (!open || t.d < NEAR + 60) continue;
      const box = tagBox(t);
      if (boxes.some((o) => overlap(box, o, 4))) continue;
      boxes.push(box);
      t.goal = tgt ? 0.22 : view.city && view.city !== t.name ? 0.3 : 1;
    }

    let room = 0;
    let pool: Body[] = [];
    if (view.focus !== null && tgt) {
      room = 8;
      pool = [...tgt.links];
    } else if (!tgt && view.shown && view.shown.size <= 8) {
      room = 8;
      pool = bodies.filter((b) => view.shown!.has(b.i));
    } else if (!tgt) {
      // Names surface as bodies come close, the way detail does when you walk toward something.
      room = 10;
      const gate = view.hubs ? 1.7 : 1.28;
      pool = bodies.filter(
        (b) =>
          b.lit > 0.5 &&
          (!view.shown || view.shown.has(b.i)) &&
          HOME_DISTANCE / Math.max(b.d, NEAR) > gate * (b.want ? 0.86 : 1),
      );
    }
    for (const b of ranked(pool)) {
      if (!room) break;
      if (place(b, false)) room--;
    }
    for (const b of bodies) b.want = chosen.has(b);
  }

  // ─── drawing ─────────────────────────────────────────────────────────────

  let x1 = 0;
  let y1 = 0;
  let x2 = 0;
  let y2 = 0;
  /** Screen segment between two bodies, clipped at the near plane. False when nothing shows. */
  function segment(a: Body, b: Body) {
    if (a.d < NEAR && b.d < NEAR) return false;
    x1 = a.sx;
    y1 = a.sy;
    x2 = b.sx;
    y2 = b.sy;
    if (a.d < NEAR || b.d < NEAR) {
      const behind = a.d < NEAR ? a : b;
      const ahead = behind === a ? b : a;
      const t = (NEAR - behind.d) / (ahead.d - behind.d);
      const x = w / 2 + ((behind.vx + (ahead.vx - behind.vx) * t) * S) / NEAR;
      const y = h / 2 + ((behind.vy + (ahead.vy - behind.vy) * t) * S) / NEAR;
      if (behind === a) {
        x1 = x;
        y1 = y;
      } else {
        x2 = x;
        y2 = y;
      }
    }
    return !((x1 < 0 && x2 < 0) || (x1 > w && x2 > w) || (y1 < 0 && y2 < 0) || (y1 > h && y2 > h));
  }

  function disc(b: Body) {
    if (b.d < NEAR + 4) return;
    const r = b.r;
    if (b.sx < -r - 14 || b.sx > w + r + 14 || b.sy < -r - 14 || b.sy > h + r + 14) return;
    const close = clamp((b.d - NEAR) / 150);
    const haze = fog(b.d);
    const bright = b.lit > 0.5;
    // A soft ring marks a hub, and swells on the open profile and the people tied to it.
    const halo = Math.max(b.tie * (0.13 + 0.04 * b.pin), b.degree >= 7 ? 0.07 : 0);
    if (bright && halo > 0.01) {
      ctx.globalAlpha = halo * close * (1 - haze);
      ctx.fillStyle = b.ink;
      ctx.beginPath();
      ctx.arc(b.sx, b.sy, r + (4 + 6 * b.pin) * unit, 0, TAU);
      ctx.fill();
    }
    const mix = 1 - (1 - haze) * b.lit;
    ctx.globalAlpha = close;
    if (b.pin > 0.01) {
      const tint = b.rgb.map((v, i) => {
        const pale = v + (255 - v) * mix;
        return Math.round(pale + (DARK[i as 0 | 1 | 2] - pale) * b.pin);
      });
      ctx.fillStyle = `rgb(${tint.join(',')})`;
    } else ctx.fillStyle = shade(b.rgb, mix);
    ctx.beginPath();
    ctx.arc(b.sx, b.sy, r, 0, TAU);
    ctx.fill();
    if (bright) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.25 * unit;
      ctx.stroke();
    }
  }

  function caption(b: Body) {
    if (b.label < 0.02 || b.d < NEAR + 40) return;
    const main = b === tgt;
    const text = main ? b.name + ' · ' + b.city : b.name;
    ctx.font = main ? fontMain() : fontName();
    ctx.globalAlpha = b.label * (main ? 1 : 1 - 0.5 * fog(b.d));
    const y = b.sy - b.r - 9;
    ctx.strokeText(text, b.sx, y);
    ctx.fillStyle = main ? '#11111c' : '#2a2b40';
    ctx.fillText(text, b.sx, y);
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // The quiet web of every relationship, thinner and paler with distance.
    for (const l of links) {
      const fade = l.glow * (1 - l.heat);
      if (fade < 0.02) continue;
      const depth = (l.a.d + l.b.d) / 2;
      const close = clamp((Math.min(l.a.d, l.b.d) - NEAR) / 160 + 0.25);
      const alpha = (l.cross ? 0.15 : 0.3) * fade * (1 - 1.15 * fog(depth)) * close;
      if (alpha < 0.012 || !segment(l.a, l.b)) continue;
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = l.cross ? '#8587ac' : l.a.ink;
      ctx.lineWidth = clamp(Math.pow(HOME_DISTANCE / Math.max(depth, NEAR), 0.7), 0.6, 2.2) * unit;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    order.sort((p, q) => q.d - p.d);
    for (const b of order) if (b.lit <= 0.5) disc(b);

    // The lit ties. Each grows outward from the body it belongs to and picks up the ink of the
    // city it reaches.
    for (const l of links) {
      if (l.heat < 0.01 || !segment(l.a, l.b)) continue;
      const from = l.b === tgt ? l.b : l.a;
      const to = from === l.a ? l.b : l.a;
      const owned = l.a === tgt || l.b === tgt;
      const t = owned && !l.full ? clamp((reveal - to.delay) / 0.5) : 1;
      if (t <= 0) continue;
      const grown = 1 - Math.pow(1 - t, 3);
      let fx = x1;
      let fy = y1;
      let ex = x2;
      let ey = y2;
      if (from === l.b) [fx, fy, ex, ey] = [x2, y2, x1, y1];
      const depth = Math.max(Math.min(l.a.d, l.b.d), NEAR);
      ctx.globalAlpha = 0.86 * l.heat * clamp((depth - NEAR) / 160 + 0.3) * (1 - 0.5 * fog(to.d));
      if (owned && l.cross) {
        const ink = ctx.createLinearGradient(fx, fy, ex, ey);
        ink.addColorStop(0, INDIGO);
        ink.addColorStop(1, to.ink);
        ctx.strokeStyle = ink;
      } else ctx.strokeStyle = INDIGO;
      ctx.lineWidth = clamp(1.6 * Math.pow(HOME_DISTANCE / depth, 0.6), 1.1, 3.2) * unit;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + (ex - fx) * grown, fy + (ey - fy) * grown);
      ctx.stroke();
    }

    for (const b of order) if (b.lit > 0.5) disc(b);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.strokeStyle = '#fff';
    ctx.font = fontCity();
    ctx.lineWidth = 5;
    for (const t of tags) {
      if (t.alpha < 0.02 || t.d < NEAR + 60) continue;
      ctx.globalAlpha = t.alpha * (1 - 0.7 * fog(t.d));
      ctx.strokeText(t.name, t.sx, t.sy);
      ctx.fillStyle = t.text;
      ctx.fillText(t.name, t.sx, t.sy);
    }
    ctx.lineWidth = 4;
    for (const b of order) if (b !== tgt) caption(b);
    if (tgt) caption(tgt);
    ctx.globalAlpha = 1;
  }

  // ─── canvas and input ────────────────────────────────────────────────────

  function resize() {
    const box = canvas.getBoundingClientRect();
    w = Math.max(1, box.width);
    h = Math.max(1, box.height);
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    // Resizing clears the context, so its state is set again here.
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if ('letterSpacing' in ctx) (ctx as { letterSpacing: string }).letterSpacing = '-0.3px';
    family = getComputedStyle(canvas).fontFamily || 'sans-serif';
    const fit = Math.min((0.46 * w) / 600, (0.4 * h) / 340);
    unit = clamp(fit / 0.9, 0.62, 1.5);
    S = fit * HOME_DISTANCE;
    for (const b of bodies) b.width = -1;
    fresh = true;
    wake();
  }

  const unbind = bindOrbit(canvas, cam, {
    wake() {
      touched = performance.now();
      wake();
    },
    scale: () => S / cam.distance,
    calm: () => calm,
    point(x, y) {
      ptr = { x, y };
      touched = ptrAt = performance.now();
      wake();
    },
    leave() {
      ptr = null;
      wake();
    },
    drag(active) {
      dragging = active;
    },
    tap(x, y, touch) {
      const body = hit(x, y, touch);
      const tag = body ? null : tagAt(x, y);
      if (tag) on.city(tag.name);
      else on.pick(body ? body.i : null);
    },
    home(x, y) {
      // A double click on a person is two clicks on that person, not a request to start over.
      if (x >= 0 && hit(x, y, false)) return;
      cam.home();
      on.home();
    },
    escape: () => on.pick(null),
  });
  const watch = new ResizeObserver(resize);
  watch.observe(canvas);
  const settle = () => {
    calm = motion.matches;
    wake();
  };
  motion.addEventListener('change', settle);
  // Names are measured in the page font, which may land after the first frame.
  void document.fonts?.ready.then(() => {
    if (!dead) resize();
  });
  resize();

  return {
    graph,
    look,
    /** Highlight a body from outside the canvas, such as a row in the list. */
    hover(index: number | null) {
      const next = index === null ? null : (bodies[index] ?? null);
      if (next === ext) return;
      ext = next;
      fresh = true;
      wake();
    },
    zoom(factor: number) {
      cam.zoom(factor);
      touched = performance.now();
      wake();
    },
    home() {
      cam.home();
      touched = performance.now();
      wake();
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      unbind();
      watch.disconnect();
      motion.removeEventListener('change', settle);
    },
  };
}
