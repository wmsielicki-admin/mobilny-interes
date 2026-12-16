import { getT } from '@/lib/locale'
import { ForgotPasswordForm } from '../components/Forms'

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t.forgot.title, robots: { index: false } }
}

export default async function ForgotPasswordPage() {
  const { locale, t } = await getT()
  return (
    <div className="shell narrow section">
      <h1>{t.forgot.title}</h1>
      <ForgotPasswordForm locale={locale} />
    </div>
  )
}
