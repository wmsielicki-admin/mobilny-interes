import { describe, expect, it } from 'vitest'

import { computeInvoiceTotals, formatIban } from '@/lib/invoice'

describe('invoice totals', () => {
  it('sums net, groups VAT by rate and rounds to cents', () => {
    const t = computeInvoiceTotals([
      { description: 'A', quantity: 3, unitPrice: 0.335, vatRate: 23 },
      { description: 'B', quantity: 1, unitPrice: 100, vatRate: 23 },
      { description: 'C', quantity: 2, unitPrice: 49.99, vatRate: 8 },
    ])
    expect(t.lines.map((l) => l.lineNet)).toEqual([1.01, 100, 99.98])
    expect(t.vatGroups).toEqual([
      { rate: 23, net: 101.01, vat: 23.23, gross: 124.24 },
      { rate: 8, net: 99.98, vat: 8, gross: 107.98 },
    ])
    expect(t.totalNet).toBe(200.99)
    expect(t.totalVat).toBe(31.23)
    expect(t.totalGross).toBe(232.22)
  })

  it('treats missing quantity as 1 and empty items as zero', () => {
    expect(computeInvoiceTotals([{ unitPrice: 10 }]).totalGross).toBe(10)
    expect(computeInvoiceTotals(undefined)).toMatchObject({ totalNet: 0, totalVat: 0, totalGross: 0, lines: [] })
    // Nowa faktura w panelu: pusta lista pozycji przychodzi z formularza jako liczba wierszy
    expect(computeInvoiceTotals(0).lines).toEqual([])
    expect(computeInvoiceTotals([null, { unitPrice: 5 }]).totalGross).toBe(5)
  })

  it('formats IBAN in groups of four', () => {
    expect(formatIban('mt84malt011000012345mtlcast001s')).toBe('MT84 MALT 0110 0001 2345 MTLC AST0 01S')
  })
})
