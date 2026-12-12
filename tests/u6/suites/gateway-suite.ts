/**
 * Gateway service behaviour (FR3.2-FR3.5, FR8.3, NFR6, AC2.2.2-AC2.2.5), shared by the in-memory
 * unit run and the real-Postgres integration run.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { EventMap } from '@/contracts/events';
import { LlmTimeout, type LlmRequest, type LlmResponse } from '@/contracts/llm';
import { NotFound } from '@/lib/errors';
import { resetBus, subscribe } from '@/lib/events';
import { FakeLlm } from '@/lib/llm/fake';
import { ExtractionUnavailable } from '@/modules/agent-gateway/extract';
import { FOLLOW_UP_QUESTIONS } from '@/modules/agent-gateway/follow-ups';
import {
  InvalidLinkCode,
  UNUSED_CODE_MS,
  formatLinkCode,
} from '@/modules/agent-gateway/link-codes';
import { AgentGatewayService } from '@/modules/agent-gateway/service';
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

      claudeSays({ comfortLevel: 2, preferredGroupSize: 'small' });
      const half = await gateway.answer({
        linkCode,
        answers: [{ question: FOLLOW_UP_QUESTIONS.comfortLevel, answer: '2, small groups' }],
      });
      expect(half.questions).toEqual([
        FOLLOW_UP_QUESTIONS.freeSlots,
        FOLLOW_UP_QUESTIONS.budgetMax,
      ]);

      advance(2 * 60 * 60_000); // past the unused window: a used code stays valid for 24 h
      claudeSays({ freeSlots: ['weekend-morning'], budgetMax: 10 });
      const done = await gateway.answer({
        linkCode,
        answers: [{ question: FOLLOW_UP_QUESTIONS.budgetMax, answer: 'Saturday mornings, 10' }],
      });
      expect(done).toEqual({ status: 'complete', questions: [] });
      expect(await gateway.linkStatus(marta.participantId)).toBe('connected');
      expect(completed).toHaveLength(1);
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

    it('rejects an unused code after 30 minutes and a replaced code', async () => {
      const marta = await person();
      const old = await gateway.createLink(marta.participantId, 'muse');
      const current = await gateway.createLink(marta.participantId, 'muse');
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
  });
}
