import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import React from 'react'

import '@/components/invoice/invoice.css'
import './print.css'

export const metadata = {
  robots: { index: false, follow: false },
  icons: { icon: [{ url: '/mi/brand/favicon.svg', type: 'image/svg+xml' }] },
}

/** Osobny, pusty układ dla dokumentów do druku (bez nagłówka i stopki strony). */
export default function PrintLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl">
      <body className="mi-print">{children}</body>
    </html>
  )
}
