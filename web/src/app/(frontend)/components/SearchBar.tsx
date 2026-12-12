import { Briefcase, MapPin, Search, Wallet } from 'lucide-react'

import { dict, href, type Locale } from '@/lib/i18n'
import { INDUSTRIES } from '@/lib/options'
import { CountrySelect } from './CountrySelect'

// Budżet w złotych (PL) lub w euro (EN); lista ofert przelicza go na walutę każdej oferty
const BUDGETS = { pl: [200000, 500000, 1000000, 2000000, 5000000], en: [50000, 100000, 250000, 500000, 1000000] }

export function SearchBar({ locale, defaults = {} }: { locale: Locale; defaults?: Record<string, string | undefined> }) {
  const t = dict(locale).search
  const fmt = new Intl.NumberFormat(locale === 'pl' ? 'pl-PL' : 'en-GB', { style: 'currency', currency: locale === 'pl' ? 'PLN' : 'EUR', maximumFractionDigits: 0 })
  return (
    <form className="searchbar" action={href(locale, '/listings')} role="search" aria-label={t.label}>
      <label>
        <span><MapPin aria-hidden size={16} /> {t.country}</span>
        <CountrySelect locale={locale} value={defaults.country} empty={t.anyCountry} />
      </label>
      <label>
        <span><Briefcase aria-hidden size={16} /> {t.industry}</span>
        <select name="industry" defaultValue={defaults.industry ?? ''}>
          <option value="">{t.allIndustries}</option>
          {INDUSTRIES.map((o) => <option key={o.value} value={o.value}>{o.label[locale]}</option>)}
        </select>
      </label>
      <label>
        <span><Wallet aria-hidden size={16} /> {t.budget}</span>
        <select name="maxPrice" defaultValue={defaults.maxPrice ?? ''}>
          <option value="">{t.anyBudget}</option>
          {BUDGETS[locale].map((b) => <option key={b} value={b}>{t.upTo} {fmt.format(b)}</option>)}
        </select>
      </label>
      <button className="button primary-dark" type="submit"><Search aria-hidden size={18} /> {t.submit}</button>
    </form>
  )
}
