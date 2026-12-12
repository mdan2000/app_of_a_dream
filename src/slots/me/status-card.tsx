'use client';

/** C10 S5 `statusCard` slot (U1): fed by /api/me/status, polled every 3 s. */
import { useEffect, useState, type ReactNode } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { AlertIcon, CalendarIcon, ClockIcon, PinIcon, SparklesIcon } from '@/components/ui/icons';
import type { Status, StatusState } from '@/contracts/status';

export const STATUS_POLL_MS = 3_000;

/** Colour and icon per state. Text stays the translated message only (it is announced live). */
const LOOK: Record<StatusState, { box: string; badge: string; icon: ReactNode }> = {
  waiting: {
    box: 'border-primary/20 bg-primary-soft/60',
    badge: 'bg-primary text-primary-foreground',
    icon: <SparklesIcon />,
  },
  not_this_round: {
    box: 'border-warning/20 bg-warning-soft/70',
    badge: 'bg-warning-soft text-warning ring-1 ring-warning/20',
    icon: <ClockIcon />,
  },
  out_of_area: {
    box: 'border-border bg-muted',
    badge: 'bg-card text-muted-foreground ring-1 ring-border',
    icon: <PinIcon />,
  },
  invited: {
    box: 'border-transparent bg-primary text-primary-foreground shadow-[0_16px_32px_-16px_rgb(13_92_88/0.6)]',
    badge: 'bg-accent text-white',
    icon: <CalendarIcon />,
  },
  updated: {
    box: 'border-warning/30 bg-warning-soft',
    badge: 'bg-warning text-white',
    icon: <CalendarIcon />,
  },
  cancelled: {
    box: 'border-destructive/20 bg-destructive-soft/70',
    badge: 'bg-card text-destructive ring-1 ring-destructive/20',
    icon: <AlertIcon />,
  },
};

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

  const look = LOOK[status.state] ?? LOOK.waiting;
  const linked = (status.state === 'invited' || status.state === 'updated') && status.invitationId;

  return (
    <div
      data-testid="status-card"
      aria-live="polite"
      className={`relative flex items-center gap-4 rounded-2xl border p-5 transition-colors ${look.box}`}
    >
      <span className={`grid size-12 shrink-0 place-items-center rounded-2xl ${look.badge}`}>
        {look.icon}
      </span>
      <div className="min-w-0 flex-1">
        {linked ? (
          <a
            href={`/invitation/${encodeURIComponent(status.invitationId!)}`}
            data-testid="status-invitation-link"
            className="text-lg leading-snug font-bold outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:underline"
          >
            {t(status.state === 'updated' ? 'status.updated' : 'status.invited')}
          </a>
        ) : (
          <p className="leading-snug font-semibold">{t(`status.${status.state}`)}</p>
        )}
        {status.state === 'waiting' && (
          <span aria-hidden="true" className="mt-2 flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="searching-dot size-1.5 rounded-full bg-primary"
                style={{ animationDelay: `${i * 0.16}s` }}
              />
            ))}
          </span>
        )}
      </div>
    </div>
  );
}
