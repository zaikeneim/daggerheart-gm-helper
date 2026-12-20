import { expect, test, type Locator, type Page } from '@playwright/test'

async function seed(page: Page) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:', campaign = JSON.parse(localStorage.getItem(`${key}campaign`)!)
    campaign.frame = { id: 'imp~hf~frame-il-cammino-verso-l-orizzonte', name: 'Viaggio inventato', tagline: '', designers: '', complexity: 4, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'custom' }
    campaign.notes = 'GM_ONLY incontro privato'
    localStorage.setItem(`${key}campaign`, JSON.stringify(campaign)); localStorage.setItem(`${key}fear`, '2')
  })
  await page.goto('/#/campagna/strumenti'); await page.reload()
}
const saved = (page: Page) => page.evaluate(() => {
  const read = (field: string) => JSON.parse(localStorage.getItem(`daggerheart-gm-helper:${field}`)!)
  return { pcs: read('pcs'), fear: read('fear'), campaign: read('campaign'), log: read('log'), lastRoll: read('lastRoll'), combat: read('combat') }
})
async function open(page: Page) {
  await page.getByRole('button', { name: 'Controlla incontro nell’esagono', exact: true }).click()
  return page.getByRole('dialog', { name: 'Incontro · nuovo esagono', exact: true })
}
async function physical(d: Locator, values: number[], sides = 6) {
  await d.getByRole('combobox', { name: 'Valore del terreno', exact: true }).selectOption(String(values.length))
  await d.getByRole('combobox', { name: 'Dado incontro', exact: true }).selectOption(String(sides))
  await d.getByLabel('Usa risultati fisici per il controllo', { exact: true }).check()
  for (const [i, value] of values.entries()) await d.getByLabel(`Risultato incontro ${i + 1}`, { exact: true }).fill(String(value))
  await d.getByLabel('Confermo l’ingresso in un nuovo esagono, non ancora risolto', { exact: true }).check()
}

test('incontro naturale unico: annullamento, anteprima pura, persistenza e privacy', async ({ page, context }) => {
  await seed(page); const before = await saved(page)
  let d = await open(page); await d.getByRole('button', { name: 'Annulla', exact: true }).click(); expect(await saved(page)).toEqual(before)
  d = await open(page); await physical(d, [1, 1, 6]); await d.getByRole('button', { name: 'Tira il controllo incontro', exact: true }).click()
  await expect(d.getByRole('status')).toContainText('Scatta un incontro'); expect(await saved(page)).toEqual(before)
  await expect(d.getByLabel('Avvia comunque un incontro pagando 1 Paura', { exact: true })).toHaveCount(0)
  await d.getByRole('button', { name: 'Registra esito una volta', exact: true }).click()
  const after = await saved(page)
  expect(after.fear).toBe(2); expect(after.log).toHaveLength(before.log.length + 1)
  expect(after.log[0]).toMatchObject({ kind: 'note', data: { fear: 0 } })
  expect(after.pcs).toEqual(before.pcs); expect(after.campaign).toEqual(before.campaign); expect(after.lastRoll).toEqual(before.lastRoll); expect(after.combat).toEqual(before.combat)
  await expect(d.getByRole('button', { name: 'Registra esito una volta', exact: true })).toHaveCount(0)
  await page.reload(); expect((await saved(page)).log[0]).toEqual(after.log[0])
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('GM_ONLY'); await expect(players.locator('body')).not.toContainText('Viaggio · incontro:')
})

test('nessun 1: d4 dichiarato, conferma distinta di 1 Paura e layout desktop', async ({ page }, info) => {
  await seed(page); const before = await saved(page), d = await open(page)
  await physical(d, [2, 3, 4, 5], 4); await d.getByRole('button', { name: 'Tira il controllo incontro', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('tra 1 e 4'); expect(await saved(page)).toEqual(before)
  await d.getByLabel('Risultato incontro 4', { exact: true }).fill('2')
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`incontro-viaggio-${width}.png`) })
    const bounds = await d.boundingBox(); expect(bounds!.x).toBeGreaterThanOrEqual(0); expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await d.getByRole('button', { name: 'Tira il controllo incontro', exact: true }).click()
  await expect(d.getByRole('status')).toContainText('Nessun 1')
  await d.getByLabel('Avvia comunque un incontro pagando 1 Paura', { exact: true }).check()
  await expect(d.getByRole('button', { name: 'Registra esito una volta', exact: true })).toBeDisabled(); expect(await saved(page)).toEqual(before)
  await d.getByLabel('Confermo la spesa di 1 Paura per questo esagono', { exact: true }).check()
  await d.getByRole('button', { name: 'Registra esito una volta', exact: true }).click()
  const after = await saved(page); expect(after.fear).toBe(1); expect(after.log).toHaveLength(before.log.length + 1)
  expect(after.log[0]).toMatchObject({ kind: 'note', data: { fear: -1 } }); expect(after.lastRoll).toEqual(before.lastRoll)
})

test('una nota salvata altrove blocca la conferma e conserva Paura e diario aggiornati', async ({ page }) => {
  await seed(page); const d = await open(page)
  await physical(d, [2, 3], 8); await d.getByRole('button', { name: 'Tira il controllo incontro', exact: true }).click()
  await page.evaluate(() => localStorage.setItem('daggerheart-gm-helper:log', JSON.stringify([{ id: 'other', ts: 1, kind: 'note', text: 'GM_ONLY nota concorrente' }])))
  const before = await saved(page)
  await d.getByLabel('Avvia comunque un incontro pagando 1 Paura', { exact: true }).check()
  await d.getByLabel('Confermo la spesa di 1 Paura per questo esagono', { exact: true }).check()
  await d.getByRole('button', { name: 'Registra esito una volta', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Tavolo modificato'); expect(await saved(page)).toEqual(before)
})
