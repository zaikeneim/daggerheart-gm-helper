import { useEffect } from 'react'

export type RulesPanelTab = 'rules' | 'tables'

/** "?" apre le regole, "t" le tabelle del GM, se non si sta scrivendo in un campo */
export function useRulesShortcut(open: (tab: RulesPanelTab) => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const tab = e.key === '?' ? 'rules' : e.key === 't' || e.key === 'T' ? 'tables' : null
      if (!tab) return
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return
      // con un pannello già aperto, «t» resta una lettera qualsiasi
      if (tab === 'tables' && (document.querySelector('.drawer') || document.querySelector('[role="dialog"]'))) return
      e.preventDefault()
      open(tab)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
}
