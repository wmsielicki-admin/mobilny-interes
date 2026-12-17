'use client'

import { useLayoutEffect, useRef } from 'react'

import { swapText } from '@/lib/puls/texts'

const ATTRS = ['placeholder', 'title', 'aria-label'] as const

/**
 * Podmienia napisy ekranów Pulsu na teksty ustawione przez administratora („Teksty Pulsu”).
 * Działa na gotowym DOM (także po każdej zmianie ekranu), pomija pola edycji i edytor tekstów ([data-puls-raw]).
 * Do pierwszej podmiany treść jest niewidoczna (bez migania starych napisów; najpóźniej po 1 s pokazuje się i tak).
 */
export function PulsTexts({ overrides, children }: { overrides: Record<string, string>; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const active = Object.keys(overrides).length > 0

  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return
    if (!active) return void root.removeAttribute('data-texts-pending')
    // Ostatnia wartość wpisana przez nas: bez niej nie wiemy, czy React wpisał tekst od nowa
    const mine = new WeakMap<Node, string>()
    const mineAttr = new WeakMap<Element, Record<string, string>>()
    // Węzły jeszcze nie przejęte przez Reacta (później hydratowane fragmenty <Suspense>) zmieniamy dopiero po hydratacji,
    // inaczej React zgłosi niezgodność tekstu i przerysuje fragment
    const pending = new Set<Node>()
    const hydrated = (n: Node | null) => !n || Object.keys(n).some((k) => k.startsWith('__reactFiber$'))
    const raw = (n: Node) => {
      const el = n.nodeType === 1 ? (n as Element) : n.parentElement
      return !el || Boolean(el.closest('[data-puls-raw], script, style, textarea'))
    }
    const fixText = (t: Text) => {
      const v = t.nodeValue ?? ''
      if (mine.get(t) === v || raw(t)) return
      const nv = swapText(v, overrides)
      if (nv == null || nv === v) return
      // Jedyny tekst w elemencie React sprawdza razem z elementem; tekst obok innych węzłów ma własny węzeł Reacta
      const p = t.parentElement
      const own = p && p.childNodes.length === 1 ? p : t
      if (!hydrated(own)) return void pending.add(t)
      pending.delete(t)
      mine.set(t, nv)
      t.nodeValue = nv
    }
    const fixAttrs = (el: Element) => {
      if (raw(el)) return
      for (const a of ATTRS) {
        const v = el.getAttribute(a)
        if (v == null) continue
        const done = mineAttr.get(el) ?? {}
        if (done[a] === v) continue
        const nv = swapText(v, overrides)
        if (nv == null || nv === v) continue
        if (!hydrated(el)) {
          pending.add(el)
          continue
        }
        pending.delete(el)
        mineAttr.set(el, { ...done, [a]: nv })
        el.setAttribute(a, nv)
      }
    }
    const walk = (n: Node) => {
      if (n.nodeType === 3) return fixText(n as Text)
      if (n.nodeType !== 1) return
      fixAttrs(n as Element)
      const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
      for (let c = w.nextNode(); c; c = w.nextNode()) {
        if (c.nodeType === 3) fixText(c as Text)
        else fixAttrs(c as Element)
      }
    }
    const fixTitle = () => {
      const [head, ...rest] = document.title.split(' · ')
      const nv = swapText(head, overrides)
      if (nv) document.title = [nv, ...rest].join(' · ')
    }
    // Dokończ po hydratacji pozostałych fragmentów, potem pokaż treść (najpóźniej po 1 s)
    const started = performance.now()
    let frame = 0
    const retry = () => {
      for (const n of [...pending]) {
        pending.delete(n)
        if (n.isConnected) walk(n)
      }
      if (pending.size && performance.now() - started < 3000) frame = requestAnimationFrame(retry)
      if (!pending.size || performance.now() - started > 500) root.removeAttribute('data-texts-pending')
    }
    const obs = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') fixText(m.target as Text)
        else if (m.type === 'attributes') fixAttrs(m.target as Element)
        else m.addedNodes.forEach(walk)
      }
    })
    const obsOpts: MutationObserverInit = { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] }
    const titleObs = new MutationObserver(fixTitle)
    const titleEl = document.querySelector('title')
    // Start po pełnym załadowaniu i hydratacji strony (wcześniejsza zmiana tekstu psuje hydratację Reacta)
    let timer = 0
    const allHydrated = () => {
      for (const el of root.querySelectorAll('*')) {
        if (el.closest('script, template, style, noscript, link, [hidden], input[type=hidden]')) continue
        if (!hydrated(el)) return false
      }
      return true
    }
    const go = () => {
      walk(root)
      fixTitle()
      retry()
      obs.observe(root, obsOpts)
      if (titleEl) titleObs.observe(titleEl, { childList: true, characterData: true, subtree: true })
    }
    const begin = () => {
      const t0 = performance.now()
      const wait = () => {
        if (allHydrated() || performance.now() - t0 > 3000) {
          timer = window.setTimeout(() => (frame = requestAnimationFrame(go)), 0)
        } else frame = requestAnimationFrame(wait)
      }
      wait()
    }
    if (document.readyState === 'complete') begin()
    else window.addEventListener('load', begin, { once: true })
    return () => {
      window.removeEventListener('load', begin)
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      obs.disconnect()
      titleObs.disconnect()
    }
  }, [overrides, active])

  return (
    <div ref={ref} className="p-texts" data-texts-pending={active ? '' : undefined}>
      {children}
    </div>
  )
}
