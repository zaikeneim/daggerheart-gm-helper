import type { KeyboardEvent, ReactNode } from 'react'
import { tabId } from './tabPanel.ts'

export interface TabItem<K extends string> {
  key: K
  label: ReactNode
  title?: string
}

/**
 * Schede secondo lo schema WAI-ARIA: solo la scheda attiva è nel giro del Tab, le frecce (con ritorno
 * all'inizio), Home e Fine passano alle altre e le selezionano subito. `id` viene da useId() e lega
 * l'elenco al pannello (`tabPanel`).
 */
export function TabList<K extends string>({ id, tabs, active, onSelect, label, tabClassName = '' }: { id: string; tabs: TabItem<K>[]; active: K; onSelect: (key: K) => void; label: string; tabClassName?: string }) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = tabs.findIndex((t) => t.key === active)
    const to = ({ ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 } as Record<string, number>)[e.key]
    if (to === undefined) return
    e.preventDefault()
    const next = tabs[(to + tabs.length) % tabs.length]
    onSelect(next.key)
    document.getElementById(tabId(id, next.key))?.focus()
  }
  return (
    <div className="row tight" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {tabs.map((t) => (
        <button
          key={t.key}
          id={tabId(id, t.key)}
          role="tab"
          aria-selected={active === t.key}
          aria-controls={`${id}-panel`}
          tabIndex={active === t.key ? 0 : -1}
          className={`${tabClassName} ${active === t.key ? 'active' : ''}`.trim()}
          title={t.title}
          onClick={() => onSelect(t.key)}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}
