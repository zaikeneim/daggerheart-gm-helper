import { expect, test, type Page } from '@playwright/test'

async function seed(page: Page, options: { scars?: number; frame?: string; light?: boolean; project?: boolean; nonLethal?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate(({ scars = 5, frame = 'imp-frame-l-era-di-umbra', light = false, project = false, nonLethal = false }) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const pc = { ...base, id: 'p', name: 'PG inventato', level: 1, scars, hope: 1, hpMax: 6, hpMarked: 6, stressMarked: 2, dead: false, unconscious: false, classId: light ? 'ranger' : 'warrior', subclass: light ? 'Ferale' : '', companion: light ? { name: 'Compagno inventato', species: 'Creatura', experiences: [], attack: 'Attacco', damageType: 'phy', stressMarked: 0, upgrades: ['light'], viciousDie: 0, away: false } : null, notes: 'GM_ONLY destino' }
    const campaign = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    campaign.frame = { id: frame, name: 'Modello inventato', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' }
    const settings = { ...JSON.parse(localStorage.getItem(`${k}settings`)!), nonLethal }
    const playerScreen = { ...JSON.parse(localStorage.getItem(`${k}playerScreen`)!), showDeathMoves: project }
    for (const [key, value] of Object.entries({ pcs: [pc], campaign, settings, playerScreen, fear: 4, combat: null, log: [] })) localStorage.setItem(`${k}${key}`, JSON.stringify(value))
  }, options)
  await page.goto('/#/sessione'); await page.reload()
}
// promemoria sulla scheda, non la notifica temporanea con «Annulla» che resta qualche secondo dopo l'azione
const fate = (page: Page) => page.locator('[role="status"]:not(.notice)').filter({ hasText: 'cede all’Umbra' })
const read = (page: Page) => page.evaluate(() => Object.fromEntries(['pcs', 'campaign', 'combat', 'fear', 'log'].map((key) => [key, JSON.parse(localStorage.getItem(`daggerheart-gm-helper:${key}`)!)])))
async function open(page: Page) {
  await page.getByRole('button', { name: 'Mossa di morte!', exact: true }).click()
  return page.getByRole('dialog', { name: 'Mossa di morte — PG inventato', exact: true })
}
async function avoid(page: Page, die = 1) {
  await page.evaluate((value) => { Math.random = () => (value - 1) / 12 }, die)
  await page.getByRole('dialog').getByRole('button', { name: /Evitare la morte/ }).click()
}

test('ultima Cicatrice: esito Umbra, diario, annullamento, ricarica e riservatezza', async ({ page, context }, info) => {
  await seed(page); const before = await read(page)
  let d = await open(page)
  await d.getByLabel('Chiudi', { exact: true }).click(); expect(await read(page)).toEqual(before)
  d = await open(page); await avoid(page)
  await expect(d).toContainText('cede all’Umbra'); await expect(d).not.toContainText('il suo viaggio finisce')
  const after = await read(page)
  expect(after.pcs[0]).toMatchObject({ scars: 6, hope: 0, unconscious: true, dead: false, hpMarked: 6, stressMarked: 2 })
  expect(after.combat).toEqual(before.combat); expect(after.fear).toEqual(before.fear); expect(after.campaign).toEqual(before.campaign)
  expect(after.log.filter((e: { text: string }) => e.text.includes('cede all’Umbra'))).toHaveLength(1)
  await expect(d.getByRole('button', { name: /Evitare la morte/ })).toHaveCount(0)
  for (const width of [1280, 1600, 1920]) { await page.setViewportSize({ width, height: 1000 }); await d.screenshot({ path: info.outputPath(`corruzione-${width}.png`) }); expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false) }
  await d.getByLabel('Chiudi', { exact: true }).click()
  await expect(page.getByRole('button', { name: 'Mossa di morte!', exact: true })).toHaveCount(0)
  await page.goto('/#/pg/p')
  await expect(fate(page)).toBeVisible()
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('GM_ONLY'); await expect(players.locator('body')).not.toContainText('cede all’Umbra')
  await page.keyboard.press('Control+z')
  expect((await read(page)).pcs).toEqual(before.pcs)
  await expect(fate(page)).toHaveCount(0)
  d = await open(page); await avoid(page); await d.getByLabel('Chiudi', { exact: true }).click()
  await page.reload(); await expect(fate(page)).toBeVisible()
})

test('proiezione esplicita e modalità meno letale conservano il destino Umbra', async ({ page, context }) => {
  await seed(page, { project: true, nonLethal: true }); const d = await open(page); await avoid(page)
  await expect(d).toContainText('cede all’Umbra'); expect((await read(page)).pcs[0].dead).toBe(false)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).toContainText('cede all’Umbra'); await expect(players.locator('body')).not.toContainText('GM_ONLY')
  await d.getByLabel('Chiudi', { exact: true }).click(); await expect(players.locator('body')).not.toContainText('cede all’Umbra')
})

for (const scenario of ['no-scar', 'partial', 'other-frame', 'light'] as const) test(`nessuna falsa corruzione: ${scenario}`, async ({ page }) => {
  await seed(page, { scars: scenario === 'partial' ? 4 : 5, frame: scenario === 'other-frame' ? 'other' : undefined, light: scenario === 'light' })
  const d = await open(page); await avoid(page, scenario === 'no-scar' ? 12 : 1)
  await expect(d).not.toContainText('cede all’Umbra')
  const pc = (await read(page)).pcs[0]
  expect(pc.scars).toBe(scenario === 'no-scar' || scenario === 'partial' ? 5 : 6)
  expect(pc.hope).toBe(scenario === 'other-frame' ? 0 : 1)
  if (scenario === 'other-frame') await expect(d).toContainText('il suo viaggio finisce')
  else await expect(d).not.toContainText('il suo viaggio finisce')
})

for (const field of ['pcs', 'campaign'] as const) test(`salvataggio concorrente ${field} blocca prima dei dadi`, async ({ page }) => {
  await seed(page); const d = await open(page)
  await page.evaluate((key) => {
    const k = `daggerheart-gm-helper:${key}`, value = JSON.parse(localStorage.getItem(k)!)
    if (key === 'pcs') value[0].scars = 3; else value.frame.id = 'other'
    localStorage.setItem(k, JSON.stringify(value)); Math.random = () => { throw new Error('Non deve tirare') }
  }, field)
  const before = await read(page); await d.getByRole('button', { name: /Evitare la morte/ }).click()
  await expect(d.getByRole('alert')).toContainText('Tavolo modificato'); expect(await read(page)).toEqual(before)
})

test('scheda già a sei Cicatrici: promemoria persistente e nessuna settima Cicatrice', async ({ page }) => {
  await seed(page, { scars: 6 }); await expect(fate(page)).toBeVisible()
  const before = await read(page), d = await open(page); await avoid(page)
  await expect(d.getByRole('alert')).toContainText('tracciato Cicatrici è completo'); expect(await read(page)).toEqual(before)
})
