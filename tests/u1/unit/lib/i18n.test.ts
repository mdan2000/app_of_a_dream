import { describe, expect, it } from 'vitest';
import { dictionaries, parseLang, t } from '@/lib/i18n';

describe('i18n (BR1.4)', () => {
  it('has every key in both EN and ES, and no empty strings', () => {
    const en = Object.keys(dictionaries.en).sort();
    const es = Object.keys(dictionaries.es).sort();
    expect(es).toEqual(en);
    for (const lang of ['en', 'es'] as const) {
      for (const value of Object.values(dictionaries[lang])) expect(value.trim()).not.toBe('');
    }
  });

  it('translates the mockup copy exactly', () => {
    expect(t('en', 'signIn.continue')).toBe('Continue');
    expect(t('es', 'signIn.continue')).toBe('Continuar');
    expect(t('es', 'signIn.approverRefused')).toBe('Esta cuenta no es de aprobador');
    expect(t('en', 'status.invited')).toBe("You're invited! See your meeting ->");
  });

  it('parses the language cookie, defaulting to English', () => {
    expect(parseLang('es')).toBe('es');
    expect(parseLang('fr')).toBe('en');
    expect(parseLang(null)).toBe('en');
  });
});
