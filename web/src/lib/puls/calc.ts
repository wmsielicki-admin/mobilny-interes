import { QTY_PREFIX, SHARED, type CashRow, type Component, type Kind, type Line, type Settings } from './types'

export type ComponentTotal = { id: string; name: string; kind: Kind; amount: number; group?: string }
export type DeptResult = {
  key: string
  name: string
  revenue: number
  /** Koszty przypisane wprost do działu. */
  costDirect: number
  /** Część kosztów wspólnych przypadająca na dział (wg udziałów). */
  costShared: number
  cost: number
  result: number
  /** Rentowność w % (wynik / przychód). null, gdy dział nie ma przychodu. */
  margin: number | null
  share: number
  components: ComponentTotal[]
  /** Liczba sztuk (np. paczek), jeśli dział ją liczy i jest wpisana; przychód i koszt na sztukę. */
  unit?: string
  volume: number | null
  revenuePerUnit: number | null
  costPerUnit: number | null
}
export type MonthResult = {
  departments: DeptResult[]
  shared: { revenue: number; cost: number; components: ComponentTotal[] }
  totals: { revenue: number; cost: number; result: number; margin: number | null }
  /** Kwoty z wierszy bez przypisanego składnika (np. usunięty składnik): pokazujemy jako ostrzeżenie. */
  unassigned: number
}

export const round2 = (n: number) => Math.round(n * 100) / 100
export const marginOf = (result: number, revenue: number) => (revenue > 0 ? round2((result / revenue) * 100) : null)

/** Udziały działów w kosztach wspólnych jako ułamki sumujące się do 1. Brak/zero/błąd = po równo. */
export function shares(settings: Settings): Record<string, number> {
  const keys = settings.departments.map((d) => d.key)
  const raw = keys.map((k) => {
    const v = Number(settings.split?.[k])
    return Number.isFinite(v) && v > 0 ? v : 0
  })
  const sum = raw.reduce((a, b) => a + b, 0)
  const out: Record<string, number> = {}
  keys.forEach((k, i) => (out[k] = sum > 0 ? raw[i] / sum : 1 / keys.length))
  return out
}

function totalsByComponent(lines: Line[], components: Component[]) {
  const byId = new Map(components.map((c) => [c.id, c]))
  const sums = new Map<string, number>()
  let unassigned = 0
  for (const l of lines) {
    const amount = Number(l.amount)
    if (!Number.isFinite(amount) || String(l.component).startsWith(QTY_PREFIX)) continue
    if (!byId.has(l.component)) {
      unassigned += amount
      continue
    }
    sums.set(l.component, (sums.get(l.component) ?? 0) + amount)
  }
  return { byId, sums, unassigned: round2(unassigned) }
}

/** Wynik miesiąca (lub dowolnego zbioru wierszy, np. całego roku): przychód, koszt i rentowność działów. */
export function compute(settings: Settings, lines: Line[]): MonthResult {
  const { byId, sums, unassigned } = totalsByComponent(lines, settings.components)
  const sh = shares(settings)
  // Składnik „odejmowany” (redukcja, kompensata) zawsze pomniejsza sumę, niezależnie od znaku w raporcie
  const comp = (c: Component): ComponentTotal => {
    const raw = sums.get(c.id) ?? 0
    return { id: c.id, name: c.name, kind: c.kind, amount: round2(c.negative ? -Math.abs(raw) : raw) || 0, group: c.group?.trim() || undefined }
  }
  const qty = volumes(lines)

  const sharedComps = settings.components.filter((c) => c.department === SHARED || !settings.departments.some((d) => d.key === c.department)).map(comp)
  const sharedRevenue = sharedComps.filter((c) => c.kind === 'revenue').reduce((a, c) => a + c.amount, 0)
  const sharedCost = sharedComps.filter((c) => c.kind === 'cost').reduce((a, c) => a + c.amount, 0)

  const departments: DeptResult[] = settings.departments.map((d) => {
    const components = settings.components.filter((c) => c.department === d.key).map(comp)
    const revenue = components.filter((c) => c.kind === 'revenue').reduce((a, c) => a + c.amount, 0) + sharedRevenue * sh[d.key]
    const costDirect = components.filter((c) => c.kind === 'cost').reduce((a, c) => a + c.amount, 0)
    const costShared = sharedCost * sh[d.key]
    const cost = costDirect + costShared
    const result = revenue - cost
    const volume = d.unit?.trim() && qty[d.key] > 0 ? qty[d.key] : null
    return {
      unit: d.unit?.trim() || undefined,
      volume,
      revenuePerUnit: volume ? Math.round((revenue / volume) * 10000) / 10000 : null,
      costPerUnit: volume ? Math.round((cost / volume) * 10000) / 10000 : null,
      key: d.key,
      name: d.name,
      revenue: round2(revenue),
      costDirect: round2(costDirect),
      costShared: round2(costShared),
      cost: round2(cost),
      result: round2(result),
      margin: marginOf(result, revenue),
      share: sh[d.key],
      components,
    }
  })
  void byId
  const revenue = round2(departments.reduce((a, d) => a + d.revenue, 0))
  const cost = round2(departments.reduce((a, d) => a + d.cost, 0))
  const result = round2(revenue - cost)
  return {
    departments,
    shared: { revenue: round2(sharedRevenue), cost: round2(sharedCost), components: sharedComps },
    totals: { revenue, cost, result, margin: marginOf(result, revenue) },
    unassigned,
  }
}

/** Liczba sztuk na dział (suma wierszy `qty:<dział>`, np. z kilku miesięcy). */
export function volumes(lines: Line[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const l of lines) {
    if (!String(l.component).startsWith(QTY_PREFIX)) continue
    const n = Number(l.amount)
    if (!Number.isFinite(n)) continue
    const k = l.component.slice(QTY_PREFIX.length)
    out[k] = (out[k] ?? 0) + n
  }
  return out
}

/** Poprzedni miesiąc w formacie RRRR-MM. */
export function prevMonth(m: string, by = 1): string {
  const [y, mo] = m.split('-').map(Number)
  const d = new Date(Date.UTC(y, mo - 1 - by, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

export function currentMonth(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień']
const MONTHS_SHORT = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru']
export const monthLabel = (m: string) => {
  const [y, mo] = m.split('-').map(Number)
  return `${MONTHS[mo - 1]} ${y}`
}
export const monthShort = (m: string) => {
  const [y, mo] = m.split('-').map(Number)
  return `${MONTHS_SHORT[mo - 1]} ${String(y).slice(2)}`
}

const pln = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN', maximumFractionDigits: 0 })
const pln2 = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN', minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const fmtPLN = (n: number, cents = false) => (cents ? pln2 : pln).format(n)
export const fmtPct = (n: number | null) => (n == null ? '–' : `${n.toLocaleString('pl-PL', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%`)

/** Gotówka jak w arkuszu: środki na kontach + wpływy − wypłaty = zostaje. */
export function cashSummary(rows: CashRow[]) {
  const sum = (t: CashRow['type']) => round2(rows.filter((r) => r.type === t).reduce((a, r) => a + (r.amount ?? 0), 0))
  const accounts = sum('account')
  const inflow = sum('in')
  const outflow = sum('out')
  return { accounts, inflow, available: round2(accounts + inflow), outflow, left: round2(accounts + inflow - outflow) }
}
