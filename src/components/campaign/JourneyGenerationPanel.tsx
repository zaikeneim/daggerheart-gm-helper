import { lazy, Suspense, useMemo, useState } from 'react'
import { journeyEncountersAvailable } from '../../rules/journeyEncounters.ts'
import { parseJourneyTables } from '../../rules/journeyTables.ts'
import type { JourneyGenerationKind } from '../../rules/journeyGeneration.ts'
import { useStore } from '../../store/useStore.ts'
import { t } from '../../i18n/i18n.ts'

const JourneyGenerationDialog = lazy(() => import('./JourneyGenerationDialog.tsx'))

export function JourneyGenerationPanel() {
  const campaign = useStore((s) => s.campaign), [kind, setKind] = useState<JourneyGenerationKind | null>(null)
  const source = campaign.frame?.sections?.mechanics ?? ''
  const parsed = useMemo(() => parseJourneyTables(source), [source])
  if (!journeyEncountersAvailable(campaign)) return null
  return <section className="panel stack" aria-label={t('Generazione del Cammino')}>
    <h3>{t('Regioni e santuari del Cammino')}</h3>
    <small>{t('Usa le tabelle del modello italiano importato dal tuo manuale. Ogni risultato aggiuntivo richiede un nuovo tiro confermato. Salvi solo la bozza scelta nei Luoghi; nessun avversario, mappa o premio viene applicato automaticamente.')}</small>
    {!parsed.tables && <p role="status">{t('Importa il modello italiano del Cammino con tutte le tabelle di generazione. Le sezioni originali restano consultabili in Modello di campagna.')}</p>}
    <div className="row tight"><button disabled={!parsed.tables} onClick={() => setKind('region')}>{t('Genera regione…')}</button><button disabled={!parsed.tables} onClick={() => setKind('sanctuary')}>{t('Genera santuario e nome…')}</button></div>
    {kind && <Suspense fallback={<p role="status">{t('Apertura generazione…')}</p>}><JourneyGenerationDialog kind={kind} onClose={() => setKind(null)} /></Suspense>}
  </section>
}
