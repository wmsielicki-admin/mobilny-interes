'use client'

import { ExternalLink, LayoutDashboard } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import React from 'react'

/**
 * Przyciski w górnym pasku panelu, widoczne zawsze (także gdy menu boczne jest zwinięte):
 * powrót do pulpitu z każdej podstrony i przejście na stronę główną.
 */
export default function HeaderDashboard() {
  const pathname = usePathname()
  const onDashboard = pathname === '/admin' || pathname === '/admin/'
  return (
    <div className="mi-headnav">
      {!onDashboard && (
        <Link href="/admin" className="mi-headnav__link mi-headnav__link--primary">
          <LayoutDashboard size={16} aria-hidden /> <span>Pulpit</span>
        </Link>
      )}
      {/* Strona ma własny layout, więc pełne przeładowanie jest zamierzone */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className="mi-headnav__link" title="Strona główna">
        <ExternalLink size={16} aria-hidden /> <span>Strona</span>
      </a>
    </div>
  )
}
