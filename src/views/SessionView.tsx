import { Fragment, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { BackupReminder } from '../components/BackupReminder.tsx'
import { FirstSteps } from '../components/FirstSteps.tsx'
import { CampaignHistoryModal } from '../components/campaign/CampaignHistoryModal.tsx'
import { CampaignSummary } from '../components/campaign/CampaignSummary.tsx'
import { SessionAgenda } from '../components/campaign/SessionAgenda.tsx'
import { CurrentScene } from '../components/adventure/CurrentScene.tsx'
import { FearGuide } from '../components/FearGuide.tsx'
import { openCampaignTab } from './campaignTab.ts'
import { Empty } from '../components/common.tsx'
import { CountdownCard } from '../components/CountdownCard.tsx'
import { DeathMoveModal, PcQuickCard } from '../components/PcCard.tsx'
import { WhatNow } from '../components/WhatNow.tsx'
import { QuestionsPanel } from '../components/QuestionsPanel.tsx'
import { confirmDialog, notify } from '../components/ui/dialogStore.ts'
import { useStore } from '../store/useStore.ts'
import { timeLabel } from '../utils.ts'
import { currentSessionEvents, draftRecapFromLog } from '../rules/sessionLog.ts'
import { sessionStats } from '../rules/sessionStats.ts'
import { SessionStatsView } from '../components/SessionStatsView.tsx'
import type { View } from '../App.tsx'
import { Icon } from '../components/ui/Icon.tsx'
import { MentionCard, MentionTextarea } from '../components/mentions/Mentions.tsx'
import { usePcsInPlay } from '../components/usePcsInPlay.ts'
import { TablePortraitsButton } from '../components/TablePortraitsButton.tsx'
import { GmDeskLauncher } from '../components/GmDeskLauncher.tsx'
import { SceneKitsButton } from '../components/SceneKitsButton.tsx'
import './sessionWorkspace.css'
import { NO_NPCS } from '../rules/npcs.ts'
import { DEFAULT_PANELS, OPTIONAL_PANELS, PANEL_KEY, PANEL_NAMES, readSessionPanels, type SessionPanel, type SessionPanels } from './sessionPanels.ts'
import { t } from '../i18n/i18n.ts'
import { useTableUi } from '../features/table/actions/tableUi.ts'
import { TableActors } from '../features/table/components/TableActors.tsx'

const CountdownEditor = lazy(() => import('./CountdownView.tsx').then((module) => ({ default: module.CountdownEditor })))

export function SessionView({ go, openRules }: { go: (v: View) => void; openRules?: () => void }) {
  const layout = useTableUi((s) => s.layout)
  const pcs = usePcsInPlay()
  const countdowns = useStore((s) => s.countdowns)
  const log = useStore((s) => s.log)
  const notes = useStore((s) => s.notes)
  const session = useStore((s) => s.session)
  const combat = useStore((s) => s.combat)
  const { setNotes, addLog, endScene, clearLog } = useStore.getState()
  const [archiveModalOpen, setArchiveModalOpen] = useState(false)
  const activeCampaignId = useStore((s) => s.activeCampaignId)
  const [deathPcId, setDeathPcId] = useState<string | null>(null)
  const deathPc = useStore((s) => s.pcs.find((pc) => pc.id === deathPcId))
  // l'avventura in corso: la scena apre la vista; senza, un rimando di una riga
  const hasAdventure = useStore((s) => (s.campaign.adventures ?? []).some((a) => a.status === 'active'))
  const notesPanel = useRef<HTMLElement>(null)
  const [panels, setPanels] = useState(readSessionPanels)
  const [panelMessage, setPanelMessage] = useState('')

  function savePanels(next: SessionPanels) {
    setPanels(next)
    try { localStorage.setItem(PANEL_KEY, JSON.stringify(next)) } catch { /* valido per questa visita */ }
  }

  function movePanel(panel: SessionPanel, from: number, offset: -1 | 1, button: HTMLButtonElement) {
    const to = from + offset
    if (to < 0 || to >= panels.order.length) return
    const order = [...panels.order]
    order.splice(from, 1)
    order.splice(to, 0, panel)
    savePanels({ ...panels, order })
    setPanelMessage(t('{PANEL_NAMES}, posizione {to} di {orderCount}.', { PANEL_NAMES: PANEL_NAMES[panel], to: to + 1, orderCount: order.length }))
    requestAnimationFrame(() => { if (button.isConnected) button.focus() })
  }

  const panelContent: Record<SessionPanel, ReactNode> = {
    countdowns: (
      <section className="panel" aria-labelledby="titolo-conti-in-sessione">
        <div className="row between">
          <h3 id="titolo-conti-in-sessione"><Icon name="session-countdown" />{' '}{t('Conti alla rovescia')}</h3>
          <div className="row tight">
            <SessionCountdownButton key={activeCampaignId} />
            <button className="small ghost" onClick={() => go('countdowns')}>{t('Gestisci')}</button>
          </div>
        </div>
        {countdowns.length === 0 ? <p className="muted">{t('Nessun conto alla rovescia attivo.')}</p> : (
          <div className="stack">
            {countdowns.map((cd) => <CountdownCard key={cd.id} cd={cd} compact />)}
          </div>
        )}
      </section>
    ),
    agenda: <SessionAgenda key={activeCampaignId} />,
    fear: <FearGuide />,
    npcs: <SessionNpcReference key={activeCampaignId} />,
    suggestions: (
      <details className="panel session-moves">
        <summary><Icon name="session-gm-move" />{' '}{t('Cosa succede ora?')}</summary>
        <WhatNow />
        <details>
          <summary>{t('Domande ai giocatori (legate alla scena)')}</summary>
          <QuestionsPanel defaultMoment="apertura" compact />
        </details>
      </details>
    ),
    campaign: <CampaignSummary onOpen={() => go('campaign')} />,
  }

  return (
    <div className="stack session-workspace">
      <SessionNavigation />
      {combat && (
        <div className="callout fear row between">
          <span>
            {t('Scontro in corso:')}{' '}<b>{combat.name}</b> ({t('{count} avversari attivi)', { count: combat.adversaries.filter((a) => !a.defeated).length })}
          </span>
          <button className="small" onClick={() => go('combat')}>
            {t('Vai allo scontro')}
          </button>
        </div>
      )}

      <BackupReminder />

      {/* 1. La scena in atto, prima di tutto il resto */}
      <section className="panel session-scene stack" aria-labelledby="sessione-scena">
        <div className="row between session-scene-heading">
          <h2 id="sessione-scena" tabIndex={-1}><Icon name="session-scene" />{' '}{t('Scena in atto')}</h2>
          <div className="row tight">
            {openRules && <button className="small" onClick={openRules}><Icon name="study-rules" />{' '}{t('Regole al tavolo')}</button>}
            <button className="small" onClick={() => notesPanel.current?.querySelector('textarea')?.focus()}><Icon name="edit" />{' '}{t('Appunti')}</button>
            <SessionFullscreen />
          </div>
        </div>
        {hasAdventure ? (
          <CurrentScene onOpen={() => openCampaignTab('adventure')} />
        ) : (
          <small className="muted">
            {t('Nessuna avventura in corso.')}{' '}
            <button className="small ghost" onClick={() => openCampaignTab('adventure')}>
              {t('Scegli o importa un’avventura')}
            </button>
          </small>
        )}
        <div className="row tight session-scene-tools">
          <TablePortraitsButton />
          <SceneKitsButton />
        </div>
        <GmDeskLauncher />
      </section>
      {!pcs.length && <FirstSteps />}

      <div className="session-operation-grid">
      {/* 2. Risorse del tavolo: Paura, tracciati e conti alla rovescia, cosa fare dopo un tiro */}
      {/* 3. Il gruppo */}
      <section className="session-party stack" aria-labelledby="sessione-gruppo">
        <div className="row between">
          <h2 id="sessione-gruppo" tabIndex={-1}>{t('Il gruppo')}</h2>
          <div className="row tight">
            <button className="small" onClick={endScene} title={t('Termina gli effetti di scena e azzera i riflettori')}>
              {t('Nuova scena')}
            </button>
            <button className="small" onClick={() => go('party')}>
              {t('Gestisci PG')}
            </button>
          </div>
        </div>
        {pcs.length === 0 ? (
          <Empty>
            {t('Nessun personaggio.')}{' '}<button onClick={() => go('party')}>{t('Crea il primo PG')}</button>
          </Empty>
        ) : (
          layout === 'compact' ? <TableActors /> : <div className="session-pc-grid">
            {pcs.map((pc) => (
              <PcQuickCard key={pc.id} pc={pc} compact onDeathMove={(pc) => setDeathPcId(pc.id)} />
            ))}
          </div>
        )}
      </section>
      <aside className="session-controls stack" aria-labelledby="sessione-risorse">
        <h2 id="sessione-risorse" tabIndex={-1}>{t('Risorse e Paura')}</h2>
        {panels.order.filter((panel) => !panels.hidden.includes(panel)).map((panel) => <Fragment key={panel}>{panelContent[panel]}</Fragment>)}
        <details className="panel session-moves">
          <summary><Icon name="gear" />{' '}{t('Personalizza plancia')}</summary>
          <div className="stack tight">
            <ol className="session-panel-order" aria-label={t('Ordine dei pannelli')}>
              {panels.order.map((panel, index) => (
                <li className="row between tight" key={panel}>
                  {OPTIONAL_PANELS.has(panel) ? (
                    <label>
                      <input type="checkbox" checked={!panels.hidden.includes(panel)} onChange={(event) => savePanels({
                        ...panels,
                        hidden: event.target.checked ? panels.hidden.filter((item) => item !== panel) : [...panels.hidden, panel],
                      })} />
                      {PANEL_NAMES[panel]}
                    </label>
                  ) : <span>{PANEL_NAMES[panel]}</span>}
                  <span className="row tight">
                    <button type="button" className="small ghost" aria-disabled={index === 0} aria-label={t('Sposta {PANEL_NAMES} prima', { PANEL_NAMES: PANEL_NAMES[panel] })} onClick={(event) => movePanel(panel, index, -1, event.currentTarget)}>{t('Su')}</button>
                    <button type="button" className="small ghost" aria-disabled={index === panels.order.length - 1} aria-label={t('Sposta {PANEL_NAMES} dopo', { PANEL_NAMES: PANEL_NAMES[panel] })} onClick={(event) => movePanel(panel, index, 1, event.currentTarget)}>{t('Giù')}</button>
                  </span>
                </li>
              ))}
            </ol>
            <button type="button" className="small ghost" onClick={() => { savePanels(DEFAULT_PANELS); setPanelMessage(t('Pannelli ripristinati.')) }}>{t('Ripristina pannelli')}</button>
            <span className="sr-only" role="status">{panelMessage}</span>
          </div>
        </details>
      </aside>
      </div>
      {!!pcs.length && <FirstSteps />}

      {/* 4. Note e diario della sessione */}
      <h2 id="sessione-diario" className="session-block-title">{t('Note e diario')}</h2>
      <div className="grid cols-2">
        <section className="panel" ref={notesPanel}>
          <div className="row between">
            <h3>{t('Note di sessione')}</h3>
            <button className="small" onClick={() => setArchiveModalOpen(true)}>
              <Icon name="archive" />{' '}{t('Archivia nello storico')}
            </button>
          </div>
          <MentionTextarea id="sessione-note" rows={6} value={notes} onChange={setNotes} aria-label={t('Note di sessione')} placeholder={t('Nomi, indizi, promesse e fili narrativi da riprendere…')} />
          <div className="row">
            <button className="small" disabled={!notes.trim()} onClick={() => notes.trim() && addLog('note', notes.trim().split('\n').slice(-1)[0])}>
              {t('Copia l\'ultima riga nel diario')}
            </button>
          </div>
        </section>
        <section className="panel">
          <div className="row between">
            <h3>{t('Diario')}</h3>
            {log.length > 0 && (
              <button className="small ghost" onClick={async () => (await confirmDialog({ title: t('Svuotare il diario?'), message: t('Tutte le voci del diario verranno cancellate. I riepiloghi archiviati nello storico della campagna restano.'), confirmLabel: t('Svuota'), danger: true })) && clearLog()}>
                {t('Svuota')}
              </button>
            )}
          </div>
          {log.length > 0 && (
            <details className="session-stats-box">
              <summary>{t('Statistiche della sessione {session}', { session })}</summary>
              <SessionStatsView stats={sessionStats(currentSessionEvents(log), pcs)} />
            </details>
          )}
          {log.length === 0 ? (
            <p className="muted">{t('Tiri, danni, Paura e riposi compaiono qui.')}</p>
          ) : (
            <ul className="log">
              {log.slice(0, 120).map((l) => (
                <li key={l.id}>
                  <time>{timeLabel(l.ts)}</time>
                  <span className={`k-${l.kind}`}>{l.text}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {archiveModalOpen && (
        <CampaignHistoryModal
          initial={{
            session,
            title: t('Sessione {session}', { session }),
            playerRecap: '',
            gmNotes: notes,
          }}
          logDraft={draftRecapFromLog(currentSessionEvents(log))}
          offerSnapshot
          onClose={() => setArchiveModalOpen(false)}
        />
      )}
      {deathPc && <DeathMoveModal pc={deathPc} onClose={() => setDeathPcId(null)} />}
    </div>
  )
}

function SessionCountdownButton() {
  const [open, setOpen] = useState(false)
  return <>
    <button className="small" onClick={() => setOpen(true)} aria-label={t('Nuovo conto alla rovescia')}>{t('Nuovo')}</button>
    {open && <Suspense fallback={<span role="status">{t('Apro il conto…')}</span>}>
      <CountdownEditor onClose={() => setOpen(false)} />
    </Suspense>}
  </>
}

function SessionNavigation() {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = ref.current!
    const workspace = nav.parentElement!
    const header = document.querySelector('.topbar')
    const measure = () => {
      workspace.style.setProperty('--session-header-height', `${header?.getBoundingClientRect().height ?? 0}px`)
      workspace.style.setProperty('--session-nav-height', `${nav.getBoundingClientRect().height}px`)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(nav)
    if (header) observer.observe(header)
    return () => observer.disconnect()
  }, [])

  function jumpTo(id: string) {
    const target = ref.current?.parentElement?.querySelector<HTMLElement>(`#${id}`)
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }

  return <nav ref={ref} className="session-section-nav" aria-label={t('Sezioni della sessione')}>
    <button type="button" className="small ghost" aria-controls="sessione-scena" onClick={() => jumpTo('sessione-scena')}><Icon name="session-scene" /> {t('Scena')}</button>
    <button type="button" className="small ghost" aria-controls="sessione-gruppo" onClick={() => jumpTo('sessione-gruppo')}><Icon name="session-session" /> {t('Il gruppo')}</button>
    <button type="button" className="small ghost" aria-controls="sessione-risorse" onClick={() => jumpTo('sessione-risorse')}><Icon name="resource-fear" /> {t('Risorse e Paura')}</button>
    <button type="button" className="small ghost" aria-controls="sessione-note" onClick={() => jumpTo('sessione-note')}><Icon name="edit" /> {t('Note e diario')}</button>
  </nav>
}

function SessionNpcReference() {
  const npcs = useStore((s) => s.campaign.npcs ?? NO_NPCS)
  const [id, setId] = useState('')
  const npc = npcs.find((entry) => entry.id === id) ?? npcs[0]
  if (!npc) return null
  return <details className="panel session-moves">
    <summary><Icon name="session-npc" />{' '}{t('PNG e segreti')}</summary>
    <div className="stack">
      <label className="field">{t('PNG da consultare')}
        <select value={npc.id} onChange={(e) => setId(e.target.value)}>
          {npcs.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </select>
      </label>
      <MentionCard target={{ kind: 'npc', name: npc.name, id: npc.id }} />
      {npc.notes && <div><strong><Icon name="narrative-gm-only" />{' '}{t('Note riservate al GM')}</strong>
        <p className="session-private-notes">{npc.notes}</p>
      </div>}
    </div>
  </details>
}

function SessionFullscreen() {
  const [active, setActive] = useState(Boolean(document.fullscreenElement))
  const enteredHere = useRef(false)
  useEffect(() => {
    const changed = () => {
      setActive(Boolean(document.fullscreenElement))
      if (!document.fullscreenElement) enteredHere.current = false
    }
    document.addEventListener('fullscreenchange', changed)
    return () => {
      document.removeEventListener('fullscreenchange', changed)
      if (enteredHere.current && document.fullscreenElement === document.documentElement) {
        void document.exitFullscreen().catch(() => undefined)
      }
    }
  }, [])
  if (!document.fullscreenEnabled) return null
  async function toggle() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else {
        await document.documentElement.requestFullscreen()
        enteredHere.current = true
      }
    } catch {
      notify(t('Il browser non ha consentito il cambio di schermo.'), { kind: 'warning' })
    }
  }
  return <button className="small" aria-pressed={active} onClick={() => void toggle()}>
    <Icon name={active ? 'collapse' : 'expand'} /> {active ? t('Esci da schermo intero') : t('Schermo intero')}
  </button>
}
