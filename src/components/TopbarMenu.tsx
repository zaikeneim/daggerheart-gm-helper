import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { useDismiss } from './ui/useDismiss.ts'
import { t } from '../i18n/i18n.ts'

export interface TopbarMenuItem {
  key: string
  label: ReactNode
  onSelect: () => void
}

/** Menu «⋯» del telefono: gli strumenti della barra che non ci stanno (Importa, Regole, Giocatori, Riposo) */
export function TopbarMenu({ items }: { items: TopbarMenuItem[] }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const close = useCallback(() => {
    setOpen(false)
    buttonRef.current?.focus()
  }, [])
  useDismiss(rootRef, open, close)

  // all'apertura il focus va alla prima voce
  useEffect(() => {
    if (open) listRef.current?.querySelector<HTMLButtonElement>('[role=menuitem]')?.focus()
  }, [open])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    const entries = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]') ?? [])]
    const i = entries.indexOf(document.activeElement as HTMLButtonElement)
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? entries.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + entries.length) % entries.length
    entries[next]?.focus()
  }

  return (
    <div className="topbar-menu" ref={rootRef}>
      <button ref={buttonRef} className="ghost" aria-haspopup="menu" aria-expanded={open} aria-label={t('Altri strumenti')} onClick={() => setOpen((o) => !o)}>
        ⋯
      </button>
      {open && (
        <div ref={listRef} role="menu" aria-label={t('Altri strumenti')} className="topbar-menu-list" onKeyDown={onKeyDown}>
          {items.map((item) => (
            <button
              key={item.key}
              role="menuitem"
              className="ghost"
              onClick={() => {
                setOpen(false)
                item.onSelect()
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
