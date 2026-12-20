import { createServer } from 'node:http'
import { createReadStream, realpathSync, statSync } from 'node:fs'
import { resolve, relative, extname, sep, dirname, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { parseArgs } from 'node:util'

const APP_ID = 'cuore-della-tavola'
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' }

/** Server statico senza dipendenze: l'archivio delle campagne resta nel browser. */
export function createAppServer({ root, idleMs = 600_000 }) {
  const directory = realpathSync(root)
  if (!statSync(resolve(directory, 'index.html')).isFile()) throw new Error('Manca index.html: compila o estrai prima il pacchetto completo.')
  const rootId = createHash('sha256').update(directory).digest('hex')
  let timer
  const server = createServer((request, response) => {
    const port = server.address().port
    const origins = [`http://localhost:${port}`, `http://127.0.0.1:${port}`]
    const status = (code) => { response.setHeader('Content-Length', '0'); response.writeHead(code); response.end() }
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress) || !origins.some((origin) => origin.slice(7) === request.headers.host?.toLowerCase())) return status(403)
    if (request.headers.origin && !origins.includes(request.headers.origin)) return status(403)
    if (!['GET', 'HEAD'].includes(request.method)) { response.setHeader('Allow', 'GET, HEAD'); return status(405) }
    clearTimeout(timer)
    if (idleMs > 0) timer = setTimeout(() => server.close(), idleMs).unref()
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Referrer-Policy', 'no-referrer')
    response.setHeader('X-Frame-Options', 'SAMEORIGIN')
    response.setHeader('Cache-Control', 'no-cache')
    if (request.url === '/__cuore_status') {
      response.setHeader('Content-Type', 'application/json; charset=utf-8')
      return response.end(request.method === 'HEAD' ? undefined : JSON.stringify({ appId: APP_ID, rootId }))
    }
    let decoded
    try { decoded = decodeURIComponent(request.url.split('?')[0]) } catch { return status(400) }
    if (!decoded.startsWith('/') || decoded.includes('\\') || decoded.includes('\0') || decoded.split('/').some((part) => part === '..' || part.startsWith('.'))) return status(404)
    const path = resolve(directory, `.${decoded.endsWith('/') ? decoded + 'index.html' : decoded}`)
    let file
    let info
    try {
      file = realpathSync(path)
      const inside = relative(directory, file)
      if (inside === '..' || inside.startsWith(`..${sep}`) || isAbsolute(inside) || resolve(directory, inside) !== file || !inside) return status(404)
      info = statSync(file)
      if (!info.isFile()) return status(404)
    } catch { return status(404) }
    response.setHeader('Content-Type', MIME[extname(file).toLowerCase()] ?? 'application/octet-stream')
    response.setHeader('Content-Length', info.size)
    if (/^\/assets\/[^/]+-[\w-]+\.(js|mjs|css|woff2|wasm)$/.test(decoded)) response.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
    if (request.method === 'HEAD') return response.end()
    const stream = createReadStream(file)
    stream.once('error', () => { if (!response.headersSent) status(500); else response.destroy() })
    response.once('close', () => stream.destroy())
    stream.pipe(response)
  })
  server.headersTimeout = 10_000
  server.requestTimeout = 10_000
  server.keepAliveTimeout = 1_000
  server.once('listening', () => { if (idleMs > 0) timer = setTimeout(() => server.close(), idleMs).unref() })
  server.once('close', () => clearTimeout(timer))
  return { server, rootId }
}

export function openBrowser(url) {
  const commands = { win32: ['rundll32.exe', ['url.dll,FileProtocolHandler', url]], darwin: ['open', [url]], linux: ['xdg-open', [url]] }
  const command = commands[process.platform]
  if (!command) throw new Error('Sistema operativo non supportato.')
  const child = spawn(command[0], command[1], { stdio: 'ignore', detached: true, windowsHide: true })
  child.on('error', () => console.error(`Apri manualmente ${url}`))
  child.unref()
}

export async function startApp({ root, port = 47821, idleMs = 600_000, open = false }) {
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !Number.isFinite(idleMs) || idleMs < 0) throw new Error('Porta o intervallo di inattività non validi.')
  const { server, rootId } = createAppServer({ root, idleMs })
  const url = `http://localhost:${port}/`
  try {
    await new Promise((done, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', done) })
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error
    const response = await fetch(`http://127.0.0.1:${port}/__cuore_status`, { signal: AbortSignal.timeout(2000) }).catch(() => null)
    const existing = await response?.json().catch(() => null)
    if (existing?.appId !== APP_ID || existing.rootId !== rootId) throw new Error(`Porta ${port} occupata da un'altra app o copia. Chiudila prima di avviare questa versione; la porta fissa conserva i dati del browser.`)
    if (open) openBrowser(url)
    return null
  }
  console.log(`Cuore della Tavola: ${url}\nPer installare: Chrome/Edge, menu «Installa app»; Safari 17+ su macOS 14+, File > Aggiungi al Dock. Usa un profilo normale, non anonimo.\nIl server si chiude dopo 10 minuti senza richieste. Ctrl+C per chiuderlo subito.`)
  if (open) openBrowser(url)
  return server
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({ options: { root: { type: 'string', default: resolve(dirname(fileURLToPath(import.meta.url)), 'app') }, port: { type: 'string', default: '47821' }, 'idle-ms': { type: 'string', default: '600000' }, open: { type: 'boolean', default: false } } })
    await startApp({ root: values.root, port: Number(values.port), idleMs: Number(values['idle-ms']), open: values.open })
  } catch (error) { console.error(error.message); process.exitCode = 1 }
}
