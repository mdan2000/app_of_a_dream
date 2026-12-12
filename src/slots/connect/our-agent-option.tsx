'use client';

/** C10 S2 `ourAgentOption` slot — owned by U2: a card linking to the S3 chat. */
import { OptionCard } from '@/components/option-card';
import { useI18n } from '@/components/i18n-provider';
import { ChatIcon } from '@/components/ui/icons';

export function OurAgentOption() {
  const { t } = useI18n();
  return (
    <OptionCard
      href="/chat"
      testId="connect-our-agent"
      title={t('connect.ourAgent')}
      hint={t('connect.ourAgentHint')}
      icon={<ChatIcon className="size-6" />}
    />
  );
}
