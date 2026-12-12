import type { NotificationsPort } from '@/contracts/notifications';
import { log } from '@/lib/log';

/** C5 stand-in until U7 lands: records the request in the log and reports it as queued. */
export const loggingNotifications: NotificationsPort = {
  async deliverInvitation(input) {
    log.info('notifications.fake', {
      detail: { invitationId: input.invitationId, channel: input.channel },
    });
    return { status: 'queued' };
  },
};
