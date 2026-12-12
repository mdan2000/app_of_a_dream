/** The simulated people of the demo city: their profiles and how their agents decide. */
import type { Slot } from '@/contracts/identity';
import { SLOTS } from '@/contracts/identity';

export interface SimPerson {
  name: string;
  interestsGoals: string;
  helpWith: string;
}

export const SIM_PEOPLE: SimPerson[] = [
  {
    name: 'Pablo',
    interestsGoals: 'Building AI agents and meeting other founders',
    helpWith: 'Fundraising for early-stage startups',
  },
  {
    name: 'Marta',
    interestsGoals: 'AI products, startups and finding a co-founder',
    helpWith: 'Product design and user research',
  },
  {
    name: 'Lucía',
    interestsGoals: 'Machine learning, hackathons and side projects',
    helpWith: 'Python and data pipelines',
  },
  {
    name: 'Javier',
    interestsGoals: 'Developer tools and open source communities',
    helpWith: 'Backend architecture and TypeScript',
  },
  {
    name: 'Sofía',
    interestsGoals: 'Growth for tech startups and meeting builders',
    helpWith: 'Marketing and storytelling',
  },
  {
    name: 'Carlos',
    interestsGoals: 'AI agents in real life and new friends in the city',
    helpWith: 'Mobile apps',
  },
  {
    name: 'Elena',
    interestsGoals: 'Design, AI and creative technology',
    helpWith: 'Branding and UI design',
  },
  {
    name: 'Diego',
    interestsGoals: 'Startups, hackathons and practising English',
    helpWith: 'Sales and partnerships',
  },
  {
    name: 'Irene',
    interestsGoals: 'Data science and meeting people outside work',
    helpWith: 'Analytics and SQL',
  },
  {
    name: 'Hugo',
    interestsGoals: 'Robotics, AI and board games',
    helpWith: 'Hardware prototyping',
  },
];

/** Simulated people are free at every slot, so they can always join the real person. */
export const SIM_SLOTS: Slot[] = [...SLOTS];

export type Role = 'decliner' | 'follower' | 'keen';

/** What the agent knows about how its person feels; it decides from this and each email. */
export function personaFor(role: Role, name: string, decliner: string | null): string {
  if (role === 'decliner') {
    return `${name} wants to go, but a work deadline has just been moved to the evening of the meeting, so ${name} cannot make it this time.`;
  }
  if (role === 'follower' && decliner) {
    return `${name} signed up mainly to talk to ${decliner} about ${decliner}'s startup. ${name} goes while ${decliner} is coming; without ${decliner} the meeting is not interesting enough for ${name}.`;
  }
  return `${name} is keen to meet new people and goes as long as at least three people are still coming.`;
}
