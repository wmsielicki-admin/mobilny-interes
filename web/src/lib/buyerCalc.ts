// Kalkulator kupującego: ile firmy możesz kupić i jakich ofert szukać.
// Proste, jawne założenia (pokazywane użytkownikowi), wszystko w złotych.

export const TRANSACTION_COSTS = 0.05 // doradca, notariusz, podatki, badanie firmy: ok. 5% ceny
export const WORKING_CAPITAL = 0.15 // część własnych środków zostaje na start i pierwsze miesiące
export const LOAN_YEARS = 7
export const LOAN_RATE = 0.085 // orientacyjne oprocentowanie kredytu na zakup firmy

export type Experience = 'none' | 'some' | 'expert'
export type Involvement = 'operator' | 'part' | 'investor'

export type BuyerInput = {
  capital: number // własne środki (PLN)
  financing: number // udział finansowania zewnętrznego w cenie, 0–0.7
  income: number // oczekiwany dochód miesięczny dla kupującego (PLN)
  industries: string[]
  countries: string[]
  experience: Experience
  involvement: Involvement
}

export type BuyerPlan = {
  maxPrice: number // maksymalna cena firmy
  ownForPrice: number // własne środki zaangażowane w cenę
  loan: number // kwota kredytu przy maksymalnej cenie
  costs: number // koszty transakcji
  reserve: number // rezerwa na start
  loanYearly: number // roczna rata kredytu
  minProfit: number // minimalny roczny zysk firmy, żeby spłacać kredyt i dać oczekiwany dochód
}

/** Roczna rata kredytu annuitetowego. */
export const annuity = (amount: number, rate = LOAN_RATE, years = LOAN_YEARS) =>
  amount <= 0 ? 0 : (amount * rate) / (1 - Math.pow(1 + rate, -years))

export function buyerPlan(i: BuyerInput): BuyerPlan {
  const capital = Math.max(0, i.capital)
  const f = Math.min(0.7, Math.max(0, i.financing))
  const reserve = capital * WORKING_CAPITAL
  const available = capital - reserve
  // Własne środki pokrywają (1 − f) ceny i koszty transakcji
  const maxPrice = available / (1 - f + TRANSACTION_COSTS)
  const loan = maxPrice * f
  const costs = maxPrice * TRANSACTION_COSTS
  const loanYearly = annuity(loan)
  // Inwestor zatrudnia kierownika: firma musi zarobić też na jego pensję (ok. 30% więcej)
  const managerFactor = i.involvement === 'investor' ? 1.3 : 1
  const minProfit = i.income * 12 * managerFactor + loanYearly
  const round = (v: number) => Math.round(v / 1000) * 1000
  return {
    maxPrice: round(maxPrice),
    ownForPrice: round(maxPrice - loan),
    loan: round(loan),
    costs: round(costs),
    reserve: round(reserve),
    loanYearly: round(loanYearly),
    minProfit: round(minProfit),
  }
}

export type MatchReason = 'budget' | 'industry' | 'country' | 'profit' | 'handover' | 'verified'

export type MatchInput = {
  pricePln: number | null // cena w PLN (null = na zapytanie)
  profitPln: number | null
  industry?: string | null
  country?: string | null
  handoverWeeks?: number | null
  verified?: boolean | null
}

/** Dopasowanie oferty 0–100 i powody, dla których pasuje. Oferty wyraźnie ponad budżet odpadają (null). */
export function matchListing(l: MatchInput, i: BuyerInput, plan: BuyerPlan): { score: number; reasons: MatchReason[] } | null {
  const reasons: MatchReason[] = []
  let score = 0
  if (l.pricePln !== null) {
    if (l.pricePln > plan.maxPrice * 1.15) return null
    score += l.pricePln <= plan.maxPrice ? 35 : 20
    if (l.pricePln <= plan.maxPrice) reasons.push('budget')
  } else {
    score += 15
  }
  if (!i.industries.length) score += 15
  else if (l.industry && i.industries.includes(l.industry)) {
    score += 25
    reasons.push('industry')
  } else return null
  if (!i.countries.length) score += 10
  else if (l.country && i.countries.includes(l.country)) {
    score += 20
    reasons.push('country')
  } else return null
  if (l.profitPln !== null && plan.minProfit > 0) {
    const cover = l.profitPln / plan.minProfit
    score += Math.max(0, Math.min(1, cover)) * 15
    if (cover >= 1) reasons.push('profit')
  }
  if (i.experience === 'none' && (l.handoverWeeks ?? 0) >= 4) {
    score += 5
    reasons.push('handover')
  }
  if (l.verified) {
    score += 5
    reasons.push('verified')
  }
  return { score: Math.min(100, Math.round(score)), reasons }
}
