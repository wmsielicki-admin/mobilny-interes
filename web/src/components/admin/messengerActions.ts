'use server'

import config from '@payload-config'
import { headers as getHeaders } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'

import { hasRole, twoFactorPending } from '../../access/roles'
import { postTeamMessage } from '../../lib/messenger'

const BASE = '/admin/collections/conversations'

/** Wracamy do tego samego widoku (filtr, wyszukiwanie, rozmowa); tylko adresy komunikatora. */
const backTo = (form: FormData, extra?: Record<string, string>) => {
  const raw = String(form.get('back') ?? '')
  const url = new URL(raw.startsWith(BASE) ? raw : BASE, 'http://x')
  for (const [k, v] of Object.entries(extra ?? {})) url.searchParams.set(k, v)
  return `${url.pathname}${url.search}`
}

async function staff(form: FormData) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await getHeaders() })
  if (!user || twoFactorPending(user) || !hasRole(user, 'moderator', 'finance')) redirect('/admin')
  const id = Number(form.get('conversation'))
  if (!Number.isInteger(id) || id <= 0) redirect(BASE)
  return { payload, user, id }
}

/** Komunikat zespołu do obu stron rozmowy. */
export async function teamMessageAction(form: FormData) {
  const { payload, user, id } = await staff(form)
  const res = await postTeamMessage(payload, user, id, String(form.get('body') ?? ''))
  redirect(backTo(form, { c: String(id), ...(res.ok ? {} : { err: res.error }) }))
}

/** Status rozmowy: otwarta / do sprawdzenia / zamknięta. */
export async function statusAction(form: FormData) {
  const { payload, user, id } = await staff(form)
  const status = String(form.get('status'))
  if (['open', 'review', 'closed'].includes(status)) {
    await payload.update({
      collection: 'conversations',
      id,
      data: { status: status as 'open' | 'review' | 'closed' },
      user,
      overrideAccess: false,
    })
  }
  redirect(backTo(form, { c: String(id) }))
}

/** Odblokowanie lub ponowna blokada wymiany kontaktów (tylko moderator, z podstawą). */
export async function contactAction(form: FormData) {
  const { payload, user, id } = await staff(form)
  if (!hasRole(user, 'moderator')) redirect(backTo(form, { c: String(id) }))
  const unlock = form.get('unlock') === '1'
  const note = String(form.get('note') ?? '').trim()
  if (unlock && !note) redirect(backTo(form, { c: String(id), err: 'note' }))
  await payload.update({
    collection: 'conversations',
    id,
    data: unlock ? { contactUnlocked: true, unlockNote: note } : { contactUnlocked: false },
    user,
    overrideAccess: false,
  })
  redirect(backTo(form, { c: String(id) }))
}
