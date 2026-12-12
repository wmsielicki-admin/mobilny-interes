import { LoginForm } from '../components/Forms'

export const metadata = { title: 'Sign in' }

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  return (
    <div className="shell narrow section">
      <h1>Sign in</h1>
      <LoginForm next={next?.startsWith('/') ? next : undefined} />
    </div>
  )
}
