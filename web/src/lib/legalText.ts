/**
 * Treść dokumentów prawnych: polityka prywatności, regulamin, polityka cookies.
 *
 * WERSJA ROBOCZA przygotowana pod operatora z siedzibą na Malcie (RODO, maltańska ustawa o ochronie danych
 * Cap. 586 i S.L. 586.01, unijny DSA, maltańska ustawa o handlu elektronicznym Cap. 426, prawo konsumenckie UE).
 * Przed publikacją w pełnej skali tekst powinien zatwierdzić prawnik. Dane operatora pochodzą z panelu
 * (Ustawienia > Dane firmy), więc po ich uzupełnieniu nie trzeba zmieniać kodu.
 */
import { LEGAL_VERSION } from './consent'
import type { Locale } from './i18n'
import type { CompanyInfo } from './legal'

export const LEGAL_SLUGS = ['privacy', 'terms', 'cookies'] as const
export type LegalSlug = (typeof LEGAL_SLUGS)[number]
export const isLegalSlug = (v: unknown): v is LegalSlug => LEGAL_SLUGS.includes(v as LegalSlug)

export type LegalSection = { h: string; p?: string[]; list?: string[]; table?: { head: string[]; rows: string[][] } }
export type LegalDoc = { title: string; updated: string; intro: string[]; sections: LegalSection[] }

const operator = (c: CompanyInfo, l: Locale) => {
  const name = c.legalName || 'Mobilny Interes'
  const parts = [name]
  if (c.address) parts.push(c.address.replace(/\s*\n\s*/g, ', '))
  if (c.registrationNumber) parts.push(l === 'pl' ? `nr rejestrowy ${c.registrationNumber}` : `company registration no. ${c.registrationNumber}`)
  if (c.taxId) parts.push(l === 'pl' ? `numer VAT ${c.taxId}` : `VAT no. ${c.taxId}`)
  return parts.join(', ')
}
const mail = (c: CompanyInfo, l: Locale) => c.email || (l === 'pl' ? 'formularz na stronie Kontakt' : 'the form on the Contact page')

function privacy(l: Locale, c: CompanyInfo): LegalDoc {
  if (l === 'en') {
    return {
      title: 'Privacy policy',
      updated: LEGAL_VERSION,
      intro: [
        `This policy explains how ${c.legalName || 'Mobilny Interes'} handles personal data on mobilny-interes.com. We collect only what we need to run the marketplace, keep it safe, and meet our legal duties.`,
      ],
      sections: [
        { h: '1. Who is responsible', p: [`The controller is ${operator(c, l)}. Contact for anything about your data: ${mail(c, l)}.`] },
        {
          h: '2. What data we process and why',
          table: {
            head: ['Data', 'Purpose', 'Legal basis (GDPR)'],
            rows: [
              ['Account: name, e-mail, password (hashed), country, role, saved listings', 'Running your account and the services you request', 'Art. 6(1)(b), contract'],
              ['Listings: description, financials, photos, legal form, tax or registration number (never shown publicly), contact phone', 'Publishing listings, moderation and verification', 'Art. 6(1)(b), contract; Art. 6(1)(f), preventing fraud'],
              ['Inquiries and calculator results: name, e-mail, phone, budget, preferences', 'Answering you and connecting buyers with sellers', 'Art. 6(1)(b), steps at your request'],
              ['Photo fingerprints (SHA-256) and text comparison', 'Detecting copied or fake listings', 'Art. 6(1)(f), safety of users'],
              ['Reports about listings', 'Handling notices under the Digital Services Act', 'Art. 6(1)(c), legal obligation'],
              ['Invoices and payment data', 'Accounting and tax', 'Art. 6(1)(c), legal obligation'],
              ['Marketing preferences, campaign source (UTM), referral code', 'Newsletters and offers, measuring campaigns, partner commissions', 'Art. 6(1)(a), consent, which you can withdraw at any time'],
            ],
          },
        },
        {
          h: '3. Who receives the data',
          p: [
            'We do not sell personal data. Sellers see the inquiries addressed to them; buyers see only the public part of a listing. Our team (moderators, finance) has access as far as their role requires, and every role is limited in the admin panel.',
            'We use processors bound by data processing agreements: Supabase (database and file storage on servers in Ireland, EU) and Hostinger (application hosting). Where a provider may access data from outside the EEA, it does so under the European Commission’s standard contractual clauses or an adequacy decision, such as the EU–US Data Privacy Framework.',
            'To help with support requests, an administrator can view the site as a given user for up to 2 hours. Each such access is logged, and the administrator cannot change your consents or delete your account in that mode.',
          'We may disclose data to public authorities when the law requires it.',
          ],
        },
        {
          h: '4. How long we keep it',
          list: [
            'Account and listings: while the account exists. After you delete the account we remove it and your listings at once.',
            'Inquiries and calculator results: up to 24 months after the last contact.',
            'Reports: up to 12 months after they are closed.',
            'Invoices and accounting records: as long as tax law requires (currently at least 6 years).',
            'Marketing consent: until you withdraw it; we keep proof of the consent and the withdrawal.',
          ],
        },
        {
          h: '5. Your rights',
          p: [
            'You can access, correct, delete, restrict or export your data, object to processing based on legitimate interest, and withdraw consent at any time without affecting earlier processing. In My account you can download your data and delete your account yourself. For anything else write to us; we answer within one month.',
            'You can complain to the Information and Data Protection Commissioner in Malta (idpc.org.mt) or to the supervisory authority in your own country, for example UODO in Poland.',
          ],
        },
        { h: '6. Automated decisions', p: ['We make no decisions with legal or similarly significant effects based solely on automated processing. The calculator and duplicate checks only help people: every listing decision is taken by a moderator.'] },
        { h: '7. Cookies', p: ['See the cookie policy for the list of cookies and how to change your choice.'] },
        { h: '8. Changes', p: ['We announce changes to this policy on this page and, for significant changes, by e-mail.'] },
      ],
    }
  }
  return {
    title: 'Polityka prywatności',
    updated: LEGAL_VERSION,
    intro: [
      `Ta polityka wyjaśnia, jak ${c.legalName || 'Mobilny Interes'} przetwarza dane osobowe w serwisie mobilny-interes.com. Zbieramy tylko to, czego potrzebujemy do prowadzenia giełdy firm, dbania o bezpieczeństwo i spełnienia obowiązków prawnych.`,
    ],
    sections: [
      { h: '1. Kto jest administratorem', p: [`Administratorem danych jest ${operator(c, l)}. Kontakt we wszystkich sprawach dotyczących danych: ${mail(c, l)}.`] },
      {
        h: '2. Jakie dane przetwarzamy i dlaczego',
        table: {
          head: ['Dane', 'Cel', 'Podstawa prawna (RODO)'],
          rows: [
            ['Konto: imię i nazwisko, e-mail, hasło (zaszyfrowane), kraj, rola, zapisane oferty', 'Prowadzenie konta i usług, o które prosisz', 'art. 6 ust. 1 lit. b, umowa'],
            ['Ogłoszenia: opis, dane finansowe, zdjęcia, forma prawna, NIP lub numer rejestrowy (nigdy niepublikowany), telefon kontaktowy', 'Publikacja ogłoszeń, moderacja i weryfikacja', 'art. 6 ust. 1 lit. b, umowa; art. 6 ust. 1 lit. f, przeciwdziałanie oszustwom'],
            ['Zapytania i wynik kalkulatora: imię, e-mail, telefon, budżet, preferencje', 'Odpowiedź i kontakt kupujących ze sprzedającymi', 'art. 6 ust. 1 lit. b, działania na Twoje żądanie'],
            ['Odciski zdjęć (SHA-256) i porównanie tekstów', 'Wykrywanie skopiowanych lub fikcyjnych ogłoszeń', 'art. 6 ust. 1 lit. f, bezpieczeństwo użytkowników'],
            ['Zgłoszenia ogłoszeń', 'Obsługa zgłoszeń zgodnie z aktem o usługach cyfrowych (DSA)', 'art. 6 ust. 1 lit. c, obowiązek prawny'],
            ['Faktury i dane płatności', 'Księgowość i podatki', 'art. 6 ust. 1 lit. c, obowiązek prawny'],
            ['Zgoda marketingowa, źródło wejścia (UTM), kod polecający', 'Informacje o ofertach, pomiar kampanii, rozliczenie partnerów', 'art. 6 ust. 1 lit. a, zgoda, którą możesz w każdej chwili wycofać'],
          ],
        },
      },
      {
        h: '3. Kto otrzymuje dane',
        p: [
          'Nie sprzedajemy danych osobowych. Sprzedający widzi zapytania skierowane do niego, a kupujący tylko publiczną część ogłoszenia. Zespół (moderatorzy, księgowość) ma dostęp w zakresie potrzebnym do swojej roli, a każda rola jest ograniczona w panelu.',
          'Korzystamy z podmiotów przetwarzających związanych umową powierzenia: Supabase (baza danych i pliki na serwerach w Irlandii, UE) oraz Hostinger (hosting aplikacji). Jeśli dostawca może mieć dostęp do danych spoza EOG, odbywa się to na podstawie standardowych klauzul umownych Komisji Europejskiej albo decyzji o adekwatności, np. EU–US Data Privacy Framework.',
          'Przy obsłudze zgłoszeń administrator może przez najwyżej 2 godziny zobaczyć serwis tak jak dany użytkownik. Każde takie wejście jest zapisywane, a w tym trybie administrator nie może zmienić Twoich zgód ani usunąć konta.',
          'Dane możemy ujawnić organom publicznym, gdy wymaga tego prawo.',
        ],
      },
      {
        h: '4. Jak długo przechowujemy dane',
        list: [
          'Konto i ogłoszenia: dopóki konto istnieje. Po usunięciu konta od razu usuwamy je razem z ogłoszeniami.',
          'Zapytania i wyniki kalkulatora: do 24 miesięcy od ostatniego kontaktu.',
          'Zgłoszenia: do 12 miesięcy od zamknięcia.',
          'Faktury i dokumenty księgowe: tak długo, jak wymagają przepisy podatkowe (obecnie co najmniej 6 lat).',
          'Zgoda marketingowa: do jej wycofania; przechowujemy dowód udzielenia i wycofania zgody.',
        ],
      },
      {
        h: '5. Twoje prawa',
        p: [
          'Masz prawo dostępu do danych, ich sprostowania, usunięcia, ograniczenia przetwarzania i przeniesienia, prawo sprzeciwu wobec przetwarzania na podstawie prawnie uzasadnionego interesu oraz prawo wycofania zgody w dowolnym momencie bez wpływu na wcześniejsze przetwarzanie. W „Moim koncie” możesz samodzielnie pobrać swoje dane i usunąć konto. W pozostałych sprawach napisz do nas, odpowiemy w ciągu miesiąca.',
          'Możesz złożyć skargę do maltańskiego organu ochrony danych (Information and Data Protection Commissioner, idpc.org.mt) albo do organu w swoim kraju, np. do Prezesa UODO w Polsce.',
        ],
      },
      { h: '6. Zautomatyzowane decyzje', p: ['Nie podejmujemy decyzji wywołujących skutki prawne wyłącznie automatycznie. Kalkulator i wykrywanie duplikatów tylko pomagają ludziom: o każdym ogłoszeniu decyduje moderator.'] },
      { h: '7. Cookies', p: ['Listę plików cookies i sposób zmiany wyboru opisuje polityka cookies.'] },
      { h: '8. Zmiany', p: ['O zmianach polityki informujemy na tej stronie, a o istotnych także e-mailem.'] },
    ],
  }
}

function terms(l: Locale, c: CompanyInfo): LegalDoc {
  if (l === 'en') {
    return {
      title: 'Terms of service',
      updated: LEGAL_VERSION,
      intro: [`These terms govern the use of mobilny-interes.com, run by ${operator(c, l)}. Single point of contact for users and authorities (Digital Services Act, Art. 11–12): ${mail(c, l)}, in Polish or English.`],
      sections: [
        { h: '1. What the service is', p: ['Mobilny Interes is an online marketplace where owners and brokers list businesses for sale and buyers find and contact them. We are not a party to any sale, do not hold money on behalf of buyers or sellers, and do not provide legal, tax or investment advice. The buyer calculator gives estimates only.'] },
        { h: '2. Account', p: ['You must be at least 18 and give true details. Keep your password safe. You can delete your account at any time in My account.'] },
        {
          h: '3. Listing rules',
          list: [
            'You may list a business only if you have the right to sell it or act for its owner.',
            'Financial data, photos and descriptions must be true and current. At least 4 own photos of the business are required.',
            'The tax or registration number is used for verification only and is never published.',
            'Not allowed: fictitious businesses, copied photos or texts, illegal activities, content that infringes the rights of others, and attempts to collect payments outside an agreed transaction.',
          ],
        },
        {
          h: '4. Moderation and verification',
          p: [
            'Every listing and every change to it is reviewed by a moderator before publication. Automated tools flag possible duplicates, but a person always takes the decision.',
            'If we reject, restrict or remove a listing, you will see the reason in My account, together with the facts relied on and the rule concerned (statement of reasons, DSA Art. 17). You can ask us to review the decision within 6 months by writing to the contact address; another person will look at it.',
            'The “Verified” badge means that our team has checked the documents provided by the seller. It is not a guarantee of the business’s value or results: always carry out your own due diligence.',
          ],
        },
        { h: '5. Reporting illegal or misleading content', p: ['Anyone can report a listing with the “Report listing” form on its page (DSA Art. 16). Please describe the problem precisely. We handle reports without undue delay and may suspend users who repeatedly publish illegal content or submit clearly unfounded reports.'] },
        {
          h: '6. Paid services',
          p: [
            'Basic listings are free. Paid services (for example verification, featured listings, Buyer Pass, broker plans) are described with their price before you order. Prices include VAT where applicable.',
            'If you are a consumer, you may withdraw from a contract concluded online within 14 days without giving a reason. If you ask us to start the service earlier and it is fully performed within that time, you lose the right of withdrawal; if it is partly performed, we refund the unused part.',
          ],
        },
        { h: '7. Complaints', p: [`Send complaints to ${mail(c, l)}. We reply within 14 days. Consumers may also use out-of-court dispute resolution, in Malta via the Malta Competition and Consumer Affairs Authority (MCCAA).`] },
        { h: '8. Liability', p: ['We are responsible for operating the service with due care. We are not liable for the content of listings published by users or for transactions between users, except where the law provides otherwise. Nothing in these terms limits rights that consumers have under mandatory law.'] },
        { h: '9. Governing law and changes', p: ['These terms are governed by the law of Malta. If you are a consumer, you also keep the protection of the mandatory law of your country of residence and may sue in its courts. We announce changes at least 15 days in advance.'] },
      ],
    }
  }
  return {
    title: 'Regulamin',
    updated: LEGAL_VERSION,
    intro: [`Regulamin określa zasady korzystania z serwisu mobilny-interes.com prowadzonego przez ${operator(c, l)}. Punkt kontaktowy dla użytkowników i organów (akt o usługach cyfrowych, art. 11–12): ${mail(c, l)}, po polsku lub angielsku.`],
    sections: [
      { h: '1. Czym jest serwis', p: ['Mobilny Interes to internetowa giełda, na której właściciele i brokerzy wystawiają firmy na sprzedaż, a kupujący je znajdują i kontaktują się ze sprzedającymi. Nie jesteśmy stroną transakcji, nie przechowujemy pieniędzy kupujących ani sprzedających i nie świadczymy doradztwa prawnego, podatkowego ani inwestycyjnego. Kalkulator kupującego podaje wyłącznie szacunki.'] },
      { h: '2. Konto', p: ['Konto może założyć osoba pełnoletnia, podając prawdziwe dane. Chroń swoje hasło. Konto możesz w każdej chwili usunąć w „Moim koncie”.'] },
      {
        h: '3. Zasady ogłoszeń',
        list: [
          'Ogłoszenie może dodać tylko osoba uprawniona do sprzedaży firmy albo działająca w imieniu właściciela.',
          'Dane finansowe, zdjęcia i opis muszą być prawdziwe i aktualne. Wymagane są co najmniej 4 własne zdjęcia działalności.',
          'NIP lub numer rejestrowy służy wyłącznie do weryfikacji i nigdy nie jest publikowany.',
          'Zabronione są: fikcyjne firmy, kopiowane zdjęcia i teksty, działalność nielegalna, treści naruszające prawa innych osób oraz próby pobierania opłat poza uzgodnioną transakcją.',
        ],
      },
      {
        h: '4. Moderacja i weryfikacja',
        p: [
          'Każde ogłoszenie i każdą jego zmianę przed publikacją sprawdza moderator. Narzędzia automatyczne oznaczają możliwe duplikaty, ale decyzję zawsze podejmuje człowiek.',
          'Jeśli odrzucimy, ograniczymy albo usuniemy ogłoszenie, w „Moim koncie” zobaczysz powód, fakty, na których się opieramy, i naruszoną zasadę (uzasadnienie zgodnie z art. 17 DSA). W ciągu 6 miesięcy możesz poprosić o ponowne rozpatrzenie, pisząc na adres kontaktowy; sprawę oceni inna osoba.',
          'Odznaka „Zweryfikowana” oznacza, że zespół sprawdził dokumenty przekazane przez sprzedającego. Nie jest gwarancją wartości ani wyników firmy: zawsze przeprowadź własne badanie (due diligence).',
        ],
      },
      { h: '5. Zgłaszanie nielegalnych lub wprowadzających w błąd treści', p: ['Każdy może zgłosić ogłoszenie formularzem „Zgłoś ogłoszenie” na jego stronie (art. 16 DSA). Opisz problem możliwie dokładnie. Zgłoszenia rozpatrujemy bez zbędnej zwłoki; możemy zawiesić konta, które wielokrotnie publikują nielegalne treści lub wysyłają oczywiście bezzasadne zgłoszenia.'] },
      {
        h: '6. Usługi płatne',
        p: [
          'Podstawowe ogłoszenie jest bezpłatne. Usługi płatne (np. weryfikacja, wyróżnienie, Buyer Pass, pakiety dla brokerów) opisujemy wraz z ceną przed zamówieniem. Ceny zawierają VAT, jeśli ma zastosowanie.',
          'Konsument może odstąpić od umowy zawartej przez internet w ciągu 14 dni bez podania przyczyny. Jeśli poprosisz o rozpoczęcie usługi wcześniej i zostanie ona w tym czasie w pełni wykonana, tracisz prawo odstąpienia; przy częściowym wykonaniu zwracamy niewykorzystaną część.',
        ],
      },
      { h: '7. Reklamacje', p: [`Reklamacje przyjmujemy pod adresem ${mail(c, l)} i odpowiadamy w ciągu 14 dni. Konsumenci mogą też skorzystać z pozasądowego rozwiązywania sporów, na Malcie za pośrednictwem Malta Competition and Consumer Affairs Authority (MCCAA), a w Polsce np. przez rzecznika konsumentów.`] },
      { h: '8. Odpowiedzialność', p: ['Odpowiadamy za prowadzenie serwisu z należytą starannością. Nie odpowiadamy za treść ogłoszeń dodanych przez użytkowników ani za transakcje między nimi, chyba że przepisy stanowią inaczej. Regulamin nie ogranicza praw, które konsumentom przysługują na podstawie przepisów bezwzględnie obowiązujących.'] },
      { h: '9. Prawo właściwe i zmiany', p: ['Regulamin podlega prawu maltańskiemu. Konsument zachowuje ochronę przepisów bezwzględnie obowiązujących państwa swojego zamieszkania i może pozwać nas przed tamtejszym sądem. O zmianach regulaminu informujemy z co najmniej 15-dniowym wyprzedzeniem.'] },
    ],
  }
}

function cookies(l: Locale, c: CompanyInfo): LegalDoc {
  const pl = l === 'pl'
  return {
    title: pl ? 'Polityka cookies' : 'Cookie policy',
    updated: LEGAL_VERSION,
    intro: [
      pl
        ? 'Używamy tylko kilku plików cookies. Niezbędne działają zawsze, bo bez nich nie da się zalogować ani zapamiętać Twojego wyboru. Cookies kampanii i poleceń zapisujemy wyłącznie po Twojej zgodzie. Nie używamy cookies reklamowych firm trzecich ani narzędzi śledzących.'
        : 'We use only a few cookies. Necessary ones always work, because without them you cannot sign in and we cannot remember your choice. Campaign and referral cookies are set only with your consent. We use no third-party advertising cookies or trackers.',
    ],
    sections: [
      {
        h: pl ? 'Lista plików cookies' : 'Cookies we use',
        table: {
          head: pl ? ['Nazwa', 'Rodzaj', 'Do czego służy', 'Ważność'] : ['Name', 'Type', 'Purpose', 'Expires'],
          rows: pl
            ? [
                ['payload-token', 'niezbędne', 'Utrzymanie zalogowania', '14 dni'],
                ['mi_consent', 'niezbędne', 'Zapamiętanie Twojego wyboru dotyczącego cookies', '6 miesięcy'],
                ['mi-sell-draft-v1 (pamięć przeglądarki)', 'niezbędne', 'Wersja robocza formularza sprzedaży, zapisana tylko na Twoim urządzeniu', 'do wysłania lub wyczyszczenia'],
                ['mi_utm_source, mi_utm_medium, mi_utm_campaign, mi_landing', 'za zgodą', 'Z jakiej kampanii pochodzi wizyta', '30 dni'],
                ['mi_ref', 'za zgodą', 'Kod polecający partnera, który Cię zaprosił', '30 dni'],
              ]
            : [
                ['payload-token', 'necessary', 'Keeps you signed in', '14 days'],
                ['mi_consent', 'necessary', 'Remembers your cookie choice', '6 months'],
                ['mi-sell-draft-v1 (browser storage)', 'necessary', 'Draft of the sell form, stored only on your device', 'until sent or cleared'],
                ['mi_utm_source, mi_utm_medium, mi_utm_campaign, mi_landing', 'with consent', 'Which campaign brought you here', '30 days'],
                ['mi_ref', 'with consent', 'Referral code of the partner who invited you', '30 days'],
              ],
        },
      },
      {
        h: pl ? 'Jak zmienić wybór' : 'How to change your choice',
        p: [
          pl
            ? 'Kliknij „Ustawienia cookies” w stopce strony. Wybór „Tylko niezbędne” od razu usuwa cookies kampanii i poleceń. Możesz też usunąć cookies w ustawieniach przeglądarki.'
            : 'Click “Cookie settings” in the footer. Choosing “Necessary only” immediately deletes campaign and referral cookies. You can also delete cookies in your browser settings.',
          pl ? `Pytania: ${mail(c, l)}.` : `Questions: ${mail(c, l)}.`,
        ],
      },
    ],
  }
}

export function legalDoc(slug: LegalSlug, locale: Locale, company: CompanyInfo): LegalDoc {
  if (slug === 'privacy') return privacy(locale, company)
  if (slug === 'terms') return terms(locale, company)
  return cookies(locale, company)
}
