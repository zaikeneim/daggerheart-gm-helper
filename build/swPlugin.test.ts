import { describe, expect, it, vi } from 'vitest'
import { buildId, precacheList, serviceWorkerSource } from './swPlugin.ts'

const BUNDLE = ['index.html', 'assets/index-a1.js', 'assets/index-b2.css', 'assets/CombatView-c3.js', 'assets/pdf-d4.js', 'assets/pdf.worker.min-e5.mjs', 'assets/pdf.worker.min-f6.js']

describe('service worker generato alla build', () => {
  it('trova offline gli asset immutabili precache anche con Vary Origin e intestazione dei moduli', async () => {
    const handlers: Record<string, (event: { request: Request; respondWith: (response: Promise<unknown>) => void }) => void> = {}
    const hit = { ok: true, body: 'modulo della build' }
    const match = vi.fn(async (request: Request, options?: { ignoreVary?: boolean }) => request.headers.has('Origin') && !options?.ignoreVary ? undefined : hit)
    const fetch = vi.fn(async () => { throw new Error('Offline') })
    new Function('self', 'caches', 'fetch', serviceWorkerSource(BUNDLE))({ location: { origin: 'https://tavolo.test' }, addEventListener: (name: string, handler: typeof handlers[string]) => { handlers[name] = handler } }, { match }, fetch)
    let response: Promise<unknown> | undefined
    handlers.fetch({ request: new Request('https://tavolo.test/assets/index-a1.js', { headers: { Origin: 'https://tavolo.test' } }), respondWith: (value) => { response = value } })
    expect(await response).toBe(hit)
    expect(fetch).not.toHaveBeenCalled()
  })
  it('mette in cache script, stili e i due modelli OCR autorizzati', () => {
    const models = ['ocr/tessdata-fast-4.1.0/eng.traineddata.gz', 'ocr/tessdata-fast-4.1.0/ita.traineddata.gz']
    expect(precacheList([...BUNDLE, ...models, 'ocr/altro.gz'])).toEqual(['/assets/CombatView-c3.js', '/assets/index-a1.js', '/assets/index-b2.css', '/assets/pdf-d4.js', '/assets/pdf.worker.min-e5.mjs', '/assets/pdf.worker.min-f6.js', ...models.map((path) => `/${path}`)])
  })

  it('un identificativo per build: cambia se cambiano i file, non con l’ordine', () => {
    expect(buildId(BUNDLE)).toBe(buildId([...BUNDLE].reverse()))
    expect(buildId(BUNDLE)).not.toBe(buildId([...BUNDLE, 'assets/new-g7.js']))
  })

  it('il sorgente ha cache, elenco, aggiornamento su richiesta e pulizia', () => {
    const src = serviceWorkerSource(BUNDLE)
    expect(src).toContain(`const CACHE = "cuore-della-tavola-${buildId(BUNDLE)}"`)
    expect(src).toContain('"/assets/index-a1.js"')
    expect(src).toContain('"/assets/pdf.worker.min-e5.mjs"')
    expect(src).not.toContain('"/sw.js"')
    expect(src).toContain("event.data === 'SKIP_WAITING'")
    // all'installazione non prende il posto della versione in uso
    expect(src.slice(src.indexOf("'install'"), src.indexOf("'activate'"))).not.toContain('skipWaiting')
    // il sorgente è JavaScript valido
    expect(() => new Function(src)).not.toThrow()
  })
})
