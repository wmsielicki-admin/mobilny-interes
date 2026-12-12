import { RegisterForm } from '../components/Forms'

export const metadata = { title: 'Create account' }

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string; role?: string }> }) {
  const { next, role } = await searchParams
  return (
    <div className="shell narrow section">
      <h1>Create your account</h1>
      <RegisterForm next={next?.startsWith('/') ? next : undefined} role={role} />
    </div>
  )
}
