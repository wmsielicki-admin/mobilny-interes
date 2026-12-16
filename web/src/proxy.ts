import { NextResponse, type NextRequest } from 'next/server'

import { DEFAULT_LOCALE, LOCALE_HEADER, stripLocale } from './lib/i18n'

/**
 * 1. Język: /en/... obsługujemy tymi samymi stronami co polskie (rewrite) i przekazujemy język w nagłówku.
 * 2. Zapamiętuje źródło wejścia (UTM) i kod polecający na 30 dni: atrybucja kampanii i afiliacja.
 */
export function proxy(req: NextRequest) {
  const { locale, path } = stripLocale(req.nextUrl.pathname)
  const requestHeaders = new Headers(req.headers)
  requestHeaders.set(LOCALE_HEADER, locale)

  let res: NextResponse
  if (locale !== DEFAULT_LOCALE) {
    const url = req.nextUrl.clone()
    url.pathname = path
    res = NextResponse.rewrite(url, { request: { headers: requestHeaders } })
  } else {
    res = NextResponse.next({ request: { headers: requestHeaders } })
  }

  const p = req.nextUrl.searchParams
  const maxAge = 60 * 60 * 24 * 30
  const set = (name: string, value: string | null) => {
    if (value) res.cookies.set(name, value.slice(0, 100), { maxAge, path: '/', sameSite: 'lax' })
  }
  if (p.get('utm_source') || p.get('ref')) {
    set('mi_utm_source', p.get('utm_source'))
    set('mi_utm_medium', p.get('utm_medium'))
    set('mi_utm_campaign', p.get('utm_campaign'))
    set('mi_ref', p.get('ref'))
    set('mi_landing', req.nextUrl.pathname)
  }
  return res
}

export const config = {
  matcher: ['/((?!api|admin|_next|mi/|favicon.ico|.*\\..*).*)'],
}
