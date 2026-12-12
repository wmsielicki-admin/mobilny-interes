'use client'

import Link from 'next/link'
import { useActionState } from 'react'

import { dict, href, type Locale } from '@/lib/i18n'
import { createListingAction, inquiryAction, loginAction, registerAction, type FormState } from '../actions'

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
      <p className="muted">
        {t.noAccount} <Link href={href(locale, `/register${next ? `?next=${encodeURIComponent(next)}` : ''}`)}>{t.createOne}</Link>
      </p>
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
      <input type="text" name="website" className="hp" tabIndex={-1} autoComplete="off" aria-hidden />
      <label>{t.name}<input name="name" required defaultValue={defaults?.name} autoComplete="name" /></label>
      <label>{t.email}<input name="email" type="email" required defaultValue={defaults?.email} autoComplete="email" /></label>
      <label>{t.phone}<input name="phone" autoComplete="tel" /></label>
      <label>{t.message}<textarea name="message" rows={5} required placeholder={listingId ? t.messagePh : ''} /></label>
      <button className="button primary-dark" disabled={pending}>{pending ? t.sending : t.send}</button>
    </form>
  )
}

type Opt = { value: string; label: string }

export function SellForm({ industries, reasons, currencies, locale }: { industries: Opt[]; reasons: Opt[]; currencies: string[]; locale: Locale }) {
  const t = dict(locale).forms
  const [state, action, pending] = useActionState(createListingAction, {})
  return (
    <form action={action} className="form wide">
      <Msg state={state} locale={locale} />
      <input type="hidden" name="locale" value={locale} />
      <label>{t.listingTitle}<input name="title" required placeholder={t.listingTitlePh} /></label>
      <label>{t.summary}<textarea name="summary" rows={3} maxLength={300} /></label>
      <div className="grid3">
        <label>{dict(locale).search.industry}<select name="industry" required defaultValue="">
          <option value="" disabled>{t.choose}</option>
          {industries.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select></label>
        <label>{t.country}<input name="country" required /></label>
        <label>{t.city}<input name="city" /></label>
      </div>
      <div className="grid3">
        <label>{t.askingPrice}<input name="askingPrice" inputMode="numeric" /></label>
        <label>{t.currency}<select name="currency" defaultValue="EUR">{currencies.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>{t.reason}<select name="reasonForSale" defaultValue="">
          <option value="">—</option>
          {reasons.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select></label>
      </div>
      <div className="grid4">
        <label>{t.revenue}<input name="annualRevenue" inputMode="numeric" /></label>
        <label>{t.profit}<input name="annualProfit" inputMode="numeric" /></label>
        <label>{t.employees}<input name="employees" inputMode="numeric" /></label>
        <label>{t.founded}<input name="yearFounded" inputMode="numeric" /></label>
      </div>
      <label>{t.contactPhone}<input name="contactPhone" autoComplete="tel" /></label>
      <label className="check"><input type="checkbox" name="visaEligible" /> {t.visa}</label>
      <button className="button primary-dark" disabled={pending}>{pending ? t.submitting : t.submit}</button>
      <p className="muted">{t.sellNote}</p>
    </form>
  )
}
