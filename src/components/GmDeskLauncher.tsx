import { lazy, Suspense, useState } from 'react'
import { useStore } from '../store/useStore.ts'
import { Icon } from './ui/Icon.tsx'
import { t } from '../i18n/i18n.ts'
const GmDesk = lazy(() => import('./GmDesk.tsx').then((m) => ({ default: m.GmDesk })))
export function GmDeskLauncher() {
  const campaignId = useStore((s) => s.activeCampaignId)
  return <DeskLauncher key={campaignId} />
}
function DeskLauncher() {
  const hasPins = useStore((s) => !!s.campaign.gmDesk?.pins?.length)
  const [open, setOpen] = useState<boolean | null>(null)
  const shown = open ?? hasPins
  return <section className="stack tight">
    <div><button className="small ghost" aria-expanded={shown} onClick={() => setOpen(!shown)}><Icon name="book" />{' '}{t('Riferimenti del GM')}</button></div>
    {shown && <Suspense fallback={<p role="status">{t('Caricamento dei riferimenti…')}</p>}><GmDesk /></Suspense>}
  </section>
}
