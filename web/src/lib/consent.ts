/** Stałe zgód i atrybucji (bez zależności od Node: używane też w src/proxy.ts i komponentach klienta). */

/** Wersja regulaminu i polityki prywatności. Zmiana wersji = nowa akceptacja przy kolejnej rejestracji. */
export const LEGAL_VERSION = '2026-12-13'

/** Ciasteczko z wyborem użytkownika: 'all' (zgoda na marketingowe/atrybucję) albo 'necessary'. */
export const CONSENT_COOKIE = 'mi_consent'
export const CONSENT_MAX_AGE = 60 * 60 * 24 * 180 // 6 miesięcy, potem pytamy ponownie
export type ConsentChoice = 'all' | 'necessary'
export const isConsentChoice = (v: unknown): v is ConsentChoice => v === 'all' || v === 'necessary'

/** Ciasteczka atrybucji kampanii i poleceń (wymagają zgody). */
export const ATTRIBUTION_COOKIES = ['mi_utm_source', 'mi_utm_medium', 'mi_utm_campaign', 'mi_ref', 'mi_landing'] as const
export const ATTRIBUTION_MAX_AGE = 60 * 60 * 24 * 30

/** Wartości atrybucji z parametrów adresu (utm_*, ref) => nazwa ciasteczka => wartość. */
export function attributionFromParams(p: URLSearchParams, pathname: string): Partial<Record<(typeof ATTRIBUTION_COOKIES)[number], string>> {
  if (!p.get('utm_source') && !p.get('ref')) return {}
  const out: Partial<Record<(typeof ATTRIBUTION_COOKIES)[number], string>> = {}
  const set = (k: (typeof ATTRIBUTION_COOKIES)[number], v: string | null) => {
    if (v) out[k] = v.slice(0, 100)
  }
  set('mi_utm_source', p.get('utm_source'))
  set('mi_utm_medium', p.get('utm_medium'))
  set('mi_utm_campaign', p.get('utm_campaign'))
  set('mi_ref', p.get('ref'))
  set('mi_landing', pathname.slice(0, 100))
  return out
}
