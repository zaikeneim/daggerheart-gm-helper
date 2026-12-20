import { lazy, Suspense, useState } from 'react'
import { revelationsAvailable, revelationsProblem } from '../../rules/revelations.ts'
import { useStore } from '../../store/useStore.ts'

const RevelationsDialog = lazy(() => import('./RevelationsDialog.tsx'))
const WeredragonDialog = lazy(() => import('./WeredragonDialog.tsx'))
const WeredragonCurseDialog = lazy(() => import('./WeredragonCurseDialog.tsx'))
export function RevelationsPanel() {
  const campaign = useStore((s) => s.campaign), [open, setOpen] = useState(false)
  const [benefits, setBenefits] = useState(false)
  const [curses, setCurses] = useState(false)
  if (!revelationsAvailable(campaign)) return null
  const reading = campaign.revelations, invalid = reading === undefined ? null : revelationsProblem(reading)
  return <section className="panel stack" aria-label="Rivelazioni dell’Astromante">
    <div className="row between"><h3>Rivelazioni dell’Astromante</h3><button onClick={() => setOpen(true)}>Gestisci lettura del cielo notturno</button></div>
    <small>{invalid ?? (reading ? `Dadi conservati: ${reading.dice.join(', ')} · ${reading.assignments ? 'cinque colonne assegnate' : 'da assegnare'}` : 'Cinque d6 collettivi, un dado per ciascuna rivelazione. Gli esiti restano privati del GM.')}</small>
    <button onClick={() => setBenefits(true)}>Gestisci alleato potente e Chiavi</button>
    <button onClick={() => setCurses(true)}>Gestisci maledizioni e recupero equipaggiamento</button>
    {curses && <Suspense fallback={<p role="status">Caricamento maledizioni…</p>}><WeredragonCurseDialog onClose={() => setCurses(false)} /></Suspense>}
    {benefits && <Suspense fallback={<p role="status">Caricamento benefici del Regno…</p>}><WeredragonDialog onClose={() => setBenefits(false)} /></Suspense>}
    {open && <Suspense fallback={<p role="status">Caricamento Rivelazioni…</p>}><RevelationsDialog onClose={() => setOpen(false)} /></Suspense>}
  </section>
}
