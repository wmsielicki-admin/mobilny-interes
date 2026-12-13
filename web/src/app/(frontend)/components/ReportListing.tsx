'use client'

import { Flag } from 'lucide-react'
import { useActionState } from 'react'

import { dict, type Locale } from '@/lib/i18n'
import { REPORT_REASONS } from '@/lib/options'
import { reportListingAction, type FormState } from '../actions'
import { PrivacyNotice } from './LegalBits'

/** Zgłoszenie ogłoszenia: zwinięty formularz pod danymi oferty. */
export function ReportListing({ listingId, locale, email }: { listingId: number; locale: Locale; email?: string | null }) {
  const D = dict(locale)
  const T = D.listing
  const [state, action, pending] = useActionState(reportListingAction, {} as FormState)
  return (
    <details className="report">
      <summary><Flag size={16} aria-hidden /> {T.reportOpen}</summary>
      {state.ok ? (
        <p className="alert ok" role="status">{T.reportThanks}</p>
      ) : (
        <form action={action} className="form">
          <p className="muted">{T.reportLead}</p>
          {state.error && <p className="alert error" role="alert">{D.forms.errors[state.error]}</p>}
          <input type="hidden" name="listing" value={listingId} />
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="visually-hidden" aria-hidden />
          <label>{T.reportReason}<select name="reason" required defaultValue="">
            <option value="" disabled>{D.forms.choose}</option>
            {REPORT_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label[locale]}</option>)}
          </select></label>
          <label>{T.reportMessage}<textarea name="message" rows={3} maxLength={2000} /></label>
          {!email && <label>{T.reportEmail}<input name="email" type="email" autoComplete="email" /></label>}
          <PrivacyNotice locale={locale} />
          <button type="submit" className="button secondary" disabled={pending}>{T.reportSend}</button>
        </form>
      )}
    </details>
  )
}
