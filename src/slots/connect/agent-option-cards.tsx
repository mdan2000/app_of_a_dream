'use client';

/** S2 Connect Muse / Connect Dots cards (U6). Each opens S4 for that agent. */
import { OptionCard } from '@/components/option-card';
import { useI18n } from '@/components/i18n-provider';
import { LinkIcon, SparklesIcon } from '@/components/ui/icons';
import type { AgentType } from '@/contracts/identity';

const AGENTS: Array<{ type: AgentType; key: 'connect.muse' | 'connect.dots' }> = [
  { type: 'muse', key: 'connect.muse' },
  { type: 'dots', key: 'connect.dots' },
];

export function AgentOptionCards() {
  const { t } = useI18n();
  return (
    <>
      {AGENTS.map(({ type, key }) => (
        <OptionCard
          key={type}
          href={`/connect/agent?agent=${type}`}
          testId={`connect-${type}`}
          title={t(key)}
          hint={t('connect.agentHint')}
          badge={type === 'muse' ? t('connect.recommended') : undefined}
          tone="accent"
          icon={
            type === 'muse' ? <SparklesIcon className="size-6" /> : <LinkIcon className="size-6" />
          }
        />
      ))}
    </>
  );
}
