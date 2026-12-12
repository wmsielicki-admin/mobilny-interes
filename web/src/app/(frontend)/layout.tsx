import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import Link from 'next/link'
import React from 'react'

import { getCurrentUser } from '@/lib/payload'
import { isStaffUser } from '@/access/roles'
import { SiteNav } from './components/SiteNav'
import './tokens.css'
import './styles.css'

export const metadata = {
  title: { default: 'Mobilny Interes: take over a running business abroad', template: '%s | Mobilny Interes' },
  description:
    'A global marketplace where newcomers and people relocating take over established businesses from owners who are retiring or moving on.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SERVER_URL || 'https://mobilny-interes.com'),
  icons: {
    icon: [
      { url: '/mi/brand/favicon.ico', sizes: 'any' },
      { url: '/mi/brand/favicon.svg', type: 'image/svg+xml' },
    ],
    apple: '/mi/brand/apple-touch-icon.png',
  },
}

export const viewport = { themeColor: '#0B2F4A' }

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser()
  return (
    <html lang="en">
      <body>
        <a href="#main" className="skip">Skip to content</a>
        <header className="site-header">
          <div className="shell nav">
            <Link href="/" className="logo" aria-label="Mobilny Interes, home">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/mi/brand/logo.svg" alt="" width={171} height={32} />
            </Link>
            <SiteNav signedIn={Boolean(user)} isStaff={isStaffUser(user)} />
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="site-footer">
          <div className="shell footer-grid">
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/mi/brand/logo-white.svg" alt="Mobilny Interes" width={171} height={32} />
              <p>Change country. Don&apos;t start from zero.</p>
            </div>
            <nav aria-label="Footer">
              <Link href="/listings">Businesses for sale</Link>
              <Link href="/sell">Sell a business</Link>
              <Link href="/guides">Guides</Link>
              <Link href="/register?role=broker">Brokers & partners</Link>
              <Link href="/contact">Contact</Link>
            </nav>
          </div>
          <div className="shell footer-meta">© {new Date().getFullYear()} Mobilny Interes</div>
        </footer>
      </body>
    </html>
  )
}
