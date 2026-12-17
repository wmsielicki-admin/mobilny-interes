import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import React from 'react'

import { getPayloadClient } from '@/lib/payload'
import { getPulsTexts } from '@/lib/puls/server'
import { TestBanner } from '../(frontend)/components/TestBanner'
import { PulsTexts } from './PulsTexts'
import './puls.css'

export const metadata = {
  title: { default: 'Puls Firmy', template: '%s · Puls Firmy' },
  description: 'Koszty, przychody i rentowność działów firmy w jednym miejscu.',
  robots: { index: false, follow: false },
  icons: { icon: [{ url: '/puls-icon.svg', type: 'image/svg+xml' }] },
}

export const dynamic = 'force-dynamic'

/** Puls Firmy: osobna aplikacja (własny układ, bez nagłówka i stopki marketplace'u). Napisy wg „Tekstów Pulsu”. */
export default async function PulsLayout({ children }: { children: React.ReactNode }) {
  const overrides = await getPulsTexts(await getPayloadClient())
  return (
    <html lang="pl">
      <body className="puls">
        <TestBanner locale="pl" />
        <PulsTexts overrides={overrides}>{children}</PulsTexts>
      </body>
    </html>
  )
}
