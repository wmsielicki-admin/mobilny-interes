'use client'

import { useEffect, useRef } from 'react'

import { HONEYPOT_FIELD, STARTED_FIELD } from '@/lib/antispam'

/**
 * Niewidoczne pola ochrony przed botami: pułapka (ludzie jej nie widzą i nie wypełniają)
 * oraz czas załadowania formularza ustawiany w przeglądarce.
 */
export function BotGuard() {
  const trap = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const form = trap.current?.form
    if (!form) return
    const started = String(Date.now())
    // Dopisujemy czas przy każdej wysyłce (React czyści pola formularza po akcji)
    const add = (e: FormDataEvent) => e.formData.set(STARTED_FIELD, started)
    form.addEventListener('formdata', add)
    return () => form.removeEventListener('formdata', add)
  }, [])
  return <input ref={trap} type="text" name={HONEYPOT_FIELD} className="hp" tabIndex={-1} autoComplete="off" aria-hidden defaultValue="" />
}
