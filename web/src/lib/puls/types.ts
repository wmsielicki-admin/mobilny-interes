/**
 * Puls Firmy: osobny pulpit kosztów i rentowności firmy (niezależny od marketplace'u).
 * Ustawienia firmy i dane miesięcy trzymamy jako JSON w dwóch kolekcjach (puls-firms, puls-months).
 */
export type Kind = 'revenue' | 'cost'
/** Skąd pochodzi wiersz: wpis ręczny albo jeden z trzech miesięcznych raportów. */
export type Source = 'manual' | 'revenue' | 'invoices' | 'payroll'
export const IMPORT_SOURCES = ['revenue', 'invoices', 'payroll'] as const
export type ImportSource = (typeof IMPORT_SOURCES)[number]

/** Klucz działu albo „shared”: koszt/przychód wspólny, dzielony między działy wg udziałów. */
export const SHARED = 'shared'

export type Department = { key: string; name: string }
export type Component = { id: string; name: string; kind: Kind; department: string }
/** Reguła przypisania: wiersz raportu, którego tekst zawiera `match`, trafia do składnika `component`. */
export type Rule = { id: string; match: string; source: ImportSource | 'any'; component: string }
/** Które kolumny raportu czytamy (po nazwach nagłówków, żeby kolejność kolumn mogła się zmieniać). */
export type Mapping = { textCols: string[]; amountCol: string }

export type Settings = {
  departments: Department[]
  components: Component[]
  rules: Rule[]
  /** Udział działów w kosztach wspólnych, w procentach. Brak/zero = po równo. */
  split: Record<string, number>
  mappings: Partial<Record<ImportSource, Mapping>>
}

export type Line = {
  id: string
  component: string
  amount: number
  source: Source
  /** Tekst z raportu (kontrahent, opis, pracownik), żeby było wiadomo, skąd kwota. */
  text?: string
  importId?: string
}

export type ImportInfo = { id: string; source: ImportSource; fileName: string; at: string; rows: number; total: number }

export const SOURCE_LABELS: Record<Source, string> = {
  manual: 'Wpis ręczny',
  revenue: 'Raport przychodów',
  invoices: 'Faktury kosztowe (Saldeo)',
  payroll: 'Listy płac (Saldeo)',
}

export const KIND_LABELS: Record<Kind, string> = { revenue: 'Przychód', cost: 'Koszt' }

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

/** Startowa struktura: 3 działy, po kilka typowych składników. Wszystko da się zmienić w ustawieniach. */
export function defaultSettings(): Settings {
  const departments: Department[] = [
    { key: 'd1', name: 'Dział 1' },
    { key: 'd2', name: 'Dział 2' },
    { key: 'd3', name: 'Dział 3' },
  ]
  const components: Component[] = []
  for (const d of departments) {
    components.push({ id: `${d.key}-rev`, name: 'Sprzedaż usług', kind: 'revenue', department: d.key })
    components.push({ id: `${d.key}-staff`, name: 'Wynagrodzenia', kind: 'cost', department: d.key })
    components.push({ id: `${d.key}-agency`, name: 'Agencje pracy', kind: 'cost', department: d.key })
  }
  components.push({ id: 'sh-rent', name: 'Czynsze', kind: 'cost', department: SHARED })
  components.push({ id: 'sh-lease', name: 'Leasingi i najem sprzętu', kind: 'cost', department: SHARED })
  components.push({ id: 'sh-materials', name: 'Materiały eksploatacyjne', kind: 'cost', department: SHARED })
  components.push({ id: 'sh-other', name: 'Inne koszty', kind: 'cost', department: SHARED })
  return { departments, components, rules: [], split: {}, mappings: {} }
}

/** Ustawienia z bazy (JSON) uzupełnione o brakujące pola, odporne na stare/niepełne dane. */
export function normalizeSettings(raw: unknown): Settings {
  const d = defaultSettings()
  if (!raw || typeof raw !== 'object') return d
  const s = raw as Partial<Settings>
  return {
    departments: Array.isArray(s.departments) && s.departments.length ? s.departments : d.departments,
    components: Array.isArray(s.components) ? s.components : d.components,
    rules: Array.isArray(s.rules) ? s.rules : [],
    split: s.split && typeof s.split === 'object' ? s.split : {},
    mappings: s.mappings && typeof s.mappings === 'object' ? s.mappings : {},
  }
}

export const isMonth = (m: unknown): m is string => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m)
