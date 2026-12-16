/**
 * Wspólna logika faktur: wyliczanie kwot (hook kolekcji, podgląd w panelu, wydruk)
 * i formatowanie. Bez zależności od Payloada, więc działa też w przeglądarce.
 */

export type InvoiceItemInput = {
  description?: string | null
  quantity?: number | null
  unitPrice?: number | null
  vatRate?: number | null
}

export type InvoiceLine = {
  description: string
  quantity: number
  unitPrice: number
  vatRate: number
  lineNet: number
  lineVat: number
  lineGross: number
}

export type VatGroup = { rate: number; net: number; vat: number; gross: number }

export type InvoiceTotals = {
  lines: InvoiceLine[]
  vatGroups: VatGroup[]
  totalNet: number
  totalVat: number
  totalGross: number
}

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

const num = (v: unknown, fallback = 0) => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v)
  return Number.isFinite(n) ? n : fallback
}

/** Kwoty liczone od wartości netto pozycji; VAT sumowany w grupach stawek (jak na fakturze VAT). */
export function computeInvoiceTotals(items: unknown): InvoiceTotals {
  // W formularzu panelu pusta lista pozycji to liczba wierszy (0), nie tablica
  const list = (Array.isArray(items) ? items : []) as (InvoiceItemInput | null | undefined)[]
  // Puste wiersze zostają (kolejność musi się zgadzać z pozycjami w hooku), liczą się jako zero
  const lines: InvoiceLine[] = list.map((raw) => {
    const item: InvoiceItemInput = raw ?? {}
    const quantity = num(item.quantity, 1)
    const unitPrice = num(item.unitPrice)
    const vatRate = num(item.vatRate)
    const lineNet = round2(quantity * unitPrice)
    const lineVat = round2(lineNet * (vatRate / 100))
    return {
      description: item.description ?? '',
      quantity,
      unitPrice,
      vatRate,
      lineNet,
      lineVat,
      lineGross: round2(lineNet + lineVat),
    }
  })
  const groups = new Map<number, VatGroup>()
  for (const l of lines) {
    const g = groups.get(l.vatRate) ?? { rate: l.vatRate, net: 0, vat: 0, gross: 0 }
    g.net = round2(g.net + l.lineNet)
    groups.set(l.vatRate, g)
  }
  const vatGroups = [...groups.values()]
    .map((g) => {
      const vat = round2(g.net * (g.rate / 100))
      return { ...g, vat, gross: round2(g.net + vat) }
    })
    .sort((a, b) => b.rate - a.rate)
  const totalNet = round2(vatGroups.reduce((s, g) => s + g.net, 0))
  const totalVat = round2(vatGroups.reduce((s, g) => s + g.vat, 0))
  return { lines, vatGroups, totalNet, totalVat, totalGross: round2(totalNet + totalVat) }
}

export const formatMoney = (amount: number, currency = 'EUR') => {
  try {
    return new Intl.NumberFormat('pl-PL', { style: 'currency', currency, minimumFractionDigits: 2 }).format(amount)
  } catch {
    return `${amount.toFixed(2)} ${currency}`
  }
}

export const formatNumber = (n: number) =>
  new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 3 }).format(n)

export const formatDate = (value?: string | null) => {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Warsaw' }).format(d)
}

/** IBAN w grupach po 4 znaki, czytelny na wydruku. */
export const formatIban = (iban?: string | null) =>
  (iban ?? '').replace(/\s+/g, '').toUpperCase().replace(/(.{4})/g, '$1 ').trim()

export const PAYMENT_METHODS: Record<string, string> = {
  bank_transfer: 'Przelew bankowy / Bank transfer',
  stripe: 'Karta (Stripe) / Card',
  paypal: 'PayPal',
  cash: 'Gotówka / Cash',
  other: 'Inna / Other',
}

/** Adnotacja VAT na fakturze zależnie od rozliczenia (pole vatTreatment faktury). */
export const VAT_NOTES: Record<string, string> = {
  eu_b2b: 'Reverse charge: VAT to be accounted for by the recipient (Art. 196 Council Directive 2006/112/EC). / Odwrotne obciążenie.',
  eu_b2c: 'VAT charged at the rate of the customer\u2019s Member State and declared via the One-Stop Shop (OSS).',
  non_eu: 'Outside the scope of EU VAT: place of supply outside the EU. / Usługa poza zakresem VAT UE.',
}
