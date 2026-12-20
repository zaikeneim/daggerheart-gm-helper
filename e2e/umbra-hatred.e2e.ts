import { expect, test, type Locator, type Page } from '@playwright/test'

async function seed(page: Page, options: { otherFrame?: boolean; drained?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((options) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const pcs = [{ ...base, id: 'p', name: 'Eroe inventato', classId: 'wizard', subclass: 'Scuola della Guerra', evasionBonus: 30, hope: 6, notes: 'GM_ONLY eroe' }]
    const template = { id: 't', name: 'Nemico inventato', source: 'custom', tier: 1, type: 'Standard', difficulty: 12, major: 5, severe: 10, hp: 5, stress: 3, atk: 0, damage: 'd6', damageType: 'phy', range: 'Close', description: 'GM_ONLY nemico', motives: '', attackName: 'Attacco originale', experiences: [], features: [] }
    const combat = { id: 'c', name: 'Scena inventata', startedAt: 0, gmActivations: 0, environment: null, adversaries: [{ id: 'a', label: 'Nemico inventato', template, hpMarked: 0, stressMarked: 0, acted: false, defeated: false, tokens: 0, conditions: [], notes: 'GM_ONLY appunti', marks: options.drained ? [{ kind: 'drained' }] : [] }] }
    const campaign = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    campaign.frame = { id: options.otherFrame ? 'other' : 'imp-frame-l-era-di-umbra', name: 'L’Era di Umbra', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' }
    for (const [key, value] of Object.entries({ pcs, campaign, combat, fear: 4, log: [], lastRoll: null })) localStorage.setItem(`${k}${key}`, JSON.stringify(value))
  }, options)
  await page.goto('/#/scontro'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => Object.fromEntries(['pcs', 'combat', 'campaign', 'fear', 'log', 'lastRoll'].map((key) => [key, JSON.parse(localStorage.getItem(`daggerheart-gm-helper:${key}`)!)])))
async function open(page: Page, value = '19') {
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Nemico inventato', exact: true }) })
  await card.getByRole('button', { name: 'Attacca', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Nemico inventato attacca', exact: true })
  await d.getByLabel('Dado attacco tirato al tavolo', { exact: true }).check()
  await d.getByLabel('Dado attacco', { exact: true }).fill(value)
  await d.getByText('Caratteristica, costi e danni', { exact: true }).click()
  return d
}
const flag = (d: Locator) => d.getByLabel('Confermo attaccante Toccato dall’Umbra · critico 19–20', { exact: true })
const attack = async (d: Locator) => { await d.getByRole('button', { name: /^Tira attacco \(d/ }).click() }
const criticalDamage = (d: Locator) => d.getByRole('button', { name: 'Tira danni d6 (critico: massimo + tiro)', exact: true })

test('19 richiede conferma e 18 non basta; annullare non spende risorse', async ({ page }) => {
  await seed(page); const before = await read(page); let d = await open(page)
  await expect(flag(d)).not.toBeChecked(); await flag(d).check()
  await d.getByLabel('Chiudi', { exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await open(page); await expect(flag(d)).not.toBeChecked(); await attack(d)
  await expect(d.getByText(/Eroe inventato: mancato · Evasione/)).toBeVisible()
  await expect(criticalDamage(d)).toHaveCount(0)
  await d.getByLabel('Chiudi', { exact: true }).click(); await page.getByRole('button', { name: 'Nuovo turno GM', exact: true }).click()
  d = await open(page, '18'); await flag(d).check(); await attack(d)
  await expect(d.getByText(/Eroe inventato: mancato · Evasione/)).toBeVisible(); await expect(criticalDamage(d)).toHaveCount(0)
})

test('19 critico e rilancio conservano contesto, costi, danni e riservatezza', async ({ page, context }, info) => {
  await seed(page); const d = await open(page); await flag(d).check(); await attack(d)
  await expect(d.getByText(/Eroe inventato: colpito · Evasione/)).toBeVisible(); await expect(criticalDamage(d)).toBeVisible()
  await flag(d).uncheck()
  await d.getByRole('button', { name: 'Reazioni al tiro · difese e rilanci…', exact: true }).click()
  const reaction = page.getByRole('dialog', { name: 'Reazioni al tiro dell’avversario', exact: true })
  await reaction.getByRole('combobox').selectOption('p:wizard-attack')
  await reaction.getByLabel('Dadi attacco del rilancio · vuoto per tirare nell’app', { exact: true }).fill('19')
  await reaction.getByLabel('Confermo colpo, portata e descrizione della reazione', { exact: true }).check()
  await reaction.getByRole('button', { name: 'Paga e risolvi la reazione', exact: true }).click()
  await expect(criticalDamage(d)).toBeVisible(); await criticalDamage(d).click(); await expect(d.getByText(/6 \(crit\)/)).toBeVisible()
  const state = await read(page)
  expect(state.pcs[0].hope).toBe(3); expect(state.fear).toBe(4); expect(state.combat.adversaries[0].activations).toBe(1)
  expect(state.lastRoll).toBeNull(); expect(state.log.some((e: { text: string }) => e.text.includes('Toccato dall’Umbra: critico 19–20'))).toBe(true)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await flag(d).scrollIntoViewIfNeeded(); await d.screenshot({ path: info.outputPath(`hatred-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await page.reload(); expect(await read(page)).toEqual(state)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
})

test('rilanciare 18 elimina il critico precedente', async ({ page }) => {
  await seed(page); const d = await open(page); await flag(d).check(); await attack(d)
  await d.getByRole('button', { name: 'Reazioni al tiro · difese e rilanci…', exact: true }).click()
  const reaction = page.getByRole('dialog', { name: 'Reazioni al tiro dell’avversario', exact: true })
  await reaction.getByRole('combobox').selectOption('p:wizard-attack')
  await reaction.getByLabel('Dadi attacco del rilancio · vuoto per tirare nell’app', { exact: true }).fill('18')
  await reaction.getByLabel('Confermo colpo, portata e descrizione della reazione', { exact: true }).check()
  await reaction.getByRole('button', { name: 'Paga e risolvi la reazione', exact: true }).click()
  await expect(criticalDamage(d)).toHaveCount(0); await expect(d.getByText(/Eroe inventato: mancato · Evasione/)).toBeVisible()
})

test('Prosciugato non raggiunge 19: valore impossibile bloccato, 12 senza critico', async ({ page }) => {
  await seed(page, { drained: true }); const before = await read(page), d = await open(page)
  await flag(d).check(); await attack(d); expect(await read(page)).toEqual(before)
  await d.getByLabel('Dado attacco', { exact: true }).fill('12'); await attack(d)
  await expect(criticalDamage(d)).toHaveCount(0); await expect(d.getByText(/Eroe inventato: mancato · Evasione/)).toBeVisible()
})

test('modello diverso non propone Toccato dall’Umbra', async ({ page }) => {
  await seed(page, { otherFrame: true }); const d = await open(page)
  await expect(flag(d)).toHaveCount(0); await attack(d); await expect(criticalDamage(d)).toHaveCount(0)
})

test('modello persistito cambiato blocca il tiro confermato prima di costi e attivazioni', async ({ page }) => {
  await seed(page); const d = await open(page); await flag(d).check()
  await page.evaluate(() => { const k = 'daggerheart-gm-helper:campaign', c = JSON.parse(localStorage.getItem(k)!); c.frame = null; localStorage.setItem(k, JSON.stringify(c)) })
  const before = await read(page); await attack(d)
  await expect(d.getByRole('alert')).toContainText('Tavolo modificato'); expect(await read(page)).toEqual(before)
})
