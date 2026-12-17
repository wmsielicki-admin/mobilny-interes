import { redirect } from 'next/navigation'

import { listFirms, pulsContext, pulsGate } from '@/lib/puls/server'
import { Top } from '../_components/Top'
import { TwoFactorSetup } from '../_components/TwoFactor'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Bezpieczeństwo konta' }

export default async function PulsSecurity() {
  const { user, payload, admin } = await pulsContext()
  const gate = pulsGate(user, '/puls/bezpieczenstwo')
  if (gate) redirect(gate)
  // Konta zespołu ustawiają kod w panelu (ten sam kod działa w Pulsie)
  if (admin) redirect('/admin/dwuetapowa')
  if ((await listFirms(payload, user)).length === 0) redirect('/puls')
  return (
    <>
      <Top />
      <main className="p-main shell">
        <div className="p-head">
          <div>
            <h1>Bezpieczeństwo konta</h1>
            <p>Kod logowania: oprócz hasła podajesz 6-cyfrowy kod, który zmienia się co 30 sekund.</p>
          </div>
        </div>
        <TwoFactorSetup />
      </main>
    </>
  )
}
