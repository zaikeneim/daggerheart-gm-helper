import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, symlinkSync, existsSync, copyFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createAppServer, startApp } from './server.mjs'
import { createBundle, launchers, verifyDistribution } from './package.mjs'

const temporary = mkdtempSync(join(tmpdir(), 'cuore-portable-'))
const app = join(temporary, 'web')
mkdirSync(join(app, 'assets'), { recursive: true })
for (const [name, text] of Object.entries({ 'index.html': '<title>App inventata</title>', 'sw.js': '// SW inventato', 'manifest.webmanifest': '{"name":"Prova"}', 'icon-192.png': 'inventato', 'icon-512.png': 'inventato', 'assets/example-abc.js': 'export const x=1' })) writeFileSync(join(app, name), text)
writeFileSync(join(temporary, 'private.txt'), 'PRIVATO')
symlinkSync(temporary, join(app, 'outside'), 'junction')
const { server } = createAppServer({ root: app, idleMs: 0 })
let port: number

beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  port = (server.address() as { port: number }).port
})
afterAll(async () => {
  await new Promise<void>((done) => server.close(() => done()))
  rmSync(join(app, 'outside'), { recursive: true, force: true })
  rmSync(temporary, { recursive: true, force: true })
})

function raw(path: string, options: { method?: string; host?: string; origin?: string } = {}): Promise<{ status: number; body: string; headers: Record<string, unknown> }> {
  return new Promise((done, fail) => {
    const req = request({ hostname: '127.0.0.1', port, path, method: options.method ?? 'GET', headers: { Host: options.host ?? `localhost:${port}`, ...(options.origin ? { Origin: options.origin } : {}) } }, (response) => {
      let body = ''
      response.setEncoding('utf8')
      response.on('data', (chunk) => { body += chunk })
      response.on('end', () => done({ status: response.statusCode ?? 0, body, headers: response.headers }))
    })
    req.on('error', fail)
    req.end()
  })
}

describe('runtime locale portabile', () => {
  it('serve GET/HEAD, MIME e cache; nessuna dipendenza da Edge o PowerShell', async () => {
    const page = await raw('/')
    expect(page.status).toBe(200)
    expect(page.body).toContain('App inventata')
    expect(page.headers['cache-control']).toBe('no-cache')
    expect(page.headers['x-content-type-options']).toBe('nosniff')
    const script = await raw('/assets/example-abc.js')
    expect(script.headers['content-type']).toBe('text/javascript; charset=utf-8')
    expect(script.headers['cache-control']).toContain('immutable')
    const head = await raw('/', { method: 'HEAD' })
    expect(head.body).toBe('')
    expect(Number(head.headers['content-length'])).toBe(Buffer.byteLength(page.body))
  })

  it.each(['/../private.txt', '/%2e%2e/private.txt', '/..%5cprivate.txt', '/%2f..%2fprivate.txt', '/outside/private.txt', '/%00', '/.env'])('nega traversal, collegamenti esterni e file riservati: %s', async (path) => {
    const result = await raw(path)
    expect(result.status).toBe(404)
    expect(result.body).not.toContain('PRIVATO')
  })

  it('nega Host e Origin esterni e metodi che scrivono', async () => {
    expect((await raw('/', { host: `evil.example:${port}` })).status).toBe(403)
    expect((await raw('/', { origin: 'https://evil.example' })).status).toBe(403)
    expect((await raw('/', { method: 'POST' })).status).toBe(405)
    expect((await raw('/bad%escape')).status).toBe(400)
  })

  it('riconosce solo una seconda istanza della stessa copia e rifiuta una porta estranea', async () => {
    expect(await startApp({ root: app, port, idleMs: 0 })).toBeNull()
    const other = join(temporary, 'other')
    mkdirSync(other); writeFileSync(join(other, 'index.html'), 'altra')
    await expect(startApp({ root: other, port, idleMs: 0 })).rejects.toThrow('Porta')
  })

  it('chiude il server inattivo e valida i parametri di avvio', async () => {
    const idle = createAppServer({ root: app, idleMs: 30 }).server
    const closed = new Promise<void>((done) => idle.once('close', done))
    idle.listen(0, '127.0.0.1')
    await closed
    await expect(startApp({ root: app, port: 0 })).rejects.toThrow('Porta')
  })
})

describe('pacchetto con runtime incluso', () => {
  it('genera i tre launcher quotando cartelle con spazi', () => {
    expect(Object.values(launchers('win32'))[0]).toContain('"%~dp0runtime\\node.exe"')
    expect(Object.keys(launchers('darwin'))[0]).toMatch(/\.command$/)
    expect(Object.values(launchers('linux'))[0]).toContain('"$app_dir/runtime/node"')
    expect(() => launchers('unknown')).toThrow()
  })

  it('rifiuta file privati e link nella build', () => {
    expect(() => verifyDistribution(app)).toThrow('Link')
    symlinkSync(app, join(temporary, 'linked-dist'), 'junction')
    expect(() => verifyDistribution(join(temporary, 'linked-dist'))).toThrow('Link')
    const bad = join(temporary, 'bad-dist')
    mkdirSync(bad); writeFileSync(join(bad, 'manuale.pdf'), 'privato')
    expect(() => verifyDistribution(bad)).toThrow('File non previsto')
  })

  it('avvia davvero il binario copiato; include avvisi e non sovrascrive un pacchetto precedente', async () => {
    const project = join(temporary, 'source'), output = join(temporary, 'bundle con spazi')
    mkdirSync(join(project, 'dist', 'assets'), { recursive: true })
    mkdirSync(join(project, 'scripts', 'app'), { recursive: true })
    for (const name of ['index.html', 'sw.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png']) copyFileSync(join(app, name), join(project, 'dist', name))
    copyFileSync(join(import.meta.dirname, 'server.mjs'), join(project, 'scripts', 'app', 'server.mjs'))
    writeFileSync(join(project, 'package.json'), '{"dependencies":{}}')
    writeFileSync(join(project, 'RIGHTS.md'), 'Permessi da verificare')
    await createBundle({ projectRoot: project, output, runtimeLicense: 'Licenza di test del runtime' })
    expect(readFileSync(join(output, 'runtime', 'LICENSE.txt'), 'utf8')).toContain('Licenza di test')
    expect(existsSync(join(output, 'app', 'THIRD_PARTY_NOTICES.txt'))).toBe(true)
    expect(JSON.parse(readFileSync(join(output, 'BUILD.json'), 'utf8')).platform).toBe(process.platform)
    await expect(createBundle({ projectRoot: project, output, runtimeLicense: '' })).rejects.toThrow('già esistente')
    const probe = createAppServer({ root: app, idleMs: 0 }).server
    await new Promise<void>((done) => probe.listen(0, '127.0.0.1', done))
    const runtimePort = (probe.address() as { port: number }).port
    await new Promise<void>((done) => probe.close(() => done()))
    const child: ChildProcess = spawn(join(output, 'runtime', process.platform === 'win32' ? 'node.exe' : 'node'), [join(output, 'server.mjs'), '--port', String(runtimePort), '--idle-ms', '1000'], { stdio: 'ignore', windowsHide: true })
    const exited = new Promise<void>((done) => child.once('exit', () => done()))
    try {
      let response: Response | null = null
      for (let attempt = 0; attempt < 50 && !response; attempt++) {
        response = await fetch(`http://127.0.0.1:${runtimePort}/`).catch(() => null)
        if (!response) await new Promise((done) => setTimeout(done, 100))
      }
      expect(await response?.text()).toContain('App inventata')
    } finally { child.kill(); await exited }
  }, 20_000)
})
