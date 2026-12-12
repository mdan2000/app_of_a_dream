import type { ReactNode } from 'react';
import { ChevronRightIcon } from '@/components/ui/icons';

/**
 * S2 choice card: the whole card is clickable through its one link (a stretched link), so the
 * link's accessible name stays just its title while the hint and badge sit beside it.
 */
export function OptionCard({
  href,
  testId,
  title,
  hint,
  icon,
  badge,
  tone = 'primary',
}: {
  href: string;
  testId: string;
  title: string;
  hint?: string;
  icon: ReactNode;
  badge?: string;
  tone?: 'primary' | 'accent';
}) {
  return (
    <div className="group relative flex items-center gap-4 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_2px_rgb(28_25_23/0.04)] transition-all focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_12px_28px_-14px_rgb(13_92_88/0.35)]">
      <span
        className={`grid size-12 shrink-0 place-items-center rounded-2xl ${
          tone === 'accent'
            ? 'bg-accent-soft text-accent-foreground'
            : 'bg-primary-soft text-primary'
        }`}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={href}
            data-testid={testId}
            className="text-base font-bold tracking-tight outline-none after:absolute after:inset-0 after:rounded-2xl"
          >
            {title}
          </a>
          {badge && (
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent-foreground">
              {badge}
            </span>
          )}
        </div>
        {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
      </div>
      <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
    </div>
  );
}
