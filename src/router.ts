import { useMemo, useSyncExternalStore } from 'react'

/**
 * Rotte nell'indirizzo (`#/campagna/avventura`), senza dipendenze: Indietro e Avanti,
 * ricarica sulla stessa vista, link diretti. Lo schermo giocatori resta `?schermo=giocatori`.
 */

export type View = 'session' | 'campaign' | 'party' | 'encounters' | 'combat' | 'bestiary' | 'countdowns' | 'atmosphere' | 'narrative' | 'reference' | 'academy' | 'settings'

export interface Route {
  view: View
  /** Scheda interna della vista, come appare nell'indirizzo («avventura», «armi», «storia») */
  tab?: string
  /** Elemento aperto: PG selezionato, scheda delle regole */
  id?: string
}

export const VIEW_SLUG: Record<View, string> = {
  session: 'sessione',
  combat: 'scontro',
  countdowns: 'conti',
  atmosphere: 'atmosfera',
  campaign: 'campagna',
  party: 'pg',
  encounters: 'prepara',
  narrative: 'narrativa',
  bestiary: 'compendio',
  reference: 'regole',
  academy: 'academy',
  settings: 'dati',
}

const SLUG_VIEW = Object.fromEntries(Object.entries(VIEW_SLUG).map(([view, slug]) => [slug, view as View])) as Record<string, View>

export function parseRoute(hash: string): Route {
  const parts = hash
    .replace(/^#\/?/, '')
    .split('/')
    .filter(Boolean)
    .map((p) => {
      try {
        return decodeURIComponent(p)
      } catch {
        return p
      }
    })
  const view = SLUG_VIEW[parts[0] ?? '']
  if (!view) return { view: 'session' }
  if (view === 'party') return { view, ...(parts[1] ? { id: parts[1] } : {}), ...(parts[1] && parts[2] ? { tab: parts[2] } : {}) }
  if (view === 'reference') return { view, ...(parts[1] ? { id: parts[1] } : {}) }
  return { view, ...(parts[1] ? { tab: parts[1] } : {}) }
}

export function formatRoute(route: Route): string {
  const segments = [VIEW_SLUG[route.view]]
  if (route.view === 'party') {
    if (route.id) segments.push(route.id, ...(route.tab ? [route.tab] : []))
  } else if (route.view === 'reference') {
    if (route.id) segments.push(route.id)
  } else if (route.tab) segments.push(route.tab)
  return `#/${segments.map(encodeURIComponent).join('/')}`
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

const currentHash = () => window.location.hash

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, currentHash, () => '')
  return useMemo(() => parseRoute(hash), [hash])
}

/**
 * Va alla rotta. Le viste diverse entrano nella cronologia (Indietro torna alla precedente);
 * con `replace` si cambia scheda o selezione senza allungarla.
 */
export function navigate(route: Route, opts: { replace?: boolean } = {}): void {
  const hash = formatRoute(route)
  if (hash === window.location.hash) return
  if (opts.replace) {
    window.history.replaceState(window.history.state, '', hash)
    window.dispatchEvent(new Event('hashchange'))
  } else window.location.hash = hash
}

/** Scheda interna dal suo nome nell'indirizzo, o la predefinita */
export function tabFromSlug<K extends string>(tabs: Record<K, string>, slug: string | undefined, fallback: NoInfer<K>): K {
  const found = (Object.keys(tabs) as K[]).find((key) => tabs[key] === slug)
  return found ?? fallback
}
