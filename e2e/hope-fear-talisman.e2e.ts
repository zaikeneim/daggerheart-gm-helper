import { expect, test, type Page } from '@playwright/test'
async function seed(page: Page) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', p = JSON.parse(localStorage.getItem(key)!)[0]
    localStorage.setItem(key, JSON.stringify([
      { ...p, id: 'w', name: 'Ada inventata', classId: 'witch', subclass: 'Strega Liminale', hope: 4, hf: {}, coreRules: 'manual' },
      { ...p, id: 'b', name: 'Viandante inventato', classId: 'warrior', subclass: '', hope: 2, hf: undefined, coreRules: 'manual', armor: { id: 'a', name: 'Armatura originale', source: 'custom', tier: 1, baseMajor: 4, baseSevere: 9, baseScore: 3, feature: '' } },
    ]))
  })
  await page.goto('/#/sessione'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:pcs')!))
async function talisman(page: Page) {
  await page.getByRole('button', { name: 'Talismano Incantato…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Talismano Incantato · Ada inventata', exact: true })
}
async function damage(page: Page) {
  await page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Viandante inventato', exact: true }) }).getByRole('button', { name: 'Subisce danni', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Danni a Viandante inventato', exact: true })
  await d.getByLabel('Danno', { exact: true }).fill('10')
  await d.getByLabel(/^Segna una Casella Armatura/).uncheck()
  await d.getByText('Protezioni e risposte al danno · core e Hope & Fear', { exact: true }).click()
  await d.getByLabel(/^Talismano di Ada inventata/).check()
  await d.getByLabel('Confermo portate e presupposti narrativi delle protezioni', { exact: true }).check()
  return d
}
test('creazione con costo e portatore, annullamento, gettone sul danno e consegna senza ricaricare', async ({ page }, info) => {
  await seed(page)
  let d = await talisman(page)
  await d.getByRole('combobox', { name: 'Portatore del talismano', exact: true }).selectOption('b')
  await d.getByRole('spinbutton', { name: 'Speranze da spendere', exact: true }).fill('3')
  await d.getByLabel('Confermo l’oggetto e la sua consegna al portatore', { exact: true }).check()
  await d.getByRole('button', { name: 'Annulla', exact: true }).click()
  expect((await read(page))[0].hope).toBe(4)
  d = await talisman(page)
  await d.getByRole('combobox', { name: 'Portatore del talismano', exact: true }).selectOption('b')
  await d.getByRole('spinbutton', { name: 'Speranze da spendere', exact: true }).fill('5')
  await d.getByLabel('Confermo l’oggetto e la sua consegna al portatore', { exact: true }).check()
  await expect(d.getByRole('button', { name: 'Crea e paga', exact: true })).toBeDisabled()
  await d.getByRole('spinbutton', { name: 'Speranze da spendere', exact: true }).fill('3')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await page.screenshot({ path: info.outputPath(`talismano-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Crea e paga', exact: true }).click()
  expect((await read(page))[0]).toMatchObject({ hope: 1, hf: { talismanTokens: 3, talismanBearerId: 'b' } })
  const players = await page.context().newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('Talismano')
  d = await damage(page)
  expect((await read(page))[0].hf.talismanTokens).toBe(3)
  await d.getByRole('button', { name: 'Annulla', exact: true }).click()
  d = await damage(page)
  await d.getByRole('button', { name: 'Applica', exact: true }).click()
  const pcs = await read(page)
  expect(pcs[0].hf.talismanTokens).toBe(2); expect(pcs[1].hpMarked).toBe(2)
  const logs = await page.evaluate(() => JSON.parse(localStorage.getItem('daggerheart-gm-helper:log')!))
  expect(logs.filter((e: { kind: string }) => e.kind === 'damage').map((e: { text: string }) => e.text).join(' ')).not.toContain('gettone')
  await page.reload()
  d = await talisman(page)
  await d.getByRole('combobox', { name: 'Operazione', exact: true }).selectOption('create')
  await d.getByLabel('Confermo l’oggetto e la sua consegna al portatore', { exact: true }).check()
  await expect(d.getByRole('button', { name: 'Crea e paga', exact: true })).toBeDisabled()
  await d.getByRole('combobox', { name: 'Operazione', exact: true }).selectOption('assign')
  await d.getByRole('combobox', { name: 'Portatore del talismano', exact: true }).selectOption('w')
  await d.getByLabel('Confermo l’oggetto e la sua consegna al portatore', { exact: true }).check()
  await d.getByRole('button', { name: 'Registra consegna GM', exact: true }).click()
  expect((await read(page))[0]).toMatchObject({ hope: 1, hf: { talismanTokens: 2, talismanBearerId: 'w' } })
})
test('un dialogo obsoleto non paga né sovrascrive i cambiamenti di un’altra finestra', async ({ page }) => {
  await seed(page)
  const d = await talisman(page)
  await d.getByRole('combobox', { name: 'Portatore del talismano', exact: true }).selectOption('b')
  await d.getByLabel('Confermo l’oggetto e la sua consegna al portatore', { exact: true }).check()
  const other = await page.context().newPage(); await other.goto('/#/sessione')
  await other.locator('.card').filter({ has: other.getByRole('heading', { name: 'Ada inventata', exact: true }) }).getByRole('button', { name: 'Stress più', exact: true }).click()
  await expect.poll(async () => (await read(page))[0].stressMarked).toBe(1)
  await d.getByRole('button', { name: 'Crea e paga', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('modificate')
  expect((await read(page))[0]).toMatchObject({ hope: 4, stressMarked: 1, hf: {} })
})
test('talismano prima di Dominio di Terra: due dadi invece di tre e un solo gettone pagato', async ({ page }) => {
  await seed(page)
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(key)!)
    pcs[0].hf = { talismanTokens: 3, talismanBearerId: 'b' }
    Object.assign(pcs[1], { classId: 'druid', level: 8, subclass: 'Custode degli Elementi', subclassStage: 'mastery', classState: { channel: { element: 'earth', aura: false, allies: [] } } })
    localStorage.setItem(key, JSON.stringify(pcs))
  })
  await page.reload()
  const d = await damage(page)
  await d.getByLabel('Danno', { exact: true }).fill('100')
  await d.getByLabel('Dominio di Terra · un d6 per PF da segnare, ogni 6 evita un PF', { exact: true }).check()
  await d.getByLabel(/^Risolvi i talismani prima dei d6/).check()
  await expect(d.getByRole('button', { name: 'Tira 2 d6 Dominio di Terra', exact: true })).toBeEnabled()
  await d.getByLabel('D6 Dominio di Terra · separati da spazi', { exact: true }).fill('6 6')
  await expect(d.getByText(/Segna 0 PF/)).toBeVisible()
  expect((await read(page))[0].hf.talismanTokens).toBe(3)
  await d.getByRole('button', { name: 'Applica', exact: true }).click()
  const pcs = await read(page)
  expect(pcs[1].hpMarked).toBe(0); expect(pcs[0].hf.talismanTokens).toBe(2)
})
