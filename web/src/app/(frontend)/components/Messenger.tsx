'use client'

import { CalendarClock, SendHorizontal, ShieldAlert } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useActionState, useEffect, useState } from 'react'

import { dict, type Locale } from '@/lib/i18n'
import { requestMeetingAction, sendMessageAction, startConversationAction, type MessengerState } from '../actions'

const MAX = 4000

/** Komunikat po zatrzymaniu wiadomości: co wykryliśmy i co zrobić. */
function Feedback({ state, locale }: { state: MessengerState; locale: Locale }) {
  const t = dict(locale).messenger
  if (state.error === 'blocked') {
    return (
      <div className="alert error msg-blocked" role="alert">
        <p><ShieldAlert aria-hidden size={18} /> <strong>{t.blockedTitle}</strong></p>
        <p>{t.blockedLead} {(state.flags ?? []).map((f) => t.flags[f] ?? f).join(', ')}.</p>
        <p>{t.blockedHint}</p>
      </div>
    )
  }
  if (state.error) return <p className="alert error" role="alert">{t.errors[state.error] ?? t.errors.notAllowed}</p>
  return null
}

function MessageField({ name, placeholder, label, rows = 4, defaultValue = '' }: { name: string; placeholder: string; label: string; rows?: number; defaultValue?: string }) {
  const [len, setLen] = useState(defaultValue.length)
  return (
    <label className="msg-field">
      <span className="visually-hidden">{label}</span>
      <textarea name={name} rows={rows} maxLength={MAX} required placeholder={placeholder} defaultValue={defaultValue} onChange={(e) => setLen(e.target.value.length)} />
      <span className="msg-counter muted" aria-hidden>{len} / {MAX}</span>
    </label>
  )
}

/** Pierwsza wiadomość do sprzedającego (na stronie ogłoszenia). */
export function StartConversation({ listingId, locale, next }: { listingId: number; locale: Locale; next: string }) {
  const t = dict(locale).messenger
  const [state, action, pending] = useActionState(startConversationAction, {})
  return (
    <form action={action} className="form msg-start">
      <input type="hidden" name="listing" value={listingId} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      <p className="muted">{t.start.lead}</p>
      <Feedback state={state} locale={locale} />
      <MessageField key={state.sent ?? 0} name="body" label={t.start.title} placeholder={t.start.placeholder} rows={5} defaultValue={state.body} />
      <button className="button primary-dark" disabled={pending}>
        <SendHorizontal aria-hidden size={18} /> {pending ? t.sending : t.send}
      </button>
    </form>
  )
}

/** Pole odpowiedzi w rozmowie. Po wysłaniu czyści się i przewija do najnowszej wiadomości. */
export function Composer({ conversationId, locale }: { conversationId: number; locale: Locale }) {
  const t = dict(locale).messenger
  const [state, action, pending] = useActionState(sendMessageAction, {})
  return (
    <form action={action} className="form msg-composer">
      <input type="hidden" name="conversation" value={conversationId} />
      <input type="hidden" name="locale" value={locale} />
      <Feedback state={state} locale={locale} />
      <MessageField key={state.sent ?? 0} name="body" label={t.placeholder} placeholder={t.placeholder} rows={3} defaultValue={state.error ? state.body : ''} />
      <button className="button primary-dark" disabled={pending}>
        <SendHorizontal aria-hidden size={18} /> {pending ? t.sending : t.send}
      </button>
    </form>
  )
}

/** Prośba o spotkanie: organizuje je zespół portalu. */
export function MeetingRequest({ conversationId, locale }: { conversationId: number; locale: Locale }) {
  const t = dict(locale).messenger
  const [state, action, pending] = useActionState(requestMeetingAction, {})
  const [open, setOpen] = useState(false)
  if (state.ok) return <p className="alert ok" role="status">{t.meetingSent}</p>
  if (!open)
    return (
      <button type="button" className="button secondary" onClick={() => setOpen(true)}>
        <CalendarClock aria-hidden size={18} /> {t.meetingButton}
      </button>
    )
  return (
    <form action={action} className="form msg-meeting box">
      <h2 className="h3">{t.meetingTitle}</h2>
      <p className="muted">{t.meetingLead}</p>
      <input type="hidden" name="conversation" value={conversationId} />
      <Feedback state={state} locale={locale} />
      <label>{t.meetingNote}<input key={state.sent ?? 0} name="note" maxLength={500} defaultValue={state.note} /></label>
      <button className="button primary-dark" disabled={pending}>{pending ? t.sending : t.meetingSend}</button>
    </form>
  )
}

/** Odświeża rozmowę co 20 s, gdy karta jest widoczna (nowe wiadomości bez przeładowania strony). */
export function AutoRefresh({ seconds = 20 }: { seconds?: number }) {
  const router = useRouter()
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh()
    }, seconds * 1000)
    return () => window.clearInterval(id)
  }, [router, seconds])
  return null
}

/** Przewija listę wiadomości do najnowszej (przy wejściu i po każdej nowej wiadomości), bez przewijania strony. */
export function ScrollToLatest({ count, selector = '.msg-list' }: { count: number; selector?: string }) {
  useEffect(() => {
    const list = document.querySelector<HTMLElement>(selector)
    if (list) list.scrollTop = list.scrollHeight
  }, [count, selector])
  return null
}
