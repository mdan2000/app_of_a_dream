/**
 * Identity behaviour (C2, BR1.1-BR1.11), shared by the real-Postgres integration run
 * (tests/u1/integration/identity.test.ts) and the in-memory unit run.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { EventMap } from '@/contracts/events';
import type { Status } from '@/contracts/status';
import { resetBus, subscribe } from '@/lib/events';
import { Forbidden, NotFound, ValidationError } from '@/lib/errors';
import type { IdentityRepository } from '@/modules/identity/repository';
import { IdentityService } from '@/modules/identity/service';
import { TEST_APPROVER, completeProfile, hashForTest, uniqueEmail } from '../factories';

export interface IdentityHarness {
  repo(): IdentityRepository;
  addApprover(email: string, passwordHash: string): Promise<void>;
}

export function identityBehaviour(harness: IdentityHarness): void {
  let repo: IdentityRepository;
  let status: Status;
  let service: IdentityService;
  let completed: Array<EventMap['profile.completed']>;

  beforeEach(() => {
    resetBus();
    repo = harness.repo();
    status = { state: 'waiting' };
    service = new IdentityService({ repo, status: { getStatus: async () => status } });
    completed = [];
    subscribe('profile.completed', (payload) => {
      completed.push(payload);
    });
  });

  describe('BR1.1 / BR1.3 participant sign-in', () => {
    it('creates a participant for a new email and routes to S2', async () => {
      const p = await service.signInParticipant({ name: ' Rafael ', email: ' Rafa@Example.com ' });
      expect(p).toMatchObject({
        name: 'Rafael',
        email: 'rafa@example.com',
        profileStatus: 'incomplete',
      });
      expect(await service.routeFor(p)).toBe('/connect');
    });

    it('resumes the same participant for a returning email', async () => {
      const first = await service.signInParticipant({ name: 'Rafael', email: 'rafa@example.com' });
      const again = await service.signInParticipant({ name: 'Rafa', email: 'RAFA@example.com' });
      expect(again.participantId).toBe(first.participantId);
    });

    it.each([
      [{ name: '   ', email: 'a@example.com' }, 'name'],
      [{ name: 'x'.repeat(81), email: 'a@example.com' }, 'name'],
      [{ name: 'Ana', email: 'not-an-email' }, 'email'],
    ])('rejects %j naming the field', async (input, field) => {
      const error = await service.signInParticipant(input).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ValidationError);
      expect((error as ValidationError).field).toBe(field);
    });
  });

  describe('BR1.2 resume routing (first matching condition)', () => {
    it('(1) invited -> S6 before anything else', async () => {
      const p = await service.signInParticipant({ name: 'A', email: uniqueEmail() });
      await service.updateProfile({
        participantId: p.participantId,
        patch: completeProfile(),
        source: 'chat',
      });
      status = { state: 'invited', invitationId: 'inv-1' };
      const resumed = await service.signInParticipant({ name: 'A', email: p.email });
      expect(await service.routeFor(resumed)).toBe('/invitation/inv-1');
    });

    it('(2) complete -> S5', async () => {
      const p = await service.signInParticipant({ name: 'A', email: uniqueEmail() });
      const updated = await service.updateProfile({
        participantId: p.participantId,
        patch: completeProfile(),
        source: 'chat',
      });
      expect(await service.routeFor(updated)).toBe('/me');
    });

    it('(3) agent-sourced -> S4', async () => {
      const p = await service.signInParticipant({ name: 'A', email: uniqueEmail() });
      const updated = await service.updateProfile({
        participantId: p.participantId,
        patch: { interestsGoals: 'hiking' },
        source: 'agent',
        agentType: 'muse',
      });
      expect(await service.routeFor(updated)).toBe('/connect/agent');
    });

    it('(4) some profile field set -> S3, (5) otherwise -> S2', async () => {
      const p = await service.signInParticipant({ name: 'A', email: uniqueEmail() });
      expect(await service.routeFor(p)).toBe('/connect');
      const updated = await service.updateProfile({
        participantId: p.participantId,
        patch: { budgetMax: 15 },
        source: 'chat',
      });
      expect(await service.routeFor(updated)).toBe('/chat');
    });
  });

  describe('BR1.5 / BR1.11 approver access and lookups', () => {
    beforeEach(async () => {
      await harness.addApprover(TEST_APPROVER.email, await hashForTest(TEST_APPROVER.password));
    });

    it('gives an approver session for the right password', async () => {
      expect(await service.verifyApprover({ ...TEST_APPROVER, email: 'ANA@team.test' })).toEqual({
        role: 'approver',
        email: TEST_APPROVER.email,
      });
    });

    it('answers the same "denied" for a wrong password and an unknown email', async () => {
      expect(await service.verifyApprover({ email: TEST_APPROVER.email, password: 'wrong' })).toBe(
        'denied',
      );
      expect(await service.verifyApprover({ email: 'nobody@team.test', password: 'x' })).toBe(
        'denied',
      );
    });

    it('getParticipant throws NotFound for an unknown id', async () => {
      await expect(service.getParticipant('missing-id')).rejects.toBeInstanceOf(NotFound);
    });

    it('requireApprover throws Forbidden for no session or a participant session', () => {
      expect(() => service.requireApprover(null)).toThrow(Forbidden);
      expect(() =>
        service.requireApprover({ subjectId: 'p1', role: 'participant', issuedAt: Date.now() }),
      ).toThrow(Forbidden);
      expect(
        service.requireApprover({
          subjectId: 'ana@team.test',
          role: 'approver',
          issuedAt: Date.now(),
        }),
      ).toEqual({ role: 'approver', email: 'ana@team.test' });
    });
  });

  describe('BR1.8 completion and profile.completed', () => {
    it('becomes complete with all parts and publishes once on becoming eligible', async () => {
      const p = await service.signInParticipant({ name: 'A', email: uniqueEmail() });
      const updated = await service.updateProfile({
        participantId: p.participantId,
        patch: completeProfile(),
        source: 'chat',
      });
      expect(updated.profileStatus).toBe('complete');
      expect(completed).toEqual([{ participantId: p.participantId, city: 'Madrid' }]);
      await service.updateProfile({
        participantId: p.participantId,
        patch: { budgetMax: 20 },
        source: 'edit',
      });
      expect(completed).toHaveLength(1);
    });

    it('city Other -> complete but no event; Other -> Madrid publishes', async () => {
      const p = await service.signInParticipant({ name: 'A', email: uniqueEmail() });
      const other = await service.updateProfile({
        participantId: p.participantId,
        patch: completeProfile({ city: 'Other' }),
        source: 'chat',
      });
      expect(other.profileStatus).toBe('complete');
      expect(completed).toHaveLength(0);
      await service.updateProfile({
        participantId: p.participantId,
        patch: { city: 'Madrid' },
        source: 'edit',
      });
      expect(completed).toEqual([{ participantId: p.participantId, city: 'Madrid' }]);
    });

    it('a complete profile that moves to another demo city publishes for the new city', async () => {
      const p = await service.signInParticipant({ name: 'A', email: uniqueEmail() });
      await service.updateProfile({
        participantId: p.participantId,
        patch: completeProfile(),
        source: 'chat',
      });
      await service.updateProfile({
        participantId: p.participantId,
        patch: { city: 'Barcelona' },
        source: 'edit',
      });
      expect(completed).toEqual([
        { participantId: p.participantId, city: 'Madrid' },
        { participantId: p.participantId, city: 'Barcelona' },
      ]);
      // Same city again, or out of the demo cities: nothing new.
      await service.updateProfile({
        participantId: p.participantId,
        patch: { city: 'Barcelona' },
        source: 'edit',
      });
      await service.updateProfile({
        participantId: p.participantId,
        patch: { city: 'Other' },
        source: 'edit',
      });
      expect(completed).toHaveLength(2);
    });

    it('removing a part makes it incomplete with no event', async () => {
      const p = await service.signInParticipant({ name: 'A', email: uniqueEmail() });
      await service.updateProfile({
        participantId: p.participantId,
        patch: completeProfile(),
        source: 'chat',
      });
      completed.length = 0;
      const removed = await service.updateProfile({
        participantId: p.participantId,
        patch: { freeSlots: [] },
        source: 'edit',
      });
      expect(removed.profileStatus).toBe('incomplete');
      expect(completed).toHaveLength(0);
    });

    it('updateProfile throws NotFound for an unknown participant', async () => {
      await expect(
        service.updateProfile({ participantId: 'nope', patch: { budgetMax: 1 }, source: 'chat' }),
      ).rejects.toBeInstanceOf(NotFound);
    });
  });

  describe('BR1.9 channel and source', () => {
    it('rejects the agent channel for a chat-sourced profile', async () => {
      const p = await service.signInParticipant({ name: 'A', email: uniqueEmail() });
      const error = await service
        .updateProfile({
          participantId: p.participantId,
          patch: { invitationChannel: 'agent' },
          source: 'chat',
        })
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ValidationError);
      expect((error as ValidationError).message).toBe(
        'Invitations through an agent need a connected agent',
      );
    });

    it('maps the source on the first write only, and edit never changes it', async () => {
      const p = await service.signInParticipant({ name: 'A', email: uniqueEmail() });
      const first = await service.updateProfile({
        participantId: p.participantId,
        patch: { interestsGoals: 'x' },
        source: 'agent',
        agentType: 'dots',
      });
      expect(first.profileSource).toBe('dots');
      const later = await service.updateProfile({
        participantId: p.participantId,
        patch: { budgetMax: 5, invitationChannel: 'agent' },
        source: 'chat',
      });
      expect(later.profileSource).toBe('dots');
      expect(later.invitationChannel).toBe('agent');

      const q = await service.signInParticipant({ name: 'B', email: uniqueEmail() });
      const edited = await service.updateProfile({
        participantId: q.participantId,
        patch: { budgetMax: 5 },
        source: 'edit',
      });
      expect(edited.profileSource).toBe('chat');
      const imported = await service.signInParticipant({ name: 'C', email: uniqueEmail() });
      expect(
        (
          await service.updateProfile({
            participantId: imported.participantId,
            patch: { budgetMax: 5 },
            source: 'import',
          })
        ).profileSource,
      ).toBe('import');
    });
  });

  describe('BR1.10 listEligible', () => {
    it('returns complete profiles in that city only', async () => {
      const a = await service.signInParticipant({ name: 'A', email: uniqueEmail() });
      const b = await service.signInParticipant({ name: 'B', email: uniqueEmail() });
      const c = await service.signInParticipant({ name: 'C', email: uniqueEmail() });
      await service.updateProfile({
        participantId: a.participantId,
        patch: completeProfile(),
        source: 'chat',
      });
      await service.updateProfile({
        participantId: b.participantId,
        patch: completeProfile({ city: 'Sevilla' }),
        source: 'chat',
      });
      await service.updateProfile({
        participantId: c.participantId,
        patch: { city: 'Madrid' },
        source: 'chat',
      });
      const madrid = await service.listEligible('Madrid');
      expect(madrid.map((p) => p.participantId)).toEqual([a.participantId]);
    });

    it('returns [] for an unknown city', async () => {
      expect(await service.listEligible('Paris' as never)).toEqual([]);
    });
  });
}
