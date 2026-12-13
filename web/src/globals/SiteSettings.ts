import type { GlobalConfig } from 'payload'

import { isAdmin, roles } from '../access/roles'

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: { pl: 'Ustawienia strony', en: 'Site settings' },
  admin: { group: { pl: 'Ustawienia', en: 'Settings' } },
  access: { read: () => true, update: roles('editor') },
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
    { name: 'legalName', type: 'text', label: { pl: 'Pełna nazwa', en: 'Legal name' }, admin: { description: { pl: 'np. Mobilny Interes Ltd', en: 'e.g. Mobilny Interes Ltd' } } },
    { name: 'address', type: 'textarea', label: { pl: 'Adres', en: 'Address' } },
    { type: 'row', fields: [
      { name: 'taxId', type: 'text', label: { pl: 'Numer VAT (np. MT12345678)', en: 'VAT number (e.g. MT12345678)' } },
      { name: 'registrationNumber', type: 'text', label: { pl: 'Nr rejestrowy (np. C 12345)', en: 'Registration no. (e.g. C 12345)' } },
    ] },
    { name: 'privacyEmail', type: 'email', label: { pl: 'E-mail ds. danych osobowych i zgłoszeń (RODO, DSA)', en: 'Privacy and DSA contact email' }, admin: { description: { pl: 'Puste = e-mail kontaktowy z Ustawień strony.', en: 'Empty = site contact email.' } } },
    { type: 'row', fields: [
      { name: 'bankName', type: 'text', label: { pl: 'Bank', en: 'Bank' } },
      { name: 'iban', type: 'text', label: 'IBAN' },
      { name: 'bic', type: 'text', label: 'BIC' },
    ] },
    { name: 'defaultVatRate', type: 'number', defaultValue: 18, label: { pl: 'Domyślna stawka VAT %', en: 'Default VAT %' }, admin: { description: { pl: 'Malta: 18% (stawka podstawowa). Dla faktur krajowych.', en: 'Malta standard rate: 18%. For domestic invoices.' } } },
    { name: 'invoiceFooter', type: 'textarea', label: { pl: 'Stopka faktury', en: 'Invoice footer' } },
  ],
}
