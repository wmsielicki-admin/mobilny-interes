'use client'

import { useAuth } from '@payloadcms/ui'
import { Check, Copy, UserPlus } from 'lucide-react'
import React, { useState } from 'react'

const ROLE_OPTIONS = [
  { value: 'moderator', label: 'Moderator ogłoszeń' },
  { value: 'editor', label: 'Redaktor treści' },
  { value: 'finance', label: 'Finanse / księgowość' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'admin', label: 'Administrator' },
  { value: 'superadmin', label: 'Superadministrator' },
]

/** „Zaproś do zespołu”: e-mail + rola => jednorazowy link do ustawienia hasła. Tylko dla administratorów. */
export default function InviteMember() {
  const { user } = useAuth()
  const myRoles = ((user as { roles?: string[] } | null)?.roles ?? []) as string[]
  const isAdmin = myRoles.includes('admin') || myRoles.includes('superadmin')
  const isSuper = myRoles.includes('superadmin')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ email: string; link: string; sent: boolean } | null>(null)
  const [copied, setCopied] = useState(false)
  if (!isAdmin) return null

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    setResult(null)
    setCopied(false)
    try {
      const res = await fetch('/api/users/invite', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: fd.get('email'), name: fd.get('name'), role: fd.get('role') }),
      })
      const json = await res.json()
      if (!res.ok) setError(json.error || 'Nie udało się wysłać zaproszenia.')
      else {
        setResult({ email: json.email, link: json.link, sent: Boolean(json.sent) })
        ;(e.target as HTMLFormElement).reset()
      }
    } catch {
      setError('Brak połączenia z serwerem. Spróbuj ponownie.')
    } finally {
      setBusy(false)
    }
  }

  const copy = async () => {
    if (!result) return
    await navigator.clipboard.writeText(result.link)
    setCopied(true)
  }

  return (
    <section className="mi-invite" aria-label="Zaproś do zespołu">
      {!open ? (
        <button type="button" className="mi-btn" onClick={() => setOpen(true)}>
          <UserPlus size={18} aria-hidden /> Zaproś do zespołu
        </button>
      ) : (
        <div className="mi-invite__card">
          <h2>Zaproś do zespołu</h2>
          <p className="mi-invite__lead">Wystarczy adres e-mail. Ta osoba dostanie e-mailem jednorazowy link (ważny 24 godziny) i sama ustawi hasło.</p>
          <form onSubmit={submit} className="mi-invite__form">
            <label>
              <span>E-mail</span>
              <input name="email" type="email" required autoComplete="off" />
            </label>
            <label>
              <span>Imię i nazwisko (opcjonalnie)</span>
              <input name="name" type="text" autoComplete="off" />
            </label>
            <label>
              <span>Rola</span>
              <select name="role" defaultValue="moderator">
                {ROLE_OPTIONS.filter((o) => o.value !== 'superadmin' || isSuper).map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
            <div className="mi-invite__actions">
              <button type="submit" className="mi-btn" disabled={busy}>{busy ? 'Tworzę zaproszenie…' : 'Utwórz zaproszenie'}</button>
              <button type="button" className="mi-btn mi-btn--outline" onClick={() => { setOpen(false); setResult(null); setError('') }}>Zamknij</button>
            </div>
          </form>
          {error && <p className="mi-invite__error" role="alert">{error}</p>}
          {result && (
            <div className="mi-invite__result" role="status">
              {result.sent ? (
                <p>Wysłaliśmy zaproszenie na <strong>{result.email}</strong>. Gdyby mail nie dotarł (warto sprawdzić spam), możesz przekazać ten sam link inną drogą:</p>
              ) : (
                <p>Konto <strong>{result.email}</strong> jest gotowe, ale e-maila nie udało się wysłać. Wyślij tej osobie ten link (e-mailem, SMS-em lub komunikatorem):</p>
              )}
              <div className="mi-invite__link">
                <code>{result.link}</code>
                <button type="button" className="mi-btn" onClick={copy}>
                  {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {copied ? 'Skopiowano' : 'Kopiuj link'}
                </button>
              </div>
              <p className="mi-invite__hint">Po ustawieniu hasła osoba loguje się na stronie /admin. Link działa tylko raz.</p>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
