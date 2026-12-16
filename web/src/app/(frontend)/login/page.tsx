import { safeLocalPath } from '@/lib/safePath'
import { getT } from '@/lib/locale'
import { LoginForm } from '../components/Forms'

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t.login.title }
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { locale, t } = await getT()
  const { next } = await searchParams
  return (
    <div className="shell narrow section">
      <h1>{t.login.title}</h1>
      <LoginForm locale={locale} next={safeLocalPath(next, '') || undefined} />
    </div>
  )
}
