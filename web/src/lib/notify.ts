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

type MailContent = { title: string; paragraphs: string[]; button?: { label: string; href: string }; rows?: [string, string][] }

/** Składa maila z treści w języku odbiorcy. footer: dlaczego ktoś dostaje tę wiadomość. */
function compose(c: MailContent, footer: string) {
  return { subject: c.title, html: emailLayout({ ...c, footer }), text: emailText(c) }
}

const base = (locale: MailLocale) => `${siteUrl()}${locale === 'en' ? '/en' : ''}`
const ACCOUNT_FOOTER: Record<MailLocale, string> = {
  pl: 'Dostajesz tę wiadomość, bo masz konto w serwisie mobilny-interes.com. To wiadomość dotycząca konta, nie newsletter.',
  en: 'You get this message because you have an account at mobilny-interes.com. It is about your account, not a newsletter.',
}
const SECURITY_HINT: Record<MailLocale, string> = {
  pl: 'Jeśli to nie Ty, od razu ustaw nowe hasło przyciskiem poniżej i napisz do nas na kontakt@mobilny-interes.com.',
  en: 'If it was not you, set a new password right away with the button below and write to us at kontakt@mobilny-interes.com.',
}

/** Link potwierdzający adres e-mail (ważny 48 h). */
export const verifyHref = (token: string, locale: MailLocale) => `${base(locale)}/verify-email?token=${encodeURIComponent(token)}`

/** Powitanie po rejestracji z prośbą o potwierdzenie adresu. */
export function welcomeEmail(name: string | null | undefined, token: string, locale: MailLocale = 'pl') {
  const href = verifyHref(token, locale)
  const c: MailContent =
    locale === 'en'
      ? {
          title: 'Welcome to Mobilny Interes',
          paragraphs: [
            `Hello${name ? ` ${name}` : ''}, your account is ready.`,
            'Please confirm your email address with the button below. It lets us send you answers from sellers and keeps your account safe. The link is valid for 48 hours.',
            'In your account you can save listings, follow your inquiries and add your own business for sale.',
          ],
          button: { label: 'Confirm my email', href },
        }
      : {
          title: 'Witamy w Mobilny Interes',
          paragraphs: [
            `Dzień dobry${name ? `, ${name}` : ''}. Twoje konto jest gotowe.`,
            'Potwierdź adres e-mail przyciskiem poniżej. Dzięki temu dostaniesz odpowiedzi od sprzedających, a konto będzie bezpieczniejsze. Link jest ważny 48 godzin.',
            'Na koncie możesz zapisywać oferty, śledzić swoje zapytania i dodać własną firmę na sprzedaż.',
          ],
          button: { label: 'Potwierdź adres e-mail', href },
        }
  return compose(c, ACCOUNT_FOOTER[locale])
}

/** Ponowny link potwierdzający albo potwierdzenie nowego adresu po zmianie e-maila. */
export function verifyEmail(token: string, locale: MailLocale = 'pl', changed = false) {
  const href = verifyHref(token, locale)
  const c: MailContent =
    locale === 'en'
      ? {
          title: changed ? 'Confirm your new email address' : 'Confirm your email address',
          paragraphs: [
            changed
              ? 'The email address of your Mobilny Interes account was changed to this one. Please confirm it with the button below.'
              : 'Please confirm the email address of your Mobilny Interes account with the button below.',
            'The link is valid for 48 hours. If you did not ask for this, ignore this message.',
          ],
          button: { label: 'Confirm my email', href },
        }
      : {
          title: changed ? 'Potwierdź nowy adres e-mail' : 'Potwierdź adres e-mail',
          paragraphs: [
            changed
              ? 'Adres e-mail Twojego konta w Mobilny Interes został zmieniony na ten. Potwierdź go przyciskiem poniżej.'
              : 'Potwierdź adres e-mail swojego konta w Mobilny Interes przyciskiem poniżej.',
            'Link jest ważny 48 godzin. Jeśli to nie Ty, zignoruj tę wiadomość.',
          ],
          button: { label: 'Potwierdź adres e-mail', href },
        }
  return compose(c, ACCOUNT_FOOTER[locale])
}

const when = (locale: MailLocale) =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'pl-PL', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Warsaw' }).format(new Date())

/** Powiadomienie bezpieczeństwa: hasło zostało zmienione. */
export function passwordChangedEmail(locale: MailLocale = 'pl') {
  const c: MailContent =
    locale === 'en'
      ? {
          title: 'Your password was changed',
          paragraphs: [`The password of your Mobilny Interes account was changed on ${when(locale)} (Warsaw time).`, 'If it was you, there is nothing to do.', SECURITY_HINT.en],
          button: { label: 'Reset my password', href: `${base(locale)}/forgot-password` },
        }
      : {
          title: 'Hasło zostało zmienione',
          paragraphs: [`Hasło do Twojego konta w Mobilny Interes zmieniono ${when(locale)} (czas polski).`, 'Jeśli to Ty, nie musisz nic robić.', SECURITY_HINT.pl],
          button: { label: 'Ustaw nowe hasło', href: `${base(locale)}/forgot-password` },
        }
  return compose(c, ACCOUNT_FOOTER[locale])
}

/** Powiadomienie bezpieczeństwa na STARY adres: e-mail konta został zmieniony. */
export function emailChangedEmail(newEmail: string, locale: MailLocale = 'pl') {
  const masked = newEmail.replace(/^(.)[^@]*(@.*)$/, '$1***$2')
  const c: MailContent =
    locale === 'en'
      ? {
          title: 'Your account email was changed',
          paragraphs: [`The email address of your Mobilny Interes account was changed to ${masked} on ${when(locale)} (Warsaw time).`, 'If it was you, there is nothing to do. If not, write to us at kontakt@mobilny-interes.com right away.'],
        }
      : {
          title: 'Adres e-mail konta został zmieniony',
          paragraphs: [`Adres e-mail Twojego konta w Mobilny Interes zmieniono na ${masked} (${when(locale)}, czas polski).`, 'Jeśli to Ty, nie musisz nic robić. Jeśli nie, od razu napisz do nas na kontakt@mobilny-interes.com.'],
        }
  return compose(c, ACCOUNT_FOOTER[locale])
}

/** Powiadomienie bezpieczeństwa dla zespołu: weryfikacja dwuetapowa włączona lub wyłączona. */
export function twoFactorChangedEmail(enabled: boolean) {
  const c: MailContent = {
    title: enabled ? 'Weryfikacja dwuetapowa włączona' : 'Weryfikacja dwuetapowa wyłączona',
    paragraphs: [
      enabled
        ? `Na Twoim koncie w panelu Mobilny Interes włączono weryfikację dwuetapową (${when('pl')}). Od teraz po haśle podajesz kod z aplikacji.`
        : `Na Twoim koncie w panelu Mobilny Interes wyłączono weryfikację dwuetapową (${when('pl')}). Do logowania wystarczy teraz samo hasło.`,
      enabled ? 'Zachowaj kody zapasowe w bezpiecznym miejscu.' : 'Jeśli to nie Ty ani administrator, od razu zmień hasło i napisz do administratora.',
    ],
    button: { label: 'Otwórz panel', href: `${siteUrl()}/admin` },
  }
  return compose(c, 'Wiadomość o bezpieczeństwie konta w panelu mobilny-interes.com.')
}

export type ListingMailKind = 'submitted' | 'published' | 'rejected'

/** Wiadomości dla sprzedającego o jego ogłoszeniu: przyjęte do sprawdzenia, opublikowane, do poprawy. */
export function listingStatusEmail(kind: ListingMailKind, l: { title: string; ref?: string | null; slug?: string | null; note?: string | null }, locale: MailLocale = 'pl') {
  const offer = l.slug ? `${base(locale)}/listings/${l.slug}` : `${base(locale)}/account`
  const account = `${base(locale)}/account`
  const rows: [string, string][] = l.ref ? [[locale === 'en' ? 'Listing no.' : 'Numer ogłoszenia', l.ref]] : []
  const note = l.note?.trim()
  const t: Record<ListingMailKind, MailContent> =
    locale === 'en'
      ? {
          submitted: {
            title: `We received your listing: ${l.title}`,
            paragraphs: ['Thank you. Before publishing we check every listing (data, photos, contact details).', 'We will email you when it is online or if something needs to be corrected.'],
            rows,
            button: { label: 'Go to my account', href: account },
          },
          published: {
            title: `Your listing is online: ${l.title}`,
            paragraphs: ['Your listing passed our check and is now visible to buyers.', 'We will forward buyer inquiries to you by email.'],
            rows,
            button: { label: 'See the listing', href: offer },
          },
          rejected: {
            title: `Your listing needs changes: ${l.title}`,
            paragraphs: ['We could not publish your listing yet.', ...(note ? [`Our comments: ${note}`] : []), 'Correct the listing in your account and send it again, or reply to this email if you have questions.'],
            rows,
            button: { label: 'Go to my account', href: account },
          },
        }
      : {
          submitted: {
            title: `Otrzymaliśmy Twoje ogłoszenie: ${l.title}`,
            paragraphs: ['Dziękujemy. Przed publikacją sprawdzamy każde ogłoszenie (dane, zdjęcia, kontakt).', 'Napiszemy, gdy będzie online albo gdy trzeba będzie coś poprawić.'],
            rows,
            button: { label: 'Przejdź do konta', href: account },
          },
          published: {
            title: `Twoje ogłoszenie jest online: ${l.title}`,
            paragraphs: ['Ogłoszenie przeszło weryfikację i jest już widoczne dla kupujących.', 'Zapytania od kupujących przekażemy Ci e-mailem.'],
            rows,
            button: { label: 'Zobacz ogłoszenie', href: offer },
          },
          rejected: {
            title: `Ogłoszenie wymaga poprawek: ${l.title}`,
            paragraphs: ['Nie możemy jeszcze opublikować Twojego ogłoszenia.', ...(note ? [`Nasze uwagi: ${note}`] : []), 'Popraw ogłoszenie na swoim koncie i wyślij je ponownie albo odpowiedz na tego maila, jeśli masz pytania.'],
            rows,
            button: { label: 'Przejdź do konta', href: account },
          },
        }
  return compose(t[kind], ACCOUNT_FOOTER[locale])
}
