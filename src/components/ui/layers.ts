import { useEffect, useId, useState, type RefObject } from 'react'

/** Finestre aperte, dalla più vecchia alla più recente: solo l'ultima riceve Esc e trattiene il Tab */
const layers: { id: string; element: HTMLElement; openers: HTMLElement[] }[] = []

export function isTopLayer(id: string): boolean {
  return layers.at(-1)?.id === id
}

export function hasOpenLayer(): boolean {
  return layers.length > 0
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'

export function focusables(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.closest('[hidden]'))
}

/**
 * Registra una finestra: porta il focus dentro (se un campo con autoFocus non l'ha già preso),
 * trattiene il Tab e alla chiusura restituisce il focus a chi l'aveva aperta.
 */
export function useDialogLayer(ref: RefObject<HTMLElement | null>): string {
  const id = useId()
  // letto al primo render: dopo, un campo con autoFocus ha già preso il focus
  const [openers] = useState(() => {
    const active = typeof document === 'undefined' ? null : document.activeElement
    if (!active || !(active instanceof HTMLElement)) return []
    // Un comando può sostituire il suo dialogo. Conserva anche il controllo che aveva aperto quel dialogo.
    const parent = layers.findLast(({ element }) => element.contains(active))
    return [active, ...(parent?.openers ?? [])]
  })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    layers.push({ id, element: el, openers })
    // il contenitore, non il primo campo: su tablet e telefono non apre la tastiera da solo
    if (!el.contains(document.activeElement)) el.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !isTopLayer(id)) return
      const items = focusables(el)
      if (items.length === 0) {
        e.preventDefault()
        el.focus()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (e.shiftKey && (active === first || active === el || !el.contains(active))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (active === last || !el.contains(active))) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      const restore = isTopLayer(id)
      const i = layers.findLastIndex((layer) => layer.id === id)
      if (i >= 0) layers.splice(i, 1)
      if (!restore) return
      const parent = layers.at(-1)?.element
      for (const opener of openers) {
        if (!opener.isConnected || (parent && !parent.contains(opener))) continue
        opener.focus()
        if (document.activeElement === opener) return
      }
      if (parent && !parent.contains(document.activeElement)) parent.focus()
    }
  }, [id, ref, openers])
  return id
}
