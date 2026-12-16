import { safeLocalPath } from '@/lib/safePath'
import { getT } from '@/lib/locale'
import { RegisterForm } from '../components/Forms'

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t.register.title }
}

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string; role?: string }> }) {
  const { locale, t } = await getT()
  const { next, role } = await searchParams
  return (
    <div className="shell narrow section">
      <h1>{t.register.title}</h1>
      <RegisterForm locale={locale} next={safeLocalPath(next, '') || undefined} role={role} />
    </div>
  )
}
