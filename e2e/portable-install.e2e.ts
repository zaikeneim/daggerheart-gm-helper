import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

test.use({ serviceWorkers: 'allow' })

test('runtime portabile: manifest installabile, calendario persistito e avvio offline', async ({ playwright }, info) => {
  const context = await playwright.chromium.launchPersistentContext(info.outputPath('profilo-pwa'), { channel: process.env.PLAYWRIGHT_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chromium'), headless: true, serviceWorkers: 'allow' })
  const page = context.pages()[0] ?? await context.newPage()
  const probe = createServer()
  await new Promise<void>((done) => probe.listen(0, '127.0.0.1', done))
  const port = (probe.address() as { port: number }).port
  await new Promise<void>((done) => probe.close(() => done()))
  const child = spawn(process.execPath, [join(process.cwd(), 'scripts/app/server.mjs'), '--root', join(process.cwd(), 'dist'), '--port', String(port), '--idle-ms', '0'], { stdio: 'ignore', windowsHide: true })
  const closed = new Promise<void>((done) => child.once('exit', () => done()))
  try {
    const base = `http://localhost:${port}`
    await expect.poll(async () => (await fetch(`${base}/__cuore_status`).catch(() => null))?.status).toBe(200)
    await page.goto(`${base}/#/campagna/calendario`)
    const manifest = await page.evaluate(async () => (await fetch('/manifest.webmanifest')).json())
    expect(manifest.name).toBe('Cuore della Tavola')
    expect(manifest.display).toBe('standalone')
    expect(manifest.icons).toEqual(expect.arrayContaining([expect.objectContaining({ sizes: '192x192' }), expect.objectContaining({ sizes: '512x512' })]))
    await page.getByRole('button', { name: 'Crea calendario', exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Salva calendario', exact: true }).click()
    await expect(page.getByLabel('Data corrente', { exact: true })).toContainText('Era della campagna')
    await page.evaluate(async () => {
      const ready = await navigator.serviceWorker.ready
      if (!navigator.serviceWorker.controller) await new Promise<void>((done) => navigator.serviceWorker.addEventListener('controllerchange', () => done(), { once: true }))
      return !!ready.active
    })
    const cdp = await context.newCDPSession(page)
    const installability = await cdp.send('Page.getInstallabilityErrors')
    expect(installability.installabilityErrors).toEqual([])
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByLabel('Data corrente', { exact: true })).toContainText('Era della campagna')
    await expect(page.getByRole('button', { name: 'Configura calendario', exact: true })).toBeVisible()
  } finally {
    try { await context.close() }
    finally { child.kill(); await closed }
  }
})
