import { lazy, Suspense, useMemo, useState } from 'react'
import { journeyEncountersAvailable } from '../../rules/journeyEncounters.ts'
import { parseJourneyTables } from '../../rules/journeyTables.ts'
import type { JourneyGenerationKind } from '../../rules/journeyGeneration.ts'
import { useStore } from '../../store/useStore.ts'

const JourneyGenerationDialog = lazy(() => import('./JourneyGenerationDialog.tsx'))

export function JourneyGenerationPanel() {
  const campaign = useStore((s) => s.campaign), [kind, setKind] = useState<JourneyGenerationKind | null>(null)
  const source = campaign.frame?.sections?.mechanics ?? ''
  const parsed = useMemo(() => parseJourneyTables(source), [source])
  if (!journeyEncountersAvailable(campaign)) return null
  return <section className="panel stack" aria-label="Generazione del Cammino">
    <h3>Regioni e santuari del Cammino</h3>
    <small>Usa le tabelle del modello italiano importato dal tuo manuale. Ogni risultato aggiuntivo richiede un nuovo tiro confermato. Salvi solo la bozza scelta nei Luoghi; nessun avversario, mappa o premio viene applicato automaticamente.</small>
    {!parsed.tables && <p role="status">Importa il modello italiano del Cammino con tutte le tabelle di generazione. Le sezioni originali restano consultabili in Modello di campagna.</p>}
    <div className="row tight"><button disabled={!parsed.tables} onClick={() => setKind('region')}>Genera regione…</button><button disabled={!parsed.tables} onClick={() => setKind('sanctuary')}>Genera santuario e nome…</button></div>
    {kind && <Suspense fallback={<p role="status">Apertura generazione…</p>}><JourneyGenerationDialog kind={kind} onClose={() => setKind(null)} /></Suspense>}
  </section>
}
