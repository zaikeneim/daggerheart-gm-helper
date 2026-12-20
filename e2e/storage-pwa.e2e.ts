import { expect, test, type Page } from '@playwright/test'
import { productionPwaHarness } from './storagePwaHarness.ts'

test.use({ serviceWorkers: 'allow' })
test.describe.configure({ mode: 'default' })

async function controlled(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
}

async function uploadMap(page: Page) {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: "Carica un'immagine…" }).click()
  await (await chooser).setFiles({ name: 'mappa-inventata.png', mimeType: 'image/png', buffer: png })
  await expect(page.locator('.map-wrap img')).toBeVisible()
}

for (const outcome of ['denied', 'rejected'] as const) {
  test(`protezione archivio ${outcome}: import mappa, comando manuale e ricarica senza errori`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    // Si forza solo la risposta del permesso. Blob, persistenza dell'app e UI restano reali.
    await page.addInitScript((result) => {
      const probe = window as unknown as { persistCalls: number }
      probe.persistCalls = 0
      Object.defineProperty(navigator.storage, 'persist', { configurable: true, value: async () => {
        probe.persistCalls++
        if (result === 'rejected') throw new DOMException('Permesso negato dal browser di prova', 'NotAllowedError')
        return false
      } })
    }, outcome)
    await page.goto('/#/campagna/mappa')
    await uploadMap(page)
    await expect.poll(() => page.evaluate(() => (window as unknown as { persistCalls: number }).persistCalls)).toBe(1)
    await page.goto('/#/dati')
    await page.getByRole('button', { name: 'Proteggi l’archivio dalla pulizia del browser' }).click()
    await expect.poll(() => page.evaluate(() => (window as unknown as { persistCalls: number }).persistCalls)).toBe(2)
    await expect(page.getByText('Archivio non protetto', { exact: false })).toBeVisible()
    await page.goto('/#/campagna/mappa')
    await page.reload()
    await expect(page.locator('.map-wrap img')).toBeVisible()
    await expect.poll(() => page.evaluate(() => (window as unknown as { persistCalls: number }).persistCalls)).toBe(0)
    expect(errors).toEqual([])
  })
}

test('produzione offline: ricarica, viste lazy e PG/Paura restano disponibili', async ({ page, context }, info) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  await page.getByLabel('Nome', { exact: true }).fill('Viandante offline')
  await page.goto('/#/sessione')
  await expect(page.getByRole('heading', { name: 'Viandante offline' })).toBeVisible()
  await page.getByRole('button', { name: 'Guadagna Paura' }).click()
  await page.getByRole('button', { name: 'Guadagna Paura' }).click()
  await controlled(page)
  expect(await page.evaluate(async () => (await caches.keys()).some((key) => key.startsWith('cuore-della-tavola-')))).toBe(true)
  const precache = await page.evaluate(async () => {
    const url = document.querySelector<HTMLScriptElement>('script[type="module"]')!.src
    const response = await caches.match(url)
    const entries = await Promise.all((await caches.keys()).map(async (key) => ({ key, headers: (await (await caches.open(key)).keys()).filter((entry) => entry.url === url).map((entry) => [...entry.headers.entries()]) })))
    return { url, vary: response?.headers.get('vary'), entries }
  })
  await info.attach('precache-modulo.json', { body: JSON.stringify(precache, null, 2), contentType: 'application/json' })
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Viandante offline' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Paura 2', exact: true })).toHaveAttribute('aria-pressed', 'true')
  // Queste viste non erano state aperte online: i loro chunk devono essere già nella precache.
  await page.goto('/#/narrativa')
  await expect(page).toHaveTitle(/^Narrativa/)
  await expect(page.getByRole('button', { name: 'Tira dadi' })).toBeVisible()
  await page.getByRole('button', { name: 'Tira dadi' }).click()
  await expect(page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.goto('/#/compendio')
  await expect(page).toHaveTitle(/^Compendio/)
  await page.goto('/#/sessione')
  await expect(page.getByRole('heading', { name: 'Viandante offline' })).toBeVisible()
  expect(errors).toEqual([])
})

test('aggiornamento produzione: attesa, consenso, una ricarica e rimozione della cache precedente', async ({ page }) => {
  const harness = await productionPwaHarness()
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  let navigations = 0
  page.on('framenavigated', (frame) => { if (frame === page.mainFrame()) navigations++ })
  try {
    await page.goto(`${harness.origin}/#/sessione`)
    await controlled(page)
    await expect(page.locator('meta[name="pwa-proof"]')).toHaveAttribute('content', '1')
    expect(navigations).toBe(1)
    await expect.poll(() => page.evaluate(() => caches.keys())).toContain(harness.cache(1))
    await page.getByRole('button', { name: 'Guadagna Paura' }).click()
    harness.advance()
    await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update() })
    await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting)
    await expect(page.getByRole('button', { name: 'Aggiorna', exact: true })).toBeVisible()
    await expect(page.locator('meta[name="pwa-proof"]')).toHaveAttribute('content', '1')
    expect(navigations).toBe(1)
    // L'app continua a rispondere mentre la versione nuova aspetta il consenso.
    await page.getByRole('button', { name: 'Guadagna Paura' }).click()
    await expect(page.getByRole('button', { name: 'Paura 2', exact: true })).toHaveAttribute('aria-pressed', 'true')
    expect(navigations).toBe(1)
    await page.getByRole('button', { name: 'Aggiorna', exact: true }).click()
    await expect(page.locator('meta[name="pwa-proof"]')).toHaveAttribute('content', '2')
    await controlled(page)
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).filter((key) => key.startsWith('cuore-della-tavola-')))).toEqual([harness.cache(2)])
    await expect(page.getByRole('button', { name: 'Paura 2', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Aggiorna', exact: true })).toHaveCount(0)
    expect(navigations).toBe(2)
    expect(errors).toEqual([])
  } finally {
    await page.close()
    await harness.close()
  }
})
