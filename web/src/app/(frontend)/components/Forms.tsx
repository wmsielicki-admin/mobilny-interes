'use client'

import Link from 'next/link'
import { useActionState } from 'react'

import { dict, href, type Locale } from '@/lib/i18n'
import { BotGuard } from './BotGuard'
import { forgotPasswordAction, inquiryAction, loginAction, registerAction, resendVerificationAction, resetPasswordAction, type FormState } from '../actions'
import { MarketingCheckbox, PrivacyNotice, TermsCheckbox } from './LegalBits'

const Msg = ({ state, locale }: { state: FormState; locale: Locale }) =>
  state.error ? (
    <p className="alert error" role="alert">{dict(locale).forms.errors[state.error]}</p>
  ) : null

export function LoginForm({ next, locale }: { next?: string; locale: Locale }) {
  const t = dict(locale).forms
  const [state, action, pending] = useActionState(loginAction, {})
  return (
    <form action={action} className="form">
      <Msg state={state} locale={locale} />
      <input type="hidden" name="next" value={next ?? ''} />
      <input type="hidden" name="locale" value={locale} />
      <label>{t.email}<input name="email" type="email" required autoComplete="email" /></label>
      <label>{t.password}<input name="password" type="password" required autoComplete="current-password" /></label>
      <button className="button primary-dark" disabled={pending}>{pending ? t.signingIn : t.signIn}</button>
      <p className="muted"><Link href={href(locale, '/forgot-password')}>{t.forgot}</Link></p>
      <p className="muted">
        {t.noAccount} <Link href={href(locale, `/register${next ? `?next=${encodeURIComponent(next)}` : ''}`)}>{t.createOne}</Link>
      </p>
    </form>
  )
}

export function ForgotPasswordForm({ locale }: { locale: Locale }) {
  const t = dict(locale).forms
  const [state, action, pending] = useActionState(forgotPasswordAction, {})
  if (state.ok)
    return (
      <div className="form">
        <p className="alert ok" role="status">{t.forgotSent}</p>
        <p className="muted"><Link href={href(locale, '/login')}>{t.backToLogin}</Link></p>
      </div>
    )
  return (
    <form action={action} className="form">
      <Msg state={state} locale={locale} />
      <input type="hidden" name="locale" value={locale} />
      <BotGuard />
      <p className="muted">{t.forgotLead}</p>
      <label>{t.email}<input name="email" type="email" required autoComplete="email" /></label>
      <button className="button primary-dark" disabled={pending}>{pending ? t.sendingLink : t.sendLink}</button>
      <p className="muted"><Link href={href(locale, '/login')}>{t.backToLogin}</Link></p>
    </form>
  )
}

/** Pasek na koncie: adres e-mail niepotwierdzony, z przyciskiem do ponownego wysłania linku. */
export function VerifyEmailNotice({ locale }: { locale: Locale }) {
  const t = dict(locale).verify
  const [state, action, pending] = useActionState(resendVerificationAction, {})
  return (
    <form action={action} className="alert verify-notice" role="status">
      <input type="hidden" name="locale" value={locale} />
      <span>{state.ok ? t.resent : state.error ? dict(locale).forms.errors[state.error] : t.banner}</span>
      {!state.ok && <button className="button small" disabled={pending}>{pending ? t.resending : t.resend}</button>}
    </form>
  )
}

export function ResetPasswordForm({ token, locale }: { token: string; locale: Locale }) {
  const t = dict(locale).forms
  const [state, action, pending] = useActionState(resetPasswordAction, {})
  return (
    <form action={action} className="form">
      <Msg state={state} locale={locale} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="token" value={token} />
      <label>{t.passwordNew}<input name="password" type="password" minLength={8} required autoComplete="new-password" /></label>
      <button className="button primary-dark" disabled={pending}>{pending ? t.settingPassword : t.setPassword}</button>
      {state.error === 'resetToken' && <p className="muted"><Link href={href(locale, '/forgot-password')}>{t.forgot}</Link></p>}
    </form>
  )
}

export function RegisterForm({ next, role, locale }: { next?: string; role?: string; locale: Locale }) {
  const t = dict(locale).forms
  const [state, action, pending] = useActionState(registerAction, {})
  return (
    <form action={action} className="form">
      <Msg state={state} locale={locale} />
      <input type="hidden" name="next" value={next ?? ''} />
      <input type="hidden" name="locale" value={locale} />
      <BotGuard />
      <label>{t.iWant}
        <select name="role" defaultValue={role || 'buyer'}>
          <option value="buyer">{t.roleBuyer}</option>
          <option value="seller">{t.roleSeller}</option>
          <option value="broker">{t.roleBroker}</option>
        </select>
      </label>
      <label>{t.fullName}<input name="name" required autoComplete="name" /></label>
      <label>{t.email}<input name="email" type="email" required autoComplete="email" /></label>
      <label>{t.countryRes}<input name="country" autoComplete="country-name" /></label>
      <label>{t.passwordNew}<input name="password" type="password" minLength={8} required autoComplete="new-password" /></label>
      <TermsCheckbox locale={locale} />
      <MarketingCheckbox locale={locale} />
      <button className="button primary-dark" disabled={pending}>{pending ? t.creating : t.create}</button>
      <p className="muted">{t.haveAccount} <Link href={href(locale, '/login')}>{t.signIn}</Link></p>
    </form>
  )
}

export function InquiryForm({ listingId, type, defaults, locale }: { listingId?: number; type?: string; defaults?: { name?: string; email?: string }; locale: Locale }) {
  const t = dict(locale).forms
  const [state, action, pending] = useActionState(inquiryAction, {})
  if (state.ok) return <p className="alert ok" role="status">{t.thanks}</p>
  return (
    <form action={action} className="form">
      <Msg state={state} locale={locale} />
      {listingId && <input type="hidden" name="listing" value={listingId} />}
      {type && <input type="hidden" name="type" value={type} />}
      <BotGuard />
      <label>{t.name}<input name="name" required defaultValue={defaults?.name} autoComplete="name" /></label>
      <label>{t.email}<input name="email" type="email" required defaultValue={defaults?.email} autoComplete="email" /></label>
      <label>{t.phone}<input name="phone" autoComplete="tel" /></label>
      <label>{t.message}<textarea name="message" rows={5} required placeholder={listingId ? t.messagePh : ''} /></label>
      <PrivacyNotice locale={locale} />
      <button className="button primary-dark" disabled={pending}>{pending ? t.sending : t.send}</button>
    </form>
  )
}
