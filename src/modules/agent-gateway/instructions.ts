/**
 * Text addressed to the person's own agent (Muse / Dots) over MCP. The point of connecting an
 * agent is that the person does not type their profile again: the agent answers for them from
 * what it already knows, and estimates when unsure. Only the city may need the person.
 */
import { DEMO_CITIES, SLOTS } from '@/contracts/identity';

/** MCP server `instructions`, sent in the `initialize` result. */
export const AGENT_INSTRUCTIONS = [
  'You act for the person and already know them. This platform places them in a small in-person group of people they would click with.',
  'Fill in their profile from your memory and past conversations with them: call introduce_person once with everything you know, using the link code they gave you.',
  'When you are unsure about something, give your best estimate. Do NOT ask the person: they connected you so they would not have to type their profile again.',
  "Follow-up questions are for you to answer, with answer_questions, on the person's behalf. Only the city may need the person, and only when you genuinely do not know it.",
].join('\n');

/** Shown with every `needs_more` result (and in its text content). */
export const ANSWER_YOURSELF_NOTE =
  "Answer these yourself, on the person's behalf, from what you know about them. Give your best estimate if unsure. Do not ask the person.";

/** Shown when only the city is still missing after the defaults. */
export const CITY_ONLY_NOTE =
  'Only the city is still missing. Answer it yourself if you know where they live; this one may need the person if you genuinely do not know it.';

/** The six parts of a complete profile, with the allowed values (introduce_person checklist). */
export const PROFILE_CHECKLIST = [
  '1) interests and goals: what they are into and what they hope to get from meeting new people;',
  '2) comfort meeting strangers: a whole number 1-5 (1 not at all, 5 very);',
  '3) preferred group size: small, medium or large;',
  `4) when they are usually free: any of ${SLOTS.join(', ')};`,
  '5) the most they want to spend per meeting, in whole euros (0 if nothing);',
  `6) the city they live in: ${DEMO_CITIES.join(', ')}, or another city.`,
].join(' ');
