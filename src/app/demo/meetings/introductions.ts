// Scripted for the Madrid rehearsal, derived from the guests' profiles.
// FROM offers something of value to TO.
export type Intro = { to: string; from: string; reason: string };

const links: Intro[] = [
  {
    to: 'James',
    from: 'Diego',
    reason: 'Diego can show James how he landed enterprise customers in Spain.',
  },
  {
    to: 'Alex',
    from: 'James',
    reason: 'James can help Alex pressure-test his first seed pitch.',
  },
  {
    to: 'Laura',
    from: 'Diego',
    reason: 'Diego can help Laura rethink her outbound sales process.',
  },
  {
    to: 'Diego',
    from: 'Laura',
    reason: 'Laura has raised a seed round. Diego is deciding whether to raise or keep selling.',
  },
  {
    to: 'Marta',
    from: 'Sofía',
    reason: 'Marta wants to collaborate on Sofía’s legaltech prototype.',
  },
  {
    to: 'Sofía',
    from: 'Marta',
    reason: 'Marta can put Sofía’s prototype in front of early users.',
  },
];

/** The introduction NAME receives, as long as the person offering it is still coming. */
export function introduction(name: string, active: string[]) {
  return links.find((link) => link.to === name && active.includes(link.from));
}

export function reasons(name: string, active: string[]) {
  return introduction(name, active)?.reason;
}

/** Every introduction between two people on this roster, whoever is still coming. */
export function introductions(names: string[]) {
  return links.filter((link) => names.includes(link.to) && names.includes(link.from));
}

export type Pair = { a: string; b: string; toA?: Intro; toB?: Intro };

/** One row per couple, so a reciprocal introduction is drawn once with both directions. */
export function pairs(names: string[]): Pair[] {
  const rows: Pair[] = [];
  for (const link of introductions(names)) {
    const row = rows.find(
      (p) => (p.a === link.to && p.b === link.from) || (p.a === link.from && p.b === link.to),
    );
    if (!row) rows.push({ a: link.from, b: link.to, toB: link });
    else if (row.a === link.to) row.toA = link;
    else row.toB = link;
  }
  return rows;
}
