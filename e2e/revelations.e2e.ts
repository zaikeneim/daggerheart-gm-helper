import { expect, test, type Page, type Locator } from '@playwright/test'

const columns = ['Posizione del segreto', 'Alleato potente', 'Chiave per la vittoria 1', 'Chiave per la vittoria 2', 'Luogo dello scontro finale']
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(({ page }) => { const errors: string[] = []; pageErrors.set(page, errors); page.on('pageerror', (e) => errors.push(e.message)) })
test.afterEach(({ page }) => expect(pageErrors.get(page)).toEqual([]))

async function seed(page: Page, options: { other?: boolean; malformed?: boolean } = {}) {
  await page.clock.install()
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ other, malformed }) => {
    const k = 'daggerheart-gm-helper:', c = JSON.parse(localStorage.getItem(k + 'campaign')!)
    c.frame = { id: other ? 'homebrew-unrelated' : 'imp~hope-fear~frame-il-regno-del-drago-mannaro', name: 'Il Regno del Drago Mannaro', source: 'import', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: { mechanics: 'BOOK_LOCAL_PRIVATE: consultazione inventata della tabella.' }, sessionZeroQuestions: [] }
    c.notes = 'GM_CAMPAIGN_PRIVATE'; if (malformed) c.revelations = { version: 1, dice: [99] }
    localStorage.setItem(k + 'campaign', JSON.stringify(c)); localStorage.setItem(k + 'fear', '3'); localStorage.setItem(k + 'log', '[]')
  }, options)
  await page.goto('/#/campagna/strumenti'); await page.reload()
}
const open = async (page: Page) => {
  await page.getByRole('button', { name: 'Gestisci lettura del cielo notturno', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Lettura del cielo notturno', exact: true })
  await expect(d).toBeVisible(); return d
}
const confirm = async (d: Locator, name: string) => {
  await d.getByRole('checkbox', { name: 'Confermo il momento della lettura e le scelte del tavolo', exact: true }).check()
  await d.getByRole('button', { name, exact: true }).click()
}
const read = (page: Page) => page.evaluate(() => {
  const k = 'daggerheart-gm-helper:'
  return { campaign: JSON.parse(localStorage.getItem(k + 'campaign')!), pcs: JSON.parse(localStorage.getItem(k + 'pcs')!), fear: Number(localStorage.getItem(k + 'fear')), combat: localStorage.getItem(k + 'combat'), lastRoll: localStorage.getItem(k + 'lastRoll'), log: JSON.parse(localStorage.getItem(k + 'log')!) }
})
const close = (d: Locator) => d.getByRole('button', { name: 'Chiudi · conserva soltanto le conferme applicate', exact: true }).click()
async function roll(d: Locator) { await d.getByLabel('Cinque d6 al tavolo', { exact: true }).fill('3 3 1 6 2'); await confirm(d, 'Conserva i cinque d6 del tavolo') }
async function assignments(d: Locator, duplicate = false) {
  for (const [i, column] of columns.entries()) {
    await d.getByRole('combobox', { name: `Dado per ${column}`, exact: true }).selectOption(String(duplicate && i === 1 ? 0 : i))
    await d.getByLabel(`Esito per ${column}`, { exact: true }).fill(`GM_REVELATION_PRIVATE ${i + 1} · esito inventato`)
  }
}

test('cinque dadi conservati alla conferma, duplicati distinti e assegnazioni complete con ricarica', async ({ page }, info) => {
  await seed(page); let d = await open(page); const before = await read(page)
  await d.getByLabel('Cinque d6 al tavolo', { exact: true }).fill('3 3 1 6 2'); await close(d)
  expect(await read(page)).toEqual(before)
  d = await open(page); await roll(d)
  const rolled = await read(page); expect(rolled.campaign.revelations.dice).toEqual([3, 3, 1, 6, 2]); expect(rolled.campaign.revelations.assignments).toBeNull()
  await close(d); await page.reload(); d = await open(page)
  await assignments(d, true); await confirm(d, 'Conserva le cinque assegnazioni')
  await expect(d.getByRole('alert')).toContainText('ciascuno'); expect(await read(page)).toEqual(rolled)
  await d.getByRole('combobox', { name: 'Dado per Alleato potente', exact: true }).selectOption('1')
  await confirm(d, 'Conserva le cinque assegnazioni')
  const saved = await read(page)
  expect(saved.campaign.revelations.assignments).toEqual([0, 1, 2, 3, 4])
  for (const key of ['pcs', 'fear', 'combat', 'lastRoll'] as const) expect(saved[key]).toEqual(before[key])
  expect(saved.log.map((l: { text: string }) => l.text).join(' ')).not.toContain('GM_REVELATION_PRIVATE')
  await page.clock.fastForward(20_000)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 })
    await d.getByRole('button', { name: 'Conserva rettifica GM senza altri dadi', exact: true }).scrollIntoViewIfNeeded()
    await d.screenshot({ path: info.outputPath(`rivelazioni-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await close(d); await page.reload(); expect((await read(page)).campaign.revelations).toEqual(saved.campaign.revelations)
  const publicPage = await page.context().newPage(); await publicPage.goto('/?schermo=giocatori')
  await expect(publicPage.locator('body')).toContainText(/Paura\s*3/)
  for (const secret of ['GM_REVELATION_PRIVATE', 'GM_CAMPAIGN_PRIVATE', 'BOOK_LOCAL_PRIVATE']) await expect(publicPage.locator('body')).not.toContainText(secret)
})

test('Undo separa assegnazione e tiro, conserva il tiro intermedio e non tocca le risorse', async ({ page }) => {
  await seed(page); const before = await read(page), d = await open(page)
  await roll(d); await assignments(d); await confirm(d, 'Conserva le cinque assegnazioni'); await close(d)
  await page.keyboard.press('Control+z'); expect((await read(page)).campaign.revelations.assignments).toBeNull()
  await page.keyboard.press('Control+z'); expect((await read(page)).campaign.revelations).toBeUndefined()
  expect((await read(page)).pcs).toEqual(before.pcs)
  await page.reload(); expect((await read(page)).campaign.revelations).toBeUndefined()
})

test('dadi fisici incompleti rifiutati e tiro app soltanto per scelta esplicita', async ({ page }) => {
  await seed(page); const d = await open(page), before = await read(page)
  await d.getByLabel('Cinque d6 al tavolo', { exact: true }).fill('3 3 1 6'); await confirm(d, 'Conserva i cinque d6 del tavolo')
  await expect(d.getByRole('alert')).toContainText('esattamente cinque'); expect(await read(page)).toEqual(before)
  await d.getByRole('combobox', { name: 'Origine dei dadi', exact: true }).selectOption('app')
  await page.evaluate(() => { Math.random = () => 0.99 })
  await confirm(d, 'Tira e conserva cinque d6')
  expect((await read(page)).campaign.revelations.dice).toEqual([6, 6, 6, 6, 6])
})

test('rettifica e nuova lettura richiedono motivazione, senza riapplicare o inventare premi', async ({ page }) => {
  await seed(page); const d = await open(page)
  await roll(d); await assignments(d); await confirm(d, 'Conserva le cinque assegnazioni'); const saved = await read(page)
  await d.getByLabel('Esito per Posizione del segreto', { exact: true }).fill('Altro segreto inventato')
  await confirm(d, 'Conserva rettifica GM senza altri dadi'); await expect(d.getByRole('alert')).toContainText('motivazione')
  expect(await read(page)).toEqual(saved)
  await d.getByLabel('Motivazione della rettifica GM', { exact: true }).fill('Scelta dei giocatori')
  await confirm(d, 'Conserva rettifica GM senza altri dadi')
  expect((await read(page)).campaign.revelations).toMatchObject({ dice: saved.campaign.revelations.dice, revision: 3, reason: 'Scelta dei giocatori' })
  await d.getByRole('button', { name: 'Nuova lettura · sostituisce la precedente', exact: true }).click()
  await d.getByLabel('Cinque d6 al tavolo', { exact: true }).fill('1 1 1 1 1'); await confirm(d, 'Conserva i cinque d6 del tavolo')
  await expect(d.getByRole('alert')).toContainText('sostituisce')
  await d.getByLabel('Motivazione della rettifica GM', { exact: true }).fill('Nuova sessione zero')
  await confirm(d, 'Conserva i cinque d6 del tavolo')
  expect((await read(page)).campaign.revelations).toMatchObject({ dice: [1, 1, 1, 1, 1], assignments: null, outcomes: ['', '', '', '', ''], revision: 4 })
})

for (const phase of ['roll', 'assign'] as const) test(`salvataggio concorrente blocca ${phase} senza scritture`, async ({ page }) => {
  await seed(page); const d = await open(page)
  if (phase === 'assign') { await roll(d); await assignments(d) }
  else { await d.getByRole('combobox', { name: 'Origine dei dadi', exact: true }).selectOption('app') }
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:campaign', c = JSON.parse(localStorage.getItem(k)!); c.notes = 'Scritta altrove'; localStorage.setItem(k, JSON.stringify(c)) })
  const before = await read(page)
  await confirm(d, phase === 'roll' ? 'Tira e conserva cinque d6' : 'Conserva le cinque assegnazioni')
  await expect(d.getByRole('alert')).toContainText('Tavolo modificato'); expect(await read(page)).toEqual(before)
})

test('nome omonimo non attiva il modulo; dati incoerenti visibili senza crash o cancellazione', async ({ page }) => {
  await seed(page, { other: true }); await expect(page.getByRole('button', { name: 'Gestisci lettura del cielo notturno', exact: true })).toHaveCount(0)
  await seed(page, { malformed: true }); const before = await read(page), d = await open(page)
  await expect(d.getByRole('alert')).toContainText('incoerente')
  await expect(d.getByRole('button', { name: 'Conserva le cinque assegnazioni', exact: true })).toHaveCount(0)
  expect(await read(page)).toEqual(before)
})
