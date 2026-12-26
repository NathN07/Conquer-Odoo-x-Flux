import { useState, type ReactNode } from 'react';
import type { LanguageCode } from '@dharti/shared';
import { DICTIONARY, I18nContext, type TranslationKey } from './i18n-context';

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<LanguageCode>('en');
  const t = (key: TranslationKey) => DICTIONARY[lang][key];

  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}
