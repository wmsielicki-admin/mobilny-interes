'use client'

import { Lightbulb } from 'lucide-react'
import { useListQuery, useTranslation } from '@payloadcms/ui'
import React from 'react'

import { LIST_HINTS } from '../../lib/adminHints'

/**
 * Pusta lista (bez wyszukiwania i filtrów): zamiast samego „Nie znaleziono wyników” mówimy,
 * do czego ta lista służy i od czego zacząć. Przycisk „Utwórz nowy” Payloada zostaje pod spodem.
 */
export default function EmptyListHint() {
  const { collectionSlug, data, query } = useListQuery()
  const { i18n } = useTranslation()
  const hint = collectionSlug ? LIST_HINTS[collectionSlug] : undefined
  const filtered = Boolean(query?.search) || Boolean(query?.where && Object.keys(query.where).length)
  if (!hint || filtered || !data || data.docs?.length) return null
  return (
    <div className="mi-emptyhint" role="note">
      <Lightbulb size={20} aria-hidden />
      <p>{i18n.language === 'en' ? hint.empty.en : hint.empty.pl}</p>
    </div>
  )
}
