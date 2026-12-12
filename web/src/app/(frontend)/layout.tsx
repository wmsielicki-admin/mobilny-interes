import Link from 'next/link'
import React from 'react'

import { getCurrentUser } from '@/lib/payload'
import { isStaffUser } from '@/access/roles'
import { SiteNav } from './components/SiteNav'
import './styles.css'

export const metadata = {
  title: { default: 'Mobilny Interes: take over a running business abroad', template: '%s | Mobilny Interes' },
  description:
    'A global marketplace where newcomers and people relocating take over established businesses from owners who are retiring or moving on.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SERVER_URL || 'https://mobilny-interes.com'),
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser()
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <div className="wrap nav">
            <Link href="/" className="logo">Mobilny<span>Interes</span></Link>
            <SiteNav signedIn={Boolean(user)} isStaff={isStaffUser(user)} />
          </div>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <div className="wrap">
            <p><strong>Mobilny Interes</strong> · Take over a running business in your new country.</p>
            <p className="muted">
              <Link href="/contact">Contact</Link> · <Link href="/register?role=broker">For brokers & partners</Link> · © {new Date().getFullYear()}
            </p>
          </div>
        </footer>
      </body>
    </html>
  )
}
