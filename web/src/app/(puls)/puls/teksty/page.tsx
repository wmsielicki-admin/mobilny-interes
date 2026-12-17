import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'

import { getPulsTexts, pulsContext, pulsGate } from '@/lib/puls/server'
import { Top } from '../_components/Top'
import { TextsEditor } from './TextsEditor'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Teksty Pulsu' }

/** Edytor wszystkich napisów Pulsu Firmy (tylko administrator platformy, wspólne dla wszystkich firm). */
export default async function PulsTextsPage() {
  const { user, payload, admin } = await pulsContext()
  const gate = pulsGate(user, '/puls/teksty')
  if (gate) redirect(gate)
  if (!admin) notFound()
  const overrides = await getPulsTexts(payload)
  return (
    <>
      <Top />
      <main className="p-main shell">
        <div className="p-head">
          <div>
            <h1>Teksty Pulsu</h1>
            <p>Wszystkie napisy z ekranów Pulsu Firmy, pogrupowane po ekranach. Przepisz tekst w polu i zapisz. Zmiany widać od razu we wszystkich firmach.</p>
          </div>
          <Link href="/admin#setup" className="p-btn small">Wróć do panelu</Link>
        </div>
        <TextsEditor initial={overrides} />
      </main>
    </>
  )
}
