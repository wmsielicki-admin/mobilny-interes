import { Suspense } from 'react'

import { currentMonth, monthLabel } from '@/lib/puls/calc'
import { getFirm, getMonth, monthsWithData, pulsContext } from '@/lib/puls/server'
import { isMonth } from '@/lib/puls/types'
import { MonthPicker } from '../../_components/MonthPicker'
import { MonthEditor } from './MonthEditor'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Dane miesiąca' }

export default async function MonthData({ params, searchParams }: { params: Promise<{ firm: string }>; searchParams: Promise<{ m?: string }> }) {
  const { user, payload } = await pulsContext()
  const firm = (await getFirm(payload, user, (await params).firm))!
  const { m } = await searchParams
  const month = isMonth(m) ? m : ((await monthsWithData(payload, firm.id)).at(-1) ?? currentMonth())
  const data = await getMonth(payload, firm.id, month)
  return (
    <>
      <div className="p-head">
        <div>
          <h1>Dane miesiąca</h1>
          <p>{monthLabel(month)}: kwoty z raportów i wpisy ręczne.</p>
        </div>
        <Suspense>
          <MonthPicker month={month} />
        </Suspense>
      </div>
      <MonthEditor key={month} firmId={firm.id} month={month} settings={firm.settings} lines={data.lines} imports={data.imports} />
    </>
  )
}
