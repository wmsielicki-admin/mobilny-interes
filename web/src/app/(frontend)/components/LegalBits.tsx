import Link from 'next/link'
import React from 'react'

import { href, type Locale } from '@/lib/i18n'
import { legalDict } from '@/lib/i18nLegal'

/** Wstawia linki do regulaminu i polityki prywatności w miejsce {terms} / {privacy}. */
function withLinks(template: string, locale: Locale) {
  const C = legalDict(locale).consent
  const links: Record<string, React.ReactNode> = {
    terms: <Link href={href(locale, '/legal/terms')} target="_blank">{C.termsLink}</Link>,
    privacy: <Link href={href(locale, '/legal/privacy')} target="_blank">{C.privacyLink}</Link>,
  }
  return template.split(/(\{terms\}|\{privacy\})/).map((part, i) => {
    const key = part.match(/^\{(terms|privacy)\}$/)?.[1]
    return key ? <React.Fragment key={i}>{links[key]}</React.Fragment> : part
  })
}

/** Obowiązkowa akceptacja regulaminu przy rejestracji. */
export function TermsCheckbox({ locale }: { locale: Locale }) {
  return (
    <label className="check"><input type="checkbox" name="terms" required /> <span>{withLinks(legalDict(locale).consent.terms, locale)} *</span></label>
  )
}

/** Opcjonalna, osobna zgoda na e-maile marketingowe (nigdy zaznaczona domyślnie). */
export function MarketingCheckbox({ locale, variant = 'default' }: { locale: Locale; variant?: 'default' | 'calculator' }) {
  const C = legalDict(locale).consent
  return <label className="check"><input type="checkbox" name="marketing" /> <span>{variant === 'calculator' ? C.calcMarketing : C.marketing}</span></label>
}

/** Krótka informacja o przetwarzaniu danych pod formularzem (art. 13 RODO, pełna treść w polityce). */
export function PrivacyNotice({ locale }: { locale: Locale }) {
  const C = legalDict(locale).consent
  return (
    <p className="muted privacy-notice">
      {C.notice} <Link href={href(locale, '/legal/privacy')}>{C.noticeLink}</Link>.
    </p>
  )
}

/** Informacja przy wysyłce ogłoszenia: wysyłka oznacza akceptację regulaminu i zasad moderacji. */
export function SellTermsNote({ locale }: { locale: Locale }) {
  return <p className="muted">{withLinks(legalDict(locale).consent.sellTerms, locale)}</p>
}
