import { describe, expect, it } from 'vitest'

import type { NextConfig } from 'next'

import * as nextConfigModule from '../../next.config'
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
    // Hosting przy budowaniu może podmienić next.config na obiekt, więc obsługujemy obie postaci
    const exported = (nextConfigModule as { default: unknown }).default
    const nextConfig = (typeof exported === 'function' ? await (exported as (phase: string) => Promise<NextConfig>)('phase-test') : exported) as NextConfig
    const rules = await nextConfig.headers!()
    const all = rules.find((r: { source: string }) => r.source === '/:path*')
    const keys = all!.headers.map((h: { key: string }) => h.key)
    expect(keys).toEqual(
      expect.arrayContaining(['Strict-Transport-Security', 'X-Frame-Options', 'X-Content-Type-Options', 'Content-Security-Policy']),
    )
    expect(nextConfig.poweredByHeader).toBe(false)
  })
})
