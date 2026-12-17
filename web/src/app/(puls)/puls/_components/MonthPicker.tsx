'use client'

import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import { prevMonth } from '@/lib/puls/calc'

const NAMES = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień']

/** Wybór miesiąca po polsku (strzałki, miesiąc, rok). Zmienia parametr ?m= w adresie. */
export function MonthPicker({ month }: { month: string }) {
  const router = useRouter()
  const path = usePathname()
  const params = useSearchParams()
  const [y, m] = month.split('-').map(Number)
  const now = new Date().getFullYear()
  const years = Array.from({ length: Math.max(now, y) - Math.min(now - 5, y) + 2 }, (_, i) => Math.min(now - 5, y) + i)
  const go = (next: string) => {
    const q = new URLSearchParams(params.toString())
    q.set('m', next)
    router.push(`${path}?${q.toString()}`)
  }
  const set = (yy: number, mm: number) => go(`${yy}-${String(mm).padStart(2, '0')}`)
  return (
    <div className="p-inline" style={{ gap: 6 }}>
      <button type="button" className="p-btn small" onClick={() => go(prevMonth(month))} aria-label="Poprzedni miesiąc">
        <ChevronLeft size={16} aria-hidden />
      </button>
      <select className="p-select" style={{ width: 'auto' }} value={m} onChange={(e) => set(y, Number(e.target.value))} aria-label="Miesiąc">
        {NAMES.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
      </select>
      <select className="p-select" style={{ width: 'auto' }} value={y} onChange={(e) => set(Number(e.target.value), m)} aria-label="Rok">
        {years.map((yy) => <option key={yy} value={yy}>{yy}</option>)}
      </select>
      <button type="button" className="p-btn small" onClick={() => go(prevMonth(month, -1))} aria-label="Następny miesiąc">
        <ChevronRight size={16} aria-hidden />
      </button>
    </div>
  )
}
