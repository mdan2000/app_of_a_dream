'use client';
import { Host } from './host';
import { useState } from 'react';
import Image from 'next/image';
import venues from './directory';
import styles from './venues.module.css';
import type { Meeting } from './proposals';
import s from './meetings.module.css';
const photos: Record<string, string> = {
  Shakers: 'shakers',
  'CentroCentro (Palacio de Cibeles)': 'centrocentro',
  'Toma Café': 'toma',
  'La Bicicleta Café': 'bicicleta',
  'Café Gijón': 'gijon',
  'Matadero Madrid': 'matadero',
  'La Casa Encendida': 'encendida',
  'Conde Duque': 'conde-duque',
  'CaixaForum Madrid': 'caixaforum',
  'Biblioteca Jaume Fuster': 'jaume',
  'Bar Marsella': 'marsella',
  'Els Quatre Gats': 'gats',
  'Horchatería Santa Catalina': 'santa-catalina',
  'Café de las Horas': 'horas',
  'Biblioteca Pública Infanta Elena': 'sevilla',
  'Confitería La Campana': 'campana',
  'El Rinconcillo': 'rinconcillo',
};

function Photo({ name, small = false }: { name: string; small?: boolean }) {
  const [failed, setFailed] = useState(false);
  const photo = photos[name];
  if (!photo || failed) return null;
  return (
    <span className={small ? styles.thumbnail : styles.cover}>
      <Image
        src={`/dege/venues/${photo}.webp`}
        alt=""
        fill
        sizes={small ? '(max-width: 800px) 30vw, 23vw' : '(max-width: 800px) 100vw, 70vw'}
        onError={() => setFailed(true)}
      />
    </span>
  );
}

export function Places({
  meetings,
  enter,
  initial,
}: {
  initial?: string;
  meetings: Meeting[];
  enter: (id: string) => void;
}) {
  const [city, setCity] = useState(venues.find((v) => v.name === initial)?.city ?? 'Madrid');
  const [text, search] = useState('');
  const [place, select] = useState(initial ?? '');
  const rows = venues.filter(
    (v) =>
      v.city === city &&
      (v.name + ' ' + v.address)
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .includes(text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')),
  );
  const selected = rows.find((v) => v.name === place) ?? rows[0];
  const others = rows.filter((v) => v !== selected && photos[v.name]).slice(0, 3);
  const matches = meetings.filter((m) => m.venue === selected?.name && m.city === city);
  return (
    <div className={s.workspace}>
      <aside>
        <div className={s.filters}>
          <div className={s.scope}>
            <b>Venues · {venues.length}</b>
          </div>
          <label>
            <input
              aria-label="Search venues"
              type="search"
              value={text}
              onChange={(e) => search(e.target.value)}
              placeholder="Find a venue or street"
            />
          </label>
          <div className={s.line}>
            {rows.length} {rows.length === 1 ? 'result' : 'results'}
            <select
              aria-label="Venue city"
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                search('');
              }}
            >
              {[...new Set(venues.map((v) => v.city))].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
        <div className={s.list}>
          {rows.map((v) => (
            <button key={v.name} onClick={() => select(v.name)} aria-pressed={v === selected}>
              <b>{v.name}</b>
              <small>{v.address}</small>
              <div className={s.line}>
                <span>€{v.pricePerPerson} / guest</span>
                <span>Groups · {meetings.filter((m) => m.venue === v.name).length}</span>
              </div>
            </button>
          ))}
        </div>
        <div className={s.railFoot}>
          Venue directory
          <span>
            {rows.length} / {venues.length}
          </span>
        </div>
      </aside>
      <div className={s.canvas}>
        {selected ? (
          <article className={styles.profile} key={selected.name}>
            <Photo name={selected.name} />
            <h2>{selected.name}</h2>
            <div className={styles.meta}>
              <a href={selected.mapUrl} target="_blank" rel="noreferrer">
                {selected.address}
              </a>
              <span>
                {selected.name === 'Shakers'
                  ? 'Coffee roundtable · Demo'
                  : selected.pricePerPerson
                    ? `About €${selected.pricePerPerson} per guest`
                    : 'Free entry'}
              </span>
            </div>
            {matches.length ? (
              <>
                <h3>Groups here</h3>
                {matches.map((m) => (
                  <button className={styles.group} key={m.id} onClick={() => enter(m.id)}>
                    <span>{m.title}</span>
                    <small>{m.placeStatus ?? 'Proposed'}</small>
                  </button>
                ))}
                <p>Demo only. Reservations are simulated.</p>
              </>
            ) : (
              <p>No groups here yet.</p>
            )}
            {selected.name === 'Shakers' && (
              <Host meeting={matches.find((m) => m.source === 'Instinct')} />
            )}
            {others.length > 0 && (
              <>
                <h3>More in {city}</h3>
                <div className={styles.more}>
                  {others.map((v) => (
                    <button key={v.name} onClick={() => select(v.name)}>
                      <Photo name={v.name} small />
                      {v.name}
                    </button>
                  ))}
                </div>
              </>
            )}
            <a
              className={styles.credits}
              href="/dege/venues/credits.txt"
              target="_blank"
              rel="noreferrer"
            >
              Photo credits
            </a>
          </article>
        ) : (
          <p>No venues found. Try another name or street.</p>
        )}
      </div>
    </div>
  );
}
