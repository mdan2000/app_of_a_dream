'use client';
import { Card, CardTitle } from '@/components/ui/card';
import { useI18n } from '@/components/i18n-provider';
import { CITY_VALUES, GROUP_SIZES, SLOTS, type Participant, type Slot } from '@/contracts/identity';
import { Editable, control } from '@/modules/profile-agent/editable';

export function ProfileSummary({
  participant: p,
  estimatedFields = [],
}: {
  participant: Participant;
  /** U6: fields the platform estimated for the person's agent, marked "estimated". */
  estimatedFields?: readonly string[];
}) {
  const { t, lang } = useI18n();
  const badge = (field: keyof Participant) =>
    estimatedFields.includes(field) ? (
      <span
        data-testid="profile-estimated"
        data-field={field}
        className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900"
      >
        {t('me.estimated')}
      </span>
    ) : undefined;
  const contribution = lang === 'es' ? 'En qué puedo ayudar' : 'How I can help';
  const cityName = (city: string) => (city === 'Other' && lang === 'es' ? 'Otra' : city);
  return (
    <Card className="overflow-hidden rounded-2xl p-0">
      <header className="flex items-center gap-3 bg-primary px-5 py-5 text-primary-foreground">
        <span
          aria-hidden="true"
          className="grid size-12 shrink-0 place-items-center rounded-full bg-teal-100 text-lg font-bold text-teal-950"
        >
          {p.name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((word) => Array.from(word)[0])
            .join('')
            .toUpperCase()}
        </span>
        <div className="min-w-0">
          <span className="text-sm text-teal-100">{t('me.profileTitle')}</span>
          <CardTitle className="break-words text-xl">{p.name}</CardTitle>
        </div>
      </header>
      <div className="divide-y divide-border px-5">
        <Editable
          label={lang === 'es' ? 'Intereses y objetivos' : 'Interests and goals'}
          badge={badge('interestsGoals')}
          value={p.interestsGoals || '—'}
          patch={([v]) => (v?.trim() ? { interestsGoals: v.trim() } : null)}
        >
          <textarea
            name="value"
            aria-label={t('chat.interests')}
            className={control}
            required
            maxLength={2000}
            defaultValue={p.interestsGoals ?? ''}
          />
        </Editable>
        <Editable
          label={contribution}
          value={p.helpWith || (lang === 'es' ? 'Sin indicar' : 'Not specified')}
          patch={([v]) => ({ helpWith: v?.trim() || null })}
        >
          <textarea
            name="value"
            aria-label={contribution}
            className={control}
            maxLength={1000}
            defaultValue={p.helpWith ?? ''}
          />
        </Editable>
        <Editable
          label={lang === 'es' ? 'Comodidad al conocer gente' : 'Comfort meeting new people'}
          badge={badge('comfortLevel')}
          value={p.comfortLevel ? p.comfortLevel + ' / 5' : '—'}
          patch={([v]) => ({ comfortLevel: Number(v) })}
        >
          <select
            name="value"
            aria-label={t('chat.comfort')}
            className={control}
            defaultValue={p.comfortLevel ?? 3}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </Editable>
        <Editable
          label={lang === 'es' ? 'Tamaño del grupo' : 'Group size'}
          badge={badge('preferredGroupSize')}
          value={p.preferredGroupSize ? t(`size.${p.preferredGroupSize}`) : '—'}
          patch={([v]) => ({ preferredGroupSize: GROUP_SIZES.find((s) => s === v) })}
        >
          <select
            name="value"
            aria-label={t('chat.groupSize')}
            className={control}
            defaultValue={p.preferredGroupSize ?? 'medium'}
          >
            {GROUP_SIZES.map((s) => (
              <option key={s} value={s}>
                {t(`size.${s}`)}
              </option>
            ))}
          </select>
        </Editable>
        <Editable
          label={lang === 'es' ? 'Disponibilidad' : 'Availability'}
          badge={badge('freeSlots')}
          value={p.freeSlots.map((s) => t(`slot.${s}`)).join(', ') || '—'}
          patch={(values) => (values.length ? { freeSlots: values as Slot[] } : null)}
        >
          {SLOTS.map((s) => (
            <label key={s} className="flex items-center gap-2">
              <input
                type="checkbox"
                name="value"
                value={s}
                defaultChecked={p.freeSlots.includes(s)}
              />
              {t(`slot.${s}`)}
            </label>
          ))}
        </Editable>
        <Editable
          label={lang === 'es' ? 'Presupuesto por encuentro' : 'Budget per meeting'}
          badge={badge('budgetMax')}
          value={p.budgetMax === null ? '—' : p.budgetMax + ' EUR'}
          patch={([v]) => ({ budgetMax: Number(v) })}
        >
          <input
            name="value"
            aria-label={t('chat.budget')}
            className={control}
            type="number"
            min={0}
            max={1000}
            step={1}
            required
            defaultValue={p.budgetMax ?? ''}
          />
        </Editable>
        <Editable
          label={lang === 'es' ? 'Ciudad' : 'City'}
          badge={badge('city')}
          value={cityName(p.city ?? '—')}
          patch={([v]) => ({ city: CITY_VALUES.find((c) => c === v) })}
        >
          <select
            name="value"
            aria-label={t('chat.city')}
            className={control}
            defaultValue={p.city ?? ''}
            required
          >
            <option disabled value="">
              —
            </option>
            {CITY_VALUES.map((c) => (
              <option key={c} value={c}>
                {cityName(c)}
              </option>
            ))}
          </select>
        </Editable>
        {p.city === 'Other' && <p role="status">{t('chat.outOfArea')}</p>}
      </div>
    </Card>
  );
}
