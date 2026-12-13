'use client'

import Link from 'next/link'
import { useEffect, useState, useTransition } from 'react'

import type { ConsentChoice } from '@/lib/consent'
import { href, type Locale } from '@/lib/i18n'
import { legalDict } from '@/lib/i18nLegal'
import { setConsentAction } from '../legalActions'

const OPEN_EVENT = 'mi:cookie-settings'

/**
 * Baner zgody na cookies. Obie decyzje są równie łatwe (wytyczne IDPC): „Akceptuję wszystkie” i „Tylko niezbędne”.
 * Nie blokuje strony; wraca po kliknięciu „Ustawienia cookies” w stopce.
 */
export function CookieBanner({ locale, initialOpen }: { locale: Locale; initialOpen: boolean }) {
  const L = legalDict(locale).banner
  const [open, setOpen] = useState(initialOpen)
  const [pending, start] = useTransition()

  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(OPEN_EVENT, show)
    return () => window.removeEventListener(OPEN_EVENT, show)
  }, [])

  if (!open) return null
  const choose = (choice: ConsentChoice) =>
    start(async () => {
      await setConsentAction(choice, window.location.search, window.location.pathname)
      setOpen(false)
    })

  return (
    <section className="cookie-banner" role="region" aria-label={L.label}>
      <div className="shell cookie-inner">
        <p>
          {L.text} <Link href={href(locale, '/legal/cookies')}>{L.more}</Link>
        </p>
        <div className="cookie-actions">
          <button type="button" className="button secondary" onClick={() => choose('necessary')} disabled={pending}>{L.necessary}</button>
          <button type="button" className="button primary-dark" onClick={() => choose('all')} disabled={pending}>{L.accept}</button>
        </div>
      </div>
    </section>
  )
}

/** Przycisk w stopce: ponownie otwiera baner, żeby zmienić lub wycofać zgodę. */
export function CookieSettingsButton({ label }: { label: string }) {
  return (
    <button type="button" className="linklike" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}>
      {label}
    </button>
  )
}
