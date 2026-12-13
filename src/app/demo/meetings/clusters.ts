import type { Profile } from './graph';

// Three spatial arrangements of the same people, in world units around the origin.
// Each fits roughly ±580 × ±340 × ±430 so the camera can frame every one from the same distance.
export type Point = { x: number; y: number; z: number; ink: string };
export type Hub = { name: string; x: number; y: number; z: number; r: number; ink: string };

const inks = [
  '#4141eb',
  '#009c94',
  '#ef754c',
  '#9851d9',
  '#2882d9',
  '#cb467e',
  '#6a76a1',
  '#168998',
];
const GOLDEN = 2.399963;
// R2 low-discrepancy sequence: evenly spread directions with no visible spiral arms.
const R2A = 0.7548776662;
const R2B = 0.569840291;
const frac = (n: number) => n - Math.floor(n);

/** Point `k` of `n` spread evenly over a unit sphere. */
function sphere(k: number, n: number, turn = 0): [number, number, number] {
  const y = 1 - (2 * (k + 0.5)) / n;
  const ring = Math.sqrt(1 - y * y);
  const angle = k * GOLDEN + turn;
  return [Math.cos(angle) * ring, y, Math.sin(angle) * ring];
}

export function clusterLayout(profiles: Profile[], design = 0) {
  const cities = new Map<string, Profile[]>();
  for (const p of profiles) {
    if (!cities.has(p.city)) cities.set(p.city, []);
    cities.get(p.city)!.push(p);
  }
  // Profile indices stay in dataset order so every edge retains its endpoints.
  const order = [...cities.entries()].sort((a, b) => b[1].length - a[1].length);
  const points = new Map<string, Point>();

  // Orbit: the largest city sits at the centre, the next seven ring it, the rest form a halo.
  const inner = Math.min(7, order.length - 1);
  const outer = order.length - 1 - inner;
  const middle = (inner - 1) / 2;
  // The biggest inner cities take the equator, where a wide screen has the most room.
  const slots = Array.from({ length: inner }, (_, k) => k).sort(
    (a, b) => Math.abs(a - middle) - Math.abs(b - middle),
  );
  let placed = 0;
  order.forEach(([, group], rank) => {
    const ink = inks[rank % inks.length]!;
    const members = [...group].sort((a, b) => b.degree - a.degree);
    const n = members.length;
    let cx = 0,
      cy = 0,
      cz = 0;
    if (design === 0 && rank > 0) {
      const near = rank <= inner;
      const [x, y, z] = near
        ? sphere(slots[rank - 1] ?? 0, inner, 0.6)
        : sphere(rank - 1 - inner, outer, 1.9);
      const shell = near ? 252 : 392;
      cx = x * shell * 1.34;
      cy = y * shell * 0.78;
      cz = z * shell;
    }
    if (design === 2 && rank > 0) {
      const angle = rank * GOLDEN;
      const reach = Math.min(1, 0.38 + Math.sqrt(rank) / 8);
      cx = Math.cos(angle) * reach * 520;
      cy = Math.sin(angle) * reach * 300;
      cz = -rank * 7;
    }
    const ball = 21 * Math.cbrt(n) + 6;
    members.forEach((p, j) => {
      if (design === 1) {
        // Index: one globe, cities as bands of latitude, the best connected pulled inward.
        const [x, y, z] = sphere(placed++, profiles.length);
        const radius = 335 - Math.min(120, p.degree * 5.5);
        // The first, largest city takes the top of the globe.
        points.set(p.id, { ink, x: x * radius * 1.3, y: -y * radius * 0.84, z: z * radius });
      } else if (design === 2) {
        // Atlas: a flat chart facing the viewer, with each city's hubs raised towards them.
        const angle = j * 2.4;
        points.set(p.id, {
          ink,
          x: cx + Math.cos(angle) * Math.sqrt(j) * 21,
          y: cy + Math.sin(angle) * Math.sqrt(j) * 17,
          z: cz + 80 - 150 * (j / Math.max(1, n - 1)),
        });
      } else {
        // Orbit: a ball per city, hub at the core, everyone else on shells around it.
        const y = 1 - 2 * frac(0.5 + j * R2A);
        const ring = Math.sqrt(1 - y * y);
        const angle = 2 * Math.PI * frac(0.5 + j * R2B) + rank;
        const radius = ball * Math.cbrt(j / n);
        points.set(p.id, {
          ink,
          x: cx + Math.cos(angle) * ring * radius,
          y: cy + y * radius * 0.9,
          z: cz + Math.sin(angle) * ring * radius,
        });
      }
    });
  });

  // A hub is where a city's people actually ended up: the camera frames it, the label sits on it.
  const hubs: Hub[] = order.map(([name, group], rank) => {
    let x = 0,
      y = 0,
      z = 0;
    for (const p of group) {
      const at = points.get(p.id)!;
      x += at.x / group.length;
      y += at.y / group.length;
      z += at.z / group.length;
    }
    let r = 26;
    for (const p of group) {
      const at = points.get(p.id)!;
      r = Math.max(r, Math.hypot(at.x - x, at.y - y, at.z - z));
    }
    return { name, x, y, z, r, ink: inks[rank % inks.length]! };
  });
  return { points, hubs, labels: design === 1 ? [] : hubs.slice(0, 6) };
}
