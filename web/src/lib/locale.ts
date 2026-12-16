import { headers } from 'next/headers'

import { DEFAULT_LOCALE, LOCALE_HEADER, dict, isLocale, type Locale } from './i18n'

/** Język bieżącego żądania (ustawiany przez src/proxy.ts). */
export async function getLocale(): Promise<Locale> {
  const h = await headers()
  const l = h.get(LOCALE_HEADER)
  return isLocale(l) ? l : DEFAULT_LOCALE
}

export async function getT() {
  const locale = await getLocale()
  return { locale, t: dict(locale) }
}
