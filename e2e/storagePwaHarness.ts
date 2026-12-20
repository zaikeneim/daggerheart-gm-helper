import { createServer } from 'node:http'
import { readdir, readFile } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import { buildId, serviceWorkerSource } from '../build/swPlugin.ts'

/** Due distribuzioni isolate degli stessi artefatti di produzione. Solo meta/asset di prova
 * differiscono; SW e precache sono prodotti dal generatore reale, senza mock delle API browser. */
export async function productionPwaHarness() {
  const artifacts = new Map<string, Buffer>()
  const root = resolve('dist')
  async function collect(relative = ''): Promise<void> {
    for (const entry of await readdir(resolve(root, relative), { withFileTypes: true })) {
      const name = `${relative}${entry.name}`
      if (entry.isDirectory()) await collect(`${name}/`)
      else artifacts.set(name, await readFile(resolve(root, name)))
    }
  }
  await collect()
  const index = artifacts.get('index.html')
  if (!index || !artifacts.has('sw.js')) throw new Error('Serve la build di produzione con il service worker.')
  let revision: 1 | 2 = 1
  const marker = (version: number) => `assets/pwa-proof-${version}.js`
  const files = (version: number) => [...artifacts.keys()].filter((name) => name !== 'sw.js').concat(marker(version))
  const mime: Record<string, string> = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' }
  const server = createServer((request, response) => {
    const path = new URL(request.url ?? '/', 'http://localhost').pathname.slice(1) || 'index.html'
    const body = path === 'sw.js' ? serviceWorkerSource(files(revision))
      : path === 'index.html' ? index.toString().replace('</head>', `<meta name="pwa-proof" content="${revision}"></head>`)
        : path === marker(1) || path === marker(2) ? '// Asset originale del test PWA.\n' : artifacts.get(path)
    if (body === undefined) { response.writeHead(404); response.end(); return }
    response.writeHead(200, { 'Content-Type': mime[extname(path)] ?? 'application/octet-stream', 'Cache-Control': 'no-store', ...(path === 'sw.js' ? { 'Service-Worker-Allowed': '/' } : {}) })
    response.end(body)
  })
  await new Promise<void>((accept, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', accept) })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Porta del server PWA non disponibile.')
  return {
    origin: `http://127.0.0.1:${address.port}`,
    advance() { revision = 2 },
    cache(version: number) { return `cuore-della-tavola-${buildId(files(version))}` },
    close: () => new Promise<void>((accept, reject) => { server.close((error) => error ? reject(error) : accept()); server.closeAllConnections() }),
  }
}
