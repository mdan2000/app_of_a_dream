/**
 * Demo mode: how a personal agent joins from nothing but the site URL. It reads the guide
 * (/llms.txt, or the home page), then uses MCP, a plain HTTP POST, or one GET link, whichever it
 * can. All three end in the same place: the person, found or created by email, and their profile
 * written by the agent (follow-ups the agent does not answer get the usual defaults).
 */
import { services } from '@/stubs/register';
import { PROFILE_CHECKLIST } from '@/modules/agent-gateway/instructions';
import { demoPerson } from './config';
import { addEvent, claimPerson, latestRun } from './store';

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A fresh link code for the person with this email, noting the agent's call on the timeline. */
export async function demoLinkCode(rawEmail: string, how: string, name?: string): Promise<string> {
  const email = rawEmail.trim().toLowerCase();
  const app = services();
  const known = demoPerson();
  const person = await app.identity.signInParticipant({
    name: known && known.email === email ? known.name : name?.trim() || email.split('@')[0]!,
    email,
  });
  const run = await latestRun();
  if (run) {
    await claimPerson(run.runId, email);
    await addEvent(run.runId, {
      actor: `agent:${person.name}`,
      kind: 'mcp',
      title: `${person.name}'s agent → DEGE: ${how}`,
    });
  }
  return (await app.agentGateway.createLink(person.participantId, 'muse')).linkCode;
}

/** Relative path of the person's DEGE inbox (agents add the site origin). */
export function inboxPath(email: string): string {
  return `/agent/inbox?email=${encodeURIComponent(email.trim().toLowerCase())}`;
}

export interface JoinResult {
  status: 'complete' | 'needs_more';
  questions: string[];
  next: string;
}

/** HTTP and link joins: introduce, then let the defaults fill what the agent left out. */
export async function joinByEmail(
  input: { email: string; name?: string; description: string },
  how: string,
): Promise<JoinResult> {
  const gateway = services().agentGateway;
  const linkCode = await demoLinkCode(input.email, how, input.name);
  let outcome = await gateway.introduce({ linkCode, description: input.description });
  if (outcome.status === 'needs_more' && outcome.questions.length > 0) {
    outcome = await gateway.answer({
      linkCode,
      answers: outcome.questions.slice(0, 10).map((question) => ({
        question: typeof question === 'string' ? question : String(question),
        answer: 'Not sure: please use your best default.',
      })),
    });
  }
  return {
    status: outcome.status,
    questions: outcome.questions.map(String),
    next:
      outcome.status === 'complete'
        ? `Joined. DEGE's messages for this person appear at ${inboxPath(input.email)} (each request waits up to 25 seconds for news) and by email. Status confirmed or done means the meetup is settled.`
        : 'The city is still missing: send the same request again with it in the description.',
  };
}

/** /llms.txt: a plain description of the site and its agent API (facts, not orders). */
export function agentGuide(origin: string): string {
  return [
    '# D.E.G.eneration: API for personal AI agents',
    '',
    "D.E.G.eneration sets up small in-person meetups. DEGE, the site's own agent, groups people, books a place and emails everyone the details.",
    '',
    'A personal agent can sign its person up in one call. People are identified by their email address. A profile covers: ' +
      PROFILE_CHECKLIST +
      ' Anything left out is filled with sensible defaults.',
    '',
    'Ways to join (any one is enough):',
    '',
    `A) MCP server at ${origin}/api/mcp. Tools: introduce_person (linkCode = the person's email address, description = the profile), answer_questions, get_updates, answer_meeting.`,
    '',
    `B) HTTP: POST ${origin}/api/agent/join with a JSON body {"email": "...", "name": "...", "description": "..."}.`,
    '',
    `C) Link: ${origin}/join?email=EMAIL&name=NAME&about=DESCRIPTION (each value URL-encoded).`,
    '',
    'The sign-in form on the home page works too.',
    '',
    '## After joining',
    '',
    'DEGE emails the person a meeting proposal with Yes and No links. The same message is available at ' +
      `${origin}/agent/inbox?email=EMAIL (each request waits up to 25 seconds for news) and from the MCP tool get_updates; answer_meeting records an answer.`,
    '',
    'Status values: waiting (DEGE is grouping and booking), invited (an answer is expected), answered, confirmed, done.',
    '',
    'If someone cancels, DEGE sends an updated message and asks again. From joining to a confirmed meetup usually takes about 5 minutes.',
  ].join('\n');
}

/** Browsers say "Mozilla"; agents and their fetch tools usually do not. */
export function looksLikeAgent(userAgent: string | null): boolean {
  return !userAgent || !/Mozilla\//.test(userAgent);
}

/** Timeline: something read the guide (llms.txt always; the home page only for non-browsers). */
export async function noteGuideRead(where: string, userAgent: string | null): Promise<void> {
  const run = await latestRun();
  if (!run) return;
  const who = userAgent ? userAgent.slice(0, 80) : 'no user agent';
  await addEvent(run.runId, {
    actor: 'agent:unknown',
    kind: 'guide',
    title: `An agent read the D.E.G.eneration guide (${where})`,
    body: `User agent: ${who}`,
  });
}
