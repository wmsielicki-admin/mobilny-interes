'use client'

import React, { useLayoutEffect, useRef, useState } from 'react'

const PAGE_WIDTH = 794

/** Skaluje stronę A4 do szerokości kontenera (telefon, tablet, wąska kolumna panelu). */
export function ScaledPage({ children }: { children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [height, setHeight] = useState<number | undefined>(undefined)

  useLayoutEffect(() => {
    const o = outer.current
    const i = inner.current
    if (!o || !i) return
    const update = () => {
      const s = Math.min(1, o.clientWidth / PAGE_WIDTH)
      setScale(s)
      setHeight(i.offsetHeight * s)
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(o)
    ro.observe(i)
    return () => ro.disconnect()
  }, [])

  return (
    <div ref={outer} className="mi-inv-scaled" style={{ height }}>
      <div ref={inner} className="mi-inv-scaled__page" style={{ transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  )
}
