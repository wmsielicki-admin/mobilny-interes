import { beforeEach, describe, expect, it } from 'vitest'

import { checkSubmission, looksLikeSpam, resetRateLimits } from '@/lib/antispam'

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
const NOW = 1_800_000_000_000

beforeEach(() => resetRateLimits())

describe('looksLikeSpam', () => {
  it('rozpoznaje wiadomości od botów ze zgłoszeń na stronie', () => {
    expect(looksLikeSpam({ name: 'Patricia', message: "Hi Include mobilny-interes.com in Google's Search Index and have it be displayed in Google search results! Register mobilny-interes.co" })).toBe(true)
    expect(looksLikeSpam({ name: 'To the http://mobilny-interes.com/fekal0911 Webmaster', message: 'Hello http://mobilny-interes.com/fekal0911 Administrator' })).toBe(true)
    expect(looksLikeSpam({ name: 'Sharma', message: 'Hello http://mobilny-interes.com, I wanted to reach out to see if you’re open to exploring ways to grow your website traffic and boost o' })).toBe(true)
  })

  it('przepuszcza zwykłe zapytania', () => {
    expect(looksLikeSpam({ name: 'Jan Kowalski', message: 'Dzień dobry, interesuje mnie ta kawiarnia w Walencji. Jaki jest czynsz i czy lokal jest na długi okres?' })).toBe(false)
    expect(looksLikeSpam({ name: 'Anna', message: 'Mam firmę w Wiedniu, strona www.mojafirma.at. Chcę ją sprzedać w tym roku.' })).toBe(false)
  })
})

describe('checkSubmission', () => {
  const ok = { name: 'Jan', message: 'Interesuje mnie oferta.' }

  it('wyrzuca zgłoszenia z wypełnioną pułapką', () => {
    expect(checkSubmission(form({ website: 'x', ft: String(NOW - 10_000) }), { form: 't', ip: '1', now: NOW }).verdict).toBe('drop')
  })

  it('oznacza jako spam zbyt szybkie wysyłki i brak znacznika czasu', () => {
    expect(checkSubmission(form({ ft: String(NOW - 500) }), { form: 't', ip: '1', now: NOW, content: ok })).toEqual({ verdict: 'spam', reason: 'tooFast' })
    expect(checkSubmission(form({}), { form: 't', ip: '2', now: NOW, content: ok })).toEqual({ verdict: 'spam', reason: 'noTimer' })
  })

  it('przepuszcza człowieka i oznacza spam po treści', () => {
    expect(checkSubmission(form({ ft: String(NOW - 20_000) }), { form: 't', ip: '3', now: NOW, content: ok }).verdict).toBe('ok')
    expect(checkSubmission(form({ ft: String(NOW - 20_000) }), { form: 't', ip: '4', now: NOW, content: { name: 'www.seo.com', message: 'hi' } }).verdict).toBe('spam')
  })

  it('limituje liczbę zgłoszeń z jednego adresu', () => {
    const fd = form({ ft: String(NOW - 20_000) })
    for (let i = 0; i < 3; i++) expect(checkSubmission(fd, { form: 'r', ip: '9', max: 3, now: NOW + i }).verdict).toBe('ok')
    expect(checkSubmission(fd, { form: 'r', ip: '9', max: 3, now: NOW + 5 })).toEqual({ verdict: 'drop', reason: 'rate' })
    expect(checkSubmission(fd, { form: 'r', ip: '10', max: 3, now: NOW + 5 }).verdict).toBe('ok')
    expect(checkSubmission(fd, { form: 'r', ip: '9', max: 3, now: NOW + 11 * 60 * 1000 }).verdict).toBe('ok')
  })
})
