'use client'

import Link from 'next/link'
import { useActionState } from 'react'

import { createListingAction, inquiryAction, loginAction, registerAction, type FormState } from '../actions'

const Msg = ({ state }: { state: FormState }) =>
  state.error ? <p className="alert error">{state.error}</p> : state.message ? <p className="alert ok">{state.message}</p> : null

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(loginAction, {})
  return (
    <form action={action} className="form">
      <Msg state={state} />
      <input type="hidden" name="next" value={next ?? ''} />
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Password<input name="password" type="password" required autoComplete="current-password" /></label>
      <button className="button primary-dark" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
      <p className="muted">No account yet? <Link href={`/register${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Create one</Link></p>
    </form>
  )
}

export function RegisterForm({ next, role }: { next?: string; role?: string }) {
  const [state, action, pending] = useActionState(registerAction, {})
  return (
    <form action={action} className="form">
      <Msg state={state} />
      <input type="hidden" name="next" value={next ?? ''} />
      <label>I want to
        <select name="role" defaultValue={role || 'buyer'}>
          <option value="buyer">Buy a business</option>
          <option value="seller">Sell my business</option>
          <option value="broker">List businesses as a broker / partner</option>
        </select>
      </label>
      <label>Full name<input name="name" required autoComplete="name" /></label>
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Country of residence<input name="country" autoComplete="country-name" /></label>
      <label>Password (min. 8 characters)<input name="password" type="password" minLength={8} required autoComplete="new-password" /></label>
      <button className="button primary-dark" disabled={pending}>{pending ? 'Creating…' : 'Create account'}</button>
      <p className="muted">Already registered? <Link href="/login">Sign in</Link></p>
    </form>
  )
}

export function InquiryForm({ listingId, type, defaults }: { listingId?: number; type?: string; defaults?: { name?: string; email?: string } }) {
  const [state, action, pending] = useActionState(inquiryAction, {})
  if (state.ok) return <p className="alert ok">{state.message}</p>
  return (
    <form action={action} className="form">
      <Msg state={state} />
      {listingId && <input type="hidden" name="listing" value={listingId} />}
      {type && <input type="hidden" name="type" value={type} />}
      <input type="text" name="website" className="hp" tabIndex={-1} autoComplete="off" aria-hidden />
      <label>Name<input name="name" required defaultValue={defaults?.name} /></label>
      <label>Email<input name="email" type="email" required defaultValue={defaults?.email} /></label>
      <label>Phone (optional)<input name="phone" /></label>
      <label>Message<textarea name="message" rows={5} required placeholder={listingId ? 'Tell the seller a little about yourself, your budget and timeline.' : ''} /></label>
      <button className="button primary-dark" disabled={pending}>{pending ? 'Sending…' : 'Send'}</button>
    </form>
  )
}

type Opt = { value: string; label: string }

export function SellForm({ industries, reasons, currencies }: { industries: Opt[]; reasons: Opt[]; currencies: string[] }) {
  const [state, action, pending] = useActionState(createListingAction, {})
  return (
    <form action={action} className="form wide">
      <Msg state={state} />
      <label>Listing title<input name="title" required placeholder="e.g. Established café in the old town, 12 years running" /></label>
      <label>Short summary<textarea name="summary" rows={3} maxLength={300} /></label>
      <div className="grid3">
        <label>Industry<select name="industry" required defaultValue="">
          <option value="" disabled>Choose…</option>
          {industries.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select></label>
        <label>Country<input name="country" required /></label>
        <label>City / region<input name="city" /></label>
      </div>
      <div className="grid3">
        <label>Asking price<input name="askingPrice" inputMode="numeric" /></label>
        <label>Currency<select name="currency" defaultValue="EUR">{currencies.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>Reason for sale<select name="reasonForSale" defaultValue="">
          <option value="">—</option>
          {reasons.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select></label>
      </div>
      <div className="grid4">
        <label>Annual revenue<input name="annualRevenue" inputMode="numeric" /></label>
        <label>Annual profit<input name="annualProfit" inputMode="numeric" /></label>
        <label>Employees<input name="employees" inputMode="numeric" /></label>
        <label>Year founded<input name="yearFounded" inputMode="numeric" /></label>
      </div>
      <label>Contact phone (private)<input name="contactPhone" /></label>
      <label className="check"><input type="checkbox" name="visaEligible" /> The business may qualify for an investor / entrepreneur visa</label>
      <button className="button primary-dark" disabled={pending}>{pending ? 'Submitting…' : 'Submit for review'}</button>
      <p className="muted">Your listing is reviewed by our team before it goes live. Your business name and contact details stay private.</p>
    </form>
  )
}
