import { describe, expect, it } from 'vitest'

import { checkMessage, maskContacts } from '@/lib/contactFilter'

const flags = (t: string) => checkMessage(t).flags

describe('messenger contact filter', () => {
  it.each([
    ['Mój mail: jan.kowalski@gmail.com', 'email'],
    ['pisz na jan (at) firma (dot) pl', 'email'],
    ['jan małpa firma kropka pl', 'email'],
    ['adres to jan at firma dot com', 'email'],
    ['mam konto na gmailu', 'email'],
    ['Zadzwoń 600 100 200', 'phone'],
    ['tel. +48 600-100-200', 'phone'],
    ['600.100.200', 'phone'],
    ['sześć zero zero jeden zero zero dwa zero zero', 'phone'],
    ['6oo 1oo 2oo', 'phone'],
    ['nr konta PL61 1090 1014 0000 0712 1981 2874', 'phone'],
    ['zobacz www.mojafirma.pl', 'link'],
    ['https://example.com/oferta', 'link'],
    ['mojafirma kropka pl', 'link'],
    ['napisz na WhatsApp', 'messenger'],
    ['wa.me/48600100200', 'messenger'],
    ['jestem na telegramie: telegram', 'messenger'],
    ['znajdziesz mnie @jan_kowalski', 'messenger'],
    ['Dogadajmy się poza portalem', 'offPlatform'],
    ['Możemy to zrobić bez prowizji', 'offPlatform'],
    ['Proszę o kontakt bezpośrednio', 'offPlatform'],
    ['Podaj mi swój numer', 'offPlatform'],
    ['Zadzwonię jutro', 'offPlatform'],
    ['Proszę dzwonić wieczorem', 'offPlatform'],
    ['Send me your email please', 'offPlatform'],
    ['Call me tomorrow', 'offPlatform'],
    ['Spotkajmy się w czwartek', 'meeting'],
    ['Umówmy się na kawę', 'meeting'],
    ['Let’s meet next week', 'meeting'],
  ])('blocks: %s', (text, flag) => {
    const r = checkMessage(text)
    expect(r.blocked).toBe(true)
    expect(r.flags).toContain(flag)
  })

  it.each([
    'Jaki był obrót w 2023 roku?',
    'Cena 1 200 000 zł jest do negocjacji?',
    'Zysk netto wyniósł 210 000 PLN, a przychód 1 100 000 EUR.',
    'Wyniki z lat 2021 2022 2023 są w zakładce finanse.',
    'Umowa najmu na lokal obowiązuje do 2028 roku.',
    'Czy lokal ma salę spotkań dla klientów?',
    'Ile osób pracuje? Czy zostaną po przejęciu?',
    'We close at noon. It is a quiet area.',
    'What is the outlook for next year?',
    'Sprzedajemy też na Allegro i mamy profil na Instagramie.',
    'Marża ok. 18%, umowy z 3 dostawcami, termin przekazania 8 tygodni.',
    'Okres 12.03.2025 – 30.06.2026 był najlepszy.',
    'Pełne informacje na mobilny-interes.com w zakładce Finanse.',
    'Proszę o spotkanie przez portal.',
    'Przy wejściu jest dzwonek i monitoring.',
  ])('allows: %s', (text) => {
    expect(flags(text)).toEqual([])
  })

  it('masks contact data for the other party', () => {
    expect(maskContacts('Jan, jan@firma.pl, 600 100 200, www.firma.pl')).toBe('Jan, •••, •••, •••')
    expect(maskContacts('Obrót 1 200 zł')).toBe('Obrót 1 200 zł')
  })
})
