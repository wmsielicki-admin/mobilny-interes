import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import React from 'react'

import { TestBanner } from '../(frontend)/components/TestBanner'
import './puls.css'

export const metadata = {
  title: { default: 'Puls Firmy', template: '%s · Puls Firmy' },
  description: 'Koszty, przychody i rentowność działów firmy w jednym miejscu.',
  robots: { index: false, follow: false },
  icons: { icon: [{ url: '/puls-icon.svg', type: 'image/svg+xml' }] },
}

/** Puls Firmy: osobna aplikacja (własny układ, bez nagłówka i stopki marketplace'u). */
export default function PulsLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl">
      <body className="puls">
        <TestBanner locale="pl" />
        {children}
      </body>
    </html>
  )
}
