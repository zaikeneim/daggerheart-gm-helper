import { expect, type Page, test } from '@playwright/test'

async function seed(page: Page, options: { arctic?: boolean; other?: boolean; feast?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ arctic = false, other = false, feast = false }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const healer = { ...base, id: 'h', name: 'Curatore inventato', hpMarked: 3, hpMax: 6, traits: { ...base.traits, agility: 3 }, notes: 'GM_ONLY curatore' }
    const reanimated = { ...base, id: 'r', name: 'Rianimato inventato', hpMarked: 4, hpMax: 6, community: arctic ? 'Glaciale' : 'Privilegiata', hf: { transformation: 'reanimated' }, notes: 'GM_ONLY resti' }
    localStorage.setItem(`${k}pcs`, JSON.stringify([healer, reanimated, ...(other ? [{ ...reanimated, id: 's', name: 'Altro Rianimato' }] : [])]))
    localStorage.setItem(`${k}fear`, '4')
    if (feast) { const c = JSON.parse(localStorage.getItem(`${k}campaign`)!); c.feast = { enabled: true, ingredients: [{ id: 'i', ownerId: 'h', name: 'Ingrediente inventato', quantity: 2, flavors: { sweet: 3 } }], recipes: [] }; localStorage.setItem(`${k}campaign`, JSON.stringify(c)) }
  }, options)
  await page.goto('/#/sessione'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => { const k = 'daggerheart-gm-helper:'; return { pcs: JSON.parse(localStorage.getItem(`${k}pcs`)!), fear: localStorage.getItem(`${k}fear`), campaign: JSON.parse(localStorage.getItem(`${k}campaign`)!), log: JSON.parse(localStorage.getItem(`${k}log`)!) } })
const consent = (name = 'Rianimato inventato') => `Confermo resti recenti disponibili per ${name} e ne descrivo l’uso al tavolo`
async function open(page: Page) { await page.getByRole('button', { name: 'Riposo', exact: true }).click(); return page.getByRole('dialog', { name: 'Riposo', exact: true }) }
async function none(d: ReturnType<Page['getByRole']>, names = ['Curatore inventato', 'Rianimato inventato']) {
  for (const name of names) for (const move of ['Prima', 'Seconda']) await d.getByLabel(`${move} mossa di ${name}`, { exact: true }).selectOption('none')
}

test('Cadavere: consenso prima di ogni effetto, cura alleata fisica, annullamento e privacy desktop', async ({ page, context }, info) => {
  await seed(page); const before = await read(page)
  let d = await open(page); await none(d)
  await d.getByLabel('Prima mossa di Curatore inventato', { exact: true }).selectOption('wounds')
  await d.getByLabel('Destinatario mossa 1 di Curatore inventato', { exact: true }).selectOption('r')
  await d.getByLabel('Dado mossa 1 di Curatore inventato', { exact: true }).fill('1')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await d.getByLabel(consent(), { exact: true }).scrollIntoViewIfNeeded(); await page.screenshot({ path: info.outputPath(`rianimato-riposo-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('resti'); expect(await read(page)).toEqual(before)
  await d.getByLabel('Chiudi', { exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await open(page); await none(d)
  await d.getByLabel('Prima mossa di Curatore inventato', { exact: true }).selectOption('wounds')
  await d.getByLabel('Destinatario mossa 1 di Curatore inventato', { exact: true }).selectOption('r')
  await d.getByLabel('Dado mossa 1 di Curatore inventato', { exact: true }).fill('1')
  await d.getByLabel(consent(), { exact: true }).check(); await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  const after = await read(page); expect(after.pcs[1].hpMarked).toBe(2); expect(after.pcs[0].hpMarked).toBe(3)
  expect(after.log.filter((e: { kind: string }) => e.kind === 'rest')).toHaveLength(before.log.filter((e: { kind: string }) => e.kind === 'rest').length + 1)
  await page.reload(); expect((await read(page)).pcs[1].hpMarked).toBe(2)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY'); await expect(players.locator('body')).not.toContainText('resti recenti')
})

test('Artica senza resti conserva il riposo e non guarisce; una nuova conferma abilita il recupero', async ({ page }) => {
  await seed(page, { arctic: true }); let d = await open(page); await none(d)
  await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  expect((await read(page)).pcs[1].hpMarked).toBe(4); await expect(d).toContainText('nessun recupero PF del Rianimato')
  await d.getByLabel('Chiudi', { exact: true }).click(); d = await open(page); await none(d)
  await expect(d.getByLabel(consent(), { exact: true })).not.toBeChecked()
  await d.getByLabel(consent(), { exact: true }).check(); await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  expect((await read(page)).pcs[1].hpMarked).toBe(3)
})

test('il consenso non si trasferisce al nuovo destinatario Rianimato', async ({ page }) => {
  await seed(page, { other: true }); const d = await open(page); await none(d, ['Curatore inventato', 'Rianimato inventato', 'Altro Rianimato'])
  await d.getByLabel('Prima mossa di Curatore inventato', { exact: true }).selectOption('wounds')
  await d.getByLabel('Dado mossa 1 di Curatore inventato', { exact: true }).fill('1')
  await d.getByLabel('Destinatario mossa 1 di Curatore inventato', { exact: true }).selectOption('r')
  await d.getByLabel(consent(), { exact: true }).check()
  await d.getByLabel('Destinatario mossa 1 di Curatore inventato', { exact: true }).selectOption('s')
  const before = await read(page); await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('Altro Rianimato'); expect(await read(page)).toEqual(before)
  await d.getByLabel(consent('Altro Rianimato'), { exact: true }).check(); await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  const after = await read(page); expect(after.pcs[1].hpMarked).toBe(4); expect(after.pcs[2].hpMarked).toBe(2)
})

test('il riposo lungo e quello interrotto rispettano il presupposto senza consumare risorse in anticipo', async ({ page }) => {
  await seed(page); let d = await open(page); const before = await read(page)
  await d.getByRole('checkbox', { name: /^Interrotto/ }).check(); await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  expect((await read(page)).pcs).toEqual(before.pcs); expect((await read(page)).fear).toBe(before.fear)
  await d.getByLabel('Chiudi', { exact: true }).click(); d = await open(page); await none(d)
  await d.getByRole('button', { name: 'Riposo lungo (alcune ore)', exact: true }).click()
  await d.getByLabel('Prima mossa di Rianimato inventato', { exact: true }).selectOption('wounds')
  const unchanged = await read(page); await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('resti'); expect(await read(page)).toEqual(unchanged)
  await d.getByLabel(consent(), { exact: true }).check(); await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  expect((await read(page)).pcs[1].hpMarked).toBe(0)
})

test('un pasto non aggira Cadavere: nessuna consumazione o guarigione senza resti', async ({ page }) => {
  await seed(page, { feast: true }); await page.goto('/#/campagna/strumenti')
  await page.getByText('Modulo Banchetto delle Bestie', { exact: true }).click()
  await page.getByLabel('Nome del piatto', { exact: true }).fill('Pasto inventato')
  await page.getByLabel('Metodo e descrizione', { exact: true }).fill('Preparazione inventata')
  await page.getByRole('group', { name: 'Cuochi', exact: true }).getByRole('checkbox', { name: 'Curatore inventato', exact: true }).check()
  await page.getByLabel('Porzioni da usare: Ingrediente inventato', { exact: true }).fill('1')
  await page.getByRole('button', { name: 'Inizia cottura e impegna ingredienti', exact: true }).click()
  await page.getByLabel('Risultati cottura al tavolo (vuoto = app)', { exact: true }).fill('2 2 2')
  await page.getByRole('button', { name: 'Conferma round di cottura', exact: true }).click()
  await page.getByRole('button', { name: 'Consuma durante il riposo…', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Riposo', exact: true }); await d.getByLabel('Pasto hp di Rianimato inventato', { exact: true }).fill('1')
  const before = await read(page); await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('resti'); expect(await read(page)).toEqual(before)
  await d.getByLabel(consent(), { exact: true }).check(); await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  const after = await read(page); expect(after.pcs[1].hpMarked).toBe(3); expect(after.campaign.feast.meal.phase).toBe('consumed')
})

test('un salvataggio concorrente blocca il riposo del Rianimato senza sovrascrivere i PF', async ({ page }) => {
  await seed(page); const d = await open(page); await d.getByLabel(consent(), { exact: true }).check()
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:pcs', pcs = JSON.parse(localStorage.getItem(k)!); pcs[1].hpMarked = 1; localStorage.setItem(k, JSON.stringify(pcs)) })
  const before = await read(page); await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('altra finestra'); expect(await read(page)).toEqual(before)
})

test('un piatto rischioso senza gruppi richiede resti anche assegnando zero PF al Rianimato', async ({ page }) => {
  await seed(page, { feast: true }); await page.goto('/#/campagna/strumenti')
  await page.getByText('Modulo Banchetto delle Bestie', { exact: true }).click()
  await page.getByLabel('Nome del piatto', { exact: true }).fill('Pasto rischioso inventato')
  await page.getByLabel('Metodo e descrizione', { exact: true }).fill('Preparazione inventata')
  await page.getByRole('group', { name: 'Cuochi', exact: true }).getByRole('checkbox', { name: 'Curatore inventato', exact: true }).check()
  await page.getByLabel('Porzioni da usare: Ingrediente inventato', { exact: true }).fill('1')
  await page.getByRole('button', { name: 'Inizia cottura e impegna ingredienti', exact: true }).click()
  await page.getByLabel('Risultati cottura al tavolo (vuoto = app)', { exact: true }).fill('2 2 2')
  await page.getByRole('button', { name: 'Conferma round di cottura', exact: true }).click()
  await page.evaluate(() => {
    const key = 'daggerheart-gm-helper:campaign', campaign = JSON.parse(localStorage.getItem(key)!)
    // Risultato fittizio già risolto al tavolo: rischio riuscito e nessun gruppo di dadi.
    const meal = campaign.feast.meal; meal.groups = []; meal.value = 0; meal.riskFailed = false
    meal.ingredients[0].ingredient.special = { ...meal.ingredients[0].ingredient.special, risky: true }
    localStorage.setItem(key, JSON.stringify(campaign))
  })
  await page.reload(); const d = await open(page)
  await expect(d.getByLabel('Pasto hp di Rianimato inventato', { exact: true })).toHaveValue('0')
  const before = await read(page); await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('resti'); expect(await read(page)).toEqual(before)
  await d.getByLabel(consent(), { exact: true }).check(); await d.getByRole('button', { name: 'Applica il riposo', exact: true }).click()
  expect((await read(page)).pcs[1].hpMarked).toBe(0)
})
