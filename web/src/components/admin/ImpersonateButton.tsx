'use client'

import { useAuth, useDocumentInfo, useFormFields } from '@payloadcms/ui'
import { Eye } from 'lucide-react'
import React from 'react'

// Ten widok sam jest formularzem Payloada, więc formularz podglądu tworzymy osobno (zagnieżdżony <form> wysłałby dokument).
const start = (id: string) => {
  const form = document.createElement('form')
  form.method = 'post'
  form.action = '/impersonate'
  const input = document.createElement('input')
  input.type = 'hidden'
  input.name = 'user'
  input.value = id
  form.appendChild(input)
  document.body.appendChild(form)
  form.submit()
}

const STAFF = ['superadmin', 'admin', 'moderator', 'editor', 'finance', 'marketing']

/** Przycisk w karcie użytkownika: „Zobacz stronę jako ten użytkownik” (tylko admin, tylko konta spoza zespołu). */
export default function ImpersonateButton() {
  const { id } = useDocumentInfo()
  const { user } = useAuth()
  const roles = useFormFields(([fields]) => fields.roles?.value) as string[] | undefined
  const myRoles = ((user as { roles?: string[] } | null)?.roles ?? []) as string[]
  if (!id || !myRoles.some((r) => r === 'admin' || r === 'superadmin')) return null
  const isStaff = (roles ?? []).some((r) => STAFF.includes(r))

  return (
    <div className="mi-impersonate">
      <p className="mi-impersonate__label">Podgląd</p>
      {isStaff ? (
        <p className="mi-impersonate__hint">Kont zespołu nie można podglądać.</p>
      ) : (
        <>
          <button type="button" className="mi-btn mi-btn--outline" onClick={() => start(String(id))}>
            <Eye size={16} aria-hidden /> Zobacz stronę jako ten użytkownik
          </button>
          <p className="mi-impersonate__hint">Bez hasła, na 2 godziny. Wrócisz do panelu jednym kliknięciem.</p>
        </>
      )}
    </div>
  )
}
