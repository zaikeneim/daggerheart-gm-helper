import { expect, type Page, test } from '@playwright/test'

async function seedCards(page: Page) {
  await page.goto('/#/pg')
  await page.getByRole('button', { name: '+ Nuovo PG' }).click()
  const id = await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs'
    const [pc] = JSON.parse(localStorage.getItem(key)!)
    pc.classId = 'wizard'
    pc.subclass = 'Scuola della Conoscenza'
    pc.subclassStage = 'specialization'
    pc.level = 5
    pc.name = 'Mago inventato'
    pc.stressMarked = pc.stressMax - 1
    pc.domainCards = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, card: { id: `c${i}`, name: `Carta inventata ${i}`, domain: 'Codex', source: 'custom', level: 1, recallCost: 2, type: 'Spell', text: 'Un effetto inventato per questo test.' }, inLoadout: i < 5, exhausted: i === 0, tokens: i === 0 ? 3 : 0 }))
    localStorage.setItem(key, JSON.stringify([pc]))
    return pc.id
  })
  await page.goto(`/#/pg/${id}/origini`)
  await page.reload()
  await page.getByRole('button', { name: 'Origini e carte', exact: true }).click()
}

test('richiamo atomico a dotazione piena, Memoria Perfetta e persistenza', async ({ page }, testInfo) => {
  await seedCards(page)
  await page.getByRole('button', { name: 'Richiama (−2 Stress)', exact: true }).click()
  const modal = page.getByRole('dialog', { name: 'Richiamo — Carta inventata 5', exact: true })
  await modal.getByLabel('Carta da mettere in riserva').selectOption('p0')
  await expect(modal.getByRole('button', { name: 'Conferma richiamo', exact: true })).toBeDisabled()
  await modal.getByLabel(/Memoria Perfetta: −1 Stress/).check()
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.screenshot({ path: testInfo.outputPath(`richiamo-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await modal.getByRole('button', { name: 'Conferma richiamo', exact: true }).click()
  await page.reload()
  const pc = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
  expect(pc.stressMarked).toBe(pc.stressMax)
  expect(pc.resources.find((r: { id: string }) => r.id === 'core:perfect-memory').current).toBe(0)
  expect(pc.domainCards.filter((c: { inLoadout: boolean }) => c.inLoadout)).toHaveLength(5)
  expect(pc.domainCards[0]).toMatchObject({ inLoadout: false, exhausted: true, tokens: 3 })
  expect(pc.domainCards[5].inLoadout).toBe(true)
})

test('ritiro permanente: resta registrato senza comandi di richiamo o rimozione', async ({ page }) => {
  await seedCards(page)
  await page.getByRole('button', { name: 'Ritira definitivamente…', exact: true }).click()
  const confirm = page.getByRole('alertdialog', { name: 'Ritirare definitivamente Carta inventata 5?', exact: true })
  await confirm.getByRole('button', { name: 'Ritira definitivamente', exact: true }).click()
  await expect(page.getByText('Ritirate definitivamente (1)', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Richiama/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Togli Carta inventata 5', exact: true })).toHaveCount(0)
  await page.reload()
  const card = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0].domainCards[5])
  expect(card).toMatchObject({ permanentVault: true, inLoadout: false })
  await expect(page.getByText('Ritiro permanente', { exact: true })).toBeVisible()
})
