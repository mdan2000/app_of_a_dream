/**
 * Review fixes for automatic rounds:
 *  - the round started by `profile.completed` runs through the background runner, so the request
 *    that saved the profile does not wait for it (it used to run inside 10-30 s routes);
 *  - a trigger that finds a round already running asks it to run once more instead of being lost.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RunInBackground } from '@/lib/background';
import { resetBus } from '@/lib/events';
import { FakeLlm } from '@/lib/llm/fake';
import { IdentityService } from '@/modules/identity/service';
import { ClaudeGrouper } from '@/modules/matching/claude-grouper';
import type { MemoryMatchingStore } from '../fakes/memory-matching-store';
import { matchingConfig } from '@/modules/matching/config';
import { RoundService } from '@/modules/matching/round-service';
import { MatchingTriggers } from '@/modules/matching/triggers';
import { uniqueEmail } from '../../u1/factories';
import { FRIDAY, simulatedPerson } from '../factories';
import { memoryMatchingWorld } from '../fakes/memory-matching-world';

let world: ReturnType<typeof memoryMatchingWorld>;
let identity: IdentityService;

beforeEach(async () => {
  resetBus();
  world = memoryMatchingWorld();
  identity = new IdentityService({
    repo: world.identityRepo,
    status: { getStatus: async () => ({ state: 'waiting' }) },
  });
  await world.addVenue({
    city: 'Madrid',
    name: 'Free',
    address: 'Calle 1',
    hostName: 'Lola',
    pricePerPerson: 0,
  });
});

const people = async (count: number) => {
  for (let i = 0; i < count; i += 1) {
    await world.addParticipant(simulatedPerson(`P${i}`, uniqueEmail('rerun')));
  }
};

function rounds(grouper: Pick<ClaudeGrouper, 'group'> = new ClaudeGrouper({ llm: new FakeLlm() })) {
  return new RoundService({
    store: world.store,
    identity,
    venues: world.venues,
    grouper,
    config: matchingConfig(),
    now: () => FRIDAY,
  });
}

describe('automatic round after profile.completed', () => {
  it('does not run inside the caller: the round waits for the background runner', async () => {
    await people(6);
    const service = rounds();
    const runRound = vi.spyOn(service, 'runRound');
    const queued: Array<() => Promise<unknown>> = [];
    const later: RunInBackground = async (_name, task) => {
      queued.push(task);
    };
    const triggers = new MatchingTriggers({
      store: world.store,
      rounds: service,
      config: { roundThreshold: 6 },
      runInBackground: later,
    });
    const [first] = await identity.listEligible('Madrid');
    await triggers.onProfileCompleted({ participantId: first!.participantId, city: 'Madrid' });
    expect(runRound).not.toHaveBeenCalled();
    expect(queued).toHaveLength(1);
    await queued[0]!();
    expect(runRound).toHaveBeenCalledOnce();
    expect((await world.listGroups()).length).toBeGreaterThan(0);
  });

  it('asks the running round for a rerun instead of dropping the trigger', async () => {
    const fake = {
      available: vi.fn(async () => Array.from({ length: 6 }, () => ({}) as never)),
      runRound: vi.fn(async () => null),
    };
    const requestRerun = vi.spyOn(world.store, 'requestRerun').mockResolvedValue(true);
    const triggers = new MatchingTriggers({
      store: world.store,
      rounds: fake,
      config: { roundThreshold: 6 },
    });
    await triggers.onProfileCompleted({ participantId: 'p7', city: 'Madrid' });
    expect(requestRerun).toHaveBeenCalledWith('Madrid');
    expect(fake.runRound).toHaveBeenCalledOnce();

    // The round ended between the skip and the request: run it here instead.
    requestRerun.mockResolvedValue(false);
    fake.runRound.mockClear();
    await triggers.onProfileCompleted({ participantId: 'p8', city: 'Madrid' });
    expect(fake.runRound).toHaveBeenCalledTimes(2);
  });

  it('a round that was asked for a rerun runs exactly one more round when it ends', async () => {
    await people(6);
    const base = new ClaudeGrouper({ llm: new FakeLlm() });
    let asked = false;
    // A newcomer's trigger arrives while the first round is grouping.
    const grouper = {
      group: async (input: Parameters<ClaudeGrouper['group']>[0]) => {
        if (!asked) {
          asked = true;
          expect(await world.store.requestRerun('Madrid')).toBe(true);
        }
        return base.group(input);
      },
    };
    const startRound = vi.spyOn(world.store, 'startRound');
    expect(await rounds(grouper).runRound('Madrid', 'manual')).not.toBeNull();
    expect(startRound).toHaveBeenCalledTimes(2);
    expect(startRound.mock.calls[1]![0].trigger).toBe('auto');
    const store = world.store as MemoryMatchingStore;
    expect(store.rounds.every((r) => r.status === 'finished')).toBe(true);
  });
});
