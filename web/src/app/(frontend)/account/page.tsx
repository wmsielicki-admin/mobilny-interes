import { LayoutDashboard } from 'lucide-react'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { ROLES, STAFF_ROLES, isStaffUser } from '@/access/roles'
import { href, intlLocale } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { getCurrentUser, getPayloadClient } from '@/lib/payload'
import { getRates } from '@/lib/fx'
import { legalDict } from '@/lib/i18nLegal'
import { REJECTION_REASONS } from '@/collections/Listings'
import { logoutAction } from '../actions'
import { toggleMarketingAction } from '../legalActions'
import { DeleteAccount } from '../components/DeleteAccount'
import { ListingCard } from '../components/ListingCard'
import { VerifyEmailNotice } from '../components/Forms'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t.account.title }
}

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ submitted?: string }> }) {
  const { locale, t } = await getT()
  const A = t.account
  const P = legalDict(locale).account
  const user = await getCurrentUser()
  if (!user) redirect(href(locale, `/login?next=${href(locale, '/account')}`))
  const { submitted } = await searchParams
  const payload = await getPayloadClient()
  const savedIds = (user.savedListings ?? []).map((l) => (typeof l === 'object' ? l.id : l))
  const [mine, inquiries, saved, { rates }] = await Promise.all([
    payload.find({ collection: 'listings', where: { owner: { equals: user.id } }, user, overrideAccess: false, depth: 0, limit: 50, locale }),
    payload.find({ collection: 'inquiries', where: { status: { not_equals: 'spam' } }, user, overrideAccess: false, depth: 1, limit: 50, sort: '-createdAt', locale }),
    savedIds.length
      ? payload.find({ collection: 'listings', where: { id: { in: savedIds } }, user, overrideAccess: false, depth: 1, limit: 100, locale })
      : Promise.resolve({ docs: [] }),
    getRates(),
  ])
  const site = process.env.NEXT_PUBLIC_SERVER_URL || 'https://mobilny-interes.com'

  return (
    <div className="shell section">
      <h1>{A.hello(user.name)}</h1>
      {submitted && <p className="alert ok" role="status">{A.submitted}</p>}
      {!isStaffUser(user) && user.emailVerified === false && <VerifyEmailNotice locale={locale} />}

      {isStaffUser(user) && (
        <div className="staff-card">
          <div>
            <strong>{locale === 'pl' ? 'Panel zespołu' : 'Team panel'}</strong>
            <span>
              {(locale === 'pl' ? 'Twoje role: ' : 'Your roles: ') +
                (user.roles ?? [])
                  .filter((r) => STAFF_ROLES.includes(r as never))
                  .map((r) => ROLES.find((x) => x.value === r)?.label[locale === 'pl' ? 'pl' : 'en'] ?? r)
                  .join(', ')}
            </span>
          </div>
          {/* Panel ma własny layout, więc pełne przeładowanie jest zamierzone */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/admin" className="button primary-dark"><LayoutDashboard aria-hidden size={18} /> {t.nav.admin}</a>
        </div>
      )}

      <section className="section">
        <div className="section-head"><h2>{A.myListings}</h2><Link href={href(locale, '/sell')} className="button small primary-dark">{A.add}</Link></div>
        {mine.docs.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>{A.colTitle}</th><th>{A.colStatus}</th><th>{A.colRef}</th></tr></thead>
            <tbody>
              {mine.docs.map((l) => (
                <tr key={l.id}>
                  <td><Link href={href(locale, `/listings/${l.slug}`)}>{l.title}</Link></td>
                  <td>
                    {A.status[l.status] ?? l.status}
                    {l.status === 'rejected' && (l.rejectionReason || l.sellerMessage) && (
                      <div className="rejection" role="note">
                        <strong>{P.rejectedHead}: {REJECTION_REASONS.find((r) => r.value === l.rejectionReason)?.label[locale] ?? ''}</strong>
                        {l.sellerMessage && <p>{l.sellerMessage}</p>}
                        <p>{l.rejectedAt && <>{P.rejectedOn} {new Date(l.rejectedAt).toLocaleDateString(intlLocale(locale))}. </>}{P.rejectedAppeal}</p>
                      </div>
                    )}
                  </td>
                  <td>{l.ref}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        ) : <p className="muted">{A.noListings}</p>}
      </section>

      <section className="section box">
        <div className="section-head"><h2>{t.messenger.title}</h2><Link href={href(locale, '/messages')} className="button small primary-dark">{t.messenger.start.ownerLink}</Link></div>
        <p className="muted">{t.messenger.lead}</p>
      </section>

      <section className="section" id="saved">
        <h2>{A.savedTitle}</h2>
        {saved.docs.length ? (
          <div className="cards">{saved.docs.map((l) => <ListingCard key={l.id} l={l} locale={locale} saved rates={rates} />)}</div>
        ) : <p className="muted">{A.noSaved}</p>}
      </section>

      <section className="section">
        <h2>{A.inquiries}</h2>
        {inquiries.docs.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>{A.colDate}</th><th>{A.colFrom}</th><th>{A.colListing}</th><th>{A.colMessage}</th></tr></thead>
            <tbody>
              {inquiries.docs.map((i) => (
                <tr key={i.id}>
                  <td>{new Date(i.createdAt).toLocaleDateString(intlLocale(locale))}</td>
                  <td>{i.name}</td>
                  <td>{typeof i.listing === 'object' && i.listing ? i.listing.title : ''}</td>
                  <td>{i.message.slice(0, 140)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        ) : <p className="muted">{A.noInquiries}</p>}
      </section>

      <section className="section box">
        <h2>{A.invite}</h2>
        <p>{A.inviteText}</p>
        <code>{`${site}${href(locale, '/')}?ref=${user.referralCode ?? ''}`}</code>
      </section>

      <section className="section" id="privacy">
        <h2>{P.privacyHead}</h2>
        <div className="privacy-grid">
          <div className="box">
            <h3>{user.consents?.marketing ? P.marketingOn : P.marketingOff}</h3>
            <form action={toggleMarketingAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="value" value={user.consents?.marketing ? 'off' : 'on'} />
              <button className="button secondary">{user.consents?.marketing ? P.marketingDisable : P.marketingEnable}</button>
            </form>
          </div>
          <div className="box">
            <h3>{P.exportHead}</h3>
            <p className="muted">{P.exportText}</p>
            <a className="button secondary" href="/account/export" download>{P.exportCta}</a>
          </div>
          <div className="box danger">
            <h3>{P.deleteHead}</h3>
            <p className="muted">{P.deleteText}</p>
            {isStaffUser(user) ? <p className="muted">{P.staffBlocked}</p> : <DeleteAccount locale={locale} />}
          </div>
        </div>
      </section>

      <form action={logoutAction} className="section">
        <input type="hidden" name="locale" value={locale} />
        <button className="button secondary">{A.signOut}</button>
      </form>
    </div>
  )
}
