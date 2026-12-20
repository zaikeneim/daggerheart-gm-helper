import { spawn, type ChildProcess } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * Server locale dell'app installata (scripts/app/server.ps1): solo Windows, con PowerShell vero.
 * File dell'app inventati in una cartella temporanea; porte libere scelte dal sistema.
 */
const windows = process.platform === 'win32'
const SCRIPT = join(import.meta.dirname, 'server.ps1')

async function freePort(): Promise<number> {
  const probe = createServer()
  await new Promise<void>((done) => probe.listen(0, '127.0.0.1', done))
  const port = (probe.address() as { port: number }).port
  await new Promise((done) => probe.close(done))
  return port
}

function startServer(port: number, folder: string, extra: string[] = []): ChildProcess {
  return spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, '-Porta', String(port), '-Cartella', folder, ...extra], { stdio: 'ignore' })
}

function exitCode(child: ChildProcess, ms = 20_000): Promise<number | null> {
  return new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error('il server non si è chiuso')), ms)
    child.once('exit', (code) => { clearTimeout(timer); done(code) })
  })
}

async function waitUp(port: number) {
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(`http://localhost:${port}/manifest.webmanifest`)
      return
    } catch {
      await new Promise((done) => setTimeout(done, 150))
    }
  }
  throw new Error('il server non risponde')
}

/**
 * Richiesta con il percorso così com'è: fetch normalizzerebbe «..» prima di inviarlo.
 * Status 0: nessuna risposta (http.sys tiene sospesi e poi chiude i percorsi che risalgono oltre la radice).
 */
function raw(port: number, path: string, method = 'GET'): Promise<{ status: number; body: string }> {
  return new Promise((done) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers: { Host: `localhost:${port}` }, timeout: 2_000 }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk: string) => { body += chunk })
      res.on('end', () => done({ status: res.statusCode ?? 0, body }))
    })
    req.on('timeout', () => req.destroy())
    req.on('error', () => done({ status: 0, body: '' }))
    req.end()
  })
}

describe.skipIf(!windows)('server locale dell’app installata', () => {
  let root = ''
  let app = ''
  let port = 0
  let server: ChildProcess | undefined

  beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), 'cuore-server-'))
    app = join(root, 'app')
    mkdirSync(join(app, 'assets'), { recursive: true })
    writeFileSync(join(app, 'index.html'), '<!doctype html><title>Tavola inventata</title>')
    writeFileSync(join(app, 'manifest.webmanifest'), '{"name":"Cuore della Tavola di prova"}')
    writeFileSync(join(app, 'sw.js'), '// service worker inventato')
    writeFileSync(join(app, 'assets', 'modulo-a1.js'), 'export const tavola = 1')
    writeFileSync(join(app, 'assets', 'lettore-b2.mjs'), 'export const lettore = 2')
    writeFileSync(join(root, 'segreto.txt'), 'fuori dalla cartella dell’app')
    port = await freePort()
    server = startServer(port, app, ['-MinutiInattivo', '0'])
    await waitUp(port)
  }, 30_000)

  afterAll(() => {
    server?.kill()
    rmSync(root, { recursive: true, force: true })
  })

  it('serve pagina, moduli e manifest con il tipo giusto; gli asset con l’hash restano in cache', async () => {
    const page = await fetch(`http://localhost:${port}/`)
    expect(page.status).toBe(200)
    expect(page.headers.get('content-type')).toBe('text/html; charset=utf-8')
    expect(page.headers.get('cache-control')).toBe('no-cache')
    expect(page.headers.get('x-content-type-options')).toBe('nosniff')
    expect(await page.text()).toContain('Tavola inventata')
    for (const file of ['assets/modulo-a1.js', 'assets/lettore-b2.mjs']) {
      const mod = await fetch(`http://127.0.0.1:${port}/${file}`)
      expect(mod.headers.get('content-type')).toBe('text/javascript; charset=utf-8')
      expect(mod.headers.get('cache-control')).toContain('immutable')
    }
    expect((await fetch(`http://localhost:${port}/manifest.webmanifest`)).headers.get('content-type')).toBe('application/manifest+json; charset=utf-8')
    expect((await fetch(`http://localhost:${port}/sw.js`)).headers.get('cache-control')).toBe('no-cache')
  })

  it('niente file fuori dalla cartella dell’app, metodi diversi da GET/HEAD rifiutati', async () => {
    expect((await fetch(`http://localhost:${port}/manca.js`)).status).toBe(404)
    const paths = ['/%2e%2e/segreto.txt', '/..%2fsegreto.txt', '/..%5csegreto.txt', '/assets/..%5c..%5csegreto.txt', '/C:%5cWindows%5cwin.ini', '/index.html::$DATA']
    const results = await Promise.all(paths.map((path) => raw(port, path)))
    results.forEach((res, i) => {
      // HTTP.sys può rifiutare da sé i percorsi codificati con 403: è comunque un rifiuto
      expect([0, 400, 403, 404], paths[i]).toContain(res.status)
      expect(res.body, paths[i]).not.toContain('fuori dalla cartella')
    })
    // il server resta disponibile dopo le richieste rifiutate
    expect((await fetch(`http://localhost:${port}/`)).status).toBe(200)
    expect((await raw(port, '/', 'POST')).status).toBe(405)
    const head = await raw(port, '/index.html', 'HEAD')
    expect(head).toEqual({ status: 200, body: '' })
  }, 30_000)

  it('un secondo avvio trova il server già acceso e si chiude senza errori', async () => {
    expect(await exitCode(startServer(port, app))).toBe(0)
  }, 30_000)

  it('porta occupata da un altro programma: si ferma con un errore', async () => {
    const other: Server = createServer((_req, res) => res.end('un altro programma'))
    const busy = await freePort()
    await new Promise<void>((done) => other.listen(busy, '127.0.0.1', done))
    try {
      expect(await exitCode(startServer(busy, app))).toBe(1)
    } finally {
      other.close()
    }
  }, 30_000)

  it('si spegne da solo dopo il tempo senza richieste', async () => {
    const idle = await freePort()
    const child = startServer(idle, app, ['-MinutiInattivo', '0.03'])
    await waitUp(idle)
    expect(await exitCode(child)).toBe(0)
  }, 30_000)
})

describe('script PowerShell dell’app installata', () => {
  it('con lettere accentate hanno il BOM UTF-8: Windows PowerShell 5.1 altrimenti le legge male', () => {
    for (const file of readdirSync(import.meta.dirname).filter((f) => f.endsWith('.ps1'))) {
      const bytes = readFileSync(join(import.meta.dirname, file))
      const ascii = bytes.every((b) => b < 0x80)
      if (!ascii) expect([...bytes.subarray(0, 3)], file).toEqual([0xef, 0xbb, 0xbf])
    }
  })
})
