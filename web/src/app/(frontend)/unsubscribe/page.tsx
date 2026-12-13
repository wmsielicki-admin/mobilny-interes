import { href } from '@/lib/i18n'
import { legalDict } from '@/lib/i18nLegal'
import { getLocale } from '@/lib/locale'
import { unsubscribeAction } from '../legalActions'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  return { title: legalDict(await getLocale()).unsubscribe.title, robots: { index: false } }
}

/**
 * Wypis z e-maili marketingowych. Link z e-maila otwiera tę stronę; wypis następuje po kliknięciu przycisku,
 * żeby skanery poczty, które otwierają linki, nie wypisywały ludzi bez ich wiedzy.
 */
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ c?: string; t?: string; status?: string }> }) {
  const locale = await getLocale()
  const U = legalDict(locale).unsubscribe
  const { c, t, status } = await searchParams
  return (
    <div className="shell narrow section">
      <h1>{U.title}</h1>
      {status === 'done' ? (
        <p className="alert ok" role="status">{U.done}</p>
      ) : status === 'invalid' || !c || !t ? (
        <p className="alert error" role="alert">{U.invalid}</p>
      ) : (
        <form action={unsubscribeAction} className="form">
          <p className="lead">{U.lead}</p>
          <input type="hidden" name="c" value={c} />
          <input type="hidden" name="t" value={t} />
          <input type="hidden" name="path" value={href(locale, '/unsubscribe')} />
          <button className="button primary-dark">{U.cta}</button>
        </form>
      )}
    </div>
  )
}
