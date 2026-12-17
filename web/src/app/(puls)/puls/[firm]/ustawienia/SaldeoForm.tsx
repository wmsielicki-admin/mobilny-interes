'use client'

import { useActionState } from 'react'
import { KeyRound } from 'lucide-react'

import type { SaldeoPublic } from '@/lib/puls/secret'
import { saveSaldeoAction } from '../../actions'
import { Msg } from '../../_components/Forms'

export function SaldeoForm({ firmId, saldeo }: { firmId: number; saldeo: SaldeoPublic }) {
  const [state, action, pending] = useActionState(saveSaldeoAction, {})
  return (
    <section className="p-card" id="saldeo">
      <div className="p-card-head">
        <div>
          <h2><KeyRound size={17} aria-hidden style={{ verticalAlign: -2 }} /> Połączenie z Saldeo Smart</h2>
          <p>Saldeo pobiera faktury z KSeF co 30 minut. Z tym kluczem Puls będzie pobierał je z Saldeo sam, bez eksportu plików.</p>
        </div>
        {saldeo.hasToken && <span className="p-badge pos">Klucz zapisany (…{saldeo.tokenEnd})</span>}
      </div>
      <div className="p-grid p-two">
        <div>
          <h3 style={{ marginBottom: 8 }}>Skąd wziąć klucz</h3>
          <ol className="p-steps">
            <li><span>Zaloguj się do <strong>Saldeo Smart</strong> kontem administratora firmy.</span></li>
            <li><span>Wejdź w <strong>Konfiguracja</strong> i otwórz <strong>Ustawienia konta</strong>.</span></li>
            <li><span>Przewiń na sam dół, do sekcji <strong>Ustawienia API</strong>, i wygeneruj token.</span></li>
            <li><span>Skopiuj cały token i wklej go obok. Login to adres e-mail, którym logujesz się do Saldeo.</span></li>
            <li><span>Identyfikator firmy to <strong>skrócona nazwa firmy</strong> z Saldeo (menu po lewej, dane firmy).</span></li>
          </ol>
          <p className="p-muted" style={{ marginTop: 12 }}>Jeśli nie widzisz sekcji API, poproś biuro rachunkowe lub opiekuna Saldeo o włączenie dostępu do API dla Twojego konta.</p>
        </div>
        <form action={action} className="p-form" autoComplete="off">
          <Msg state={state} />
          <input type="hidden" name="firmId" value={firmId} />
          <label className="p-field">Login do Saldeo Smart<input className="p-input" name="saldeoAccount" type="text" inputMode="email" defaultValue={saldeo.username} placeholder="np. anna@firma.pl" autoComplete="off" data-1p-ignore="true" data-lpignore="true" data-bwignore="true" data-form-type="other" required /></label>
          <label className="p-field">Identyfikator firmy w Saldeo<small>Skrócona nazwa firmy.</small><input className="p-input" name="saldeoCompany" type="text" defaultValue={saldeo.companyId} placeholder="np. KOWALSKI" autoComplete="off" data-1p-ignore="true" data-lpignore="true" data-bwignore="true" data-form-type="other" required /></label>
          <label className="p-field">Token API
            <small>{saldeo.hasToken ? 'Zostaw puste, żeby nie zmieniać zapisanego tokenu.' : 'Wklej token wygenerowany w Saldeo.'}</small>
            <input className="p-input p-secret" name="saldeoKey" type="text" placeholder={saldeo.hasToken ? '•••••••• (zapisany)' : 'wklej tutaj'} autoComplete="off" data-1p-ignore="true" data-lpignore="true" data-bwignore="true" data-form-type="other" autoCorrect="off" autoCapitalize="off" spellCheck={false} />
          </label>
          <div className="p-inline">
            <button className="p-btn primary" disabled={pending}>{pending ? 'Zapisywanie…' : 'Zapisz połączenie'}</button>
            {saldeo.hasToken && <button className="p-btn danger" name="remove" value="1" disabled={pending}>Usuń klucz</button>}
          </div>
          <p className="p-muted" style={{ margin: 0 }}>Token zapisujemy zaszyfrowany. Nikt go już nie zobaczy, także administrator. Automatyczne pobieranie faktur uruchomimy po zapisaniu klucza; do tego czasu wczytuj eksport z Saldeo w zakładce „Wczytaj raport”.</p>
        </form>
      </div>
    </section>
  )
}
