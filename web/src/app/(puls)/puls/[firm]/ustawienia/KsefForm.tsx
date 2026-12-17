'use client'

import { useActionState } from 'react'
import { KeyRound } from 'lucide-react'

import type { KsefPublic } from '@/lib/puls/secret'
import { saveKsefAction } from '../../actions'
import { Msg } from '../../_components/Forms'

export function KsefForm({ firmId, ksef }: { firmId: number; ksef: KsefPublic }) {
  const [state, action, pending] = useActionState(saveKsefAction, {})
  return (
    <section className="p-card" id="ksef">
      <div className="p-card-head">
        <div>
          <h2><KeyRound size={17} aria-hidden style={{ verticalAlign: -2 }} /> Połączenie z KSeF</h2>
          <p>Bezpośredni dostęp do faktur kosztowych w Krajowym Systemie e-Faktur, niezależnie od Saldeo. Wystarczy jedno z połączeń.</p>
        </div>
        {ksef.hasToken && <span className="p-badge pos">Token zapisany (…{ksef.tokenEnd})</span>}
      </div>
      <div className="p-grid p-two">
        <div>
          <h3 style={{ marginBottom: 8 }}>Skąd wziąć token</h3>
          <ol className="p-steps">
            <li><span>Wejdź do <strong>Aplikacji Podatnika KSeF</strong> (ksef.podatki.gov.pl) i zaloguj się Profilem Zaufanym, e-dowodem albo podpisem kwalifikowanym.</span></li>
            <li><span>Wybierz firmę (kontekst: NIP firmy) i przejdź do <strong>tokenów</strong>.</span></li>
            <li><span>Wygeneruj nowy token, nazwij go np. „Puls Firmy” i zaznacz <strong>tylko dostęp do faktur</strong> (odczyt). Bez wystawiania faktur i bez zarządzania uprawnieniami.</span></li>
            <li><span>Skopiuj token od razu: KSeF pokazuje go tylko raz. Wklej go obok razem z NIP-em firmy.</span></li>
          </ol>
          <p className="p-muted" style={{ marginTop: 12 }}>Token wystarczy do pobierania faktur, nie pozwala ich wystawiać. W każdej chwili możesz go unieważnić w Aplikacji Podatnika KSeF. Zasady ważności tokenów KSeF zmieniają się od 2027 r., więc po nowym roku może być potrzebny nowy token.</p>
        </div>
        <form action={action} className="p-form" autoComplete="off">
          <Msg state={state} />
          <input type="hidden" name="firmId" value={firmId} />
          <label className="p-field">NIP firmy<input className="p-input" name="ksefNip" type="text" defaultValue={ksef.nip} placeholder="np. 5261040828" inputMode="numeric" autoComplete="off" data-1p-ignore="true" data-lpignore="true" data-bwignore="true" data-form-type="other" required /></label>
          <label className="p-field">Token KSeF
            <small>{ksef.hasToken ? 'Zostaw puste, żeby nie zmieniać zapisanego tokenu.' : 'Wklej token wygenerowany w KSeF.'}</small>
            <input className="p-input p-secret" name="ksefKey" type="text" placeholder={ksef.hasToken ? '•••••••• (zapisany)' : 'wklej tutaj'} autoComplete="off" data-1p-ignore="true" data-lpignore="true" data-bwignore="true" data-form-type="other" autoCorrect="off" autoCapitalize="off" spellCheck={false} />
          </label>
          <div className="p-inline">
            <button className="p-btn primary" disabled={pending}>{pending ? 'Zapisywanie…' : 'Zapisz token KSeF'}</button>
            {ksef.hasToken && <button className="p-btn danger" name="remove" value="1" disabled={pending}>Usuń token</button>}
          </div>
          <p className="p-muted" style={{ margin: 0 }}>Token zapisujemy zaszyfrowany. Nikt go już nie zobaczy, także administrator. Automatyczne pobieranie faktur uruchomimy w kolejnym kroku.</p>
        </form>
      </div>
    </section>
  )
}
