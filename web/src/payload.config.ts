import { postgresAdapter } from '@payloadcms/db-postgres'
import { s3Storage } from '@payloadcms/storage-s3'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { en } from '@payloadcms/translations/languages/en'
import { pl } from '@payloadcms/translations/languages/pl'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { polishDatesPlugin } from './lib/polishDates'

import { Users } from './collections/Users'
import { updatesDeploy, updatesDeployAll, updatesList, updatesVersion } from './endpoints/updates'
import { Media } from './collections/Media'
import { Documents } from './collections/Documents'
import { Listings } from './collections/Listings'
import { AreaAnalyses } from './collections/AreaAnalyses'
import { Inquiries } from './collections/Inquiries'
import { Reports } from './collections/Reports'
import { Conversations } from './collections/Conversations'
import { Messages } from './collections/Messages'
import { BuyerLeads } from './collections/BuyerLeads'
import { LoginEvents } from './collections/LoginEvents'
import { Posts } from './collections/Posts'
import { Contacts } from './collections/crm/Contacts'
import { Invoices } from './collections/finance/Invoices'
import { Expenses } from './collections/finance/Expenses'
import { Channels } from './collections/marketing/Channels'
import { Campaigns } from './collections/marketing/Campaigns'
import { ContentPlan } from './collections/marketing/ContentPlan'
import { PulsFirms, PulsMonths } from './collections/puls/PulsFirms'
import { PulsAccounts } from './collections/puls/PulsAccounts'
import { ensurePulsAdmin } from './lib/puls/password'
import { SiteSettings, CompanyDetails } from './globals/SiteSettings'
import { Pricing } from './globals/Pricing'
import { PulsTexts } from './collections/puls/PulsTexts'
import { migrations } from './migrations'
import { withCollectionHints, withGlobalHints } from './lib/adminHints'
import { backfillCompleteness, enrichDemoListings, seedDemo, seedDemoCompany } from './scripts/demoData'
import { SUPABASE_ROOT_CA_2021 } from './lib/supabaseCa'
import { ensureOwner, resetTwoFactorFromEnv } from './lib/owner'
import { emailAdapter } from './lib/email'
import { purgeOldLoginEvents } from './lib/loginLog'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

/**
 * Połączenie z Postgresem. Dla baz zewnętrznych (Supabase) szyfrujemy połączenie i weryfikujemy
 * certyfikat serwera kluczem CA z repo (certs/), zamiast wyłączać weryfikację.
 * Parametr sslmode z adresu usuwamy, bo nadpisywałby ustawienia ssl poniżej.
 */
/**
 * Adres bazy. Hasło może przyjść osobno (DATABASE_PASSWORD), żeby adres bez hasła dało się
 * trzymać jawnie, a sam sekret wkleić w jedno pole w panelu hostingu.
 */
function databaseUrl() {
  const raw = process.env.DATABASE_URL || ''
  const password = process.env.DATABASE_PASSWORD?.trim()
  if (!raw || !password) return raw
  try {
    const url = new URL(raw)
    url.password = encodeURIComponent(password)
    return url.toString()
  } catch {
    return raw
  }
}

function dbPool() {
  const raw = databaseUrl()
  const caFile = process.env.DATABASE_SSL_CA
  if (!caFile) return { connectionString: raw }
  let connectionString = raw
  try {
    const url = new URL(raw)
    url.searchParams.delete('sslmode')
    connectionString = url.toString()
  } catch {
    // niepoprawny adres zgłosi sam sterownik
  }
  // „supabase” (lub nazwa pliku z repo) = certyfikat wbudowany w kod; inaczej ścieżka do pliku PEM.
  const ca =
    caFile === 'supabase' || caFile.endsWith('supabase-prod-ca-2021.crt')
      ? SUPABASE_ROOT_CA_2021
      : fs.readFileSync(path.isAbsolute(caFile) ? caFile : path.resolve(process.cwd(), caFile), 'utf8')
  return { connectionString, ssl: { ca, rejectUnauthorized: true } }
}

/**
 * Sekret do podpisywania sesji. Jeśli PAYLOAD_SECRET nie jest ustawiony, wyprowadzamy go
 * z adresu bazy (zawiera losowe hasło), żeby nie trzeba było przechowywać kolejnego klucza.
 * Zmiana hasła bazy wyloguje wtedy wszystkich użytkowników, co jest akceptowalne.
 */
function payloadSecret() {
  if (process.env.PAYLOAD_SECRET) return process.env.PAYLOAD_SECRET
  const db = databaseUrl()
  if (!db) return ''
  return crypto.createHash('sha256').update(`mobilny-interes:payload:${db}`).digest('hex')
}

/**
 * Adresy, pod którymi działa ten sam serwer (domena główna, www, beta).
 * Panel admina pracuje na adresach względnych, więc działa pod każdym z nich,
 * a logowanie ciasteczkiem przyjmujemy tylko z tych adresów (ochrona CSRF).
 */
function siteOrigins() {
  const list = [
    process.env.NEXT_PUBLIC_SERVER_URL,
    ...(process.env.EXTRA_ORIGINS || '').split(','),
  ]
  const origins = new Set<string>()
  for (const raw of list) {
    try {
      if (raw?.trim()) origins.add(new URL(raw.trim()).origin)
    } catch {
      // pomijamy błędny wpis
    }
  }
  for (const o of [...origins]) {
    const u = new URL(o)
    if (u.hostname === 'mobilny-interes.com' || u.hostname.endsWith('.mobilny-interes.com')) {
      for (const h of ['mobilny-interes.com', 'www.mobilny-interes.com', 'beta.mobilny-interes.com']) origins.add(`https://${h}`)
    }
  }
  return [...origins]
}

export default buildConfig({
  serverURL: '',
  csrf: siteOrigins(),
  admin: {
    user: Users.slug,
    // Jasny motyw w barwach marki niezależnie od ustawień systemu
    theme: 'light',
    meta: {
      titleSuffix: ' · Mobilny Interes',
      icons: [
        { rel: 'icon', type: 'image/svg+xml', url: '/mi/brand/favicon.svg' },
        { rel: 'apple-touch-icon', url: '/mi/brand/apple-touch-icon.png' },
      ],
    },
    // Pulpit rysuje własne sekcje z liczbą wpisów (DashboardStats); domyślne kafelki z „+” wyłączone
    dashboard: { widgets: [], defaultLayout: [] },
    avatar: 'default',
    dateFormat: 'd MMM yyyy, HH:mm',
    importMap: {
      baseDir: path.resolve(dirname),
    },
    components: {
      graphics: { Logo: '/components/admin/Logo', Icon: '/components/admin/Icon' },
      beforeDashboard: ['/components/admin/DashboardStats'],
      // Przypięta stopka menu: wersja, czas wdrożenia, przycisk aktualizacji
      beforeNavLinks: ['/components/admin/NavBrand'],
      afterNav: ['/components/admin/NavVersion'],
      actions: ['/components/admin/HeaderDashboard'],
      views: {
        // Ekran „brak dostępu” pyta o kod, gdy konto ma włączoną weryfikację dwuetapową
        unauthorized: { Component: '/components/admin/TwoFactorGate', path: '/unauthorized' },
        twoFactor: { Component: '/components/admin/TwoFactorView', path: '/dwuetapowa', exact: true },
        // Sprawy administracyjne (aktualizacje, role, skróty) poza pulpitem
        administracja: { Component: '/components/admin/AdminPage', path: '/administracja', exact: true },
        // Statystyki aktywności i ostatnie logowania (tylko administratorzy)
        statystyki: { Component: '/components/admin/stats/StatsView', path: '/statystyki', exact: true },
      },
    },
  },
  i18n: {
    supportedLanguages: { pl, en },
    fallbackLanguage: 'pl',
    // Polski tekst Payloada gubi nazwę pola w podpowiedzi wyszukiwarki („Szukaj według, Kraj…”)
    translations: { pl: { general: { searchBy: 'Szukaj: {{label}}' } } },
  },
  localization: {
    locales: [
      { label: 'Polski', code: 'pl' },
      { label: 'English', code: 'en' },
      { label: 'Deutsch', code: 'de' },
      { label: 'Español', code: 'es' },
    ],
    defaultLocale: 'pl',
    fallback: true,
  },
  collections: [
    // Marketplace
    Listings,
    AreaAnalyses,
    Inquiries,
    Conversations,
    Messages,
    Reports,
    // Społeczność
    Users,
    LoginEvents,
    // Treści
    Posts,
    Media,
    // CRM
    Contacts,
    BuyerLeads,
    // Finanse
    Invoices,
    Expenses,
    Documents,
    // Marketing
    Channels,
    Campaigns,
    ContentPlan,
    // Puls Firmy: osobny pulpit rentowności (/puls), ukryty w panelu
    PulsAccounts,
    PulsFirms,
    PulsMonths,
  ].map(withCollectionHints),
  // Przykłady w polach i opisy (src/lib/adminHints.ts)
  globals: [...[SiteSettings, CompanyDetails, Pricing].map(withGlobalHints), PulsTexts],
  // Aktualizacje strony z pulpitu (tylko superadministrator), patrz src/lib/updates.ts
  endpoints: [updatesList, updatesVersion, updatesDeploy, updatesDeployAll],
  // Konto właściciela (OWNER_EMAIL) oraz, w środowisku podglądowym, dane demonstracyjne na pustej bazie.
  onInit: async (payload) => {
    await ensureOwner(payload)
    // Historia logowań: usuń wpisy starsze niż okres przechowywania (RODO)
    await purgeOldLoginEvents(payload).catch((err) => payload.logger.error({ err }, 'Login log purge failed'))
    await resetTwoFactorFromEnv(payload)
    // Puls Firmy (osobny projekt): pierwszy superadministrator Pulsu z PULS_ADMIN_EMAIL
    await ensurePulsAdmin(payload).catch((err) => payload.logger.error({ err }, 'Puls admin setup failed'))
    if (process.env.SEED_DEMO === 'true') {
      const { totalDocs } = await payload.count({ collection: 'listings', overrideAccess: true })
      if (totalDocs === 0) await seedDemo(payload)
      else await enrichDemoListings(payload).catch((err) => payload.logger.error({ err }, 'Demo details update failed'))
      await seedDemoCompany(payload).catch((err) => payload.logger.error({ err }, 'Demo company details failed'))
    }
    await backfillCompleteness(payload).catch((err) => payload.logger.error({ err }, 'Completeness backfill failed'))
  },
  // Wysyłka e-maili (Resend lub dowolny SMTP), gdy ustawione są zmienne z src/lib/email.ts
  email: emailAdapter(),
  editor: lexicalEditor(),
  secret: payloadSecret(),
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      ...dbPool(),
      // Hosting współdzielony ma limit procesów; mała pula połączeń wystarcza
      max: Number(process.env.DATABASE_POOL_MAX || 5),
      // Baza jest daleko od serwera: nowe połączenie (TCP + TLS + logowanie) kosztuje ponad sekundę.
      // Domyślnie pula zamyka bezczynne połączenia po 10 s, przez co prawie każde wejście na stronę
      // płaciło ten koszt. Trzymamy je otwarte 5 minut i podtrzymujemy keep-alive.
      idleTimeoutMillis: 5 * 60 * 1000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
    },
    // W produkcji schemat zmienia się tylko przez migracje (src/migrations), uruchamiane przy starcie.
    prodMigrations: migrations,
  }),
  sharp,
  plugins: [
    // Daty w polach panelu w polskim zapisie (dd.MM.yyyy)
    polishDatesPlugin,
    // Pliki w zewnętrznym magazynie S3 (Supabase Storage / Cloudflare R2 / AWS), gdy skonfigurowany.
    // Bez tych zmiennych pliki trafiają na dysk lokalny (tylko development).
    s3Storage({
      enabled: Boolean(process.env.S3_BUCKET),
      collections: { media: true, documents: true },
      bucket: process.env.S3_BUCKET || '',
      config: {
        endpoint: process.env.S3_ENDPOINT,
        region: process.env.S3_REGION || 'auto',
        forcePathStyle: true,
        credentials: {
          accessKeyId: (process.env.S3_ACCESS_KEY_ID || '').trim(),
          secretAccessKey: (process.env.S3_SECRET_ACCESS_KEY || '').trim(),
        },
      },
    }),
  ],
})
