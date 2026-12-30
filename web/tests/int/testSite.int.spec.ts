import { describe, expect, it } from 'vitest'

import { areaVisible, isTestHost } from '@/lib/testSite'

describe('isTestHost', () => {
  it('marks beta and Hostinger preview addresses as test', () => {
    expect(isTestHost('beta.mobilny-interes.com', undefined)).toBe(true)
    expect(isTestHost('glossy-chocolate-zebra-49.hostingersite.com', undefined)).toBe(true)
    expect(isTestHost('localhost:3000', undefined)).toBe(true)
  })
  it('does not mark the main domain', () => {
    expect(isTestHost('mobilny-interes.com', undefined)).toBe(false)
    expect(isTestHost('www.mobilny-interes.com', undefined)).toBe(false)
    expect(isTestHost('', undefined)).toBe(false)
  })
  it('uses the first forwarded host', () => {
    expect(isTestHost('beta.mobilny-interes.com, mobilny-interes.com', undefined)).toBe(true)
  })
  it('respects the TEST_BANNER switch', () => {
    expect(isTestHost('mobilny-interes.com', 'all')).toBe(true)
    expect(isTestHost('beta.mobilny-interes.com', 'off')).toBe(false)
  })
})

describe('areaVisible', () => {
  const at = (host: string) => new Headers({ host: 'localhost:3000', 'x-forwarded-host': host })
  it('shows the map only on test addresses until AREA_PUBLIC=true', () => {
    expect(areaVisible(at('beta.mobilny-interes.com'), undefined)).toBe(true)
    expect(areaVisible(at('mobilny-interes.com'), undefined)).toBe(false)
    expect(areaVisible(at('www.mobilny-interes.com'), 'false')).toBe(false)
    expect(areaVisible(at('mobilny-interes.com'), 'true')).toBe(true)
  })
})
