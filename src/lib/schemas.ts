import { z } from 'zod';
import {
  CITY_VALUES,
  DEMO_CITIES,
  GROUP_SIZES,
  INVITATION_CHANNELS,
  SLOTS,
} from '@/contracts/identity';

/** Boundary schemas (NFR4.6). Business messages (BR1.3) come from Identity's own rules. */

export const participantSignInSchema = z.object({
  name: z.string({ error: 'Enter your name' }).max(200, 'Enter your name'),
  email: z.string({ error: 'Enter a valid email, like ana@example.com' }).max(320),
});

export const approverSignInSchema = z.object({
  email: z.string().max(320),
  password: z.string().max(200),
});

export const profilePatchSchema = z
  .object({
    city: z.enum(CITY_VALUES).nullable(),
    interestsGoals: z.string().trim().max(2000).nullable(),
    helpWith: z.string().trim().max(1000).nullable(),
    comfortLevel: z.number().int().min(1).max(5).nullable(),
    preferredGroupSize: z.enum(GROUP_SIZES).nullable(),
    freeSlots: z.array(z.enum(SLOTS)).max(SLOTS.length),
    budgetMax: z.number().int().min(0).max(1000).nullable(),
    invitationChannel: z.enum(INVITATION_CHANNELS),
  })
  .partial()
  .strict();

/** C8 POST /api/matching/rounds (U3): one of the four demo cities. */
export const matchingRoundSchema = z.object({
  city: z.enum(DEMO_CITIES, { error: 'Choose Madrid, Barcelona, Valencia or Sevilla' }),
});

export const approveSchema = z.object({ venueId: z.string().min(1).max(100) });

/** Meetings plan step 5: POST /api/meetings/{ticketId}/time. */
export const meetingTimeSchema = z.object({
  slot: z.enum(SLOTS, { error: 'Choose one of the time slots' }),
});

/** Meetings plan step 3: GET /api/meetings?scope= (S7 tabs). */
export const meetingScopeSchema = z.object({
  scope: z.enum(['upcoming', 'current', 'past'], { error: 'Choose upcoming, current or past' }),
});

export const agentInvitationSchema = z.object({
  participantId: z.string().min(1),
  invitationId: z.string().min(1),
  content: z.record(z.string(), z.unknown()),
});

/** C8 POST /api/agent-link (U6): which agent the person connects. */
export const agentLinkSchema = z.object({
  agentType: z.enum(['muse', 'dots'], { error: 'Choose Muse or Dots' }),
  /** True: a new code even when the current one is still good (it expires). */
  renew: z.boolean().optional(),
});

/** C6 / C7 get_updates (U6): the invitation content offered to the person's agent. */
export const agentInvitationContentSchema = z.object({
  dateTime: z.string().min(1).max(100),
  venueName: z.string().min(1).max(200),
  address: z.string().min(1).max(300),
  hostName: z.string().min(1).max(200),
  /** My-meetings plan step 2 (additive): the place link, https only. */
  mapUrl: z
    .url({ protocol: /^https$/, error: 'Send an https link' })
    .max(2000)
    .optional(),
});
