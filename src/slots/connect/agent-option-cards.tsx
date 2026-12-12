'use client';

/** S2 Connect Muse / Connect Dots cards (U6). Each opens S4 for that agent. */
import { Card } from '@/components/ui/card';
import { useI18n } from '@/components/i18n-provider';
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
        <Card key={type}>
          <a
            href={`/connect/agent?agent=${type}`}
            data-testid={`connect-${type}`}
            className="block min-h-11 font-semibold underline"
          >
            {t(key)}
          </a>
          <p className="mt-1 text-sm text-muted-foreground">{t('connect.agentHint')}</p>
        </Card>
      ))}
    </>
  );
}
