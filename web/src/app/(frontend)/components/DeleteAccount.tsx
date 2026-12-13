'use client'

import { useActionState } from 'react'

import type { Locale } from '@/lib/i18n'
import { legalDict } from '@/lib/i18nLegal'
import { deleteAccountAction, type PrivacyState } from '../legalActions'

/** Usunięcie konta: hasło + potwierdzenie, żeby nikt nie zrobił tego przypadkiem ani na cudzym komputerze. */
export function DeleteAccount({ locale }: { locale: Locale }) {
  const A = legalDict(locale).account
  const [state, action, pending] = useActionState(deleteAccountAction, {} as PrivacyState)
  const error = state.error === 'staff' ? A.staffBlocked : state.error ? A.errors[state.error] : null
  return (
    <form action={action} className="form">
      {error && <p className="alert error" role="alert">{error}</p>}
      <input type="hidden" name="locale" value={locale} />
      <label>{A.deletePassword}<input name="password" type="password" required autoComplete="current-password" /></label>
      <label className="check"><input type="checkbox" name="confirm" required /> <span>{A.deleteConfirm}</span></label>
      <button type="submit" className="button danger" disabled={pending}>{pending ? A.deleting : A.deleteCta}</button>
    </form>
  )
}
