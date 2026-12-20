import { lazy, Suspense, useState } from 'react'
import { useStore } from '../store/useStore.ts'
import { t } from '../i18n/i18n.ts'
const SceneKits = lazy(() => import('./SceneKits.tsx').then((m) => ({ default: m.SceneKits })))
export function SceneKitsButton() {
  const [open, setOpen] = useState(false)
  const campaignId = useStore((s) => s.activeCampaignId)
  return <><button className="small" onClick={() => setOpen(true)}>{t('Pacchetti scena…')}</button>{open && <Suspense fallback={<span role="status">{t('Caricamento pacchetti…')}</span>}><SceneKits key={campaignId} campaignId={campaignId} onClose={() => setOpen(false)} /></Suspense>}</>
}
