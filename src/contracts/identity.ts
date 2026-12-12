/** C2 — IdentityPort and the Participant shape shared by every unit. */

export const DEMO_CITIES = ['Madrid', 'Barcelona', 'Valencia', 'Sevilla'] as const;
export type City = (typeof DEMO_CITIES)[number];
export const CITY_VALUES = [...DEMO_CITIES, 'Other'] as const;
export type CityOrOther = (typeof CITY_VALUES)[number];

export const SLOTS = [
  'weekday-morning',
  'weekday-afternoon',
  'weekday-evening',
  'weekend-morning',
  'weekend-afternoon',
  'weekend-evening',
] as const;
export type Slot = (typeof SLOTS)[number];

export const GROUP_SIZES = ['small', 'medium', 'large'] as const;
export type PreferredGroupSize = (typeof GROUP_SIZES)[number];

export const INVITATION_CHANNELS = ['app', 'email', 'agent'] as const;
export type InvitationChannel = (typeof INVITATION_CHANNELS)[number];

export type ProfileSource = 'chat' | 'muse' | 'dots' | 'import';
export type ProfileStatus = 'incomplete' | 'complete';
export type UpdateSource = 'chat' | 'agent' | 'edit' | 'import';
export type AgentType = 'muse' | 'dots';
export type Role = 'participant' | 'approver';

export interface Participant {
  participantId: string;
  name: string;
  email: string;
  city: CityOrOther | null;
  interestsGoals: string | null;
  helpWith: string | null;
  comfortLevel: number | null;
  preferredGroupSize: PreferredGroupSize | null;
  freeSlots: Slot[];
  budgetMax: number | null;
  invitationChannel: InvitationChannel;
  profileSource: ProfileSource;
  profileStatus: ProfileStatus;
  isSimulated: boolean;
  datasetTag: string | null;
  createdAt: Date;
  /** Fairness plan step 8: taking a break since then (no new rounds); null = looking. */
  pausedAt: Date | null;
}

/** Fields a profile update may set; `null` clears a part. */
export interface ProfilePatch {
  city?: CityOrOther | null;
  interestsGoals?: string | null;
  helpWith?: string | null;
  comfortLevel?: number | null;
  preferredGroupSize?: PreferredGroupSize | null;
  freeSlots?: Slot[];
  budgetMax?: number | null;
  invitationChannel?: InvitationChannel;
}

/** The signed cookie payload (W7). Not stored in the database. */
export interface Session {
  subjectId: string;
  role: Role;
  issuedAt: number;
}

export interface ApproverSession {
  role: 'approver';
  email: string;
}

export interface UpdateProfileInput {
  participantId: string;
  patch: ProfilePatch;
  source: UpdateSource;
  /** Required when source is `agent`: the agent type of the participant's link. */
  agentType?: AgentType;
}

export interface IdentityPort {
  signInParticipant(input: { name: string; email: string }): Promise<Participant>;
  verifyApprover(input: { email: string; password: string }): Promise<ApproverSession | 'denied'>;
  /** Throws Forbidden for no session or a participant session (BR1.11). */
  requireApprover(session: Session | null): ApproverSession;
  /** Throws NotFound for an unknown id (BR1.11). */
  getParticipant(participantId: string): Promise<Participant>;
  updateProfile(input: UpdateProfileInput): Promise<Participant>;
  /** Complete profiles in that demo city (BR1.10). Matching filters out grouped people. */
  listEligible(city: City): Promise<Participant[]>;
}

export function isDemoCity(value: unknown): value is City {
  return typeof value === 'string' && (DEMO_CITIES as readonly string[]).includes(value);
}
