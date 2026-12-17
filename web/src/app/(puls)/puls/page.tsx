import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Building2, Type } from 'lucide-react'

import { listFirms, pulsContext, pulsGate } from '@/lib/puls/server'
import { Top } from './_components/Top'
import { CreateFirmForm } from './_components/Forms'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Firmy' }

export default async function PulsHome() {
  const { user, payload, admin } = await pulsContext()
  const gate = pulsGate(user, '/puls')
  if (gate) redirect(gate)
  const firms = await listFirms(payload, user)
  if (firms.length === 1 && !admin) redirect(`/puls/${firms[0].id}`)
  return (
    <>
      <Top />
      <main className="p-main shell">
        <div className="p-head">
          <div>
            <h1>Firmy</h1>
            <p>Pulpit kosztów, przychodów i rentowności działów.</p>
          </div>
        </div>
        {firms.length === 0 && !admin && (
          <div className="p-card p-empty">
            <h2>Nie masz jeszcze dostępu do żadnej firmy</h2>
            <p>Poproś administratora o dodanie Twojego adresu e-mail do firmy.</p>
          </div>
        )}
        <div className="p-grid p-depts">
          {firms.map((f) => (
            <Link key={f.id} href={`/puls/${f.id}`} className="p-card" style={{ display: 'flex', gap: 12, alignItems: 'center', color: 'inherit' }}>
              <Building2 size={22} color="#4338ca" aria-hidden />
              <div>
                <h3>{f.name}</h3>
                <span className="p-muted">{f.settings.departments.length} działy · {f.memberIds.length} os. z dostępem</span>
              </div>
            </Link>
          ))}
        </div>
        {admin && (
          <section className="p-card" style={{ marginTop: 20 }}>
            <div className="p-card-head">
              <div>
                <h2>Dodaj firmę</h2>
                <p>Widzisz to jako administrator. Po dodaniu ustawisz działy i dodasz osoby z dostępem.</p>
              </div>
            </div>
            <CreateFirmForm />
          </section>
        )}
        {admin && (
          <section className="p-card" style={{ marginTop: 20 }}>
            <div className="p-card-head">
              <div>
                <h2>Teksty Pulsu</h2>
                <p>Wszystkie napisy z ekranów Pulsu w jednym miejscu: przepisz to, co nie pasuje. Zmiany obejmują wszystkie firmy.</p>
              </div>
              <Link href="/puls/teksty" className="p-btn"><Type aria-hidden /> Zmień teksty</Link>
            </div>
          </section>
        )}
      </main>
    </>
  )
}
