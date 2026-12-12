/**
 * Kraje jako kody ISO 3166-1 alfa-2. Nazwy wyświetlamy w języku strony (Intl.DisplayNames),
 * więc „PT” to „Portugalia” po polsku i „Portugal” po angielsku.
 */
export const COUNTRY_CODES = (
  'AD AE AF AG AI AL AM AO AR AT AU AW AZ BA BB BD BE BF BG BH BI BJ BM BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ ' +
  'DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GI GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP ' +
  'KE KG KH KI KM KN KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO ' +
  'NP NZ OM PA PE PG PH PK PL PR PS PT PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TC TD TG TH TJ TL TM TN TO ' +
  'TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VN VU WS XK YE ZA ZM ZW'
).split(' ')

type Lang = 'pl' | 'en'
const names: Record<Lang, Intl.DisplayNames> = {
  pl: new Intl.DisplayNames(['pl'], { type: 'region' }),
  en: new Intl.DisplayNames(['en'], { type: 'region' }),
}

export const countryName = (code: string | null | undefined, locale: Lang = 'pl') => {
  if (!code) return ''
  try {
    return names[locale].of(code.toUpperCase()) ?? code
  } catch {
    return code
  }
}

/** Opcje do pola select w Payload (etykiety PL/EN w panelu). */
export const COUNTRY_OPTIONS = COUNTRY_CODES.map((value) => ({
  value,
  label: { pl: countryName(value, 'pl'), en: countryName(value, 'en') },
}))

/** Lista do formularzy na stronie, posortowana po nazwie w języku strony. Polska i popularne kierunki na górze. */
export const PRIORITY_COUNTRIES = ['PL', 'DE', 'AT', 'ES', 'PT', 'IT', 'GB', 'US', 'AE', 'CY']
export function countryOptions(locale: Lang) {
  const collator = new Intl.Collator(locale)
  const all = COUNTRY_CODES.map((value) => ({ value, label: countryName(value, locale) })).sort((a, b) => collator.compare(a.label, b.label))
  const top = PRIORITY_COUNTRIES.map((value) => ({ value, label: countryName(value, locale) }))
  return { top, all }
}

const norm = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
/** Kod kraju z wpisanej nazwy (PL lub EN) albo z kodu. Służy do migracji starych danych i do wyszukiwania. */
export function countryCodeFromName(input: string | null | undefined): string | null {
  if (!input) return null
  const n = norm(input)
  if (n.length === 2 && COUNTRY_CODES.includes(n.toUpperCase())) return n.toUpperCase()
  for (const code of COUNTRY_CODES) {
    if (norm(countryName(code, 'pl')) === n || norm(countryName(code, 'en')) === n) return code
  }
  return null
}
