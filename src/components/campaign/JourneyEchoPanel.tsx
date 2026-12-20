import { lazy, Suspense, useState } from 'react'
import { journeyEncountersAvailable } from '../../rules/journeyEncounters.ts'
import { useStore } from '../../store/useStore.ts'

const JourneyEchoDialog = lazy(() => import('./JourneyEchoDialog.tsx'))

export function JourneyEchoPanel() {
  const campaign = useStore((s) => s.campaign), [open, setOpen] = useState(false)
  if (!journeyEncountersAvailable(campaign)) return null
  const echoes = campaign.journeyEchoes?.echoes
  return <section className="panel stack" aria-label="Echi dell’Anima">
    <div className="row between"><h3>Echi dell’Anima</h3><button onClick={() => setOpen(true)}>{echoes ? 'Raccogli una nuova Eco…' : 'Registra Echi già posseduti…'}</button></div>
    <small>{Array.isArray(echoes) ? `${echoes.length}/10 Echi registrate, inclusa quella iniziale.` : 'Una Eco iniziale e nove ulteriori. Ogni nuova Eco fa avanzare il gruppo con le scelte di livello.'}</small>
    {open && <Suspense fallback={<p role="status">Apertura degli Echi…</p>}><JourneyEchoDialog onClose={() => setOpen(false)} /></Suspense>}
  </section>
}
