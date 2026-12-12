'use client'

import { Check, ImagePlus, X } from 'lucide-react'
import { startTransition, useActionState, useEffect, useRef, useState } from 'react'

import { dict, type Locale } from '@/lib/i18n'
import { DEAL_TYPES, DOCUMENT_TYPES, LEGAL_FORMS, PREMISES_TYPES } from '@/lib/options'
import { createListingAction, type FormState } from '../actions'
import { CountrySelect } from './CountrySelect'

type Opt = { value: string; label: string }

export const MAX_PHOTOS = 6
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const STEP = { company: 0, finance: 1, costs: 2, handover: 3, photos: 4, contact: 5 } as const
const THIS_YEAR = new Date().getFullYear()
/** Trzy ostatnie pełne lata, od najnowszego. */
export const HISTORY_YEARS = [THIS_YEAR - 1, THIS_YEAR - 2, THIS_YEAR - 3]

/**
 * Kreator ogłoszenia w 6 krokach. Wszystkie pola są w jednym formularzu (kroki tylko się ukrywają),
 * więc nic nie ginie przy cofaniu, a wysyłka to jedno wywołanie akcji serwerowej.
 */
export function SellWizard({ industries, reasons, currencies, locale }: { industries: Opt[]; reasons: Opt[]; currencies: string[]; locale: Locale }) {
  const D = dict(locale)
  const t = D.forms
  const w = D.wizard
  const [state, action, pending] = useActionState(createListingAction, {} as FormState)
  const [step, setStep] = useState<number>(STEP.company)
  const [premises, setPremises] = useState('')
  const opts = (list: { value: string; label: { pl: string; en: string } }[]) => list.map((o) => ({ value: o.value, label: o.label[locale] }))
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
    if (state.error === 'listingFields') setStep(STEP.company)
    else if (state.error === 'photos') setStep(STEP.photos)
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
      <fieldset data-step={STEP.company} hidden={step !== STEP.company}>
        <legend><h2 ref={step === STEP.company ? headingRef : undefined} tabIndex={-1}>{w.companyHead}</h2></legend>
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
        <div className="grid3">
          <label>{w.legalForm}<select name="legalForm" defaultValue="">
            <option value="">{t.choose}</option>
            {opts(LEGAL_FORMS).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select></label>
          <label>{t.founded}<input name="yearFounded" inputMode="numeric" pattern="[0-9]{4}" placeholder={String(THIS_YEAR - 10)} /></label>
        </div>
        <label>{t.summary}<textarea name="summary" rows={3} maxLength={300} aria-describedby="summary-hint" /></label>
        <p className="muted hint" id="summary-hint">{w.summaryHint}</p>
        <label>{w.description}<textarea name="description" rows={8} maxLength={6000} placeholder={w.descriptionPh} /></label>
      </fieldset>

      {/* Krok 2: finanse */}
      <fieldset data-step={STEP.finance} hidden={step !== STEP.finance}>
        <legend><h2 ref={step === STEP.finance ? headingRef : undefined} tabIndex={-1}>{w.financeHead}</h2></legend>
        <p className="muted">{w.financeLead}</p>
        <div className="grid3">
          <label>{t.askingPrice}<input name="askingPrice" inputMode="numeric" pattern="[0-9 .,]*" /></label>
          <label>{t.currency}<select name="currency" defaultValue={locale === 'pl' ? 'PLN' : 'EUR'}>{currencies.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>{w.dealType}<select name="dealType" defaultValue="">
            <option value="">{t.choose}</option>
            {opts(DEAL_TYPES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select></label>
        </div>
        <label className="check"><input type="checkbox" name="priceOnRequest" /> {w.priceOnRequest}</label>

        <h3 className="wizard-sub">{w.historyHead}</h3>
        <p className="muted hint">{w.historyLead}</p>
        <div className="history-grid">
          {HISTORY_YEARS.map((y) => (
            <div key={y} className="history-row">
              <span className="history-year">{y}</span>
              <label>{w.historyRevenue(y)}<input name={`rev_${y}`} inputMode="numeric" pattern="[0-9 .,]*" /></label>
              <label>{w.historyProfit(y)}<input name={`prof_${y}`} inputMode="numeric" pattern="-?[0-9 .,]*" /></label>
            </div>
          ))}
        </div>

        <div className="grid3">
          <label>{t.employees}<input name="employees" inputMode="numeric" pattern="[0-9]*" /></label>
          <label>{w.staffCosts}<input name="employeeCostsMonthly" inputMode="numeric" pattern="[0-9 .,]*" aria-describedby="staff-hint" /></label>
        </div>
        <p className="muted hint" id="staff-hint">{w.staffCostsHint}</p>
      </fieldset>

      {/* Krok 3: koszty i lokal */}
      <fieldset data-step={STEP.costs} hidden={step !== STEP.costs}>
        <legend><h2 ref={step === STEP.costs ? headingRef : undefined} tabIndex={-1}>{w.costsHead}</h2></legend>
        <p className="muted">{w.costsLead}</p>
        <div className="grid3">
          <label>{w.rent}<input name="rentMonthly" inputMode="numeric" pattern="[0-9 .,]*" /></label>
          <label>{w.utilities}<input name="utilitiesMonthly" inputMode="numeric" pattern="[0-9 .,]*" /></label>
          <label>{w.otherCosts}<input name="otherCostsMonthly" inputMode="numeric" pattern="[0-9 .,]*" aria-describedby="other-hint" /></label>
        </div>
        <p className="muted hint" id="other-hint">{w.otherCostsHint}</p>
        <div className="grid3">
          <label>{w.premises}<select name="premisesType" value={premises} onChange={(e) => setPremises(e.target.value)}>
            <option value="">{t.choose}</option>
            {opts(PREMISES_TYPES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select></label>
          <label>{w.area}<input name="premisesArea" inputMode="numeric" pattern="[0-9 .,]*" /></label>
          {premises === 'leased' && <label>{w.leaseUntil}<input name="leaseUntil" type="month" /></label>}
        </div>
        <label className="check"><input type="checkbox" name="includesRealEstate" /> {w.realEstate}</label>
        <label>{w.equipment}<textarea name="equipment" rows={3} maxLength={1500} placeholder={w.equipmentPh} /></label>
        <label>{w.customers}<textarea name="customerBase" rows={3} maxLength={1500} placeholder={w.customersPh} /></label>
      </fieldset>

      {/* Krok 4: przekazanie */}
      <fieldset data-step={STEP.handover} hidden={step !== STEP.handover}>
        <legend><h2 ref={step === STEP.handover ? headingRef : undefined} tabIndex={-1}>{w.handoverHead}</h2></legend>
        <p className="muted">{w.handoverLead}</p>
        <div className="grid3">
          <label>{t.reason}<select name="reasonForSale" defaultValue="">
            <option value="">{t.choose}</option>
            {reasons.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select></label>
          <label>{w.handoverWeeks}<input name="handoverWeeks" inputMode="numeric" pattern="[0-9]*" /></label>
        </div>
        <label>{w.handover}<textarea name="handoverSupport" rows={3} maxLength={1000} placeholder={w.handoverPh} /></label>
        <fieldset className="checks">
          <legend>{w.documents}</legend>
          <p className="muted hint">{w.documentsHint}</p>
          <div className="checks-grid">
            {opts(DOCUMENT_TYPES).map((o) => (
              <label key={o.value} className="check"><input type="checkbox" name="documents" value={o.value} /> {o.label}</label>
            ))}
          </div>
        </fieldset>
        <label className="check"><input type="checkbox" name="visaEligible" /> {t.visa}</label>
      </fieldset>

      {/* Krok 5: zdjęcia */}
      <fieldset data-step={STEP.photos} hidden={step !== STEP.photos}>
        <legend><h2 ref={step === STEP.photos ? headingRef : undefined} tabIndex={-1}>{w.photosHead}</h2></legend>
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

      {/* Krok 6: kontakt i wysyłka */}
      <fieldset data-step={STEP.contact} hidden={step !== STEP.contact}>
        <legend><h2 ref={step === STEP.contact ? headingRef : undefined} tabIndex={-1}>{w.contactHead}</h2></legend>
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
