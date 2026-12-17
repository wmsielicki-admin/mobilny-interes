import { canManage, getFirm, pulsContext } from '@/lib/puls/server'
import { ksefPublic, saldeoPublic } from '@/lib/puls/secret'
import { AddMemberForm } from '../../_components/Forms'
import { Members } from './Members'
import { KsefForm } from './KsefForm'
import { SaldeoForm } from './SaldeoForm'
import { SettingsEditor } from './SettingsEditor'
import { TemplateBanner } from './TemplateBanner'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Ustawienia' }

export default async function SettingsPage({ params }: { params: Promise<{ firm: string }> }) {
  const { user, payload, admin } = await pulsContext()
  const firm = (await getFirm(payload, user, (await params).firm))!
  const doc = await payload.findByID({ collection: 'puls-firms', id: firm.id, overrideAccess: true, depth: 0 })
  const saldeo = saldeoPublic((doc as { saldeo?: unknown }).saldeo)
  const ksef = ksefPublic((doc as { ksef?: unknown }).ksef)
  const manage = canManage(user, firm)
  const members = firm.memberIds.length
    ? (await payload.find({ collection: 'users', where: { id: { in: firm.memberIds } }, overrideAccess: true, depth: 0, limit: 100 })).docs.map((u) => ({ id: u.id as number, email: u.email, name: u.name ?? '', manager: firm.managerIds.includes(u.id as number) }))
    : []
  return (
    <>
      <div className="p-head">
        <div>
          <h1>Ustawienia</h1>
          <p>Działy, składniki przychodów i kosztów, reguły przypisania oraz połączenia z Saldeo Smart i KSeF.</p>
        </div>
      </div>
      <div className="p-stack">
        <TemplateBanner firmId={firm.id} isDefault={firm.settings.departments.every((d) => /^Dział \d+$/.test(d.name))} />
        <SettingsEditor key={`${firm.settings.departments.map((d) => d.key + d.name).join('|')}:${firm.settings.components.length}:${firm.settings.rules.length}`} firmId={firm.id} name={firm.name} initial={firm.settings} />
        <SaldeoForm firmId={firm.id} saldeo={saldeo} />
        <KsefForm firmId={firm.id} ksef={ksef} />
        <section className="p-card" id="osoby">
          <div className="p-card-head">
            <div>
              <h2>Osoby z dostępem</h2>
              <p>Każda z tych osób widzi i edytuje dane tej firmy. Właściciel dodaje i usuwa osoby.{!manage && ' Nową osobę dodaje właściciel.'}</p>
            </div>
          </div>
          <Members firmId={firm.id} members={members} canEdit={manage} admin={admin} selfId={user!.id as number} />
          {manage && <div style={{ marginTop: 14 }}><AddMemberForm firmId={firm.id} /></div>}
        </section>
      </div>
    </>
  )
}
