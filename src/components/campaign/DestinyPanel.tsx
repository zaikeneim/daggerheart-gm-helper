import { lazy, Suspense, useState } from 'react'
import { destinyCounts, destinyStateProblem, isDoomRule } from '../../rules/destiny.ts'
import { useStore } from '../../store/useStore.ts'
const DestinyDialog = lazy(() => import('./DestinyDialog.tsx'))

export function DestinyPanel() {
  const campaign = useStore((s) => s.campaign), [open, setOpen] = useState(false)
  if (campaign.destiny === undefined && !campaign.trackers.some((t) => isDoomRule(t.rule))) return null
  const problem = campaign.destiny === undefined ? null : destinyStateProblem(campaign.destiny)
  const counts = campaign.destiny && !problem ? destinyCounts(campaign.destiny.marked) : null
  return <section className="panel stack" aria-label="Traccia del Destino">
    <div className="row between"><h3>Traccia del Destino</h3><button className="small" onClick={() => setOpen(true)}>Gestisci Traccia del Destino</button></div>
    <small className="muted">Caselle, sottoelenchi e fine sessione. Nessun evento narrativo viene pubblicato o imposto automaticamente.</small>
    {counts ? <div className="row">{counts.map((count, i) => <span className="tag" key={i}>Rango {i + 1}: {count} caselle</span>)}</div> : <small>{problem ?? 'I contatori esistenti restano invariati finché non colleghi esplicitamente le caselle.'}</small>}
    {open && <Suspense fallback={<p role="status">Caricamento Traccia del Destino…</p>}><DestinyDialog onClose={() => setOpen(false)} /></Suspense>}
  </section>
}
