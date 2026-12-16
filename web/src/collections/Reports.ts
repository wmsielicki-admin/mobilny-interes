import type { CollectionConfig } from 'payload'

import { isStaffUser, roles } from '../access/roles'
import { REPORT_REASONS } from '../lib/options'
import { inBackground } from '../lib/email'
import { notifyTeam } from '../lib/notify'


/** Zgłoszenia ogłoszeń od użytkowników. Każde zgłoszenie oznacza ogłoszenie dla moderatora. */
export const Reports: CollectionConfig = {
  slug: 'reports',
  labels: { singular: { pl: 'Zgłoszenie', en: 'Report' }, plural: { pl: 'Zgłoszenia ogłoszeń', en: 'Listing reports' } },
  admin: {
    useAsTitle: 'reason',
    defaultColumns: ['listing', 'reason', 'status', 'email', 'createdAt'],
    group: { pl: 'Giełda firm', en: 'Marketplace' },
  },
  access: {
    create: ({ req }) => isStaffUser(req.user) || req.context?.publicForm === true,
    read: roles('moderator'),
    update: roles('moderator'),
    delete: roles('admin'),
  },
  hooks: {
    beforeChange: [
      ({ data, operation, req }) => {
        if (operation === 'create' && !isStaffUser(req.user)) {
          data.status = 'new'
          if (req.user) data.reporter = req.user.id
        }
        return data
      },
    ],
    afterChange: [
      async ({ doc, operation, req }) => {
        if (operation !== 'create') return doc
        const id = typeof doc.listing === 'object' ? doc.listing?.id : doc.listing
        if (!id) return doc
        const listing = await req.payload.findByID({ collection: 'listings', id, depth: 0, overrideAccess: true, req })
        const flags = new Set(listing.flags ?? [])
        if (!flags.has('reported')) {
          flags.add('reported')
          await req.payload.update({ collection: 'listings', id, data: { flags: [...flags] }, overrideAccess: true, context: { trusted: true }, req })
        }
        if (!isStaffUser(req.user)) {
          inBackground(() => notifyTeam(req.payload, {
            subject: `Zgłoszenie ogłoszenia: ${listing.title}`,
            intro: 'Ktoś zgłosił ogłoszenie do sprawdzenia. Oferta ma już oznaczenie „zgłoszona” w panelu.',
            rows: [
              ['Ogłoszenie', `${listing.title}${listing.ref ? ` · ${listing.ref}` : ''}`],
              ['Powód', (REPORT_REASONS.find((r) => r.value === doc.reason)?.label as { pl?: string } | undefined)?.pl ?? doc.reason],
              ['Opis', doc.message],
              ['E-mail zgłaszającego', doc.email],
            ],
            adminPath: `/admin/collections/reports/${doc.id}`,
            replyTo: doc.email || undefined,
          }))
        }
        return doc
      },
    ],
  },
  fields: [
    { name: 'listing', type: 'relationship', relationTo: 'listings', label: { pl: 'Ogłoszenie', en: 'Listing' } },
    { name: 'reason', type: 'select', options: REPORT_REASONS, required: true, label: { pl: 'Powód', en: 'Reason' } },
    { name: 'message', type: 'textarea', maxLength: 2000, label: { pl: 'Opis', en: 'Details' } },
    { name: 'email', type: 'email', label: { pl: 'E-mail zgłaszającego', en: 'Reporter email' } },
    { name: 'reporter', type: 'relationship', relationTo: 'users', admin: { readOnly: true }, label: { pl: 'Konto zgłaszającego', en: 'Reporter account' } },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'new',
      admin: { position: 'sidebar', components: { Cell: '/components/admin/StatusCell' } },
      options: [
        { label: { pl: 'Nowe', en: 'New' }, value: 'new' },
        { label: { pl: 'Sprawdzone', en: 'Reviewed' }, value: 'reviewed' },
        { label: { pl: 'Odrzucone', en: 'Dismissed' }, value: 'dismissed' },
      ],
      label: { pl: 'Status', en: 'Status' },
    },
  ],
}
