import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ActionConsole } from './components/ActionConsole.tsx'
import { beginTableAction, setTableLayout, useTableUi } from './actions/tableUi.ts'
import { useStore } from '../../store/useStore.ts'
import { navigate, type View } from '../../router.ts'
import { t } from '../../i18n/i18n.ts'
import './tableWorkspace.css'
import { CountdownCard } from '../../components/CountdownCard.tsx'
import { rollCommandProblem, rollCommandStamp } from '../../store/rollCommandGuard.ts'
import { notify } from '../../components/ui/dialogStore.ts'
import { DrawerFocus } from '../../components/ui/DrawerFocus.tsx'
import { hasOpenLayer } from '../../components/ui/layers.ts'

function RecentEvents() {
  const log = useStore((s) => s.log)
  const [note, setNote] = useState('')
  return <details className="panel table-events"><summary>{t('Ultimi eventi')}</summary>
    <ol>{log.slice(0, 12).map((entry) => <li key={entry.id}>{entry.text}</li>)}</ol>
    <details><summary>{t('Diario completo')}</summary><ol>{log.map((entry) => <li key={entry.id}>{entry.text}</li>)}</ol></details>
    <label>{t('Nota al tavolo')}<textarea value={note} maxLength={2000} onChange={(event) => setNote(event.target.value)} /></label>
    <button className="small" disabled={!note.trim()} onClick={() => {
      const problem = rollCommandProblem(rollCommandStamp())
      if (problem) return notify(problem, { kind: 'warning' })
      useStore.getState().addLog('note', note.trim())
      setNote('')
    }}>{t('Aggiungi al diario')}</button>
  </details>
}

function ActiveCountdowns() {
  const countdowns = useStore((state) => state.countdowns)
  if (!countdowns.length) return null
  return <details className="panel table-clocks"><summary>{t('Conti attivi')} · {countdowns.map((countdown) => `${countdown.name}: ${countdown.current}`).join(' · ')}</summary>{countdowns.map((countdown) => <CountdownCard cd={countdown} compact key={countdown.id} />)}</details>
}

export function TableWorkspace({ view, diceOpen, onCloseDice, children }: { view: View; diceOpen: boolean; onCloseDice: () => void; children: ReactNode }) {
  const live = view === 'session' || view === 'combat'
  const action = useTableUi((s) => s.action)
  const suspended = useTableUi((s) => s.suspended)
  const layout = useTableUi((s) => s.layout)
  const actionZone = useRef<HTMLDivElement>(null)
  const workspace = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!diceOpen) return
    if (!useTableUi.getState().action) beginTableAction({ kind: 'free-roll' })
    useTableUi.setState({ suspended: false })
  }, [diceOpen])
  // chiusa l'azione, anche lo stato «dadi aperti» di App deve tornare falso: altrimenti il clic successivo su «Tira dadi» non cambia nulla
  const hadAction = useRef(false)
  useEffect(() => {
    if (hadAction.current && !action && diceOpen) onCloseDice()
    hadAction.current = !!action
  }, [action, diceOpen, onCloseDice])
  const visible = !!action && !suspended
  const actionId = action?.id
  useEffect(() => {
    const root = workspace.current
    const header = document.querySelector('.topbar')
    const consoleHeader = actionZone.current?.querySelector('.table-console-heading')
    if (!root || !header) return
    const measure = () => {
      root.style.setProperty('--table-header-height', `${header.getBoundingClientRect().height}px`)
      if (consoleHeader) root.style.setProperty('--table-console-heading-height', `${consoleHeader.getBoundingClientRect().height}px`)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(header)
    if (consoleHeader) observer.observe(consoleHeader)
    return () => observer.disconnect()
  }, [actionId, visible])
  useEffect(() => {
    if (!visible || !actionId) return
    const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
    const panel = actionZone.current
    actionZone.current?.querySelector<HTMLElement>('.table-console h2')?.focus({ preventScroll: true })
    if (live && window.innerWidth < 1100) actionZone.current?.scrollIntoView({ block: 'start' })
    return () => {
      if (!live || !(panel?.contains(document.activeElement) || document.activeElement === document.body)) return
      const target = opener?.isConnected && opener.getClientRects().length ? opener : document.querySelector<HTMLElement>('[data-table-resume]')
      target?.focus()
    }
  }, [actionId, visible, live])
  useEffect(() => {
    if (!visible) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || hasOpenLayer() || document.querySelector('.drawer')) return
      useTableUi.setState({ suspended: true })
      onCloseDice()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [visible, onCloseDice])
  return <div ref={workspace} className={`table-workspace ${live && visible ? 'with-action' : ''}`}>
    {live && layout === 'compact' && <nav className="table-mode row between" aria-label={t('Modalità del tavolo')}>
      <div className="row tight"><button aria-current={view === 'session' ? 'page' : undefined} onClick={() => navigate({ view: 'session' })}>{t('Scena')}</button><button aria-current={view === 'combat' ? 'page' : undefined} onClick={() => navigate({ view: 'combat' })}>{t('Scontro')}</button><button onClick={() => beginTableAction({ kind: 'free-roll' })}>{t('Tiro libero')}</button><button onClick={() => beginTableAction({ kind: 'player-request' })}>{t('Richiesta di tiro')}</button></div>
      <div className="row tight">{action && !visible && <button className="primary" data-table-resume onClick={() => useTableUi.setState({ suspended: false })}>{t('Riprendi azione')}</button>}<button className="small ghost" onClick={() => setTableLayout(layout === 'compact' ? 'cards' : 'compact')}>{layout === 'compact' ? t('Schede complete') : t('Plancia compatta')}</button></div>
    </nav>}
    {live && layout === 'cards' && <button className="small ghost" onClick={() => setTableLayout('compact')}>{t('Plancia compatta')}</button>}
    {live && layout === 'compact' && <div className="table-context"><ActiveCountdowns /><RecentEvents /></div>}
    <div className="table-main">{children}</div>
    <DrawerFocus enabled={!live && visible} panelSelector=".table-floating-console .table-console">
    <div ref={actionZone} className={live ? 'table-action-zone' : 'table-action-zone table-floating-console'} hidden={!visible}>
      {!live && visible && <button className="table-console-backdrop" aria-label={t('Sospendi azione')} onClick={() => { useTableUi.setState({ suspended: true }); onCloseDice() }} />}
      {action && <ActionConsole onClosed={onCloseDice} />}
    </div>
    </DrawerFocus>
  </div>
}
