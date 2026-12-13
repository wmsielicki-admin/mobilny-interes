import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import Link from 'next/link'
import React, { Suspense } from 'react'

import { isStaffUser } from '@/access/roles'
import { href } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { getCurrentUser } from '@/lib/payload'
import { SiteNav } from './components/SiteNav'
import './tokens.css'
import './styles.css'

export async function generateMetadata() {
  const { locale, t } = await getT()
  return {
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
  const [user, { locale, t }] = await Promise.all([getCurrentUser(), getT()])
  return (
    <html lang={locale}>
      <body>
        <a href="#main" className="skip">{t.nav.skip}</a>
        <header className="site-header">
          <div className="shell nav">
            <Link href={href(locale, '/')} className="logo" aria-label={t.nav.home}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/mi/brand/logo.svg" alt="" width={171} height={32} />
            </Link>
            <Suspense>
              <SiteNav signedIn={Boolean(user)} isStaff={isStaffUser(user)} locale={locale} />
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
              <Link href={href(locale, '/guides')}>{t.nav.guides}</Link>
              <Link href={href(locale, '/register?role=broker')}>{t.footer.partners}</Link>
              <Link href={href(locale, '/contact')}>{t.footer.contact}</Link>
            </nav>
          </div>
          <div className="shell footer-meta">© {new Date().getFullYear()} Mobilny Interes</div>
        </footer>
      </body>
    </html>
  )
}
