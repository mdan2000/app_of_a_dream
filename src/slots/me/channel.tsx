'use client';

/** C10 S5 `channel` slot — owned by U2 (ChannelPicker). Skeleton: in-app only. */
import { Card, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/components/i18n-provider';

export function ChannelPicker() {
  const { t } = useI18n();
  return (
    <Card>
      <CardTitle>{t('me.channelTitle')}</CardTitle>
      <p className="mt-2">{t('me.channelApp')}</p>
    </Card>
  );
}
