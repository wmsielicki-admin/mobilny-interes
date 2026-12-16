import { describe, expect, it } from 'vitest'

import { isTestHost } from '@/lib/testSite'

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
