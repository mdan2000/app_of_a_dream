import { type Mock, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Participant } from '@/contracts/identity';
import { NotFound } from '@/lib/errors';
import { NotificationsService, RECORD_MARGIN_MS } from '@/modules/notifications/service';
import type {
  AgentInvitationClient,
  EmailMessage,
  EmailSender,
} from '@/modules/notifications/types';
import { MemoryDeliveryStore } from '../fakes/memory-delivery-store';

const content = {
  dateTime: '2026-12-18T18:30:00.000Z',
  venueName: 'Biblioteca Café',
  address: 'Calle de Atocha 10',
  hostName: 'Lucía',
};
const rafael = { participantId: 'p1', name: 'Rafael', email: 'rafael@example.com' } as Participant;

let store: MemoryDeliveryStore;
let sent: EmailMessage[];
let email: { send: Mock<EmailSender['send']> };
let agent: { queue: Mock<AgentInvitationClient['queue']> };
let identity: { getParticipant: Mock<(participantId: string) => Promise<Participant>> };

function service(deps: Partial<ConstructorParameters<typeof NotificationsService>[0]> = {}) {
  return new NotificationsService({
    store,
    identity,
    email,
    agent,
    appOrigin: 'https://connect.example.app',
    ...deps,
  });
}

const byEmail = { invitationId: 'inv-1', participantId: 'p1', channel: 'email' as const, content };
const byAgent = { ...byEmail, channel: 'agent' as const };

beforeEach(() => {
  store = new MemoryDeliveryStore();
  sent = [];
  email = {
    send: vi.fn<EmailSender['send']>(async (message: EmailMessage) => {
      sent.push(message);
      return { messageId: '<m1@brevo>' };
    }),
  };
  agent = { queue: vi.fn<AgentInvitationClient['queue']>(async () => 'queued') };
  identity = { getParticipant: vi.fn(async () => rafael) };
});

describe("U4's deadline", () => {
  it('gives the provider only the time left before the deadline, minus the record margin', async () => {
    const deadline = Date.now() + 2_000;
    expect(await service().deliverInvitation({ ...byEmail, deadline })).toEqual({ status: 'sent' });
    const timeoutMs = email.send.mock.calls[0]![1]!.timeoutMs!;
    expect(timeoutMs).toBeGreaterThan(0);
    expect(timeoutMs).toBeLessThanOrEqual(2_000 - RECORD_MARGIN_MS);

    await service().deliverInvitation({ ...byAgent, invitationId: 'inv-2', deadline });
    expect(agent.queue.mock.calls[0]![1]!.timeoutMs).toBeLessThanOrEqual(2_000 - RECORD_MARGIN_MS);
  });

  it('sends nothing once U4 has stopped waiting, and records the copy as failed', async () => {
    const late = { ...byEmail, deadline: Date.now() - 1 };
    expect(await service().deliverInvitation(late)).toEqual({
      status: 'failed',
      error: 'deadline_exceeded',
    });
    expect(email.send).not.toHaveBeenCalled();
    expect(await store.find('inv-1', 'email')).toMatchObject({ status: 'failed' });
  });

  it('without a deadline the provider keeps its own timeout', async () => {
    await service().deliverInvitation(byEmail);
    expect(email.send.mock.calls[0]![1]).toEqual({ timeoutMs: undefined });
  });
});

describe('email copies (US6.2)', () => {
  it('sends the invitation email to the person and logs it as sent', async () => {
    expect(await service().deliverInvitation(byEmail)).toEqual({ status: 'sent' });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toEqual({ email: 'rafael@example.com', name: 'Rafael' });
    expect(sent[0]!.text).toContain('Biblioteca Café');
    expect(sent[0]!.text).toContain('https://connect.example.app/invitation/inv-1');
    expect(await store.find('inv-1', 'email')).toEqual({
      invitationId: 'inv-1',
      channel: 'email',
      status: 'sent',
      providerMessageId: '<m1@brevo>',
      attempts: 1,
    });
  });

  it('never throws when sending fails: returns and logs the failure (AC6.2.2)', async () => {
    email.send.mockRejectedValue(new Error('brevo 400 invalid_parameter sender not valid'));
    expect(await service().deliverInvitation(byEmail)).toEqual({
      status: 'failed',
      error: 'brevo 400 invalid_parameter sender not valid',
    });
    expect(await store.find('inv-1', 'email')).toMatchObject({ status: 'failed', attempts: 1 });
  });

  it('fails cleanly when the person cannot be found', async () => {
    identity.getParticipant.mockRejectedValue(new NotFound('Participant not found'));
    expect(await service().deliverInvitation(byEmail)).toEqual({
      status: 'failed',
      error: 'Participant not found',
    });
    expect(email.send).not.toHaveBeenCalled();
  });

  it('does not send the same email twice; a failed one is tried again', async () => {
    await service().deliverInvitation(byEmail);
    expect(await service().deliverInvitation(byEmail)).toEqual({ status: 'sent' });
    expect(email.send).toHaveBeenCalledOnce();

    await store.record('inv-2', 'email', { status: 'failed', error: 'brevo 503' });
    expect(await service().deliverInvitation({ ...byEmail, invitationId: 'inv-2' })).toEqual({
      status: 'sent',
    });
    expect(await store.find('inv-2', 'email')).toMatchObject({ status: 'sent', attempts: 2 });
  });

  it('still answers when the delivery log itself is down', async () => {
    vi.spyOn(store, 'find').mockRejectedValue(new Error('db down'));
    vi.spyOn(store, 'record').mockRejectedValue(new Error('db down'));
    expect(await service().deliverInvitation(byEmail)).toEqual({ status: 'sent' });
  });
});

describe('agent copies (US6.3)', () => {
  it('queues the invitation for the connected agent through C6', async () => {
    expect(await service().deliverInvitation(byAgent)).toEqual({ status: 'queued' });
    expect(agent.queue).toHaveBeenCalledWith(
      { participantId: 'p1', invitationId: 'inv-1', content },
      { timeoutMs: undefined },
    );
    expect(await store.find('inv-1', 'agent')).toMatchObject({ status: 'queued' });
    expect(email.send).not.toHaveBeenCalled();
  });

  it('reports a person with no connected agent as failed, logged', async () => {
    agent.queue.mockResolvedValue('no_connected_agent');
    expect(await service().deliverInvitation(byAgent)).toEqual({
      status: 'failed',
      error: 'no_connected_agent',
    });
    expect(await store.find('inv-1', 'agent')).toMatchObject({ error: 'no_connected_agent' });
  });

  it('turns a C6 error into a failed outcome', async () => {
    agent.queue.mockRejectedValue(new Error('agent_invitations 401'));
    expect(await service().deliverInvitation(byAgent)).toEqual({
      status: 'failed',
      error: 'agent_invitations 401',
    });
  });
});
