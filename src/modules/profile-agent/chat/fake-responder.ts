import type { LlmRequest, LlmResponse } from '@/contracts/llm';
import type { ChatTurn } from './extraction';
import { missingParts, type ProfileParts } from './parts';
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
  /\b(paris|granada|london|londres|lisbon|lisboa|berlin|bilbao|zaragoza|malaga|porto)\b/;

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
  const text = plain(raw.trim());
  const out: ChatTurn['extracted'] = {};
  const needStyle = saved.comfortLevel == null || !saved.preferredGroupSize;
  const needBudget =
    !!saved.interestsGoals &&
    !needStyle &&
    Array.isArray(saved.freeSlots) &&
    saved.freeSlots.length > 0 &&
    saved.budgetMax == null;
  const city = text.match(/\b(madrid|barcelona|valencia|sevilla|seville)\b/);
  const cityAnswer =
    /^[a-z]{2,}(?:[ '-][a-z]+){0,4}[.!]?$/.test(text) &&
    !/^(?:hola|hello|hi|no|yes|si|idk|i don|not sure|ninguna|paso|gracias|thanks|skip|ok|prefiero|nope)\b/.test(
      text,
    );
  if (city) out.city = DEMO_CITIES[city[1]!] as ChatTurn['extracted']['city'];
  else if (
    OTHER_CITY.test(text) ||
    /^(?:other|otra)(?: ciudad| city)?[.!]?$/.test(text) ||
    /\b(?:vivo en|mi ciudad es|i live in|my city is)\s+[a-z]/.test(text)
  )
    out.city = 'Other';

  // Match a whole amount first. Never recover the fractional or negative suffix as euros.
  const amount =
    text.match(/(?:^|[^\d.,+\-−])([+\-−]?\s*\d+(?:[.,\-]\d+)*)\s*(?:€|eur(?:os?)?\b)/)?.[1] ??
    text.match(
      /\b(?:presupuesto|budget)\s*(?:es|is|de|of|:)?\s*([+\-−]?\s*\d+(?:[.,\-]\d+)*)/,
    )?.[1] ??
    (needBudget ? text.match(/^(\d+)[.!]?$/)?.[1] : undefined);
  if (amount != null) {
    if (/^\d+$/.test(amount.trim()) && Number(amount) <= 1000) out.budgetMax = Number(amount);
  } else if (
    /\b(?:gratis|sin coste|sin costo|free of charge|free events?)\b/.test(text) ||
    /^free[.!]?$/.test(text)
  )
    out.budgetMax = 0;
  const comfort =
    text.match(/\b(?:comfort(?:able)?|comodidad|comod[oa])\D{0,12}([1-5])\b(?![.,]\d)/) ??
    (needStyle && saved.comfortLevel == null
      ? text.match(
          /^([1-5])(?:\s*(?:\/|de|out of)\s*5)?(?:$|[,.]?\s+(?!(?:€|eur|personas|people))|[.!]$)/,
        )
      : undefined);
  if (comfort) out.comfortLevel = Number(comfort[1]);
  if (/\b(?:small|pequen[oa]s?)\b/.test(text)) out.preferredGroupSize = 'small';
  else if (/\b(?:medium|median[oa]s?)\b/.test(text)) out.preferredGroupSize = 'medium';
  else if (/\b(?:large|grandes?|big)\b/.test(text)) out.preferredGroupSize = 'large';
  const slots = slotsOf(text);
  if (slots.length) out.freeSlots = slots;
  const help = raw.match(
    /\b(?:puedo ayudar(?:te|os)? (?:con|en|a)|puedo ofrecer|ofrezco|i can help (?:with|by)|i can offer)\s+([^.;\n]+)/i,
  );
  if (help?.[1]?.trim()) out.helpWith = help[1].trim().slice(0, 1000);
  const goals = (
    help ? raw.slice(0, help.index).replace(/(?:\s+(?:y|and)|[,;.\s])+$/i, '') : raw
  ).trim();
  if (
    !saved.interestsGoals &&
    (/\b(?:interests?|looking for|into|goal|want|meet|busco|quiero|gusta|conocer)\b/.test(
      plain(goals),
    ) ||
      (Object.keys(out).length === 0 &&
        goals.length >= 2 &&
        !/^(?:hi|hola|hello|ok|no|yes|\d.*)$/i.test(goals)))
  )
    out.interestsGoals = goals;
  if (
    !saved.city &&
    saved.budgetMax != null &&
    !needStyle &&
    Array.isArray(saved.freeSlots) &&
    saved.freeSlots.length &&
    saved.interestsGoals &&
    Object.keys(out).length === 0 &&
    cityAnswer
  )
    out.city = 'Other';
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
    saved?: Partial<ProfileParts>;
    message?: string;
  };
  const extracted = extract(message, saved);
  const merged = {
    interestsGoals: extracted.interestsGoals ?? saved.interestsGoals ?? null,
    comfortLevel: extracted.comfortLevel ?? saved.comfortLevel ?? null,
    preferredGroupSize: extracted.preferredGroupSize ?? saved.preferredGroupSize ?? null,
    freeSlots: extracted.freeSlots ?? saved.freeSlots ?? [],
    budgetMax: extracted.budgetMax ?? saved.budgetMax ?? null,
    city: extracted.city ?? saved.city ?? null,
  };
  const [next] = missingParts(merged);
  const phrases = PHRASES[lang];
  let reply = next ? phrases.questions[next] : phrases.complete;
  if (next === 'style' && merged.comfortLevel !== null)
    reply =
      lang === 'es'
        ? '¿Prefieres grupos pequeños, medianos o grandes?'
        : 'Do you prefer small, medium or large groups?';
  if (next === 'style' && merged.preferredGroupSize)
    reply =
      lang === 'es'
        ? 'Del 1 al 5, ¿qué tan cómodo te sientes conociendo gente nueva?'
        : 'From 1 to 5, how comfortable are you meeting new people?';
  return { text: '', json: { reply, extracted } };
}
