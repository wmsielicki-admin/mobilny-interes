import type { CollectionConfig } from 'payload'

import { OWNER_ROLES, ROLES, STAFF_ROLES, adminFieldOnly, hasRole, isStaffUser, isSuperAdmin, twoFactorPending } from '../access/roles'
import { twoFactorEndpoints } from '../endpoints/twoFactor'
import { inviteUser } from '../endpoints/inviteUser'
import { CURRENCIES, INDUSTRIES, randomCode } from '../lib/options'
import { resetPasswordEmail } from '../lib/notify'

/** Język maila: z formularza (context.locale), inaczej preferowany język konta, domyślnie polski. */
const mailLocale = (fromForm: unknown, user: unknown): 'pl' | 'en' => {
  if (fromForm === 'en' || fromForm === 'pl') return fromForm
  return (user as { preferredLanguage?: string } | undefined)?.preferredLanguage === 'en' ? 'en' : 'pl'
}

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: { pl: 'Użytkownik', en: 'User' }, plural: { pl: 'Użytkownicy', en: 'Users' } },
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'name', 'roles', 'createdAt'],
    group: { pl: 'Społeczność', en: 'Community' },
    components: { beforeListTable: ['@/components/admin/InviteMember'] },
  },
  endpoints: [inviteUser, ...twoFactorEndpoints],
  auth: {
    tokenExpiration: 60 * 60 * 24 * 14,
    // Link do ustawienia hasła (zaproszenie właściciela, „nie pamiętam hasła”) ważny 24 h
    forgotPassword: {
      expiration: 1000 * 60 * 60 * 24,
      // Mail z linkiem do formularza nowego hasła na stronie (działa dla klientów i zespołu)
      generateEmailSubject: (args) => resetPasswordEmail('', mailLocale(args?.req?.context?.locale, args?.user)).subject,
      generateEmailHTML: (args) => resetPasswordEmail(args?.token ?? '', mailLocale(args?.req?.context?.locale, args?.user)).html,
    },
    // Ochrona przed zgadywaniem haseł
    maxLoginAttempts: 5,
    lockTime: 1000 * 60 * 15,
  },
  access: {
    // Panel /admin tylko dla zespołu
    admin: ({ req }) => isStaffUser(req.user),
    // Konta zakłada formularz rejestracji (z ochroną antyspamową) albo administrator, nie API
    create: ({ req }) => hasRole(req.user, 'admin') || req.context?.publicSignup === true,
    read: ({ req }) => {
      // Listę kont widzą administratorzy i moderatorzy; reszta tylko własne konto
      if (hasRole(req.user, 'moderator')) return true
      if (req.user) return { id: { equals: req.user.id } }
      return false
    },
    update: ({ req }) => {
      if (hasRole(req.user, 'admin')) return true
      // Bez kodu z aplikacji nie da się zmienić nawet własnego konta (np. hasła lub e-maila)
      if (twoFactorPending(req.user)) return false
      if (req.user) return { id: { equals: req.user.id } }
      return false
    },
    delete: ({ req }) => hasRole(req.user, 'admin'),
  },
  hooks: {
    beforeChange: [
      // Weryfikacja dwuetapowa: wyłączenie (superadmin, gdy ktoś straci telefon) czyści sekret i kody
      ({ data, originalDoc, operation }) => {
        if (operation !== 'update') return data
        if (originalDoc?.twoFactorEnabled && data.twoFactorEnabled === false) {
          data.twoFactorSecret = null
          data.twoFactorBackupCodes = null
          data.twoFactorSessions = null
          data.twoFactorLastStep = null
        }
        if (data.twoFactorEnabled && !(data.twoFactorSecret ?? originalDoc?.twoFactorSecret)) data.twoFactorEnabled = false
        return data
      },
      async ({ data, operation, req, context }) => {
        // Pierwsze konto w systemie (ekran „utwórz pierwszego użytkownika” w /admin) zostaje administratorem
        if (operation === 'create' && !context?.publicSignup) {
          const { totalDocs } = await req.payload.count({ collection: 'users', req, overrideAccess: true })
          if (totalDocs === 0) {
            data.roles = OWNER_ROLES
            if (!data.referralCode) data.referralCode = randomCode()
            return data
          }
        }
        // Tylko admin może nadawać role zespołu. Publiczna rejestracja => buyer/seller/broker.
        if ((!hasRole(req.user, 'admin') && !context?.trusted) || context?.publicSignup) {
          const requested = (data.roles ?? []) as string[]
          const safe = requested.filter((r) => !STAFF_ROLES.includes(r as never))
          if (operation === 'create') data.roles = safe.length ? safe : ['buyer']
          else delete data.roles
        }
        // Rolę superadmin może nadać tylko superadmin (lub proces systemowy)
        if (Array.isArray(data.roles) && data.roles.includes('superadmin') && !isSuperAdmin(req.user) && !context?.trusted) {
          if (operation === 'create') data.roles = data.roles.filter((r: string) => r !== 'superadmin')
          else delete data.roles
        }
        if (operation === 'create' && !data.referralCode) data.referralCode = randomCode()
        return data
      },
    ],
  },
  fields: [
    {
      name: 'impersonate',
      type: 'ui',
      admin: { position: 'sidebar', components: { Field: '@/components/admin/ImpersonateButton' } },
    },
    {
      name: 'twoFactorEnabled',
      type: 'checkbox',
      defaultValue: false,
      label: { pl: 'Weryfikacja dwuetapowa (kod z aplikacji)', en: 'Two-step verification (app code)' },
      access: { create: () => false, update: ({ req }) => isSuperAdmin(req.user) },
      admin: {
        position: 'sidebar',
        description: {
          pl: 'Włącza ją sam użytkownik w panelu: menu > Weryfikacja dwuetapowa. Superadministrator może ją tu wyłączyć, gdy ktoś straci telefon i kody zapasowe.',
          en: 'Users turn it on themselves in the admin menu. A super admin can turn it off here if someone loses their phone and backup codes.',
        },
      },
    },
    // Dane drugiego kroku: niewidoczne w API i w panelu, zmieniane tylko przez /api/users/2fa/*
    { name: 'twoFactorSecret', type: 'text', hidden: true },
    { name: 'twoFactorPendingSecret', type: 'text', hidden: true },
    { name: 'twoFactorBackupCodes', type: 'json', hidden: true },
    { name: 'twoFactorLastStep', type: 'number', hidden: true },
    {
      // Sesje potwierdzone kodem. Nie ukryte, bo muszą być w req.user, ale nieczytelne przez API.
      name: 'twoFactorSessions',
      type: 'json',
      access: { read: () => false, create: () => false, update: () => false },
      admin: { hidden: true },
    },
    { name: 'name', type: 'text', label: { pl: 'Imię i nazwisko', en: 'Full name' } },
    {
      name: 'roles',
      type: 'select',
      hasMany: true,
      defaultValue: ['buyer'],
      options: [...ROLES] as never,
      saveToJWT: true,
      access: { update: adminFieldOnly },
      label: { pl: 'Role', en: 'Roles' },
    },
    { name: 'phone', type: 'text', label: { pl: 'Telefon', en: 'Phone' } },
    {
      name: 'savedListings',
      type: 'relationship',
      relationTo: 'listings',
      hasMany: true,
      label: { pl: 'Zapisane oferty', en: 'Saved listings' },
      admin: { description: { pl: 'Oferty, które użytkownik zapisał na stronie.', en: 'Listings the user saved on the website.' } },
    },
    { name: 'country', type: 'text', label: { pl: 'Kraj zamieszkania', en: 'Country of residence' } },
    {
      name: 'preferredLanguage',
      type: 'select',
      defaultValue: 'en',
      options: ['en', 'pl', 'de', 'es'],
      label: { pl: 'Preferowany język', en: 'Preferred language' },
    },
    {
      type: 'tabs',
      tabs: [
        {
          label: { pl: 'Profil kupującego', en: 'Buyer profile' },
          name: 'buyerProfile',
          fields: [
            {
              type: 'row',
              fields: [
                { name: 'budgetMin', type: 'number', label: { pl: 'Budżet od', en: 'Budget from' } },
                { name: 'budgetMax', type: 'number', label: { pl: 'Budżet do', en: 'Budget to' } },
                { name: 'currency', type: 'select', options: CURRENCIES, defaultValue: 'EUR', label: { pl: 'Waluta', en: 'Currency' } },
              ],
            },
            { name: 'targetCountries', type: 'text', label: { pl: 'Docelowe kraje', en: 'Target countries' } },
            { name: 'industries', type: 'select', hasMany: true, options: INDUSTRIES, label: { pl: 'Branże', en: 'Industries' } },
            { name: 'needsVisa', type: 'checkbox', label: { pl: 'Potrzebuje wizy / pozwolenia', en: 'Needs visa / residence permit' } },
            { name: 'about', type: 'textarea', label: { pl: 'O mnie', en: 'About me' } },
          ],
        },
        {
          label: { pl: 'Zgody', en: 'Consents' },
          description: {
            pl: 'Dowód akceptacji regulaminu i zgody marketingowej (RODO art. 7 ust. 1). Zmienia je tylko użytkownik albo administrator.',
            en: 'Proof of terms acceptance and marketing consent (GDPR Art. 7(1)).',
          },
          fields: [
            {
              name: 'consents',
              type: 'group',
              label: false,
              access: { update: adminFieldOnly },
              fields: [
                { type: 'row', fields: [
                  { name: 'termsVersion', type: 'text', admin: { readOnly: true }, label: { pl: 'Wersja regulaminu', en: 'Terms version' } },
                  { name: 'termsAcceptedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } }, label: { pl: 'Regulamin zaakceptowany', en: 'Terms accepted at' } },
                ] },
                { type: 'row', fields: [
                  { name: 'marketing', type: 'checkbox', label: { pl: 'Zgoda na e-maile marketingowe', en: 'Marketing e-mails' } },
                  { name: 'marketingAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } }, label: { pl: 'Data zmiany zgody', en: 'Consent changed at' } },
                ] },
              ],
            },
          ],
        },
        {
          label: { pl: 'Polecenia i źródło', en: 'Referral & source' },
          description: { pl: 'Pod afiliację i atrybucję kampanii.', en: 'For affiliate tracking and campaign attribution.' },
          fields: [
            { name: 'referralCode', type: 'text', unique: true, index: true, label: { pl: 'Kod polecający', en: 'Referral code' }, access: { update: adminFieldOnly } },
            { name: 'referredBy', type: 'relationship', relationTo: 'users', label: { pl: 'Polecony przez', en: 'Referred by' }, access: { update: adminFieldOnly } },
            {
              name: 'signupSource',
              type: 'group',
              label: { pl: 'Źródło rejestracji', en: 'Signup source' },
              access: { update: adminFieldOnly },
              fields: [
                { type: 'row', fields: [
                  { name: 'utmSource', type: 'text' },
                  { name: 'utmMedium', type: 'text' },
                  { name: 'utmCampaign', type: 'text' },
                ] },
                { name: 'landingPage', type: 'text' },
              ],
            },
          ],
        },
      ],
    },
  ],
}
