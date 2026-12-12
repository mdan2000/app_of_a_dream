/**
 * Plan step 4: a group's reason talks about shared interests and goals, never a day or time (the
 * UI shows the real slot next to it, and Claude may guess a different one). After validation,
 * any time-of-day or weekday phrase (EN/ES) is cut together with the clause words that join it.
 */

/** Used when nothing meaningful is left after the cut. */
export const NEUTRAL_REASON = 'You share interests and goals that fit well together.';

const TIME = new RegExp(
  '(?<!\\p{L})(?:' +
    [
      'mornings?',
      'afternoons?',
      'evenings?',
      'nights?',
      'tonight',
      'weekends?',
      'weekdays?',
      'weeknights?',
      '(?:mon|tues|wednes|thurs|fri|satur|sun)days?',
      'mañanas?',
      'tardes?',
      'noches?',
      'fin(?:es)? de semana',
      'entre semana',
      'lunes',
      'martes',
      'miércoles',
      'jueves',
      'viernes',
      'sábados?',
      'domingos?',
    ].join('|') +
    ')(?!\\p{L})',
  'iu',
);

/** Words that only join a time phrase to its clause ("…and are free on a", "y estáis libres los"). */
const JOINERS = [
  // English
  'over|on|in|during|at|for|this|that|every|each|next|any|some|one|the|a|an|early|late',
  'and|or|but|so|are|is|be|free|available|all|both|to|meet|up|get|together|can|could|with',
  // Spanish
  'durante|en|por|para|el|la|los|las|un|una|este|esta|cada|algún|alguna|al|del|de|próximo|próxima',
  'y|e|o|u|pero|que|con|estáis|están|sois|son|libres?|disponibles?|podéis|pueden|quedar|veros',
].join('|');
const TRAILING_JOINERS = new RegExp(`(?:(?:^|\\s+)(?:${JOINERS}))+\\s*$`, 'iu');

function words(text: string): number {
  return (text.match(/\p{L}+/gu) ?? []).length;
}

/** The clause without its time phrase: everything from the joiners before it to the clause end. */
function cutClause(clause: string): string {
  const match = TIME.exec(clause);
  if (!match) return clause.trim();
  return clause.slice(0, match.index).replace(TRAILING_JOINERS, '').trim();
}

function cleanSentence(sentence: string): string {
  const end = /[.!?]+$/.exec(sentence)?.[0] ?? '.';
  const body = sentence.replace(/[.!?]+$/, '');
  const kept = body
    .split(/\s*[,;:]\s*|\s+[—–]\s+/)
    .map(cutClause)
    .filter((clause) => clause !== '');
  if (kept.length === 0) return '';
  const text = kept.join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1) + end;
}

export function cleanReason(reason: string): string {
  const trimmed = reason.trim();
  if (!TIME.test(trimmed)) return trimmed;
  const cleaned = trimmed
    .split(/(?<=[.!?])\s+/)
    .map(cleanSentence)
    .filter((s) => s !== '')
    .join(' ');
  return words(cleaned) >= 3 ? cleaned : NEUTRAL_REASON;
}
