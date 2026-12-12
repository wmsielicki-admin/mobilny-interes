import { countryOptions } from '@/lib/countries'
import type { Locale } from '@/lib/i18n'

/** Lista krajów z nazwami w języku strony. Najczęstsze kierunki na górze. */
export function CountrySelect({ locale, name = 'country', value, required, empty, id, ariaLabel }: { locale: Locale; name?: string; value?: string; required?: boolean; empty: string; id?: string; ariaLabel?: string }) {
  const { top, all } = countryOptions(locale)
  return (
    <select name={name} id={id} required={required} defaultValue={value ?? ''} aria-label={ariaLabel}>
      <option value="" disabled={required}>{empty}</option>
      <optgroup label="—">
        {top.map((o) => <option key={`top-${o.value}`} value={o.value}>{o.label}</option>)}
      </optgroup>
      <optgroup label="A–Z">
        {all.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </optgroup>
    </select>
  )
}
