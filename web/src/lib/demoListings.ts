import { slugify } from './options'

/** Polskie tytuły przykładowych ofert z src/scripts/demoData.ts. Nowa przykładowa oferta = dopisać tytuł tutaj. */
export const DEMO_TITLES = [
  'Rodzinna kawiarnia z tarasem na starówce Lizbony',
  'Serwis i wypożyczalnia rowerów nad Dunajem',
  'Butikowy pensjonat (8 pokoi) w regionie Walencji',
  'Warsztat samochodowy z dwoma stanowiskami',
] as const

const demoSlugs = new Set(DEMO_TITLES.map((t) => slugify(t)))

/**
 * Czy to przykładowa oferta: takich nie pokazujemy w Google (decyzja właściciela, 30.12.2026).
 * Rozpoznajemy po adresie (tytuł + numer oferty), bo nie zmienia się przy edycji tytułu w panelu.
 */
export const isDemoListing = (slug: string | null | undefined): boolean => demoSlugs.has((slug ?? '').replace(/-mi-[a-z0-9]+$/, ''))
