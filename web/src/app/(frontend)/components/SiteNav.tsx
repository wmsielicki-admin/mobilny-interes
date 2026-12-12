'use client'

import { Menu, X } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

export function SiteNav({ signedIn, isStaff }: { signedIn: boolean; isStaff: boolean }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        className="menu-toggle"
        aria-expanded={open}
        aria-controls="main-nav"
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <X aria-hidden size={18} /> : <Menu aria-hidden size={18} />} {open ? 'Close' : 'Menu'}
      </button>
      <nav id="main-nav" aria-label="Main" className={open ? 'open' : undefined} onClick={() => setOpen(false)}>
        <Link href="/listings">Businesses for sale</Link>
        <Link href="/sell">Sell a business</Link>
        <Link href="/guides">Guides</Link>
        {/* Panel admina ma własny layout, więc pełne przeładowanie jest zamierzone */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        {isStaff && <a href="/admin">Admin</a>}
        {signedIn ? (
          <Link href="/account" className="button small primary-dark">My account</Link>
        ) : (
          <Link href="/login" className="button small primary-dark">Sign in</Link>
        )}
      </nav>
    </>
  )
}
