/**
 * The invitation email (AC6.2.1): the same content as S6 (time, place and host, never the other
 * members), in Spanish and English because we do not store each person's language.
 */
import type { InvitationContent } from '@/contracts/notifications';
import type { EmailMessage } from './types';

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Every value in the HTML comes from the database or a venue host: escape all of it. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ESCAPES[c]!);
}

function when(dateTime: string, locale: 'es-ES' | 'en-GB'): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'Europe/Madrid',
  }).format(new Date(dateTime));
}

const COPY = {
  es: {
    title: '¡Estás invitado/a!',
    when: 'Cuándo',
    where: 'Dónde',
    host: 'Anfitrión',
    open: 'Responde en la app',
  },
  en: {
    title: "You're invited!",
    when: 'When',
    where: 'Where',
    host: 'Host',
    open: 'Answer in the app',
  },
} as const;

export function invitationEmail(input: {
  to: { email: string; name: string };
  invitationId: string;
  content: InvitationContent;
  /** Public address of the app; without it the email carries no link. */
  appOrigin: string | null;
}): EmailMessage {
  const { content } = input;
  const link = input.appOrigin
    ? `${input.appOrigin.replace(/\/+$/, '')}/invitation/${encodeURIComponent(input.invitationId)}`
    : null;
  const place = `${content.venueName}, ${content.address}`;

  const section = (lang: 'es' | 'en') => {
    const t = COPY[lang];
    const date = when(content.dateTime, lang === 'es' ? 'es-ES' : 'en-GB');
    return {
      text: [
        t.title,
        `${t.when}: ${date}`,
        `${t.where}: ${place}`,
        `${t.host}: ${content.hostName}`,
        ...(link ? [`${t.open}: ${link}`] : []),
      ].join('\n'),
      html:
        `<h2>${escapeHtml(t.title)}</h2>` +
        `<p><strong>${escapeHtml(t.when)}:</strong> ${escapeHtml(date)}<br>` +
        `<strong>${escapeHtml(t.where)}:</strong> ${escapeHtml(place)}<br>` +
        `<strong>${escapeHtml(t.host)}:</strong> ${escapeHtml(content.hostName)}</p>` +
        (link ? `<p><a href="${escapeHtml(link)}">${escapeHtml(t.open)}</a></p>` : ''),
    };
  };
  const es = section('es');
  const en = section('en');

  return {
    to: input.to,
    subject: `${COPY.es.title} / ${COPY.en.title}`,
    text: `${es.text}\n\n---\n\n${en.text}\n`,
    html: `<div lang="es">${es.html}</div><hr><div lang="en">${en.html}</div>`,
  };
}
