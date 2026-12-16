'use client'

import { Gutter } from '@payloadcms/ui'
import { ArrowLeft, CheckCircle2, Copy, Download, KeyRound, Printer, ShieldAlert, ShieldCheck, Smartphone } from 'lucide-react'
import Link from 'next/link'
import React, { useCallback, useEffect, useState } from 'react'

import { call2fa } from './twoFactorClient'

type Status = { email: string; enabled: boolean; backupCodesLeft: number }
type Setup = { secret: string; qr: string; uri: string }

const groupSecret = (s: string) => s.replace(/(.{4})/g, '$1 ').trim()

function BackupCodes({ codes, email, onDone }: { codes: string[]; email: string; onDone: () => void }) {
  const [saved, setSaved] = useState(false)
  const [copied, setCopied] = useState(false)
  const text = `Mobilny Interes: kody zapasowe do logowania\nKonto: ${email}\nKażdy kod działa tylko raz.\n\n${codes.join('\n')}\n`
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'mobilny-interes-kody-zapasowe.txt'
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <section className="mi-2fa__card">
      <h2><KeyRound size={20} aria-hidden /> Kody zapasowe</h2>
      <p>
        Zapisz je teraz w bezpiecznym miejscu (menedżer haseł albo wydruk). <strong>Pokazujemy je tylko raz.</strong> Gdy
        zgubisz telefon, każdym z nich zalogujesz się jeden raz.
      </p>
      <ol className="mi-2fa__codes">
        {codes.map((c) => <li key={c}><code>{c}</code></li>)}
      </ol>
      <div className="mi-2fa__row">
        <button type="button" className="btn btn--style-secondary btn--size-medium" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}>
          <Copy size={16} aria-hidden /> {copied ? 'Skopiowano' : 'Kopiuj'}
        </button>
        <button type="button" className="btn btn--style-secondary btn--size-medium" onClick={download}>
          <Download size={16} aria-hidden /> Pobierz plik
        </button>
        <button type="button" className="btn btn--style-secondary btn--size-medium" onClick={() => window.print()}>
          <Printer size={16} aria-hidden /> Drukuj
        </button>
      </div>
      <label className="mi-2fa__check">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> Zapisałem kody zapasowe
      </label>
      <button type="button" className="btn btn--style-primary btn--size-large" disabled={!saved} onClick={onDone}>Gotowe</button>
    </section>
  )
}

function CodeAction({ label, danger, onConfirm }: { label: string; danger?: boolean; onConfirm: (code: string) => Promise<string | void> }) {
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (!open)
    return (
      <button type="button" className={`btn btn--style-${danger ? 'secondary' : 'secondary'} btn--size-medium`} onClick={() => setOpen(true)}>
        {label}
      </button>
    )
  return (
    <form
      className="mi-2fa__inline"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError((await onConfirm(code)) || '')
        setBusy(false)
      }}
    >
      <label>
        Kod z aplikacji (albo kod zapasowy)
        <input className="mi-2fa__code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" autoFocus required />
      </label>
      {error && <p className="mi-2fa__error" role="alert">{error}</p>}
      <div className="mi-2fa__row">
        <button type="submit" className={`btn btn--style-primary btn--size-medium${danger ? ' mi-2fa__danger' : ''}`} disabled={busy || !code.trim()}>{label}</button>
        <button type="button" className="btn btn--style-secondary btn--size-medium" onClick={() => { setOpen(false); setCode(''); setError('') }}>Anuluj</button>
      </div>
    </form>
  )
}

export default function TwoFactorSettings({ lowCodes, required }: { lowCodes?: boolean; required?: boolean }) {
  const [status, setStatus] = useState<Status | null>(null)
  const [error, setError] = useState('')
  const [setup, setSetup] = useState<Setup | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [codes, setCodes] = useState<string[] | null>(null)
  const [message, setMessage] = useState('')

  const refresh = useCallback(async () => {
    const res = await call2fa<Status>('status')
    if (res.error) setError(res.error)
    else setStatus(res)
  }, [])
  useEffect(() => {
    let alive = true
    call2fa<Status>('status').then((res) => {
      if (!alive) return
      if (res.error) setError(res.error)
      else setStatus(res)
    })
    return () => {
      alive = false
    }
  }, [])

  const start = async () => {
    setBusy(true)
    setError('')
    const res = await call2fa<Setup>('setup', {})
    setBusy(false)
    if (res.error) setError(res.error)
    else setSetup(res)
  }
  const enable = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const res = await call2fa<{ backupCodes?: string[] }>('enable', { code })
    setBusy(false)
    if (res.error) return setError(res.error)
    setSetup(null)
    setCode('')
    setCodes(res.backupCodes ?? [])
  }

  if (!status) return <Gutter><div className="mi-2fa">{error ? <p className="mi-2fa__error">{error}</p> : <p>Ładowanie…</p>}</div></Gutter>

  return (
    <Gutter>
      <div className="mi-2fa">
        <Link className="mi-2fa__link mi-2fa__back" href="/admin"><ArrowLeft size={16} aria-hidden /> Pulpit</Link>
        <h1>Weryfikacja dwuetapowa</h1>
        <p className="mi-2fa__lead">
          Przy logowaniu do panelu oprócz hasła podajesz kod z aplikacji w telefonie. Nawet jeśli ktoś pozna Twoje hasło,
          bez telefonu nie wejdzie do panelu ani nie użyje uprawnień zespołu przez API.
        </p>
        {required && (
          <p className="mi-2fa__error" role="alert">
            To konto wymaga weryfikacji dwuetapowej. Włącz ją poniżej, żeby wejść do panelu.
          </p>
        )}
        {message && <p className="mi-2fa__ok" role="status"><CheckCircle2 size={18} aria-hidden /> {message}</p>}

        {codes ? (
          <BackupCodes codes={codes} email={status.email} onDone={() => { setCodes(null); setMessage('Weryfikacja dwuetapowa jest włączona.'); void refresh() }} />
        ) : status.enabled ? (
          <section className="mi-2fa__card">
            <h2 className="mi-2fa__on"><ShieldCheck size={20} aria-hidden /> Włączona dla {status.email}</h2>
            <p>
              Zostało kodów zapasowych: <strong>{status.backupCodesLeft}</strong> z 10.
              {(lowCodes || status.backupCodesLeft <= 3) && ' Wygeneruj nowe, zanim się skończą.'}
            </p>
            <div className="mi-2fa__row">
              <CodeAction
                label="Nowe kody zapasowe"
                onConfirm={async (c) => {
                  const res = await call2fa<{ backupCodes?: string[] }>('backup-codes', { code: c })
                  if (res.error) return res.error
                  setCodes(res.backupCodes ?? [])
                }}
              />
              <CodeAction
                label="Wyłącz weryfikację"
                danger
                onConfirm={async (c) => {
                  const res = await call2fa('disable', { code: c })
                  if (res.error) return res.error
                  setMessage('Weryfikacja dwuetapowa została wyłączona.')
                  await refresh()
                }}
              />
            </div>
          </section>
        ) : setup ? (
          <section className="mi-2fa__card">
            <h2><Smartphone size={20} aria-hidden /> Dodaj konto w aplikacji</h2>
            <ol className="mi-2fa__steps">
              <li>Otwórz aplikację uwierzytelniającą i wybierz dodanie konta („+”, „Zeskanuj kod QR”).</li>
              <li>Zeskanuj ten kod telefonem.</li>
            </ol>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="mi-2fa__qr" src={setup.qr} alt="Kod QR do aplikacji uwierzytelniającej" width={240} height={240} />
            <details className="mi-2fa__manual">
              <summary>Nie możesz zeskanować? Wpisz klucz ręcznie</summary>
              <p>Nazwa konta: Mobilny Interes ({status.email}), typ: oparty na czasie.</p>
              <code>{groupSecret(setup.secret)}</code>
            </details>
            <form onSubmit={enable} className="mi-2fa__form">
              <label htmlFor="mi-2fa-new">3. Wpisz 6-cyfrowy kod, który pokazuje aplikacja</label>
              <input id="mi-2fa-new" className="mi-2fa__code" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" placeholder="123456" maxLength={7} required />
              {error && <p className="mi-2fa__error" role="alert">{error}</p>}
              <button type="submit" className="btn btn--style-primary btn--size-large" disabled={busy || !code.trim()}>{busy ? 'Sprawdzam…' : 'Włącz'}</button>
            </form>
          </section>
        ) : (
          <section className="mi-2fa__card">
            <h2 className="mi-2fa__off"><ShieldAlert size={20} aria-hidden /> Wyłączona</h2>
            <p>Jak włączyć (2 minuty):</p>
            <ol className="mi-2fa__steps">
              <li>Zainstaluj w telefonie aplikację uwierzytelniającą, np. Google Authenticator, Microsoft Authenticator albo 1Password (jeśli już jej używasz, pomiń ten krok).</li>
              <li>Kliknij „Włącz weryfikację dwuetapową” i zeskanuj kod QR aplikacją.</li>
              <li>Wpisz kod z aplikacji i zapisz 10 kodów zapasowych na wypadek utraty telefonu.</li>
            </ol>
            <p>Od tej chwili przy każdym logowaniu do panelu po haśle wpiszesz kod z aplikacji. Po potwierdzeniu kodem pozostajesz zalogowany na tym urządzeniu do wylogowania (najdłużej 14 dni).</p>
            {error && <p className="mi-2fa__error" role="alert">{error}</p>}
            <button type="button" className="btn btn--style-primary btn--size-large" onClick={start} disabled={busy}>
              <ShieldCheck size={18} aria-hidden /> Włącz weryfikację dwuetapową
            </button>
          </section>
        )}
      </div>
    </Gutter>
  )
}
