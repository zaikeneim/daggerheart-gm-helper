import { expect, test, type Locator, type Page } from '@playwright/test'

async function seed(page: Page, options: { hope?: number; partnerHope?: number; otherFrame?: boolean; oneHand?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ hope = 6, partnerHope = 6, otherFrame = false, oneHand = false }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const pcs = ['p', 'q'].map((id, i) => ({ ...base, id, name: i ? 'Partner inventato' : 'Tiratore inventato', classId: 'wizard', subclass: '', coreRules: 'manual', level: 1, proficiency: 1, hope: i ? partnerHope : hope, scars: 0, hpMax: 6, hpMarked: 0, stressMax: 6, stressMarked: 0, dead: false, unconscious: false, traits: { agility: 3, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, primaryWeapon: { id: `w${id}`, name: `Fucile inventato ${id}`, source: 'custom', tier: 1, category: 'primary', trait: 'Agility', range: 'Very Far', damage: 'd8+2', damageType: 'phy', burden: oneHand ? 1 : 2, feature: 'Linea di Tiro, testo inventato' }, secondaryWeapon: null, beastform: null, companion: null, hf: {}, classState: {}, effects: [], resources: [], domainCards: [], inventoryWeapons: [], experiences: [{ name: 'Esperienza inventata', bonus: 2 }], notes: 'GM_ONLY Linea di Tiro' }))
    const campaign = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    campaign.frame = { id: otherFrame ? 'other' : 'imp-frame-il-colosso-delle-terre-aride', name: 'Il Colosso delle Terre Aride', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' }
    for (const [key, value] of Object.entries({ pcs, campaign, combat: null, fear: 0, log: [], lastRoll: null })) localStorage.setItem(`${k}${key}`, JSON.stringify(value))
  }, options)
  await page.goto('/#/sessione'); await page.reload()
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click()
  return page.getByRole('complementary', { name: 'Tiro di dadi', exact: true })
}
const read = (page: Page) => page.evaluate(() => Object.fromEntries(['pcs', 'campaign', 'combat', 'fear', 'log', 'lastRoll'].map((key) => [key, JSON.parse(localStorage.getItem(`daggerheart-gm-helper:${key}`)!)])))
const sight = (d: Locator) => d.getByRole('checkbox', { name: 'Confermo Linea di Tiro su questa arma · 2 Speranze per vantaggio', exact: true })
const roll = (d: Locator) => d.getByRole('button', { name: /^Registra il tiro(?: |$)/ })
async function prepare(d: Locator, withHope = false) {
  await d.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('p')
  await d.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await d.getByLabel('Dadi tirati al tavolo', { exact: true }).check()
  await d.getByLabel('Dado Speranza', { exact: true }).fill(withHope ? '10' : '2')
  await d.getByLabel('Dado Paura', { exact: true }).fill(withHope ? '2' : '8')
  await d.getByLabel('Difficoltà', { exact: true }).fill(withHope ? '5' : '30')
}
const advantageDie = (d: Locator) => d.getByRole('spinbutton', { name: 'Dado di vantaggio o svantaggio', exact: true })

test('conferma, d6 obbligatorio e costo sul mancato; scelta azzerata dopo il tiro', async ({ page }, info) => {
  const d = await seed(page); await prepare(d); const before = await read(page)
  await expect(sight(d)).not.toBeChecked(); await sight(d).check(); expect(await read(page)).toEqual(before)
  await expect(roll(d)).toBeDisabled(); await advantageDie(d).fill('4')
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await sight(d).scrollIntoViewIfNeeded(); await d.screenshot({ path: info.outputPath(`line-of-sight-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await roll(d).click(); const after = await read(page)
  expect(after.pcs[0].hope).toBe(4); expect(after.pcs[1]).toEqual(before.pcs[1]); expect(after.lastRoll.total).toBe(17)
  await expect(sight(d)).not.toBeChecked()
  expect(after.log.some((e: { text: string }) => e.text.includes('Linea di Tiro') && e.text.includes('costo già incluso'))).toBe(true)
})

test('danno e rilanci non ripetono il costo; Undo, ricarica e riservatezza', async ({ page, context }) => {
  const d = await seed(page); await prepare(d, true); const before = await read(page)
  await sight(d).check(); await advantageDie(d).fill('4'); await roll(d).click()
  const after = await read(page); expect(after.pcs[0].hope).toBe(5)
  for (let i = 0; i < 2; i++) await d.getByRole('button', { name: /^Tira danni/ }).click()
  expect((await read(page)).pcs).toEqual(after.pcs)
  await d.getByLabel('Chiudi', { exact: true }).click(); await page.keyboard.press('Control+z')
  expect((await read(page)).pcs).toEqual(before.pcs); expect((await read(page)).fear).toBe(before.fear)
  await page.reload(); expect((await read(page)).pcs).toEqual(before.pcs)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})

test('svantaggio e vantaggi manuali si compongono con la fonte acquistata', async ({ page }) => {
  const d = await seed(page); await prepare(d); await sight(d).check()
  await d.getByRole('spinbutton', { name: 'Svantaggi', exact: true }).fill('1')
  await expect(advantageDie(d)).toHaveCount(0); await roll(d).click()
  expect((await read(page)).lastRoll.total).toBe(13); expect((await read(page)).pcs[0].hope).toBe(4)
  await prepare(d); await sight(d).check(); await d.getByRole('spinbutton', { name: 'Vantaggi', exact: true }).fill('1')
  await advantageDie(d).fill('4'); await roll(d).click()
  expect((await read(page)).lastRoll.total).toBe(17); expect((await read(page)).pcs[0].hope).toBe(2)
})

test('Esperienze sommano il costo; senza applicazione delle risorse non concede vantaggio gratuito', async ({ page }) => {
  const d = await seed(page, { hope: 2 }); await prepare(d); const before = await read(page)
  await sight(d).check(); await advantageDie(d).fill('4')
  await d.getByRole('checkbox', { name: 'Esperienza inventata +2', exact: true }).check()
  await expect(roll(d)).toBeDisabled(); await expect(d.getByRole('alert')).toContainText('Speranza insufficiente'); expect(await read(page)).toEqual(before)
  await d.getByRole('checkbox', { name: 'Esperienza inventata +2', exact: true }).uncheck()
  await d.getByRole('checkbox', { name: /Applica Speranza\/Paura/ }).uncheck()
  await expect(roll(d)).toBeDisabled(); await expect(d.getByRole('alert')).toContainText('Attiva Applica'); expect(await read(page)).toEqual(before)
})

test('cambiare fonte o annullare scarta la scelta senza pagare', async ({ page }) => {
  let d = await seed(page); await prepare(d); const before = await read(page)
  await sight(d).check(); await d.getByLabel('Attacco con arma', { exact: true }).selectOption(''); await d.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await expect(sight(d)).not.toBeChecked(); await sight(d).check()
  await d.getByRole('combobox', { name: 'Personaggio', exact: true }).selectOption('q'); await d.getByLabel('Attacco con arma', { exact: true }).selectOption('primary')
  await expect(sight(d)).not.toBeChecked(); await d.getByLabel('Chiudi', { exact: true }).click(); expect(await read(page)).toEqual(before)
  await page.getByRole('button', { name: 'Tira dadi', exact: true }).click(); d = page.getByRole('complementary', { name: 'Tiro di dadi', exact: true }); await prepare(d); await expect(sight(d)).not.toBeChecked()
})

for (const options of [{ otherFrame: true }, { oneHand: true }]) test(`altra arma o altro modello non propone il beneficio: ${JSON.stringify(options)}`, async ({ page }) => {
  const d = await seed(page, options); await prepare(d); await expect(sight(d)).toHaveCount(0); await roll(d).click()
  expect((await read(page)).pcs[0].hope).toBe(6); expect((await read(page)).lastRoll.total).toBe(13)
})

test('modello persistito cambiato blocca il tiro prima della spesa', async ({ page }) => {
  const d = await seed(page); await prepare(d); await sight(d).check(); await advantageDie(d).fill('4')
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:campaign', c = JSON.parse(localStorage.getItem(k)!); c.frame = null; localStorage.setItem(k, JSON.stringify(c)) })
  const before = await read(page); await roll(d).click()
  await expect(d.getByRole('alert')).toContainText('Tavolo modificato'); expect(await read(page)).toEqual(before)
})

async function cooperative(page: Page, d: Locator) {
  await d.getByRole('button', { name: 'Aiuto · Gruppo · Combinato…', exact: true }).click()
  const c = page.getByRole('dialog', { name: 'Cooperazione al tavolo', exact: true })
  await c.getByRole('combobox', { name: 'Modalità', exact: true }).selectOption('tag')
  await c.getByLabel('Dadi della Dualità al tavolo', { exact: true }).check()
  for (const i of [1, 2]) {
    await c.getByLabel(`Speranza ${i}`, { exact: true }).fill('8'); await c.getByLabel(`Paura ${i}`, { exact: true }).fill('2'); await c.getByLabel(`d6 vantaggio/svantaggio ${i}`, { exact: true }).fill('4')
  }
  for (const name of ['Tiratore inventato', 'Partner inventato']) await c.getByRole('checkbox', { name: new RegExp(`^${name}: confermo Linea di Tiro`) }).check()
  await c.getByLabel('Confermo collaborazione, portata e presupposti narrativi').check()
  return c
}

test('Combinato: preparazione e annullamento puri, conferma con entrambi i costi', async ({ page }) => {
  const d = await seed(page), before = await read(page); let c = await cooperative(page, d)
  await c.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata' }).click(); expect(await read(page)).toEqual(before)
  await c.getByLabel('Chiudi', { exact: true }).click(); expect(await read(page)).toEqual(before)
  c = await cooperative(page, d); await c.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata' }).click()
  await c.getByRole('button', { name: 'Conferma esito e paga i costi', exact: true }).click()
  expect((await read(page)).pcs.map((p: { hope: number }) => p.hope)).toEqual([2, 5])
})

test('Combinato: costo cumulativo insufficiente non usa l’esito per finanziare Linea di Tiro', async ({ page }) => {
  const d = await seed(page, { hope: 4 }), before = await read(page), c = await cooperative(page, d)
  await c.getByRole('button', { name: 'Prepara e tira · nessuna risorsa ancora consumata' }).click()
  await expect(c.getByRole('alert')).toContainText('Speranza insufficiente'); expect(await read(page)).toEqual(before)
})
