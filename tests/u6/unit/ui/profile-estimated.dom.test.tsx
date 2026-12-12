/**
 * S5 "estimated" badge (U6 fix, additive to U2's profile view): fields the platform filled with a
 * default for the person's agent are marked, so the person can check and edit them (FR4.1).
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/components/i18n-provider';
import { ProfileSummary } from '@/slots/me/profile';
import { MemoryWorld } from '../../../u1/fakes/memory-world';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
afterEach(cleanup);

async function mount(estimatedFields: string[] | undefined, lang: 'en' | 'es' = 'en') {
  const participant = await new MemoryWorld().addParticipant({
    name: 'Marta',
    email: 'marta@example.org',
    interestsGoals: 'Design',
    comfortLevel: 3,
    preferredGroupSize: 'medium',
    budgetMax: 0,
    city: 'Sevilla',
    profileSource: 'muse',
  });
  render(
    <I18nProvider initialLang={lang}>
      <ProfileSummary participant={participant} estimatedFields={estimatedFields} />
    </I18nProvider>,
  );
}

describe('S5 estimated badge', () => {
  it('marks only the estimated fields', async () => {
    await mount(['comfortLevel', 'budgetMax']);
    const badges = screen.getAllByTestId('profile-estimated');
    expect(badges.map((b) => b.getAttribute('data-field'))).toEqual(['comfortLevel', 'budgetMax']);
    expect(badges[0]!.textContent).toBe('estimated');
    const comfort = screen.getByRole('heading', { name: /Comfort meeting new people/ });
    expect(within(comfort).getByTestId('profile-estimated')).toBeTruthy();
    // The edit button keeps its plain name.
    expect(screen.getByRole('button', { name: 'Edit Budget per meeting' })).toBeTruthy();
  });

  it('shows no badge without estimates (U2 view unchanged)', async () => {
    await mount(undefined);
    expect(screen.queryByTestId('profile-estimated')).toBeNull();
  });

  it('is translated to Spanish', async () => {
    await mount(['preferredGroupSize'], 'es');
    expect(screen.getByTestId('profile-estimated').textContent).toBe('estimado');
  });
});
