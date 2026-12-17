import { notFound, redirect } from 'next/navigation'
import { Suspense } from 'react'

import { getFirm, listFirms, pulsContext, pulsGate } from '@/lib/puls/server'
import { Top } from '../_components/Top'

export const dynamic = 'force-dynamic'

export default async function FirmLayout({ children, params }: { children: React.ReactNode; params: Promise<{ firm: string }> }) {
  const { user, payload } = await pulsContext()
  const { firm: id } = await params
  const gate = pulsGate(user, `/puls/${encodeURIComponent(id)}`)
  if (gate) redirect(gate)
  const firm = await getFirm(payload, user, id)
  if (!firm) notFound()
  const count = (await listFirms(payload, user)).length
  return (
    <>
      <Suspense>
        <Top firm={{ id: firm.id, name: firm.name }} firmCount={count} />
      </Suspense>
      <main className="p-main shell">{children}</main>
    </>
  )
}
