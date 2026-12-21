import { lazy, Suspense, useState } from 'react'
import { revelationsAvailable, revelationsProblem } from '../../rules/revelations.ts'
import { useStore } from '../../store/useStore.ts'
import { t } from '../../i18n/i18n.ts'

const RevelationsDialog = lazy(() => import('./RevelationsDialog.tsx'))
const WeredragonDialog = lazy(() => import('./WeredragonDialog.tsx'))
const WeredragonCurseDialog = lazy(() => import('./WeredragonCurseDialog.tsx'))
export function RevelationsPanel() {
  const campaign = useStore((s) => s.campaign), [open, setOpen] = useState(false)
  const [benefits, setBenefits] = useState(false)
  const [curses, setCurses] = useState(false)
  if (!revelationsAvailable(campaign)) return null
  const reading = campaign.revelations, invalid = reading === undefined ? null : revelationsProblem(reading)
  return <section className="panel stack" aria-label={t('Rivelazioni dell’Astromante')}>
    <div className="row between"><h3>{t('Rivelazioni dell’Astromante')}</h3><button onClick={() => setOpen(true)}>{t('Gestisci lettura del cielo notturno')}</button></div>
    <small>{invalid ?? (reading ? t('Dadi conservati: {v} · {assignments}', { v: reading.dice.join(', '), assignments: reading.assignments ? t('cinque colonne assegnate') : t('da assegnare') }) : t('Cinque d6 collettivi, un dado per ciascuna rivelazione. Gli esiti restano privati del GM.'))}</small>
    <button onClick={() => setBenefits(true)}>{t('Gestisci alleato potente e Chiavi')}</button>
    <button onClick={() => setCurses(true)}>{t('Gestisci maledizioni e recupero equipaggiamento')}</button>
    {curses && <Suspense fallback={<p role="status">{t('Caricamento maledizioni…')}</p>}><WeredragonCurseDialog onClose={() => setCurses(false)} /></Suspense>}
    {benefits && <Suspense fallback={<p role="status">{t('Caricamento benefici del Regno…')}</p>}><WeredragonDialog onClose={() => setBenefits(false)} /></Suspense>}
    {open && <Suspense fallback={<p role="status">{t('Caricamento Rivelazioni…')}</p>}><RevelationsDialog onClose={() => setOpen(false)} /></Suspense>}
  </section>
}
