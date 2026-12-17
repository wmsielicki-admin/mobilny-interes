import { type CashItem, type Component, type Department, type Rule, type Settings } from './types'

/**
 * Układ z arkusza, w którym firma kurierska z magazynem (podwykonawca sieci paczkowej) prowadzi dziś rozliczenie:
 * trzy działy, ich przychody i koszty z grupami „w tym”, reguły po nazwach dostawców i pozycje gotówki.
 * Wczytywany przyciskiem w Ustawieniach; wszystko da się potem zmienić.
 */
type Row = [name: string, opts?: { group?: string; negative?: boolean; key?: string }]

const K = 'kurier'
const M = 'magazyn'
const A = 'admin'

const revenue: Record<string, Row[]> = {
  [K]: [
    ['Prowizja pure'],
    ['Dopłata paliwowa'],
    ['Dopłata elektryczna'],
    ['Dodatek strukturalny'],
    ['PUDO'],
    ['Dopłata za weryfikację wagi'],
    ['Dopłata za PM'],
    ['RVM I'],
    ['RVM II'],
    ['Korekta prowizji'],
    ['Redukcja dopłaty paliwowej', { negative: true }],
    ['Dopłaty dla kuriera', { group: 'Dopłaty' }],
    ['Dopłaty dla przewoźnika', { group: 'Dopłaty' }],
    ['Redukcja dla przewoźnika', { group: 'Redukcje', negative: true }],
    ['Redukcja dla kuriera', { group: 'Redukcje', negative: true }],
  ],
  [M]: [['Handling stały'], ['Handling zmienny']],
  [A]: [['Premia'], ['Korekta']],
}

const cost: Record<string, Row[]> = {
  [K]: [
    ['Prowizja pure (przewoźnicy)', { group: 'Przewoźnicy' }],
    ['Paletówki', { group: 'Przewoźnicy' }],
    ['Dopłata paliwowa (przewoźnicy)', { group: 'Przewoźnicy' }],
    ['Dodatek strukturalny (przewoźnicy)', { group: 'Przewoźnicy' }],
    ['Noty oddziałowe (spóźnienia, nieterminowość)', { group: 'Przewoźnicy' }],
    ['Dopłata za sobotnie wyjazdy D2D', { group: 'Przewoźnicy' }],
    ['Dodatkowe dopłaty (pomoce)', { group: 'Przewoźnicy' }],
    ['RVM (przewoźnicy)', { group: 'Przewoźnicy' }],
    ['Nota uznaniowa (zwrot)', { group: 'Przewoźnicy' }],
    ['Redukcja dopłaty paliwowej (przewoźnicy)', { group: 'Przewoźnicy', negative: true }],
    ['Zebry', { group: 'Kompensaty', negative: true }],
    ['Drukarki', { group: 'Kompensaty', negative: true }],
    ['Noty od sieci', { group: 'Kompensaty', negative: true }],
    ['Noty oddziałowe w formie noty', { group: 'Kompensaty', negative: true }],
    ['Najem elektryków', { group: 'Kompensaty', negative: true }],
    ['Okleiny', { group: 'Kompensaty', negative: true }],
    ['Ubrania i buty', { group: 'Kompensaty', negative: true }],
    ['Najem urządzeń Zebra', { group: 'Sprzęt i obciążenia' }],
    ['Ładowarki samochodowe', { group: 'Sprzęt i obciążenia' }],
    ['Samochody EV', { group: 'Sprzęt i obciążenia' }],
    ['Dzierżawa rolkontenerów', { group: 'Sprzęt i obciążenia' }],
    ['Wynajem drukarek termicznych', { group: 'Sprzęt i obciążenia' }],
    ['Noty (obciążenia od sieci)', { group: 'Sprzęt i obciążenia' }],
    ['Odzież robocza (Ferpol)', { group: 'Sprzęt i obciążenia', key: 'ferpol' }],
    ['Dzierżawa nośników Big Bag', { group: 'Sprzęt i obciążenia' }],
    ['Hadatap', { key: 'hadatap' }],
    ['Wynagrodzenie kierownika z premią'],
    ['Paliwo kierownika'],
    ['Paliwo inne'],
    ['Pracownicy serwisu kurierskiego'],
    ['Karty na kawę', { key: 'kofeina' }],
  ],
  [M]: [
    ['Agencja pracy Getswork (HR)', { group: 'Agencje pracy', key: 'getswork' }],
    ['Agencja pracy w logistyce (Mega Job)', { group: 'Agencje pracy', key: 'megajob' }],
    ['Pracownicy magazynowi', { group: 'Pracownicy' }],
    ['Pracownicy operacji', { group: 'Pracownicy' }],
    ['Pracownicy HR', { group: 'Pracownicy' }],
    ['Czynsz', { key: 'czynsz' }],
    ['Energia elektryczna'],
    ['Ubezpieczenie OCP'],
    ['Toalety przenośne (Toi Toi)', { key: 'toitoi' }],
    ['Dzierżawa linii sortujących'],
    ['Folia i etykiety'],
    ['Equork', { key: 'equork' }],
    ['MMHT', { key: 'mmht' }],
    ['Hale namiotowe (Elmark)', { key: 'elmark' }],
    ['Dodatkowe'],
  ],
  [A]: [
    ['Pracownicy administracji', { group: 'Wynagrodzenia' }],
    ['Wynagrodzenie 2', { group: 'Wynagrodzenia' }],
    ['Solid', { key: 'solid' }],
    ['Paliwo (administracja)'],
    ['Dystrybutor wody'],
    ['BDO'],
    ['Sprzątanie (Duo-Błysk)', { key: 'duoblysk' }],
    ['Telefony (Play)', { key: 'play' }],
    ['Internet (Orange, Telenecik)', { key: 'internet' }],
    ['Księgowość online (wFirma)', { key: 'wfirma' }],
    ['Odpady (Eko Region)', { key: 'ekoregion' }],
    ['Waster', { key: 'waster' }],
    ['Artykuły biurowe (Euronet)', { key: 'euronet' }],
    ['Pragma Go', { key: 'pragma' }],
    ['Centrum Techniki Biurowej', { key: 'ctb' }],
    ['Tonery i dodatkowe koszty biura'],
  ],
}

/** Teksty z faktur (nazwa dostawcy) → składnik. Dopasowanie bez wielkości liter i polskich znaków. */
const VENDOR_RULES: [match: string, key: string][] = [
  ['Ferpol', 'ferpol'],
  ['Hadatap', 'hadatap'],
  ['Kofeina', 'kofeina'],
  ['Getswork', 'getswork'],
  ['Mega Job', 'megajob'],
  ['Toi Toi', 'toitoi'],
  ['Equork', 'equork'],
  ['MMHT', 'mmht'],
  ['Elmark', 'elmark'],
  ['Solid', 'solid'],
  ['Duo-Błysk', 'duoblysk'],
  ['Play', 'play'],
  ['Orange', 'internet'],
  ['Telenecik', 'internet'],
  ['wFirma', 'wfirma'],
  ['Eko Region', 'ekoregion'],
  ['Waster', 'waster'],
  ['Euronet', 'euronet'],
  ['Pragma', 'pragma'],
  ['Centrum Techniki Biurowej', 'ctb'],
  ['Głuszek', 'czynsz'],
]

const CASH: CashItem[] = [
  { type: 'account', name: 'Środki na koncie ERSTE' },
  { type: 'account', name: 'Środki na koncie PKO' },
  { type: 'in', name: 'Wpływ' },
  { type: 'out', name: 'Przewoźnicy' },
  { type: 'out', name: 'Kreski' },
  { type: 'out', name: 'ZUS' },
]

export function courierTemplate(): Settings {
  const departments: Department[] = [
    { key: K, name: 'Serwis kurierski' },
    { key: M, name: 'Operacje magazynowe', unit: 'paczki' },
    { key: A, name: 'Administracja' },
  ]
  const components: Component[] = []
  const byKey = new Map<string, string>()
  let n = 0
  const add = (dept: string, kind: Component['kind'], [name, o]: Row) => {
    const id = `t${++n}`
    components.push({ id, name, kind, department: dept, ...(o?.group ? { group: o.group } : {}), ...(o?.negative ? { negative: true } : {}) })
    if (o?.key) byKey.set(o.key, id)
  }
  for (const d of departments) {
    for (const r of revenue[d.key] ?? []) add(d.key, 'revenue', r)
    for (const r of cost[d.key] ?? []) add(d.key, 'cost', r)
  }
  const rules: Rule[] = VENDOR_RULES.filter(([, key]) => byKey.has(key)).map(([match, key], i) => ({ id: `tr${i + 1}`, match, source: 'invoices', component: byKey.get(key)! }))
  return { departments, components, rules, split: {}, mappings: {}, cash: CASH.map((c) => ({ ...c })) }
}
