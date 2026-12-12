/**
 * C5 NotificationsPort (U7). U4 calls it after the in-app invitation exists, once per invited
 * person whose channel is email or agent. It never throws: every outcome is returned to U4 and
 * kept in delivery_record (AC6.2.2), and a copy already sent or queued is never sent again.
 */
import type { IdentityPort } from '@/contracts/identity';
import type { NotificationsPort } from '@/contracts/notifications';
import { log } from '@/lib/log';
import { invitationEmail } from './email-template';
import type { AgentInvitationClient, DeliveryOutcome, DeliveryStore, EmailSender } from './types';

const MAX_ERROR_LENGTH = 300;

function describe(error: unknown): string {
  const text = error instanceof Error ? error.message || error.name : String(error);
  return text.slice(0, MAX_ERROR_LENGTH);
}

export interface NotificationsDeps {
  store: DeliveryStore;
  identity: Pick<IdentityPort, 'getParticipant'>;
  email: EmailSender;
  agent: AgentInvitationClient;
  /** Public app address for the "Answer in the app" link; null leaves the link out. */
  appOrigin: string | null;
}

type DeliverInput = Parameters<NotificationsPort['deliverInvitation']>[0];

export class NotificationsService implements NotificationsPort {
  constructor(private readonly deps: NotificationsDeps) {}

  async deliverInvitation(input: DeliverInput): Promise<{
    status: 'sent' | 'queued' | 'failed';
    error?: string;
  }> {
    const { invitationId, channel } = input;
    const previous = await this.deps.store.find(invitationId, channel).catch((error: unknown) => {
      log.warn('notifications.lookup_failed', { detail: { invitationId, channel, error } });
      return null;
    });
    if (previous && previous.status !== 'failed') {
      log.info('notifications.already_delivered', {
        participantId: input.participantId,
        detail: { invitationId, channel, status: previous.status },
      });
      return { status: previous.status };
    }

    const outcome = await this.attempt(input);
    await this.deps.store.record(invitationId, channel, outcome).catch((error: unknown) => {
      log.error('notifications.record_failed', { detail: { invitationId, channel, error } });
    });
    const fields = {
      participantId: input.participantId,
      detail: { invitationId, channel, status: outcome.status, error: outcome.error },
    };
    if (outcome.status === 'failed') log.warn('notifications.failed', fields);
    else log.info('notifications.delivered', fields);
    return outcome.error
      ? { status: outcome.status, error: outcome.error }
      : { status: outcome.status };
  }

  /** One attempt on the channel; every failure becomes a `failed` outcome. */
  private async attempt(input: DeliverInput): Promise<DeliveryOutcome> {
    try {
      return input.channel === 'email' ? await this.email(input) : await this.agent(input);
    } catch (error) {
      return { status: 'failed', error: describe(error) };
    }
  }

  private async email(input: DeliverInput): Promise<DeliveryOutcome> {
    const person = await this.deps.identity.getParticipant(input.participantId);
    const message = invitationEmail({
      to: { email: person.email, name: person.name },
      invitationId: input.invitationId,
      content: input.content,
      appOrigin: this.deps.appOrigin,
    });
    const { messageId } = await this.deps.email.send(message);
    return messageId ? { status: 'sent', providerMessageId: messageId } : { status: 'sent' };
  }

  private async agent(input: DeliverInput): Promise<DeliveryOutcome> {
    const result = await this.deps.agent.queue({
      participantId: input.participantId,
      invitationId: input.invitationId,
      content: { ...input.content },
    });
    return result === 'queued' ? { status: 'queued' } : { status: 'failed', error: result };
  }
}
