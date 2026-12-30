import type { CollectionConfig, Field, GlobalConfig } from 'payload'

/**
 * Podpowiedzi w panelu: przykład w pustym polu (placeholder) i krótki opis pod polem.
 * Trzymane w jednym miejscu, żeby nie mieszać ich z logiką kolekcji; nakładane w payload.config.
 * Klucz pola = nazwa (dla pól w grupach i tablicach: „grupa.pole”). Istniejących opisów nie nadpisujemy.
 * Same teksty interfejsu: bez wpływu na bazę danych.
 */
type T = { pl: string; en: string }
type Hint = { ph?: T; desc?: T }
type Hints = Record<string, Hint>

const t = (pl: string, en: string): T => ({ pl, en })

/** Opis listy (pod tytułem) i komunikat dla pustej listy: do czego służy i od czego zacząć. */
export type ListHint = { description?: T; empty: T }

export const LIST_HINTS: Record<string, ListHint> = {
  listings: {
    description: t(
      'Firmy na sprzedaż. Nowe ogłoszenia od sprzedających trafiają tu ze statusem „Do moderacji”.',
      'Businesses for sale. New listings from sellers arrive here as “Pending review”.',
    ),
    empty: t(
      'Nie ma jeszcze ogłoszeń. Pojawią się, gdy sprzedający wyśle formularz na stronie. Możesz też dodać pierwsze sam: „Utwórz nowy” i zacznij od tytułu, branży, kraju i ceny.',
      'No listings yet. They appear when a seller submits the form on the site, or create the first one yourself.',
    ),
  },
  inquiries: {
    description: t(
      'Wiadomości z formularzy na stronie: pytania o oferty, chęć sprzedaży firmy, kontakt ogólny.',
      'Messages from site forms: listing questions, sell requests, general contact.',
    ),
    empty: t(
      'Nikt jeszcze nie napisał. Zapytania z formularzy na stronie pojawią się tu automatycznie, a autor trafi też do Kontaktów.',
      'Nobody has written yet. Form inquiries appear here automatically and the author is added to Contacts.',
    ),
  },
  reports: {
    description: t(
      'Zgłoszenia ogłoszeń od użytkowników („Zgłoś ogłoszenie” na stronie oferty).',
      'Listing reports from users (“Report listing” on the listing page).',
    ),
    empty: t(
      'Brak zgłoszeń. Gdy ktoś zgłosi ogłoszenie, pojawi się tutaj, a oferta dostanie oznaczenie „Zgłoszone przez użytkowników”.',
      'No reports. When someone reports a listing it appears here and the listing is flagged.',
    ),
  },
  users: {
    description: t(
      'Konta na stronie (kupujący, sprzedający, brokerzy) i zespół. Rolę nadajesz w karcie konta.',
      'Site accounts (buyers, sellers, brokers) and the team. Set roles in the account card.',
    ),
    empty: t('Brak kont. Nowe pojawią się po rejestracji na stronie albo po zaproszeniu do zespołu.', 'No accounts yet.'),
  },
  contacts: {
    description: t(
      'Baza klientów (CRM): osoby i firmy. Zapytania i leady z kalkulatora dodają się tu same.',
      'Customer base (CRM): people and companies. Inquiries and calculator leads are added automatically.',
    ),
    empty: t(
      'Brak kontaktów. Dodadzą się same z zapytań i kalkulatora; możesz też dodać kogoś ręcznie, np. sprzedającego poznanego telefonicznie.',
      'No contacts yet. They are added from inquiries and the calculator, or add one manually.',
    ),
  },
  'buyer-leads': {
    description: t(
      'Kupujący, którzy wypełnili kalkulator na stronie i zostawili kontakt.',
      'Buyers who filled in the calculator on the site and left their details.',
    ),
    empty: t(
      'Nikt jeszcze nie wypełnił kalkulatora kupującego (strona /calculator). Każdy nowy lead pojawi się tu ze statusem „Nowy”.',
      'Nobody has used the buyer calculator yet. New leads appear here as “New”.',
    ),
  },
  posts: {
    description: t('Artykuły na blogu i poradniki dla kupujących i sprzedających.', 'Blog articles and guides.'),
    empty: t(
      'Brak artykułów. Zacznij od poradnika, o który pytają klienci, np. „Jak kupić firmę w Portugalii krok po kroku”.',
      'No articles yet. Start with a guide customers ask about.',
    ),
  },
  media: {
    description: t('Zdjęcia do ogłoszeń, bloga i reklam. Każde musi mieć krótki opis (tekst alternatywny).', 'Images for listings, blog and ads.'),
    empty: t('Brak zdjęć. Wgraj pierwsze przyciskiem „Utwórz nowy” albo przeciągnij plik.', 'No images yet. Upload the first one.'),
  },
  channels: {
    description: t('Miejsca, w których promujesz serwis: profile społecznościowe, portale, newsletter.', 'Where you promote the site: social profiles, portals, newsletter.'),
    empty: t('Brak kanałów. Dodaj pierwszy, np. profil na Facebooku albo grupę „Polacy w Portugalii”.', 'No channels yet. Add the first one.'),
  },
  campaigns: {
    description: t('Kampanie promocyjne: cel, budżet, link z UTM i wyniki.', 'Promotional campaigns: goal, budget, UTM link and results.'),
    empty: t(
      'Brak kampanii. Najpierw dodaj kanał (Kanały promocji), potem kampanię z budżetem i datami. Link z UTM wygeneruje się sam.',
      'No campaigns yet. Add a channel first, then a campaign.',
    ),
  },
  'content-plan': {
    description: t('Plan publikacji: co, gdzie i kiedy publikujemy.', 'Content calendar: what, where and when.'),
    empty: t('Kalendarz jest pusty. Dodaj pierwszą publikację z datą i kanałem, np. post o nowej ofercie.', 'The calendar is empty. Add the first post.'),
  },
  invoices: {
    description: t('Faktury sprzedażowe: za ogłoszenia, abonamenty i prowizje.', 'Sales invoices: listing fees, subscriptions and commissions.'),
    empty: t(
      'Brak faktur. Przed pierwszą uzupełnij Dane firmy (do faktur), potem „Utwórz nowy”: nabywca, pozycje, termin płatności. Numer nada się sam.',
      'No invoices yet. Fill in company details first, then create one.',
    ),
  },
  expenses: {
    description: t('Koszty firmy: reklamy, hosting, księgowość. Z nich liczy się wynik na pulpicie.', 'Business costs; used for the result on the dashboard.'),
    empty: t('Brak kosztów. Dodaj pierwszy, np. abonament hostingu albo fakturę za reklamę, i dołącz skan.', 'No expenses yet. Add the first one.'),
  },
  documents: {
    description: t('Prywatne pliki zespołu: umowy, NDA, faktury kosztowe. Niewidoczne na stronie.', 'Private team files: contracts, NDAs, receipts.'),
    empty: t('Brak dokumentów. Wgraj PDF lub zdjęcie, np. podpisaną umowę albo NDA.', 'No documents yet. Upload a PDF or image.'),
  },
}

const COLLECTION_HINTS: Record<string, Hints> = {
  listings: {
    title: { ph: t('np. Kawiarnia z ogródkiem w centrum Lizbony', 'e.g. Café with terrace in central Lisbon') },
    summary: {
      ph: t(
        'np. Działa od 2015 r., stali klienci, 40 miejsc, zysk ok. 6 000 EUR miesięcznie. Właściciel wraca do Polski.',
        'e.g. Since 2015, loyal customers, 40 seats, profit ~6,000 EUR/month.',
      ),
      desc: t('2–3 zdania na kartę oferty w wynikach wyszukiwania (do 300 znaków).', '2–3 sentences shown on the listing card (max 300 characters).'),
    },
    images: { desc: t('Minimum 4 zdjęcia, najlepiej wnętrze, wejście, sala i zaplecze.', 'At least 4 photos.') },
    industry: { ph: t('Wybierz branżę', 'Choose industry') },
    country: { ph: t('Wybierz kraj', 'Choose country') },
    city: { ph: t('np. Lizbona', 'e.g. Lisbon') },
    businessKind: { ph: t('np. Restauracje', 'e.g. Restaurants') },
    cuisine: { ph: t('np. Hiszpańska', 'e.g. Spanish') },
    address: { ph: t('np. Rua Augusta 24', 'e.g. Rua Augusta 24') },
    askingPrice: { ph: t('np. 180000', 'e.g. 180000'), desc: t('Bez spacji i waluty; walutę wybierasz obok.', 'Digits only; choose the currency next to it.') },
    annualRevenue: { ph: t('np. 420000', 'e.g. 420000') },
    annualProfit: { ph: t('np. 72000', 'e.g. 72000') },
    employees: { ph: t('np. 6', 'e.g. 6') },
    employeeCostsMonthly: { ph: t('np. 9500', 'e.g. 9500') },
    yearFounded: { ph: t('np. 2015', 'e.g. 2015') },
    legalForm: { ph: t('Wybierz formę prawną', 'Choose legal form') },
    dealType: { ph: t('Udziały, majątek czy oba?', 'Shares, assets or both?') },
    'financialHistory.year': { ph: t('np. 2025', 'e.g. 2025') },
    'financialHistory.revenue': { ph: t('np. 420000', 'e.g. 420000') },
    'financialHistory.profit': { ph: t('np. 72000', 'e.g. 72000') },
    rentMonthly: { ph: t('np. 2200', 'e.g. 2200') },
    utilitiesMonthly: { ph: t('np. 650', 'e.g. 650') },
    otherCostsMonthly: { ph: t('np. 800', 'e.g. 800') },
    reasonForSale: { ph: t('Wybierz powód', 'Choose a reason') },
    handoverSupport: { ph: t('np. 4 tygodnie wdrożenia, przedstawienie dostawcom i stałym klientom', 'e.g. 4 weeks of training, introductions to suppliers') },
    premisesType: { ph: t('Własny, wynajmowany…', 'Owned, leased…') },
    premisesArea: { ph: t('np. 120', 'e.g. 120') },
    equipment: { ph: t('np. ekspres La Marzocco (2022), 2 lodówki, meble na 40 miejsc, kasa fiskalna', 'e.g. espresso machine (2022), 2 fridges, furniture for 40') },
    customerBase: { ph: t('np. 70% stali klienci z okolicy, 30% turyści; Uber Eats i Glovo', 'e.g. 70% regulars, 30% tourists; delivery apps') },
    handoverWeeks: { ph: t('np. 4', 'e.g. 4') },
    documents: { ph: t('Wybierz dokumenty', 'Choose documents') },
    listingFee: { ph: t('np. 490', 'e.g. 490') },
    customRate: { ph: t('np. 4', 'e.g. 4') },
    customMinimum: { ph: t('np. 5000', 'e.g. 5000') },
    customFixed: { ph: t('np. 8000', 'e.g. 8000') },
    termsNote: { ph: t('np. Umowa z 10.12.2026, uzgodnił Paweł telefonicznie', 'e.g. Agreement of 10.12.2026, agreed by phone') },
    contactName: { ph: t('np. Maria Silva', 'e.g. Maria Silva') },
    contactEmail: { ph: t('np. maria@kawiarnia.pt', 'e.g. maria@cafe.pt') },
    contactPhone: { ph: t('np. +351 912 345 678', 'e.g. +351 912 345 678'), desc: t('Z numerem kierunkowym kraju.', 'With country code.') },
    businessName: { ph: t('np. Café Sol Lda', 'e.g. Café Sol Lda') },
    registrationNumber: { ph: t('np. 5213456789 albo PT509876543', 'e.g. PT509876543') },
    slug: { desc: t('Końcówka adresu oferty. Tworzy się sama z tytułu; zmieniaj tylko w razie potrzeby.', 'End of the listing URL. Generated from the title.') },
    owner: { ph: t('Konto sprzedającego', 'Seller account') },
    broker: { ph: t('Opcjonalnie: broker lub partner', 'Optional: broker or partner') },
    moderationNote: {
      ph: t('np. Poprosiłem o bilans za 2025, czekam', 'e.g. Asked for the 2025 balance sheet'),
      desc: t('Tylko dla zespołu, sprzedający tego nie widzi.', 'Team only, the seller does not see it.'),
    },
    rejectionReason: { ph: t('Wybierz powód', 'Choose a reason') },
    sellerMessage: { ph: t('np. Brakuje zdjęć zaplecza i wyników za 2025. Uzupełnij i wyślij ponownie.', 'e.g. Missing photos and 2025 results. Please add and resubmit.') },
  },
  inquiries: {
    listing: { ph: t('Puste = zapytanie ogólne', 'Empty = general inquiry') },
    name: { ph: t('np. Jan Kowalski', 'e.g. John Smith') },
    email: { ph: t('np. jan.kowalski@gmail.com', 'e.g. john@gmail.com') },
    phone: { ph: t('np. +48 600 123 456', 'e.g. +48 600 123 456') },
    message: { ph: t('np. Czy lokal ma umowę najmu na co najmniej 5 lat?', 'e.g. Is the lease at least 5 years?') },
    assignedTo: { ph: t('Kto z zespołu odpowiada', 'Who on the team handles it') },
    internalNotes: {
      ph: t('np. Dzwoniłem 17.12, oddzwoni po świętach', 'e.g. Called on 17.12, will call back'),
      desc: t('Tylko dla zespołu.', 'Team only.'),
    },
  },
  reports: {
    listing: { ph: t('Którego ogłoszenia dotyczy', 'Which listing') },
    reason: { ph: t('Wybierz powód', 'Choose a reason') },
    message: { ph: t('np. Te same zdjęcia są w ogłoszeniu MI-4F2K9A', 'e.g. The same photos are in listing MI-4F2K9A') },
    email: { ph: t('np. anna@example.com', 'e.g. anna@example.com') },
  },
  conversations: {
    unlockNote: { ph: t('np. Potwierdzenie przedstawienia podpisane 16.12.2026', 'e.g. Introduction confirmation signed 16.12.2026') },
    internalNotes: { ph: t('np. Kupujący pyta o finansowanie, oddzwonić', 'e.g. Buyer asks about financing'), desc: t('Tylko dla zespołu.', 'Team only.') },
    'deal.salePrice': { ph: t('np. 165000', 'e.g. 165000') },
    'deal.saleCurrency': { ph: t('Jak w ogłoszeniu', 'As in listing') },
    'deal.commissionDue': { ph: t('np. 6600', 'e.g. 6600') },
    'deal.commissionNote': { ph: t('np. Aneks z 20.12.2026: prowizja 4%, uzgodnił Wojciech', 'e.g. Annex of 20.12.2026: 4% fee') },
    'deal.invoice': { ph: t('Wybierz fakturę za prowizję', 'Choose the commission invoice') },
  },
  users: {
    name: { ph: t('np. Anna Nowak', 'e.g. Anna Smith') },
    phone: { ph: t('np. +48 600 123 456', 'e.g. +48 600 123 456') },
    country: { ph: t('np. Polska', 'e.g. Poland') },
    'buyerProfile.budgetMin': { ph: t('np. 50000', 'e.g. 50000') },
    'buyerProfile.budgetMax': { ph: t('np. 200000', 'e.g. 200000') },
    'buyerProfile.targetCountries': { ph: t('np. Portugalia (Enter, aby dodać kolejny)', 'e.g. Portugal (Enter to add more)') },
    'buyerProfile.industries': { ph: t('Wybierz branże', 'Choose industries') },
    'buyerProfile.about': { ph: t('np. Prowadziłem restaurację w Krakowie 8 lat, szukam lokalu nad morzem', 'e.g. Ran a restaurant for 8 years, looking by the sea') },
    referralCode: { ph: t('np. PAWEL10', 'e.g. PAUL10') },
    referredBy: { ph: t('Kto polecił to konto', 'Who referred this account') },
  },
  contacts: {
    name: { ph: t('np. Maria Silva', 'e.g. Maria Silva'), desc: t('Osoba albo nazwa firmy, np. Café Sol Lda.', 'A person or a company name.') },
    email: { ph: t('np. maria@kawiarnia.pt', 'e.g. maria@cafe.pt') },
    phone: { ph: t('np. +351 912 345 678', 'e.g. +351 912 345 678') },
    country: { ph: t('np. Portugalia', 'e.g. Portugal') },
    company: { ph: t('Firma, w której pracuje ta osoba', 'Company this person works for') },
    taxId: { ph: t('np. PT509876543', 'e.g. PT509876543') },
    address: { ph: t('np. Rua Augusta 100, 1100-053 Lizbona, Portugalia', 'e.g. Rua Augusta 100, 1100-053 Lisbon, Portugal') },
    source: { ph: t('np. polecenie', 'e.g. referral'), desc: t('Skąd znamy ten kontakt.', 'Where the contact came from.') },
    tags: { ph: t('np. restauracje (Enter, aby dodać)', 'e.g. restaurants (Enter to add)') },
    owner: { ph: t('Kto z zespołu prowadzi kontakt', 'Team member in charge') },
    linkedUser: { ph: t('Konto na stronie, jeśli ma', 'Site account, if any') },
  },
  'buyer-leads': {
    name: { ph: t('np. Piotr Wiśniewski', 'e.g. Peter Smith') },
    email: { ph: t('np. piotr@gmail.com', 'e.g. peter@gmail.com') },
    phone: { ph: t('np. +48 600 123 456', 'e.g. +48 600 123 456') },
    capital: { ph: t('np. 150000', 'e.g. 150000') },
    financingPct: { ph: t('np. 30', 'e.g. 30') },
    income: { ph: t('np. 12000', 'e.g. 12000') },
    maxPrice: { ph: t('np. 400000', 'e.g. 400000') },
    minProfit: { ph: t('np. 150000', 'e.g. 150000') },
    industries: { ph: t('Wybierz branże', 'Choose industries') },
    countries: { ph: t('np. PT (Enter, aby dodać)', 'e.g. PT (Enter to add)') },
    region: { ph: t('np. Algarve', 'e.g. Algarve') },
    message: { ph: t('np. Szukam baru przy plaży, mogę się przeprowadzić od wiosny', 'e.g. Looking for a beach bar') },
    matches: { ph: t('Oferty, które pasują', 'Matching listings') },
  },
  posts: {
    title: { ph: t('np. Jak kupić firmę w Portugalii: 7 kroków', 'e.g. How to buy a business in Portugal: 7 steps') },
    excerpt: {
      ph: t('np. Od sprawdzenia dokumentów po umowę u notariusza: co zrobić i ile to kosztuje.', 'e.g. From due diligence to the notary: steps and costs.'),
      desc: t('1–2 zdania na liście artykułów i w Google.', '1–2 sentences for the list and Google.'),
    },
    'seo.metaTitle': {
      ph: t('np. Kupno firmy w Portugalii – poradnik 2026', 'e.g. Buying a business in Portugal – 2026 guide'),
      desc: t('Tytuł w wynikach Google, do ok. 60 znaków. Puste = tytuł artykułu.', 'Google title, ~60 characters. Empty = article title.'),
    },
    'seo.metaDescription': {
      ph: t('np. Krok po kroku: dokumenty, podatki, notariusz i koszty zakupu firmy w Portugalii.', 'e.g. Step by step: documents, taxes, notary and costs.'),
      desc: t('Opis w wynikach Google, do ok. 155 znaków.', 'Google description, ~155 characters.'),
    },
    slug: { desc: t('Końcówka adresu artykułu. Tworzy się sama z tytułu.', 'End of the article URL. Generated from the title.') },
    category: { ph: t('Wybierz kategorię', 'Choose category') },
    author: { ph: t('Kto napisał', 'Who wrote it') },
  },
  media: {
    alt: {
      ph: t('np. Sala kawiarni z oknami na ulicę', 'e.g. Café room with street windows'),
      desc: t('Co widać na zdjęciu, jednym zdaniem. Pomaga w Google i osobom niewidomym.', 'What the photo shows, in one sentence.'),
    },
    credit: { ph: t('np. Właściciel firmy albo Unsplash / Jan Kowalski', 'e.g. Business owner or Unsplash / John Smith') },
    tags: { ph: t('Gdzie użyte: listing, blog…', 'Where used: listing, blog…') },
  },
  channels: {
    name: { ph: t('np. Polacy w PT (FB)', 'e.g. Poles in PT (FB)') },
    type: { ph: t('Wybierz rodzaj', 'Choose type') },
    platform: { ph: t('Wybierz platformę', 'Choose platform') },
    handle: { ph: t('np. @mobilnyinteres', 'e.g. @mobilnyinteres') },
    url: { ph: t('np. https://facebook.com/…', 'e.g. https://facebook.com/…') },
    monthlyBudget: { ph: t('np. 500', 'e.g. 500') },
    markets: { ph: t('np. PL (Enter, aby dodać)', 'e.g. PL (Enter to add)') },
    notes: { ph: t('np. Posty we wtorki i piątki; dostęp ma Paweł', 'e.g. Posts on Tue and Fri; Paul has access') },
    owner: { ph: t('Kto prowadzi kanał', 'Who runs the channel') },
  },
  campaigns: {
    name: { ph: t('np. Wiosna 2027', 'e.g. Spring 2027') },
    channel: { ph: t('Gdzie leci kampania', 'Where the campaign runs') },
    audience: { ph: t('Do kogo', 'Audience') },
    goal: { ph: t('np. 20 nowych ogłoszeń; przekaz: sprzedaj firmę bez pośrednika z ukrytymi opłatami', 'e.g. 20 new listings; message: sell without hidden fees') },
    budget: { ph: t('np. 2000', 'e.g. 2000') },
    landingUrl: { ph: t('np. https://mobilny-interes.com/sprzedaj', 'e.g. https://mobilny-interes.com/sell') },
    utmSource: { ph: t('np. facebook', 'e.g. facebook') },
    utmMedium: { ph: t('np. paid_social', 'e.g. paid_social') },
    utmCampaign: { ph: t('np. wiosna-2027-sprzedajacy', 'e.g. spring-2027-sellers') },
    'results.impressions': { ph: t('np. 25000', 'e.g. 25000') },
    'results.clicks': { ph: t('np. 640', 'e.g. 640') },
    'results.spent': { ph: t('np. 1850', 'e.g. 1850') },
    'results.notes': { ph: t('np. Najlepiej działały zdjęcia lokali; wideo słabiej', 'e.g. Venue photos worked best') },
  },
  'content-plan': {
    title: { ph: t('np. Kawiarnia w Lizbonie', 'e.g. Café in Lisbon') },
    channel: { ph: t('Gdzie publikujemy', 'Where we publish') },
    campaign: { ph: t('Opcjonalnie: w ramach kampanii', 'Optional: part of a campaign') },
    language: { ph: t('Wybierz język', 'Choose language') },
    copy: { ph: t('np. Kawiarnia z ogródkiem w centrum Lizbony szuka nowego właściciela. Zysk ok. 6 000 EUR/mies. Szczegóły w linku.', 'e.g. Café in central Lisbon looking for a new owner…') },
    relatedListing: { ph: t('Opcjonalnie: którą ofertę promujemy', 'Optional: listing promoted') },
    relatedPost: { ph: t('Opcjonalnie: który artykuł', 'Optional: article promoted') },
    publishedUrl: { ph: t('np. https://fb.com/…', 'e.g. https://fb.com/…'), desc: t('Link do opublikowanego posta.', 'Link to the published post.') },
    assignee: { ph: t('Kto przygotowuje', 'Who prepares it') },
  },
  invoices: {
    customer: { ph: t('Wybierz z Kontaktów', 'Choose from Contacts') },
    currency: { ph: t('Wybierz walutę', 'Choose currency') },
    revenueType: { ph: t('Za co jest faktura', 'What the invoice is for') },
    'items.description': { ph: t('np. Pakiet Premium – ogłoszenie MI-4F2K9A (60 dni)', 'e.g. Premium package – listing MI-4F2K9A (60 days)') },
    'items.quantity': { ph: t('np. 1', 'e.g. 1') },
    'items.unitPrice': { ph: t('np. 490', 'e.g. 490') },
    'items.vatRate': { ph: t('np. 18', 'e.g. 18') },
    vatTreatment: { ph: t('Wybierz sposób rozliczenia VAT', 'Choose VAT treatment') },
    customerVatId: { ph: t('np. PL5213456789', 'e.g. PL5213456789') },
    notes: { ph: t('np. Dziękujemy za współpracę. Płatność przelewem w terminie 14 dni.', 'e.g. Thank you. Payment within 14 days.') },
    paymentMethod: { ph: t('Jak zapłacono', 'How it was paid') },
  },
  expenses: {
    description: { ph: t('np. Hosting – grudzień', 'e.g. Hosting – December') },
    vendor: { ph: t('Wybierz dostawcę z Kontaktów', 'Choose vendor from Contacts') },
    category: { ph: t('Wybierz kategorię', 'Choose category') },
    campaign: { ph: t('Opcjonalnie: której kampanii dotyczy', 'Optional: related campaign') },
    amountNet: { ph: t('np. 120', 'e.g. 120') },
    vatAmount: { ph: t('np. 27,60', 'e.g. 27.60') },
    recurring: { ph: t('Jednorazowy czy stały?', 'One-off or recurring?') },
  },
  documents: {
    title: { ph: t('np. NDA – Maria Silva – 16.12.2026', 'e.g. NDA – Maria Silva – 16.12.2026') },
    kind: { ph: t('Wybierz rodzaj', 'Choose kind') },
  },
}

const GLOBAL_HINTS: Record<string, Hints> = {
  'site-settings': {
    siteName: { ph: t('np. Mobilny Interes', 'e.g. Mobilny Interes') },
    tagline: { ph: t('np. Kup działającą firmę za granicą', 'e.g. Buy a running business abroad') },
    heroText: { ph: t('np. Sprawdzone firmy na sprzedaż w Portugalii, Hiszpanii i na Malcie. Z danymi finansowymi i wsparciem przy przejęciu.', 'e.g. Verified businesses for sale…') },
    contactEmail: { ph: t('np. kontakt@mobilny-interes.com', 'e.g. kontakt@mobilny-interes.com') },
    notificationEmails: {
      ph: t('np. wojciech@mobilny-interes.com (Enter, aby dodać)', 'e.g. team@… (Enter to add)'),
      desc: t('Na te adresy przychodzą powiadomienia o nowych zapytaniach i ogłoszeniach.', 'New inquiries and listings are sent to these addresses.'),
    },
    'social.url': { ph: t('np. https://facebook.com/mobilnyinteres', 'e.g. https://facebook.com/…') },
  },
  'company-details': {
    address: { ph: t('np. 12 Triq il-Kbira, Sliema SLM 1234, Malta', 'e.g. 12 Triq il-Kbira, Sliema SLM 1234, Malta') },
    taxId: { ph: t('np. MT12345678', 'e.g. MT12345678') },
    registrationNumber: { ph: t('np. C 12345', 'e.g. C 12345') },
    email: { ph: t('np. biuro@firma.com', 'e.g. office@firm.com') },
    phone: { ph: t('np. +356 2123 4567', 'e.g. +356 2123 4567') },
    website: { ph: t('np. https://firma.com', 'e.g. https://firm.com') },
    privacyEmail: { ph: t('np. rodo@mobilny-interes.com', 'e.g. privacy@mobilny-interes.com') },
    bankName: { ph: t('np. Bank of Valletta', 'e.g. Bank of Valletta') },
    iban: { ph: t('np. MT84 MALT 0110 …', 'e.g. MT84 MALT 0110 …') },
    bic: { ph: t('np. VALLMTMT', 'e.g. VALLMTMT') },
    invoiceFooter: { ph: t('np. Dziękujemy za zaufanie. Spółka zarejestrowana na Malcie, nr C 12345.', 'e.g. Thank you. Registered in Malta, no. C 12345.') },
  },
  pricing: {
    listingStandard: { ph: t('np. 290', 'e.g. 290') },
    listingPremium: { ph: t('np. 590', 'e.g. 590') },
    listingDays: { ph: t('np. 90', 'e.g. 90') },
    brokerMonthly: { ph: t('np. 990', 'e.g. 990') },
    'tiers.upTo': { ph: t('np. 500000', 'e.g. 500000') },
    'tiers.rate': { ph: t('np. 4', 'e.g. 4') },
    minimum: { ph: t('np. 5000', 'e.g. 5000') },
    protectionMonths: { ph: t('np. 24', 'e.g. 24') },
  },
}

// Pola, w których przykład w polu ma sens (data, checkbox, upload itp. pomijamy)
const PLACEHOLDER_TYPES = new Set(['text', 'textarea', 'email', 'number', 'select', 'relationship'])

function applyToFields(fields: Field[], hints: Hints, prefix = ''): Field[] {
  return fields.map((field) => {
    const f = field as Field & { name?: string; fields?: Field[]; tabs?: { name?: string; fields: Field[] }[]; admin?: Record<string, unknown> }
    let out = f as typeof f
    // Kontenery bez nazwy (row, collapsible, tabs bez nazwy) nie zmieniają ścieżki
    if ('tabs' in f && Array.isArray(f.tabs)) {
      out = { ...out, tabs: f.tabs.map((tab) => ({ ...tab, fields: applyToFields(tab.fields, hints, tab.name ? `${prefix}${tab.name}.` : prefix) })) } as typeof f
    }
    if ('fields' in f && Array.isArray(f.fields)) {
      const childPrefix = f.name ? `${prefix}${f.name}.` : prefix
      out = { ...out, fields: applyToFields(f.fields, hints, childPrefix) } as typeof f
    }
    const hint = f.name ? hints[`${prefix}${f.name}`] : undefined
    if (hint) {
      const admin = { ...(f.admin ?? {}) }
      // Pole tylko do odczytu z przykładem wyglądałoby na wypełnione: tam bez przykładu
      if (hint.ph && PLACEHOLDER_TYPES.has(f.type) && admin.placeholder == null && admin.readOnly !== true) admin.placeholder = hint.ph
      if (hint.desc && admin.description == null) admin.description = hint.desc
      out = { ...out, admin } as typeof f
    }
    return out as Field
  })
}

/** Dokłada podpowiedzi do kolekcji: przykłady w polach, opis listy i komunikat pustej listy. */
export function withCollectionHints(collection: CollectionConfig): CollectionConfig {
  const hints = COLLECTION_HINTS[collection.slug]
  const list = LIST_HINTS[collection.slug]
  if (!hints && !list) return collection
  const admin = { ...(collection.admin ?? {}) }
  if (list?.description && admin.description == null) admin.description = list.description
  if (list) {
    const components = { ...(admin.components ?? {}) }
    const before = components.beforeListTable ?? []
    components.beforeListTable = [...(Array.isArray(before) ? before : [before]), '/components/admin/EmptyListHint']
    admin.components = components
  }
  return { ...collection, admin, fields: hints ? applyToFields(collection.fields, hints) : collection.fields }
}

export function withGlobalHints(global: GlobalConfig): GlobalConfig {
  const hints = GLOBAL_HINTS[global.slug]
  if (!hints) return global
  return { ...global, fields: applyToFields(global.fields, hints) }
}

/** Do testów: wszystkie klucze podpowiedzi, żeby wykryć literówki w nazwach pól. */
export const HINT_KEYS = { collections: COLLECTION_HINTS, globals: GLOBAL_HINTS }
