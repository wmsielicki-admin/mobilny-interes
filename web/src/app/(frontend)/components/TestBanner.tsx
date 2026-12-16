import { headers } from 'next/headers'

import type { Locale } from '@/lib/i18n'
import { isTestHost } from '@/lib/testSite'

const TEXT: Record<string, string> = {
  pl: 'Strona w trakcie testowania. Wszystkie informacje na niej są przykładowe.',
  en: 'This site is being tested. All information on it is sample data.',
}

export async function TestBanner({ locale }: { locale: Locale | string }) {
  const h = await headers()
  if (!isTestHost(h.get('x-forwarded-host') || h.get('host'))) return null
  return (
    <div className="test-banner" role="note">
      <div className="shell">{TEXT[locale] || TEXT.pl}</div>
    </div>
  )
}
