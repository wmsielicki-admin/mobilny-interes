'use client'

import { LayoutDashboard, Menu, MessagesSquare, X } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useState } from 'react'

import { dict, href, stripLocale, type Locale } from '@/lib/i18n'

export function SiteNav({ signedIn, isStaff, locale, unread = 0 }: { signedIn: boolean; isStaff: boolean; locale: Locale; unread?: number }) {
  const [open, setOpen] = useState(false)
  const t = dict(locale).nav
  const m = dict(locale).messenger
  const pathname = usePathname()
  const search = useSearchParams()
  const other: Locale = locale === 'pl' ? 'en' : 'pl'
  const qs = search.toString()
  const switchHref = href(other, stripLocale(pathname).path) + (qs ? `?${qs}` : '')

  return (
    <>
      <button type="button" className="menu-toggle" aria-expanded={open} aria-controls="main-nav" onClick={() => setOpen((o) => !o)}>
        {open ? <X aria-hidden size={18} /> : <Menu aria-hidden size={18} />} {open ? t.close : t.menu}
      </button>
      <nav id="main-nav" aria-label={t.main} className={open ? 'open' : undefined} onClick={() => setOpen(false)}>
        <Link href={href(locale, '/listings')}>{t.listings}</Link>
        <Link href={href(locale, '/calculator')}>{t.calc}</Link>
        <Link href={href(locale, '/sell')}>{t.sell}</Link>
        <Link href={href(locale, '/guides')}>{t.guides}</Link>
        {signedIn && (
          <Link href={href(locale, '/messages')} className="nav-msg" aria-label={unread ? `${m.navLabel}, ${m.unread(unread)}` : undefined}>
            <MessagesSquare aria-hidden size={18} /> {m.navLabel}
            {unread > 0 && <span className="nav-count" aria-hidden>{unread}</span>}
          </Link>
        )}
        <a href={switchHref} hrefLang={other} lang={other} className="lang" aria-label={t.switchTo}>{t.switchToShort}</a>
        {signedIn && isStaff ? (
          // Zespół: jeden przycisk prosto do pulpitu panelu (własny layout, więc pełne przeładowanie)
          // eslint-disable-next-line @next/next/no-html-link-for-pages
          <a href="/admin" className="button small primary-dark nav-dash"><LayoutDashboard aria-hidden size={16} /> {t.admin}</a>
        ) : signedIn ? (
          <Link href={href(locale, '/account')} className="button small primary-dark">{t.account}</Link>
        ) : (
          <Link href={href(locale, '/login')} className="button small primary-dark">{t.signIn}</Link>
        )}
      </nav>
    </>
  )
}
