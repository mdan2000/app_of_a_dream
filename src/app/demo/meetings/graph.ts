import { readFileSync } from 'node:fs';
import { join } from 'node:path';
export type Profile = {
  id: string;
  name: string;
  city: string;
  role: string;
  x: number;
  y: number;
  degree: number;
  onboarding?: { date: string; work: string; lookingFor: string; offers: string };
};
export type Graph = { people: Profile[]; edges: [number, number][] };
type Row = {
  id: string;
  nombre_ficticio: string;
  ciudad: string;
  rol_actual: string;
  fecha_respuesta: string;
  p02_situacion_detalle: string;
  p11_conexiones_que_buscas: string;
  p22_puede_ayudar: string;
  p22_tema_mentoria: string;
};
type Link = { persona_a: string; persona_b: string };
const kit = (file: string) =>
  JSON.parse(
    readFileSync(join(process.cwd(), 'kit_hackathon_networking/json', file + '.json'), 'utf8'),
  );
let cached: Graph | undefined;
export function graph(): Graph {
  if (cached) return cached;
  const people = (kit('respuestas') as Row[]).map((p, i) => {
    const angle = i * 2.399963,
      r = Math.sqrt(i + 1) * 19;
    return {
      id: p.id,
      name: p.nombre_ficticio,
      city: p.ciudad,
      role: p.rol_actual,
      onboarding: {
        date: p.fecha_respuesta,
        work: p.p02_situacion_detalle,
        lookingFor: p.p11_conexiones_que_buscas,
        offers: [p.p22_puede_ayudar, p.p22_tema_mentoria].filter(Boolean).join(' · '),
      },
      x: r * Math.cos(angle),
      y: r * Math.sin(angle),
      degree: 0,
    };
  });
  const byId = new Map(people.map((p, i) => [p.id, i]));
  const edges: [number, number][] = [];
  for (const link of kit('relaciones') as Link[]) {
    const a = byId.get(link.persona_a),
      b = byId.get(link.persona_b);
    if (a === undefined || b === undefined) continue;
    people[a]!.degree++;
    people[b]!.degree++;
    edges.push([a, b]);
  }
  // Settle a deterministic spring layout once, so city filtering preserves spatial memory.
  for (let step = 0; step < 170; step++) {
    const forces = people.map((p) => ({ x: -p.x * 0.016, y: -p.y * 0.016 }));
    for (const [a, b] of edges) {
      const p = people[a]!,
        q = people[b]!;
      const dx = (p.x - q.x) * 0.052,
        dy = (p.y - q.y) * 0.052;
      forces[a]!.x -= dx;
      forces[a]!.y -= dy;
      forces[b]!.x += dx;
      forces[b]!.y += dy;
    }
    for (let a = 0; a < people.length; a++) {
      const p = people[a]!;
      for (let b = 0; b < a; b++) {
        const q = people[b]!,
          dx = p.x - q.x,
          dy = p.y - q.y;
        const strength = 48 / (dx * dx + dy * dy + 0.01);
        forces[a]!.x += dx * strength;
        forces[a]!.y += dy * strength;
        forces[b]!.x -= dx * strength;
        forces[b]!.y -= dy * strength;
      }
    }
    people.forEach((p, i) => {
      const f = forces[i]!,
        scale = Math.min(1, (18 - step * 0.1) / (Math.hypot(f.x, f.y) || 1));
      p.x += f.x * scale;
      p.y += f.y * scale;
    });
  }
  // Give dense hubs room for labels without changing the links.
  for (const p of people) {
    const radial = Math.max(1, Math.hypot(p.x, p.y)) ** 0.45;
    p.x /= radial;
    p.y /= radial;
  }
  for (const axis of ['x', 'y'] as const) {
    const min = Math.min(...people.map((p) => p[axis])),
      max = Math.max(...people.map((p) => p[axis]));
    for (const p of people)
      p[axis] = Math.round(48 + ((p[axis] - min) / (max - min)) * (axis === 'x' ? 904 : 604));
  }
  cached = { people, edges };
  return cached;
}
