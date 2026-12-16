'use client'

import { KeyRound, LogOut, ShieldCheck } from 'lucide-react'
import Link from 'next/link'
import React, { useState } from 'react'

import { call2fa } from './twoFactorClient'

/** Drugi krok logowania: kod z aplikacji albo kod zapasowy. */
export default function TwoFactorVerify({ email, redirect }: { email: string; redirect: string }) {
  const [code, setCode] = useState('')
  const [backup, setBackup] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const res = await call2fa<{ ok?: boolean; usedBackup?: boolean; backupCodesLeft?: number }>('verify', { code })
    if (res.ok) {
      // Pełne przeładowanie: panel na nowo liczy uprawnienia konta
      const target = res.usedBackup && (res.backupCodesLeft ?? 0) <= 3 ? '/admin/dwuetapowa?malo-kodow=1' : redirect
      window.location.assign(target)
      return
    }
    setBusy(false)
    setError(res.error ?? 'Kod się nie zgadza.')
  }

  return (
    <div className="mi-2fa mi-2fa--gate">
      <div className="mi-2fa__icon"><ShieldCheck size={28} aria-hidden /></div>
      <h1>Potwierdź logowanie</h1>
      <p className="mi-2fa__lead">
        Konto <strong>{email}</strong> ma włączoną weryfikację dwuetapową.{' '}
        {backup ? 'Wpisz jeden z kodów zapasowych (każdy działa tylko raz).' : 'Otwórz aplikację uwierzytelniającą w telefonie i wpisz 6-cyfrowy kod „Mobilny Interes”.'}
      </p>
      <form onSubmit={submit} className="mi-2fa__form">
        <label htmlFor="mi-2fa-code">{backup ? 'Kod zapasowy' : 'Kod z aplikacji'}</label>
        <input
          id="mi-2fa-code"
          className="mi-2fa__code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          inputMode={backup ? 'text' : 'numeric'}
          autoComplete="one-time-code"
          placeholder={backup ? 'xxxxx-xxxxx' : '123456'}
          maxLength={backup ? 11 : 7}
          autoFocus
          required
        />
        {error && <p className="mi-2fa__error" role="alert">{error}</p>}
        <button type="submit" className="btn btn--style-primary btn--size-large" disabled={busy || !code.trim()}>
          {busy ? 'Sprawdzam…' : 'Potwierdź'}
        </button>
      </form>
      <div className="mi-2fa__links">
        <button type="button" className="mi-2fa__link" onClick={() => { setBackup(!backup); setCode(''); setError('') }}>
          <KeyRound size={16} aria-hidden /> {backup ? 'Mam telefon: użyj kodu z aplikacji' : 'Nie mam telefonu: użyj kodu zapasowego'}
        </button>
        <Link className="mi-2fa__link" href="/admin/logout">
          <LogOut size={16} aria-hidden /> Wyloguj się
        </Link>
      </div>
      <p className="mi-2fa__hint">Nie masz telefonu ani kodów zapasowych? Poproś superadministratora o wyłączenie weryfikacji dla Twojego konta.</p>
    </div>
  )
}
