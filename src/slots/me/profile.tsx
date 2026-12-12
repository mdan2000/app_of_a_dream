'use client';

/** C10 S5 `profile` slot — owned by U2. Skeleton: a read-only list of what was learned. */
import { Card, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/components/i18n-provider';
import type { Participant } from '@/contracts/identity';

export function ProfileSummary({ participant }: { participant: Participant }) {
  const { t } = useI18n();
  const rows: Array<[string, string]> = [
    [t('chat.interests'), participant.interestsGoals ?? '-'],
    [t('chat.comfort'), participant.comfortLevel ? String(participant.comfortLevel) : '-'],
    [
      t('chat.groupSize'),
      participant.preferredGroupSize ? t(`size.${participant.preferredGroupSize}`) : '-',
    ],
    [t('chat.slots'), participant.freeSlots.map((s) => t(`slot.${s}`)).join(', ') || '-'],
    [t('chat.budget'), participant.budgetMax !== null ? `${participant.budgetMax} EUR` : '-'],
    [t('chat.city'), participant.city ?? '-'],
  ];
  return (
    <Card>
      <CardTitle>{t('me.profileTitle')}</CardTitle>
      <dl className="mt-2 space-y-2">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
