import { Briefcase, MapPin, Search, Wallet } from 'lucide-react'

import { INDUSTRIES } from '@/lib/options'

const BUDGETS = [
  { value: '', label: 'Any budget' },
  { value: '50000', label: 'Up to 50,000' },
  { value: '100000', label: 'Up to 100,000' },
  { value: '250000', label: 'Up to 250,000' },
  { value: '500000', label: 'Up to 500,000' },
  { value: '1000000', label: 'Up to 1,000,000' },
]

export function SearchBar({ defaults = {} }: { defaults?: Record<string, string | undefined> }) {
  return (
    <form className="searchbar" action="/listings" role="search" aria-label="Search businesses">
      <label>
        <span><MapPin aria-hidden size={16} /> Country</span>
        <input name="country" placeholder="Any country" defaultValue={defaults.country} />
      </label>
      <label>
        <span><Briefcase aria-hidden size={16} /> Industry</span>
        <select name="industry" defaultValue={defaults.industry ?? ''}>
          <option value="">All industries</option>
          {INDUSTRIES.map((o) => <option key={o.value} value={o.value}>{o.label.en}</option>)}
        </select>
      </label>
      <label>
        <span><Wallet aria-hidden size={16} /> Budget</span>
        <select name="maxPrice" defaultValue={defaults.maxPrice ?? ''}>
          {BUDGETS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
        </select>
      </label>
      <button className="button primary-dark" type="submit"><Search aria-hidden size={18} /> Search</button>
    </form>
  )
}
