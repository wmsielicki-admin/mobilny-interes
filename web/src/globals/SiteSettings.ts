import type { GlobalConfig } from 'payload'

import { isAdmin, roles } from '../access/roles'
import { revalidateGlobal } from '../hooks/revalidate'

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: { pl: 'Ustawienia strony', en: 'Site settings' },
  admin: { group: { pl: 'Ustawienia', en: 'Settings' } },
  access: { read: () => true, update: roles('editor') },
  hooks: { afterChange: [revalidateGlobal('site-settings')] },
  fields: [
    { name: 'siteName', type: 'text', defaultValue: 'Mobilny Interes', label: { pl: 'Nazwa serwisu', en: 'Site name' } },
    { name: 'tagline', type: 'text', localized: true, defaultValue: 'Take over a running business in your new country', label: { pl: 'Hasło', en: 'Tagline' } },
    { name: 'heroText', type: 'textarea', localized: true, label: { pl: 'Tekst na stronie głównej', en: 'Homepage intro' } },
    { name: 'contactEmail', type: 'email', label: { pl: 'E-mail kontaktowy', en: 'Contact email' } },
    { name: 'notificationEmails', type: 'text', hasMany: true, label: { pl: 'Powiadomienia o leadach (e-maile)', en: 'Lead notification emails' } },
    {
      name: 'social',
      type: 'array',
      label: { pl: 'Linki social media', en: 'Social links' },
      fields: [
        { type: 'row', fields: [
          { name: 'platform', type: 'text', required: true },
          { name: 'url', type: 'text', required: true },
        ] },
      ],
    },
  ],
}

export const CompanyDetails: GlobalConfig = {
  slug: 'company-details',
  label: { pl: 'Dane firmy (do faktur)', en: 'Company details' },
  admin: {
    group: { pl: 'Ustawienia', en: 'Settings' },
    description: {
      pl: 'Nazwa, adres, numer rejestrowy i numer VAT pojawiają się publicznie w stopce, regulaminie i polityce prywatności (wymóg prawa o handlu elektronicznym i o spółkach). Bez nich nie wystawisz faktury.',
      en: 'Name, address, registration and VAT numbers are shown publicly in the footer and legal pages. Required before issuing invoices.',
    },
  },
  access: { read: roles('finance'), update: isAdmin },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          label: { pl: 'Dane firmy', en: 'Company' },
          fields: [
            { name: 'legalName', type: 'text', label: { pl: 'Pełna nazwa', en: 'Legal name' }, admin: { description: { pl: 'np. Mobilny Interes Ltd', en: 'e.g. Mobilny Interes Ltd' } } },
            { name: 'address', type: 'textarea', label: { pl: 'Adres', en: 'Address' } },
            { type: 'row', fields: [
              { name: 'taxId', type: 'text', label: { pl: 'Numer VAT (np. MT12345678)', en: 'VAT number (e.g. MT12345678)' } },
              { name: 'registrationNumber', type: 'text', label: { pl: 'Nr rejestrowy (np. C 12345)', en: 'Registration no. (e.g. C 12345)' } },
            ] },
            { type: 'row', fields: [
              { name: 'email', type: 'email', label: { pl: 'E-mail na fakturze', en: 'Invoice email' } },
              { name: 'phone', type: 'text', label: { pl: 'Telefon', en: 'Phone' } },
              { name: 'website', type: 'text', label: { pl: 'Strona WWW', en: 'Website' } },
            ] },
            { name: 'privacyEmail', type: 'email', label: { pl: 'E-mail ds. danych osobowych i zgłoszeń (RODO, DSA)', en: 'Privacy and DSA contact email' }, admin: { description: { pl: 'Puste = e-mail kontaktowy z Ustawień strony.', en: 'Empty = site contact email.' } } },
            { type: 'row', fields: [
              { name: 'bankName', type: 'text', label: { pl: 'Bank', en: 'Bank' } },
              { name: 'iban', type: 'text', label: 'IBAN' },
              { name: 'bic', type: 'text', label: 'BIC' },
            ] },
            { name: 'defaultVatRate', type: 'number', defaultValue: 18, label: { pl: 'Domyślna stawka VAT %', en: 'Default VAT %' }, admin: { description: { pl: 'Malta: 18% (stawka podstawowa). Dla faktur krajowych.', en: 'Malta standard rate: 18%. For domestic invoices.' } } },
          ],
        },
        {
          label: { pl: 'Logo i stopka', en: 'Logo & footer' },
          description: {
            pl: 'Wygląd każdej faktury. Podgląd poniżej zmienia się na bieżąco; na fakturach zmiany pojawią się po zapisaniu.',
            en: 'How every invoice looks. The preview below updates live; invoices change after saving.',
          },
          fields: [
            {
              name: 'logo',
              type: 'upload',
              relationTo: 'media',
              label: { pl: 'Logo na fakturze', en: 'Invoice logo' },
              admin: {
                description: {
                  pl: 'Najlepiej PNG lub SVG z przezroczystym tłem, poziome. Puste = logo Mobilny Interes.',
                  en: 'Ideally a horizontal PNG or SVG with transparent background. Empty = Mobilny Interes logo.',
                },
              },
            },
            {
              name: 'invoiceFooter',
              type: 'textarea',
              label: { pl: 'Stopka faktury', en: 'Invoice footer' },
              admin: {
                rows: 4,
                description: {
                  pl: 'Dowolny tekst na dole każdej faktury, np. podziękowanie, dane rejestrowe, informacja o odwrotnym obciążeniu. Każda linia osobno.',
                  en: 'Free text at the bottom of every invoice. One line per row.',
                },
              },
            },
            { type: 'row', fields: [
              { name: 'footerShowContact', type: 'checkbox', defaultValue: true, label: { pl: 'Kontakt w stopce (e-mail, telefon, WWW)', en: 'Contact in footer' } },
              { name: 'footerShowBank', type: 'checkbox', defaultValue: true, label: { pl: 'Dane konta bankowego w stopce', en: 'Bank details in footer' } },
            ] },
            { name: 'invoicePreview', type: 'ui', admin: { components: { Field: '/components/admin/CompanyInvoicePreview' } } },
          ],
        },
      ],
    },
  ],
}
