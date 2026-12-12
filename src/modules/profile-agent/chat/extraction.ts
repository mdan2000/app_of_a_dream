import { z } from 'zod';
import { CITY_VALUES, GROUP_SIZES, SLOTS, type ProfilePatch } from '@/contracts/identity';

/**
 * What the model may return. Only these profile fields exist here: anything else the model
 * adds (participantId, invitationChannel, profileStatus...) is stripped by the parser.
 */
export const turnSchema = z.object({
  reply: z.string().trim().min(1).max(1200),
  extracted: z.object({
    interestsGoals: z.string().trim().min(1).max(2000).nullish(),
    helpWith: z.string().trim().min(1).max(1000).nullish(),
    comfortLevel: z.number().int().min(1).max(5).nullish(),
    preferredGroupSize: z.enum(GROUP_SIZES).nullish(),
    freeSlots: z.array(z.enum(SLOTS)).max(SLOTS.length).nullish(),
    budgetMax: z.number().int().min(0).max(1000).nullish(),
    city: z.enum(CITY_VALUES).nullish(),
  }),
});
export type ChatTurn = z.infer<typeof turnSchema>;

const nullable = (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: 'null' }] });

/** Hand-written JSON schema for structured output (no numeric/length constraints; zod enforces those). */
export const TURN_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['reply', 'extracted'],
  properties: {
    reply: { type: 'string' },
    extracted: {
      type: 'object',
      additionalProperties: false,
      required: [
        'interestsGoals',
        'helpWith',
        'comfortLevel',
        'preferredGroupSize',
        'freeSlots',
        'budgetMax',
        'city',
      ],
      properties: {
        interestsGoals: nullable({ type: 'string' }),
        helpWith: nullable({ type: 'string' }),
        comfortLevel: nullable({ type: 'integer' }),
        preferredGroupSize: nullable({ type: 'string', enum: [...GROUP_SIZES] }),
        freeSlots: nullable({ type: 'array', items: { type: 'string', enum: [...SLOTS] } }),
        budgetMax: nullable({ type: 'integer' }),
        city: nullable({ type: 'string', enum: [...CITY_VALUES] }),
      },
    },
  },
};

/** Keeps only the fields the model actually filled; null/absent never clears a saved answer. */
export function toProfilePatch(extracted: ChatTurn['extracted']): ProfilePatch {
  const patch: ProfilePatch = {};
  if (extracted.interestsGoals) patch.interestsGoals = extracted.interestsGoals;
  if (extracted.helpWith) patch.helpWith = extracted.helpWith;
  if (extracted.comfortLevel != null) patch.comfortLevel = extracted.comfortLevel;
  if (extracted.preferredGroupSize) patch.preferredGroupSize = extracted.preferredGroupSize;
  if (extracted.freeSlots && extracted.freeSlots.length > 0) {
    patch.freeSlots = [...new Set(extracted.freeSlots)];
  }
  if (extracted.budgetMax != null) patch.budgetMax = extracted.budgetMax;
  if (extracted.city) patch.city = extracted.city;
  return patch;
}
