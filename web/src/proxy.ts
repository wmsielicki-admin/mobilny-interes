import { NextResponse, type NextRequest } from 'next/server'

import { ATTRIBUTION_MAX_AGE, CONSENT_COOKIE, attributionFromParams } from './lib/consent'
import { DEFAULT_LOCALE, LOCALE_HEADER, stripLocale } from './lib/i18n'

/**
 * 1. Język: /en/... obsługujemy tymi samymi stronami co polskie (rewrite) i przekazujemy język w nagłówku.
 * 2. Zapamiętuje źródło wejścia (UTM) i kod polecający na 30 dni: atrybucja kampanii i afiliacja.
 *    Tylko po zgodzie na cookies (ePrivacy / wytyczne IDPC). Bez zgody nic nie zapisujemy; baner cookies
 *    zapisze atrybucję z bieżącego adresu dopiero, gdy użytkownik ją zaakceptuje.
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

  if (req.cookies.get(CONSENT_COOKIE)?.value === 'all') {
    const values = attributionFromParams(req.nextUrl.searchParams, req.nextUrl.pathname)
    for (const [name, value] of Object.entries(values)) {
      res.cookies.set(name, value, { maxAge: ATTRIBUTION_MAX_AGE, path: '/', sameSite: 'lax' })
    }
  }
  return res
}

export const config = {
  matcher: ['/((?!api|admin|_next|mi/|favicon.ico|.*\\..*).*)'],
}
