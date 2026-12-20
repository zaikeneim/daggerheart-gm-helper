import { expect, test, type Locator, type Page } from '@playwright/test'

async function seed(page: Page, options: { fear?: number; noCombat?: boolean; noTemplates?: boolean; otherFrame?: boolean } = {}) {
  await page.goto('/#/pg'); await page.getByRole('button', { name: '+ Nuovo PG', exact: true }).click()
  await page.evaluate((options) => {
    const k = 'daggerheart-gm-helper:', base = JSON.parse(localStorage.getItem(`${k}pcs`)!)[0]
    const pcs = [{ ...base, id: 'p', name: 'Caduto inventato', dead: true }, { ...base, id: 'q', name: 'Vivo inventato', dead: false, unconscious: true }]
    const campaign = JSON.parse(localStorage.getItem(`${k}campaign`)!)
    campaign.frame = { id: options.otherFrame ? 'other' : 'imp-frame-l-era-di-umbra', name: 'L’Era di Umbra', tagline: '', designers: '', complexity: 1, toneFeel: [], themes: [], touchstones: [], sections: {}, sessionZeroQuestions: [], source: 'import' }
    campaign.notes = 'PRIVATO: Piaga inventata'
    const templates = ['Zombi Traballante', 'Zombi Corpulento'].map((name, i) => ({ id: `t${i}`, name, source: 'custom', tier: 1, type: 'Standard', difficulty: 12, major: 5, severe: 10, hp: 5, stress: 3, atk: 0, damage: '1d6', damageType: 'phy', range: 'Melee', description: 'Profilo originale inventato', motives: '', attackName: 'Attacco originale', experiences: [], features: [] }))
    const combat = options.noCombat ? null : { id: 'c', name: 'Scena inventata', startedAt: 1, environment: null, gmActivations: 2, adversaries: [{ id: 'old', label: 'Preesistente', template: templates[0], hpMarked: 1, stressMarked: 2, conditions: [], defeated: false, acted: true, tokens: 2, notes: 'Nota privata' }] }
    for (const [key, value] of Object.entries({ pcs, campaign, combat, adversaries: options.noTemplates ? [] : templates, fear: options.fear ?? 3, lastRoll: null, log: [] })) localStorage.setItem(`${k}${key}`, JSON.stringify(value))
  }, options)
  await page.goto('/#/campagna/strumenti'); await page.reload()
}
const read = (page: Page) => page.evaluate(() => {
  const k = 'daggerheart-gm-helper:'
  return Object.fromEntries(['pcs', 'campaign', 'combat', 'fear', 'lastRoll', 'log', 'adversaries'].map((key) => [key, JSON.parse(localStorage.getItem(`${k}${key}`)!)]))
})
async function open(page: Page) {
  await page.getByRole('button', { name: 'Risolvi la Piaga dell’Anima…', exact: true }).click()
  return page.getByRole('dialog', { name: 'Piaga dell’Anima', exact: true })
}
const confirm = async (d: Locator) => { await d.getByRole('checkbox', { name: /^Confermo/ }).check() }
const apply = async (d: Locator) => { await d.getByRole('button', { name: 'Spendi Paura e crea lo zombi', exact: true }).click() }
async function choose(d: Locator) {
  await d.getByRole('combobox', { name: 'PG morto', exact: true }).selectOption('p')
  await d.getByRole('combobox', { name: 'Profilo dal bestiario', exact: true }).selectOption('t0')
  await confirm(d)
}

test('PG morto: costo, nuova istanza, nessuna resurrezione della scheda e persistenza', async ({ page }, info) => {
  await seed(page); const before = await read(page), d = await open(page)
  await expect(d.getByRole('button', { name: 'Spendi Paura e crea lo zombi' })).toBeDisabled()
  await expect(d.getByRole('combobox', { name: 'PG morto', exact: true }).locator('option')).toHaveCount(2)
  await choose(d); expect(await read(page)).toEqual(before)
  for (const width of [1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1000 }); await d.screenshot({ path: info.outputPath(`soul-${width}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  }
  await apply(d); const after = await read(page)
  expect(after.fear).toBe(2); expect(after.combat.adversaries).toHaveLength(2)
  expect(after.combat.adversaries[0]).toEqual(before.combat.adversaries[0])
  expect(after.combat.adversaries[1]).toMatchObject({ label: 'Caduto inventato · Zombi Traballante', hpMarked: 0, stressMarked: 0, defeated: false, acted: false })
  expect(after.combat.adversaries[1].template).toEqual(before.adversaries[0])
  expect({ ...after, combat: before.combat, fear: before.fear, log: before.log }).toEqual(before)
  expect(after.log).toHaveLength(1); await expect(d.getByRole('button', { name: 'Spendi Paura e crea lo zombi' })).toHaveCount(0)
  await page.reload(); expect(await read(page)).toEqual(after)
})

test('PNG umanoide: cambio forma azzera consenso, Corpulento costa due e Undo ripristina tutto', async ({ page, context }) => {
  await seed(page); const before = await read(page), d = await open(page)
  await choose(d)
  await d.getByRole('combobox', { name: 'Vittima', exact: true }).selectOption('npc')
  await d.getByLabel('Nome del PNG umanoide').fill('PNG inventato')
  await confirm(d); await d.getByRole('combobox', { name: 'Forma dello zombi', exact: true }).selectOption('hulking')
  await expect(d.getByRole('checkbox', { name: /^Confermo/ })).not.toBeChecked()
  await expect(d.getByRole('combobox', { name: 'Profilo dal bestiario', exact: true })).toHaveValue('')
  await d.getByRole('combobox', { name: 'Profilo dal bestiario', exact: true }).selectOption('t1'); await confirm(d); await apply(d)
  expect((await read(page)).fear).toBe(1)
  expect((await read(page)).combat.adversaries[1].label).toBe('PNG inventato · Zombi Corpulento')
  await d.getByLabel('Chiudi', { exact: true }).click(); await page.keyboard.press('Control+z')
  const undone = await read(page); expect({ ...undone, log: before.log }).toEqual(before)
  const players = await context.newPage(); await players.goto('/?schermo=giocatori')
  await expect(players.locator('body')).not.toContainText('PRIVATO: Piaga inventata')
  await expect(players.getByRole('button', { name: /Risolvi la Piaga/ })).toHaveCount(0)
})

test('annullare e Paura insufficiente non cambiano lo stato', async ({ page }) => {
  await seed(page, { fear: 0 }); const before = await read(page), d = await open(page)
  await choose(d); await apply(d)
  await expect(d.getByRole('alert')).toContainText('Paura insufficiente'); expect(await read(page)).toEqual(before)
  await d.getByRole('button', { name: 'Annulla', exact: true }).click(); expect(await read(page)).toEqual(before)
})

for (const key of ['pcs', 'combat', 'adversaries'] as const) test(`salvataggio concorrente di ${key} blocca costo e istanza`, async ({ page }) => {
  await seed(page); const d = await open(page); await choose(d)
  await page.evaluate((key) => {
    const k = `daggerheart-gm-helper:${key}`, value = JSON.parse(localStorage.getItem(k)!)
    if (key === 'pcs') value[0].dead = false
    else if (key === 'combat') value.name = 'Modifica concorrente'
    else value[0].hp = 7
    localStorage.setItem(k, JSON.stringify(value))
  }, key)
  const before = await read(page); await apply(d)
  await expect(d.getByRole('alert')).toBeVisible(); expect(await read(page)).toEqual(before)
})

test('senza scontro si può avviarlo esplicitamente senza costi; bestiario mancante resta bloccante', async ({ page }) => {
  await seed(page, { noCombat: true, noTemplates: true }); const before = await read(page)
  await page.getByRole('button', { name: 'Avvia uno scontro per la Piaga', exact: true }).click()
  const started = await read(page); expect(started.combat.adversaries).toEqual([]); expect(started.fear).toBe(before.fear)
  const d = await open(page); await d.getByRole('combobox', { name: 'PG morto', exact: true }).selectOption('p'); await confirm(d)
  await expect(d.getByRole('status')).toContainText('Profilo assente')
  await expect(d.getByRole('button', { name: 'Spendi Paura e crea lo zombi' })).toBeDisabled()
  await d.getByRole('button', { name: 'Annulla', exact: true }).click(); expect(await read(page)).toEqual(started)
})

test('modello diverso non espone la Piaga', async ({ page }) => {
  await seed(page, { otherFrame: true }); await expect(page.getByRole('button', { name: /Risolvi la Piaga|Avvia uno scontro per la Piaga/ })).toHaveCount(0)
})

test('avviare lo scontro vuoto non sovrascrive uno scontro salvato da un’altra finestra', async ({ page }) => {
  await seed(page, { noCombat: true })
  await page.evaluate(() => localStorage.setItem('daggerheart-gm-helper:combat', JSON.stringify({ id: 'other', name: 'Scontro concorrente', startedAt: 1, adversaries: [], environment: null })))
  const before = await read(page)
  await page.getByRole('button', { name: 'Avvia uno scontro per la Piaga', exact: true }).click()
  expect(await read(page)).toEqual(before)
  await expect(page.getByRole('alert')).toContainText('Tavolo modificato')
})
