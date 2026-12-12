'use client';
import { Card, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/components/i18n-provider';
import { INVITATION_CHANNELS, type Participant } from '@/contracts/identity';
import { control, Editable } from '@/modules/profile-agent/editable';

export function ChannelPicker({ participant }: { participant: Participant }) {
  const { lang, t } = useI18n();
  const agent = ['muse', 'dots'].includes(participant.profileSource);
  const labels = {
    app: t('me.channelApp'),
    email: lang === 'es' ? 'Correo electrónico' : 'Email',
    agent: lang === 'es' ? 'A través de mi agente' : 'Through my agent',
  };
  const channels = INVITATION_CHANNELS.filter((c) => c !== 'agent' || agent);
  return (
    <Card className="rounded-2xl px-5 pb-2">
      <CardTitle>{t('me.channelTitle')}</CardTitle>
      <Editable
        label={lang === 'es' ? 'Canal de invitación' : 'Invitation channel'}
        value={labels[participant.invitationChannel]}
        patch={([v]) => ({ invitationChannel: channels.find((c) => c === v) })}
      >
        <select
          name="value"
          aria-label={t('me.channelTitle')}
          className={control}
          defaultValue={participant.invitationChannel}
        >
          {channels.map((c) => (
            <option key={c} value={c}>
              {labels[c]}
            </option>
          ))}
        </select>
      </Editable>
    </Card>
  );
}
