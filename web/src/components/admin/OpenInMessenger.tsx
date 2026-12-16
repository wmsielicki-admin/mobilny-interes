'use client'

import { useDocumentInfo } from '@payloadcms/ui'
import { MessagesSquare } from 'lucide-react'
import Link from 'next/link'

/** W karcie rozmowy: wiadomości czyta się i pisze w Komunikatorze (widok czatu). */
export default function OpenInMessenger() {
  const { id } = useDocumentInfo()
  if (!id) return null
  return (
    <Link href={`/admin/collections/conversations?c=${id}`} className="mi-mx__open">
      <MessagesSquare size={18} aria-hidden /> Otwórz rozmowę w Komunikatorze
    </Link>
  )
}
