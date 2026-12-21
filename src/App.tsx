import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Pips } from './components/common.tsx'
import { useSafetyShortcut } from './components/useSafetyShortcut.ts'
import { useRulesShortcut, type RulesPanelTab } from './components/rules/useRulesShortcut.ts'
import { useAppShortcuts } from './components/useAppShortcuts.ts'
import { CampaignSelector } from './components/campaign/CampaignSelector.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { ImportButton, ImportHub } from './components/ImportHub.tsx'
import { pickImportFile } from './components/importRequest.ts'
import { TopbarMenu } from './components/TopbarMenu.tsx'
import { AudioMiniPlayer } from './components/audio/AudioMiniPlayer.tsx'
import { atmosphereRest, startAtmosphereDirector } from './audio/director.ts'
import { useWakeLock } from './wakeLock.ts'
import { useDismiss } from './components/ui/useDismiss.ts'
import { redoWithNotice, undoWithNotice } from './components/ui/undoActions.ts'
import { hasOpenLayer } from './components/ui/layers.ts'
import { startUndoRecorder } from './store/undo.ts'
import { startFileAutosave } from './store/autosaveActions.ts'
import { DialogHost } from './components/ui/DialogHost.tsx'
import { NewSessionFlowHost } from './components/session/NewSessionFlow.tsx'
import { requestNewSession } from './components/session/newSessionFlowStore.ts'
import { DrawerFocus } from './components/ui/DrawerFocus.tsx'
import { downloadSimpleBackup } from './store/backupActions.ts'
import { useSaveStatus } from './store/safeStorage.ts'
import { requestPersistOnce } from './storage/storageInfo.ts'
import { MAX_FEAR } from './rules/constants.ts'
import { useStore } from './store/useStore.ts'
import { navigate, useRoute, type View } from './router.ts'
import { SessionView } from './views/SessionView.tsx'
import { Icon } from './components/ui/Icon.tsx'
import { AppNavigation } from './components/AppNavigation.tsx'
import { currentNavItem } from './data/appNavigation.ts'
import { t } from './i18n/i18n.ts'
import './workspace.css'
import { TableWorkspace } from './features/table/TableWorkspace.tsx'
import { useTableUi } from './features/table/actions/tableUi.ts'

export type { View } from './router.ts'

// le viste e i pannelli si caricano quando servono: all'avvio arriva solo la Sessione
const loadDice = () => import('./components/DicePanel.tsx')
const DicePanel = lazy(() => loadDice().then((m) => ({ default: m.DicePanel })))
const loadRules = () => import('./components/rules/RulesDrawer.tsx')
const RulesDrawer = lazy(() => loadRules().then((m) => ({ default: m.RulesDrawer })))
const SafetyPanel = lazy(() => import('./components/SafetyPanel.tsx').then((m) => ({ default: m.SafetyPanel })))
const RestModal = lazy(() => import('./components/RestModal.tsx').then((m) => ({ default: m.RestModal })))
const PlayerScreenControls = lazy(() => import('./components/PlayerScreenControls.tsx').then((m) => ({ default: m.PlayerScreenControls })))
const CampaignView = lazy(() => import('./views/CampaignView.tsx').then((m) => ({ default: m.CampaignView })))
const PartyView = lazy(() => import('./views/PartyView.tsx').then((m) => ({ default: m.PartyView })))
const EncounterView = lazy(() => import('./views/EncounterView.tsx').then((m) => ({ default: m.EncounterView })))
const loadCombat = () => import('./views/CombatView.tsx')
const CombatView = lazy(() => loadCombat().then((m) => ({ default: m.CombatView })))
const BestiaryView = lazy(() => import('./views/BestiaryView.tsx').then((m) => ({ default: m.BestiaryView })))
const loadCountdowns = () => import('./views/CountdownView.tsx')
const CountdownView = lazy(() => loadCountdowns().then((m) => ({ default: m.CountdownView })))
const AtmosphereView = lazy(() => import('./views/AtmosphereView.tsx').then((m) => ({ default: m.AtmosphereView })))
const NarrativeView = lazy(() => import('./views/NarrativeView.tsx').then((m) => ({ default: m.NarrativeView })))
const ReferenceView = lazy(() => import('./views/ReferenceView.tsx').then((m) => ({ default: m.ReferenceView })))
const AcademyView = lazy(() => import('./academy/AcademyView.tsx').then((m) => ({ default: m.AcademyView })))
const SettingsView = lazy(() => import('./views/SettingsView.tsx').then((m) => ({ default: m.SettingsView })))
const IconCatalog = lazy(() => import('./components/ui/IconCatalog.tsx').then((m) => ({ default: m.IconCatalog })))
const CommandPalette = lazy(() => import('./components/CommandPalette.tsx').then((m) => ({ default: m.CommandPalette })))

/** Tasti 1–9 e 0: restano quelli di sempre; le sezioni aggiunte dopo non hanno un numero */
const KEYED_VIEWS: View[] = ['session', 'combat', 'countdowns', 'campaign', 'party', 'encounters', 'narrative', 'bestiary', 'reference', 'settings']

/** Paura del GM; sul telefono resta «− 4 +» e le caselle si aprono toccando il numero */
function FearTracker() {
  const fear = useStore((s) => s.fear)
  const changeFear = useStore((s) => s.changeFear)
  const setFear = useStore((s) => s.setFear)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(ref, open, close)
  return (
    <div className="fear-tracker" title={t('Paura del GM (max {max})', { max: MAX_FEAR })} ref={ref}>
      <span className="label">{t('Paura')}</span>
      <Icon name="resource-fear" />
      <button className="small ghost" onClick={() => changeFear(-1, 'spesa')} disabled={fear <= 0} aria-label={t('Spendi Paura')}>
        −
      </button>
      <div className={`fear-pips ${open ? 'open' : ''}`}>
        <Pips max={MAX_FEAR} filled={fear} kind="fear" round title={t('Paura')} onSet={setFear} />
      </div>
      <span className="count count-text" aria-live="polite" aria-atomic="true"><span className="sr-only">{t('Paura')} </span>{fear}</span>
      <button className="count count-toggle ghost" aria-expanded={open} aria-label={t('Paura {fear} su {max}: caselle', { fear, max: MAX_FEAR })} onClick={() => setOpen((o) => !o)}>
        {fear}
      </button>
      <button className="small ghost" onClick={() => changeFear(1, 'guadagnata')} disabled={fear >= MAX_FEAR} aria-label={t('Guadagna Paura')}>
        +
      </button>
    </div>
  )
}

/** Lo spazio del browser è finito: le modifiche non si salvano finché non se ne libera */
function SaveAlert({ openData }: { openData: () => void }) {
  const failed = useSaveStatus((s) => s.failed)
  if (!failed) return null
  return (
    <div className="callout danger row between" role="alert">
      <span>
        <b>{t('Spazio del browser esaurito:')}</b> {t('le ultime modifiche non sono state salvate. Esporta un backup e libera spazio in Dati.')}
      </span>
      <span className="row tight">
        <button className="small" onClick={downloadSimpleBackup}>
          {t('Esporta backup')}
        </button>
        <button className="small ghost" onClick={openData}>
          {t('Apri Dati')}
        </button>
      </span>
    </div>
  )
}

/** Viste «Al tavolo», dadi e regole scaricati a riposo, per non aspettarli durante la partita */
function usePreloadTableViews() {
  useEffect(() => {
    const preload = () => {
      void loadCombat()
      void loadCountdowns()
      void loadDice()
      void loadRules()
    }
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(preload, { timeout: 4000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(preload, 2000)
    return () => window.clearTimeout(id)
  }, [])
}

const goTo = (next: View) => navigate({ view: next })

export default function App() {
  const cardsLayout = useTableUi((s) => s.layout === 'cards')
  const route = useRoute()
  const { view } = route
  const setView = goTo
  const [diceOpen, setDiceOpen] = useState(false)
  const [restOpen, setRestOpen] = useState(false)
  const [rulesOpen, setRulesOpen] = useState<RulesPanelTab | null>(null)
  const [playersOpen, setPlayersOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  useRulesShortcut(useCallback((tab: RulesPanelTab) => setRulesOpen(tab), []))
  const [safetyOpen, setSafetyOpen] = useState(false)
  useSafetyShortcut(useCallback(() => setSafetyOpen(true), []))
  useAppShortcuts(
    useCallback(() => setDiceOpen(true), []),
    useCallback((i: number) => KEYED_VIEWS[i] && goTo(KEYED_VIEWS[i]), []),
  )
  usePreloadTableViews()
  // annulla al tavolo: Ctrl+Z (⌘Z) fuori dai campi di testo e dalle finestre
  useEffect(() => startUndoRecorder(), [])
  // backup completo sul file scelto dal GM a ogni «Nuova sessione» (Chrome, Edge)
  useEffect(() => startFileAutosave(), [])
  // cambi automatici dell'Atmosfera (scena, scontro, Paura, schermo nero), se il GM li ha accesi
  useEffect(() => startAtmosphereDirector(), [])
  // schermo sempre acceso, se il GM l'ha chiesto per questo dispositivo
  useWakeLock()
  useEffect(() => atmosphereRest(restOpen), [restOpen])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') return
      if (hasOpenLayer() || document.querySelector('.drawer')) return
      event.preventDefault()
      setPaletteOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'z') return
      const el = e.target as HTMLElement | null
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return
      if (hasOpenLayer()) return
      e.preventDefault()
      if (e.shiftKey) redoWithNotice()
      else undoWithNotice()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // il titolo della finestra segue la vista (cronologia, schede del browser)
  const navItem = currentNavItem(route)
  const showIcons = view === 'settings' && route.tab === 'icone'
  const viewLabel = showIcons ? t('Catalogo delle icone') : navItem?.label
  useEffect(() => {
    document.title = viewLabel ? `${viewLabel} — Cuore della Tavola` : 'Cuore della Tavola'
  }, [viewLabel])
  const combat = useStore((s) => s.combat)
  const session = useStore((s) => s.session)
  const campaignName = useStore((s) => s.campaign.name)
  const openRules = () => setRulesOpen('rules')
  // dopo il primo import del manuale o di un'avventura si chiede al browser di non cancellare l'archivio
  useEffect(
    () =>
      useStore.subscribe((s, prev) => {
        const imported = (prev.domainCards.length === 0 && s.domainCards.length > 0) || ((prev.campaign.adventures?.length ?? 0) === 0 && (s.campaign.adventures?.length ?? 0) > 0)
        if (imported) void requestPersistOnce()
      }),
    [],
  )

  return (
    <div className="app">
      {/* primo elemento raggiungibile con Tab: salta barra e menu */}
      <button className="skip-link" onClick={() => document.getElementById('contenuto')?.focus()}>
        {t('Vai al contenuto')}
      </button>
      <header className="topbar">
        <div className="brand">
          <img src="/favicon.svg" alt="" />
          <span className="brand-name">Cuore della Tavola</span>
          <small className="muted brand-session">{t('· sessione {n}', { n: session })}</small>
        </div>
        <CampaignSelector />
        <FearTracker />
        <span className="spacer" />
        <button className="ghost search-trigger" aria-label={t('Cerca nel tavolo')} aria-keyshortcuts="Control+k Meta+k" title={t('Cerca nel tavolo (Ctrl+K o ⌘K)')} onClick={() => setPaletteOpen(true)}>
          <Icon name="search" /> <span className="label">{t('Cerca')}</span>
        </button>
        <AudioMiniPlayer />
        {/* sui monitor più stretti restano le icone, con nome accessibile e suggerimento */}
        <div className="topbar-actions" role="group" aria-label={t('Strumenti')}>
          <ImportButton
            label={
              <>
                <Icon name="import" /> <span className="label">{t('Importa…')}</span>
              </>
            }
            ariaLabel={t('Importa un file')}
            title={t('Schede, backup, avventure, manuale, immagini: anche trascinando il file sulla pagina')}
          />
          <button onClick={() => setRulesOpen('tables')} aria-label={t('Tabelle del GM')} title={t('Esiti, Difficoltà, mosse, Paura, conti alla rovescia (tasto t)')}>
            <Icon name="dice" /> <span className="label">{t('Tabelle')}</span>
          </button>
          <button onClick={() => setPlayersOpen(true)} aria-label={t('Giocatori')} title={t('Finestra da mostrare ai giocatori')}>
            <Icon name="screen" /> <span className="label">{t('Giocatori')}</span>
          </button>
          <button onClick={() => setRestOpen(true)} aria-label={t('Riposo')} title={t('Riposo breve, lungo o interludio')}>
            <Icon name="rest" /> <span className="label">{t('Riposo')}</span>
          </button>
          <button onClick={() => setView('settings')} aria-label={t('Dati e backup')} title={t('Backup, importazione e dati locali (tasto 0)')}>
            <Icon name="gear" /> <span className="label">{t('Dati')}</span>
          </button>
        </div>
        <TopbarMenu
          items={[
            { key: 'import', label: <>
                <Icon name="import" /> {t('Importa…')}
              </>, onSelect: pickImportFile },
            { key: 'tables', label: <>
                <Icon name="dice" /> {t('Tabelle del GM')}
              </>, onSelect: () => setRulesOpen('tables') },
            { key: 'rules', label: <>
                <Icon name="book" /> {t('Regole')}
              </>, onSelect: () => setRulesOpen('rules') },
            { key: 'safety', label: <>
                <Icon name="lock" /> {t('Sicurezza e pausa (p)')}
              </>, onSelect: () => setSafetyOpen(true) },
            { key: 'players', label: <>
                <Icon name="screen" /> {t('Giocatori')}
              </>, onSelect: () => setPlayersOpen(true) },
            { key: 'rest', label: <>
                <Icon name="rest" /> {t('Riposo')}
              </>, onSelect: () => setRestOpen(true) },
            { key: 'atmosphere', label: <>
                <Icon name="music" /> {t('Atmosfera')}
              </>, onSelect: () => goTo('atmosphere') },
            { key: 'settings', label: <>
                <Icon name="gear" /> {t('Dati e backup')}
              </>, onSelect: () => goTo('settings') },
          ]}
        />
        <button className="primary dice-button" onClick={() => setDiceOpen(true)} aria-label={t('Tira dadi')} title={t('Tiri di dado (tasto d)')}>
          <Icon name="dice" /> <span className="label">{t('Tira dadi')}</span>
        </button>
      </header>
      <div className="workspace">
      <AppNavigation route={route} combatCount={combat?.adversaries.filter((a) => !a.defeated).length ?? 0} shortcutFor={(item) => { const i = KEYED_VIEWS.indexOf(item); return i < 0 ? null : (i + 1) % 10 }} />
      <main id="contenuto" tabIndex={-1}>
        <SaveAlert openData={() => setView('settings')} />
        {(view !== 'academy' && !showIcons) && (
          <header className={`workspace-heading ${view === 'session' ? 'workspace-heading-live' : ''}`}>
            {navItem && <span className="workspace-heading-icon"><Icon name={navItem.icon} /></span>}
            <div>
              <h1>{view === 'session' ? t('Sessione live') : viewLabel}</h1>
              {view === 'session' && (
                <p>
                  {campaignName} · {t('Sessione {n}', { n: session })}{' '}
                  <button className="small ghost" onClick={requestNewSession}>{t('Inizia nuova sessione')}</button>
                </p>
              )}
            </div>
          </header>
        )}
        <TableWorkspace view={view} diceOpen={diceOpen && !cardsLayout} onCloseDice={() => setDiceOpen(false)}>
        <ErrorBoundary key={view}>
          <Suspense
            fallback={
              <p className="muted view-loading" role="status">
                {t('Caricamento…')}
              </p>
            }
          >
            {view === 'session' && <SessionView go={setView} openRules={openRules} />}
            {view === 'campaign' && <CampaignView />}
            {view === 'party' && <PartyView />}
            {view === 'encounters' && <EncounterView go={setView} />}
            {view === 'combat' && <CombatView go={setView} />}
            {view === 'bestiary' && <BestiaryView />}
            {view === 'countdowns' && <CountdownView />}
            {view === 'atmosphere' && <AtmosphereView />}
            {view === 'narrative' && <NarrativeView />}
            {view === 'reference' && <ReferenceView />}
            {view === 'academy' && <AcademyView />}
            {view === 'settings' && (showIcons ? <IconCatalog /> : <SettingsView />)}
          </Suspense>
        </ErrorBoundary>
        </TableWorkspace>
      </main>
      </div>
      <Suspense fallback={null}>
        {diceOpen && cardsLayout && <DrawerFocus><DicePanel onClose={() => setDiceOpen(false)} /></DrawerFocus>}
        {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} commands={[
          { id: 'dice', title: t('Tira dadi'), icon: 'dice', terms: ['roll', 'duality'], run: () => setDiceOpen(true) },
          { id: 'rules', title: t('Regole al tavolo'), icon: 'study-rules', terms: ['manuale', 'rules'], run: openRules },
          { id: 'tables', title: t('Tabelle del GM'), icon: 'book', run: () => setRulesOpen('tables') },
          { id: 'rest', title: t('Riposo'), icon: 'rest', terms: ['rest', 'interludio'], run: () => setRestOpen(true) },
          { id: 'players', title: t('Schermo giocatori'), icon: 'screen', run: () => setPlayersOpen(true) },
          { id: 'safety', title: t('Sicurezza e pausa'), icon: 'lock', run: () => setSafetyOpen(true) },
          { id: 'undo', title: t('Annulla l’ultima modifica al tavolo'), icon: 'turn', terms: ['undo'], run: undoWithNotice },
          { id: 'redo', title: t('Ripeti l’ultima modifica annullata'), icon: 'turn', terms: ['redo'], run: redoWithNotice },
          { id: 'import', title: t('Importa un file'), icon: 'import', run: pickImportFile },
          { id: 'new-session', title: t('Inizia nuova sessione'), icon: 'session-session', terms: ['nuova sessione', 'new session', 'archivia'], run: requestNewSession },
        ]} />}
        {restOpen && <RestModal onClose={() => setRestOpen(false)} />}
        {rulesOpen && (
          <DrawerFocus>
            <RulesDrawer initialTab={rulesOpen} onClose={() => setRulesOpen(null)} />
          </DrawerFocus>
        )}
        {safetyOpen && <SafetyPanel onClose={() => setSafetyOpen(false)} />}
        {playersOpen && <PlayerScreenControls onClose={() => setPlayersOpen(false)} />}
      </Suspense>
      <ImportHub />
      <NewSessionFlowHost />
      <DialogHost />
    </div>
  )
}
