import { postgresAdapter } from '@payloadcms/db-postgres'
import { s3Storage } from '@payloadcms/storage-s3'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { en } from '@payloadcms/translations/languages/en'
import { pl } from '@payloadcms/translations/languages/pl'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Users } from './collections/Users'
import { Media } from './collections/Media'
import { Documents } from './collections/Documents'
import { Listings } from './collections/Listings'
import { Inquiries } from './collections/Inquiries'
import { Posts } from './collections/Posts'
import { Contacts } from './collections/crm/Contacts'
import { Invoices } from './collections/finance/Invoices'
import { Expenses } from './collections/finance/Expenses'
import { Channels } from './collections/marketing/Channels'
import { Campaigns } from './collections/marketing/Campaigns'
import { ContentPlan } from './collections/marketing/ContentPlan'
import { SiteSettings, CompanyDetails } from './globals/SiteSettings'
import { migrations } from './migrations'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  serverURL: process.env.NEXT_PUBLIC_SERVER_URL || '',
  admin: {
    user: Users.slug,
    meta: { titleSuffix: ' | Mobilny Interes admin' },
    avatar: 'default',
    importMap: {
      baseDir: path.resolve(dirname),
    },
    components: {
      beforeDashboard: ['/components/admin/DashboardStats'],
    },
  },
  i18n: {
    supportedLanguages: { pl, en },
    fallbackLanguage: 'pl',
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
    Inquiries,
    // Społeczność
    Users,
    // Treści
    Posts,
    Media,
    // CRM
    Contacts,
    // Finanse
    Invoices,
    Expenses,
    Documents,
    // Marketing
    Channels,
    Campaigns,
    ContentPlan,
  ],
  globals: [SiteSettings, CompanyDetails],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URL || '',
      // Hosting współdzielony ma limit procesów; mała pula połączeń wystarcza
      max: Number(process.env.DATABASE_POOL_MAX || 5),
    },
    // W produkcji schemat zmienia się tylko przez migracje (src/migrations), uruchamiane przy starcie.
    prodMigrations: migrations,
  }),
  sharp,
  plugins: [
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
          accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
          secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
        },
      },
    }),
  ],
})
