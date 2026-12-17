'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Copy, Download, KeyRound, ShieldCheck, Smartphone } from 'lucide-react'

import { pulsTwoFactor } from '../twoFactorActions'

/** Kod logowania przez akcje serwera Pulsu (własne konta Pulsu). */
async function call2fa<T = Record<string, unknown>>(op: Parameters<typeof pulsTwoFactor>[0], body?: { code?: string }): Promise<T & { error?: string }> {
  try {
    return (await pulsTwoFactor(op, body)) as T & { error?: string }
  } catch {
    return { error: 'Brak połączenia z serwerem. Spróbuj ponownie.' } as T & { error?: string }
  }
}

type Status = { email: string; enabled: boolean; backupCodesLeft: number }
type Setup = { secret: string; qr: string; uri: string }

const groupSecret = (s: string) => s.replace(/(.{4})/g, '$1 ').trim()

/** Drugi krok logowania: kod z aplikacji albo kod zapasowy, potem powrót na stronę Pulsu. */
export function CodeForm({ next }: { next: string }) {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="p-form"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        const res = await call2fa('verify', { code })
        setBusy(false)
        if (res.error) return setError(res.error)
        router.replace(next)
        router.refresh()
      }}
    >
      {error && <p className="p-msg err" role="alert">{error}</p>}
      <label className="p-field" htmlFor="p-code">Kod (albo kod zapasowy)</label>
      <input id="p-code" className="p-input p-code" value={code} onChange={(e) => setCode(e.target.value)} inputMode="text" autoComplete="one-time-code" placeholder="123456" maxLength={12} autoFocus required />
      <button className="p-btn primary" disabled={busy || !code.trim()}>{busy ? 'Sprawdzam…' : 'Zaloguj się'}</button>
    </form>
  )
}

function BackupCodes({ codes, email, onDone }: { codes: string[]; email: string; onDone: () => void }) {
  const [saved, setSaved] = useState(false)
  const [copied, setCopied] = useState(false)
  const text = `Puls Firmy: kody zapasowe do logowania\nKonto: ${email}\nKażdy kod działa tylko raz.\n\n${codes.join('\n')}\n`
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'puls-firmy-kody-zapasowe.txt'
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <section className="p-card">
      <h2 className="p-icon-head"><KeyRound size={20} aria-hidden /> Kody zapasowe</h2>
      <p>Zapisz je teraz, najlepiej w tej samej aplikacji z hasłami (w notatce przy haśle) albo wydrukuj. <strong>Pokazujemy je tylko raz.</strong> Gdy zgubisz telefon, każdym z nich zalogujesz się jeden raz.</p>
      <ol className="p-codes">{codes.map((c) => <li key={c}><code>{c}</code></li>)}</ol>
      <div className="p-inline">
        <button type="button" className="p-btn" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}><Copy size={16} aria-hidden /> {copied ? 'Skopiowano' : 'Kopiuj'}</button>
        <button type="button" className="p-btn" onClick={download}><Download size={16} aria-hidden /> Pobierz plik</button>
      </div>
      <label className="p-check"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> <span>Zapisałam / zapisałem kody zapasowe</span></label>
      <button type="button" className="p-btn primary" style={{ marginTop: 12 }} disabled={!saved} onClick={onDone}>Gotowe</button>
    </section>
  )
}

function CodeAction({ label, danger, onConfirm }: { label: string; danger?: boolean; onConfirm: (code: string) => Promise<string | void> }) {
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (!open) return <button type="button" className={`p-btn${danger ? ' danger' : ''}`} onClick={() => setOpen(true)}>{label}</button>
  return (
    <form
      className="p-form"
      style={{ width: '100%' }}
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError((await onConfirm(code)) || '')
        setBusy(false)
      }}
    >
      {error && <p className="p-msg err" role="alert">{error}</p>}
      <label className="p-field">Aktualny kod (albo kod zapasowy)
        <input className="p-input p-code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" autoFocus required />
      </label>
      <div className="p-inline">
        <button type="submit" className={`p-btn primary${danger ? ' danger' : ''}`} disabled={busy || !code.trim()}>{label}</button>
        <button type="button" className="p-btn" onClick={() => { setOpen(false); setCode(''); setError('') }}>Anuluj</button>
      </div>
    </form>
  )
}

/** Włączanie i obsługa kodu logowania dla osób z dostępem do Pulsu (te same endpointy co panel). */
export function TwoFactorSetup() {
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

  if (!status) return <div className="p-card">{error ? <p className="p-msg err">{error}</p> : <p className="p-muted">Ładowanie…</p>}</div>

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

  return (
    <div className="p-stack">
      {message && <p className="p-msg ok" role="status"><CheckCircle2 size={16} aria-hidden /> {message}</p>}
      {error && !setup && <p className="p-msg err" role="alert">{error}</p>}
      {codes ? (
        <BackupCodes codes={codes} email={status.email} onDone={() => { setCodes(null); setMessage('Kod logowania jest włączony.'); void refresh() }} />
      ) : status.enabled ? (
        <section className="p-card">
          <h2 className="p-icon-head on"><ShieldCheck size={20} aria-hidden /> Kod logowania włączony dla {status.email}</h2>
          <p>Zostało kodów zapasowych: <strong>{status.backupCodesLeft}</strong> z 10.{status.backupCodesLeft <= 3 && ' Wygeneruj nowe, zanim się skończą.'}</p>
          <div className="p-inline">
            <CodeAction label="Nowe kody zapasowe" onConfirm={async (c) => {
              const res = await call2fa<{ backupCodes?: string[] }>('backup-codes', { code: c })
              if (res.error) return res.error
              setCodes(res.backupCodes ?? [])
            }} />
            <CodeAction label="Wyłącz kod logowania" danger onConfirm={async (c) => {
              const res = await call2fa('disable', { code: c })
              if (res.error) return res.error
              setMessage('Kod logowania został wyłączony.')
              await refresh()
            }} />
          </div>
        </section>
      ) : setup ? (
        <section className="p-card">
          <h2 className="p-icon-head"><Smartphone size={20} aria-hidden /> Dodaj kod do aplikacji z hasłami</h2>
          <p className="p-muted">Działa z każdą aplikacją, która przechowuje kody weryfikacyjne: Hasła (iPhone, iPad, Mac), Menedżer haseł Google, 1Password, Bitwarden, Google Authenticator, Microsoft Authenticator.</p>
          <div className="p-2fa">
            <div>
              <h3>Na tym telefonie lub komputerze Mac</h3>
              <p>Kliknij przycisk. Otworzy się aplikacja z hasłami i zapyta, gdzie zapisać kod.</p>
              <a className="p-btn primary" href={setup.uri}>Dodaj do aplikacji z hasłami</a>
              <h3 style={{ marginTop: 18 }}>Na innym urządzeniu</h3>
              <p>Zeskanuj kod QR aparatem telefonu albo w aplikacji z hasłami (w aplikacji Hasła: wybierz hasło do tej strony, Edytuj, dodaj kod weryfikacyjny).</p>
              <details className="p-manual">
                <summary>Nie możesz zeskanować? Wpisz klucz ręcznie</summary>
                <p>Nazwa: Puls Firmy ({status.email}), typ: oparty na czasie.</p>
                <code>{groupSecret(setup.secret)}</code>
              </details>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="p-qr" src={setup.qr} alt="Kod QR do aplikacji z hasłami" width={200} height={200} />
          </div>
          <form onSubmit={enable} className="p-form" style={{ marginTop: 16 }}>
            {error && <p className="p-msg err" role="alert">{error}</p>}
            <label className="p-field" htmlFor="p-new-code">Wpisz 6-cyfrowy kod „Puls Firmy”, który pokazuje aplikacja</label>
            <div className="p-inline">
              <input id="p-new-code" className="p-input p-code" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" placeholder="123456" maxLength={7} required />
              <button className="p-btn primary" disabled={busy || !code.trim()}>Włącz kod logowania</button>
            </div>
          </form>
        </section>
      ) : (
        <section className="p-card">
          <h2 className="p-icon-head"><ShieldCheck size={20} aria-hidden /> Kod logowania jest wyłączony</h2>
          <p>Po włączeniu, nawet jeśli ktoś pozna Twoje hasło, bez Twojego telefonu nie zobaczy danych firmy. Kod możesz trzymać w tej samej aplikacji, w której zapisujesz hasła.</p>
          <button className="p-btn primary" disabled={busy} onClick={start}>Włącz kod logowania</button>
        </section>
      )}
    </div>
  )
}
