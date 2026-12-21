import { lazy, Suspense, useState } from 'react'
import { destinyCounts, destinyStateProblem, isDoomRule } from '../../rules/destiny.ts'
import { useStore } from '../../store/useStore.ts'
import { t } from '../../i18n/i18n.ts'
const DestinyDialog = lazy(() => import('./DestinyDialog.tsx'))

export function DestinyPanel() {
  const campaign = useStore((s) => s.campaign), [open, setOpen] = useState(false)
  if (campaign.destiny === undefined && !campaign.trackers.some((item) => isDoomRule(item.rule))) return null
  const problem = campaign.destiny === undefined ? null : destinyStateProblem(campaign.destiny)
  const counts = campaign.destiny && !problem ? destinyCounts(campaign.destiny.marked) : null
  return <section className="panel stack" aria-label={t('Traccia del Destino')}>
    <div className="row between"><h3>{t('Traccia del Destino')}</h3><button className="small" onClick={() => setOpen(true)}>{t('Gestisci Traccia del Destino')}</button></div>
    <small className="muted">{t('Caselle, sottoelenchi e fine sessione. Nessun evento narrativo viene pubblicato o imposto automaticamente.')}</small>
    {counts ? <div className="row">{counts.map((count, i) => <span className="tag" key={i}>{t('Rango {n}: {count} caselle', { n: i + 1, count })}</span>)}</div> : <small>{problem ?? t('I contatori esistenti restano invariati finché non colleghi esplicitamente le caselle.')}</small>}
    {open && <Suspense fallback={<p role="status">{t('Caricamento Traccia del Destino…')}</p>}><DestinyDialog onClose={() => setOpen(false)} /></Suspense>}
  </section>
}
