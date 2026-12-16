import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import { cookies, headers } from 'next/headers'
import Link from 'next/link'
import React, { Suspense } from 'react'

import { isStaffUser } from '@/access/roles'
import { href } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { ADMIN_TOKEN_COOKIE } from '@/lib/impersonate'
import { getCurrentUser, getPayloadClient } from '@/lib/payload'
import { unreadCount } from '@/lib/messenger'
import { getCompanyInfo } from '@/lib/company'
import { CONSENT_COOKIE, isConsentChoice } from '@/lib/consent'
import { legalDict } from '@/lib/i18nLegal'
import { CookieBanner, CookieSettingsButton } from './components/CookieBanner'
import { isTestHost } from '@/lib/testSite'
import { SiteNav } from './components/SiteNav'
import { TestBanner } from './components/TestBanner'
import './tokens.css'
import './styles.css'

export async function generateMetadata() {
  const [{ locale, t }, h] = await Promise.all([getT(), headers()])
  const testSite = isTestHost(h.get('x-forwarded-host') || h.get('host'))
  return {
    ...(testSite ? { robots: { index: false, follow: false } } : {}),
    title: { default: t.meta.title, template: '%s | Mobilny Interes' },
    description: t.meta.description,
    metadataBase: new URL(process.env.NEXT_PUBLIC_SERVER_URL || 'https://mobilny-interes.com'),
    openGraph: { siteName: 'Mobilny Interes', locale: locale === 'pl' ? 'pl_PL' : 'en_GB', type: 'website' },
    icons: {
      icon: [
        { url: '/mi/brand/favicon.ico', sizes: 'any' },
        { url: '/mi/brand/favicon.svg', type: 'image/svg+xml' },
      ],
      apple: '/mi/brand/apple-touch-icon.png',
    },
  }
}

export const viewport = { themeColor: '#0B2F4A' }

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [user, { locale, t }, company, jar] = await Promise.all([getCurrentUser(), getT(), getCompanyInfo(), cookies()])
  const previewing = Boolean(user && jar.get(ADMIN_TOKEN_COOKIE)?.value)
  // Liczba rozmów z nowymi wiadomościami (plakietka w menu); błąd bazy nie może zepsuć układu strony
  const unread = user ? await unreadCount(await getPayloadClient(), user.id).catch(() => 0) : 0
  const L = legalDict(locale).footer
  const hasConsent = isConsentChoice(jar.get(CONSENT_COOKIE)?.value)
  const operator = [
    company.legalName,
    company.address.replace(/\s*\n\s*/g, ', '),
    company.registrationNumber && `${L.reg} ${company.registrationNumber}`,
    company.taxId && `${L.vat} ${company.taxId}`,
  ].filter(Boolean).join(' · ')
  return (
    <html lang={locale}>
      <body>
        <a href="#main" className="skip">{t.nav.skip}</a>
        <TestBanner locale={locale} />
        {previewing && (
          <div className="preview-bar" role="status">
            <div className="shell preview-bar__inner">
              <span>
                Podgląd jako <strong>{user?.name || user?.email}</strong>. Widzisz stronę tak jak ten użytkownik.
              </span>
              <form method="post" action="/impersonate/stop">
                <button type="submit" className="preview-bar__back">Wróć do panelu</button>
              </form>
            </div>
          </div>
        )}
        <header className="site-header">
          <div className="shell nav">
            <Link href={href(locale, '/')} className="logo" aria-label={t.nav.home}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/mi/brand/logo.svg" alt="" width={171} height={32} />
            </Link>
            <Suspense>
              <SiteNav signedIn={Boolean(user)} isStaff={isStaffUser(user)} locale={locale} unread={unread} />
            </Suspense>
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="site-footer">
          <div className="shell footer-grid">
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/mi/brand/logo-white.svg" alt="Mobilny Interes" width={171} height={32} />
              <p>{t.footer.tagline}</p>
            </div>
            <nav aria-label="Footer">
              <Link href={href(locale, '/listings')}>{t.nav.listings}</Link>
              <Link href={href(locale, '/calculator')}>{t.nav.calc}</Link>
              <Link href={href(locale, '/sell')}>{t.nav.sell}</Link>
              <Link href={href(locale, '/pricing')}>{t.pricing.footer}</Link>
              <Link href={href(locale, '/how-we-verify')}>{locale === 'pl' ? 'Jak weryfikujemy oferty' : 'How we verify listings'}</Link>
              <Link href={href(locale, '/guides')}>{t.nav.guides}</Link>
              <Link href={href(locale, '/register?role=broker')}>{t.footer.partners}</Link>
              <Link href={href(locale, '/contact')}>{t.footer.contact}</Link>
            </nav>
          </div>
          <div className="shell footer-meta">
            <nav aria-label={L.privacy} className="footer-legal">
              <Link href={href(locale, '/legal/terms')}>{L.terms}</Link>
              <Link href={href(locale, '/legal/privacy')}>{L.privacy}</Link>
              <Link href={href(locale, '/legal/cookies')}>{L.cookies}</Link>
              <CookieSettingsButton label={L.cookieSettings} />
            </nav>
            <p>© {new Date().getFullYear()} {company.legalName || 'Mobilny Interes'}{company.email && <> · <a href={`mailto:${company.email}`}>{company.email}</a></>}</p>
            {company.legalName && <p className="footer-operator">{L.operator}: {operator}</p>}
          </div>
        </footer>
        <CookieBanner locale={locale} initialOpen={!hasConsent} />
      </body>
    </html>
  )
}
