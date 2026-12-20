import { expect, test, type Page } from '@playwright/test'
import { seedClosure, readClosure } from './closureRemainingHarness.ts'

async function seed(page: Page, nonLethal = false) {
  await seedClosure(page)
  await page.evaluate((nonLethal) => {
    const k = 'daggerheart-gm-helper:', campaign = JSON.parse(localStorage.getItem(k + 'campaign')!), pcs = JSON.parse(localStorage.getItem(k + 'pcs')!), settings = JSON.parse(localStorage.getItem(k + 'settings')!)
    campaign.frame.id = 'the-witherwild'
    campaign.trackers = [{ id: 'withering', name: 'Gettoni Avvizzimento', value: 0, min: 0, max: null, perPc: true, pcValues: { p: 3, b: 7 }, note: '', sessionReset: 'clearToFear' }]
    pcs[0].hpMarked = pcs[0].hpMax
    settings.nonLethal = nonLethal
    for (const [key, value] of Object.entries({ campaign, pcs, settings, log: [] })) localStorage.setItem(k + key, JSON.stringify(value))
  }, nonLethal)
  await page.goto('/#/sessione'); await page.reload()
}

async function blaze(page: Page) {
  await page.getByRole('button', { name: 'Mossa di morte!', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Mossa di morte — Ada inventata', exact: true })
  await dialog.getByRole('button', { name: /Fiammata di gloria/ }).click()
  await expect(dialog).toContainText('sceglie la Fiammata di gloria')
  await dialog.getByLabel('Chiudi', { exact: true }).click()
}

test('Selva: morte con gettoni registra il corpo perduto; Undo e ricarica conservano la conseguenza corretta', async ({ page }) => {
  await seed(page)
  const before = await readClosure(page)
  await blaze(page)
  const after = await readClosure(page)
  expect(after.pcs[0]).toMatchObject({ dead: true, witheringBody: { pcId: 'p', tokensAtDeath: 3, permanent: true } })
  expect(after.pcs[0].items).toEqual(before.pcs[0].items)
  expect(after.pcs[0].primaryWeapon).toEqual(before.pcs[0].primaryWeapon)
  expect(after.campaign.trackers).toEqual(before.campaign.trackers)
  await page.goto('/#/pg/p')
  await expect(page.getByRole('status').filter({ hasText: 'Corpo originale reclamato per sempre' })).toBeVisible()
  await page.keyboard.press('Control+z')
  expect((await readClosure(page)).pcs).toEqual(before.pcs)
  await page.goto('/#/sessione')
  await blaze(page)
  await page.goto('/#/pg/p'); await page.reload()
  expect((await readClosure(page)).pcs[0].witheringBody).toEqual(after.pcs[0].witheringBody)
  await expect(page.getByRole('status').filter({ hasText: 'Corpo originale reclamato per sempre' })).toBeVisible()
})

test('Selva meno letale: fuori gioco e nessun corpo perduto', async ({ page }) => {
  await seed(page, true)
  await blaze(page)
  const after = await readClosure(page)
  expect(after.pcs[0]).toMatchObject({ dead: false, unconscious: true })
  expect(after.pcs[0].witheringBody).toBeUndefined()
})
