import { useState } from 'react'
import { AdventurePanel } from '../components/adventure/AdventurePanel.tsx'
import { CampaignHistoryPanel } from '../components/campaign/CampaignHistoryPanel.tsx'
import { CampaignCalendarPanel } from '../components/campaign/CampaignCalendarPanel.tsx'
import { AndaluriaHuntPanel } from '../components/campaign/AndaluriaHuntPanel.tsx'
import { CampaignImport } from '../components/campaign/CampaignImport.tsx'
import { downloadCampaignMarkdown } from '../components/campaign/exportCampaign.ts'
import { CampaignStartGuide } from '../components/campaign/CampaignStartGuide.tsx'
import { Icon } from '../components/ui/Icon.tsx'
import { Complexity, FrameEditor, FrameLibrary, FrameReader, FrameTags } from '../components/campaign/FrameViews.tsx'
import { LocationsPanel } from '../components/campaign/LocationsPanel.tsx'
import { MapPanel } from '../components/campaign/MapPanel.tsx'
import { NpcsPanel } from '../components/campaign/NpcsPanel.tsx'
import { SessionZeroPanel } from '../components/campaign/SessionZeroPanel.tsx'
import { ToolsPanel } from '../components/campaign/ToolsPanel.tsx'
import { Empty, Field, Modal } from '../components/common.tsx'
import { PdfImport } from '../components/PdfImport.tsx'
import { blankFrame } from '../store/factories.ts'
import { useStore } from '../store/useStore.ts'
import type { CampaignFrame } from '../types.ts'
import { navigate, tabFromSlug, useRoute } from '../router.ts'
import { CAMPAIGN_TAB_SLUG, type CampaignTab } from './campaignTab.ts'
import { confirmDialog, notify } from '../components/ui/dialogStore.ts'
import { GroupedTabs, type TabGroup } from '../components/ui/GroupedTabs.tsx'
import { FRAME_PRESETS, presetFor } from '../rules/campaign.ts'

type Tab = CampaignTab

/** Schede per compito: cosa si gioca, il mondo, come si prepara */
const TAB_GROUPS: TabGroup<Tab>[] = [
  { label: 'Gioca', tabs: [{ key: 'adventure', label: 'Avventura' }, { key: 'history', label: 'Storico' }, { key: 'calendar', label: 'Calendario' }] },
  {
    label: 'Mondo',
    tabs: [
      { key: 'frame', label: 'Modello di campagna' },
      { key: 'locations', label: 'Luoghi' },
      { key: 'map', label: 'Mappa' },
      { key: 'npcs', label: 'PNG' },
    ],
  },
  { label: 'Preparazione', tabs: [{ key: 'sessionZero', label: 'Sessione zero' }, { key: 'tools', label: 'Strumenti' }] },
]

export function CampaignView() {
  const campaign = useStore((s) => s.campaign)
  const frames = useStore((s) => s.campaignFrames)
  const { setCampaign, adoptFrame } = useStore.getState()
  // la scheda è nell'indirizzo (#/campagna/mappa): ricarica, Indietro e link diretti la ritrovano
  const tab = tabFromSlug(CAMPAIGN_TAB_SLUG, useRoute().tab, 'frame')
  const setTab = (next: Tab) => navigate({ view: 'campaign', tab: CAMPAIGN_TAB_SLUG[next] }, { replace: true })
  const [browsing, setBrowsing] = useState(false)
  const [reading, setReading] = useState<CampaignFrame | null>(null)
  const [editing, setEditing] = useState<CampaignFrame | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [campaignImportOpen, setCampaignImportOpen] = useState(false)
  const frame = campaign.frame
  const showLibrary = !frame || browsing

  return (
    <div className="stack">
      <CampaignStartGuide />
      <section className="panel stack">
        <div className="row between">
          <input
            className="grow"
            style={{ fontFamily: 'var(--font-title)', fontSize: '1.3rem', maxWidth: 520 }}
            value={campaign.name}
            onChange={(e) => setCampaign({ name: e.target.value })}
            aria-label="Nome della campagna"
          />
          <span className="row tight">
            {frame && <Complexity value={frame.complexity} />}
            <button onClick={() => setCampaignImportOpen(true)} title="Una campagna intera da Markdown, Word o PDF: modello, luoghi, avventure, PG, PNG, compendio">
              <Icon name="import" /> Importa campagna…
            </button>
            <button
              onClick={async () => {
                const { adventures, skipped } = await downloadCampaignMarkdown()
                notify(`Campagna esportata in Markdown${adventures ? `, con ${adventures} ${adventures === 1 ? 'avventura' : 'avventure'}` : ''}.${skipped ? ` ${skipped} non esportabili (PDF ufficiali) restano solo in questo browser.` : ''} Si reimporta con «Importa campagna».`, { kind: 'success' })
              }}
              title="Tutta la campagna in un documento .md, nel formato di «Importa campagna»: senza i testi dei manuali"
            >
              <Icon name="download" /> Esporta campagna (.md)
            </button>
          </span>
        </div>
        {frame ? (
          <>
            <div className="row tight">
              <b>{frame.name}</b>
              <span className="muted">— {frame.tagline}</span>
            </div>
            <FrameTags frame={frame} />
          </>
        ) : (
          <small className="muted">Nessun modello di campagna: sceglierne uno dà alla campagna presentazione, principi, domande per la sessione zero e meccaniche dedicate.</small>
        )}
        <GroupedTabs groups={TAB_GROUPS} active={tab} onSelect={setTab} label="Sezioni della campagna" />
      </section>

      {tab === 'frame' && (
        <>
          {frame && !browsing && (
            <>
              <div className="row between">
                <h2>{frame.name}</h2>
                <span className="row tight">
                  <button onClick={() => setBrowsing(true)}>Cambia modello</button>
                  <button className="ghost" onClick={async () => (await confirmDialog({ title: 'Togliere il modello dalla campagna?', message: 'Tracciati e note restano.', confirmLabel: 'Togli il modello' })) && adoptFrame(null, false)}>
                    Nessun modello
                  </button>
                </span>
              </div>
              <FrameReader key={frame.id} frame={frame} />
            </>
          )}
          {showLibrary && (
            <div className="stack">
              <div className="row between">
                <h2>Modelli di campagna</h2>
                <span className="row tight">
                  {frame && (
                    <button className="ghost" onClick={() => setBrowsing(false)}>
                      Torna al modello in uso
                    </button>
                  )}
                  <button onClick={() => setImportOpen(true)}>Importa dal manuale</button>
                  <button className="primary" onClick={() => setEditing(blankFrame())}>
                    + Modello personalizzato
                  </button>
                </span>
              </div>
              {frames.length === 0 ? (
                <Empty>
                  Nessun modello di campagna. Importa il PDF del manuale (6 modelli con le loro mappe) oppure crea il tuo.
                  <br />
                  <button className="primary" style={{ marginTop: '0.6rem' }} onClick={() => setImportOpen(true)}>
                    Importa dal PDF del manuale
                  </button>
                </Empty>
              ) : (
                <FrameLibrary onRead={setReading} onEdit={setEditing} onAdopted={() => setBrowsing(false)} />
              )}
            </div>
          )}
          <Field label="Note di campagna (fili narrativi, segreti, idee per gli archi)">
            <textarea rows={5} value={campaign.notes} onChange={(e) => setCampaign({ notes: e.target.value })} />
          </Field>
        </>
      )}
      {tab === 'adventure' && <AdventurePanel />}
      {tab === 'sessionZero' && <SessionZeroPanel />}
      {tab === 'history' && <CampaignHistoryPanel />}
      {tab === 'calendar' && <CampaignCalendarPanel />}
      {tab === 'map' && <MapPanel />}
      {tab === 'locations' && <LocationsPanel />}
      {tab === 'npcs' && <NpcsPanel />}
      {tab === 'tools' && <><ToolsPanel />{(campaign.andaluriaHunt !== undefined || presetFor(frame?.id) === FRAME_PRESETS['dark-heart-of-andaluria']) && <AndaluriaHuntPanel />}</>}

      {reading && (
        <Modal title={reading.name} onClose={() => setReading(null)} wide>
          <small className="muted">{reading.tagline}</small>
          <FrameTags frame={reading} />
          <FrameReader frame={reading} />
          {reading.sessionZeroQuestions.length > 0 && (
            <details>
              <summary>Domande della sessione zero ({reading.sessionZeroQuestions.length})</summary>
              <ul>
                {reading.sessionZeroQuestions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </details>
          )}
        </Modal>
      )}
      {editing && <FrameEditor initial={editing} onClose={() => setEditing(null)} />}
      {campaignImportOpen && <CampaignImport onClose={() => setCampaignImportOpen(false)} />}
      {importOpen && (
        <Modal title="Importa il compendio dal manuale" onClose={() => setImportOpen(false)}>
          <PdfImport />
        </Modal>
      )}
    </div>
  )
}
