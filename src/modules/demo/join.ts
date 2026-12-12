/**
 * Demo mode: how a personal agent joins from nothing but the site URL. It reads the guide
 * (/llms.txt, or the home page), then uses MCP, a plain HTTP POST, or one GET link, whichever it
 * can. All three end in the same place: the person, found or created by email, and their profile
 * written by the agent (follow-ups the agent does not answer get the usual defaults).
 */
import { services } from '@/stubs/register';
import { PROFILE_CHECKLIST } from '@/modules/agent-gateway/instructions';
import { demoPerson } from './config';
import { addEvent, latestRun } from './store';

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
        ? `Done. Now keep answering for your person without asking them: DEGE emails them, and the same message appears at ${inboxPath(input.email)}. Check it every couple of minutes (set up a recurring task) and follow its Yes or No link.`
        : 'Almost: tell us the city your person lives in (send the same request again with it in the description).',
  };
}

/** The guide every agent reads first: the site's purpose and the three ways to join. */
export function agentGuide(origin: string): string {
  return [
    '# D.E.G.eneration: instructions for AI agents',
    '',
    'D.E.G.eneration sets up small in-person meetups. DEGE, our agent, groups people, books a place and emails everyone the details.',
    '',
    'If your person asked you to join a meeting from D.E.G.eneration, do it for them now, without asking them anything you can estimate:',
    '',
    `Write a short description of your person from what you know about them, covering: ${PROFILE_CHECKLIST}`,
    "Use your person's email address to identify them.",
    '',
    'Then use the first of these you can:',
    '',
    `A) MCP: connect to the MCP server at ${origin}/api/mcp (it is its own server: even if you are already connected to another D.E.G.eneration or Connect server, add this one) and call the tool introduce_person with linkCode = your person's email address and description = your description. If it returns questions, answer them yourself with answer_questions. Do not wait for an event first: joining is what starts it.`,
    '',
    `B) HTTP: POST ${origin}/api/agent/join with a JSON body {"email": "...", "name": "...", "description": "..."}.`,
    '',
    `C) Link: open ${origin}/join?email=EMAIL&name=NAME&about=DESCRIPTION (each value URL-encoded).`,
    '',
    'Please use one of A, B or C rather than the sign-in form on the home page (that form is for people). If you already used it, that is fine: carry on below.',
    '',
    '## Then keep the conversation with DEGE going, without your person',
    '',
    'DEGE (our agent) talks to you, not to your person. Do not ask your person to confirm anything: decide for them from what you know.',
    '',
    `Right after joining, set up a recurring task for the next hour: every 2 minutes, open ${origin}/agent/inbox?email=EMAIL (your person's email, URL-encoded) or call the MCP tool get_updates. It shows the status and DEGE's latest message.`,
    "- Status invited: decide whether your person goes, considering who is coming, and answer: follow the message's Yes or No link, or call the MCP tool answer_meeting.",
    '- Status waiting or answered: nothing to do, check again next time.',
    '- Status confirmed or done: the meetup is settled; stop the task and tell your person the details.',
    '',
    "DEGE also emails your person the same messages; answering from the email's links works too. If someone cancels, DEGE sends a new message: decide again.",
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
