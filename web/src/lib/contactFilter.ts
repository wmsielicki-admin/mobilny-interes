/**
 * Filtr komunikatora: wykrywa w wiadomości dane kontaktowe i próby umówienia się poza portalem.
 *
 * Po co: kupujący i sprzedający rozmawiają tylko przez portal, dopóki moderator nie odblokuje
 * kontaktu (po podpisaniu potwierdzenia, że kupującego przedstawił portal). Wiadomość z kontaktem
 * nie jest dostarczana; nadawca od razu widzi powód (wymóg przejrzystości moderacji, DSA art. 14 i 17).
 *
 * Filtr celowo łapie też zapisy zamaskowane: „600 100 200”, „sześć zero zero…”, „jan (at) firma kropka pl”,
 * „wa.me/…”, „napisz na whatsapp”. Kwoty z walutą („1 200 000 zł”), lata i procenty przepuszcza.
 */

export type ContactFlag = 'email' | 'phone' | 'link' | 'messenger' | 'offPlatform' | 'meeting'

export const CONTACT_FLAGS: { value: ContactFlag; label: { pl: string; en: string } }[] = [
  { value: 'email', label: { pl: 'Adres e-mail', en: 'Email address' } },
  { value: 'phone', label: { pl: 'Numer telefonu lub konta', en: 'Phone or account number' } },
  { value: 'link', label: { pl: 'Link lub adres strony', en: 'Link or website' } },
  { value: 'messenger', label: { pl: 'Inny komunikator lub serwis', en: 'Other messenger or social network' } },
  { value: 'offPlatform', label: { pl: 'Kontakt poza portalem', en: 'Contact outside the platform' } },
  { value: 'meeting', label: { pl: 'Umawianie spotkania lub rozmowy', en: 'Arranging a meeting or call' } },
]

const DIGIT_WORDS: Record<string, string> = {
  zero: '0', jeden: '1', jedna: '1', dwa: '2', dwie: '2', trzy: '3', cztery: '4', piec: '5', szesc: '6',
  siedem: '7', osiem: '8', dziewiec: '9',
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', oh: '0',
}

/** Małe litery, bez polskich znaków, bez znaków niewidocznych, jednolite apostrofy. */
export function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .replace(/[\u200b-\u200f\u2060\ufeff]/g, '')
    .replace(/[\u2018\u2019`\u00b4]/g, "'")
    .toLowerCase()
}

/** Cyfry zapisane słownie zamieniamy na cyfry („szesc zero zero” -> „6 0 0”). */
function wordsToDigits(text: string): string {
  return text.replace(/\b[a-z]+\b/g, (w) => DIGIT_WORDS[w] ?? w)
}

const CURRENCY_AFTER = /^\s*(zl|pln|eur|euro|€|\$|usd|gbp|£|chf|%|tys|mln|mld|k\b|m2|m²|szt|os\b|osob|pracownik|lat|rok|mies|zl\/|netto|brutto)/
const CURRENCY_BEFORE = /(zl|pln|eur|euro|€|\$|usd|gbp|£|chf|cena|price|kwota|obrot|zysk|przychod|revenue|profit)\s*[:=]?\s*$/

/**
 * Ciągi cyfr, które wyglądają na numer telefonu, rachunku lub identyfikator (min. 9 cyfr po złączeniu
 * separatorów). Pomija kwoty z walutą i wyliczenia lat.
 */
function hasPhoneLike(text: string): boolean {
  // Cyfry przedzielone spacjami, kropkami, myślnikami, nawiasami lub ukośnikami
  const re = /\+?\d[\d\s().\-/]{7,}\d/g
  for (const m of text.matchAll(re)) {
    const raw = m[0]
    const digits = raw.replace(/\D/g, '')
    if (digits.length < 9) continue
    const after = text.slice((m.index ?? 0) + raw.length, (m.index ?? 0) + raw.length + 12)
    const before = text.slice(Math.max(0, (m.index ?? 0) - 12), m.index ?? 0)
    if (!raw.startsWith('+') && (CURRENCY_AFTER.test(after) || CURRENCY_BEFORE.test(before))) continue
    // „2021 2022 2023” albo „2021-2023”: same lata
    const groups = raw.split(/[^\d]+/).filter(Boolean)
    if (groups.length > 1 && groups.every((g) => /^(19|20)\d\d$/.test(g))) continue
    // Daty „12.03.2025 – 30.06.2026”
    if (/^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/.test(raw.trim()) && digits.length <= 16 && groups.every((g) => g.length <= 4)) continue
    return true
  }
  return false
}

const TLD = '(com|pl|eu|net|org|de|at|mt|io|co|uk|info|biz|es|pt|cy|gr|it|fr|nl|be|cz|sk|hu|ro|ie|ch|us|me|app)'
// Końcówki, które nie są zwykłymi słowami (do zapisów zamaskowanych, rozdzielonych spacjami)
const TLD_SAFE = '(com|pl|eu|net|org|de|mt|io|info|biz|uk|cy|gr|pt|cz|onet|wp|interia|gmail|o2)'
const EMAIL_PLAIN = /[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+/
// „jan (at) firma (dot) pl”, „jan małpa firma kropka pl”, „jan at firma dot com”
const EMAIL_OBFUSCATED = new RegExp(
  `[a-z0-9._%+-]{2,}\\s*(@|\\(at\\)|\\[at\\]|\\{at\\}|\\bat\\b|\\bmalpa\\b|\\bmalpka\\b)\\s*[a-z0-9-]{2,}(\\.|\\s*(\\(dot\\)|\\[dot\\]|\\bdot\\b|\\bkropka\\b)\\s*)${TLD_SAFE}\\b`,
)
const EMAIL_PROVIDERS = /\b(gmail|hotmail|yahoo|icloud|protonmail|interia|gmx)\w*|\b(wp\.pl|o2\.pl|web\.de)\b/

const OWN_DOMAIN = /mobilny-interes\.com/g
const LINK = new RegExp(`(https?:\\/\\/|www\\.|\\b[a-z0-9-]{2,}\\.${TLD}\\b(?![a-z0-9-]))`)
const LINK_OBFUSCATED = new RegExp(`\\b[a-z0-9-]{3,}\\s*(\\(dot\\)|\\[dot\\]|\\bkropka\\b)\\s*${TLD_SAFE}\\b`)

/** Komunikatory i kontakt przez profil (@nazwa). Same nazwy serwisów sprzedażowych czy social mediów przepuszczamy. */
const MESSENGERS = [
  /\b(whats\s?app|wats?ap+|wa\.me|telegram|t\.me|viber|skype|messenger|wechat|threema|imessage|facetime|gadu-gadu|discord|snapchat)\b/,
  /\b(na|on|via|przez|w)\s+signal(u|em)?\b/,
  /(^|\s)@[a-z0-9_.]{3,}/,
]

/** Wezwania do kontaktu poza portalem (PL i EN). */
const OFF_PLATFORM = [
  /poza (portalem|platforma|serwisem|strona)/,
  /(bez|omin\w*|pominac|pominiemy|obejsc|obejdziemy)\s+(tego\s+)?(portal\w*|platform\w*|posrednik\w*|prowizj\w*|serwis\w*)/,
  /(prywatn\w*|bezposredni\w*)\s+(kontakt|wiadomos\w*|rozmow\w*|mail\w*|numer\w*)/,
  /(kontakt\w*|napisz|pisz|zadzwon|odezwij sie|dzwon)\w*\s+(sie\s+)?(do mnie\s+|ze mna\s+)?(bezposrednio|prywatnie)/,
  /\b(moj|podaj|daj|wyslij|zostaw|podam|dam|przesle)\w*\s+(mi\s+|ci\s+|panu\s+|pani\s+)?(swoj\w*\s+|moj\w*\s+)?(numer|nr|telefon|tel|komork\w*|mail\w*|e-mail\w*|kontakt\w*)\b/,
  /\b(zadzwon\w*|oddzwon\w*|dzwon(ic|cie|my)?|sms\w*|esemes\w*)\b/,
  /\b(outside|off)\s+(the\s+)?(platform|site|portal|website)/,
  /\b(avoid|skip|bypass|without)\s+(the\s+)?(platform|fee|commission|broker|middleman)/,
  /\b(call|text|phone|ring|email|e-mail|whatsapp)\s+me\b/,
  /\b(my|your)\s+(phone|number|mobile|cell|email|e-mail|contact details)\b/,
  /\bcontact (me )?directly\b/,
]

/** Próby umówienia spotkania lub rozmowy z pominięciem przycisku „Poproś o spotkanie”. */
const MEETING = [
  /\b(spotkajmy|spotkamy|spotkac|spotkam)\s+sie\b/,
  /\bspotkajmy\b/,
  /\bspotkani\w*\s+(z panem|z pania|z toba|z wami|osobiscie|na zywo|w cztery oczy)/,
  /\b(umowmy|umowimy|umowic|umowie|umowcie)\s+sie\b/,
  /\b(przyjade|przyjedzie|wpadne|wpadnie|odwiedze)\w*\s+(do (pana|pani|mnie|was|ciebie)|osobiscie)/,
  /\b(let'?s|we could|can we|shall we)\s+(meet|talk on the phone|have a call|catch up|grab a coffee)/,
  /\bmeet\s+(in person|up)\b/,
  /\b(video ?call|phone call|zoom call)\b/,
]

export type FilterResult = { blocked: boolean; flags: ContactFlag[] }

/** Sprawdza wiadomość. `blocked` = nie dostarczać (dopóki kontakt nie jest odblokowany). */
export function checkMessage(input: string): FilterResult {
  const flags = new Set<ContactFlag>()
  const base = normalize(input).replace(OWN_DOMAIN, ' ')
  const digits = wordsToDigits(base)
    // „o” wpisane zamiast zera w ciągu cyfr: „6oo 1OO 2oo”
    .replace(/\b[\do]*\d[\do]*\b/g, (m) => m.replace(/o/g, '0'))

  if (EMAIL_PLAIN.test(base) || EMAIL_OBFUSCATED.test(base) || EMAIL_PROVIDERS.test(base)) flags.add('email')
  if (hasPhoneLike(digits)) flags.add('phone')
  // IBAN: dwie litery + 2 cyfry + reszta (np. PL61 1090 …)
  if (/\b[a-z]{2}\s?\d{2}(\s?\d{4}){3,}/.test(base)) flags.add('phone')
  if (!flags.has('email') && (LINK.test(base) || LINK_OBFUSCATED.test(base))) flags.add('link')
  if (MESSENGERS.some((r) => r.test(base))) flags.add('messenger')
  if (OFF_PLATFORM.some((r) => r.test(base))) flags.add('offPlatform')
  if (MEETING.some((r) => r.test(base))) flags.add('meeting')

  return { blocked: flags.size > 0, flags: [...flags] }
}

/** Zastępuje wykryte dane kontaktowe znakiem „•••”. Do pokazania tekstu stronie, która nie powinna widzieć kontaktu. */
export function maskContacts(input: string): string {
  return input
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+/g, '•••')
    .replace(/\+?\d[\d\s().\-/]{7,}\d/g, (m) => (m.replace(/\D/g, '').length >= 9 ? '•••' : m))
    .replace(/(https?:\/\/|www\.)\S+/gi, '•••')
}
