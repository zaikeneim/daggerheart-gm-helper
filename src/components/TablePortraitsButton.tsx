import { lazy, Suspense, useState } from 'react'
import { t } from '../i18n/i18n.ts'
const TablePortraitsDialog = lazy(() => import('./TablePortraitsDialog.tsx').then((m) => ({ default: m.TablePortraitsDialog })))
/** Un solo ingresso, finestra e galleria caricate soltanto su richiesta. */
export function TablePortraitsButton({ initial, label = t('Immagini al tavolo…') }: { initial?: string; label?: string }) {
  const [open, setOpen] = useState(false)
  return <>
    <button className="small ghost" onClick={() => setOpen(true)}>{label}</button>
    {open && <Suspense fallback={<span role="status">{t('Apertura immagini…')}</span>}><TablePortraitsDialog initial={initial} onClose={() => setOpen(false)} /></Suspense>}
  </>
}
