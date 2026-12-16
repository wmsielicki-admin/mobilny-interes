import { getT } from '@/lib/locale'
import { InquiryForm } from '../components/Forms'

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t.contact.title }
}

export default async function ContactPage() {
  const { locale, t } = await getT()
  return (
    <div className="shell narrow section">
      <h1>{t.contact.title}</h1>
      <p className="lead">{t.contact.lead}</p>
      <InquiryForm type="general" locale={locale} />
    </div>
  )
}
