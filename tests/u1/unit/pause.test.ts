/** Fairness plan step 8: "Looking for meetings / Taking a break" in Identity. */
import { beforeEach, describe, expect, it } from 'vitest';
import { NotFound, ValidationError } from '@/lib/errors';
import { resetBus } from '@/lib/events';
import { IdentityService } from '@/modules/identity/service';
import { MemoryIdentityRepository } from '../fakes/memory-identity-repo';

let repo: MemoryIdentityRepository;
let identity: IdentityService;
const NOW = new Date('2026-12-11T10:00:00Z');

beforeEach(() => {
  resetBus();
  repo = new MemoryIdentityRepository();
  identity = new IdentityService({
    repo,
    status: { getStatus: async () => ({ state: 'waiting' }) },
    now: () => NOW,
  });
});

describe('taking a break (fairness plan step 8)', () => {
  it('starts as looking, pauses with the time, and looks again at once', async () => {
    const p = await identity.signInParticipant({ name: 'Rafa', email: 'rafa@example.org' });
    expect(p.pausedAt).toBeNull();
    expect((await identity.setPaused(p.participantId, true)).pausedAt).toEqual(NOW);
    expect((await identity.getParticipant(p.participantId)).pausedAt).toEqual(NOW);
    // Pausing again keeps the first time.
    expect((await identity.setPaused(p.participantId, true)).pausedAt).toEqual(NOW);
    expect((await identity.setPaused(p.participantId, false)).pausedAt).toBeNull();
  });

  it('refuses an unknown person', async () => {
    await expect(identity.setPaused('nobody', true)).rejects.toBeInstanceOf(NotFound);
  });

  it('a profile update (chat, edit or agent) can never change it', async () => {
    const p = await identity.signInParticipant({ name: 'Rafa', email: 'rafa@example.org' });
    for (const source of ['agent', 'chat', 'edit'] as const) {
      for (const patch of [{ pausedAt: NOW }, { paused: true }, { pausedAt: null }]) {
        await expect(
          identity.updateProfile({
            participantId: p.participantId,
            patch: patch as never,
            source,
            agentType: source === 'agent' ? 'muse' : undefined,
          }),
        ).rejects.toBeInstanceOf(ValidationError);
      }
    }
    expect((await identity.getParticipant(p.participantId)).pausedAt).toBeNull();
  });
});
