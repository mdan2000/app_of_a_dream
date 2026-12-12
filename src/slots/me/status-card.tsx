'use client';

/** C10 S5 `statusCard` slot (U1): fed by /api/me/status, polled every 3 s. */
import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { useI18n } from '@/components/i18n-provider';
import type { Status } from '@/contracts/status';

export const STATUS_POLL_MS = 3_000;

export function StatusCard({
  initialStatus,
  poll = true,
}: {
  initialStatus: Status;
  poll?: boolean;
}) {
  const { t } = useI18n();
  const [status, setStatus] = useState<Status>(initialStatus);

  useEffect(() => {
    if (!poll) return;
    const timer = setInterval(async () => {
      try {
        const response = await fetch('/api/me/status', { cache: 'no-store' });
        if (response.ok) setStatus((await response.json()) as Status);
      } catch {
        // Keep the last known status; the next poll retries.
      }
    }, STATUS_POLL_MS);
    return () => clearInterval(timer);
  }, [poll]);

  return (
    <Card data-testid="status-card" aria-live="polite">
      {(status.state === 'invited' || status.state === 'updated') && status.invitationId ? (
        <a
          href={`/invitation/${encodeURIComponent(status.invitationId)}`}
          data-testid="status-invitation-link"
          className="font-semibold underline"
        >
          {t(status.state === 'updated' ? 'status.updated' : 'status.invited')}
        </a>
      ) : (
        <p>{t(`status.${status.state}`)}</p>
      )}
    </Card>
  );
}
