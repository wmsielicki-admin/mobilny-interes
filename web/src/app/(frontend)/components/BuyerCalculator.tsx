'use client'

import { ArrowRight, BadgeCheck, Calculator, Check, Lightbulb, MapPin, Plus, TrendingUp, X } from 'lucide-react'
import Link from 'next/link'
import { startTransition, useActionState, useEffect, useMemo, useRef, useState, useTransition } from 'react'

import { buyerPlan, type BuyerInput, type Experience, type Involvement } from '@/lib/buyerCalc'
import { countryName, countryOptions } from '@/lib/countries'
import { dict, href, intlLocale, type Locale } from '@/lib/i18n'
import { INDUSTRIES, industryImage } from '@/lib/options'
import { matchBuyerAction, saveBuyerLeadAction, type BuyerResult, type FormState } from '../actions'
import { MarketingCheckbox, PrivacyNotice } from './LegalBits'

type Opt = { value: string; label: { pl: string; en: string } }

const digits = (v: string) => {
  const d = v.replace(/[^0-9]/g, '')
  return d ? Number(d) : 0
}

/**
 * Kalkulator kupującego w 4 krokach: budżet, czego szukasz, plany, wynik.
 * Budżet liczy się na żywo w panelu obok; dopasowane oferty liczy serwer (aktualne ceny i kursy NBP).
 */
export function BuyerCalculator({ locale, experience, involvement, timeline }: { locale: Locale; experience: Opt[]; involvement: Opt[]; timeline: Opt[] }) {
  const D = dict(locale)
  const c = D.calc
  const currency = locale === 'pl' ? 'PLN' : 'EUR'
  const presets = locale === 'pl' ? [200_000, 500_000, 1_000_000, 2_000_000] : [50_000, 100_000, 250_000, 500_000]
  const [step, setStep] = useState(0)
  const [capital, setCapital] = useState(locale === 'pl' ? 500_000 : 120_000)
  const [financing, setFinancing] = useState('0.3')
  const [income, setIncome] = useState(locale === 'pl' ? 15_000 : 4_000)
  const [industries, setIndustries] = useState<string[]>([])
  const [countries, setCountries] = useState<string[]>(locale === 'pl' ? [] : [])
  const [exp, setExp] = useState<Experience>('some')
  const [inv, setInv] = useState<Involvement>('operator')
  const [result, setResult] = useState<BuyerResult | null>(null)
  const [loading, startLoading] = useTransition()
  const [lead, leadAction, sending] = useActionState(saveBuyerLeadAction, {} as FormState)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)

  const input: BuyerInput = useMemo(
    () => ({ capital, financing: Number(financing), income, industries, countries, experience: exp, involvement: inv }),
    [capital, financing, income, industries, countries, exp, inv],
  )
  const plan = buyerPlan(input)
  const fmt = useMemo(() => new Intl.NumberFormat(intlLocale(locale), { style: 'currency', currency, maximumFractionDigits: 0 }), [locale, currency])
  const num = useMemo(() => new Intl.NumberFormat(intlLocale(locale)), [locale])

  // Wynik: dopasowanie ofert po wejściu na ostatni krok i po każdej zmianie kryteriów
  useEffect(() => {
    if (step !== 3) return
    startLoading(async () => {
      const r = await matchBuyerAction(input, locale)
      setResult(r)
    })
  }, [step, input, locale])

  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    headingRef.current?.focus({ preventScroll: true })
    rootRef.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [step])

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
  const { top, all } = countryOptions(locale)
  const why = c.why[step]
  const industryLabel = (v: string) => INDUSTRIES.find((o) => o.value === v)?.label[locale] ?? v

  return (
    <div className="wizard-shell" ref={rootRef}>
      <div className="form wizard calc">
        <ol className="wizard-steps steps-4" aria-label={`${step + 1} / ${c.steps.length}`}>
          {c.steps.map((label, i) => (
            <li key={label} className={i === step ? 'current' : i < step ? 'done' : undefined} aria-current={i === step ? 'step' : undefined}>
              {i < step ? (
                <button type="button" className="step-btn" onClick={() => setStep(i)}>
                  <span className="dot" aria-hidden><Check size={14} /></span><span className="label">{label}</span>
                </button>
              ) : (
                <><span className="dot" aria-hidden>{i + 1}</span><span className="label">{label}</span></>
              )}
            </li>
          ))}
        </ol>

        {step === 0 && (
          <fieldset>
            <legend><h2 ref={headingRef} tabIndex={-1}>{c.budgetHead}</h2></legend>
            <label>{c.capital}
              <span className="input-money">
                <input inputMode="numeric" value={capital ? num.format(capital) : ''} onChange={(e) => setCapital(digits(e.target.value))} aria-describedby="cap-hint" />
                <span aria-hidden>{currency === 'PLN' ? 'zł' : '€'}</span>
              </span>
            </label>
            <div className="chips" role="group" aria-label={c.capital}>
              {presets.map((p) => (
                <button key={p} type="button" className={`chip${capital === p ? ' on' : ''}`} aria-pressed={capital === p} onClick={() => setCapital(p)}>{fmt.format(p)}</button>
              ))}
            </div>
            <p className="muted hint" id="cap-hint">{c.capitalHint}</p>
            <fieldset className="checks">
              <legend>{c.financing}</legend>
              <div className="segmented">
                {c.financingOpts.map(([v, l]) => (
                  <label key={v} className={financing === v ? 'on' : undefined}>
                    <input type="radio" name="financing" value={v} checked={financing === v} onChange={() => setFinancing(v)} /> {l}
                  </label>
                ))}
              </div>
            </fieldset>
            <label>{c.income}
              <span className="input-money">
                <input inputMode="numeric" value={income ? num.format(income) : ''} onChange={(e) => setIncome(digits(e.target.value))} aria-describedby="inc-hint" />
                <span aria-hidden>{currency === 'PLN' ? 'zł' : '€'}</span>
              </span>
            </label>
            <p className="muted hint" id="inc-hint">{c.incomeHint}</p>
          </fieldset>
        )}

        {step === 1 && (
          <fieldset>
            <legend><h2 ref={headingRef} tabIndex={-1}>{c.searchHead}</h2></legend>
            <fieldset className="checks">
              <legend>{c.industries}</legend>
              <p className="muted hint">{c.industriesHint}</p>
              <div className="chips">
                {INDUSTRIES.map((o) => (
                  <button key={o.value} type="button" className={`chip${industries.includes(o.value) ? ' on' : ''}`} aria-pressed={industries.includes(o.value)} onClick={() => setIndustries(toggle(industries, o.value))}>
                    {industries.includes(o.value) && <Check size={14} aria-hidden />} {o.label[locale]}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="checks">
              <legend>{c.countries}</legend>
              <p className="muted hint">{c.countriesHint}</p>
              <div className="chips">
                {countries.map((code) => (
                  <button key={code} type="button" className="chip on" onClick={() => setCountries(countries.filter((x) => x !== code))} aria-label={`${countryName(code, locale)}: ${D.wizard.photosRemove}`}>
                    {countryName(code, locale)} <X size={14} aria-hidden />
                  </button>
                ))}
              </div>
              <label className="visually-hidden" htmlFor="add-country">{c.addCountry}</label>
              <select id="add-country" value="" onChange={(e) => e.target.value && setCountries(countries.includes(e.target.value) ? countries : [...countries, e.target.value])}>
                <option value="">{c.addCountry}</option>
                <optgroup label="—">{top.map((o) => <option key={`t-${o.value}`} value={o.value}>{o.label}</option>)}</optgroup>
                <optgroup label="A–Z">{all.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</optgroup>
              </select>
            </fieldset>
          </fieldset>
        )}

        {step === 2 && (
          <fieldset>
            <legend><h2 ref={headingRef} tabIndex={-1}>{c.planHead}</h2></legend>
            <fieldset className="checks">
              <legend>{c.experience}</legend>
              <div className="segmented">
                {experience.map((o) => (
                  <label key={o.value} className={exp === o.value ? 'on' : undefined}>
                    <input type="radio" name="experience" checked={exp === o.value} onChange={() => setExp(o.value as Experience)} /> {o.label[locale]}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="checks">
              <legend>{c.involvement}</legend>
              <div className="segmented">
                {involvement.map((o) => (
                  <label key={o.value} className={inv === o.value ? 'on' : undefined}>
                    <input type="radio" name="involvement" checked={inv === o.value} onChange={() => setInv(o.value as Involvement)} /> {o.label[locale]}
                  </label>
                ))}
              </div>
            </fieldset>
          </fieldset>
        )}

        {step === 3 && (
          <div className="calc-result">
            <h2 ref={headingRef} tabIndex={-1}>{c.resultHead}</h2>
            <div className="result-hero">
              <div>
                <span>{c.maxPrice}</span>
                <strong>{fmt.format(plan.maxPrice)}</strong>
                <small>{c.maxPriceHint}</small>
              </div>
              <div>
                <span>{c.minProfit}</span>
                <strong>{fmt.format(plan.minProfit)}</strong>
                <small>{c.minProfitHint}</small>
              </div>
            </div>
            <details className="breakdown">
              <summary>{c.breakdown}</summary>
              <dl className="facts">
                <div><dt>{c.own}</dt><dd>{fmt.format(plan.ownForPrice)}</dd></div>
                <div><dt>{c.loan}</dt><dd>{fmt.format(plan.loan)}</dd></div>
                <div><dt>{c.costs}</dt><dd>{fmt.format(plan.costs)}</dd></div>
                <div><dt>{c.reserve}</dt><dd>{fmt.format(plan.reserve)}</dd></div>
                <div><dt>{c.loanYearly}</dt><dd>{fmt.format(plan.loanYearly)}</dd></div>
              </dl>
              <p className="muted hint">{c.assumptions}</p>
            </details>

            <h3>{c.matchesHead(result?.total ?? 0)}</h3>
            <div aria-live="polite" aria-busy={loading}>
              {result && result.matches.length === 0 && <p className="empty">{c.noMatches}</p>}
              {result && result.matches.length > 0 && (
                <ul className="match-list">
                  {result.matches.map((m) => (
                    <li key={m.id}>
                      <Link href={href(locale, `/listings/${m.slug}`)} className="match">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={m.image} alt="" width={160} height={110} loading="lazy" onError={(e) => { e.currentTarget.src = industryImage(m.industry) }} />
                        <span className="match-body">
                          <span className="match-score">{c.match(m.score)}</span>
                          <strong>{m.title}</strong>
                          <span className="meta"><MapPin size={14} aria-hidden /> {m.place}</span>
                          <span className="match-nums">
                            <b>{m.price !== null ? fmt.format(m.price) : c.priceOnRequest}</b>
                            {m.profit !== null && <span><TrendingUp size={14} aria-hidden /> {c.profit} {fmt.format(m.profit)}</span>}
                          </span>
                          <span className="tags">{m.reasons.map((r) => <span key={r}>{r === 'verified' && <BadgeCheck size={12} aria-hidden />} {c.reasons[r]}</span>)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <Link className="button secondary" href={href(locale, `/listings?maxPrice=${plan.maxPrice}${industries.length === 1 ? `&industry=${industries[0]}` : ''}${countries.length === 1 ? `&country=${countries[0]}` : ''}`)}>
                {c.seeAll} <ArrowRight size={16} aria-hidden />
              </Link>
            </div>

            <section className="box lead-box">
              <h3>{c.leadHead}</h3>
              {lead.ok ? (
                <p className="alert ok" role="status">{c.thanks}</p>
              ) : (
                <form
                  className="form"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const fd = new FormData(e.currentTarget)
                    startTransition(() => leadAction(fd))
                  }}
                >
                  <p className="muted">{c.leadLead}</p>
                  {lead.error && <p className="alert error" role="alert">{D.forms.errors[lead.error]}</p>}
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="input" value={JSON.stringify(input)} />
                  <input type="text" name="website" tabIndex={-1} autoComplete="off" className="visually-hidden" aria-hidden />
                  <div className="grid3">
                    <label>{c.name} *<input name="name" required autoComplete="name" /></label>
                    <label>{c.email} *<input name="email" type="email" required autoComplete="email" /></label>
                    <label>{c.phone}<input name="phone" type="tel" autoComplete="tel" /></label>
                  </div>
                  <div className="grid3">
                    <label>{c.timeline}<select name="timeline" defaultValue="3_6">{timeline.map((o) => <option key={o.value} value={o.value}>{o.label[locale]}</option>)}</select></label>
                    <label>{c.region}<input name="region" /></label>
                  </div>
                  <label className="check"><input type="checkbox" name="relocating" /> {c.relocating}</label>
                  <label>{c.message}<textarea name="message" rows={3} maxLength={2000} /></label>
                  <MarketingCheckbox locale={locale} variant="calculator" />
                  <PrivacyNotice locale={locale} />
                  <button type="submit" className="button primary-dark" disabled={sending}>{sending ? c.sending : c.send}</button>
                </form>
              )}
            </section>
          </div>
        )}

        <div className="wizard-nav">
          {step > 0 && <button type="button" className="button secondary" onClick={() => setStep(step - 1)}>{c.back}</button>}
          {step < 3 && (
            <button type="button" className="button primary-dark" onClick={() => setStep(step + 1)} disabled={step === 0 && capital <= 0}>
              {step === 2 ? c.seeResult : c.next}
            </button>
          )}
        </div>
      </div>

      <aside className="wizard-aside" aria-label={c.summaryHead}>
        <section className="meter-card level-2">
          <div className="meter-head">
            <h2><Calculator size={18} aria-hidden /> {c.summaryHead}</h2>
          </div>
          <dl className="live-plan">
            <div><dt>{c.maxPrice}</dt><dd>{fmt.format(plan.maxPrice)}</dd></div>
            <div><dt>{c.minProfit}</dt><dd>{fmt.format(plan.minProfit)}</dd></div>
          </dl>
          {(industries.length > 0 || countries.length > 0) && (
            <p className="live-tags">{[...industries.map(industryLabel), ...countries.map((x) => countryName(x, locale))].join(' · ')}</p>
          )}
        </section>
        <section className="tip-card">
          <h2><Lightbulb size={18} aria-hidden /> {D.wizard.whyTitle}</h2>
          <p>{why.lead}</p>
          <ul>{why.points.map((p) => <li key={p}><Plus size={16} aria-hidden /> <span>{p}</span></li>)}</ul>
        </section>
      </aside>
    </div>
  )
}
