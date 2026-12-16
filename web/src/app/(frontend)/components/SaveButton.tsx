'use client'

import { Bookmark } from 'lucide-react'
import { useOptimistic, useState, useTransition } from 'react'

import { dict, type Locale } from '@/lib/i18n'
import { toggleSavedAction } from '../actions'

/** Zakładka „zapisz ofertę”. Bez logowania prowadzi do logowania i wraca na tę samą stronę. */
export function SaveButton({ listingId, saved, locale, variant = 'icon' }: { listingId: number; saved: boolean; locale: Locale; variant?: 'icon' | 'full' }) {
  const t = dict(locale).listings
  const [isSaved, setSaved] = useState(saved)
  const [optimistic, setOptimistic] = useOptimistic(isSaved)
  const [pending, startTransition] = useTransition()
  const label = optimistic ? t.unsave : t.save

  return (
    <button
      type="button"
      className={`save-btn ${variant}${optimistic ? ' on' : ''}`}
      aria-pressed={optimistic}
      aria-label={variant === 'icon' ? label : undefined}
      title={label}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          setOptimistic(!optimistic)
          const res = await toggleSavedAction(listingId, locale, `${window.location.pathname}${window.location.search}`)
          startTransition(() => setSaved(res.saved))
        })
      }
    >
      <Bookmark size={18} aria-hidden fill={optimistic ? 'currentColor' : 'none'} />
      {variant === 'full' && <span>{optimistic ? t.saved : t.save}</span>}
    </button>
  )
}
