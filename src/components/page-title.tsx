'use client';

import type { MessageKey } from '@/lib/i18n';
import { useI18n } from './i18n-provider';

/** One translated h1 per screen. */
export function PageTitle({ k }: { k: MessageKey }) {
  const { t } = useI18n();
  return <h1 className="text-3xl font-extrabold tracking-tight text-balance">{t(k)}</h1>;
}

/** A translated paragraph. */
export function Text({ k, className }: { k: MessageKey; className?: string }) {
  const { t } = useI18n();
  return <p className={className}>{t(k)}</p>;
}
