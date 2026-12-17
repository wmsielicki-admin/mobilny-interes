'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Download } from 'lucide-react'

import { applyTemplateAction, type ActionResult } from '../../actions'
import { Msg } from '../../_components/Forms'

/** Widoczny od razu: układ z arkusza (działy z Administracją, pozycje, reguły) zapisany jednym kliknięciem. */
export function TemplateBanner({ firmId, isDefault }: { firmId: number; isDefault: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [state, setState] = useState<ActionResult>({})
  const run = () => {
    if (!window.confirm('Wczytać i zapisać układ z arkusza: Serwis kurierski, Operacje magazynowe, Administracja, ok. 70 pozycji i reguły dostawców? Obecne działy i pozycje zostaną zastąpione, a wczytane faktury przypisane na nowo według reguł.')) return
    start(async () => {
      setState(await applyTemplateAction(firmId))
      router.refresh()
    })
  }
  return (
    <section className="p-card" style={isDefault ? { borderColor: 'var(--p-accent)', boxShadow: '0 0 0 1px var(--p-accent)' } : undefined}>
      <div className="p-card-head" style={{ marginBottom: 0 }}>
        <div>
          <h2>Układ z arkusza</h2>
          <p>
            {isDefault
              ? 'Działy mają jeszcze nazwy startowe. Jednym kliknięciem ustawisz układ z arkusza: Serwis kurierski, Operacje magazynowe (z paczkami) i Administracja, ok. 70 pozycji oraz reguły dostawców. Wszystko zapisze się od razu.'
              : 'Możesz w każdej chwili przywrócić układ z arkusza (zastąpi obecne działy i pozycje).'}
          </p>
        </div>
        <button type="button" className={`p-btn ${isDefault ? 'primary' : 'small'}`} disabled={pending} onClick={run}>
          <Download aria-hidden /> {pending ? 'Zapisuję…' : 'Wczytaj układ z arkusza i zapisz'}
        </button>
      </div>
      <div style={{ marginTop: state.message || state.error ? 12 : 0 }}><Msg state={state} /></div>
    </section>
  )
}
