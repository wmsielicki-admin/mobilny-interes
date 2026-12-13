import { BadgeCheck, EyeOff, Flag, ListChecks, ScanSearch, UserCheck } from 'lucide-react'
import Link from 'next/link'

import { MIN_DESCRIPTION, MIN_PHOTOS } from '@/lib/completeness'
import { href } from '@/lib/i18n'
import { getT } from '@/lib/locale'

type Step = { title: string; text: string; points?: string[] }
type Content = {
  title: string
  lead: string
  steps: Step[]
  limitsTitle: string
  limits: string[]
  ctaListings: string
  ctaSell: string
}

const CONTENT: Record<'pl' | 'en', Content> = {
  pl: {
    title: 'Jak weryfikujemy oferty',
    lead: 'Kupno firmy to duża decyzja. Dlatego zanim ogłoszenie pojawi się w serwisie, musi spełnić konkretne wymagania i przejść przez moderatora. Oto dokładnie, co sprawdzamy.',
    steps: [
      {
        title: 'Komplet danych, zanim w ogóle wyślesz ogłoszenie',
        text: 'Formularz nie przepuści ogłoszenia, w którym brakuje podstaw. Wymagamy:',
        points: [
          `co najmniej ${MIN_PHOTOS} zdjęć firmy lub lokalu,`,
          `opisu na co najmniej ${MIN_DESCRIPTION} znaków,`,
          'ceny (albo wyraźnego „cena na zapytanie”), liczby pracowników i rodzaju lokalu,',
          'przychodu i zysku z ostatniego roku. Wyniki z wcześniejszych lat i koszty stałe podnoszą wskaźnik kompletności,',
          'danych kontaktowych sprzedającego: imienia, e-maila i telefonu,',
          'numeru NIP (dla firm z innych krajów: numeru rejestrowego). Dla firm z Polski sprawdzamy poprawność NIP (sumę kontrolną).',
        ],
      },
      {
        title: 'Automatyczne sygnały ostrzegawcze',
        text: 'System porównuje każde nowe ogłoszenie z tymi, które już mamy, i oznacza dla moderatora:',
        points: [
          'zdjęcia, które pojawiły się już w innym ogłoszeniu (porównujemy cyfrowy odcisk pliku),',
          'opis skopiowany z innego ogłoszenia,',
          'niepoprawny numer NIP,',
          'ogłoszenia zgłoszone przez użytkowników.',
        ],
      },
      {
        title: 'Każde ogłoszenie sprawdza człowiek',
        text: 'Nic nie publikuje się automatycznie. Moderator czyta ogłoszenie, ogląda zdjęcia i sygnały ostrzegawcze, a potem je publikuje albo odrzuca. Jedno konto może mieć naraz najwyżej 2 ogłoszenia czekające na moderację, co utrudnia masowe wrzucanie fikcyjnych ofert.',
      },
      {
        title: 'Odznaka „Zweryfikowana”',
        text: 'Część ogłoszeń ma dodatkową odznakę. Oznacza ona, że nasz zespół sprawdził dokumenty firmy i dane sprzedającego. Odznakę przyznaje wyłącznie moderator, sprzedający nie może jej ustawić sam.',
      },
      {
        title: 'Dane sprzedającego są chronione',
        text: 'Nie publikujemy e-maila, telefonu ani pełnej nazwy firmy sprzedającego. Kupujący wysyła zapytanie przez formularz, a sprzedający sam decyduje, komu odpowie. Dzięki temu poufna sprzedaż pozostaje poufna.',
      },
      {
        title: 'Każdy może zgłosić ogłoszenie',
        text: 'Pod każdą ofertą jest przycisk „Zgłoś ogłoszenie”. Zgłoszenie trafia do moderatora, a sprzedający nie dowie się, kto je wysłał.',
      },
    ],
    limitsTitle: 'Czego nie robimy',
    limits: [
      'Nie jesteśmy stroną transakcji i nie gwarantujemy wyników finansowych firm. Liczby w ogłoszeniu podaje sprzedający.',
      'Weryfikacja ogranicza ryzyko, ale nie zastępuje badania firmy przed zakupem. Przed podpisaniem umowy sprawdź dokumenty z księgowym i prawnikiem.',
    ],
    ctaListings: 'Przeglądaj oferty',
    ctaSell: 'Dodaj swoją firmę',
  },
  en: {
    title: 'How we verify listings',
    lead: 'Buying a business is a big decision. Before a listing appears on the site, it has to meet specific requirements and pass a moderator. Here is exactly what we check.',
    steps: [
      {
        title: 'Complete data before you can even submit',
        text: 'The form will not accept a listing that is missing the basics. We require:',
        points: [
          `at least ${MIN_PHOTOS} photos of the business or premises,`,
          `a description of at least ${MIN_DESCRIPTION} characters,`,
          'a price (or a clear “price on request”), the number of staff and the type of premises,',
          'revenue and profit for the last year. Earlier years and fixed costs raise the completeness score,',
          "the seller's contact details: name, email and phone,",
          'a tax or company registration number. For Polish companies we check that the NIP is valid (checksum).',
        ],
      },
      {
        title: 'Automatic warning signals',
        text: 'The system compares every new listing with those we already have and flags for the moderator:',
        points: [
          'photos already used in another listing (we compare a digital fingerprint of the file),',
          'descriptions copied from another listing,',
          'an invalid tax ID,',
          'listings reported by users.',
        ],
      },
      {
        title: 'A person checks every listing',
        text: 'Nothing is published automatically. A moderator reads the listing, looks at the photos and the warning signals, then publishes or rejects it. One account can have at most 2 listings waiting for moderation at a time, which makes mass fake listings harder.',
      },
      {
        title: 'The “Verified” badge',
        text: "Some listings carry an extra badge. It means our team has checked the company's documents and the seller's details. Only a moderator can grant it; sellers cannot set it themselves.",
      },
      {
        title: "The seller's details are protected",
        text: "We do not publish the seller's email, phone or the company's legal name. Buyers send an inquiry through the form, and the seller decides whom to answer. A confidential sale stays confidential.",
      },
      {
        title: 'Anyone can report a listing',
        text: 'Every listing has a “Report listing” button. Reports go to a moderator, and the seller never learns who sent them.',
      },
    ],
    limitsTitle: 'What we do not do',
    limits: [
      "We are not a party to the transaction and do not guarantee any company's financial results. Figures in a listing come from the seller.",
      'Verification reduces risk but does not replace due diligence. Before signing, review the documents with an accountant and a lawyer.',
    ],
    ctaListings: 'Browse listings',
    ctaSell: 'List your business',
  },
}

const ICONS = [ListChecks, ScanSearch, UserCheck, BadgeCheck, EyeOff, Flag]

export async function generateMetadata() {
  const { locale } = await getT()
  const c = CONTENT[locale === 'pl' ? 'pl' : 'en']
  return { title: c.title, description: c.lead }
}

export default async function HowWeVerifyPage() {
  const { locale } = await getT()
  const c = CONTENT[locale === 'pl' ? 'pl' : 'en']
  return (
    <div className="shell section">
      <div className="narrow-text">
        <h1>{c.title}</h1>
        <p className="lead">{c.lead}</p>
      </div>
      <ol className="verify-steps">
        {c.steps.map((s, i) => {
          const Icon = ICONS[i]
          return (
            <li key={s.title}>
              <span className="verify-steps__icon" aria-hidden><Icon size={22} /></span>
              <div>
                <h2>{s.title}</h2>
                <p>{s.text}</p>
                {s.points && (
                  <ul>
                    {s.points.map((p) => <li key={p}>{p}</li>)}
                  </ul>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      <div className="box verify-limits">
        <h2>{c.limitsTitle}</h2>
        <ul>
          {c.limits.map((l) => <li key={l}>{l}</li>)}
        </ul>
      </div>
      <div className="actions">
        <Link href={href(locale, '/listings')} className="button primary-dark">{c.ctaListings}</Link>
        <Link href={href(locale, '/sell')} className="button secondary">{c.ctaSell}</Link>
      </div>
    </div>
  )
}
