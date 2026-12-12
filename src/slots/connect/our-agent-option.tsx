'use client';

/** C10 S2 `ourAgentOption` slot — owned by U2. Skeleton: a card linking to the S3 stub. */
import { Card } from '@/components/ui/card';
import { useI18n } from '@/components/i18n-provider';

export function OurAgentOption() {
  const { t } = useI18n();
  return (
    <Card>
      <a
        href="/chat"
        data-testid="connect-our-agent"
        className="block min-h-11 font-semibold underline"
      >
        {t('connect.ourAgent')}
      </a>
    </Card>
  );
}
