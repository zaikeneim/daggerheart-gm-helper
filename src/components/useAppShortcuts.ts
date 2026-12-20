import { useEffect } from 'react'
import { hasOpenLayer } from './ui/layers.ts'

/**
 * Scorciatoie globali: "d" apre i dadi, 1–9 e 0 cambiano sezione. Ignorate mentre si scrive
 * in un campo o quando è aperta una finestra (per non cambiare vista dietro di essa).
 */
export function useAppShortcuts(dice: () => void, view: (index: number) => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const el = e.target as HTMLElement | null
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return
      if (hasOpenLayer() || document.querySelector('.drawer')) return
      if (e.key === 'd' || e.key === 'D') {
        e.preventDefault()
        dice()
      } else if (/^[0-9]$/.test(e.key)) {
        e.preventDefault()
        view(e.key === '0' ? 9 : Number(e.key) - 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dice, view])
}
