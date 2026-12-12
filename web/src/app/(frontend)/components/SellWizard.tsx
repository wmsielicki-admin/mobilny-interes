'use client'

import { Check, ImagePlus, X } from 'lucide-react'
import { startTransition, useActionState, useEffect, useRef, useState } from 'react'

import { dict, type Locale } from '@/lib/i18n'
import { createListingAction, type FormState } from '../actions'
import { CountrySelect } from './CountrySelect'

type Opt = { value: string; label: string }

export const MAX_PHOTOS = 6
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

/**
 * Kreator ogłoszenia w 4 krokach. Wszystkie pola są w jednym formularzu (kroki tylko się ukrywają),
 * więc nic nie ginie przy cofaniu, a wysyłka to jedno wywołanie akcji serwerowej.
 */
export function SellWizard({ industries, reasons, currencies, locale }: { industries: Opt[]; reasons: Opt[]; currencies: string[]; locale: Locale }) {
  const D = dict(locale)
  const t = D.forms
  const w = D.wizard
  const [state, action, pending] = useActionState(createListingAction, {} as FormState)
  const [step, setStep] = useState(0)
  const [stepError, setStepError] = useState<string | null>(null)
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([])
  const [photoError, setPhotoError] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const total = w.steps.length

  // Po zmianie kroku przenosimy fokus na nagłówek (czytniki ekranu, klawiatura)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    headingRef.current?.focus()
  }, [step])

  // Błąd z serwera: wracamy do kroku, którego dotyczy (aktualizacja w trakcie renderu, wzorzec Reacta)
  const [seenState, setSeenState] = useState(state)
  if (state !== seenState) {
    setSeenState(state)
    if (state.error === 'listingFields') setStep(0)
    else if (state.error === 'photos') setStep(2)
  }

  // Pliki w <input type=file> ustawiamy z listy, żeby można było dodawać i usuwać pojedyncze zdjęcia
  useEffect(() => {
    if (!photoInput.current) return
    const dt = new DataTransfer()
    photos.forEach((p) => dt.items.add(p.file))
    photoInput.current.files = dt.files
  }, [photos])

  // Podglądy zwalniamy przy wyjściu ze strony
  const photosRef = useRef(photos)
  useEffect(() => {
    photosRef.current = photos
  }, [photos])
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), [])

  const removePhoto = (i: number) => {
    URL.revokeObjectURL(photos[i].url)
    setPhotos(photos.filter((_, j) => j !== i))
  }

  const validStep = () => {
    const section = formRef.current?.querySelector<HTMLElement>(`[data-step="${step}"]`)
    const fields = section ? Array.from(section.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea')) : []
    const invalid = fields.find((f) => !f.checkValidity())
    if (invalid) {
      setStepError(w.required)
      invalid.reportValidity()
      invalid.focus()
      return false
    }
    setStepError(null)
    return true
  }

  const addPhotos = (list: FileList | null) => {
    if (!list) return
    setPhotoError(null)
    const next = [...photos]
    for (const f of Array.from(list)) {
      if (!PHOTO_TYPES.includes(f.type)) {
        setPhotoError(w.photosWrongType(f.name))
        continue
      }
      if (f.size > MAX_PHOTO_BYTES) {
        setPhotoError(w.photosTooBig(f.name))
        continue
      }
      if (next.length >= MAX_PHOTOS) {
        setPhotoError(w.photosTooMany)
        break
      }
      next.push({ file: f, url: URL.createObjectURL(f) })
    }
    setPhotos(next)
  }

  const go = (to: number) => {
    if (to > step && !validStep()) return
    setStep(to)
  }

  const serverError = state.error ? t.errors[state.error] : null

  return (
    // Wysyłka przez onSubmit (bez automatycznego czyszczenia formularza przez Reacta),
    // żeby po błędzie z serwera nic z wpisanych danych nie zginęło
    <form
      ref={formRef}
      className="form wizard"
      noValidate
      encType="multipart/form-data"
      onSubmit={(e) => {
        e.preventDefault()
        if (step < total - 1) return go(step + 1) // Enter w polu przechodzi dalej
        if (!validStep()) return
        const fd = new FormData(e.currentTarget)
        startTransition(() => action(fd))
      }}
    >
      <input type="hidden" name="locale" value={locale} />

      <ol className="wizard-steps" aria-label={w.stepOf(step + 1, total)}>
        {w.steps.map((label, i) => (
          <li key={label} className={i === step ? 'current' : i < step ? 'done' : undefined} aria-current={i === step ? 'step' : undefined}>
            <span className="dot" aria-hidden>{i < step ? <Check size={14} /> : i + 1}</span>
            <span className="label">{label}</span>
          </li>
        ))}
      </ol>
      <p className="muted step-count">{w.stepOf(step + 1, total)}</p>

      {(serverError || stepError) && <p className="alert error" role="alert">{serverError || stepError}</p>}

      {/* Krok 1: firma */}
      <fieldset data-step={0} hidden={step !== 0}>
        <legend><h2 ref={step === 0 ? headingRef : undefined} tabIndex={-1}>{w.companyHead}</h2></legend>
        <p className="muted">{w.companyLead}</p>
        <label>{t.listingTitle} *<input name="title" required maxLength={120} placeholder={w.titlePh} /></label>
        <div className="grid3">
          <label>{D.search.industry} *<select name="industry" required defaultValue="">
            <option value="" disabled>{t.choose}</option>
            {industries.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select></label>
          <label>{t.country} *<CountrySelect locale={locale} required empty={w.countryPick} /></label>
          <label>{t.city}<input name="city" /></label>
        </div>
        <label>{t.summary}<textarea name="summary" rows={3} maxLength={300} aria-describedby="summary-hint" /></label>
        <p className="muted hint" id="summary-hint">{w.summaryHint}</p>
        <label>{w.description}<textarea name="description" rows={8} maxLength={6000} placeholder={w.descriptionPh} /></label>
      </fieldset>

      {/* Krok 2: finanse */}
      <fieldset data-step={1} hidden={step !== 1}>
        <legend><h2 ref={step === 1 ? headingRef : undefined} tabIndex={-1}>{w.financeHead}</h2></legend>
        <p className="muted">{w.financeLead}</p>
        <div className="grid3">
          <label>{t.askingPrice}<input name="askingPrice" inputMode="numeric" pattern="[0-9 .,]*" /></label>
          <label>{t.currency}<select name="currency" defaultValue={locale === 'pl' ? 'PLN' : 'EUR'}>{currencies.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>{t.reason}<select name="reasonForSale" defaultValue="">
            <option value="">{t.choose}</option>
            {reasons.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select></label>
        </div>
        <label className="check"><input type="checkbox" name="priceOnRequest" /> {w.priceOnRequest}</label>
        <div className="grid4">
          <label>{t.revenue}<input name="annualRevenue" inputMode="numeric" pattern="[0-9 .,]*" /></label>
          <label>{t.profit}<input name="annualProfit" inputMode="numeric" pattern="-?[0-9 .,]*" /></label>
          <label>{t.employees}<input name="employees" inputMode="numeric" pattern="[0-9]*" /></label>
          <label>{t.founded}<input name="yearFounded" inputMode="numeric" pattern="[0-9]{4}" /></label>
        </div>
        <label>{w.staffCosts}<input name="employeeCostsMonthly" inputMode="numeric" pattern="[0-9 .,]*" aria-describedby="staff-hint" /></label>
        <p className="muted hint" id="staff-hint">{w.staffCostsHint}</p>
        <label className="check"><input type="checkbox" name="includesRealEstate" /> {w.realEstate}</label>
        <label className="check"><input type="checkbox" name="visaEligible" /> {t.visa}</label>
        <label>{w.handover}<textarea name="handoverSupport" rows={3} maxLength={1000} placeholder={w.handoverPh} /></label>
      </fieldset>

      {/* Krok 3: zdjęcia */}
      <fieldset data-step={2} hidden={step !== 2}>
        <legend><h2 ref={step === 2 ? headingRef : undefined} tabIndex={-1}>{w.photosHead}</h2></legend>
        <p className="muted">{w.photosLead}</p>
        <input ref={photoInput} type="file" name="images" accept={PHOTO_TYPES.join(',')} multiple className="visually-hidden" id="photo-input" tabIndex={-1} aria-hidden />
        {photoError && <p className="alert error" role="alert">{photoError}</p>}
        {photos.length > 0 && (
          <ul className="photo-grid">
            {photos.map(({ file: f, url }, i) => (
              <li key={url}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" />
                <span className="name">{f.name}</span>
                <button type="button" className="remove" aria-label={`${w.photosRemove}: ${f.name}`} onClick={() => removePhoto(i)}>
                  <X size={16} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        {photos.length < MAX_PHOTOS && (
          <label className="photo-pick">
            <input type="file" accept={PHOTO_TYPES.join(',')} multiple className="visually-hidden" onChange={(e) => { addPhotos(e.target.files); e.target.value = '' }} />
            <ImagePlus size={20} aria-hidden /> {w.photosPick} ({photos.length}/{MAX_PHOTOS})
          </label>
        )}
      </fieldset>

      {/* Krok 4: kontakt i wysyłka */}
      <fieldset data-step={3} hidden={step !== 3}>
        <legend><h2 ref={step === 3 ? headingRef : undefined} tabIndex={-1}>{w.contactHead}</h2></legend>
        <p className="muted">{w.contactLead}</p>
        <div className="grid3">
          <label>{w.businessName}<input name="businessName" autoComplete="organization" /></label>
          <label>{t.contactPhone}<input name="contactPhone" autoComplete="tel" type="tel" /></label>
        </div>
        <label className="check"><input type="checkbox" name="consent" required /> {w.consent} *</label>
        <p className="muted">{w.reviewNote}</p>
      </fieldset>

      <div className="wizard-nav">
        {step > 0 && <button type="button" className="button secondary" onClick={() => go(step - 1)} disabled={pending}>{w.back}</button>}
        {step < total - 1 ? (
          <button type="button" className="button primary-dark" onClick={() => go(step + 1)}>{w.next}</button>
        ) : (
          <button type="submit" className="button primary-dark" disabled={pending}>
            {pending ? w.submitting : w.submit}
          </button>
        )}
      </div>
    </form>
  )
}
