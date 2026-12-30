'use client'

import { BadgeCheck, CalendarDays, Check, ImagePlus, Lightbulb, MapPin, RotateCcw, Save, Users, X } from 'lucide-react'
import { startTransition, useActionState, useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { countryName } from '@/lib/countries'
import { MAX_PHOTOS, MIN_DESCRIPTION, MIN_PHOTOS, completenessDetail, isValidRegistration } from '@/lib/completeness'
import { dict, intlLocale, type Locale } from '@/lib/i18n'
import { CUISINE_OPTIONS, KIND_OPTIONS } from '@/lib/area/catalog'
import { areaDict } from '@/lib/i18nArea'
import { DEAL_TYPES, DOCUMENT_TYPES, LEGAL_FORMS, PREMISES_TYPES, industryImage } from '@/lib/options'
import { createListingAction, type FormState } from '../actions'
import { CountrySelect } from './CountrySelect'
import { SellTermsNote } from './LegalBits'

type Opt = { value: string; label: string }
type Values = Record<string, string | string[]>

export const MAX_PHOTO_BYTES = 8 * 1024 * 1024
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const STEP = { company: 0, finance: 1, costs: 2, handover: 3, photos: 4, contact: 5 } as const
const THIS_YEAR = new Date().getFullYear()
/** Trzy ostatnie pełne lata, od najnowszego. */
const HISTORY_YEARS = [THIS_YEAR - 1, THIS_YEAR - 2, THIS_YEAR - 3]
const DRAFT_KEY = 'mi-sell-draft-v1'

/** Zdjęcia większe niż ~2000 px albo 1,5 MB zmniejszamy w przeglądarce (WebP), żeby wysyłka była szybka. */
async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height))
    if (scale === 1 && file.size < 1.5 * 1024 * 1024) return file
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bmp.width * scale)
    canvas.height = Math.round(bmp.height * scale)
    canvas.getContext('2d')?.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', 0.85))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.webp', { type: 'image/webp' })
  } catch {
    return file
  }
}

const formValues = (form: HTMLFormElement): Values => {
  const out: Values = {}
  for (const [k, v] of new FormData(form).entries()) {
    if (typeof v !== 'string') continue
    if (k === 'documents') out[k] = [...((out[k] as string[]) ?? []), v]
    else out[k] = v
  }
  return out
}

const n = (v: string | string[] | undefined) => {
  if (typeof v !== 'string') return undefined
  const d = v.replace(/[^0-9]/g, '')
  if (!d) return undefined
  return v.trim().startsWith('-') ? -Number(d) : Number(d)
}
const s = (v: string | string[] | undefined) => (typeof v === 'string' ? v.trim() : '')

/**
 * Kreator ogłoszenia w 6 krokach, prowadzony jak rozmowa z doradcą:
 * przy każdym kroku podpowiedź „dlaczego to ważne”, obok podgląd oferty i wskaźnik kompletności na żywo.
 * Wszystkie pola są w jednym formularzu (kroki tylko się ukrywają), wersja robocza zapisuje się w przeglądarce.
 */
export function SellWizard({ industries, reasons, currencies, locale, showArea }: { industries: Opt[]; reasons: Opt[]; currencies: string[]; locale: Locale; showArea: boolean }) {
  const D = dict(locale)
  const t = D.forms
  const w = D.wizard
  const [state, action, pending] = useActionState(createListingAction, {} as FormState)
  const [step, setStep] = useState<number>(STEP.company)
  const [maxStep, setMaxStep] = useState<number>(STEP.company)
  const [stepError, setStepError] = useState<string | null>(null)
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([])
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [values, setValues] = useState<Values>({})
  const [draftNote, setDraftNote] = useState<'restored' | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const total = w.steps.length
  const opts = (list: { value: string; label: { pl: string; en: string } }[]) => list.map((o) => ({ value: o.value, label: o.label[locale] }))

  const sync = useCallback(() => {
    if (!formRef.current) return
    const v = formValues(formRef.current)
    setValues(v)
    try {
      const { locale: _l, consent: _c, ...draft } = v
      void _l
      void _c
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
    } catch {
      /* tryb prywatny: bez wersji roboczej */
    }
  }, [])

  // Wersja robocza: przywracamy wpisane wcześniej wartości (bez zdjęć i zgody)
  useEffect(() => {
    const form = formRef.current
    if (!form) return
    let draft: Values | null = null
    try {
      draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null')
    } catch {
      draft = null
    }
    const restored = Boolean(draft && Object.values(draft).some((v) => (Array.isArray(v) ? v.length : v)))
    if (draft && restored) {
      for (const [k, v] of Object.entries(draft)) {
        form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(`[name="${k}"]`).forEach((el) => {
          if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = Array.isArray(v) ? v.includes(el.value) : v === 'on'
          else if (el instanceof HTMLInputElement && el.type === 'file') return
          else if (typeof v === 'string') el.value = v
        })
      }
    }
    // Jednorazowe odczytanie formularza po montażu (wartości domyślne lub przywrócone)
    const v = formValues(form)
    setValues(v)
    if (restored) setDraftNote('restored')
  }, [])

  const clearDraft = () => {
    try {
      localStorage.removeItem(DRAFT_KEY)
    } catch {
      /* nic */
    }
    formRef.current?.reset()
    photos.forEach((p) => URL.revokeObjectURL(p.url))
    setPhotos([])
    setDraftNote(null)
    setStep(STEP.company)
    setMaxStep(STEP.company)
    setStepError(null)
    if (formRef.current) setValues(formValues(formRef.current))
  }

  // Po zmianie kroku przenosimy fokus na nagłówek (czytniki ekranu, klawiatura)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    headingRef.current?.focus({ preventScroll: true })
    formRef.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [step])

  // Błąd z serwera: wracamy do kroku, którego dotyczy (aktualizacja w trakcie renderu, wzorzec Reacta)
  const [seenState, setSeenState] = useState(state)
  if (state !== seenState) {
    setSeenState(state)
    const back: Partial<Record<NonNullable<FormState['error']>, number>> = {
      listingFields: STEP.company, descriptionShort: STEP.company, financeFields: STEP.finance, premisesField: STEP.costs,
      photos: STEP.photos, photosMin: STEP.photos, contactFields: STEP.contact, registration: STEP.contact,
    }
    if (state.error && back[state.error] !== undefined) setStep(back[state.error]!)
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

  const country = s(values.country)
  const priceOnRequest = values.priceOnRequest === 'on'
  const premises = s(values.premisesType)
  const descLen = s(values.description).length

  const validStep = () => {
    const section = formRef.current?.querySelector<HTMLElement>(`[data-step="${step}"]`)
    const fields = section ? Array.from(section.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea')) : []
    // NIP sprawdzamy sumą kontrolną (tylko Polska), inne numery formatem
    const reg = section?.querySelector<HTMLInputElement>('input[name="registrationNumber"]')
    if (reg) reg.setCustomValidity(reg.value && !isValidRegistration(reg.value, country) ? w.regNumberInvalid : '')
    const invalid = fields.find((f) => !f.checkValidity())
    if (invalid) {
      setStepError(invalid === reg && reg.value ? w.regNumberInvalid : invalid.name === 'description' && invalid.value ? t.errors.descriptionShort : w.required)
      invalid.reportValidity()
      invalid.focus()
      return false
    }
    if (step === STEP.photos && photos.length < MIN_PHOTOS) {
      setStepError(t.errors.photosMin)
      return false
    }
    setStepError(null)
    return true
  }

  const addPhotos = async (list: FileList | null) => {
    if (!list) return
    setPhotoError(null)
    setPhotoBusy(true)
    const next = [...photos]
    for (const f of Array.from(list)) {
      if (!PHOTO_TYPES.includes(f.type)) {
        setPhotoError(w.photosWrongType(f.name))
        continue
      }
      if (next.length >= MAX_PHOTOS) {
        setPhotoError(w.photosTooMany)
        break
      }
      const small = await shrink(f)
      if (small.size > MAX_PHOTO_BYTES) {
        setPhotoError(w.photosTooBig(f.name))
        continue
      }
      next.push({ file: small, url: URL.createObjectURL(small) })
    }
    setPhotos(next)
    setPhotoBusy(false)
    if (next.length >= MIN_PHOTOS) setStepError(null)
  }

  const go = (to: number) => {
    if (to > step && !validStep()) return
    setStepError(null)
    setStep(to)
    setMaxStep((m) => Math.max(m, to))
  }

  // Kompletność i podgląd liczone na żywo z formularza
  const history = HISTORY_YEARS.map((y) => ({ year: y, revenue: n(values[`rev_${y}`]), profit: n(values[`prof_${y}`]) }))
  const { score, missing } = completenessDetail({
    title: s(values.title),
    summary: s(values.summary),
    description: s(values.description),
    imageCount: photos.length,
    city: s(values.city),
    askingPrice: n(values.askingPrice),
    priceOnRequest,
    financialHistory: history,
    employees: n(values.employees),
    employeeCostsMonthly: n(values.employeeCostsMonthly),
    rentMonthly: n(values.rentMonthly),
    utilitiesMonthly: n(values.utilitiesMonthly),
    otherCostsMonthly: n(values.otherCostsMonthly),
    yearFounded: n(values.yearFounded),
    legalForm: s(values.legalForm),
    dealType: s(values.dealType),
    premisesType: premises,
    premisesArea: n(values.premisesArea),
    equipment: s(values.equipment),
    customerBase: s(values.customerBase),
    reasonForSale: s(values.reasonForSale),
    handoverWeeks: n(values.handoverWeeks),
    documents: (values.documents as string[]) ?? [],
  })
  const level = score >= 90 ? 3 : score >= 70 ? 2 : score >= 40 ? 1 : 0
  const currency = s(values.currency) || (locale === 'pl' ? 'PLN' : 'EUR')
  const fmt = useMemo(() => {
    try {
      return new Intl.NumberFormat(intlLocale(locale), { style: 'currency', currency, maximumFractionDigits: 0 })
    } catch {
      return new Intl.NumberFormat(intlLocale(locale))
    }
  }, [locale, currency])
  const price = n(values.askingPrice)
  const latest = history[0]
  const margin = latest.revenue && latest.profit !== undefined ? Math.round((latest.profit / latest.revenue) * 100) : null
  const founded = n(values.yearFounded)
  const years = founded && founded <= THIS_YEAR && founded > 1800 ? THIS_YEAR - founded : null
  const employees = n(values.employees)
  const industryLabel = industries.find((o) => o.value === values.industry)?.label
  const place = [s(values.city), country ? countryName(country, locale) : ''].filter(Boolean).join(', ')
  const cover = photos[0]?.url ?? industryImage(s(values.industry) || 'services')
  const tip = w.tips[step]
  const areaText = areaDict(locale)

  const serverError = state.error ? t.errors[state.error] : null

  return (
    <div className="wizard-shell">
      {/* Wysyłka przez onSubmit (bez automatycznego czyszczenia formularza przez Reacta),
          żeby po błędzie z serwera nic z wpisanych danych nie zginęło */}
      <form
        ref={formRef}
        className="form wizard"
        noValidate
        encType="multipart/form-data"
        onInput={sync}
        onChange={sync}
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
          {w.steps.map((label, i) => {
            const visited = i <= maxStep
            const content = (
              <>
                <span className="dot" aria-hidden>{visited && i !== step ? <Check size={14} /> : i + 1}</span>
                <span className="label">{label}</span>
              </>
            )
            return (
              <li key={label} className={i === step ? 'current' : visited ? 'done' : undefined} aria-current={i === step ? 'step' : undefined}>
                {visited && i !== step ? (
                  <button type="button" className="step-btn" onClick={() => go(i)}>{content}</button>
                ) : content}
              </li>
            )
          })}
        </ol>
        <div className="wizard-meta">
          <p className="muted step-count">{w.stepOf(step + 1, total)}</p>
          <p className="draft-note muted">
            <Save size={14} aria-hidden /> <span>{draftNote === 'restored' ? w.draftRestored : w.draftSaved}</span>
            <button type="button" className="link-btn" onClick={clearDraft}><RotateCcw size={14} aria-hidden /> {w.draftClear}</button>
          </p>
        </div>

        <div className={`meter-mini level-${level}`} aria-hidden>
          <span>{w.meterTitle}</span>
          <span className="bar"><span style={{ width: `${score}%` }} /></span>
          <strong>{score}%</strong>
        </div>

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
            <label>{t.city} *<input name="city" required /></label>
          </div>
          {showArea && <>
            <h3 className="wizard-sub">{areaText.wizard.head}</h3>
            <p className="muted hint">{areaText.wizard.lead}</p>
            <div className="grid3">
              <label>{areaText.wizard.kind}<select name="businessKind" defaultValue="">
                <option value="">{t.choose}</option>
                {opts(KIND_OPTIONS).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select></label>
              {values.industry === 'hospitality' && (
                <label>{areaText.wizard.cuisine}<select name="cuisine" defaultValue={s(values.cuisine)}>
                  <option value="">{t.choose}</option>
                  {opts(CUISINE_OPTIONS).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select></label>
              )}
              <label>{areaText.wizard.address}<input name="address" maxLength={200} autoComplete="off" aria-describedby="address-hint" /></label>
            </div>
            <p className="muted hint" id="address-hint">{areaText.wizard.addressHint}</p>
            <label className="check"><input type="checkbox" name="showExact" /> {areaText.wizard.exact}</label>
          </>}
          <div className="grid3">
            <label>{w.legalForm}<select name="legalForm" defaultValue="">
              <option value="">{t.choose}</option>
              {opts(LEGAL_FORMS).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select></label>
            <label>{t.founded} *<input name="yearFounded" required inputMode="numeric" pattern="(18|19|20)[0-9]{2}" placeholder={String(THIS_YEAR - 10)} /></label>
          </div>
          <label>{t.summary}<textarea name="summary" rows={2} maxLength={300} aria-describedby="summary-hint" /></label>
          <p className="muted hint" id="summary-hint">{w.summaryHint}</p>
          <label>{w.description} *<textarea name="description" required minLength={MIN_DESCRIPTION} rows={8} maxLength={6000} placeholder={w.descriptionPh} aria-describedby="desc-count" /></label>
          <p className={`hint counter${descLen >= MIN_DESCRIPTION ? ' ok' : ''}`} id="desc-count" aria-live="polite">{w.descCount(descLen, MIN_DESCRIPTION)}</p>
        </fieldset>

        {/* Krok 2: finanse */}
        <fieldset data-step={STEP.finance} hidden={step !== STEP.finance}>
          <legend><h2 ref={step === STEP.finance ? headingRef : undefined} tabIndex={-1}>{w.financeHead}</h2></legend>
          <p className="muted">{w.financeLead}</p>
          <div className="grid3">
            <label>{t.askingPrice}{priceOnRequest ? '' : ' *'}<input name="askingPrice" required={!priceOnRequest} inputMode="numeric" pattern="[0-9 .,]*" /></label>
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
            {HISTORY_YEARS.map((y, i) => (
              <div key={y} className="history-row">
                <span className="history-year">{y}</span>
                <label>{w.historyRevenue(y)}{i === 0 ? ' *' : ''}<input name={`rev_${y}`} required={i === 0} inputMode="numeric" pattern="[0-9 .,]*" /></label>
                <label>{w.historyProfit(y)}{i === 0 ? ' *' : ''}<input name={`prof_${y}`} required={i === 0} inputMode="numeric" pattern="-?[0-9 .,]*" /></label>
              </div>
            ))}
          </div>

          <div className="grid3">
            <label>{t.employees} *<input name="employees" required inputMode="numeric" pattern="[0-9]*" /></label>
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
            <label>{w.premises} *<select name="premisesType" required defaultValue="">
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
          <div className="photo-meter" aria-live="polite">
            <span className="bar"><span style={{ width: `${Math.min(100, (photos.length / MIN_PHOTOS) * 100)}%` }} /></span>
            <span className={photos.length >= MIN_PHOTOS ? 'ok' : undefined}>{w.photosMin(photos.length, MIN_PHOTOS)}</span>
          </div>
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
            <label className="photo-pick" aria-busy={photoBusy}>
              <input type="file" accept={PHOTO_TYPES.join(',')} multiple className="visually-hidden" onChange={(e) => { void addPhotos(e.target.files); e.target.value = '' }} />
              <ImagePlus size={20} aria-hidden /> {w.photosPick} ({photos.length}/{MAX_PHOTOS})
            </label>
          )}
          <p className="muted hint">{w.photosResize}</p>
        </fieldset>

        {/* Krok 6: kontakt i wysyłka */}
        <fieldset data-step={STEP.contact} hidden={step !== STEP.contact}>
          <legend><h2 ref={step === STEP.contact ? headingRef : undefined} tabIndex={-1}>{w.contactHead}</h2></legend>
          <p className="muted">{w.contactLead}</p>
          <div className="grid3">
            <label>{w.businessName}<input name="businessName" autoComplete="organization" /></label>
            <label>{w.regNumber} *<input name="registrationNumber" required maxLength={30} aria-describedby="reg-hint" onInput={(e) => e.currentTarget.setCustomValidity('')} /></label>
            <label>{w.phone} *<input name="contactPhone" required minLength={7} autoComplete="tel" type="tel" /></label>
          </div>
          <p className="muted hint" id="reg-hint">{w.regNumberHint}</p>
          <label className="check"><input type="checkbox" name="consent" required /> {w.consent} *</label>
          <p className="muted">{w.reviewNote}</p>
          <SellTermsNote locale={locale} />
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

      {/* Panel doradcy: kompletność, podgląd oferty, podpowiedzi do kroku */}
      <aside className="wizard-aside" aria-label={w.previewTitle}>
        <section className={`meter-card level-${level}`}>
          <div className="meter-head">
            <h2>{w.meterTitle}</h2>
            <strong>{score}%</strong>
          </div>
          <div className="meter-bar" role="progressbar" aria-valuenow={score} aria-valuemin={0} aria-valuemax={100} aria-label={w.meterTitle}>
            <span style={{ width: `${score}%` }} />
          </div>
          <p>{w.meterLevels[level]}</p>
          {missing.length > 0 && (
            <>
              <h3>{w.meterNext}</h3>
              <ul>{missing.slice(0, 3).map((k) => <li key={k}>{w.missing[k]}</li>)}</ul>
            </>
          )}
        </section>

        <section className="tip-card">
          <h2><Lightbulb size={18} aria-hidden /> {w.whyTitle}</h2>
          <p>{tip.lead}</p>
          <ul>{tip.points.map((p) => <li key={p}><BadgeCheck size={16} aria-hidden /> <span>{p}</span></li>)}</ul>
        </section>

        <section className="preview-card">
          <h2>{w.previewTitle}</h2>
          <div className="card">
            <div className="card-img">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={cover} alt="" width={800} height={500} />
            </div>
            <div className="card-body">
              <div className="meta"><MapPin aria-hidden size={14} /> {place || w.previewPlacePh}</div>
              <h3>{s(values.title) || w.previewTitlePh}</h3>
              <div className="price">{priceOnRequest ? D.listings.priceOnRequest : price ? fmt.format(price) : '–'}</div>
              <dl className="preview-facts">
                <div><dt>{w.previewProfit} {latest.year}</dt><dd>{latest.profit !== undefined ? fmt.format(latest.profit) : '–'}</dd></div>
                <div><dt>{w.previewMargin}</dt><dd>{margin !== null ? `${margin}%` : '–'}</dd></div>
              </dl>
              <div className="tags">
                {industryLabel && <span>{industryLabel}</span>}
                {years !== null && <span><CalendarDays size={12} aria-hidden /> {D.listing.yearsN(years)}</span>}
                {employees !== undefined && <span><Users size={12} aria-hidden /> {D.listing.employeesN(employees)}</span>}
              </div>
            </div>
          </div>
        </section>
      </aside>
    </div>
  )
}
