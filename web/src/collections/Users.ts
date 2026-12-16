import type { CollectionConfig } from 'payload'

import { OWNER_ROLES, ROLES, STAFF_ROLES, adminFieldOnly, hasRole, isStaffUser, isSuperAdmin, twoFactorPending } from '../access/roles'
import { twoFactorEndpoints } from '../endpoints/twoFactor'
import { inviteUser } from '../endpoints/inviteUser'
import { CURRENCIES, INDUSTRIES, randomCode } from '../lib/options'
import { inBackground, sendSafe, withCompany } from '../lib/email'
import { emailChangedEmail, passwordChangedEmail, resetPasswordEmail, twoFactorChangedEmail, verifyEmail, welcomeEmail, type MailLocale } from '../lib/notify'
import { newVerifyToken } from '../lib/verifyEmail'
import { metaFromReq, recordFailedLogin, recordLogin, type LoginSource } from '../lib/loginLog'

type AccountMail = { welcomeToken?: string; emailChange?: { oldEmail: string; token: string }; passwordChanged?: boolean }

/** Język maila: z formularza (context.locale), inaczej preferowany język konta, domyślnie polski. */
const mailLocale = (fromForm: unknown, user: unknown): MailLocale => {
  if (fromForm === 'en' || fromForm === 'pl') return fromForm
  return (user as { preferredLanguage?: string } | undefined)?.preferredLanguage === 'en' ? 'en' : 'pl'
}

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: { pl: 'Użytkownik', en: 'User' }, plural: { pl: 'Użytkownicy', en: 'Users' } },
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'name', 'roles', 'createdAt'],
    group: { pl: 'Klienci', en: 'Customers' },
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
      generateEmailHTML: async (args) => {
        const html = resetPasswordEmail(args?.token ?? '', mailLocale(args?.req?.context?.locale, args?.user)).html
        return args?.req?.payload ? (await withCompany(args.req.payload, { html })).html : html
      },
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
    // Historia logowań (kolekcja login-events). Udane logowanie: afterLogin; nieudane przez REST
    // (formularz /admin): afterError. Logowania ze strony zapisują akcje w app/(frontend).
    afterLogin: [
      async ({ req, user, context }) => {
        if ((context as { skipLoginLog?: boolean })?.skipLoginLog) return
        const source = ((context as { loginSource?: LoginSource })?.loginSource ?? 'panel') as LoginSource
        // Bez await: logowanie trwa w transakcji, która blokuje wiersz konta; zapis z kluczem do konta
        // musi poczekać na jej zatwierdzenie, więc czekanie tutaj zablokowałoby logowanie.
        void recordLogin(req.payload, { outcome: 'success', source, email: user?.email, userId: user?.id, meta: metaFromReq(req) })
      },
    ],
    afterError: [
      async ({ error, req }) => {
        const name = (error as { name?: string })?.name
        if (name !== 'AuthenticationError' && name !== 'LockedAuth') return
        if (!/\/users\/login\/?$/.test(new URL(req.url ?? 'http://x/', 'http://x').pathname)) return
        const email = String((req.data as { email?: unknown } | undefined)?.email ?? '').trim().toLowerCase()
        await recordFailedLogin(req.payload, { email, locked: name === 'LockedAuth', source: 'panel', meta: metaFromReq(req) })
      },
    ],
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
      // Maile o koncie: przygotowanie (token potwierdzenia, co się zmieniło). Wysyłka w afterChange.
      ({ data, operation, originalDoc, context, req }) => {
        const key = `accountMail:${originalDoc?.id ?? 'new'}`
        const mail: AccountMail = {}
        // Potwierdzenie adresu ustawia tylko admin albo link z maila (context.verifyingEmail)
        if (!hasRole(req.user, 'admin') && !context?.trusted && !context?.verifyingEmail) {
          delete data.emailVerified
          delete data.emailVerifyHash
          delete data.emailVerifyExpires
        }
        if (operation === 'create' && context?.publicSignup) {
          const v = newVerifyToken()
          data.emailVerified = false
          data.emailVerifyHash = v.hash
          data.emailVerifyExpires = v.expires
          mail.welcomeToken = v.token
        }
        if (operation === 'update' && originalDoc) {
          const oldEmail = String(originalDoc.email ?? '').toLowerCase()
          const newEmail = typeof data.email === 'string' ? data.email.trim().toLowerCase() : oldEmail
          if (oldEmail && newEmail !== oldEmail) {
            const v = newVerifyToken()
            data.emailVerified = false
            data.emailVerifyHash = v.hash
            data.emailVerifyExpires = v.expires
            mail.emailChange = { oldEmail, token: v.token }
          }
          if (typeof data.password === 'string' && data.password.length > 0) mail.passwordChanged = true
        }
        context[key] = mail
        return data
      },
    ],
    afterChange: [
      ({ doc, previousDoc, operation, req, context }) => {
        if (context?.skipEmail) return doc
        const mail = (context[`accountMail:${operation === 'create' ? 'new' : doc.id}`] ?? {}) as AccountMail
        const locale = mailLocale(context?.locale, doc)
        const send = (to: string, m: { subject: string; html: string; text: string }) => inBackground(() => sendSafe(req.payload, { to, ...m }))
        if (mail.welcomeToken) send(doc.email, welcomeEmail(doc.name, mail.welcomeToken, locale))
        if (mail.emailChange) {
          send(doc.email, verifyEmail(mail.emailChange.token, locale, true))
          send(mail.emailChange.oldEmail, emailChangedEmail(doc.email, locale))
        }
        if (mail.passwordChanged) send(doc.email, passwordChangedEmail(locale))
        if (operation === 'update' && previousDoc && Boolean(previousDoc.twoFactorEnabled) !== Boolean(doc.twoFactorEnabled)) {
          send(doc.email, twoFactorChangedEmail(Boolean(doc.twoFactorEnabled)))
        }
        delete context[`accountMail:${operation === 'create' ? 'new' : doc.id}`]
        return doc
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
      name: 'twoFactorRequired',
      type: 'checkbox',
      defaultValue: false,
      label: { pl: 'Weryfikacja dwuetapowa obowiązkowa', en: 'Two-step verification required' },
      access: { create: () => false, update: ({ req }) => isSuperAdmin(req.user) },
      admin: {
        position: 'sidebar',
        description: { pl: 'Konto nie wejdzie do panelu, dopóki nie włączy kodu z aplikacji.', en: 'The account cannot use the panel until it turns on app codes.' },
      },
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
    {
      name: 'emailVerified',
      type: 'checkbox',
      defaultValue: false,
      label: { pl: 'E-mail potwierdzony', en: 'Email confirmed' },
      // Zmienia go admin albo kliknięcie w link z maila (hook niżej pilnuje reszty)
      admin: {
        position: 'sidebar',
        description: {
          pl: 'Użytkownik kliknął link z maila powitalnego (albo ustawił hasło z linku w mailu).',
          en: 'The user clicked the link in the welcome email (or set a password from an emailed link).',
        },
      },
    },
    // Skrót tokenu potwierdzającego e-mail i jego ważność: niewidoczne w API i w panelu
    { name: 'emailVerifyHash', type: 'text', hidden: true, index: true },
    { name: 'emailVerifyExpires', type: 'date', hidden: true },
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
      // Polski to główny język strony; rejestracja zapisuje język, w którym ktoś założył konto
      defaultValue: 'pl',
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
