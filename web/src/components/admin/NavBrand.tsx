'use client'

import { useNav } from '@payloadcms/ui'
import Link from 'next/link'
import React, { useEffect } from 'react'

/** Szerokość, od której menu jest stałą kolumną (poniżej działa jak wysuwane okno na telefonie). */
const DESKTOP_MIN = 1025

/**
 * Logo na górze menu panelu, w miejscu strzałki „Zwiń”.
 * Na komputerze menu jest zawsze otwarte (Payload domyślnie zwija je poniżej 1440 px).
 */
export default function NavBrand() {
  const { navOpen, setNavOpen, hydrated } = useNav()

  useEffect(() => {
    if (!hydrated) return
    const mq = window.matchMedia(`(min-width: ${DESKTOP_MIN}px)`)
    const keepOpen = () => {
      if (mq.matches) setNavOpen(true)
    }
    keepOpen()
    mq.addEventListener('change', keepOpen)
    return () => mq.removeEventListener('change', keepOpen)
  }, [hydrated, navOpen, setNavOpen])

  return (
    <Link href="/admin" className="mi-navbrand" aria-label="Mobilny Interes, pulpit">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/mi/brand/logo-icon.svg" alt="" width={32} height={32} />
      <span>
        <strong>Mobilny Interes</strong>
        <small>Panel zespołu</small>
      </span>
    </Link>
  )
}
