'use client'

import Link from 'next/link'
import { useActionState } from 'react'

import { addMemberAction, createFirmAction, pulsForgotAction, pulsLoginAction, pulsSetPasswordAction, type ActionResult } from '../actions'

export function Msg({ state }: { state: ActionResult }) {
  if (state.error) return <p className="p-msg err" role="alert">{state.error}</p>
  if (state.message)
    return (
      <div className="p-msg ok" role="status">
        {state.message}
        {state.link && <div className="p-link-box">{state.link}</div>}
      </div>
    )
  return null
}

export function LoginForm() {
  const [state, action, pending] = useActionState(pulsLoginAction, {})
  return (
    <form action={action} className="p-form">
      <Msg state={state} />
      <label className="p-field">E-mail<input className="p-input" name="email" type="email" required autoComplete="email" /></label>
      <label className="p-field">Hasło<input className="p-input" name="password" type="password" required autoComplete="current-password" /></label>
      <button className="p-btn primary" disabled={pending}>{pending ? 'Logowanie…' : 'Zaloguj się'}</button>
      <Link href="/puls/logowanie?nowe-haslo=1" className="p-muted" style={{ fontSize: 14 }}>Nie pamiętasz hasła?</Link>
    </form>
  )
}

export function ForgotForm() {
  const [state, action, pending] = useActionState(pulsForgotAction, {})
  if (state.ok) return <Msg state={state} />
  return (
    <form action={action} className="p-form">
      <Msg state={state} />
      <label className="p-field">E-mail konta<input className="p-input" name="email" type="email" required autoComplete="email" /></label>
      <button className="p-btn primary" disabled={pending}>{pending ? 'Wysyłanie…' : 'Wyślij link do nowego hasła'}</button>
      <Link href="/puls/logowanie" className="p-muted" style={{ fontSize: 14 }}>Wróć do logowania</Link>
    </form>
  )
}

export function SetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(pulsSetPasswordAction, {})
  return (
    <form action={action} className="p-form">
      <Msg state={state} />
      <input type="hidden" name="token" value={token} />
      <label className="p-field">Nowe hasło<small>Co najmniej 8 znaków.</small><input className="p-input" name="password" type="password" minLength={8} required autoComplete="new-password" /></label>
      <label className="p-field">Powtórz hasło<input className="p-input" name="password2" type="password" minLength={8} required autoComplete="new-password" /></label>
      <button className="p-btn primary" disabled={pending}>{pending ? 'Zapisywanie…' : 'Ustaw hasło i wejdź'}</button>
    </form>
  )
}

export function CreateFirmForm() {
  const [state, action, pending] = useActionState(createFirmAction, {})
  return (
    <form action={action} className="p-form">
      <Msg state={state} />
      <div className="p-inline">
        <input className="p-input" style={{ flex: 1, minWidth: 200 }} name="name" placeholder="np. Logistyka Kowalski sp. z o.o." required aria-label="Nazwa firmy" />
        <button className="p-btn primary" disabled={pending}>Dodaj firmę</button>
      </div>
    </form>
  )
}

export function AddMemberForm({ firmId }: { firmId: number }) {
  const [state, action, pending] = useActionState(addMemberAction, {})
  return (
    <form action={action} className="p-form">
      <Msg state={state} />
      <input type="hidden" name="firmId" value={firmId} />
      <div className="p-inline">
        <input className="p-input" style={{ flex: 2, minWidth: 200 }} name="email" type="email" placeholder="np. anna@firma.pl" required aria-label="E-mail" />
        <input className="p-input" style={{ flex: 1, minWidth: 140 }} name="name" placeholder="np. Anna Nowak" aria-label="Imię i nazwisko" />
        <select className="p-select" style={{ flex: 1, minWidth: 170 }} name="role" defaultValue="member" aria-label="Rola">
          <option value="member">Osoba z dostępem</option>
          <option value="owner">Właściciel</option>
        </select>
        <button className="p-btn primary" disabled={pending}>Dodaj osobę</button>
      </div>
      <p className="p-muted" style={{ margin: 0 }}>Właściciel widzi i edytuje dane oraz dodaje i usuwa osoby. Osoba z dostępem widzi i edytuje dane.</p>
    </form>
  )
}
