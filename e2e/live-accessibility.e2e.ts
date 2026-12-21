import { expect, test } from '@playwright/test'
import { seedLiveTable, startPcAttack } from './live-fixture.ts'

test('plancia e console senza overflow alle larghezze richieste', async ({ page }, info) => {
  await seedLiveTable(page)
  const console = await startPcAttack(page)
  for (const [width, height] of [[390, 844], [1024, 768], [1280, 720], [1280, 800], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height })
    await expect(console).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: info.outputPath(`live-${width}-${height}.png`), fullPage: true })
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 640, height: 400 })
  await console.getByLabel('Bersaglio dell’attacco').focus()
  await page.keyboard.press('Tab')
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY')
})

test('tastiera: console non modale, Esc sospende e restituisce il focus al comando iniziale', async ({ page }) => {
  await seedLiveTable(page)
  const attack = page.getByRole('region', { name: 'Attori al tavolo' }).getByRole('listitem').filter({ has: page.getByRole('button', { name: /^PG sintetico 1 / }) }).getByRole('button', { name: 'Attacca', exact: true })
  await attack.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Azione in corso', exact: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(attack).toBeFocused()
  await page.getByRole('button', { name: 'Riprendi azione', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Azione in corso', exact: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Riprendi azione', exact: true })).toBeFocused()
})

test('conti e diario accessibili anche senza azione o con console sospesa', async ({ page }) => {
  await seedLiveTable(page, true)
  const clocks = page.locator('.table-clocks > summary')
  await expect(clocks).toContainText('Conto sintetico 1: 6')
  await expect(clocks).toBeVisible()
  await page.getByText('Ultimi eventi', { exact: true }).click()
  await expect(page.getByText('Evento sintetico 1', { exact: true }).first()).toBeVisible()
  await page.getByLabel('Nota al tavolo', { exact: true }).fill('Appunto sintetico del GM')
  await page.getByRole('button', { name: 'Aggiungi al diario', exact: true }).click()
  await expect(page.getByText('Appunto sintetico del GM', { exact: true }).first()).toBeVisible()
  await startPcAttack(page)
  await page.getByRole('button', { name: 'Sospendi azione', exact: true }).first().click()
  await expect(clocks).toBeVisible()
})
