export type AppLanguage = 'en' | 'ar';
export type TextDirection = 'ltr' | 'rtl';

export const SUPPORTED_LANGUAGES: readonly AppLanguage[] = ['en', 'ar'] as const;
export const DEFAULT_LANGUAGE: AppLanguage = 'en';
export const LANGUAGE_STORAGE_KEY = 'wejdan.lang';

export function isSupportedLanguage(value: string | null | undefined): value is AppLanguage {
  return value === 'en' || value === 'ar';
}

export function getDirectionForLanguage(lang: AppLanguage): TextDirection {
  return lang === 'ar' ? 'rtl' : 'ltr';
}
