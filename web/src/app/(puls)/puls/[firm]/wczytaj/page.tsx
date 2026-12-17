import { Suspense } from 'react'

import { currentMonth, monthLabel } from '@/lib/puls/calc'
import { getFirm, getMonth, pulsContext } from '@/lib/puls/server'
import { isMonth } from '@/lib/puls/types'
import { MonthPicker } from '../../_components/MonthPicker'
import { Importer } from './Importer'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Wczytaj raport' }

export default async function ImportPage({ params, searchParams }: { params: Promise<{ firm: string }>; searchParams: Promise<{ m?: string }> }) {
  const { user, payload } = await pulsContext()
  const firm = (await getFirm(payload, user, (await params).firm))!
  const { m } = await searchParams
  const month = isMonth(m) ? m : currentMonth()
  const data = await getMonth(payload, firm.id, month)
  return (
    <>
      <div className="p-head">
        <div>
          <h1>Wczytaj raport</h1>
          <p>Za miesiąc: <strong>{monthLabel(month)}</strong>. Plik czytamy w przeglądarce; zapisujemy tylko opis i kwotę z każdego wiersza.</p>
        </div>
        <Suspense>
          <MonthPicker month={month} />
        </Suspense>
      </div>
      <Importer key={month} firmId={firm.id} month={month} settings={firm.settings} existing={data.imports.map((i) => i.source)} />
    </>
  )
}
