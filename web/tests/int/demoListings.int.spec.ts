import { describe, expect, it } from 'vitest'

import { isDemoListing } from '@/lib/demoListings'

describe('isDemoListing', () => {
  it('recognises example listings by their address', () => {
    expect(isDemoListing('rodzinna-kawiarnia-z-tarasem-na-starowce-lizbony-mi-xb88rk')).toBe(true)
    expect(isDemoListing('serwis-i-wypozyczalnia-rowerow-nad-dunajem-mi-qhet33')).toBe(true)
    expect(isDemoListing('butikowy-pensjonat-8-pokoi-w-regionie-walencji-mi-9jswhm')).toBe(true)
    expect(isDemoListing('warsztat-samochodowy-z-dwoma-stanowiskami-mi-lsdxf2')).toBe(true)
  })
  it('leaves real listings visible to search engines', () => {
    expect(isDemoListing('warsztat-samochodowy-w-krakowie-mi-abc123')).toBe(false)
    expect(isDemoListing(undefined)).toBe(false)
  })
})
