import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { PlayerScreen } from './views/PlayerScreen.tsx'
import { initTheme } from './theme.ts'
import { registerServiceWorker } from './serviceWorkerClient.ts'
import { dismissNotice, notify } from './components/ui/dialogStore.ts'
import { APP_LANG_KEY, appLang, t } from './i18n/i18n.ts'

// "?schermo=giocatori": finestra per il secondo schermo, in sola lettura
const screen = new URLSearchParams(window.location.search).get('schermo')
const playerScreen = screen === 'giocatori'
const academyScreen = screen === 'academy'
// Questo è il punto di avvio, senza componenti esportati per Fast Refresh.
// oxlint-disable-next-line react/only-export-components
const AcademyPresentation = lazy(() => import('./academy/Presentation.tsx').then((m) => ({ default: m.AcademyPresentation })))
document.documentElement.lang = appLang()
// la lingua cambiata in un'altra finestra (app o schermo giocatori) vale anche qui: si ricarica
window.addEventListener('storage', (event) => {
  if (event.key === APP_LANG_KEY) window.location.reload()
})
// lo schermo giocatori resta scuro: sulla TV il tema chiaro abbaglia
if (!playerScreen) initTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary scope="app">{playerScreen ? <PlayerScreen /> : academyScreen
      ? <Suspense fallback={<p role="status">{t('Apro la presentazione…')}</p>}><AcademyPresentation /></Suspense>
      : <App />}</ErrorBoundary>
  </StrictMode>,
)

if (import.meta.env.PROD) {
  // lo schermo giocatori si aggiorna al prossimo avvio; nell'app il GM sceglie quando aggiornare
  let updateNotice: number | null = null
  registerServiceWorker(
    playerScreen || academyScreen
      ? undefined
      : (apply) => {
          // un solo avviso anche se nel frattempo esce un'altra versione
          if (updateNotice !== null) dismissNotice(updateNotice)
          updateNotice = notify(t('Nuova versione disponibile.'), { kind: 'info', duration: 0, action: { label: t('Aggiorna'), run: apply } })
        },
  )
}
