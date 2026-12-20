import { createHash } from 'node:crypto'
import type { Plugin } from 'vite'

/**
 * Service worker generato alla build, senza dipendenze: conosce i file emessi (e quindi quali
 * mettere in cache per l'uso offline) e ha un identificativo della build per il nome della cache.
 */

const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/favicon.svg', '/icon-192.png', '/icon-512.png']
const OCR_MODELS = ['ocr/tessdata-fast-4.1.0/eng.traineddata.gz', 'ocr/tessdata-fast-4.1.0/ita.traineddata.gz']

/**
 * Tutti gli script e gli stili, compreso il lettore PDF (circa 1,7 MB): l'app installata deve poter
 * importare un manuale anche quando il server locale si è già spento.
 */
export function precacheList(files: string[]): string[] {
  return files
    .filter((f) => /\.(js|mjs|css)$/.test(f) || OCR_MODELS.includes(f))
    .map((f) => `/${f}`)
    .sort()
}

export function buildId(files: string[]): string {
  return createHash('sha256').update([...files].sort().join('\n')).digest('hex').slice(0, 12)
}

export function serviceWorkerSource(files: string[]): string {
  const cache = `cuore-della-tavola-${buildId(files)}`
  const precache = [...SHELL, ...precacheList(files)]
  return `// Generato alla build da build/swPlugin.ts: non modificare a mano
const CACHE = ${JSON.stringify(cache)}
const PRECACHE = ${JSON.stringify(precache)}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)))
})

// cache delle build precedenti: via all'attivazione
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('cuore-della-tavola') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

// la nuova versione aspetta che il GM scelga «Aggiorna»
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting()
})

const keep = (request, response) => {
  if (response.ok) {
    const copy = response.clone()
    void caches.open(CACHE).then((cache) => cache.put(request, copy))
  }
  return response
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  // file con l'hash nel nome: non cambiano mai
  if (url.pathname.startsWith('/assets/')) {
    // Il precache non invia Origin; i moduli sì. Vary: Origin non distingue versioni di questi asset immutabili.
    event.respondWith(caches.match(request, { ignoreVary: true }).then((hit) => hit || fetch(request).then((response) => keep(request, response))))
    return
  }
  // pagine: dalla rete, e senza rete l'ultima versione salvata
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => keep('/index.html', response))
        .catch(() => caches.match('/index.html').then((hit) => hit || caches.match('/'))),
    )
    return
  }
  event.respondWith(
    fetch(request)
      .then((response) => keep(request, response))
      .catch(() => caches.match(request).then((hit) => hit || Response.error())),
  )
})
`
}

export function serviceWorkerPlugin(): Plugin {
  return {
    name: 'cuore-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const files = [...Object.keys(bundle).filter((file) => file !== 'sw.js'), ...OCR_MODELS]
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: serviceWorkerSource(files) })
    },
  }
}
