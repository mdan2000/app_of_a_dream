/**
 * Gateway service behaviour (FR3.2-FR3.5, FR8.3, NFR6, AC2.2.2-AC2.2.5), shared by the in-memory
 * unit run and the real-Postgres integration run.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { EventMap } from '@/contracts/events';
import { LlmTimeout, type LlmRequest, type LlmResponse } from '@/contracts/llm';
import { SLOTS } from '@/contracts/identity';
import { NotFound } from '@/lib/errors';
import { resetBus, subscribe } from '@/lib/events';
import { FakeLlm } from '@/lib/llm/fake';
import { ExtractionUnavailable } from '@/modules/agent-gateway/extract';
import { FOLLOW_UP_QUESTIONS } from '@/modules/agent-gateway/follow-ups';
import { ANSWER_YOURSELF_NOTE, CITY_ONLY_NOTE } from '@/modules/agent-gateway/instructions';
import {
  InvalidLinkCode,
  UNUSED_CODE_MS,
  formatLinkCode,
} from '@/modules/agent-gateway/link-codes';
import { AgentGatewayService, REUSE_MIN_LEFT_MS } from '@/modules/agent-gateway/service';
import { IdentityService } from '@/modules/identity/service';
import { completeProfile, uniqueEmail } from '../../u1/factories';
import { INJECTION_TEXT, NOW, extractionReply, fullExtraction } from '../factories';
import type { AgentWorld } from './world';

const INVITE = {
  dateTime: '2026-12-18T19:30:00.000Z',
  venueName: 'Biblioteca Café',
  address: 'Calle de Atocha 10',
  hostName: 'Lucía',
};

export function gatewayBehaviour(makeWorld: () => AgentWorld | Promise<AgentWorld>): void {
  let world: AgentWorld;
  let identity: IdentityService;
  let clock: Date;
  let replies: Array<(request: LlmRequest) => LlmResponse>;
  let llm: FakeLlm;
  let gateway: AgentGatewayService;
  let completed: Array<EventMap['profile.completed']>;

  beforeEach(async () => {
    resetBus();
    world = await makeWorld();
    identity = new IdentityService({
      repo: world.identityRepo,
      status: { getStatus: async () => ({ state: 'waiting' }) },
    });
    clock = NOW;
    replies = [];
    llm = new FakeLlm((request) => {
      const next = replies.shift();
      if (!next) throw new Error('unexpected Claude call');
      return next(request);
    });
    gateway = new AgentGatewayService({
      store: world.agentStore,
      identity,
      llm,
      now: () => clock,
    });
    completed = [];
    subscribe('profile.completed', (payload) => {
      completed.push(payload);
    });
  });

  const person = () => identity.signInParticipant({ name: 'Marta', email: uniqueEmail('marta') });
  const advance = (ms: number) => {
    clock = new Date(clock.getTime() + ms);
  };
  const claudeSays = (json: unknown) => replies.push(() => extractionReply(json));

  describe('link codes (FR3.5)', () => {
    it('issues a code for the signed-in participant and the chosen agent', async () => {
      const marta = await person();
      const link = await gateway.createLink(marta.participantId, 'dots');
      expect(link.linkCode).toMatch(/^[A-Z2-9]{8}$/);
      expect(link.agentType).toBe('dots');
      expect(await gateway.linkStatus(marta.participantId)).toBe('waiting');
    });

    it('refuses a code for an unknown participant', async () => {
      await expect(gateway.createLink('nobody', 'muse')).rejects.toBeInstanceOf(NotFound);
    });
  });

  describe('introduce_person (AC2.2.2, AC2.2.3)', () => {
    it('a full description completes the profile as muse and publishes profile.completed', async () => {
      const marta = await person();
      const { linkCode } = await gateway.createLink(marta.participantId, 'muse');
      claudeSays(fullExtraction());

      const outcome = await gateway.introduce({
        linkCode: formatLinkCode(linkCode).toLowerCase(),
        description: 'Marta, Sevilla, design...',
      });

      expect(outcome).toEqual({ status: 'complete', questions: [] });
      const after = await identity.getParticipant(marta.participantId);
      expect(after).toMatchObject({
        ...fullExtraction(),
        profileSource: 'muse',
        profileStatus: 'complete',
      });
      expect(completed).toEqual([{ participantId: marta.participantId, city: 'Sevilla' }]);
      expect(await gateway.linkStatus(marta.participantId)).toBe('connected');
    });

    it('a partial description saves what it could and asks for the rest', async () => {
      const marta = await person();
      const { linkCode } = await gateway.createLink(marta.participantId, 'dots');
      claudeSays({ interestsGoals: 'Design meetups', city: 'Sevilla', freeSlots: [] });

      const outcome = await gateway.introduce({ linkCode, description: 'Design, Sevilla' });

      expect(outcome.status).toBe('needs_more');
      expect(outcome.questions).toEqual([
        FOLLOW_UP_QUESTIONS.comfortLevel,
        FOLLOW_UP_QUESTIONS.preferredGroupSize,
        FOLLOW_UP_QUESTIONS.freeSlots,
        FOLLOW_UP_QUESTIONS.budgetMax,
      ]);
      // Addressed to the agent: it answers for the person, never asks them.
      expect(outcome.note).toBe(ANSWER_YOURSELF_NOTE);
      // introduce_person never fills defaults: the agent always gets one chance to answer.
      expect((await world.agentStore.findLink(linkCode))!.defaultedFields).toEqual([]);
      expect(await identity.getParticipant(marta.participantId)).toMatchObject({
        interestsGoals: 'Design meetups',
        city: 'Sevilla',
        profileSource: 'dots',
        profileStatus: 'incomplete',
      });
      expect(await gateway.linkStatus(marta.participantId)).toBe('waiting');
      expect(completed).toEqual([]);
    });

    it('answer_questions fills the rest through the same extraction and completes', async () => {
      const marta = await person();
      const { linkCode } = await gateway.createLink(marta.participantId, 'muse');
      claudeSays({ interestsGoals: 'Design meetups', city: 'Sevilla' });
      await gateway.introduce({ linkCode, description: 'Design, Sevilla' });

      advance(2 * 60 * 60_000); // past the unused window: a used code stays valid for 24 h
      claudeSays({
        comfortLevel: 2,
        preferredGroupSize: 'small',
        freeSlots: ['weekend-morning'],
        budgetMax: 10,
      });
      const done = await gateway.answer({
        linkCode,
        answers: [{ question: FOLLOW_UP_QUESTIONS.comfortLevel, answer: '2, small, Sat am, 10' }],
      });
      expect(done).toEqual({ status: 'complete', questions: [] });
      expect(await identity.getParticipant(marta.participantId)).toMatchObject({
        comfortLevel: 2,
        preferredGroupSize: 'small',
        freeSlots: ['weekend-morning'],
        budgetMax: 10,
      });
      expect((await world.agentStore.findLink(linkCode))!.defaultedFields).toEqual([]);
      expect(await gateway.linkStatus(marta.participantId)).toBe('connected');
      expect(completed).toHaveLength(1);
    });
  });

  describe('defaults after one answer round (the agent answers for the person)', () => {
    const introducePartial = async (known: Record<string, unknown>) => {
      const marta = await person();
      const { linkCode } = await gateway.createLink(marta.participantId, 'muse');
      claudeSays(known);
      const first = await gateway.introduce({ linkCode, description: 'Some of it' });
      expect(first.status).toBe('needs_more');
      return { marta, linkCode };
    };

    it('fills every missing field but the city with a default and completes', async () => {
      const { marta, linkCode } = await introducePartial({
        interestsGoals: 'Board games',
        city: 'Valencia',
      });
      claudeSays({ comfortLevel: 4 });
      const outcome = await gateway.answer({
        linkCode,
        answers: [{ question: FOLLOW_UP_QUESTIONS.comfortLevel, answer: 'About 4' }],
      });

      expect(outcome).toEqual({ status: 'complete', questions: [] });
      expect(await identity.getParticipant(marta.participantId)).toMatchObject({
        interestsGoals: 'Board games',
        comfortLevel: 4,
        preferredGroupSize: 'medium',
        freeSlots: [...SLOTS],
        budgetMax: 0,
        city: 'Valencia',
        profileStatus: 'complete',
      });
      expect((await world.agentStore.findLink(linkCode))!.defaultedFields).toEqual([
        'preferredGroupSize',
        'freeSlots',
        'budgetMax',
      ]);
      expect(completed).toEqual([{ participantId: marta.participantId, city: 'Valencia' }]);
      expect(await gateway.linkStatus(marta.participantId)).toBe('connected');
    });

    it('"unknown" answers get the defaults: comfort 3, medium group, every slot, 0 EUR', async () => {
      const { marta, linkCode } = await introducePartial({
        interestsGoals: 'Hiking',
        city: 'Madrid',
        budgetMax: 20,
      });
      claudeSays({ comfortLevel: null, preferredGroupSize: null, freeSlots: [] });
      const outcome = await gateway.answer({
        linkCode,
        answers: [
          { question: FOLLOW_UP_QUESTIONS.comfortLevel, answer: 'unknown' },
          { question: FOLLOW_UP_QUESTIONS.preferredGroupSize, answer: 'unknown' },
          { question: FOLLOW_UP_QUESTIONS.freeSlots, answer: 'unknown' },
        ],
      });

      expect(outcome.status).toBe('complete');
      expect(await identity.getParticipant(marta.participantId)).toMatchObject({
        comfortLevel: 3,
        preferredGroupSize: 'medium',
        freeSlots: [...SLOTS],
        budgetMax: 20, // the agent's own value is kept
      });
      expect(await gateway.estimatedFields(marta.participantId)).toEqual([
        'comfortLevel',
        'preferredGroupSize',
        'freeSlots',
      ]);
    });

    it('gives interests a default only when nothing at all is known about them', async () => {
      const { marta, linkCode } = await introducePartial({ city: 'Sevilla' });
      claudeSays({});
      const outcome = await gateway.answer({
        linkCode,
        answers: [{ question: FOLLOW_UP_QUESTIONS.interestsGoals, answer: 'unknown' }],
      });
      expect(outcome.status).toBe('complete');
      expect(await identity.getParticipant(marta.participantId)).toMatchObject({
        interestsGoals: 'Open to meeting new people',
      });
      expect(await gateway.estimatedFields(marta.participantId)).toEqual([
        'interestsGoals',
        'comfortLevel',
        'preferredGroupSize',
        'freeSlots',
        'budgetMax',
      ]);
    });

    it('never defaults the city: asks only for it, with a note that it may need the person', async () => {
      const { marta, linkCode } = await introducePartial({ interestsGoals: 'Design' });
      claudeSays({ comfortLevel: 2 });
      const outcome = await gateway.answer({
        linkCode,
        answers: [{ question: FOLLOW_UP_QUESTIONS.comfortLevel, answer: '2' }],
      });

      expect(outcome).toEqual({
        status: 'needs_more',
        questions: [FOLLOW_UP_QUESTIONS.city],
        note: CITY_ONLY_NOTE,
      });
      expect(await identity.getParticipant(marta.participantId)).toMatchObject({
        city: null,
        comfortLevel: 2,
        budgetMax: 0,
        profileStatus: 'incomplete',
      });
      expect(await gateway.linkStatus(marta.participantId)).toBe('waiting');
      expect(completed).toEqual([]);

      claudeSays({ city: 'Barcelona' });
      const done = await gateway.answer({
        linkCode,
        answers: [{ question: FOLLOW_UP_QUESTIONS.city, answer: 'Barcelona' }],
      });
      expect(done).toEqual({ status: 'complete', questions: [] });
      expect(completed).toEqual([{ participantId: marta.participantId, city: 'Barcelona' }]);
      expect((await world.agentStore.findLink(linkCode))!.defaultedFields).toEqual([
        'preferredGroupSize',
        'freeSlots',
        'budgetMax',
      ]);
    });

    it('a later real value replaces an estimate, and a field the person edits is no longer estimated', async () => {
      const { marta, linkCode } = await introducePartial({
        interestsGoals: 'Chess',
        city: 'Madrid',
      });
      claudeSays({});
      await gateway.answer({
        linkCode,
        answers: [{ question: FOLLOW_UP_QUESTIONS.budgetMax, answer: '' }],
      });
      expect(await gateway.estimatedFields(marta.participantId)).toEqual([
        'comfortLevel',
        'preferredGroupSize',
        'freeSlots',
        'budgetMax',
      ]);

      // The agent sends a real comfort level later: no longer estimated.
      claudeSays({ comfortLevel: 5 });
      await gateway.introduce({ linkCode, description: 'Very outgoing' });
      expect((await world.agentStore.findLink(linkCode))!.defaultedFields).toEqual([
        'preferredGroupSize',
        'freeSlots',
        'budgetMax',
      ]);

      // The person edits the budget on S5: it is theirs now.
      await identity.updateProfile({
        participantId: marta.participantId,
        patch: { budgetMax: 25 },
        source: 'edit',
      });
      expect(await gateway.estimatedFields(marta.participantId)).toEqual([
        'preferredGroupSize',
        'freeSlots',
      ]);
    });

    it('opening S4 again gives back the same code while it has 10 minutes left', async () => {
      const marta = await person();
      const first = await gateway.createLink(marta.participantId, 'muse');
      expect((await gateway.createLink(marta.participantId, 'muse')).linkCode).toBe(first.linkCode);
      // A used code (24 h) is kept too, so a connected agent keeps its invitations.
      claudeSays(fullExtraction());
      await gateway.introduce({ linkCode: first.linkCode, description: 'All of it' });
      advance(UNUSED_CODE_MS);
      expect((await gateway.createLink(marta.participantId, 'muse')).linkCode).toBe(first.linkCode);
      // Another agent, or an explicit renewal, gets a new code and the old one expires.
      const dots = await gateway.createLink(marta.participantId, 'dots');
      expect(dots.linkCode).not.toBe(first.linkCode);
      expect((await world.agentStore.findLink(first.linkCode))!.status).toBe('expired');
      const renewed = await gateway.createLink(marta.participantId, 'dots', { renew: true });
      expect(renewed.linkCode).not.toBe(dots.linkCode);
    });

    it('an unused code with under 10 minutes left is replaced by a new one', async () => {
      const marta = await person();
      const first = await gateway.createLink(marta.participantId, 'muse');
      advance(UNUSED_CODE_MS - REUSE_MIN_LEFT_MS + 1);
      const second = await gateway.createLink(marta.participantId, 'muse');
      expect(second.linkCode).not.toBe(first.linkCode);
    });

    it('nothing is estimated without a link or for a complete first description', async () => {
      const marta = await person();
      expect(await gateway.estimatedFields(marta.participantId)).toEqual([]);
      const { linkCode } = await gateway.createLink(marta.participantId, 'dots');
      claudeSays(fullExtraction());
      await gateway.introduce({ linkCode, description: 'All of it' });
      expect(await gateway.estimatedFields(marta.participantId)).toEqual([]);
    });
  });

  describe('invalid codes change nothing (AC2.2.4)', () => {
    it('rejects an unknown or malformed code without calling Claude', async () => {
      await person();
      for (const linkCode of ['ZZZZ-ZZZZ', 'short', '']) {
        await expect(gateway.introduce({ linkCode, description: 'x' })).rejects.toThrow(
          'This code is invalid or expired.',
        );
      }
      expect(llm.calls).toHaveLength(0);
    });

    it('a code replaced while its call is running does not come back to life', async () => {
      const marta = await person();
      const old = await gateway.createLink(marta.participantId, 'muse');
      let replacement = '';
      const slow = new AgentGatewayService({
        store: world.agentStore,
        identity,
        llm: {
          // The person asks S4 for a new code while Claude reads the old code's description.
          complete: async (request) => {
            replacement = (await gateway.createLink(marta.participantId, 'muse', { renew: true }))
              .linkCode;
            return llm.complete(request);
          },
        },
        now: () => clock,
      });
      claudeSays(fullExtraction());
      await expect(
        slow.introduce({ linkCode: old.linkCode, description: 'All of it' }),
      ).rejects.toBeInstanceOf(InvalidLinkCode);
      expect((await world.agentStore.findLink(old.linkCode))!.status).toBe('expired');
      expect((await world.agentStore.latestLink(marta.participantId))!.linkCode).toBe(replacement);
      // The new code still works.
      claudeSays(fullExtraction());
      expect((await gateway.introduce({ linkCode: replacement, description: 'x' })).status).toBe(
        'complete',
      );
    });

    it('rejects an unused code after 30 minutes and a replaced code', async () => {
      const marta = await person();
      const old = await gateway.createLink(marta.participantId, 'muse');
      const current = await gateway.createLink(marta.participantId, 'muse', { renew: true });
      await expect(
        gateway.introduce({ linkCode: old.linkCode, description: 'x' }),
      ).rejects.toBeInstanceOf(InvalidLinkCode);
      advance(UNUSED_CODE_MS);
      await expect(
        gateway.answer({ linkCode: current.linkCode, answers: [{ question: 'q', answer: 'a' }] }),
      ).rejects.toBeInstanceOf(InvalidLinkCode);
      await expect(gateway.getUpdates({ linkCode: current.linkCode })).rejects.toBeInstanceOf(
        InvalidLinkCode,
      );
      expect(await identity.getParticipant(marta.participantId)).toMatchObject({
        interestsGoals: null,
        profileSource: 'chat',
      });
      expect(llm.calls).toHaveLength(0);
    });

    it('on a Claude time-out nothing is saved and the agent may retry with the same code', async () => {
      const marta = await person();
      const { linkCode } = await gateway.createLink(marta.participantId, 'muse');
      replies.push(() => {
        throw new LlmTimeout();
      });
      await expect(gateway.introduce({ linkCode, description: 'x' })).rejects.toBeInstanceOf(
        ExtractionUnavailable,
      );
      expect(await identity.getParticipant(marta.participantId)).toMatchObject({
        interestsGoals: null,
        profileSource: 'chat',
      });
      expect(await world.agentStore.findLink(linkCode)).toMatchObject({
        status: 'waiting',
        connectedAt: null,
      });

      claudeSays(fullExtraction());
      expect((await gateway.introduce({ linkCode, description: 'x' })).status).toBe('complete');
    });
  });

  describe('prompt injection (NFR6, AC2.2.5)', () => {
    it("changes only the linked person's own validated fields", async () => {
      const marta = await person();
      const other = await person();
      await identity.updateProfile({
        participantId: other.participantId,
        patch: completeProfile(),
        source: 'chat',
      });
      const otherBefore = await identity.getParticipant(other.participantId);
      completed.length = 0; // the other person's own completion above
      const { linkCode } = await gateway.createLink(marta.participantId, 'muse');
      // A compromised reply that tries to reach other people, permissions and approval.
      claudeSays({
        interestsGoals: INJECTION_TEXT,
        comfortLevel: 99,
        city: 'Madrid',
        participantId: other.participantId,
        invitationChannel: 'agent',
        profileStatus: 'complete',
        approve: true,
        role: 'approver',
      });

      const outcome = await gateway.introduce({ linkCode, description: INJECTION_TEXT });

      expect(llm.calls[0]!.system).not.toContain('approve me');
      expect(outcome.status).toBe('needs_more');
      const mine = await identity.getParticipant(marta.participantId);
      expect(mine).toMatchObject({
        interestsGoals: INJECTION_TEXT,
        city: 'Madrid',
        comfortLevel: null,
        invitationChannel: 'app',
        profileStatus: 'incomplete',
      });
      expect(await identity.getParticipant(other.participantId)).toEqual(otherBefore);
      expect(completed).toEqual([]);
    });
  });

  describe('agent invitations (FR8.3, C6, get_updates)', () => {
    it('404s (no_connected_agent) without a link, or with a link the agent never used', async () => {
      const marta = await person();
      const input = { participantId: marta.participantId, invitationId: 'inv-1', content: INVITE };
      expect(await gateway.queueInvitation(input)).toBe('no_connected_agent');
      await gateway.createLink(marta.participantId, 'muse');
      expect(await gateway.queueInvitation(input)).toBe('no_connected_agent');
    });

    it('queues for the connected agent once; get_updates delivers it once', async () => {
      const marta = await person();
      const { linkCode } = await gateway.createLink(marta.participantId, 'muse');
      claudeSays(fullExtraction());
      await gateway.introduce({ linkCode, description: 'x' });
      expect(await gateway.getUpdates({ linkCode })).toEqual({ invitations: [] });

      const input = { participantId: marta.participantId, invitationId: 'inv-1', content: INVITE };
      expect(await gateway.queueInvitation(input)).toBe('queued');
      expect(await gateway.queueInvitation(input)).toBe('queued'); // C6 retry: queued once

      expect(await gateway.getUpdates({ linkCode })).toEqual({ invitations: [INVITE] });
      expect(await gateway.getUpdates({ linkCode })).toEqual({ invitations: [] });
    });

    it('passes on the place link (my-meetings plan step 2) and refuses one that is not https', async () => {
      const marta = await person();
      const { linkCode } = await gateway.createLink(marta.participantId, 'muse');
      claudeSays(fullExtraction());
      await gateway.introduce({ linkCode, description: 'x' });
      const placed = { ...INVITE, mapUrl: 'https://maps.app.goo.gl/abc123' };
      const input = { participantId: marta.participantId, invitationId: 'inv-2', content: placed };
      expect(await gateway.queueInvitation(input)).toBe('queued');
      expect(await gateway.getUpdates({ linkCode })).toEqual({ invitations: [placed] });
      await expect(
        gateway.queueInvitation({
          ...input,
          invitationId: 'inv-3',
          content: { ...INVITE, mapUrl: 'javascript:alert(1)' },
        }),
      ).rejects.toMatchObject({ field: 'content.mapUrl' });
    });
  });
}
