import { lazy, Suspense, useState } from 'react'
import { journeyEncountersAvailable } from '../../rules/journeyEncounters.ts'
import { useStore } from '../../store/useStore.ts'
import { t } from '../../i18n/i18n.ts'

const JourneyEncounterDialog = lazy(() => import('./JourneyEncounterDialog.tsx'))

export function JourneyEncounterPanel() {
  const campaign = useStore((s) => s.campaign), [open, setOpen] = useState(false)
  if (!journeyEncountersAvailable(campaign)) return null
  return <section className="panel stack" aria-label={t('Incontri in viaggio')}>
    <div className="row between"><h3>{t('Incontri in viaggio')}</h3><button className="small" onClick={() => setOpen(true)}>{t('Controlla incontro nell’esagono')}</button></div>
    <small className="muted">{t('Un controllo quando il gruppo entra in un esagono. Il GM sceglie e conduce l’incontro; la Resistenza resta una procedura distinta.')}</small>
    {open && <Suspense fallback={<p role="status">{t('Caricamento incontro…')}</p>}><JourneyEncounterDialog onClose={() => setOpen(false)} /></Suspense>}
  </section>
}
