import { describe, expect, it } from 'vitest'

import loadNextConfig from '../../next.config'
import { safeLocalPath } from '@/lib/safePath'

describe('safeLocalPath (ochrona przed open redirect)', () => {
  it('przepuszcza ścieżki na naszej stronie', () => {
    expect(safeLocalPath('/account', '/x')).toBe('/account')
    expect(safeLocalPath('/en/listings?page=2', '/x')).toBe('/en/listings?page=2')
  })

  it.each(['//evil.com', '/\\evil.com', '/\\/evil.com', 'https://evil.com', 'evil.com', '/\tevil', '', null, 42])(
    'odrzuca %s',
    (v) => {
      expect(safeLocalPath(v, '/fallback')).toBe('/fallback')
    },
  )
})

describe('nagłówki bezpieczeństwa', () => {
  it('są ustawione dla wszystkich adresów', async () => {
    const nextConfig = await loadNextConfig('phase-test')
    const rules = await nextConfig.headers!()
    const all = rules.find((r) => r.source === '/:path*')
    const keys = all!.headers.map((h) => h.key)
    expect(keys).toEqual(
      expect.arrayContaining(['Strict-Transport-Security', 'X-Frame-Options', 'X-Content-Type-Options', 'Content-Security-Policy']),
    )
    expect(nextConfig.poweredByHeader).toBe(false)
  })
})
