/** S6 extras (meetings plan step 1): a map link and an .ics file for "Add to calendar". */
import { MEETING_DURATION_MS } from '@/lib/meeting-time';

/** An absolute https URL; anything else (another scheme, a relative path, junk) is not a link. */
export function isHttpsUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * My-meetings plan step 2: the venue's own place link when it has a usable one, otherwise a
 * Google Maps search for the venue name, address and city.
 */
export function mapUrl(place: {
  venueName: string;
  address: string;
  city: string;
  venueMapUrl?: string | null;
}): string {
  if (isHttpsUrl(place.venueMapUrl)) return place.venueMapUrl;
  const query = `${place.venueName}, ${place.address}, ${place.city}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** RFC 5545 TEXT: backslash, semicolon, comma and line breaks are escaped. */
function text(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** 2026-12-15T18:30:00.000Z -> 20261215T183000Z */
function stamp(instant: Date): string {
  return instant
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

export interface CalendarInvitation {
  invitationId: string;
  slotDateTime: string;
  venueName: string;
  address: string;
  city: string;
  hostName: string;
  reason: string;
  cancelled: boolean;
  /** The person's own answer: having left ("no") or been removed cancels the event for them. */
  response?: 'yes' | 'no' | null;
  removed?: boolean;
  /** The place link (my-meetings plan step 2), written as the event's URL. */
  mapUrl?: string;
}

function notGoing(i: CalendarInvitation): boolean {
  return i.cancelled || i.removed === true || i.response === 'no';
}

/** One 2-hour VEVENT at the venue; `now` is the DTSTAMP. */
export function invitationIcs(invitation: CalendarInvitation, now: Date): string {
  const start = new Date(invitation.slotDateTime);
  const end = new Date(start.getTime() + MEETING_DURATION_MS);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Connect//Meetings//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${invitation.invitationId}@connect`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${text(`Connect meeting at ${invitation.venueName}`)}`,
    `LOCATION:${text(`${invitation.venueName}, ${invitation.address}, ${invitation.city}`)}`,
    `DESCRIPTION:${text(`Host: ${invitation.hostName}\n${invitation.reason}`)}`,
    `STATUS:${notGoing(invitation) ? 'CANCELLED' : 'CONFIRMED'}`,
    // A URI value, not TEXT: nothing is escaped, but a line break could start a new property.
    ...(invitation.mapUrl ? [`URL:${invitation.mapUrl.replace(/[\r\n]/g, '')}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.join('\r\n') + '\r\n';
}
