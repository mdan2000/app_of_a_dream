import type { LlmRequest, LlmResponse } from '@/contracts/llm';
import type { ChatTurn } from './extraction';
import { missingParts } from './parts';
import { PHRASES, type ChatLang } from './phrases';
import type { Slot } from '@/contracts/identity';

const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const DEMO_CITIES: Record<string, string> = {
  madrid: 'Madrid',
  barcelona: 'Barcelona',
  valencia: 'Valencia',
  sevilla: 'Sevilla',
  seville: 'Sevilla',
};
const OTHER_CITY =
  /\b(other|otra|paris|london|londres|lisbon|lisboa|berlin|bilbao|zaragoza|malaga|porto)\b/;

function slotsOf(text: string): Slot[] {
  const weekend = /weekend|fin(es)? de semana|sabado|domingo/.test(text);
  const weekday = /weekday|entre semana|laborable/.test(text);
  const parts = [
    /morning|manana/.test(text) && 'morning',
    /afternoon|tarde/.test(text) && 'afternoon',
    /evening|noche|night/.test(text) && 'evening',
  ].filter(Boolean) as string[];
  if (parts.length === 0) return [];
  const days =
    weekend || weekday ? [weekday && 'weekday', weekend && 'weekend'] : ['weekday', 'weekend'];
  return days.filter(Boolean).flatMap((d) => parts.map((p) => `${d}-${p}` as Slot));
}

function extract(raw: string, saved: Record<string, unknown>): ChatTurn['extracted'] {
  const text = plain(raw);
  const out: ChatTurn['extracted'] = {};
  const city = text.match(/\b(madrid|barcelona|valencia|sevilla|seville)\b/);
  if (city) out.city = DEMO_CITIES[city[1]!] as ChatTurn['extracted']['city'];
  else if (OTHER_CITY.test(text)) out.city = 'Other';
  const budget = text.match(/(\d+)\s*(€|eur)/) ?? text.match(/(?:budget|presupuesto)\D{0,15}(\d+)/);
  if (budget) out.budgetMax = Number(budget[1]);
  else if (/\b(free|gratis)\b/.test(text)) out.budgetMax = 0;
  const comfort = text.match(/(?:comfort|comodidad|comodo)\D{0,12}([1-5])/);
  if (comfort) out.comfortLevel = Number(comfort[1]);
  if (/small|pequen/.test(text)) out.preferredGroupSize = 'small';
  else if (/medium|mediano/.test(text)) out.preferredGroupSize = 'medium';
  else if (/large|grande|big/.test(text)) out.preferredGroupSize = 'large';
  const slots = slotsOf(text);
  if (slots.length > 0) out.freeSlots = slots;
  const noInterests = !saved.interestsGoals;
  if (
    noInterests &&
    (/interest|looking for|into|goal|want|meet|busco|quiero|gusta|conocer/.test(text) ||
      (Object.keys(out).length === 0 && raw.trim().length >= 12))
  ) {
    out.interestsGoals = raw.trim();
  }
  return out;
}

/**
 * Deterministic stand-in for the model (LLM_MODE=fake, demos without an API key, e2e).
 * It reads the same JSON user message the real model gets and answers in the same shape.
 */
export function fakeChatResponder(request: LlmRequest): LlmResponse {
  const lang: ChatLang = /Reply language: es/.test(request.system) ? 'es' : 'en';
  const last = request.messages.at(-1)?.content ?? '{}';
  const { saved = {}, message = '' } = JSON.parse(last) as {
    saved?: Record<string, unknown>;
    message?: string;
  };
  const extracted = extract(message, saved);
  const merged = {
    interestsGoals: (extracted.interestsGoals ?? saved.interestsGoals ?? null) as string | null,
    comfortLevel: (extracted.comfortLevel ?? saved.comfortLevel ?? null) as number | null,
    preferredGroupSize: (extracted.preferredGroupSize ?? saved.preferredGroupSize ?? null) as never,
    freeSlots: (extracted.freeSlots ?? saved.freeSlots ?? []) as Slot[],
    budgetMax: (extracted.budgetMax ?? saved.budgetMax ?? null) as number | null,
    city: (extracted.city ?? saved.city ?? null) as never,
  };
  const [next] = missingParts(merged);
  const phrases = PHRASES[lang];
  const reply = next ? phrases.questions[next] : phrases.complete;
  return { text: '', json: { reply, extracted } };
}
