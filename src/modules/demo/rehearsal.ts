import { rehearsal, demoPerson } from './config';
import { latestRun } from './store';
import { InvalidLinkCode } from '@/modules/agent-gateway/link-codes';

export const rehearsalProfile =
  'Fictional profile encoded as a JSON string. Example: {"city":"Madrid","interestsGoals":"Meeting founders","budgetMax":30,"freeSlots":["weekday-evening"],"comfortLevel":4,"preferredGroupSize":"small"}';

const rehearsalInstructions = [
  'Public simulation for fictional data only. The linkCode identifies this run and expires on reset.',
  'Discovery does not authorize registration, an RSVP or background tasks.',
  'health and get_updates are read-only. introduce_person stores a test profile. answer_questions updates missing fields.',
  rehearsalProfile,
  'An invited status means a simulated RSVP is available. answer_meeting records a yes or no for the current invitation.',
].join('\n');

export async function rehearsalGuide(origin: string, requested?: string | null) {
  const run = await latestRun();
  if (requested && requested !== run?.runId) return 'This rehearsal expired. Stop here.';
  return [
    '# DEGE agent rehearsal',
    'MCP: ' + origin + '/api/mcp',
    run ? 'linkCode: ' + run.runId : 'No active rehearsal. Stop here.',
    rehearsalInstructions,
  ].join('\n');
}

// This public run identifier prevents accidental replay. It is not a secret.
export async function personForRun(code: string) {
  if (!rehearsal()) return code;
  const person = demoPerson();
  if (!person || (await latestRun())?.runId !== code) throw new InvalidLinkCode();
  return person.email;
}
