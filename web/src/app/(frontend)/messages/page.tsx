import { MessagesSquare } from 'lucide-react'
import { redirect } from 'next/navigation'

import { href } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { getCurrentUser } from '@/lib/payload'
import ConversationList from './ConversationList'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t.messenger.title, robots: { index: false } }
}

/** Komunikator: lista rozmów; na komputerze obok miejsce na otwartą rozmowę. */
export default async function MessagesPage() {
  const { locale, t } = await getT()
  const user = await getCurrentUser()
  if (!user) redirect(href(locale, `/login?next=${href(locale, '/messages')}`))

  return (
    <div className="shell section mx-page">
      <div className="mx">
        <ConversationList user={user} locale={locale} />
        <section className="mx-chat mx-placeholder" aria-hidden>
          <MessagesSquare size={36} />
          <p>{t.messenger.pick}</p>
        </section>
      </div>
    </div>
  )
}
