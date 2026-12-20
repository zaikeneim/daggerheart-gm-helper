import { useEffect, useId, useState } from 'react'
import { hasOpenLayer } from '../ui/layers.ts'
import { TabList, type TabItem } from '../ui/Tabs.tsx'
import { tabPanel } from '../ui/tabPanel.ts'
import { GmTables } from './GmTables.tsx'
import { RulesBrowser } from './RulesBrowser.tsx'
import type { RulesPanelTab } from './useRulesShortcut.ts'
import { Icon } from '../ui/Icon.tsx'

const DRAWER_TABS: TabItem<RulesPanelTab>[] = [
  { key: 'tables', label: 'Tabelle del GM', title: 'Tabelle del GM (tasto t)' },
  { key: 'rules', label: 'Regole', title: 'Regole (tasto ?)' },
]

/** Riferimento rapido apribile da qualunque schermata: regole (tasto "?") e tabelle del GM (tasto "t") */
export function RulesDrawer({ onClose, initialTab = 'rules' }: { onClose: () => void; initialTab?: RulesPanelTab }) {
  const tabsId = useId()
  const [tab, setTab] = useState<RulesPanelTab>(initialTab)
  const [shown, setShown] = useState(initialTab)
  // la ricerca prende il focus solo se le regole arrivano dal tasto «?», non passando di scheda con le frecce
  const [focusSearch, setFocusSearch] = useState(initialTab === 'rules')
  // riaperto da un'altra scorciatoia mentre è già aperto: passa alla scheda chiesta
  if (initialTab !== shown) {
    setShown(initialTab)
    setTab(initialTab)
    setFocusSearch(initialTab === 'rules')
  }
  const select = (key: RulesPanelTab) => {
    setFocusSearch(false)
    setTab(key)
  }
  useEffect(() => {
    // con una finestra aperta sopra il pannello, Esc chiude prima quella
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !hasOpenLayer() && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="drawer wide" aria-label="Riferimento rapido per il GM">
        <div className="row between">
          <TabList id={tabsId} tabs={DRAWER_TABS} active={tab} onSelect={select} label="Riferimento rapido" />
          <button className="ghost" onClick={onClose} aria-label="Chiudi">
            <Icon name="close" />
          </button>
        </div>
        <div {...tabPanel(tabsId, tab)}>{tab === 'tables' ? <GmTables /> : <RulesBrowser compact autoFocus={focusSearch} />}</div>
      </aside>
    </>
  )
}
