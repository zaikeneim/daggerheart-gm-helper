import { expect, test, type Page } from '@playwright/test'
async function seed(page: Page, secondary = false) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((secondary) => {
    const k = 'daggerheart-gm-helper:pcs', b = JSON.parse(localStorage.getItem(k)!)[0]
    const p = { ...b, id: 'p', name: 'Patto inventato', level: 5, classId: secondary ? 'wizard' : 'warlock', subclass: secondary ? 'Scuola della Guerra' : "Patto dell'Infinito", subclassStage: 'foundation', hpMarked: 3, hope: 2, spellcastTrait: secondary ? 'knowledge' : 'presence', traits: { ...b.traits, presence: 1, knowledge: 2 }, hf: { favor: 3 }, notes: 'GM_ONLY patrono', ...(secondary ? { multiclass: { classId: 'warlock', subclass: "Patto dell'Infinito", spellcastTrait: 'presence', originalSpellcastTrait: 'knowledge' } } : {}) }
    localStorage.setItem(k, JSON.stringify([p]))
  }, secondary)
  await page.goto('/#/sessione'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!)[0])
async function recovery(page: Page) {
  await page.getByRole('button', { name: 'Abbraccio del Senzamorte…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Abbraccio del Senzamorte · Patto inventato', exact: true })
}
test('Abbraccio: annullamento, risultati fisici, costo e uso unici persistiti', async ({ page, context }, info) => {
  await seed(page); const before = await read(page)
  let d = await recovery(page); await d.getByRole('button', { name: 'Annulla', exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await recovery(page)
  await d.getByLabel('Favori da spendere', { exact: true }).fill('3')
  await d.getByLabel('Dadi del Patrono al tavolo', { exact: true }).fill('3 4')
  await d.getByLabel('Confermo presupposti, costo e uso per riposo', { exact: true }).check()
  await d.getByRole('button', { name: 'Conferma recupero e costo', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('esattamente 3'); expect(await read(page)).toEqual(before)
  await d.getByLabel('Dadi del Patrono al tavolo', { exact: true }).fill('3 4 8')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`abbraccio-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Conferma recupero e costo', exact: true }).click()
  await expect(d.getByRole('status')).toContainText('Liberati 2 PF')
  expect(await read(page)).toMatchObject({ hpMarked: 1, hope: 2, hf: { favor: 0 }, resources: [expect.objectContaining({ id: 'hf:deathless-embrace', current: 0, refresh: 'rest' })] })
  await expect(d.getByRole('button', { name: 'Conferma recupero e costo', exact: true })).toHaveCount(0)
  await page.reload(); await expect(page.getByRole('button', { name: 'Abbraccio del Senzamorte…', exact: true })).toBeDisabled()
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})
test('Warlock secondario: Abbraccio base, Tributo nel riposo e ricarica propria', async ({ page }) => {
  await seed(page, true); const d = await recovery(page)
  await d.getByLabel('Dadi del Patrono al tavolo', { exact: true }).fill('8')
  await d.getByLabel('Confermo presupposti, costo e uso per riposo', { exact: true }).check()
  await d.getByRole('button', { name: 'Conferma recupero e costo', exact: true }).click()
  await expect(d.getByRole('status')).toContainText('Liberati 1 PF'); await d.getByLabel('Chiudi', { exact: true }).click()
  await page.getByRole('button', { name: 'Riposo', exact: true }).click()
  const rest = page.getByRole('dialog', { name: 'Riposo', exact: true })
  await rest.getByLabel('Prima mossa di Patto inventato', { exact: true }).selectOption('tribute')
  await rest.getByLabel('Seconda mossa di Patto inventato', { exact: true }).selectOption('none')
  await expect(rest.getByText('Tributo: +2 Favore, usando Conoscenza. Nessun dado richiesto.', { exact: true })).toBeVisible()
  await rest.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  expect(await read(page)).toMatchObject({ hpMarked: 2, hf: { favor: 4 }, resources: [expect.objectContaining({ id: 'hf:deathless-embrace', current: 1 })] })
  await rest.getByLabel('Chiudi', { exact: true }).click()
  await expect(page.getByRole('button', { name: 'Abbraccio del Senzamorte…', exact: true })).toBeEnabled()
})
test('Manto: una conferma rapida non sovrascrive i Favori modificati in un’altra finestra', async ({ page, context }) => {
  await seed(page)
  await page.getByRole('button', { name: 'Manto (1 Favore)', exact: true }).click()
  const other = await context.newPage(); await other.goto('/#/sessione')
  await other.evaluate(() => { const k = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(k)!); pcs[0].hf.favor = 1; localStorage.setItem(k, JSON.stringify(pcs)) })
  await page.getByRole('alertdialog').getByRole('button', { name: 'Conferma presupposti e costo', exact: true }).click()
  await expect(page.getByText(/^Schede o campagna modificate:/)).toBeVisible()
  expect((await read(page)).hf).toEqual({ favor: 1 })
})
test('Abbraccio: salvataggio già diverso prima dell’apertura non diventa una falsa base valida', async ({ page, context }) => {
  await seed(page)
  const other = await context.newPage(); await other.goto('/#/sessione')
  await other.evaluate(() => { const k = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(k)!); pcs[0].hope = 1; localStorage.setItem(k, JSON.stringify(pcs)) })
  const d = await recovery(page)
  await d.getByLabel('Dadi del Patrono al tavolo', { exact: true }).fill('8')
  await d.getByLabel('Confermo presupposti, costo e uso per riposo', { exact: true }).check()
  await d.getByRole('button', { name: 'Conferma recupero e costo', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('modificate')
  expect(await read(page)).toMatchObject({ hpMarked: 3, hope: 1, hf: { favor: 3 } })
})
