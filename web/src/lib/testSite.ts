/**
 * Czy dany adres to wersja testowa strony (beta lub podgląd Hostingera).
 * Na takich adresach pokazujemy czerwony pasek „strona w trakcie testowania”.
 * TEST_BANNER=all włącza pasek wszędzie, TEST_BANNER=off wyłącza go całkowicie.
 */
export function isTestHost(rawHost: string | null | undefined, mode = process.env.TEST_BANNER): boolean {
  if (mode === 'off') return false
  if (mode === 'all') return true
  const host = (rawHost || '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '')
  if (!host) return false
  return (
    host.startsWith('beta.') ||
    host.endsWith('.hostingersite.com') ||
    host === 'localhost' ||
    host === '127.0.0.1'
  )
}

/**
 * Mapa i analiza konkurencji: do startu serwisu tylko na adresach testowych (życzenie właściciela, 30.12.2026).
 * AREA_PUBLIC=true włącza je na wszystkich adresach. Niezależne od TEST_BANNER.
 */
export function areaVisible(h: Headers, open = process.env.AREA_PUBLIC): boolean {
  return open === 'true' || isTestHost(h.get('x-forwarded-host') || h.get('host'), '')
}
