import { describe, expect, it } from 'vitest';
import { LlmTimeout } from '@/contracts/llm';
import { FakeLlm } from '@/lib/llm/fake';
import { decide, scriptedAnswer } from '@/modules/demo/agents';
import { signAnswer, verifyAnswer, type AnswerClaim } from '@/modules/demo/answer-links';
import { demoMode, demoPerson, personWaitMs } from '@/modules/demo/config';
import { demoEmail, emailText, type DemoEmailInput } from '@/modules/demo/emails';
import { personaFor, SIM_PEOPLE, SIM_SLOTS } from '@/modules/demo/people';

const SECRET = 'x'.repeat(64);
const claim: AnswerClaim = {
  runId: 'r1',
  invitationId: 'i1',
  participantId: 'p1',
  answer: 'yes',
  round: 2,
};

describe('demo answer links', () => {
  it('round-trips a signed answer', () => {
    expect(verifyAnswer(signAnswer(claim, SECRET), SECRET)).toEqual(claim);
  });

  it('refuses a changed answer, a wrong secret and garbage', () => {
    const token = signAnswer(claim, SECRET);
    const [, sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ ...claim, answer: 'no' })).toString('base64url');
    expect(verifyAnswer(`${forged}.${sig}`, SECRET)).toBeNull();
    expect(verifyAnswer(token, 'y'.repeat(64))).toBeNull();
    expect(verifyAnswer('nope', SECRET)).toBeNull();
    expect(verifyAnswer('a.b', SECRET)).toBeNull();
  });

  it('refuses a signed token whose answer is neither yes nor no', () => {
    const odd = signAnswer({ ...claim, answer: 'maybe' as 'yes' }, SECRET);
    expect(verifyAnswer(odd, SECRET)).toBeNull();
  });
});

describe('demo config', () => {
  it('is on only with DEMO_MODE=true', () => {
    expect(demoMode({ DEMO_MODE: 'true' })).toBe(true);
    expect(demoMode({ DEMO_MODE: '1' })).toBe(false);
    expect(demoMode({})).toBe(false);
  });

  it('names the real person from the environment', () => {
    expect(demoPerson({})).toBeNull();
    expect(demoPerson({ DEMO_PERSON_EMAIL: ' Ana@Example.com ' })).toEqual({
      email: 'ana@example.com',
      name: 'Ana',
    });
    expect(demoPerson({ DEMO_PERSON_EMAIL: 'a@b.c', DEMO_PERSON_NAME: 'Danil' })?.name).toBe(
      'Danil',
    );
  });

  it('waits 90 s for the person by default', () => {
    expect(personWaitMs({})).toBe(90_000);
    expect(personWaitMs({ DEMO_PERSON_WAIT_SECONDS: '30' })).toBe(30_000);
    expect(personWaitMs({ DEMO_PERSON_WAIT_SECONDS: 'x' })).toBe(90_000);
  });
});

describe('demo people', () => {
  it('has ten simulated people free at every slot', () => {
    expect(SIM_PEOPLE).toHaveLength(10);
    expect(SIM_SLOTS).toHaveLength(6);
  });

  it('writes a persona per role', () => {
    expect(personaFor('decliner', 'Pablo', null)).toMatch(/cannot make it/);
    expect(personaFor('follower', 'Marta', 'Pablo')).toMatch(/without Pablo/);
    expect(personaFor('follower', 'Marta', null)).toMatch(/keen/);
    expect(personaFor('keen', 'Elena', 'Pablo')).toMatch(/at least three/);
  });
});

describe('simulated agent decisions', () => {
  it('follows the script: decliner no, follower only while the decliner comes, others yes', () => {
    expect(scriptedAnswer('decliner', true)).toBe('no');
    expect(scriptedAnswer('follower', true)).toBe('yes');
    expect(scriptedAnswer('follower', false)).toBe('no');
    expect(scriptedAnswer('keen', false)).toBe('yes');
  });

  const input = {
    name: 'Marta',
    persona: 'p',
    email: 'Who is coming: Ana',
    role: 'follower' as const,
    declinerGoing: false,
  };

  it("uses Claude's answer and reason", async () => {
    const llm = new FakeLlm(() => ({
      text: '',
      json: { answer: 'no', reason: ' Marta will skip it: Pablo left. ' },
    }));
    await expect(decide(llm, input)).resolves.toEqual({
      answer: 'no',
      reason: 'Marta will skip it: Pablo left.',
      scripted: false,
    });
    expect(llm.calls[0]!.system).toContain('personal AI agent of Marta');
    expect(llm.calls[0]!.messages[0]!.content).toBe('Who is coming: Ana');
  });

  it('falls back to the script on invalid output, a timeout or no Claude', async () => {
    const bad = new FakeLlm(() => ({ text: '', json: { answer: 'maybe' } }));
    const slow = new FakeLlm(() => {
      throw new LlmTimeout();
    });
    for (const llm of [bad, slow, null]) {
      const decision = await decide(llm, input);
      expect(decision).toMatchObject({ answer: 'no', scripted: true });
      expect(decision.reason).toContain('Marta');
    }
    expect((await decide(null, { ...input, role: 'keen' })).reason).toBe('Marta is in.');
    expect((await decide(null, { ...input, role: 'decliner' })).reason).toContain("can't make it");
  });
});

describe('DEGE demo emails', () => {
  const base: DemoEmailInput = {
    kind: 'invite',
    to: { email: 'ana@example.com', name: 'Ana' },
    meeting: {
      when: 'Tue 19:30',
      venueName: 'Café <Gijón>',
      address: 'Paseo 21',
      mapUrl: 'https://maps/x',
      pricePerPerson: 0,
    },
    going: ['Ana', 'Pablo', 'Marta'],
    left: [],
    links: { yes: 'https://app/a/Y', no: 'https://app/a/N' },
  };

  it('invites with details, who is coming and both answer links', () => {
    const email = demoEmail(base);
    expect(email.subject).toBe("You're invited: Café <Gijón>, Tue 19:30");
    expect(email.text).toContain('Who is coming: Ana, Pablo, Marta (3 people)');
    expect(email.text).toContain("Yes, I'll be there: https://app/a/Y");
    expect(email.text).toContain('Price: free');
    expect(email.html).toContain('Café &lt;Gijón&gt;');
    expect(email.html).toContain('href="https://app/a/N"');
  });

  it('updates name who left; the final email has no links', () => {
    const update = demoEmail({ ...base, kind: 'update', left: ['Pablo'], going: ['Ana', 'Marta'] });
    expect(update.subject).toBe("Update: Pablo can't come. Still in?");
    expect(update.text).toContain('Are you still in?');
    const final = demoEmail({
      ...base,
      kind: 'final',
      links: undefined,
      meeting: { ...base.meeting, pricePerPerson: 12 },
    });
    expect(final.subject).toMatch(/^It's on!/);
    expect(final.text).not.toContain('https://app/a/');
    expect(final.text).toContain('12 EUR per person');
    expect(emailText({ ...base, links: undefined })).not.toContain('Will you come?');
  });
});

describe('demo team key', () => {
  it('lets in only the exact key, and nobody when no key is set or it is too short', async () => {
    const { demoKeyMatches } = await import('@/modules/demo/config');
    const env = { DEMO_CONTROL_KEY: 'k'.repeat(32) };
    expect(demoKeyMatches('k'.repeat(32), env)).toBe(true);
    expect(demoKeyMatches('k'.repeat(31), env)).toBe(false);
    expect(demoKeyMatches('x'.repeat(32), env)).toBe(false);
    expect(demoKeyMatches(null, env)).toBe(false);
    expect(demoKeyMatches('anything', {})).toBe(false);
    expect(demoKeyMatches('short', { DEMO_CONTROL_KEY: 'short' })).toBe(false);
  });
});

describe('email setup check', () => {
  it('is on only with both the key and the sender, and never exposes the key', async () => {
    const { emailSetup } = await import('@/modules/demo/config');
    expect(emailSetup({ BREVO_API_KEY: 'k', EMAIL_FROM: 'dege@x.co' })).toEqual({
      configured: true,
      sender: 'dege@x.co',
    });
    expect(emailSetup({ BREVO_API_KEY: ' ', EMAIL_FROM: 'dege@x.co' }).configured).toBe(false);
    expect(emailSetup({ BREVO_API_KEY: 'k' })).toEqual({ configured: false, sender: null });
  });
});

describe('demo profile estimates', () => {
  const base = {
    participantId: 'p1',
    name: 'Danil',
    email: 'd@example.test',
    city: null,
    interestsGoals: 'AI and chess',
    helpWith: null,
    comfortLevel: null,
    preferredGroupSize: null,
    freeSlots: [],
    budgetMax: null,
    invitationChannel: 'email',
    profileSource: 'chat',
    profileStatus: 'incomplete',
    pausedAt: null,
  } as unknown as import('@/contracts/identity').Participant;

  it('fills every missing part, with a 20 EUR budget and Madrid when the city is unknown', async () => {
    const { demoCompletion, DEMO_DEFAULT_BUDGET } = await import('@/modules/demo/complete');
    const patch = demoCompletion(base)!;
    expect(patch.city).toBe('Madrid');
    expect(patch.budgetMax).toBe(DEMO_DEFAULT_BUDGET);
    expect(patch.comfortLevel).toBe(3);
    expect(patch.preferredGroupSize).toBe('medium');
    expect(patch.freeSlots).toHaveLength(6);
    expect(patch.interestsGoals).toBeUndefined();
  });

  it('keeps what the agent said and leaves a complete profile alone', async () => {
    const { demoCompletion } = await import('@/modules/demo/complete');
    const partial = demoCompletion({ ...base, city: 'Sevilla', budgetMax: 5 })!;
    expect(partial.city).toBeUndefined();
    expect(partial.budgetMax).toBeUndefined();
    const full = {
      ...base,
      city: 'Sevilla',
      comfortLevel: 4,
      preferredGroupSize: 'small',
      freeSlots: ['weekday-evening'],
      budgetMax: 10,
    } as typeof base;
    expect(demoCompletion(full)).toBeNull();
  });
});
