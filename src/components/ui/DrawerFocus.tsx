import { useEffect, useRef, useState, type ReactNode } from 'react'
import { focusables, hasOpenLayer } from './layers.ts'

/**
 * Pannelli laterali con sfondo (dadi, regole): porta il focus nel pannello, trattiene il Tab finché sopra
 * non si apre una finestra e, alla chiusura, lo restituisce a chi l'aveva aperto. Non registra un livello:
 * Esc, Ctrl+Z e le scorciatoie restano gestiti come prima dal pannello e dall'app.
 */
export function DrawerFocus({ children, enabled = true, panelSelector = '.drawer' }: { children: ReactNode; enabled?: boolean; panelSelector?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [opener] = useState(() => (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null))
  useEffect(() => {
    if (!enabled) return
    const root = ref.current
    const panel = root?.querySelector<HTMLElement>(panelSelector)
    if (!root || !panel) return
    const restoreTarget = opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    if (!panel.contains(document.activeElement)) {
      // il contenitore, come per le finestre: il lettore di schermo annuncia il nome del pannello
      if (!panel.hasAttribute('tabindex')) panel.tabIndex = -1
      panel.focus()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || hasOpenLayer()) return
      // con due pannelli aperti trattiene solo l'ultimo, quello sopra
      const drawers = document.querySelectorAll('.drawer, .table-floating-console .table-console')
      if (drawers[drawers.length - 1] !== panel) return
      const items = focusables(panel)
      const active = document.activeElement
      if (items.length === 0) {
        e.preventDefault()
        panel.focus()
      } else if (e.shiftKey && (active === items[0] || active === panel || !panel.contains(active))) {
        e.preventDefault()
        items[items.length - 1].focus()
      } else if (!e.shiftKey && (active === items[items.length - 1] || !panel.contains(active))) {
        e.preventDefault()
        items[0].focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      // il pannello è già fuori dal documento: il focus è sul body, a meno che il GM l'abbia spostato
      const active = document.activeElement
      if (restoreTarget?.isConnected && (!active || active === document.body || root.contains(active))) restoreTarget.focus()
    }
  }, [opener, enabled, panelSelector])
  return (
    <div ref={ref} className="drawer-focus">
      {children}
    </div>
  )
}
