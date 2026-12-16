import { describe, expect, it } from 'vitest'

import { DEFAULT_PRICING, commissionFor, pricingFrom, tieredCommission } from '@/lib/pricing'

describe('pricing and success fee', () => {
  it('applies marginal tiers like the approved price list', () => {
    expect(tieredCommission(400_000, DEFAULT_PRICING.tiers)).toBe(20_000)
    expect(tieredCommission(1_500_000, DEFAULT_PRICING.tiers)).toBe(65_000)
    expect(tieredCommission(8_000_000, DEFAULT_PRICING.tiers)).toBe(230_000)
  })

  it('charges at least the minimum fee', () => {
    expect(commissionFor(100_000, null).amount).toBe(6000)
    expect(commissionFor(100_000, null).basis).toMatch(/Minimum/)
  })

  it('uses individual terms agreed for a listing', () => {
    expect(commissionFor(1_000_000, { feeMode: 'percent', customRate: 3.5 }).amount).toBe(35_000)
    expect(commissionFor(100_000, { feeMode: 'percent', customRate: 2, customMinimum: 4000 }).amount).toBe(4000)
    expect(commissionFor(1_000_000, { feeMode: 'fixed', customFixed: 15_000 }).amount).toBe(15_000)
    expect(commissionFor(1_000_000, { feeMode: 'none' }).amount).toBe(0)
  })

  it('falls back to defaults when the admin settings are empty or broken', () => {
    expect(pricingFrom(null)).toEqual(DEFAULT_PRICING)
    expect(pricingFrom({ tiers: [], minimum: 5000 }).tiers).toEqual(DEFAULT_PRICING.tiers)
    expect(pricingFrom({ tiers: [{ upTo: null, rate: 4 }] }).tiers).toEqual([{ upTo: null, rate: 4 }])
  })
})
