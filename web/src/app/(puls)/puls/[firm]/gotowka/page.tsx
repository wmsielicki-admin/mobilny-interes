import { Suspense } from 'react'

import { currentMonth, monthLabel } from '@/lib/puls/calc'
import { getCash, getFirm, pulsContext } from '@/lib/puls/server'
import { isMonth } from '@/lib/puls/types'
import { MonthPicker } from '../../_components/MonthPicker'
import { CashEditor } from './CashEditor'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Gotówka' }

export default async function CashPage({ params, searchParams }: { params: Promise<{ firm: string }>; searchParams: Promise<{ m?: string }> }) {
  const { user, payload } = await pulsContext()
  const firm = (await getFirm(payload, user, (await params).firm))!
  const { m } = await searchParams
  const month = isMonth(m) ? m : currentMonth()
  const { rows, fromMonth } = await getCash(payload, firm.id, month, firm.settings)
  return (
    <>
      <div className="p-head">
        <div>
          <h1>Gotówka</h1>
          <p>{monthLabel(month)}: środki na kontach, wpływy i wypłaty. Ile zostaje po opłaceniu zobowiązań.</p>
        </div>
        <Suspense>
          <MonthPicker month={month} />
        </Suspense>
      </div>
      <CashEditor key={month} firmId={firm.id} month={month} initial={rows} saved={fromMonth === month} />
    </>
  )
}
