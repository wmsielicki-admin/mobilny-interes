'use client'

import { ExternalLink, LayoutDashboard, ShieldCheck } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import React from 'react'

/** Stałe linki na górze menu panelu: powrót do pulpitu z każdej podstrony i przejście na stronę. */
export default function NavDashboard() {
  const pathname = usePathname()
  const onDashboard = pathname === '/admin' || pathname === '/admin/'
  return (
    <div className="mi-navtop">
      <Link href="/admin" className={`mi-navtop__link${onDashboard ? ' is-active' : ''}`} aria-current={onDashboard ? 'page' : undefined}>
        <LayoutDashboard size={18} aria-hidden /> Pulpit
      </Link>
      <Link href="/admin/dwuetapowa" className={`mi-navtop__link mi-navtop__link--site${pathname === '/admin/dwuetapowa' ? ' is-active' : ''}`}>
        <ShieldCheck size={16} aria-hidden /> Weryfikacja dwuetapowa
      </Link>
      {/* Strona ma własny layout, więc pełne przeładowanie jest zamierzone */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className="mi-navtop__link mi-navtop__link--site">
        <ExternalLink size={16} aria-hidden /> Strona główna
      </a>
    </div>
  )
}
