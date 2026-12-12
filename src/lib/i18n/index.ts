import { en, type MessageKey } from './en';
import { es } from './es';

export type Lang = 'en' | 'es';
export type { MessageKey };
export const LANG_COOKIE = 'lang';

export const dictionaries: Record<Lang, Record<MessageKey, string>> = { en, es };

export function parseLang(value: string | null | undefined): Lang {
  return value === 'es' ? 'es' : 'en';
}

/** Translates a key, filling `{name}` placeholders. */
export function t(lang: Lang, key: MessageKey, vars: Record<string, string | number> = {}): string {
  return dictionaries[lang][key].replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}
