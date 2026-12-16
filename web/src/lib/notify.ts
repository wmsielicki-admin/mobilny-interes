import type { Payload } from 'payload'

import { emailLayout, emailText, sendSafe, siteUrl } from './email'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Kto z zespołu dostaje powiadomienia: Ustawienia strony > „Powiadomienia o leadach (e-maile)”,
 * a gdy pole jest puste, e-mail kontaktowy strony albo właściciel (OWNER_EMAIL).
 */
export async function teamRecipients(payload: Payload): Promise<string[]> {
  let list: string[] = []
  try {
    const s = (await payload.findGlobal({ slug: 'site-settings', overrideAccess: true, depth: 0 })) as {
      notificationEmails?: string[] | null
      contactEmail?: string | null
    }
    list = (s.notificationEmails ?? []).map((e) => e.trim().toLowerCase()).filter((e) => EMAIL.test(e))
    if (!list.length && s.contactEmail && EMAIL.test(s.contactEmail)) list = [s.contactEmail.trim().toLowerCase()]
  } catch {
    // ustawienia niedostępne: zostaje właściciel
  }
  const owner = process.env.OWNER_EMAIL?.trim().toLowerCase()
  if (!list.length && owner && EMAIL.test(owner)) list = [owner]
  return [...new Set(list)]
}

/** Powiadomienie dla zespołu z linkiem do rekordu w panelu admina. */
export async function notifyTeam(
  payload: Payload,
  n: { subject: string; intro: string; rows: [string, string | null | undefined][]; adminPath: string; replyTo?: string },
): Promise<boolean> {
  const to = await teamRecipients(payload)
  if (!to.length) {
    payload.logger.info(`EMAIL: brak odbiorców dla „${n.subject}” (ustaw e-maile w Ustawieniach strony)`)
    return false
  }
  const content = {
    title: n.subject,
    paragraphs: [n.intro],
    rows: n.rows.filter((r): r is [string, string] => Boolean(r[1] && String(r[1]).trim())).map(([k, v]) => [k, String(v)] as [string, string]),
    button: { label: 'Otwórz w panelu', href: `${siteUrl()}${n.adminPath}` },
  }
  return sendSafe(payload, {
    to,
    subject: n.subject,
    html: emailLayout({ ...content, footer: 'Powiadomienie dla zespołu mobilny-interes.com. Odbiorców zmienisz w panelu: Ustawienia strony.' }),
    text: emailText(content),
    replyTo: n.replyTo,
  })
}

export type MailLocale = 'pl' | 'en'

/** Link do ustawienia nowego hasła (formularz „Nie pamiętasz hasła?”). */
export function resetPasswordEmail(token: string, locale: MailLocale = 'pl') {
  const href = `${siteUrl()}${locale === 'en' ? '/en' : ''}/reset-password?token=${encodeURIComponent(token)}`
  const c =
    locale === 'en'
      ? {
          title: 'Set a new password',
          paragraphs: [
            'Someone asked to reset the password for your Mobilny Interes account. Click the button to set a new one. The link works once and expires in 24 hours.',
            'If it was not you, ignore this message. Your password stays unchanged.',
          ],
          button: { label: 'Set a new password', href },
        }
      : {
          title: 'Ustaw nowe hasło',
          paragraphs: [
            'Otrzymaliśmy prośbę o zmianę hasła do Twojego konta w Mobilny Interes. Kliknij przycisk, aby ustawić nowe. Link działa raz i wygasa po 24 godzinach.',
            'Jeśli to nie Ty, zignoruj tę wiadomość. Hasło pozostanie bez zmian.',
          ],
          button: { label: 'Ustaw nowe hasło', href },
        }
  return { subject: c.title, html: emailLayout(c), text: emailText(c), href }
}

/** Zaproszenie do zespołu z linkiem do ustawienia hasła w panelu. */
export function inviteEmail(link: string, roleLabel: string, invitedBy?: string | null) {
  const c = {
    title: 'Zaproszenie do zespołu Mobilny Interes',
    paragraphs: [
      `${invitedBy ? `${invitedBy} zaprasza Cię` : 'Zapraszamy Cię'} do panelu mobilny-interes.com w roli: ${roleLabel}.`,
      'Kliknij przycisk i ustaw własne hasło. Link działa raz i wygasa po 24 godzinach. Potem logujesz się na stronie /admin.',
    ],
    button: { label: 'Ustaw hasło i zaloguj się', href: link },
  }
  return { subject: c.title, html: emailLayout(c), text: emailText(c) }
}

/** Potwierdzenie dla osoby, która wysłała zapytanie. */
export function inquiryReceiptEmail(name: string, listingTitle: string | null | undefined, locale: MailLocale = 'pl') {
  const c =
    locale === 'en'
      ? {
          title: 'We received your inquiry',
          paragraphs: [
            `Hello ${name}, thank you for your message${listingTitle ? ` about “${listingTitle}”` : ''}.`,
            'Our team reads every inquiry and passes it to the seller. You will get an answer by email. You do not need to do anything else.',
          ],
          button: { label: 'Browse more businesses', href: `${siteUrl()}/en/listings` },
        }
      : {
          title: 'Otrzymaliśmy Twoje zapytanie',
          paragraphs: [
            `Dzień dobry, ${name}. Dziękujemy za wiadomość${listingTitle ? ` w sprawie „${listingTitle}”` : ''}.`,
            'Nasz zespół czyta każde zapytanie i przekazuje je sprzedającemu. Odpowiedź dostaniesz e-mailem. Nie musisz nic więcej robić.',
          ],
          button: { label: 'Zobacz inne firmy', href: `${siteUrl()}/listings` },
        }
  return { subject: c.title, html: emailLayout({ ...c, footer: 'Wiadomość wysłana automatycznie przez mobilny-interes.com, bo ten adres podano w formularzu.' }), text: emailText(c) }
}
