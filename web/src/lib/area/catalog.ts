/**
 * Słownik lokalnej konkurencji: jak rodzaje firm z ogłoszeń odpowiadają znacznikom OpenStreetMap.
 *
 * Żeby dodać nową branżę: dopisz rodzaje do TYPES, zbierz je w MARKETS i (opcjonalnie) ustaw
 * domyślny rynek dla branży ogłoszenia w INDUSTRY_MARKET. Reszta (zapytania, statystyki, mapa,
 * listy wyboru w kreatorze i panelu) bierze się z tych tabel. Pola businessKind i cuisine
 * w ogłoszeniu są listami wyboru, więc nowe wartości wymagają też migracji typów enum.
 */
type Label = { pl: string; en: string }
type Loc = 'pl' | 'en'

export type PlaceType = {
  id: string
  label: Label
  /** Znaczniki OSM: klucz i dopuszczalne wartości ('*' = dowolna). */
  tags: [key: string, values: string[]][]
  /** Słowa w tytule ogłoszenia (bez polskich znaków, małe litery), po których rozpoznajemy rodzaj. */
  words: RegExp
}

export const TYPES: PlaceType[] = [
  // Gastronomia
  { id: 'cafe', label: { pl: 'Kawiarnie i lodziarnie', en: 'Cafés and ice cream' }, tags: [['amenity', ['cafe', 'ice_cream']]], words: /kawiarni|\bcafe\b|coffee|lodziarni|herbaciarni|ice cream/ },
  { id: 'fast_food', label: { pl: 'Fast food i na wynos', en: 'Fast food and takeaway' }, tags: [['amenity', ['fast_food', 'food_court']]], words: /fast ?food|kebab|food ?truck|\bburger|na wynos|takeaway/ },
  { id: 'bar', label: { pl: 'Bary i puby', en: 'Bars and pubs' }, tags: [['amenity', ['bar', 'pub', 'biergarten', 'nightclub']]], words: /\bbar(u|em)?\b|\bpub(u|em)?\b|winiarni|klub nocny|nightclub|piwiarni/ },
  { id: 'bakery', label: { pl: 'Piekarnie i cukiernie', en: 'Bakeries and pastry shops' }, tags: [['shop', ['bakery', 'pastry', 'confectionery']]], words: /piekarni|cukierni|bakery|patisserie|pastry/ },
  { id: 'restaurant', label: { pl: 'Restauracje', en: 'Restaurants' }, tags: [['amenity', ['restaurant']]], words: /restaura|pizzeri|bistro|sushi|tapas|trattori|gospoda|karczm|tawern|jadlodajni/ },
  // Noclegi
  { id: 'hotel', label: { pl: 'Hotele', en: 'Hotels' }, tags: [['tourism', ['hotel', 'motel']]], words: /\bhotel|\bmotel/ },
  { id: 'guest_house', label: { pl: 'Pensjonaty', en: 'Guest houses' }, tags: [['tourism', ['guest_house']]], words: /pensjonat|guest ?house|b&b|agroturysty/ },
  { id: 'hostel', label: { pl: 'Hostele', en: 'Hostels' }, tags: [['tourism', ['hostel']]], words: /hostel/ },
  { id: 'apartment', label: { pl: 'Apartamenty i domki', en: 'Apartments and chalets' }, tags: [['tourism', ['apartment', 'chalet', 'camp_site']]], words: /apartament|domk(i|ow)|kemping|camping|holiday (home|let)/ },
  // Uroda i sport
  { id: 'hairdresser', label: { pl: 'Fryzjerzy i barberzy', en: 'Hairdressers and barbers' }, tags: [['shop', ['hairdresser']]], words: /fryzjer|barber|hairdress|hair salon/ },
  { id: 'beauty', label: { pl: 'Salony urody i masażu', en: 'Beauty and massage' }, tags: [['shop', ['beauty', 'massage', 'tattoo']], ['leisure', ['spa', 'sauna']]], words: /kosmety|salon urody|beauty|masaz|massage|paznokc|nail|tatuaz|\bspa\b/ },
  { id: 'fitness', label: { pl: 'Siłownie i fitness', en: 'Gyms and fitness' }, tags: [['leisure', ['fitness_centre']]], words: /silowni|fitness|\bgym\b|crossfit|joga|yoga/ },
  // Zdrowie
  { id: 'pharmacy', label: { pl: 'Apteki', en: 'Pharmacies' }, tags: [['amenity', ['pharmacy']]], words: /aptek|pharmacy/ },
  { id: 'dentist', label: { pl: 'Gabinety stomatologiczne', en: 'Dentists' }, tags: [['amenity', ['dentist']]], words: /stomatolog|dentyst|dentist|dental/ },
  { id: 'clinic', label: { pl: 'Przychodnie i lekarze', en: 'Clinics and doctors' }, tags: [['amenity', ['clinic', 'doctors']], ['healthcare', ['physiotherapist', 'clinic', 'doctor']]], words: /przychodni|klinik|clinic|gabinet lekar|fizjoterap|physio/ },
  { id: 'veterinary', label: { pl: 'Weterynarze', en: 'Vets' }, tags: [['amenity', ['veterinary']]], words: /weteryn|veterinar|\bvet\b/ },
  // Motoryzacja
  { id: 'car_repair', label: { pl: 'Warsztaty samochodowe', en: 'Car repair' }, tags: [['shop', ['car_repair', 'tyres', 'motorcycle_repair']]], words: /warsztat samoch|serwis samoch|wulkaniz|car repair|\bgarage\b|mechanik|tyre/ },
  { id: 'car_sales', label: { pl: 'Komisy, salony i części', en: 'Car dealers and parts' }, tags: [['shop', ['car', 'car_parts', 'motorcycle']]], words: /komis samoch|salon samoch|czesci samoch|car dealer|car parts/ },
  { id: 'car_wash', label: { pl: 'Myjnie', en: 'Car washes' }, tags: [['amenity', ['car_wash']]], words: /myjni|car wash/ },
  { id: 'car_rental', label: { pl: 'Wypożyczalnie samochodów', en: 'Car rental' }, tags: [['amenity', ['car_rental']]], words: /wypozyczalni\w* (samoch|aut)|car rental|rent a car/ },
  // Rowery
  { id: 'bicycle', label: { pl: 'Sklepy i serwisy rowerowe', en: 'Bike shops and repair' }, tags: [['shop', ['bicycle']]], words: /rower|bicycle|\bbike/ },
  { id: 'bicycle_rental', label: { pl: 'Wypożyczalnie i stacje rowerów', en: 'Bike rental and sharing' }, tags: [['amenity', ['bicycle_rental']]], words: /(?!)/ },
  // Handel
  { id: 'grocery', label: { pl: 'Sklepy spożywcze', en: 'Food shops' }, tags: [['shop', ['supermarket', 'convenience', 'greengrocer', 'butcher', 'deli', 'alcohol', 'beverages', 'seafood', 'cheese', 'health_food']]], words: /spozywcz|delikates|warzywni|grocery|convenience store|sklep monopol|miesny|butcher/ },
  { id: 'fashion', label: { pl: 'Odzież, obuwie, biżuteria', en: 'Clothes, shoes, jewellery' }, tags: [['shop', ['clothes', 'shoes', 'jewelry', 'bag', 'boutique', 'fashion_accessories', 'fabric']]], words: /odziez|\bbutik\b|obuwi|jubiler|bizuteri|clothes|clothing|fashion|jewel|shoe/ },
  { id: 'home', label: { pl: 'Dom, budowa, elektronika', en: 'Home, DIY, electronics' }, tags: [['shop', ['furniture', 'doityourself', 'hardware', 'electronics', 'interior_decoration', 'kitchen', 'houseware', 'paint', 'garden_centre', 'mobile_phone', 'computer']]], words: /meblow|budowlan|elektronik|furniture|hardware|electronics|ogrodnicz/ },
  { id: 'florist', label: { pl: 'Kwiaciarnie i upominki', en: 'Florists and gifts' }, tags: [['shop', ['florist', 'gift', 'books', 'stationery', 'toys', 'newsagent', 'kiosk']]], words: /kwiaciarni|upomink|ksiegarni|zabawk|florist|gift shop|bookshop|bookstore/ },
  // Usługi dla mieszkańców
  { id: 'laundry', label: { pl: 'Pralnie', en: 'Laundries' }, tags: [['shop', ['laundry', 'dry_cleaning']]], words: /pralni|laundr|dry clean/ },
  { id: 'tailor', label: { pl: 'Krawcy, szewcy, naprawy', en: 'Tailors, cobblers, repairs' }, tags: [['shop', ['tailor', 'shoe_repair', 'repair', 'locksmith']], ['craft', ['tailor', 'shoemaker', 'key_cutter', 'watchmaker']]], words: /krawiec|szewc|tailor|shoe repair/ },
  { id: 'print', label: { pl: 'Druk, foto, ksero', en: 'Print, photo, copy' }, tags: [['shop', ['copyshop', 'photo', 'printing']], ['craft', ['photographer', 'printer']]], words: /drukarni|fotograf|\bksero|print shop|photo studio/ },
  // Edukacja
  { id: 'kindergarten', label: { pl: 'Żłobki i przedszkola', en: 'Nurseries and kindergartens' }, tags: [['amenity', ['kindergarten', 'childcare']]], words: /przedszkol|zlobek|zlobk|kindergarten|nursery|childcare/ },
  { id: 'language_school', label: { pl: 'Szkoły językowe i kursy', en: 'Language schools and courses' }, tags: [['amenity', ['language_school', 'prep_school', 'music_school', 'dancing_school', 'training']]], words: /szkol\w* jezyk|language school|szkol\w* (tanca|muzycz)|korepetyc/ },
  { id: 'driving_school', label: { pl: 'Szkoły jazdy', en: 'Driving schools' }, tags: [['amenity', ['driving_school']]], words: /szkol\w* jazdy|nauk\w* jazdy|driving school/ },
  // Budownictwo i rzemiosło
  { id: 'carpenter', label: { pl: 'Stolarnie', en: 'Carpenters' }, tags: [['craft', ['carpenter', 'joiner', 'cabinet_maker']]], words: /stolar|carpent|joiner/ },
  { id: 'installer', label: { pl: 'Instalatorzy i elektrycy', en: 'Plumbers and electricians' }, tags: [['craft', ['electrician', 'plumber', 'hvac', 'gasfitter']]], words: /hydrauli|elektryk|instalac|plumb|electrician/ },
  { id: 'builder', label: { pl: 'Firmy budowlane i wykończeniowe', en: 'Builders and finishing' }, tags: [['craft', ['builder', 'roofer', 'painter', 'tiler', 'plasterer', 'floorer', 'glaziery', 'metal_construction', 'stonemason', 'insulation', 'window_construction']], ['office', ['construction_company']]], words: /firma budowl|dekar|construction company|roofer|remont/ },
  { id: 'brewery', label: { pl: 'Browary i winnice', en: 'Breweries and wineries' }, tags: [['craft', ['brewery', 'winery', 'distillery']]], words: /browar|winnic|brewery|winery|destylarni/ },
]
const TYPE = new Map(TYPES.map((t) => [t.id, t]))

export type Market = { id: string; label: Label; types: string[]; cuisines?: boolean }
export const MARKETS: Market[] = [
  { id: 'gastro', label: { pl: 'Gastronomia', en: 'Food and drink' }, types: ['restaurant', 'cafe', 'fast_food', 'bar', 'bakery'], cuisines: true },
  { id: 'lodging', label: { pl: 'Noclegi', en: 'Accommodation' }, types: ['hotel', 'guest_house', 'hostel', 'apartment'] },
  { id: 'beauty', label: { pl: 'Uroda i fitness', en: 'Beauty and fitness' }, types: ['hairdresser', 'beauty', 'fitness'] },
  { id: 'health', label: { pl: 'Zdrowie', en: 'Health' }, types: ['pharmacy', 'dentist', 'clinic', 'veterinary'] },
  { id: 'auto', label: { pl: 'Motoryzacja', en: 'Automotive' }, types: ['car_repair', 'car_sales', 'car_wash', 'car_rental'] },
  { id: 'bikes', label: { pl: 'Rowery', en: 'Bicycles' }, types: ['bicycle', 'bicycle_rental'] },
  { id: 'retail', label: { pl: 'Handel', en: 'Retail' }, types: ['grocery', 'fashion', 'home', 'florist'] },
  { id: 'local_services', label: { pl: 'Usługi dla mieszkańców', en: 'Local services' }, types: ['laundry', 'tailor', 'print'] },
  { id: 'education', label: { pl: 'Edukacja', en: 'Education' }, types: ['kindergarten', 'language_school', 'driving_school'] },
  { id: 'crafts', label: { pl: 'Budownictwo i rzemiosło', en: 'Construction and crafts' }, types: ['carpenter', 'installer', 'builder', 'brewery'] },
]

/** Rynek domyślny, gdy nie znamy dokładnego rodzaju działalności. Brak wpisu = sama mapa. */
const INDUSTRY_MARKET: Record<string, string> = {
  hospitality: 'gastro',
  tourism: 'lodging',
  health: 'health',
  automotive: 'auto',
  retail: 'retail',
  education: 'education',
  construction: 'crafts',
  manufacturing: 'crafts',
}

export type Cuisine = { id: string; label: Label; osm: string[]; words: RegExp }
export const CUISINES: Cuisine[] = [
  { id: 'spanish', label: { pl: 'Hiszpańska', en: 'Spanish' }, osm: ['spanish', 'tapas'], words: /hiszpan|spanish|tapas/ },
  { id: 'italian', label: { pl: 'Włoska i pizza', en: 'Italian and pizza' }, osm: ['italian', 'pizza', 'pasta'], words: /wlosk|italian|pizz|trattori/ },
  { id: 'portuguese', label: { pl: 'Portugalska', en: 'Portuguese' }, osm: ['portuguese'], words: /portugalsk|portuguese/ },
  { id: 'polish', label: { pl: 'Polska', en: 'Polish' }, osm: ['polish', 'pierogi'], words: /kuchni\w* polsk|polsk\w* (kuchni|restaurac)|polish (cuisine|restaurant|food)|pierog/ },
  { id: 'german', label: { pl: 'Niemiecka i austriacka', en: 'German and Austrian' }, osm: ['german', 'bavarian', 'austrian', 'schnitzel', 'sausage'], words: /niemieck\w* (kuchni|restaurac)|bawarsk|austriack|german (cuisine|restaurant)/ },
  { id: 'french', label: { pl: 'Francuska', en: 'French' }, osm: ['french', 'crepe'], words: /francusk|french/ },
  { id: 'greek', label: { pl: 'Grecka', en: 'Greek' }, osm: ['greek'], words: /greck|greek/ },
  { id: 'mediterranean', label: { pl: 'Śródziemnomorska', en: 'Mediterranean' }, osm: ['mediterranean'], words: /srodziemnomor|mediterranean/ },
  { id: 'kebab', label: { pl: 'Kebab, turecka, arabska', en: 'Kebab, Turkish, Arabic' }, osm: ['kebab', 'turkish', 'arab', 'lebanese', 'middle_eastern', 'falafel', 'syrian', 'persian'], words: /kebab|tureck|turkish|libansk|lebanese|arabsk|falafel/ },
  { id: 'japanese', label: { pl: 'Japońska i sushi', en: 'Japanese and sushi' }, osm: ['japanese', 'sushi', 'ramen'], words: /japonsk|japanese|sushi|ramen/ },
  { id: 'chinese', label: { pl: 'Chińska', en: 'Chinese' }, osm: ['chinese', 'dumplings', 'dumpling'], words: /chinsk|chinese/ },
  { id: 'asian', label: { pl: 'Azjatycka (inna)', en: 'Other Asian' }, osm: ['asian', 'thai', 'vietnamese', 'korean', 'indonesian', 'malaysian', 'noodle', 'poke'], words: /azjatyck|asian|tajsk|thai|wietnamsk|vietnamese|koreansk|korean/ },
  { id: 'indian', label: { pl: 'Indyjska i nepalska', en: 'Indian and Nepalese' }, osm: ['indian', 'nepalese', 'pakistani', 'curry'], words: /indyjsk|indian|nepals/ },
  { id: 'burger', label: { pl: 'Burgery i amerykańska', en: 'Burgers and American' }, osm: ['burger', 'american', 'hot_dog', 'chicken', 'diner'], words: /burger|amerykansk|american/ },
  { id: 'steak', label: { pl: 'Steki i grill', en: 'Steak and grill' }, osm: ['steak_house', 'steak', 'grill', 'barbecue'], words: /stek|steak|grill|barbecue|bbq/ },
  { id: 'latin', label: { pl: 'Meksykańska i latynoska', en: 'Mexican and Latin' }, osm: ['mexican', 'tex-mex', 'latin_american', 'brazilian', 'peruvian', 'argentinian', 'tacos'], words: /meksyk|mexican|latynos|brazylijsk|brazilian|peruwian/ },
  { id: 'seafood', label: { pl: 'Ryby i owoce morza', en: 'Fish and seafood' }, osm: ['seafood', 'fish', 'fish_and_chips'], words: /owoc\w* morza|seafood|rybn|smazalni/ },
  { id: 'eastern', label: { pl: 'Gruzińska i ukraińska', en: 'Georgian and Ukrainian' }, osm: ['georgian', 'ukrainian', 'russian'], words: /gruzinsk|georgian|ukrainsk|ukrainian/ },
  { id: 'vegetarian', label: { pl: 'Wegetariańska i wegańska', en: 'Vegetarian and vegan' }, osm: ['vegetarian', 'vegan'], words: /wegetar|wegan|vegetarian|vegan/ },
  { id: 'regional', label: { pl: 'Regionalna', en: 'Regional' }, osm: ['regional', 'local', 'traditional', 'home_cooking'], words: /regionaln|regional/ },
]
const CUISINE_BY_OSM = new Map(CUISINES.flatMap((c) => c.osm.map((o) => [o, c.id] as const)))

export const typeLabel = (id: string, l: Loc) => TYPE.get(id)?.label[l] ?? id
export const cuisineLabel = (id: string, l: Loc) => CUISINES.find((c) => c.id === id)?.label[l] ?? id
export const marketById = (id: string | null | undefined) => MARKETS.find((m) => m.id === id) ?? null

/** Opcje do pól select (panel i kreator). */
export const KIND_OPTIONS = MARKETS.flatMap((m) => m.types).map((id) => ({ value: id, label: TYPE.get(id)!.label }))
export const CUISINE_OPTIONS = CUISINES.map((c) => ({ value: c.id, label: c.label }))

const fold = (s: string) => s.replace(/ł/g, 'l').replace(/Ł/g, 'L').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Rodzaj i kuchnia rozpoznane z tytułu, np. „Restauracja hiszpańska w centrum” → restaurant + spanish. */
export function detectKind(title: string): { kind: string | null; cuisine: string | null } {
  const t = fold(title)
  // Wygrywa słowo, które stoi najwcześniej: „Kawiarnia z piekarnią” to kawiarnia
  let kind: string | null = null
  let at = Infinity
  for (const type of TYPES) {
    const i = t.search(type.words)
    if (i >= 0 && i < at) [kind, at] = [type.id, i]
  }
  return { kind, cuisine: CUISINES.find((c) => c.words.test(t))?.id ?? null }
}

export type Scope = { market: Market | null; kind: string | null; cuisine: string | null }

/** Co porównujemy: pola wybrane przez sprzedającego lub zespół, a gdy puste, tytuł i branża. */
export function resolveScope(l: { title?: string | null; industry?: string | null; businessKind?: string | null; cuisine?: string | null }): Scope {
  const found = detectKind(l.title ?? '')
  let kind = l.businessKind && TYPE.has(l.businessKind) ? l.businessKind : found.kind
  const byIndustry = marketById(INDUSTRY_MARKET[l.industry ?? ''])
  let market = (kind && MARKETS.find((m) => m.types.includes(kind!))) || null
  // Firma działająca w sieci nie ma konkurencji „za rogiem”, chyba że ktoś jawnie wybrał rodzaj
  if (!l.businessKind && l.industry === 'it') return { market: null, kind: null, cuisine: null }
  if (!market) {
    market = byIndustry
    kind = null
  }
  const cuisine = market?.cuisines ? l.cuisine || found.cuisine : null
  // Sama kuchnia bez rodzaju lokalu („Pyszna kuchnia włoska”) to restauracja
  if (market?.cuisines && cuisine && !kind) kind = 'restaurant'
  return { market, kind, cuisine }
}

/** Pierwszy rodzaj z danego rynku, do którego pasują znaczniki obiektu. */
export function classify(tags: Record<string, string>, market: Market): string | null {
  for (const id of market.types) {
    for (const [key, values] of TYPE.get(id)!.tags) {
      const own = (tags[key] ?? '').split(';').map((v) => v.trim())
      if (own.some((v) => values.includes(v))) return id
    }
  }
  return null
}

/** Znacznik cuisine („tapas;spanish”) jako nasze grupy; nieznane wartości trafiają do 'other'. */
export function cuisinesOf(tags: Record<string, string>): string[] {
  const raw = (tags.cuisine ?? '').split(/[;,]/).map((v) => v.trim().toLowerCase()).filter(Boolean)
  const drinks = new Set(['coffee_shop', 'coffee', 'tea', 'ice_cream', 'cake', 'bubble_tea', 'dessert', 'breakfast', 'sandwich', 'juice', 'international'])
  const known = raw.filter((v) => !drinks.has(v)).map((v) => CUISINE_BY_OSM.get(v) ?? 'other')
  return [...new Set(known)]
}

/** Filtry zapytania Overpass dla rynku: jeden na klucz OSM. */
export function marketFilters(market: Market): [string, string[]][] {
  const byKey = new Map<string, Set<string>>()
  for (const id of market.types) {
    for (const [key, values] of TYPE.get(id)!.tags) {
      const set = byKey.get(key) ?? new Set<string>()
      values.forEach((v) => set.add(v))
      byKey.set(key, set)
    }
  }
  return [...byKey].map(([k, v]) => [k, [...v]])
}
